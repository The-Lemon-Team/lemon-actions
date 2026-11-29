import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { FlowType, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { StackBusService } from '../../bus/stack-bus.service';
import { FlowImpulsePacket, FlowsEventBusService } from '../flows-event-bus.service';
import { FlowOutboxInput, FlowOutboxRecord } from '../flow-state.types';
import { FlowsRepository } from '../flows.repository';

export interface OutboxFlowMeta {
  id: string;
  name: string;
  type: FlowType;
  folderId: string | null;
  projectSlug?: string | null;
  config?: unknown;
}

export interface EnqueueImpulseOptions {
  id?: string;
  timestamp?: string;
  activeSessionIds?: string[];
  dedupKey?: string | null;
  correlationId?: string | null;
  causationFlowId?: string | null;
  hopCount?: number;
  metadata?: Record<string, unknown>;
}

const OUTBOX_POLL_INTERVAL_MS = 2000;
const OUTBOX_BATCH_SIZE = 50;

@Injectable()
export class FlowOutboxRelayService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FlowOutboxRelayService.name);
  private pollTimer: NodeJS.Timeout | null = null;
  private isPolling = false;

  constructor(
    private readonly repo: FlowsRepository,
    @Optional() private readonly eventBus?: FlowsEventBusService,
    @Optional() private readonly stackBus?: StackBusService,
  ) {}

  onModuleInit(): void {
    if (process.env.FLOW_OUTBOX_POLL_DISABLED === 'true') return;
    this.pollTimer = setInterval(() => {
      void this.pollPending();
    }, OUTBOX_POLL_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  resolveProjectSlug(flow: { projectSlug?: string | null; config?: unknown }): string {
    if (flow.projectSlug) return flow.projectSlug;
    const cfg = (flow.config ?? {}) as Record<string, any>;
    if (typeof cfg.projectSlug === 'string' && cfg.projectSlug.trim()) {
      const cleaned = cfg.projectSlug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      if (cleaned) return cleaned;
    }
    return 'lemon-core';
  }

  buildOutboxInput(
    flow: OutboxFlowMeta,
    type: FlowImpulsePacket['type'],
    eventSlug: string,
    payload: Record<string, unknown>,
    extra: EnqueueImpulseOptions = {},
  ): FlowOutboxInput {
    const projectSlug = this.resolveProjectSlug(flow);
    const safeEvent = eventSlug.trim().toLowerCase().replace(/[^a-z0-9_.-]+/g, '_') || 'event';
    const id = extra.id ?? crypto.randomUUID();

    return {
      id,
      flowId: flow.id,
      topic: `lemon.${projectSlug}.flow.${safeEvent}`,
      impulseType: type,
      projectSlug,
      payload,
      dedupKey: extra.dedupKey ?? `impulse:${id}`,
      correlationId: extra.correlationId ?? id,
      causationFlowId: extra.causationFlowId ?? flow.id,
      hopCount: extra.hopCount ?? 0,
      metadata: {
        ...(extra.metadata ?? {}),
        flowName: flow.name,
        flowType: flow.type,
        folderId: flow.folderId,
        timestamp: extra.timestamp ?? new Date().toISOString(),
        ...(extra.activeSessionIds ? { activeSessionIds: extra.activeSessionIds } : {}),
      },
    };
  }

  /**
   * Persists impulses inside the caller's DB transaction when `flow_outbox` is available,
   * or prepares in-memory fallback records for unit mocks without outbox persistence.
   */
  async enqueueInTx(
    inputs: FlowOutboxInput[],
    tx?: Prisma.TransactionClient,
  ): Promise<FlowOutboxRecord[]> {
    if (inputs.length === 0) return [];
    const repoAny = this.repo as any;
    if (typeof repoAny.enqueueOutbox === 'function' && tx) {
      return repoAny.enqueueOutbox(inputs, tx);
    }
    return inputs.map((item) => ({
      id: item.id ?? crypto.randomUUID(),
      flowId: item.flowId ?? null,
      topic: item.topic,
      impulseType: item.impulseType,
      projectSlug: item.projectSlug || 'lemon-core',
      payload: item.payload,
      metadata: item.metadata ?? null,
      dedupKey: item.dedupKey ?? null,
      correlationId: item.correlationId ?? null,
      causationFlowId: item.causationFlowId ?? null,
      hopCount: item.hopCount ?? 0,
      status: 'PENDING',
      attempts: 0,
      lastError: null,
      createdAt: new Date(),
      publishedAt: null,
    }));
  }

  /**
   * Immediately relays committed outbox records to local SSE (`eventBus`) and persistent `StackBus`,
   * marking delivered rows PUBLISHED. Returns emitted packets.
   */
  async dispatchImmediate(records: FlowOutboxRecord[]): Promise<FlowImpulsePacket[]> {
    if (records.length === 0) return [];
    const publishedIds: string[] = [];
    const packets: FlowImpulsePacket[] = [];

    for (const record of records) {
      try {
        const packet = this.toImpulsePacket(record);

        if (this.stackBus) {
          await this.stackBus.publish({
            topic: packet.topic || record.topic,
            projectSlug: packet.projectSlug || record.projectSlug || 'lemon-core',
            domain: 'flow',
            event: packet.type.toLowerCase(),
            sourceApp: 'lemon-actions-core',
            dedupKey: record.dedupKey ?? `impulse:${record.id}`,
            tags: [
              record.projectSlug || 'lemon-core',
              'flow',
              String(packet.flowType || 'CONTEXT').toLowerCase(),
            ],
            payload: {
              flowId: packet.flowId,
              flowName: packet.flowName,
              flowType: packet.flowType,
              folderId: packet.folderId,
              impulseType: packet.type,
              correlationId: record.correlationId,
              causationFlowId: record.causationFlowId,
              hopCount: record.hopCount,
              data: packet.payload,
            },
          });
          packet.metadata = { ...(packet.metadata ?? {}), stackBusPublished: true };
        }

        this.eventBus?.emit(packet);

        publishedIds.push(record.id);
        packets.push(packet);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Outbox dispatch failed for ${record.id}: ${message}`);
        await this.markFailedSafe(record.id, message);
      }
    }

    await this.markPublishedSafe(publishedIds);
    return packets;
  }

  /**
   * Background safety net: picks up any PENDING outbox entries left behind after crashes or transient bus outages.
   */
  async pollPending(limit = OUTBOX_BATCH_SIZE): Promise<number> {
    if (this.isPolling) return 0;
    const repoAny = this.repo as any;
    if (typeof repoAny.claimPendingOutboxBatch !== 'function') return 0;

    this.isPolling = true;
    try {
      const claimed: FlowOutboxRecord[] = await this.repo.transaction(async (tx) => {
        const batch = await repoAny.claimPendingOutboxBatch(limit, tx);
        if (batch.length > 0 && typeof repoAny.markOutboxPublished === 'function') {
          // Wait to mark PUBLISHED until dispatch succeeds outside tx? Instead keep PENDING until dispatched,
          // so only mark inside dispatchImmediate or on failure.
        }
        return batch;
      });
      if (claimed.length === 0) return 0;
      const emitted = await this.dispatchImmediate(claimed);
      return emitted.length;
    } catch (err) {
      this.logger.debug(`Outbox poll skipped: ${err instanceof Error ? err.message : String(err)}`);
      return 0;
    } finally {
      this.isPolling = false;
    }
  }

  private toImpulsePacket(record: FlowOutboxRecord): FlowImpulsePacket {
    const meta = (record.metadata ?? {}) as Record<string, any>;
    return {
      id: record.id,
      type: record.impulseType as FlowImpulsePacket['type'],
      folderId: (meta.folderId as string | null) ?? null,
      projectSlug: record.projectSlug || 'lemon-core',
      topic: record.topic,
      flowId: record.flowId ?? '',
      flowName: String(meta.flowName ?? ''),
      flowType: (meta.flowType as FlowType) ?? FlowType.CONTEXT,
      timestamp: typeof meta.timestamp === 'string' ? meta.timestamp : record.createdAt.toISOString(),
      payload: ((record.payload ?? {}) as Record<string, unknown>),
      ...(Array.isArray(meta.activeSessionIds) ? { activeSessionIds: meta.activeSessionIds } : {}),
      metadata: {
        ...meta,
        fromOutbox: true,
        outboxId: record.id,
        correlationId: record.correlationId ?? record.id,
        causationFlowId: record.causationFlowId ?? record.flowId,
        hopCount: record.hopCount ?? 0,
      },
    };
  }

  private async markPublishedSafe(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const repoAny = this.repo as any;
    if (typeof repoAny.markOutboxPublished === 'function') {
      await repoAny.markOutboxPublished(ids).catch((err: unknown) => {
        this.logger.debug(`markOutboxPublished skipped: ${err instanceof Error ? err.message : String(err)}`);
      });
    }
  }

  private async markFailedSafe(id: string, message: string): Promise<void> {
    const repoAny = this.repo as any;
    if (typeof repoAny.markOutboxFailed === 'function') {
      await repoAny.markOutboxFailed(id, message).catch(() => {});
    }
  }
}
