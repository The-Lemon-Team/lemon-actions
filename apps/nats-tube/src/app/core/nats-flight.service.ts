import { HttpClient } from '@angular/common/http';
import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TubeEnvironmentService } from './tube-environment.service';
import {
  build24HourActivityBins,
  buildRulerTicks,
  buildScheduledFlowEvents,
  envelopeToTubeEvent,
  projectTubeChips,
  TUBE_FUTURE_HOURS,
  TUBE_FUTURE_MS,
  TUBE_PAST_HOURS,
  TUBE_PAST_MS,
} from './tube-math.utils';
import {
  ChipDensityMode,
  CoreFlowDto,
  EventDomainKind,
  HourActivityBin,
  LaunchImpulseRequest,
  ProjectedTubeChip,
  StackBusEnvelope,
  StackBusStatus,
  TubeEventItem,
  TubeOrientation,
  TubeRulerTick,
  TubeScaleMode,
  TubeViewMode,
} from './tube-types';

const NOISY_ONLY_PROJECTS = new Set(['projectarium', 'lemon-projectarium', 'lemon-watchers']);
const VIEW_MODE_STORAGE_KEY = 'lemon_nats_tube_view_mode_v1';

function resolveInitialViewMode(): TubeViewMode {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('view');
    if (param === 'feed' || param === 'horizontal' || param === 'vertical') return param;
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === 'feed' || saved === 'horizontal' || saved === 'vertical') return saved;
    } catch {
      // ignore storage errors
    }
  }
  return 'vertical';
}

