import { FlowType, Prisma } from '@prisma/client';

export interface FlowStateSnapshot {
  version: number;
  fsmState: string | null;
  lastTransition: Record<string, unknown> | null;
  breakerState: string | null;
  failureCount: number;
  successCount: number;
  openedAt: Date | null;
  pendingCount: number;
  windowStartedAt: Date | null;
  lastItemAt: Date | null;
  lastFlushedAt: Date | null;
  lastTickAt: Date | null;
  projectionState: Record<string, unknown> | null;
  pendingQueue: Array<{ requestedAt: string; closedBy?: string }> | null;
  customState: Record<string, unknown> | null;
  updatedAt?: Date;
}

export interface FlowOutboxInput {
  id?: string;
  flowId?: string | null;
  topic: string;
  impulseType: string;
  projectSlug?: string;
  payload: Record<string, unknown>;
  metadata?: Record<string, unknown> | null;
  dedupKey?: string | null;
  correlationId?: string | null;
  causationFlowId?: string | null;
  hopCount?: number;
}

export interface FlowOutboxRecord {
  id: string;
  flowId: string | null;
  topic: string;
  impulseType: string;
  projectSlug: string;
  payload: unknown;
  metadata: unknown;
  dedupKey: string | null;
  correlationId: string | null;
  causationFlowId: string | null;
  hopCount: number;
  status: string;
  attempts: number;
  lastError: string | null;
  createdAt: Date;
  publishedAt: Date | null;
}

export function createEmptyFlowState(): FlowStateSnapshot {
  return {
    version: 1,
    fsmState: null,
    lastTransition: null,
    breakerState: null,
    failureCount: 0,
    successCount: 0,
    openedAt: null,
    pendingCount: 0,
    windowStartedAt: null,
    lastItemAt: null,
    lastFlushedAt: null,
    lastTickAt: null,
    projectionState: null,
    pendingQueue: null,
    customState: null,
  };
}

function parseOptionalDate(v: unknown): Date | null {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === 'string') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Normalizes a raw FlowState row or fallback legacy Flow.config into a typed FlowStateSnapshot.
 */
export function resolveFlowState(flow: {
  type: FlowType;
  config?: unknown;
  orchestratorRules?: unknown;
  state?: Partial<FlowStateSnapshot> | Record<string, any> | null;
}): FlowStateSnapshot {
  if (flow.state) {
    return {
      ...createEmptyFlowState(),
      ...flow.state,
      version: typeof flow.state.version === 'number' ? flow.state.version : 1,
      failureCount: typeof flow.state.failureCount === 'number' ? flow.state.failureCount : 0,
      successCount: typeof flow.state.successCount === 'number' ? flow.state.successCount : 0,
      pendingCount: typeof flow.state.pendingCount === 'number' ? flow.state.pendingCount : 0,
      openedAt: parseOptionalDate(flow.state.openedAt),
      windowStartedAt: parseOptionalDate(flow.state.windowStartedAt),
      lastItemAt: parseOptionalDate(flow.state.lastItemAt),
      lastFlushedAt: parseOptionalDate(flow.state.lastFlushedAt),
      lastTickAt: parseOptionalDate(flow.state.lastTickAt),
    };
  }

  return extractStateFromLegacyInputs(flow.type, flow.config, flow.orchestratorRules).state;
}

/**
 * Extracts runtime state fields from legacy config/orchestratorRules inputs while keeping
 * declarative configuration separate.
 */
export function extractStateFromLegacyInputs(
  type: FlowType,
  rawConfig: unknown,
  rawRules?: unknown,
): {
  declarativeConfig: unknown;
  declarativeRules: unknown;
  state: FlowStateSnapshot;
} {
  const state = createEmptyFlowState();
  const cfg =
    rawConfig && typeof rawConfig === 'object' && !Array.isArray(rawConfig)
      ? { ...(rawConfig as Record<string, any>) }
      : null;

  if (cfg) {
    if (type === FlowType.FSM) {
      if (typeof cfg.currentState === 'string') {
        state.fsmState = cfg.currentState;
      } else if (typeof cfg.initial === 'string') {
        state.fsmState = cfg.initial;
      }
      if (cfg.lastTransition && typeof cfg.lastTransition === 'object') {
        state.lastTransition = cfg.lastTransition as Record<string, unknown>;
      }
      delete cfg.currentState;
      delete cfg.lastTransition;
    }

    if (type === FlowType.CIRCUIT_BREAKER) {
      state.breakerState = typeof cfg.state === 'string' ? cfg.state : 'CLOSED';
      state.failureCount = Number.isFinite(Number(cfg.failureCount)) ? Number(cfg.failureCount) : 0;
      state.successCount = Number.isFinite(Number(cfg.successCount)) ? Number(cfg.successCount) : 0;
      state.openedAt = parseOptionalDate(cfg.openedAt);
      delete cfg.state;
      delete cfg.failureCount;
      delete cfg.successCount;
      delete cfg.openedAt;
    }

    if (type === FlowType.BATCH) {
      state.pendingCount = Number.isFinite(Number(cfg.pendingCount)) ? Number(cfg.pendingCount) : 0;
      state.windowStartedAt = parseOptionalDate(cfg.windowStartedAt);
      state.lastItemAt = parseOptionalDate(cfg.lastItemAt);
      state.lastFlushedAt = parseOptionalDate(cfg.lastFlushedAt);
      delete cfg.pendingCount;
      delete cfg.windowStartedAt;
      delete cfg.lastItemAt;
      delete cfg.lastFlushedAt;
    }

    if (type === FlowType.TIMER && cfg.lastTickAt !== undefined) {
      state.lastTickAt = parseOptionalDate(cfg.lastTickAt);
      delete cfg.lastTickAt;
    }

    if (cfg.projectionState && typeof cfg.projectionState === 'object') {
      state.projectionState = cfg.projectionState as Record<string, unknown>;
      delete cfg.projectionState;
    }
  }

  const rules =
    rawRules && typeof rawRules === 'object' && !Array.isArray(rawRules)
      ? { ...(rawRules as Record<string, any>) }
      : null;
  if (rules && Array.isArray(rules.pendingQueue)) {
    state.pendingQueue = rules.pendingQueue;
    delete rules.pendingQueue;
  }

  return {
    declarativeConfig: cfg ?? rawConfig,
    declarativeRules: rules ?? rawRules,
    state,
  };
}

