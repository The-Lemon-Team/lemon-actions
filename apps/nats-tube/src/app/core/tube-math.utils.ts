import {
  CoreFlowDto,
  DomainVisualMeta,
  EventDomainKind,
  HourActivityBin,
  ProjectedTubeChip,
  StackBusEnvelope,
  TubeEventItem,
  TubeOrientation,
  TubeRulerTick,
  TubeScaleMode,
} from './tube-types';

/** Exact 24-hour flight corridor: +4h approaching future + 20h past wake = 24 hours. */
export const TUBE_FUTURE_HOURS = 4;
export const TUBE_PAST_HOURS = 20;
export const TUBE_TOTAL_HOURS = TUBE_FUTURE_HOURS + TUBE_PAST_HOURS; // 24h
export const TUBE_FUTURE_MS = TUBE_FUTURE_HOURS * 60 * 60 * 1000;
export const TUBE_PAST_MS = TUBE_PAST_HOURS * 60 * 60 * 1000;

/** Position of the Starship NOW portal along the primary axis. */
export const VERTICAL_NOW_PERCENT = 24;
export const HORIZONTAL_NOW_PERCENT = 76;

export const DOMAIN_VISUAL_META: Record<EventDomainKind, DomainVisualMeta> = {
  tasks: {
    kind: 'tasks',
    label: 'Задачи',
    shortLabel: 'Tasks',
    icon: '✅',
    accentHex: '#34d399',
    secondaryHex: '#059669',
    archetype: 'kanban-capsule',
  },
  economy: {
    kind: 'economy',
    label: 'Экономика',
    shortLabel: 'AP/GAP',
    icon: '🪙',
    accentHex: '#facc15',
    secondaryHex: '#ea580c',
    archetype: 'bounty-ticket',
  },
  boards: {
    kind: 'boards',
    label: 'Доски и чат',
    shortLabel: 'Boards',
    icon: '💬',
    accentHex: '#a78bfa',
    secondaryHex: '#6366f1',
    archetype: 'chat-bubble',
  },
  media: {
    kind: 'media',
    label: 'Медиа',
    shortLabel: 'Media',
    icon: '🎬',
    accentHex: '#fb7185',
    secondaryHex: '#e11d48',
    archetype: 'media-frame',
  },
  ai: {
    kind: 'ai',
    label: 'ИИ-агенты',
    shortLabel: 'AI',
    icon: '✨',
    accentHex: '#38bdf8',
    secondaryHex: '#2563eb',
    archetype: 'holo-spark',
  },
  flows: {
    kind: 'flows',
    label: 'Потоки / Дом',
    shortLabel: 'Flows',
    icon: '🌀',
    accentHex: '#2dd4bf',
    secondaryHex: '#0d9488',
    archetype: 'flow-switch',
  },
  scheduler: {
    kind: 'scheduler',
    label: 'План (+4ч)',
    shortLabel: 'План',
    icon: '☄️',
    accentHex: '#fb923c',
    secondaryHex: '#f59e0b',
    archetype: 'comet-plan',
  },
  core: {
    kind: 'core',
    label: 'Шина / Ядро',
    shortLabel: 'Core',
    icon: '⚡',
    accentHex: '#a3e635',
    secondaryHex: '#16a34a',
    archetype: 'telemetry-pill',
  },
};

export const ALL_DOMAINS: readonly DomainVisualMeta[] = Object.values(DOMAIN_VISUAL_META);

export function hashString(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isNoisyBusEvent(env: StackBusEnvelope): boolean {
  const full = `${env.topic} ${env.event}`.toLowerCase();
  return (
    full.includes('heartbeat') ||
    full.includes('shard.metrics') ||
    full.includes('timer_tick')
  );
}

export function classifyBusDomain(env: StackBusEnvelope): EventDomainKind {
  const full = `${env.projectSlug} ${env.domain} ${env.event} ${env.topic}`.toLowerCase();
  if (full.includes('sched') || full.includes('cron') || full.includes('upcoming')) {
    return 'scheduler';
  }
  if (full.includes('task') || full.includes('comment') || full.includes('todo')) {
    return 'tasks';
  }
  if (
    full.includes('econom') ||
    full.includes('ledger') ||
    full.includes('bounty') ||
    full.includes('reward') ||
    full.includes('wallet')
  ) {
    return 'economy';
  }
  if (
    full.includes('board') ||
    full.includes('timeline') ||
    full.includes('note') ||
    full.includes('season') ||
    full.includes('chat')
  ) {
    return 'boards';
  }
  if (full.includes('media') || full.includes('image') || full.includes('video') || full.includes('audio')) {
    return 'media';
  }
  if (full.includes('ai') || full.includes('agent') || full.includes('hero')) {
    return 'ai';
  }
  if (full.includes('home') || full.includes('flow') || full.includes('mutex') || full.includes('status_changed')) {
    return 'flows';
  }
  return 'core';
}

function asRecord(val: unknown): Record<string, unknown> | undefined {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : undefined;
}

function readStr(obj: Record<string, unknown> | undefined, keys: string[]): string | null {
  if (!obj) return null;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return null;
}

export function formatClockTime(ms: number, withSeconds = false): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
    }).format(new Date(ms));
  } catch {
    return '--:--';
  }
}

