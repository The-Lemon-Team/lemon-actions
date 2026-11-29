import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { FlowType, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { CreateFlowEventDto, PushBatchItemsDto, TriggerFlowDto } from '../flow.dto';
import {
  extractStateFromLegacyInputs,
  FlowOutboxInput,
  FlowOutboxRecord,
  FlowStateSnapshot,
  resolveFlowState,
} from '../flow-state.types';
import { FlowImpulsePacket } from '../flows-event-bus.service';
import { FlowLiteWithState, FlowsRepository } from '../flows.repository';
import { FlowRuntimeContext } from '../handlers/flow-type.handler';
import { FlowTypeRegistry } from '../handlers/flow-type.registry';
import { FlowOutboxRelayService } from './flow-outbox-relay.service';

const MAX_CAS_RETRIES = 3;

/**
 * Mediates runtime event ingestion, batch buffering, timer ticks, and circuit breaker
 * transitions between DB state (`flow_states`, `flow_events`, `flow_outbox`) and clients.
 */
@Injectable()
export class FlowEventMediator {
  constructor(
    private readonly repo: FlowsRepository,
    private readonly registry: FlowTypeRegistry,
    private readonly outboxRelay: FlowOutboxRelayService,
  ) {}

  async appendEvent(
    id: string,
    dto: CreateFlowEventDto,
    shouldTouch: (flow: { id: string; orchestratorRules?: unknown }) => boolean,
  ) {
    let attempt = 0;
    while (true) {
      try {
        return await this.appendEventOnce(id, dto, shouldTouch);
      } catch (err) {
        if (err instanceof ConflictException && attempt < MAX_CAS_RETRIES) {
          attempt++;
          continue;
        }
        throw err;
      }
    }
  }

  private async appendEventOnce(
    id: string,
    dto: CreateFlowEventDto,
    shouldTouch: (flow: { id: string; orchestratorRules?: unknown }) => boolean,
  ) {
    const outboxBatch: FlowOutboxRecord[] = [];

    const event = await this.repo.transaction(async (tx) => {
      const flow = await this.findFlowLite(id, tx);
      if (!flow) throw new NotFoundException(`Flow ${id} not found`);

      const openSessions = await this.repo.findOpenSessionsInFolder(flow.folderId, flow.id, tx);
      if (shouldTouch(flow)) {
        await this.repo.touchFlow(flow.id, tx);
      }

      const createdEvent = await this.repo.createFlowEvent(
        {
          flowId: flow.id,
          source: dto.source ?? 'external',
          eventType: dto.eventType,
          payload: (dto.payload ?? {}) as Prisma.InputJsonObject,
          activeFlowSessionIds: openSessions.map((s) => s.id),
        },
        tx,
      );

      let currentState = resolveFlowState(flow as any);
      const pendingInputs: FlowOutboxInput[] = [];
      const handler = this.registry.get(flow.type);
      const openSessionIds = openSessions.map((s) => s.id);

      if (handler.onEvent) {
        const runtimeCtx: FlowRuntimeContext = {
          flow,
          state: currentState,
          openSessionIds,
          patchState: async (patch: Partial<FlowStateSnapshot>) => {
            currentState = await this.persistStatePatch(flow, currentState, patch, tx);
            runtimeCtx.state = currentState;
            return currentState;
          },
          updateConfig: async (nextConfig: unknown) => {
            currentState = await this.persistLegacyConfigBridge(flow, currentState, nextConfig, tx);
            runtimeCtx.state = currentState;
          },
          appendInternalEvent: async (eventType, source, payload) => {
            const internalEv = await this.repo.createFlowEvent(
              {
                flowId: flow.id,
                source,
                eventType,
                payload: payload as Prisma.InputJsonObject,
                activeFlowSessionIds: openSessionIds,
              },
              tx,
            );
            pendingInputs.push(
              this.outboxRelay.buildOutboxInput(flow, 'CHRONICLE_EVENT', eventType.toLowerCase(), payload, {
                id: internalEv.id,
                timestamp: internalEv.createdAt.toISOString(),
                activeSessionIds: openSessionIds,
              }),
            );
          },
          queueImpulse: (type, eventSlug, payload, extra) => {
            pendingInputs.push(this.outboxRelay.buildOutboxInput(flow, type, eventSlug, payload, extra));
          },
        };

        await handler.onEvent(runtimeCtx, {
          eventType: dto.eventType,
          source: dto.source ?? 'external',
          payload: (dto.payload ?? {}) as Record<string, unknown>,
          createdAt: createdEvent.createdAt,
        });
      }

      pendingInputs.push(
        this.outboxRelay.buildOutboxInput(
          flow,
          'CHRONICLE_EVENT',
          dto.eventType.toLowerCase(),
          (dto.payload ?? {}) as Record<string, unknown>,
          {
            id: createdEvent.id,
            timestamp: createdEvent.createdAt.toISOString(),
            activeSessionIds: openSessionIds,
          },
        ),
      );

      const persisted = await this.outboxRelay.enqueueInTx(pendingInputs, tx);
      outboxBatch.push(...persisted);

      return createdEvent;
    });

    await this.outboxRelay.dispatchImmediate(outboxBatch);
    return event;
  }

  async trigger(
    id: string,
    dto: TriggerFlowDto | undefined,
    shouldTouch: (flow: { id: string; orchestratorRules?: unknown }, force: boolean) => boolean,
  ): Promise<FlowImpulsePacket | unknown> {
    const flow = await this.requireLite(id);
    const handler = this.registry.get(flow.type);

    if (handler.onTrigger) {
      const handled = await handler.onTrigger(
        flow.id,
        dto?.action,
        (dto?.payload ?? {}) as Record<string, unknown>,
        { flushBatch: (targetId, reason) => this.flushBatch(targetId, reason) },
      );
      if (handled !== undefined) return handled;
    }

    if (shouldTouch(flow, dto?.action !== 'heartbeat')) {
      await this.repo.touchFlow(flow.id);
    }

    const input = this.outboxRelay.buildOutboxInput(
      flow,
      'FLOW_TRIGGER',
      dto?.action ? `trigger_${dto.action}` : 'triggered',
      (dto?.payload ?? {}) as Record<string, unknown>,
    );
    const records = await this.outboxRelay.enqueueInTx([input]);
    const packets = await this.outboxRelay.dispatchImmediate(records);
    return packets[0];
  }

  /**
   * Executes a single atomic transaction for TIMER ticks (state lastTickAt + event + outbox).
   */
  async emitTimerTick(flowId: string, now = new Date()) {
    const outboxBatch: FlowOutboxRecord[] = [];

    const event = await this.repo.transaction(async (tx) => {
      const flow = await this.findFlowLite(flowId, tx);
      if (!flow) throw new NotFoundException(`Flow ${flowId} not found`);

      const cfg = (flow.config ?? {}) as Record<string, any>;
      const currentState = resolveFlowState(flow as any);
      await this.persistStatePatch(flow, currentState, { lastTickAt: now }, tx);

      const openSessions = await this.repo.findOpenSessionsInFolder(flow.folderId, flow.id, tx);
      const tickPayload = { intervalSeconds: cfg.intervalSeconds || 60, tickedAt: now.toISOString() };
      const createdEvent = await this.repo.createFlowEvent(
        {
          flowId: flow.id,
          source: 'scheduler',
          eventType: 'TIMER_TICK',
          payload: tickPayload as Prisma.InputJsonObject,
          activeFlowSessionIds: openSessions.map((s) => s.id),
        },
        tx,
      );

      const persisted = await this.outboxRelay.enqueueInTx(
        [
          this.outboxRelay.buildOutboxInput(flow, 'CHRONICLE_EVENT', 'timer_tick_event', tickPayload, {
            id: createdEvent.id,
            timestamp: createdEvent.createdAt.toISOString(),
            activeSessionIds: openSessions.map((s) => s.id),
          }),
          this.outboxRelay.buildOutboxInput(
            flow,
            'TIMER_TICK',
            'timer_tick',
            { lastTickAt: now.toISOString() },
            { timestamp: now.toISOString() },
          ),
        ],
        tx,
      );
      outboxBatch.push(...persisted);

      return createdEvent;
    });

    await this.outboxRelay.dispatchImmediate(outboxBatch);
    return event;
  }

  async updateCircuitBreaker(flowId: string, state: 'OPEN' | 'CLOSED' | 'HALF_OPEN', reason?: string) {
    const outboxBatch: FlowOutboxRecord[] = [];

    await this.repo.transaction(async (tx) => {
      const flow = await this.findFlowLite(flowId, tx);
      if (!flow) throw new NotFoundException(`Flow ${flowId} not found`);

      const currentState = resolveFlowState(flow as any);
      const now = new Date();
      const nowIso = now.toISOString();

      await this.persistStatePatch(
        flow,
        currentState,
        {
          breakerState: state,
          failureCount: state === 'CLOSED' ? 0 : currentState.failureCount,
          successCount: state === 'CLOSED' ? 0 : currentState.successCount,
          openedAt: state === 'OPEN' ? now : currentState.openedAt,
        },
        tx,
      );

      const openSessions = await this.repo.findOpenSessionsInFolder(flow.folderId, flow.id, tx);
      const createdEvent = await this.repo.createFlowEvent(
        {
          flowId: flow.id,
          source: 'supervisor',
          eventType: 'CIRCUIT_BREAKER_STATE',
          payload: { state, reason, timestamp: nowIso } as Prisma.InputJsonObject,
          activeFlowSessionIds: openSessions.map((s) => s.id),
        },
        tx,
      );

      const persisted = await this.outboxRelay.enqueueInTx(
        [
          this.outboxRelay.buildOutboxInput(
            flow,
            'CHRONICLE_EVENT',
            'circuit_breaker_state',
            { state, reason, timestamp: nowIso },
            {
              id: createdEvent.id,
              timestamp: createdEvent.createdAt.toISOString(),
              activeSessionIds: openSessions.map((s) => s.id),
            },
          ),
          this.outboxRelay.buildOutboxInput(flow, 'CIRCUIT_BREAKER_STATE', 'circuit_breaker', { state, reason }),
        ],
        tx,
      );
      outboxBatch.push(...persisted);
    });

    const packets = await this.outboxRelay.dispatchImmediate(outboxBatch);
    return packets[packets.length - 1];
  }

  async pushBatch(flowId: string, dto: PushBatchItemsDto) {
    const batchOutcome = await this.repo.transaction(async (tx) => {
      const flow = await this.findFlowLite(flowId, tx);
      if (!flow) throw new NotFoundException(`Flow ${flowId} not found`);

      const cfg = (flow.config ?? {}) as Record<string, any>;
      const currentState = resolveFlowState(flow as any);
      const now = new Date();
      const windowStartedAt = currentState.windowStartedAt ?? now;

      let pendingTotal = currentState.pendingCount || 0;
      if (typeof (this.repo as any).pushBufferItemsBatch === 'function') {
        const res = await (this.repo as any).pushBufferItemsBatch(
          flow.id,
          dto.items.map((item) => ({
            payload: item.payload as Prisma.InputJsonObject,
            dedupKey: item.dedupKey,
          })),
          tx,
        );
        pendingTotal = res.pendingTotal;
      } else {
        for (const item of dto.items) {
          await this.repo.pushBufferItem(flow.id, item.payload as Prisma.InputJsonObject, item.dedupKey, tx);
          pendingTotal++;
        }
      }

      await this.persistStatePatch(
        flow,
        currentState,
        {
          pendingCount: pendingTotal,
          windowStartedAt,
          lastItemAt: now,
        },
        tx,
      );

      const maxBatchSize = cfg.maxBatchSize || 10;
      return { shouldFlush: pendingTotal >= maxBatchSize, pendingTotal };
    });

    if (batchOutcome.shouldFlush) {
      return this.flushBatch(flowId, 'SIZE_THRESHOLD');
    }
    return { enqueued: dto.items.length, pendingTotal: batchOutcome.pendingTotal };
  }

  async flushBatch(flowId: string, reason = 'MANUAL_TRIGGER') {
    const outboxBatch: FlowOutboxRecord[] = [];

    const payload = await this.repo.transaction(async (tx) => {
      const flow = await this.findFlowLite(flowId, tx);
      if (!flow) throw new NotFoundException(`Flow ${flowId} not found`);

      const items = await this.repo.flushBufferItems(flow.id, tx);
      const currentState = resolveFlowState(flow as any);
      const now = new Date();
      const batchId = crypto.randomUUID();

      await this.persistStatePatch(
        flow,
        currentState,
        {
          pendingCount: 0,
          windowStartedAt: null,
          lastFlushedAt: now,
        },
        tx,
      );

      const batchPayload = {
        batchId,
        flushReason: reason,
        itemsCount: items.length,
        items: items.map((i: any) => ({
          id: i.id,
          enqueuedAt: i.enqueuedAt ? i.enqueuedAt.toISOString() : now.toISOString(),
          payload: i.payload,
        })),
      };

      const openSessions = await this.repo.findOpenSessionsInFolder(flow.folderId, flow.id, tx);
      const createdEvent = await this.repo.createFlowEvent(
        {
          flowId: flow.id,
          source: 'batch_flow',
          eventType: 'BATCH_FLUSH',
          payload: batchPayload as Prisma.InputJsonObject,
          activeFlowSessionIds: openSessions.map((s) => s.id),
        },
        tx,
      );

      const persisted = await this.outboxRelay.enqueueInTx(
        [
          this.outboxRelay.buildOutboxInput(flow, 'CHRONICLE_EVENT', 'batch_flush', batchPayload, {
            id: createdEvent.id,
            timestamp: createdEvent.createdAt.toISOString(),
            activeSessionIds: openSessions.map((s) => s.id),
          }),
          this.outboxRelay.buildOutboxInput(flow, 'BATCH_FLUSH', 'batch_flushed', batchPayload, {
            timestamp: now.toISOString(),
          }),
        ],
        tx,
      );
      outboxBatch.push(...persisted);

      return batchPayload;
    });

    await this.outboxRelay.dispatchImmediate(outboxBatch);
    return payload;
  }

  private async persistStatePatch(
    flow: FlowLiteWithState,
    currentState: FlowStateSnapshot,
    patch: Partial<FlowStateSnapshot>,
    tx: Prisma.TransactionClient,
  ): Promise<FlowStateSnapshot> {
    const repoAny = this.repo as any;
    const nextState: FlowStateSnapshot = {
      ...currentState,
      ...patch,
      version: currentState.version + 1,
    };

    if (typeof repoAny.updateFlowStateCas === 'function') {
      const saved = await repoAny.updateFlowStateCas(flow.id, currentState.version, patch, tx);
      (flow as any).state = saved;
      return resolveFlowState(flow as any);
    }

    // Legacy mock-repo bridge: keep runtime state synchronized for unit mocks lacking flow_states
    const cfg = ((flow.config ?? {}) as Record<string, any>);
    const bridged = { ...cfg };
    if (patch.fsmState !== undefined) bridged.currentState = patch.fsmState;
    if (patch.lastTransition !== undefined) bridged.lastTransition = patch.lastTransition;
    if (patch.breakerState !== undefined) bridged.state = patch.breakerState;
    if (patch.failureCount !== undefined) bridged.failureCount = patch.failureCount;
    if (patch.successCount !== undefined) bridged.successCount = patch.successCount;
    if (patch.openedAt !== undefined) bridged.openedAt = patch.openedAt ? patch.openedAt.toISOString() : null;
    if (patch.pendingCount !== undefined) bridged.pendingCount = patch.pendingCount;
    if (patch.windowStartedAt !== undefined) bridged.windowStartedAt = patch.windowStartedAt ? patch.windowStartedAt.toISOString() : null;
    if (patch.lastItemAt !== undefined) bridged.lastItemAt = patch.lastItemAt ? patch.lastItemAt.toISOString() : null;
    if (patch.lastFlushedAt !== undefined) bridged.lastFlushedAt = patch.lastFlushedAt ? patch.lastFlushedAt.toISOString() : null;
    if (patch.lastTickAt !== undefined) bridged.lastTickAt = patch.lastTickAt ? patch.lastTickAt.toISOString() : null;
    if (patch.projectionState !== undefined) bridged.projectionState = patch.projectionState;
    if (patch.customState && typeof patch.customState === 'object') Object.assign(bridged, patch.customState);

    await this.updateFlowLite(flow.id, { config: bridged as Prisma.InputJsonValue }, tx);
    (flow as any).config = bridged;
    (flow as any).state = nextState;
    return nextState;
  }

  private async persistLegacyConfigBridge(
    flow: FlowLiteWithState,
    currentState: FlowStateSnapshot,
    nextConfig: unknown,
    tx: Prisma.TransactionClient,
  ): Promise<FlowStateSnapshot> {
    const repoAny = this.repo as any;
    if (typeof repoAny.updateFlowStateCas === 'function') {
      const extracted = extractStateFromLegacyInputs(flow.type, nextConfig);
      const customObj =
        extracted.declarativeConfig && typeof extracted.declarativeConfig === 'object' && !Array.isArray(extracted.declarativeConfig)
          ? (extracted.declarativeConfig as Record<string, unknown>)
          : undefined;
      return this.persistStatePatch(
        flow,
        currentState,
        {
          ...(extracted.state.fsmState !== null ? { fsmState: extracted.state.fsmState } : {}),
          ...(extracted.state.breakerState !== null ? { breakerState: extracted.state.breakerState } : {}),
          ...(extracted.state.projectionState !== null ? { projectionState: extracted.state.projectionState } : {}),
          ...(customObj ? { customState: { ...(currentState.customState ?? {}), ...customObj } } : {}),
        },
        tx,
      );
    }

    await this.updateFlowLite(flow.id, { config: (nextConfig ?? Prisma.JsonNull) as Prisma.InputJsonValue }, tx);
    (flow as any).config = nextConfig;
    return resolveFlowState({ ...flow, config: nextConfig } as any);
  }

  private async findFlowLite(id: string, tx?: Prisma.TransactionClient): Promise<FlowLiteWithState | null> {
    if (typeof (this.repo as any).findByIdLite === 'function') {
      return (this.repo as any).findByIdLite(id, tx);
    }
    return this.repo.findById(id, tx) as any;
  }

  private async requireLite(id: string, tx?: Prisma.TransactionClient): Promise<FlowLiteWithState> {
    const f = await this.findFlowLite(id, tx);
    if (!f) throw new NotFoundException(`Flow ${id} not found`);
    return f;
  }

  private updateFlowLite(id: string, data: Prisma.FlowUpdateInput, tx?: Prisma.TransactionClient) {
    if (typeof (this.repo as any).updateLite === 'function') {
      return (this.repo as any).updateLite(id, data, tx);
    }
    return this.repo.update(id, data, undefined, tx);
  }
}
