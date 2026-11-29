import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Flow, FlowStatus, FlowType, Prisma } from '@prisma/client';
import { Observable, Subject } from 'rxjs';
import {
  CreateFlowDto,
  CreateFlowEventDto,
  ListFlowsQueryDto,
  PushBatchItemsDto,
  TriggerFlowDto,
  UpdateFlowDto,
} from './flow.dto';
import {
  extractStateFromLegacyInputs,
  resolveFlowState,
} from './flow-state.types';
import { FlowsEventBusService } from './flows-event-bus.service';
import { FlowView, FlowsRepository, toFlowView } from './flows.repository';
import { FlowTypeRegistry } from './handlers/flow-type.registry';
import { FlowEventMediator } from './mediators/flow-event.mediator';
import { FlowLifecycleMediator } from './mediators/flow-lifecycle.mediator';
import { FlowOutboxRelayService } from './mediators/flow-outbox-relay.service';
import { FlowTaskPoolQuery, TaskPoolFilter } from './mediators/flow-task-pool.query';

export interface ActivationGateCondition {
  flowId?: string;
  flowName?: string;
  type?: FlowType;
  expectedStatus?: FlowStatus;
  expectedState?: string;
  requirePendingItems?: boolean;
}

export interface ActivationGateRules {
  enabled?: boolean;
  strategy?: 'ALL' | 'ANY' | 'QUORUM';
  quorumCount?: number;
  conditions: ActivationGateCondition[];
}

export interface ScheduleWindowRule {
  days?: number[];
  start: string;
  end: string;
}

export interface FlowOrchestratorRules {
  onConflict?: 'reject' | 'pause' | 'queue';
  queue?: {
    maxSize?: number;
    dropStrategy?: 'drop_oldest' | 'reject';
  };
  leaseTimeoutSeconds?: number;
  schedule?: {
    enabled?: boolean;
    windows: ScheduleWindowRule[];
  };
  gate?: ActivationGateRules;
  pendingQueue?: Array<{ requestedAt: string; closedBy?: string }>;
}

const TOUCH_THROTTLE_MS = 5000;

/**
 * Facade over Lemon Core Flow Mediators:
 * - Registry CRUD (static flow definitions)
 * - FlowLifecycleMediator (MUTEX, gates, sessions, queues)
 * - FlowEventMediator (runtime state cells + transactional outbox)
 * - FlowTaskPoolQuery (projection read model)
 */
@Injectable()
export class FlowsService {
  private readonly observerChangedSubject = new Subject<void>();
  private readonly lastTouchAt = new Map<string, number>();
  private readonly outboxRelay: FlowOutboxRelayService;
  private readonly lifecycleMediator: FlowLifecycleMediator;
  private readonly eventMediator: FlowEventMediator;
  private readonly taskPoolQuery: FlowTaskPoolQuery;

  constructor(
    private readonly repo: FlowsRepository,
    private readonly registry: FlowTypeRegistry,
    @Optional() private readonly eventBus?: FlowsEventBusService,
    @Optional() outboxRelay?: FlowOutboxRelayService,
    @Optional() lifecycleMediator?: FlowLifecycleMediator,
    @Optional() eventMediator?: FlowEventMediator,
    @Optional() taskPoolQuery?: FlowTaskPoolQuery,
  ) {
    this.outboxRelay = outboxRelay ?? new FlowOutboxRelayService(repo, eventBus);
    this.lifecycleMediator = lifecycleMediator ?? new FlowLifecycleMediator(repo, registry, this.outboxRelay);
    this.eventMediator = eventMediator ?? new FlowEventMediator(repo, registry, this.outboxRelay);
    this.taskPoolQuery = taskPoolQuery ?? new FlowTaskPoolQuery(repo);
  }

  get observerChanged$(): Observable<void> {
    return this.observerChangedSubject.asObservable();
  }

  get typeRegistry(): FlowTypeRegistry {
    return this.registry;
  }

  private notifyObserverChanged(): void {
    this.observerChangedSubject.next();
  }

  private invalidatesObservers(type: FlowType): boolean {
    return Boolean(this.registry.get(type).invalidatesObserverCache);
  }

  async list(q: ListFlowsQueryDto): Promise<FlowView[]> {
    const profileId = q.profileId ? await this.resolveProfileId(q.profileId) : undefined;
    return (await this.repo.findMany({ ...q, profileId: profileId ?? undefined })).map(toFlowView);
  }

  async metrics(profileId?: string) {
    const resolved = profileId ? await this.resolveProfileId(profileId) : undefined;
    const c = await this.repo.countByStatus(resolved ?? undefined);
    return {
      registered: c.INACTIVE + c.ACTIVE + c.PAUSED + c.PROCESSING,
      executing: c.ACTIVE + c.PROCESSING,
      paused: c.PAUSED,
      standby: c.INACTIVE,
    };
  }

  async findOne(id: string): Promise<FlowView> {
    return toFlowView(await this.require(id));
  }