export function formatShortDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: 'short',
    })
      .format(new Date(ms))
      .replace(/\.$/, '');
  } catch {
    return '';
  }
}

export function formatDayHeading(ms: number, nowMs: number): string {
  const target = new Date(ms);
  const now = new Date(nowMs);
  const tKey = `${target.getFullYear()}-${target.getMonth()}-${target.getDate()}`;
  const nKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const yKey = `${y.getFullYear()}-${y.getMonth()}-${y.getDate()}`;
  const short = formatShortDate(ms);
  if (tKey === nKey) return `Сегодня · ${short}`;
  if (tKey === yKey) return `Вчера · ${short}`;
  return short;
}

export function formatRelativeFlightTime(deltaMs: number): string {
  const absSec = Math.round(Math.abs(deltaMs) / 1000);
  if (absSec < 45) return 'сейчас';
  const mins = Math.round(absSec / 60);
  if (mins < 60) return deltaMs > 0 ? `через ${mins}м` : `${mins}м назад`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  const body = rem > 0 ? `${hrs}ч ${rem}м` : `${hrs}ч`;
  return deltaMs > 0 ? `через ${body}` : `${body} назад`;
}

export function envelopeToTubeEvent(
  env: StackBusEnvelope,
  mediaApiBase: string,
): TubeEventItem {
  const domainKind = classifyBusDomain(env);
  const payload = asRecord(env.payload);
  const nestedTask = asRecord(payload?.['task']);
  const nestedComment = asRecord(payload?.['comment']);
  const nestedAccount = asRecord(payload?.['account']);
  const nestedData = asRecord(payload?.['data']);

  const taskKey =
    readStr(payload, ['key', 'taskKey']) ??
    readStr(nestedTask, ['key']);

  const actorName =
    readStr(payload, ['actorName', 'authorName', 'displayName']) ??
    readStr(nestedComment, ['authorName', 'authorAccountId']) ??
    readStr(nestedAccount, ['displayName', 'handle']) ??
    undefined;

  const flowName = readStr(payload, ['flowName']);
  const prevState = readStr(nestedData, ['previousStatus']);
  const currState = readStr(nestedData, ['currentStatus']);

  let statusBadge: string | undefined;
  if (prevState && currState) {
    statusBadge = `${prevState} → ${currState}`;
  } else if (readStr(nestedTask, ['status'])) {
    statusBadge = readStr(nestedTask, ['status']) ?? undefined;
  } else if (readStr(payload, ['kind'])) {
    statusBadge = readStr(payload, ['kind']) ?? undefined;
  } else if (readStr(payload, ['flowType'])) {
    statusBadge = readStr(payload, ['flowType']) ?? undefined;
  }

  const rawTitle =
    readStr(nestedTask, ['title']) ??
    readStr(nestedComment, ['body']) ??
    flowName ??
    readStr(payload, [
      'title',
      'taskTitle',
      'boardTitle',
      'message',
      'body',
      'appName',
      'folderPath',
      'filename',
      'name',
    ]);

  const shortEvent = env.event.split('.').slice(-1)[0]?.replace(/_/g, ' ') || env.event;

  let title: string;
  if (taskKey && rawTitle) {
    const cleaned = rawTitle.replace(new RegExp(`^${taskKey}[:\\s·-]+`, 'i'), '').trim();
    title = `${taskKey} · ${cleaned || rawTitle}`;
  } else if (rawTitle) {
    title = rawTitle;
  } else {
    title = `${env.projectSlug} · ${shortEvent}`;
  }

  let thumbnailUrl: string | undefined;
  const rawThumb = readStr(payload, ['thumbnailUrl', 'url']);
  if (rawThumb && domainKind === 'media') {
    thumbnailUrl = rawThumb.startsWith('http')
      ? rawThumb
      : `${mediaApiBase.replace(/\/$/, '')}${rawThumb.startsWith('/') ? rawThumb : `/${rawThumb}`}`;
  }

  const timestampMs = Date.parse(env.timestamp) || Date.now();
  return {
    id: env.eventId || `${env.seq ?? 0}-${env.topic}-${timestampMs}`,
    topic: env.topic,
    projectSlug: env.projectSlug || env.sourceApp || 'lemon-core',
    domainKind,
    title: title.length > 56 ? `${title.slice(0, 54)}…` : title,
    subtitle: `${env.projectSlug || 'core'} · ${shortEvent}`,
    timestampMs,
    scheduled: timestampMs > Date.now() + 20_000,
    noisy: isNoisyBusEvent(env),
    badgeText: taskKey ?? undefined,
    statusBadge,
    actorName,
    thumbnailUrl,
    tags: env.tags ?? [],
    raw: env,
  };
}

