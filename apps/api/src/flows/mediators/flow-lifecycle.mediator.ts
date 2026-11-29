import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Flow, FlowStatus, Prisma } from '@prisma/client';
import { FlowOutboxInput, FlowOutboxRecord, FlowStateSnapshot, resolveFlowState } from '../flow-state.types';
import { FlowsRepository, FlowView, toFlowView } from '../flows.repository';
import { FlowTypeRegistry } from '../handlers/flow-type.registry';
import { ActivationGateCondition, FlowOrchestratorRules } from '../flows.service';
import { FlowOutboxRelayService } from './flow-outbox-relay.service';

const RUNNING: FlowStatus[] = [FlowStatus.ACTIVE, FlowStatus.PROCESSING];
const isRunning = (s: FlowStatus) => RUNNING.includes(s);

/**
 * Mediates lifecycle state transitions (MUTEX locks, Activation Gates, queues, sessions)
 * between PostgreSQL (`flows`, `flow_states`, `flow_sessions`) and clients/outbox.
 */
@Injectable()
export class FlowLifecycleMediator {
  constructor(
    private readonly repo: FlowsRepository,
    private readonly registry: FlowTypeRegistry,
    private readonly outboxRelay: FlowOutboxRelayService,
  ) {}

  async updateStatus(
    id: string,
    next: FlowStatus,
    closedBy = 'user',
    onStateChanged?: (id: string, invalidateObservers: boolean) => void,
  ): Promise<FlowView> {
    const outboxBatch: FlowOutboxRecord[] = [];
    let shouldInvalidateObservers = false;

    const result = await this.repo.transaction(async (tx) => {
      let flow = await this.repo.findById(id, tx);
      if (!flow) throw new NotFoundException(`Flow ${id} not found`);
      if (flow.status === next) return toFlowView(flow);

      if (
        (flow.isExclusive || (!isRunning(next) && flow.folderId !== null)) &&
        typeof (this.repo as any).acquireExclusiveScopeLock === 'function'
      ) {
        await (this.repo as any).acquireExclusiveScopeLock(flow.folderId, tx);
        flow = await this.repo.findById(id, tx);
        if (!flow) throw new NotFoundException(`Flow ${id} not found`);
        if (flow.status === next) return toFlowView(flow);
      }

      if (this.registry.get(flow.type).invalidatesObserverCache) {
        shouldInvalidateObservers = true;
      }

      const pendingInputs: FlowOutboxInput[] = [];

      // 1. Activation Gate (BARRIER)
      if (isRunning(next) && !isRunning(flow.status)) {
        const siblingFlows = flow.folderId
          ? typeof (this.repo as any).findFlowsByFolder === 'function'
            ? await this.repo.findFlowsByFolder(flow.folderId, tx)
            : await this.repo.findMany({ folderId: flow.folderId })
          : [];
        const gateCheck = this.evaluateGateForFlow(flow, siblingFlows);
        if (!gateCheck.allowed) {
          throw new ConflictException(
            `Activation Gate blocked flow "${flow.name}": ${gateCheck.reasons.join('; ')}`,
          );
        }
      }

      // 2. Exclusivity & Queue Policy (writes queue to flow_states.pending_queue when available)
      if (flow.isExclusive && isRunning(next) && !isRunning(flow.status)) {
        const conflicts = await this.repo.findRunningExclusive(flow.folderId, flow.id, tx);
        if (conflicts.length) {
          const rules = (flow.orchestratorRules ?? {}) as FlowOrchestratorRules;
          if (rules.onConflict === 'pause') {
            for (const other of conflicts) {
              const pausedOther = await this.repo.setStatus(other.id, FlowStatus.PAUSED, tx);
              await this.repo.closeSessions(other.id, `flow:${flow.id}`, tx);
              pendingInputs.push(
                this.outboxRelay.buildOutboxInput(pausedOther, 'MUTEX_STATUS', 'status_changed', {
                  previousStatus: other.status,
                  currentStatus: FlowStatus.PAUSED,
                  closedBy: `flow:${flow.id}`,
                }),
              );
            }
          } else if (rules.onConflict === 'queue') {
            const state = resolveFlowState(flow as any);
            const pendingQueue = Array.isArray(state.pendingQueue) ? [...state.pendingQueue] : [];
            const maxSize = rules.queue?.maxSize ?? 20;
            if (pendingQueue.length >= maxSize && rules.queue?.dropStrategy === 'reject') {
              throw new ConflictException(`Queue is full for flow "${flow.name}" (max ${maxSize})`);
            }
            if (pendingQueue.length >= maxSize && rules.queue?.dropStrategy === 'drop_oldest') {
              pendingQueue.shift();
            }
            pendingQueue.push({ requestedAt: new Date().toISOString(), closedBy });
            await this.savePendingQueue(flow.id, rules, pendingQueue, state, tx);
            return toFlowView((await this.repo.findById(flow.id, tx)) ?? flow);
          } else {
            throw new ConflictException(
              `Exclusive flow(s) already running: ${conflicts.map((c) => c.name).join(', ')}`,
            );
          }
        }
      }

      const updated = await this.repo.setStatus(id, next, tx);
      if (isRunning(next)) {
        if (!(await this.repo.hasOpenSession(id, tx))) await this.repo.openSession(id, tx);
      } else {
        await this.repo.closeSessions(id, closedBy, tx);

        if (flow.folderId) {
          const siblings =
            typeof (this.repo as any).findFlowsByFolder === 'function'
              ? await this.repo.findFlowsByFolder(flow.folderId, tx)
              : await this.repo.findMany({ folderId: flow.folderId });
          const queued = siblings.find((s: any) => {
            const st = resolveFlowState(s);
            return s.isExclusive && s.status === FlowStatus.INACTIVE && (st.pendingQueue?.length ?? 0) > 0;
          });

          if (queued) {
            const qRules = (queued.orchestratorRules ?? {}) as FlowOrchestratorRules;
            const qState = resolveFlowState(queued as any);
            const queueItems = qState.pendingQueue ? [...qState.pendingQueue] : [];
            queueItems.shift();
            await this.savePendingQueue(queued.id, qRules, queueItems, qState, tx);
            const promoted = await this.repo.setStatus(queued.id, FlowStatus.ACTIVE, tx);
            await this.repo.openSession(queued.id, tx);
            pendingInputs.push(
              this.outboxRelay.buildOutboxInput(promoted, 'MUTEX_STATUS', 'status_changed', {
                previousStatus: FlowStatus.INACTIVE,
                currentStatus: FlowStatus.ACTIVE,
                closedBy: 'queue:promoted',
              }),
            );
          }
        }
      }

      pendingInputs.push(
        this.outboxRelay.buildOutboxInput(updated, 'MUTEX_STATUS', 'status_changed', {
          previousStatus: flow.status,
          currentStatus: next,
          closedBy,
        }),
      );

      const persistedOutbox = await this.outboxRelay.enqueueInTx(pendingInputs, tx);
      outboxBatch.push(...persistedOutbox);

      return toFlowView(updated);
    });

    onStateChanged?.(id, shouldInvalidateObservers);
    await this.outboxRelay.dispatchImmediate(outboxBatch);
    return result;
  }