  async create(dto: CreateFlowDto): Promise<FlowView> {
    this.registry.get(dto.type).validateConfig(dto.config);
    const folderMeta = await this.assertFolder(dto.folderId);
    const rawProfileId = dto.profileId ?? folderMeta?.profileId ?? null;
    const resolvedProfileId = await this.resolveProfileId(rawProfileId);

    const resolvedProjectSlug = this.normalizeProjectSlug(
      dto.projectSlug ??
        (dto.config as any)?.projectSlug ??
        this.inferProjectSlugFromFolderPath(folderMeta?.path) ??
        null,
    );

    const hasStateStore = typeof (this.repo as any).upsertFlowState === 'function';
    const { declarativeConfig, declarativeRules, state } = extractStateFromLegacyInputs(
      dto.type,
      dto.config,
      dto.orchestratorRules,
    );

    const flow = await this.repo.transaction(async (tx) => {
      const created = await this.repo.create(
        {
          name: dto.name,
          description: dto.description,
          type: dto.type,
          isExclusive: dto.isExclusive ?? false,
          ...(resolvedProjectSlug !== undefined ? { projectSlug: resolvedProjectSlug } : {}),
          folder: dto.folderId ? { connect: { id: dto.folderId } } : undefined,
          profile: resolvedProfileId ? { connect: { id: resolvedProfileId } } : undefined,
          config: this.json(hasStateStore ? declarativeConfig : dto.config),
          orchestratorRules: this.json(hasStateStore ? declarativeRules : dto.orchestratorRules),
        },
        this.uniqueTags(dto.tags),
        tx,
      );

      if (hasStateStore) {
        const savedState = await (this.repo as any).upsertFlowState(created.id, state, tx);
        (created as any).state = savedState;
      }

      return created;
    });

    if (this.invalidatesObservers(flow.type)) {
      this.notifyObserverChanged();
    }
    return toFlowView(flow);
  }

  async update(id: string, dto: UpdateFlowDto): Promise<FlowView> {
    const current = await this.require(id);
    const type = dto.type ?? current.type;
    const effectiveConfig = dto.config !== undefined ? dto.config : toFlowView(current).config;
    this.registry.get(type).validateConfig(effectiveConfig);
    if (dto.folderId !== undefined) await this.assertFolder(dto.folderId);

    const nextProjectSlug = dto.projectSlug !== undefined ? this.normalizeProjectSlug(dto.projectSlug) : undefined;
    const hasStateStore = typeof (this.repo as any).upsertFlowState === 'function';

    const extracted = extractStateFromLegacyInputs(
      type,
      dto.config,
      dto.orchestratorRules,
    );

    const updated = await this.repo.transaction(async (tx) => {
      const data: Prisma.FlowUpdateInput = {
        name: dto.name,
        description: dto.description,
        type: dto.type,
        isExclusive: dto.isExclusive,
        ...(nextProjectSlug !== undefined ? { projectSlug: nextProjectSlug } : {}),
        folder:
          dto.folderId === undefined
            ? undefined
            : dto.folderId
              ? { connect: { id: dto.folderId } }
              : { disconnect: true },
        config: dto.config === undefined ? undefined : this.json(hasStateStore ? extracted.declarativeConfig : dto.config),
        orchestratorRules:
          dto.orchestratorRules === undefined
            ? undefined
            : this.json(hasStateStore ? extracted.declarativeRules : dto.orchestratorRules),
      };
      const tags = dto.tags ? this.uniqueTags(dto.tags) : undefined;
      const saved = await this.repo.update(id, data, tags, tx);

      if (hasStateStore && (dto.config !== undefined || dto.orchestratorRules !== undefined)) {
        const existingState = resolveFlowState(saved as any);
        const statePatch = {
          ...(dto.config !== undefined ? extracted.state : {}),
          ...(dto.orchestratorRules !== undefined ? { pendingQueue: extracted.state.pendingQueue } : {}),
          version: existingState.version,
        };
        (saved as any).state = await (this.repo as any).upsertFlowState(id, statePatch, tx);
      }

      if (dto.config !== undefined) {
        const outboxInput = this.outboxRelay.buildOutboxInput(saved, 'CONTEXT_UPDATED', 'context_updated', {
          config: dto.config,
        });
        const outboxRecords = await this.outboxRelay.enqueueInTx([outboxInput], tx);
        (saved as any).__outbox = outboxRecords;
      }

      return saved;
    });

    if (this.invalidatesObservers(current.type) || this.invalidatesObservers(updated.type)) {
      this.notifyObserverChanged();
    }

    if ((updated as any).__outbox) {
      await this.outboxRelay.dispatchImmediate((updated as any).__outbox);
      delete (updated as any).__outbox;
    }

    return toFlowView(updated);
  }

  async remove(id: string): Promise<void> {
    const current = await this.require(id);
    await this.repo.delete(id);
    this.lastTouchAt.delete(id);
    if (this.invalidatesObservers(current.type)) {
      this.notifyObserverChanged();
    }
  }