/**
 * Projects real scheduled Lemon Core flows (orchestratorRules.schedule.windows)
 * into approaching future scheduler chips inside the +4h horizon.
 */
export function buildScheduledFlowEvents(
  flows: readonly CoreFlowDto[],
  nowMs: number,
): TubeEventItem[] {
  const results: TubeEventItem[] = [];
  const nowDate = new Date(nowMs);

  for (const flow of flows) {
    const sched = flow.orchestratorRules?.schedule;
    if (!sched?.enabled || !sched.windows?.length) continue;

    for (const win of sched.windows) {
      const [hh, mm] = (win.start || '').split(':').map(Number);
      if (!Number.isFinite(hh) || !Number.isFinite(mm)) continue;

      for (let dayShift = 0; dayShift <= 1; dayShift += 1) {
        const candidate = new Date(nowDate);
        candidate.setDate(candidate.getDate() + dayShift);
        candidate.setHours(hh, mm, 0, 0);

        const dayOfWeek = candidate.getDay();
        if (win.days && win.days.length > 0 && !win.days.includes(dayOfWeek)) {
          continue;
        }

        const ts = candidate.getTime();
        const delta = ts - nowMs;
        if (delta > 60_000 && delta <= TUBE_FUTURE_MS) {
          results.push({
            id: `flow-sched-${flow.id}-${ts}`,
            topic: `lemon.${flow.projectSlug || 'lemon-core'}.scheduler.window_start`,
            projectSlug: flow.projectSlug || 'lemon-core',
            domainKind: 'scheduler',
            title: flow.name,
            subtitle: `Расписание ${win.start}–${win.end}`,
            timestampMs: ts,
            scheduled: true,
            noisy: false,
            badgeText: win.start,
            statusBadge: flow.type,
            tags: ['scheduler', 'flow', flow.projectSlug || 'lemon-core'],
          });
        }
      }
    }
  }

  return results;
}

/**
 * Maps deltaMs (event.timestampMs - focusMs) onto [3..97] along the flight axis.
 * - Vertical: +4h at top (4%), NOW at 24%, -20h at bottom (96%) — ship flies UPWARD into future.
 * - Horizontal: -20h at left (4%), NOW at 76%, +4h at right (96%) — ship flies RIGHTWARD into future.
 */
export function deltaMsToAxisPct(
  deltaMs: number,
  orientation: TubeOrientation,
  scaleMode: TubeScaleMode,
): number {
  const futureExp = scaleMode === 'warp' ? 0.68 : 1;
  const pastExp = scaleMode === 'warp' ? 0.52 : 1;

  if (orientation === 'vertical') {
    if (deltaMs >= 0) {
      const ratio = Math.min(1, deltaMs / TUBE_FUTURE_MS);
      const curved = Math.pow(ratio, futureExp);
      return Math.max(4, VERTICAL_NOW_PERCENT - curved * (VERTICAL_NOW_PERCENT - 4));
    }
    const ratio = Math.min(1, Math.abs(deltaMs) / TUBE_PAST_MS);
    const curved = Math.pow(ratio, pastExp);
    return Math.min(96, VERTICAL_NOW_PERCENT + curved * (96 - VERTICAL_NOW_PERCENT));
  }

  // Horizontal orientation: past on left (4..76), future on right (76..96)
  if (deltaMs >= 0) {
    const ratio = Math.min(1, deltaMs / TUBE_FUTURE_MS);
    const curved = Math.pow(ratio, futureExp);
    return Math.min(96, HORIZONTAL_NOW_PERCENT + curved * (96 - HORIZONTAL_NOW_PERCENT));
  }
  const ratio = Math.min(1, Math.abs(deltaMs) / TUBE_PAST_MS);
  const curved = Math.pow(ratio, pastExp);
  return Math.max(4, HORIZONTAL_NOW_PERCENT - curved * (HORIZONTAL_NOW_PERCENT - 4));
}