  evaluateGateForFlow(flow: Flow, siblingFlows: Flow[]): { allowed: boolean; reasons: string[] } {
    const rules = (flow.orchestratorRules ?? {}) as FlowOrchestratorRules;
    if (!rules.gate || rules.gate.enabled === false || !Array.isArray(rules.gate.conditions) || rules.gate.conditions.length === 0) {
      return { allowed: true, reasons: [] };
    }

    const results: { condition: ActivationGateCondition; satisfied: boolean; reason?: string }[] = [];

    for (const cond of rules.gate.conditions) {
      const target = siblingFlows.find(
        (f) =>
          (cond.flowId && f.id === cond.flowId) ||
          (cond.flowName && f.name.toLowerCase() === cond.flowName.toLowerCase()) ||
          (cond.type && f.type === cond.type),
      );

      if (!target) {
        results.push({ condition: cond, satisfied: false, reason: 'Target flow not found in container' });
        continue;
      }

      if (cond.expectedStatus && target.status !== cond.expectedStatus) {
        results.push({
          condition: cond,
          satisfied: false,
          reason: `Flow "${target.name}" has status ${target.status}, expected ${cond.expectedStatus}`,
        });
        continue;
      }

      const targetHandler = this.registry.get(target.type);
      if (targetHandler.evaluateGateCondition) {
        const failureReason = targetHandler.evaluateGateCondition(target, cond);
        if (failureReason) {
          results.push({ condition: cond, satisfied: false, reason: failureReason });
          continue;
        }
      }

      results.push({ condition: cond, satisfied: true });
    }

    const strategy = rules.gate.strategy || 'ALL';
    const satisfiedCount = results.filter((r) => r.satisfied).length;
    let allowed = false;

    if (strategy === 'ALL') {
      allowed = satisfiedCount === results.length;
    } else if (strategy === 'ANY') {
      allowed = satisfiedCount > 0;
    } else if (strategy === 'QUORUM') {
      const quorum = rules.gate.quorumCount ?? Math.ceil(results.length / 2);
      allowed = satisfiedCount >= quorum;
    }

    const reasons = results.filter((r) => !r.satisfied).map((r) => r.reason || 'Unsatisfied condition');
    return { allowed, reasons };
  }

  private async savePendingQueue(
    flowId: string,
    rules: FlowOrchestratorRules,
    pendingQueue: Array<{ requestedAt: string; closedBy?: string }>,
    currentState: FlowStateSnapshot,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const repoAny = this.repo as any;
    if (typeof repoAny.updateFlowStateCas === 'function') {
      await repoAny.updateFlowStateCas(flowId, currentState.version, { pendingQueue }, tx);
      return;
    }
    if (typeof repoAny.upsertFlowState === 'function') {
      await repoAny.upsertFlowState(flowId, { pendingQueue }, tx);
      return;
    }
    const updateFn = typeof repoAny.updateLite === 'function' ? repoAny.updateLite.bind(repoAny) : (i: string, d: any, t: any) => this.repo.update(i, d, undefined, t);
    await updateFn(flowId, { orchestratorRules: { ...rules, pendingQueue } as unknown as Prisma.InputJsonValue }, tx);
  }
}