/**
 * Overlays FlowState runtime fields onto declarative config for read compatibility (toFlowView).
 */
export function overlayStateOntoConfig(
  type: FlowType,
  baseConfig: unknown,
  state?: Partial<FlowStateSnapshot> | null,
): unknown {
  if (!state) return baseConfig;
  const base =
    baseConfig && typeof baseConfig === 'object' && !Array.isArray(baseConfig)
      ? { ...(baseConfig as Record<string, unknown>) }
      : {};

  if (state.customState && typeof state.customState === 'object') {
    Object.assign(base, state.customState);
  }
  if (type === FlowType.FSM) {
    if (state.fsmState !== null && state.fsmState !== undefined) base.currentState = state.fsmState;
    if (state.lastTransition !== null && state.lastTransition !== undefined) base.lastTransition = state.lastTransition;
  }
  if (type === FlowType.CIRCUIT_BREAKER) {
    if (state.breakerState !== null && state.breakerState !== undefined) base.state = state.breakerState;
    if (state.failureCount !== undefined) base.failureCount = state.failureCount;
    if (state.successCount !== undefined) base.successCount = state.successCount;
    if (state.openedAt) base.openedAt = parseOptionalDate(state.openedAt)?.toISOString() ?? state.openedAt;
  }
  if (type === FlowType.BATCH) {
    if (state.pendingCount !== undefined) base.pendingCount = state.pendingCount;
    base.windowStartedAt = state.windowStartedAt ? parseOptionalDate(state.windowStartedAt)?.toISOString() ?? null : null;
    if (state.lastItemAt) base.lastItemAt = parseOptionalDate(state.lastItemAt)?.toISOString();
    if (state.lastFlushedAt) base.lastFlushedAt = parseOptionalDate(state.lastFlushedAt)?.toISOString();
  }
  if (type === FlowType.TIMER && state.lastTickAt) {
    base.lastTickAt = parseOptionalDate(state.lastTickAt)?.toISOString();
  }
  if (state.projectionState !== null && state.projectionState !== undefined) {
    base.projectionState = state.projectionState;
  }

  return Object.keys(base).length > 0 ? base : baseConfig;
}

export function overlayStateOntoRules(
  baseRules: unknown,
  state?: Partial<FlowStateSnapshot> | null,
): unknown {
  if (!state?.pendingQueue || !Array.isArray(state.pendingQueue) || state.pendingQueue.length === 0) {
    return baseRules;
  }
  const rules =
    baseRules && typeof baseRules === 'object' && !Array.isArray(baseRules)
      ? { ...(baseRules as Record<string, unknown>) }
      : {};
  rules.pendingQueue = state.pendingQueue;
  return rules;
}

export function toPrismaStateData(patch: Partial<FlowStateSnapshot>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (patch.fsmState !== undefined) out.fsmState = patch.fsmState;
  if (patch.lastTransition !== undefined) {
    out.lastTransition = patch.lastTransition === null ? Prisma.JsonNull : (patch.lastTransition as Prisma.InputJsonValue);
  }
  if (patch.breakerState !== undefined) out.breakerState = patch.breakerState;
  if (patch.failureCount !== undefined) out.failureCount = patch.failureCount;
  if (patch.successCount !== undefined) out.successCount = patch.successCount;
  if (patch.openedAt !== undefined) out.openedAt = patch.openedAt;
  if (patch.pendingCount !== undefined) out.pendingCount = patch.pendingCount;
  if (patch.windowStartedAt !== undefined) out.windowStartedAt = patch.windowStartedAt;
  if (patch.lastItemAt !== undefined) out.lastItemAt = patch.lastItemAt;
  if (patch.lastFlushedAt !== undefined) out.lastFlushedAt = patch.lastFlushedAt;
  if (patch.lastTickAt !== undefined) out.lastTickAt = patch.lastTickAt;
  if (patch.projectionState !== undefined) {
    out.projectionState =
      patch.projectionState === null ? Prisma.JsonNull : (patch.projectionState as Prisma.InputJsonValue);
  }
  if (patch.pendingQueue !== undefined) {
    out.pendingQueue = patch.pendingQueue === null ? Prisma.JsonNull : (patch.pendingQueue as Prisma.InputJsonValue);
  }
  if (patch.customState !== undefined) {
    out.customState = patch.customState === null ? Prisma.JsonNull : (patch.customState as Prisma.InputJsonValue);
  }
  return out;
}