export function buildRulerTicks(
  focusMs: number,
  orientation: TubeOrientation,
  scaleMode: TubeScaleMode,
  isOffCenter = false,
): TubeRulerTick[] {
  const defs: Array<{ id: string; label: string; deltaMs: number; isNow?: boolean; isMajor?: boolean }> = [
    { id: '+4h', label: '+4ч', deltaMs: 4 * 3600_000, isMajor: true },
    { id: '+2h', label: '+2ч', deltaMs: 2 * 3600_000 },
    { id: '+30m', label: '+30м', deltaMs: 30 * 60_000 },
    { id: 'now', label: isOffCenter ? 'ОРБИТА' : 'СЕЙЧАС', deltaMs: 0, isNow: true, isMajor: true },
    { id: '-15m', label: '-15м', deltaMs: -15 * 60_000 },
    { id: '-1h', label: '-1ч', deltaMs: -1 * 3600_000, isMajor: true },
    { id: '-3h', label: '-3ч', deltaMs: -3 * 3600_000 },
    { id: '-6h', label: '-6ч', deltaMs: -6 * 3600_000, isMajor: true },
    { id: '-12h', label: '-12ч', deltaMs: -12 * 3600_000, isMajor: true },
    { id: '-20h', label: '-20ч', deltaMs: -20 * 3600_000, isMajor: true },
  ];

  let lastDate = '';
  return defs.map((d) => {
    const ts = focusMs + d.deltaMs;
    const dateStr = formatShortDate(ts);
    const showDate = d.isNow || d.id === '+4h' || d.id === '-20h' || (lastDate !== '' && dateStr !== lastDate);
    lastDate = dateStr;
    return {
      ...d,
      clockHint: formatClockTime(ts),
      dateHint: showDate ? dateStr : undefined,
      axisPct: deltaMsToAxisPct(d.deltaMs, orientation, scaleMode),
    };
  });
}

/**
 * Projects events into the 24-hour Starship Spiral Tube with helical lanes,
 * burst clustering for high-density slots, and gentle collision separation.
 */
