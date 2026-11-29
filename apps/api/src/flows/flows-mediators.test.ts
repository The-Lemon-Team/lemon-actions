import assert from 'node:assert/strict';
import { ConflictException } from '@nestjs/common';
import { FlowOutboxStatus, FlowStatus, FlowType } from '@prisma/client';
import { InMemoryStackBusTransport, StackBusHub } from '@lemon/stack-bus';
import * as crypto from 'crypto';
import { StackBusService } from '../bus/stack-bus.service';
import { createEmptyFlowState, resolveFlowState } from './flow-state.types';
import { FlowsEventBusService } from './flows-event-bus.service';
import { FlowsService } from './flows.service';
import { DEFAULT_FLOW_TYPE_HANDLERS } from './handlers/flow-type.handler';
import { FlowTypeRegistry } from './handlers/flow-type.registry';
import { LemonBusRelayService } from './lemon-bus-relay.service';
import { FlowOutboxRelayService } from './mediators/flow-outbox-relay.service';

function createMediatorRepo() {
  const flows = new Map<string, any>();
  const flowStates = new Map<string, any>();
  const outbox: any[] = [];
  const events: any[] = [];
  const sessions: any[] = [];
  let injectCasConflicts = 0;

  const attachRelations = (f: any) => ({
    ...f,
    tags: f.tags ?? [],
    state: flowStates.get(f.id) ?? null,
  });

  const makeApi = (): any => ({
    transaction: async (fn: any) => {
      const snapFlows = structuredClone(Array.from(flows.entries()));
      const snapStates = structuredClone(Array.from(flowStates.entries()));
      const snapOutbox = structuredClone(outbox);
      const snapEvents = structuredClone(events);
      const snapSessions = structuredClone(sessions);
      try {
        return await fn(makeApi());
      } catch (err) {
        flows.clear();
        for (const [k, v] of snapFlows) flows.set(k, v);
        flowStates.clear();
        for (const [k, v] of snapStates) flowStates.set(k, v);
        outbox.splice(0, outbox.length, ...snapOutbox);
        events.splice(0, events.length, ...snapEvents);
        sessions.splice(0, sessions.length, ...snapSessions);
        throw err;
      }
    },
    findById: async (id: string) => {
      const f = flows.get(id);
      return f ? attachRelations(f) : null;
    },
    findByIdLite: async (id: string) => {
      const f = flows.get(id);
      return f ? attachRelations(f) : null;
    },
    findMany: async (q: any = {}) => {
      let list = Array.from(flows.values()).map(attachRelations);
      if (q.type) list = list.filter((f) => f.type === q.type);
      if (q.status) list = list.filter((f) => f.status === q.status);
      return list;
    },
    getFolderMeta: async (id: string) => ({ id, profileId: null }),
    create: async (data: any, tagNames: string[]) => {
      const id = crypto.randomUUID();
      const now = new Date();
      const row = {
        id,
        name: data.name,
        description: data.description ?? null,
        type: data.type,
        status: FlowStatus.INACTIVE,
        isExclusive: Boolean(data.isExclusive),
        folderId: data.folder?.connect?.id ?? null,
        profileId: null,
        projectSlug: data.projectSlug ?? null,
        config: data.config ?? null,
        orchestratorRules: data.orchestratorRules ?? null,
        tags: tagNames.map((name) => ({ tag: { id: crypto.randomUUID(), name } })),
        createdAt: now,
        updatedAt: now,
      };
      flows.set(id, row);
      return attachRelations(row);
    },
    setStatus: async (id: string, status: FlowStatus) => {
      const f = flows.get(id);
      f.status = status;
      return attachRelations(f);
    },
    hasOpenSession: async (flowId: string) => sessions.some((s) => s.flowId === flowId && !s.endedAt),
    openSession: async (flowId: string) => {
      const s = { id: crypto.randomUUID(), flowId, startedAt: new Date(), endedAt: null };
      sessions.push(s);
      return s;
    },
    closeSessions: async (flowId: string, closedBy: string) => {
      for (const s of sessions) {
        if (s.flowId === flowId && !s.endedAt) {
          s.endedAt = new Date();
          s.closedBy = closedBy;
        }
      }
    },
    findOpenSessionsInFolder: async (_folderId: string | null, includeFlowId: string) =>
      sessions.filter((s) => !s.endedAt && s.flowId === includeFlowId),
    touchFlow: async (id: string) => {
      const f = flows.get(id);
      if (f) f.updatedAt = new Date();
      return f;
    },
    createFlowEvent: async (data: any) => {
      const ev = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
      events.push(ev);
      return ev;
    },
    upsertFlowState: async (flowId: string, patch: any) => {
      const prev = flowStates.get(flowId) ?? createEmptyFlowState();
      const next = { ...prev, ...patch, flowId, version: (prev.version ?? 0) + 1, updatedAt: new Date() };
      flowStates.set(flowId, next);
      return next;
    },
    updateFlowStateCas: async (flowId: string, expectedVersion: number, patch: any) => {
      if (injectCasConflicts > 0) {
        injectCasConflicts--;
        throw new ConflictException(`Simulated CAS conflict for ${flowId}`);
      }
      const prev = flowStates.get(flowId) ?? createEmptyFlowState();
      if (expectedVersion !== undefined && prev.version !== expectedVersion) {
        throw new ConflictException(`Version mismatch ${expectedVersion} != ${prev.version}`);
      }
      const next = { ...prev, ...patch, flowId, version: prev.version + 1, updatedAt: new Date() };
      flowStates.set(flowId, next);
      return next;
    },
    enqueueOutbox: async (inputs: any[]) => {
      const rows = inputs.map((i) => ({
        id: i.id ?? crypto.randomUUID(),
        flowId: i.flowId ?? null,
        topic: i.topic,
        impulseType: i.impulseType,
        projectSlug: i.projectSlug || 'lemon-core',
        payload: i.payload,
        metadata: i.metadata ?? null,
        dedupKey: i.dedupKey ?? null,
        correlationId: i.correlationId ?? null,
        causationFlowId: i.causationFlowId ?? null,
        hopCount: i.hopCount ?? 0,
        status: FlowOutboxStatus.PENDING,
        attempts: 0,
        lastError: null,
        createdAt: new Date(),
        publishedAt: null,
      }));
      outbox.push(...rows);
      return rows;
    },
    claimPendingOutboxBatch: async (limit = 50) =>
      outbox.filter((o) => o.status === FlowOutboxStatus.PENDING).slice(0, limit),
    markOutboxPublished: async (ids: string[]) => {
      const set = new Set(ids);
      for (const row of outbox) {
        if (set.has(row.id)) {
          row.status = FlowOutboxStatus.PUBLISHED;
          row.publishedAt = new Date();
        }
      }
    },
    markOutboxFailed: async (id: string, errMsg: string) => {
      const row = outbox.find((o) => o.id === id);
      if (row) {
        row.attempts += 1;
        row.lastError = errMsg;
      }
    },
    hasFlowEventWithExternalId: async (flowId: string, externalId: string) =>
      events.some((e) => e.flowId === flowId && e.payload?.eventId === externalId),
  });

  return {
    api: makeApi(),
    flows,
    flowStates,
    outbox,
    events,
    triggerNextCasConflicts: (n: number) => {
      injectCasConflicts = n;
    },
  };
}