@Injectable({ providedIn: 'root' })
export class NatsFlightService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly env = inject(TubeEnvironmentService);

  private eventSource: EventSource | null = null;
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private scrubResetTimer: ReturnType<typeof setTimeout> | null = null;
  private centerAnimRaf = 0;
  private recentFrameTimestamps: number[] = [];

  // ── Clock & Navigation State ──
  readonly realNowMs = signal(Date.now());
  /** Time-travel offset in ms relative to real NOW (0 = centered on the Starship NOW). */
  readonly timeOffsetMs = signal(0);
  readonly isScrubbing = signal(false);
  readonly paused = signal(false);

  // ── Visual / UX State ──
  readonly viewMode = signal<TubeViewMode>(resolveInitialViewMode());
  readonly orientation = computed<TubeOrientation>(() =>
    this.viewMode() === 'horizontal' ? 'horizontal' : 'vertical',
  );
  readonly scaleMode = signal<TubeScaleMode>('warp');
  readonly density = signal<ChipDensityMode>('simple');
  readonly showNoisy = signal(false);
  readonly activeDomain = signal<EventDomainKind | 'all'>('all');
  readonly activeProject = signal<string>('all');
  readonly searchQuery = signal('');

  // ── Connection & Telemetry State ──
  readonly connected = signal(false);
  readonly loading = signal(false);
  readonly status = signal<StackBusStatus | null>(null);
  readonly eventsPerMin = signal(0);
  readonly noisySuppressedCount = signal(0);
  readonly lastPulseAt = signal<number>(0);

  // ── Selection & Events Store (noisy stream isolated so heartbeats never trigger stage recompute) ──
  private readonly eventsState = signal<TubeEventItem[]>([]);
  private readonly noisyEventsState = signal<TubeEventItem[]>([]);
  readonly selectedChipId = signal<string | null>(null);
  readonly inspectedCluster = signal<TubeEventItem[] | null>(null);

  // ── Derived Flight Signals ──
  readonly focusMs = computed(() => this.realNowMs() + this.timeOffsetMs());
  readonly isOffCenter = computed(() => Math.abs(this.timeOffsetMs()) > 45_000);

  readonly allEventsCount = computed(() =>
    this.showNoisy()
      ? this.eventsState().length + this.noisyEventsState().length
      : this.eventsState().length,
  );

  readonly availableProjects = computed<string[]>(() => {
    const set = new Set<string>();
    for (const ev of this.eventsState()) {
      if (ev.projectSlug) set.add(ev.projectSlug);
    }
    for (const p of this.status()?.projects ?? []) {
      if (p.projectSlug) set.add(p.projectSlug);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  readonly filteredEvents = computed<TubeEventItem[]>(() => {
    const showNoisy = this.showNoisy();
    const dom = this.activeDomain();
    const proj = this.activeProject();
    const q = this.searchQuery().trim().toLowerCase();
    const source = showNoisy
      ? [...this.eventsState(), ...this.noisyEventsState()]
      : this.eventsState();

    return source.filter((ev) => {
      if (dom !== 'all' && ev.domainKind !== dom) return false;
      if (proj !== 'all' && ev.projectSlug !== proj) return false;
      if (q) {
        const hay = `${ev.title} ${ev.subtitle} ${ev.topic} ${ev.projectSlug} ${ev.actorName ?? ''} ${(ev.tags ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly domainCounts = computed<Record<EventDomainKind, number>>(() => {
    const counts: Record<EventDomainKind, number> = {
      tasks: 0,
      economy: 0,
      boards: 0,
      media: 0,
      ai: 0,
      flows: 0,
      scheduler: 0,
      core: 0,
    };
    const showNoisy = this.showNoisy();
    const focus = this.focusMs();
    const source = showNoisy
      ? [...this.eventsState(), ...this.noisyEventsState()]
      : this.eventsState();
    for (const ev of source) {
      const delta = ev.timestampMs - focus;
      if (delta > TUBE_FUTURE_MS || delta < -TUBE_PAST_MS) continue;
      counts[ev.domainKind] += 1;
    }
    return counts;
  });

  readonly projectedChips = computed<ProjectedTubeChip[]>(() =>
    projectTubeChips(
      this.filteredEvents(),
      this.focusMs(),
      this.realNowMs(),
      this.orientation(),
      this.scaleMode(),
      this.density() === 'orb' ? 68 : this.density() === 'simple' ? 56 : 42,
    ),
  );

  readonly feedEvents = computed<TubeEventItem[]>(() => {
    const focus = this.focusMs();
    return this.filteredEvents()
      .filter((ev) => {
        const delta = ev.timestampMs - focus;
        return delta <= TUBE_FUTURE_MS && delta >= -TUBE_PAST_MS;
      })
      .sort((a, b) => b.timestampMs - a.timestampMs)
      .slice(0, 260);
  });

  readonly rulerTicks = computed<TubeRulerTick[]>(() =>
    buildRulerTicks(this.focusMs(), this.orientation(), this.scaleMode(), this.isOffCenter()),
  );

  readonly activityBins = computed<HourActivityBin[]>(() =>
    build24HourActivityBins(this.filteredEvents(), this.focusMs()),
  );

  readonly selectedEvent = computed<TubeEventItem | null>(() => {
    const id = this.selectedChipId();
    if (!id) return null;
    return (
      this.eventsState().find((ev) => ev.id === id) ??
      this.noisyEventsState().find((ev) => ev.id === id) ??
      null
    );
  });

  constructor() {
    this.clockTimer = setInterval(() => {
      if (!this.paused()) {
        this.realNowMs.set(Date.now());
      }
      this.recomputeRpm();
    }, 3_000);
  }

  async connect(): Promise<void> {
    this.disconnectStream();
    this.loading.set(true);

    const busBase = this.env.busApiBase();
    const coreBase = this.env.coreApiBase();
    const mediaBase = this.env.mediaApiBase();

    try {
      const [statusRes, latestProbe, flowsRes] = await Promise.all([
        firstValueFrom(this.http.get<StackBusStatus>(`${busBase}/status`)).catch(() => null),
        firstValueFrom(this.http.get<StackBusEnvelope[]>(`${busBase}/replay?limit=1`)).catch(() => []),
        firstValueFrom(this.http.get<CoreFlowDto[]>(`${coreBase}/flows`)).catch(() => []),
      ]);

      this.status.set(statusRes);
      this.connected.set(Boolean(statusRes?.connected));

      const lastSeq = latestProbe?.[0]?.seq ?? 0;
      const since24hSeq = Math.max(1, lastSeq - 45_000);

      // Discover projects to replay deeply across 24h so heartbeats don't hide meaningful events
      const discovered = new Set<string>([
        'lemon-tasks',
        'home',
        'media-hub',
        'lemon-boards',
        'lemon-economy',
        'lemon-ai-service',
      ]);
      for (const proj of statusRes?.projects ?? []) {
        if (!NOISY_ONLY_PROJECTS.has(proj.projectSlug) && proj.publishedCount < 5000) {
          discovered.add(proj.projectSlug);
        }
      }

      const replayCalls = [
        firstValueFrom(this.http.get<StackBusEnvelope[]>(`${busBase}/replay?limit=60`)).catch(() => []),
        ...Array.from(discovered).map((slug) =>
          firstValueFrom(
            this.http.get<StackBusEnvelope[]>(
              `${busBase}/replay?projectSlug=${encodeURIComponent(slug)}&sinceSeq=${since24hSeq}&limit=250`,
            ),
          ).catch(() => []),
        ),
      ];

      const batches = await Promise.all(replayCalls);
      const envelopes = batches.flat();
      const mapped = envelopes.map((env) => envelopeToTubeEvent(env, mediaBase));

      const now = Date.now();
      const scheduledFlows = buildScheduledFlowEvents(flowsRes ?? [], now);
      const fallbackScheduled =
        scheduledFlows.length >= 2 ? [] : this.buildAmbientScheduledMarkers(now);

      const meaningfulCount = mapped.filter((e) => !e.noisy && Math.abs(e.timestampMs - now) <= TUBE_PAST_MS).length;
      const demoFallback = meaningfulCount < 3 ? this.buildWarmupShowcaseEvents(now) : [];

      this.mergeEvents([...scheduledFlows, ...fallbackScheduled, ...mapped, ...demoFallback]);
    } catch {
      this.connected.set(false);
      const now = Date.now();
      this.mergeEvents([
        ...this.buildAmbientScheduledMarkers(now),
        ...this.buildWarmupShowcaseEvents(now),
      ]);
    } finally {
      this.loading.set(false);
    }

    this.openSseStream(busBase, mediaBase);
  }

  /** Smoothly warps camera back to the Ship / СЕЙЧАС (GEN-8: "Поиск центра сцены"). */
  returnToCenter(): void {
    this.stopCenterAnim();
    const startOffset = this.timeOffsetMs();
    if (Math.abs(startOffset) < 1000 || typeof requestAnimationFrame === 'undefined') {
      this.timeOffsetMs.set(0);
      this.realNowMs.set(Date.now());
      return;
    }

    const duration = 520;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      this.timeOffsetMs.set(Math.round(startOffset * (1 - eased)));
      if (p < 1) {
        this.centerAnimRaf = requestAnimationFrame(tick);
      } else {
        this.centerAnimRaf = 0;
        this.timeOffsetMs.set(0);
        this.realNowMs.set(Date.now());
      }
    };
    this.centerAnimRaf = requestAnimationFrame(tick);
  }

  shiftTimeOffsetMs(deltaMs: number): void {
    this.stopCenterAnim();
    this.isScrubbing.set(true);
    if (this.scrubResetTimer) clearTimeout(this.scrubResetTimer);
    this.scrubResetTimer = setTimeout(() => this.isScrubbing.set(false), 160);
    const clamped = Math.max(-TUBE_PAST_MS, Math.min(TUBE_FUTURE_MS, this.timeOffsetMs() + deltaMs));
    this.timeOffsetMs.set(clamped);
  }

  jumpToRelativeHours(deltaHours: number): void {
    this.stopCenterAnim();
    const clamped = Math.max(-TUBE_PAST_HOURS, Math.min(TUBE_FUTURE_HOURS, deltaHours));
    this.timeOffsetMs.set(clamped * 3600_000);
  }

  /** Launches either a live message at NOW or an approaching scheduler note in +4h. */
  async launchImpulse(req: LaunchImpulseRequest): Promise<void> {
    const now = Date.now();
    const title = req.title.trim();
    if (!title) return;

    const isScheduled = req.mode === 'schedule' && req.offsetMinutes > 0;
    const targetMs = isScheduled ? now + req.offsetMinutes * 60_000 : now;
    const domain: EventDomainKind = isScheduled ? 'scheduler' : req.domainKind;
    const slug = req.projectSlug.trim() || 'lemon-core';
    const eventName = isScheduled ? 'scheduled_note' : 'tube_impulse';
    const topic = `lemon.${slug}.${domain}.${eventName}`;

    if (req.publishToNats && !isScheduled) {
      try {
        await firstValueFrom(
          this.http.post(`${this.env.busApiBase()}/publish`, {
            projectSlug: slug,
            domain,
            event: eventName,
            sourceApp: 'lemon-nats-tube',
            tags: ['nats-tube', domain, 'ship-launch'],
            payload: {
              title,
              launchedFrom: 'lemon-nats-tube',
              launchedAt: new Date(now).toISOString(),
            },
          }),
        );
      } catch {
        // Fallback to local flight chip even if API publish fails
      }
    }

    const item: TubeEventItem = {
      id: `launch-${now}-${Math.random().toString(36).slice(2, 7)}`,
      topic,
      projectSlug: slug,
      domainKind: domain,
      title,
      subtitle: isScheduled
        ? `План · +${req.offsetMinutes}м · летит к кораблю`
        : `${slug} · запуск с корабля`,
      timestampMs: targetMs,
      scheduled: isScheduled,
      noisy: false,
      isLocalLaunch: true,
      badgeText: isScheduled ? `+${req.offsetMinutes}м` : 'LAUNCH',
      statusBadge: req.publishToNats && !isScheduled ? 'NATS LIVE' : 'LOCAL',
      tags: ['nats-tube', domain],
    };

    this.mergeEvents([item]);
    this.lastPulseAt.set(now);
    this.realNowMs.set(now);
    if (this.isOffCenter()) {
      this.returnToCenter();
    }
  }

  spawnDemoWave(): void {
    const now = Date.now();
    const presets: Array<Omit<TubeEventItem, 'id' | 'timestampMs'>> = [
      {
        topic: 'lemon.lemon-tasks.tasks.task_updated',
        projectSlug: 'lemon-tasks',
        domainKind: 'tasks',
        title: 'GEN-8: Корабль NATS-трубы вышел на 24ч орбиту',
        subtitle: 'lemon-tasks · task updated',
        scheduled: false,
        noisy: false,
        isLocalLaunch: true,
        badgeText: 'GEN-8',
        statusBadge: 'IN_PROGRESS',
        actorName: 'Джинни',
      },
      {
        topic: 'lemon.lemon-economy.bounty.reward',
        projectSlug: 'lemon-economy',
        domainKind: 'economy',
        title: '+2000 AP · Прототип Спиральной трубы',
        subtitle: 'lemon-economy · bounty',
        scheduled: false,
        noisy: false,
        isLocalLaunch: true,
        badgeText: '+2000 AP',
        actorName: 'Эмитент',
      },
      {
        topic: 'lemon.lemon-boards.notes.created',
        projectSlug: 'lemon-boards',
        domainKind: 'boards',
        title: 'Алиса: Какие сочные чипсы летят мимо корабля!',
        subtitle: 'lemon-boards · note created',
        scheduled: false,
        noisy: false,
        isLocalLaunch: true,
        actorName: 'Алиса',
      },
      {
        topic: 'lemon.lemon-ai-service.ai.job_completed',
        projectSlug: 'lemon-ai-service',
        domainKind: 'ai',
        title: 'Агент синтезировал дайджест событий за 24ч',
        subtitle: 'lemon-ai · job completed',
        scheduled: false,
        noisy: false,
        isLocalLaunch: true,
        badgeText: 'AI',
        actorName: 'Анси',
      },
      {
        topic: 'lemon.home.flow.status_changed',
        projectSlug: 'home',
        domainKind: 'flows',
        title: 'Вечерний свет и орбитальный режим',
        subtitle: 'home · status changed',
        scheduled: false,
        noisy: false,
        isLocalLaunch: true,
        statusBadge: 'INACTIVE → ACTIVE',
      },
    ];
    const pick = presets[Math.floor(Math.random() * presets.length)];
    this.mergeEvents([
      {
        ...pick,
        id: `wave-${now}-${Math.random().toString(36).slice(2, 6)}`,
        timestampMs: now + Math.round((Math.random() - 0.35) * 40_000),
      },
    ]);
    this.lastPulseAt.set(now);
    this.realNowMs.set(now);
  }

  selectChip(chip: ProjectedTubeChip | null): void {
    if (!chip) {
      this.selectedChipId.set(null);
      this.inspectedCluster.set(null);
      return;
    }
    if (this.selectedChipId() === chip.event.id) {
      this.selectedChipId.set(null);
      this.inspectedCluster.set(null);
      return;
    }
    this.selectedChipId.set(chip.event.id);
    this.inspectedCluster.set(chip.clusterEvents.length > 1 ? chip.clusterEvents : null);
  }

  setViewMode(mode: TubeViewMode): void {
    this.viewMode.set(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }

  inspectEventDirect(ev: TubeEventItem): void {
    this.selectedChipId.set(this.selectedChipId() === ev.id ? null : ev.id);
    this.inspectedCluster.set(null);
  }

  ngOnDestroy(): void {
    this.disconnectStream();
    this.stopCenterAnim();
    if (this.clockTimer) clearInterval(this.clockTimer);
    if (this.scrubResetTimer) clearTimeout(this.scrubResetTimer);
  }

  private openSseStream(busBase: string, mediaBase: string): void {
    if (typeof EventSource === 'undefined') return;
    try {
      const es = new EventSource(`${busBase}/stream`);
      es.onopen = () => this.connected.set(true);
      es.onmessage = (msg) => {
        try {
          const envelope = JSON.parse(msg.data) as StackBusEnvelope;
          const now = Date.now();
          this.recentFrameTimestamps.push(now);
          this.lastPulseAt.set(now);

          const item = envelopeToTubeEvent(envelope, mediaBase);
          if (item.noisy) {
            this.noisySuppressedCount.update((c) => c + 1);
          }
          this.mergeEvents([item]);
          this.recomputeRpm();
        } catch {
          // ignore malformed SSE frame
        }
      };
      es.onerror = () => {
        // EventSource automatically retries; keep already loaded 24h events visible
      };
      this.eventSource = es;
    } catch {
      // ignore SSE errors
    }
  }

  private disconnectStream(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  private stopCenterAnim(): void {
    if (this.centerAnimRaf && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.centerAnimRaf);
      this.centerAnimRaf = 0;
    }
  }

  private recomputeRpm(): void {
    const cutoff = Date.now() - 60_000;
    this.recentFrameTimestamps = this.recentFrameTimestamps.filter((ts) => ts >= cutoff);
    this.eventsPerMin.set(this.recentFrameTimestamps.length);
  }

  private mergeEvents(incoming: TubeEventItem[]): void {
    const now = Date.now();
    const minTs = now - TUBE_PAST_MS - 30 * 60_000;
    const maxTs = now + TUBE_FUTURE_MS + 30 * 60_000;

    const incomingSignal: TubeEventItem[] = [];
    const incomingNoisy: TubeEventItem[] = [];
    for (const next of incoming) {
      if (next.timestampMs < minTs || next.timestampMs > maxTs) continue;
      if (next.noisy) {
        incomingNoisy.push(next);
      } else {
        incomingSignal.push(next);
      }
    }

    if (incomingSignal.length > 0) {
      const map = new Map<string, TubeEventItem>();
      for (const existing of this.eventsState()) {
        if (existing.timestampMs >= minTs && existing.timestampMs <= maxTs) {
          map.set(existing.id, existing);
        }
      }
      for (const next of incomingSignal) {
        map.set(next.id, next);
      }
      const sorted = Array.from(map.values())
        .sort((a, b) => b.timestampMs - a.timestampMs)
        .slice(0, 420);
      this.eventsState.set(sorted);
    }

    if (incomingNoisy.length > 0) {
      const nMap = new Map<string, TubeEventItem>();
      for (const existing of this.noisyEventsState()) {
        if (existing.timestampMs >= minTs && existing.timestampMs <= maxTs) {
          nMap.set(existing.id, existing);
        }
      }
      for (const next of incomingNoisy) {
        nMap.set(next.id, next);
      }
      const sortedNoisy = Array.from(nMap.values())
        .sort((a, b) => b.timestampMs - a.timestampMs)
        .slice(0, 60);
      this.noisyEventsState.set(sortedNoisy);
    }
  }

  private buildAmbientScheduledMarkers(now: number): TubeEventItem[] {
    return [
      {
        id: 'sched-seasons-pulse',
        topic: 'lemon.lemon-seasons.scheduler.feed_sync',
        projectSlug: 'lemon-seasons',
        domainKind: 'scheduler',
        title: 'Синхронизация лент Lemon Seasons',
        subtitle: 'scheduler · плановый импульс',
        timestampMs: now + 38 * 60_000,
        scheduled: true,
        noisy: false,
        badgeText: '+38м',
        statusBadge: 'CRON',
      },
      {
        id: 'sched-dna-digest',
        topic: 'lemon.lemon-boards.scheduler.dna_digest',
        projectSlug: 'lemon-boards',
        domainKind: 'scheduler',
        title: 'Дневной срез DNA-досок',
        subtitle: 'scheduler · встреча у центра',
        timestampMs: now + 115 * 60_000,
        scheduled: true,
        noisy: false,
        badgeText: '+1ч 55м',
        statusBadge: 'PLAN',
      },
      {
        id: 'sched-core-compaction',
        topic: 'lemon.lemon-core.scheduler.bus_checkpoint',
        projectSlug: 'lemon-core',
        domainKind: 'scheduler',
        title: 'Чекпоинт потоков Lemon Core',
        subtitle: 'scheduler · орбита +3ч',
        timestampMs: now + 195 * 60_000,
        scheduled: true,
        noisy: false,
        badgeText: '+3ч 15м',
        statusBadge: 'CORE',
      },
    ];
  }

  private buildWarmupShowcaseEvents(now: number): TubeEventItem[] {
    return [
      {
        id: 'warmup-task-1',
        topic: 'lemon.lemon-tasks.tasks.task_updated',
        projectSlug: 'lemon-tasks',
        domainKind: 'tasks',
        title: 'GEN-8: Запуск Спиральной трубы 24ч',
        subtitle: 'lemon-tasks · task updated',
        timestampMs: now - 14 * 60_000,
        scheduled: false,
        noisy: false,
        badgeText: 'GEN-8',
        statusBadge: 'IN_PROGRESS',
        actorName: 'Джинни',
      },
      {
        id: 'warmup-flow-1',
        topic: 'lemon.home.flow.status_changed',
        projectSlug: 'home',
        domainKind: 'flows',
        title: 'Утренний цикл потоков дома',
        subtitle: 'home · status changed',
        timestampMs: now - 2.4 * 3600_000,
        scheduled: false,
        noisy: false,
        statusBadge: 'INACTIVE → ACTIVE',
      },
      {
        id: 'warmup-media-1',
        topic: 'lemon.media-hub.media.created',
        projectSlug: 'media-hub',
        domainKind: 'media',
        title: 'Загружен арт персонажа для витрины',
        subtitle: 'media-hub · created',
        timestampMs: now - 6.5 * 3600_000,
        scheduled: false,
        noisy: false,
        statusBadge: 'IMAGE',
      },
      {
        id: 'warmup-econ-1',
        topic: 'lemon.lemon-economy.bounty.reward',
        projectSlug: 'lemon-economy',
        domainKind: 'economy',
        title: '+1200 AP · Интеграция шины NATS',
        subtitle: 'lemon-economy · reward',
        timestampMs: now - 13 * 3600_000,
        scheduled: false,
        noisy: false,
        badgeText: '+1200 AP',
      },
    ];
  }
}