export function projectTubeChips(
  events: readonly TubeEventItem[],
  focusMs: number,
  realNowMs: number,
  orientation: TubeOrientation,
  scaleMode: TubeScaleMode,
  maxChips = 46,
): ProjectedTubeChip[] {
  const inWindow = events.filter((ev) => {
    const delta = ev.timestampMs - focusMs;
    return delta <= TUBE_FUTURE_MS && delta >= -TUBE_PAST_MS;
  });

  // Sort closest to NOW first so live & recent events always get priority
  const sorted = [...inWindow].sort(
    (a, b) => Math.abs(a.timestampMs - focusMs) - Math.abs(b.timestampMs - focusMs),
  );

  // Adaptive age-based clustering:
  // - Near the Starship (< 2.5h): crisp 4-min slots so live/recent events shine individually
  // - Mid wake (2.5h..8h): 35-min slots by domain + project
  // - Deep 24h tail (> 8h): 2-hour slots by domain so the far wake stays airy and never piles up
  const shouldCluster = sorted.length > 18;
  const groups: TubeEventItem[][] = [];

  if (shouldCluster) {
    const bucketMap = new Map<string, TubeEventItem[]>();
    for (const ev of sorted) {
      const absDeltaMs = Math.abs(ev.timestampMs - focusMs);
      const bucketMs =
        absDeltaMs < 2.5 * 3600_000
          ? 4 * 60_000
          : absDeltaMs < 8 * 3600_000
            ? 35 * 60_000
            : 120 * 60_000;
      const bucketSlot = Math.floor(ev.timestampMs / bucketMs);
      const key =
        absDeltaMs >= 8 * 3600_000
          ? `${ev.domainKind}:tail:${bucketSlot}`
          : `${ev.domainKind}:${ev.projectSlug}:${bucketSlot}`;
      const arr = bucketMap.get(key);
      if (arr) {
        arr.push(ev);
      } else {
        bucketMap.set(key, [ev]);
      }
    }
    for (const group of bucketMap.values()) {
      group.sort((a, b) => b.timestampMs - a.timestampMs);
      groups.push(group);
    }
  } else {
    for (const ev of sorted) {
      groups.push([ev]);
    }
  }

  // Re-sort groups by proximity to NOW and cap
  groups.sort(
    (a, b) => Math.abs(a[0].timestampMs - focusMs) - Math.abs(b[0].timestampMs - focusMs),
  );
  const capped = groups.slice(0, maxChips);

  const projected: ProjectedTubeChip[] = capped.map((group) => {
    const lead = group[0];
    const deltaMs = lead.timestampMs - focusMs;
    const rawAxis = deltaMsToAxisPct(deltaMs, orientation, scaleMode);
    const axisPct =
      orientation === 'horizontal'
        ? Math.max(10, Math.min(89, rawAxis))
        : Math.max(6, Math.min(94, rawAxis));

    const h1 = hashString(lead.id);
    const h2 = hashString(`${lead.id}:tilt`);
    const h3 = hashString(`${lead.id}:layer`);

    // Helical spiral wave along the tube axis so chips visibly wind around the glass cylinder
    const helixPhase = (axisPct / 100) * Math.PI * 3.4 + (h1 % 100) * 0.015;
    const helixSin = Math.sin(helixPhase);
    const spread = orientation === 'vertical' ? 23 : 26;
    const center = orientation === 'vertical' ? 46 : 48;
    const jitter = ((h1 % 15) - 7) * 0.85;
    let crossPct = Math.max(18, Math.min(74, center + helixSin * spread + jitter));

    // Starship Keep-Out Zone: keep both the center rocket AND left NOW pill unobstructed!
    const nowAxis = orientation === 'vertical' ? VERTICAL_NOW_PERCENT : HORIZONTAL_NOW_PERCENT;
    if (Math.abs(axisPct - nowAxis) < 9.5 && Math.abs(crossPct - 50) < 20) {
      crossPct = h1 % 2 === 0 ? 31 + (h1 % 4) : 69 + (h1 % 5);
    }

    const tiltDeg = 0; // Crisp, tactile level chips without jittery tilt
    const layer = (h3 % 3) + 1; // 1 = back, 2 = mid, 3 = front
    const scale = layer === 3 ? 1 : layer === 2 ? 0.98 : 0.95;

    const pastRatio = deltaMs < 0 ? Math.abs(deltaMs) / TUBE_PAST_MS : 0;
    const futureRatio = deltaMs > 0 ? deltaMs / TUBE_FUTURE_MS : 0;
    const opacity = Number(
      Math.max(0.5, 1 - pastRatio * 0.38 - futureRatio * 0.14).toFixed(2),
    );

    const meta = DOMAIN_VISUAL_META[lead.domainKind];
    const ageSinceRealNow = Math.abs(lead.timestampMs - realNowMs);

    return {
      event: lead,
      axisPct,
      crossPct,
      tiltDeg,
      scale,
      layer,
      opacity,
      isActiveMoment: Math.abs(deltaMs) <= 4 * 60_000,
      isApproaching: deltaMs > 20_000,
      isJustLaunched: Boolean(lead.isLocalLaunch && ageSinceRealNow < 45_000),
      timeLabel: formatRelativeFlightTime(deltaMs),
      absoluteTime: formatClockTime(lead.timestampMs),
      icon: meta.icon,
      accentHex: meta.accentHex,
      secondaryHex: meta.secondaryHex,
      domainLabel: meta.label,
      clusterCount: group.length,
      clusterEvents: group,
    };
  });

  // Compact 2D anti-overlap separation tuned for smaller tactile rounded-square chips
  projected.sort((a, b) => a.axisPct - b.axisPct);
  const minAxisGap = orientation === 'vertical' ? 4.8 : 10.2;
  const minCrossGap = orientation === 'vertical' ? 19 : 13;
  const nowAxis = orientation === 'vertical' ? VERTICAL_NOW_PERCENT : HORIZONTAL_NOW_PERCENT;

  for (let i = 1; i < projected.length; i += 1) {
    const curr = projected[i];
    for (let j = Math.max(0, i - 4); j < i; j += 1) {
      const prev = projected[j];
      const dAxis = Math.abs(curr.axisPct - prev.axisPct);
      const dCross = Math.abs(curr.crossPct - prev.crossPct);
      if (dAxis < minAxisGap && dCross < minCrossGap) {
        // Move to opposite orbital lane while respecting the Starship Keep-Out Zone
        if (orientation === 'vertical') {
          curr.crossPct = prev.crossPct >= 46 ? 24 + ((i * 5) % 9) : 68 + ((i * 5) % 7);
        } else {
          curr.crossPct = prev.crossPct >= 48 ? 22 + ((i * 7) % 14) : 66 + ((i * 7) % 14);
        }
        // If still colliding in the opposite lane, try center lane (safe away from rocket) or nudge axis
        const stillClose = projected
          .slice(Math.max(0, i - 5), i)
          .some(
            (other) =>
              Math.abs(curr.axisPct - other.axisPct) < minAxisGap * 0.85 &&
              Math.abs(curr.crossPct - other.crossPct) < minCrossGap * 0.8,
          );
        if (stillClose) {
          const farFromShip = Math.abs(curr.axisPct - nowAxis) > 12;
          const centerFree =
            farFromShip &&
            !projected
              .slice(Math.max(0, i - 5), i)
              .some(
                (other) =>
                  Math.abs(curr.axisPct - other.axisPct) < minAxisGap &&
                  Math.abs(48 - other.crossPct) < minCrossGap * 0.85,
              );
          if (centerFree) {
            curr.crossPct = 48;
          } else if (prev.axisPct + minAxisGap * 0.88 <= (orientation === 'horizontal' ? 89 : 92)) {
            curr.axisPct = prev.axisPct + minAxisGap * 0.88;
          } else {
            curr.axisPct = Math.max(8, prev.axisPct - minAxisGap * 0.9);
          }
        }
      }
    }
    // Re-enforce Starship Keep-Out Zone after adjustments
    if (Math.abs(curr.axisPct - nowAxis) < 9 && Math.abs(curr.crossPct - 50) < 18) {
      curr.crossPct = curr.crossPct < 50 ? 31 : 70;
    }
  }

  return projected;
}