async function runMediatorTests() {
  console.log('=== Running Flow Mediators, State Cells & Outbox Relay Tests ===\n');

  const store = createMediatorRepo();
  const registry = new FlowTypeRegistry(DEFAULT_FLOW_TYPE_HANDLERS);
  const eventBus = new FlowsEventBusService();
  const transport = new InMemoryStackBusTransport();
  await transport.connect();
  const stackBus = new StackBusService(new StackBusHub(transport));

  const outboxRelay = new FlowOutboxRelayService(store.api, eventBus, stackBus);
  const flowsService = new FlowsService(store.api, registry, eventBus, outboxRelay);
  const relay = new LemonBusRelayService(eventBus, stackBus, flowsService);
  relay.onModuleInit();

  // 1. Declarative flows.config stays clean while FlowState cell holds hot runtime state
  const fsmFlow = await flowsService.create({
    name: 'Release FSM',
    type: FlowType.FSM,
    projectSlug: 'lemon-core',
    config: {
      initial: 'DRAFT',
      states: {
        DRAFT: {
          label: 'Draft',
          badgeColor: '#64748b',
          transitions: [{ event: 'PUBLISH', target: 'LIVE', ui: { buttonLabel: 'Publish', intent: 'primary' } }],
        },
        LIVE: { label: 'Live', badgeColor: '#10b981', transitions: [] },
      },
    },
  });

  const rawStoredFlow = store.flows.get(fsmFlow.id);
  const storedState = store.flowStates.get(fsmFlow.id);
  assert.equal(rawStoredFlow.config.currentState, undefined, 'Declarative flows.config must not hold runtime currentState');
  assert.equal(storedState.fsmState, 'DRAFT');
  assert.equal((fsmFlow.config as any).currentState, 'DRAFT', 'toFlowView should still overlay currentState for compatibility');

  // 2. Optimistic CAS conflict retries cleanly & updates FlowState without double outbox rows
  store.triggerNextCasConflicts(1);
  await flowsService.appendEvent(fsmFlow.id, { eventType: 'PUBLISH', source: 'user', payload: {} });
  const afterTransition = await flowsService.findOne(fsmFlow.id);
  assert.equal(afterTransition.state?.fsmState, 'LIVE');
  assert.equal((afterTransition.config as any).currentState, 'LIVE');
  assert.equal(store.events.filter((e) => e.flowId === fsmFlow.id).length, 1, 'Rolled-back CAS attempt must not leave duplicate FlowEvents');
  assert.equal(store.outbox.filter((o) => o.flowId === fsmFlow.id && o.status === FlowOutboxStatus.PUBLISHED).length, 2);
  console.log('✓ 1. FlowState separates runtime state from flows.config and recovers from CAS conflicts atomically');

  // 3. Outbox durability: failed StackBus delivery recovers via pollPending without duplicate StackBus relay
  const origPublish = stackBus.publish.bind(stackBus);
  let natsDown = true;
  (stackBus as any).publish = async (input: any) => {
    if (natsDown) {
      throw new Error('Simulated transient NATS outage');
    }
    return origPublish(input);
  };

  let stackBusCount = 0;
  const sub = stackBus.subscribe$({ topicPattern: 'lemon.lemon-core.flow.>' }).subscribe(() => {
    stackBusCount++;
  });

  const timerFlow = await flowsService.create({
    name: 'Outbox Recovery Timer',
    type: FlowType.TIMER,
    config: { intervalSeconds: 30 },
  });
  await flowsService.emitTimerTick(timerFlow.id, new Date('2026-11-29T10:00:00Z'));

  const pendingAfterOutage = store.outbox.filter((o) => o.flowId === timerFlow.id && o.status === FlowOutboxStatus.PENDING);
  assert.equal(pendingAfterOutage.length, 2, 'Outbox rows stay PENDING when StackBus publish throws');
  assert.equal(pendingAfterOutage[0].attempts, 1);

  natsDown = false;
  const recovered = await outboxRelay.pollPending();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(recovered, 2);
  assert.equal(store.outbox.filter((o) => o.flowId === timerFlow.id && o.status === FlowOutboxStatus.PUBLISHED).length, 2);
  assert.equal(stackBusCount, 2, 'LemonBusRelayService must not double-publish outbox-dispatched packets');
  assert.ok(store.flowStates.get(timerFlow.id).lastTickAt instanceof Date);
  sub.unsubscribe();
  console.log('✓ 2. FlowOutboxRelayService survives transient StackBus failures and recovers without double-publishing');

  // 4. Hop-count cycle breaker & DB-backed external event dedup
  const obs = await flowsService.create({
    name: 'Dedup & Hop Observer',
    type: FlowType.OBSERVER,
    projectSlug: 'alpha',
    config: { selector: { topics: ['lemon.alpha.task.created'] } },
  });
  await flowsService.updateStatus(obs.id, FlowStatus.ACTIVE);

  const alphaBus = stackBus.forProject('alpha', 'alpha-app');
  await alphaBus.publish('task', 'created', { hopCount: 4 }, { dedupKey: 'hop-4' });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(store.events.filter((e) => e.flowId === obs.id).length, 0, 'hopCount >= MAX_HOP_COUNT must be dropped');

  const firstDispatched = await alphaBus.publish('task', 'created', { title: 'Once' }, { dedupKey: 'dedup-once' });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(store.events.filter((e) => e.flowId === obs.id).length, 1);

  // Clear in-memory seenEventIds to verify PostgreSQL/repo dedup catches replay
  (relay as any).seenEventIds.clear();
  await relay.dispatchToObserverFlows({
    eventId: firstDispatched.eventId,
    topic: firstDispatched.topic,
    projectSlug: 'alpha',
    domain: 'task',
    event: 'created',
    sourceApp: 'alpha-app',
    timestamp: new Date().toISOString(),
    payload: { title: 'Once' },
    tags: [],
  } as any);
  assert.equal(store.events.filter((e) => e.flowId === obs.id).length, 1, 'DB dedup must block replay after restart');
  assert.equal(resolveFlowState(await store.api.findById(timerFlow.id)).version >= 1, true);
  console.log('✓ 3. LemonBusRelayService enforces hopCount limit and DB-backed event deduplication');

  relay.onModuleDestroy();
  outboxRelay.onModuleDestroy();
  await stackBus.onModuleDestroy();
  console.log('\n=== All Mediator, Outbox & Cycle-Breaker Tests Passed! ===');
}

runMediatorTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
