import { Injectable, NotFoundException } from '@nestjs/common';
import { resolveFlowState } from '../flow-state.types';
import { FlowsRepository } from '../flows.repository';

export interface TaskPoolFilter {
  actorId?: string;
  status?: string;
  tower?: string;
}

/**
 * Dedicated query adapter for Space Towers task pool projections.
 * Keeps domain-specific read logic out of the core FlowsService orchestrator.
 */
@Injectable()
export class FlowTaskPoolQuery {
  constructor(private readonly repo: FlowsRepository) {}

  async queryTaskPool(flowId: string, filter: TaskPoolFilter = {}) {
    const flow = await this.repo.findById(flowId);
    if (!flow) throw new NotFoundException(`Flow ${flowId} not found`);

    const state = resolveFlowState(flow as any);
    const projectionState = (state.projectionState ?? (flow.config as Record<string, any>)?.projectionState ?? {}) as Record<
      string,
      any
    >;
    const emitterTasks = Array.isArray(projectionState.emitterTasks) ? projectionState.emitterTasks : [];
    const ownLots = Array.isArray(projectionState.ownLots) ? projectionState.ownLots : [];
    const allTasks: Array<Record<string, any>> = [...emitterTasks, ...ownLots];

    const items = allTasks.filter((t) => {
      if (filter.status && t.status !== filter.status) return false;
      if (filter.tower && t.claimedByTower !== filter.tower) return false;
      if (filter.actorId) {
        const isPrimary = t.assigneeActorId === filter.actorId;
        const isParticipant = Array.isArray(t.assignedParticipants) && t.assignedParticipants.includes(filter.actorId);
        if (!isPrimary && !isParticipant) return false;
      }
      return true;
    });

    const byStatus: Record<string, number> = {};
    for (const t of allTasks) {
      const s = String(t.status || 'OPEN');
      byStatus[s] = (byStatus[s] ?? 0) + 1;
    }

    return {
      flowId: flow.id,
      total: allTasks.length,
      filteredCount: items.length,
      byStatus,
      items: items.map((t): Record<string, any> => {
        const steps = Array.isArray(t.steps) ? t.steps : [];
        return {
          ...t,
          stepsTotal: steps.length,
          stepsDone: steps.filter((s: any) => s.status === 'DONE').length,
        };
      }),
    };
  }
}