/** Builds 24 hourly activity bins (-20h .. +3h) for the 24h Warp Heatmap Rail. */
export function build24HourActivityBins(
  events: readonly TubeEventItem[],
  focusMs: number,
): HourActivityBin[] {
  const bins: Array<{
    deltaHours: number;
    count: number;
    domainCounts: Map<EventDomainKind, number>;
  }> = [];

  for (let h = TUBE_FUTURE_HOURS - 1; h >= -TUBE_PAST_HOURS; h -= 1) {
    bins.push({
      deltaHours: h,
      count: 0,
      domainCounts: new Map(),
    });
  }

  for (const ev of events) {
    const deltaHours = Math.floor((ev.timestampMs - focusMs) / 3600_000);
    const bin = bins.find((b) => b.deltaHours === deltaHours);
    if (!bin) continue;
    bin.count += 1;
    bin.domainCounts.set(ev.domainKind, (bin.domainCounts.get(ev.domainKind) ?? 0) + 1);
  }

  const maxCount = Math.max(1, ...bins.map((b) => b.count));

  return bins.map((b, index) => {
    let topDomain: EventDomainKind = b.deltaHours >= 0 ? 'scheduler' : 'core';
    let topCount = -1;
    for (const [dom, cnt] of b.domainCounts.entries()) {
      if (cnt > topCount) {
        topCount = cnt;
        topDomain = dom;
      }
    }

    const binMs = focusMs + b.deltaHours * 3600_000;
    const label =
      b.deltaHours === 0
        ? '0ч'
        : b.deltaHours > 0
          ? `+${b.deltaHours}ч`
          : `${b.deltaHours}ч`;

    return {
      index,
      deltaHours: b.deltaHours,
      label,
      clockLabel: formatClockTime(binMs),
      count: b.count,
      intensity: b.count === 0 ? 0.08 : Math.max(0.24, Math.min(1, b.count / maxCount)),
      dominantHex: DOMAIN_VISUAL_META[topDomain].accentHex,
      isNowBin: b.deltaHours === 0,
      isFuture: b.deltaHours > 0,
    };
  });
}