  updateStatus(id: string, next: FlowStatus, closedBy = 'user'): Promise<FlowView> {
    return this.lifecycleMediator.updateStatus(id, next, closedBy, (flowId, invalidateObservers) => {
      this.lastTouchAt.delete(flowId);
      if (invalidateObservers) this.notifyObserverChanged();
    });
  }

  evaluateGateForFlow(flow: Flow, siblingFlows: Flow[]): { allowed: boolean; reasons: string[] } {
    return this.lifecycleMediator.evaluateGateForFlow(flow, siblingFlows);
  }

  async listSessions(id: string) {
    await this.require(id);
    return this.repo.listSessions(id);
  }

  async listEvents(id: string, sessionId?: string) {
    await this.require(id);
    return this.repo.listEvents(id, sessionId);
  }

  appendEvent(id: string, dto: CreateFlowEventDto) {
    return this.eventMediator.appendEvent(id, dto, (flow) => this.shouldTouchFlow(flow));
  }

  trigger(id: string, dto?: TriggerFlowDto) {
    return this.eventMediator.trigger(id, dto, (flow, force) => this.shouldTouchFlow(flow, force));
  }

  emitTimerTick(flowId: string, now = new Date()) {
    return this.eventMediator.emitTimerTick(flowId, now);
  }

  updateCircuitBreaker(flowId: string, state: 'OPEN' | 'CLOSED' | 'HALF_OPEN', reason?: string) {
    return this.eventMediator.updateCircuitBreaker(flowId, state, reason);
  }

  pushBatch(flowId: string, dto: PushBatchItemsDto) {
    return this.eventMediator.pushBatch(flowId, dto);
  }

  flushBatch(flowId: string, reason = 'MANUAL_TRIGGER') {
    return this.eventMediator.flushBatch(flowId, reason);
  }

  async listBatchItems(flowId: string) {
    await this.require(flowId);
    return this.repo.findPendingBufferItems(flowId);
  }

  queryTaskPool(flowId: string, filter: TaskPoolFilter = {}) {
    return this.taskPoolQuery.queryTaskPool(flowId, filter);
  }

  async hasProcessedExternalEvent(flowId: string, externalEventId: string): Promise<boolean> {
    const repoAny = this.repo as any;
    if (typeof repoAny.hasFlowEventWithExternalId !== 'function') return false;
    return repoAny.hasFlowEventWithExternalId(flowId, externalEventId);
  }

  private async resolveProfileId(profileId?: string | null): Promise<string | null> {
    if (!profileId) return null;
    if (typeof (this.repo as any).resolveProfileId === 'function') {
      return (this.repo as any).resolveProfileId(profileId);
    }
    return profileId;
  }

  private async require(id: string) {
    const f = await this.repo.findById(id);
    if (!f) throw new NotFoundException(`Flow ${id} not found`);
    return f;
  }

  private shouldTouchFlow(flow: { id: string; orchestratorRules?: unknown }, force = false): boolean {
    if (force) {
      this.lastTouchAt.set(flow.id, Date.now());
      return true;
    }
    const rules = (flow.orchestratorRules ?? {}) as FlowOrchestratorRules;
    const leaseSec = rules.leaseTimeoutSeconds;
    const throttleMs =
      leaseSec && leaseSec > 0 ? Math.min(TOUCH_THROTTLE_MS, Math.max(500, (leaseSec * 1000) / 3)) : TOUCH_THROTTLE_MS;
    const now = Date.now();
    const prev = this.lastTouchAt.get(flow.id) ?? 0;
    if (now - prev >= throttleMs) {
      this.lastTouchAt.set(flow.id, now);
      return true;
    }
    return false;
  }

  private async assertFolder(folderId?: string | null) {
    if (!folderId) return null;
    const meta = await this.repo.getFolderMeta(folderId);
    if (!meta) throw new BadRequestException(`Folder ${folderId} does not exist`);
    return meta;
  }

  private uniqueTags(tags?: string[]): string[] {
    return [...new Set((tags ?? []).map((t) => t.trim()).filter(Boolean))];
  }

  private inferProjectSlugFromFolderPath(folderPath?: string | null): string | null {
    if (!folderPath) return null;
    const root = folderPath.trim().toLowerCase().split('.')[0];
    switch (root) {
      case 'space':
        return 'lemon-space';
      case 'arena':
        return 'lemon-universe';
      case 'code':
        return 'lemon-code';
      case 'home':
        return 'home';
      case 'seasons':
        return 'lemon-seasons';
      case 'watchers':
        return 'lemon-watchers';
      case 'media_hub':
        return 'lemon-media-hub';
      case 'ai_neurons':
        return 'lemon-ai';
      case 'workspace':
      case 'focus_modes':
      case 'event_hooks':
      case 'infrastructure':
      case 'archival':
        return 'lemon-core';
      default:
        return null;
    }
  }

  private normalizeProjectSlug(raw?: string | null): string | null | undefined {
    if (raw === undefined) return undefined;
    if (raw === null) return null;
    const cleaned = raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || null;
  }

  private json(v: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
    if (v === undefined) return undefined;
    if (v === null) return Prisma.JsonNull;
    return v as Prisma.InputJsonValue;
  }
}
