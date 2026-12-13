export type EventDomainKind =
  | 'tasks'
  | 'economy'
  | 'boards'
  | 'media'
  | 'ai'
  | 'flows'
  | 'scheduler'
  | 'core';

export type TubeOrientation = 'vertical' | 'horizontal';
export type TubeViewMode = 'vertical' | 'horizontal' | 'feed';
export type TubeScaleMode = 'warp' | 'linear';
export type ChipDensityMode = 'simple' | 'detailed' | 'orb';
export type TubeThemeKey = 'deep-cosmos' | 'nebula' | 'day-orbit';
export type ServerEnvKey = 'proxy' | 'lan' | 'local' | 'tailscale';
export type TauriWindowPreset = 'cockpit' | 'rail' | 'ribbon';

export interface ServerEnvOption {
  key: ServerEnvKey;
  label: string;
  shortLabel: string;
  coreApiBase: string;
  mediaApiBase: string;
}

export interface StackBusEnvelope<TPayload = Record<string, unknown>> {
  eventId: string;
  seq?: number;
  topic: string;
  projectSlug: string;
  domain: string;
  event: string;
  sourceApp?: string;
  timestamp: string;
  correlationId?: string;
  dedupKey?: string;
  tags?: string[];
  payload?: TPayload;
}

export interface StackBusProjectSummary {
  projectSlug: string;
  publishedCount: number;
  lastEventAt: string | null;
  topics: string[];
}

export interface StackBusStatus {
  driver: 'nats' | 'in-memory';
  connected: boolean;
  streamName: string;
  natsUrl?: string;
  totalPublished: number;
  totalDelivered: number;
  bufferedCount: number;
  projects: StackBusProjectSummary[];
  lastError?: string;
}

export interface CoreFlowScheduleWindow {
  start: string;
  end: string;
  days?: number[];
}

export interface CoreFlowDto {
  id: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  projectSlug?: string;
  orchestratorRules?: {
    schedule?: {
      enabled?: boolean;
      windows?: CoreFlowScheduleWindow[];
    };
  };
}

export interface TubeEventItem {
  id: string;
  topic: string;
  projectSlug: string;
  domainKind: EventDomainKind;
  title: string;
  subtitle: string;
  timestampMs: number;
  scheduled: boolean;
  noisy: boolean;
  isLocalLaunch?: boolean;
  badgeText?: string;
  statusBadge?: string;
  actorName?: string;
  thumbnailUrl?: string;
  tags?: string[];
  raw?: StackBusEnvelope;
}

export interface DomainVisualMeta {
  kind: EventDomainKind;
  label: string;
  shortLabel: string;
  icon: string;
  accentHex: string;
  secondaryHex: string;
  archetype: string;
}

export interface ProjectedTubeChip {
  event: TubeEventItem;
  /** 0..100 along primary flight axis (top->bottom in vertical, left->right in horizontal). */
  axisPct: number;
  /** 0..100 perpendicular position along the spiral helix lane. */
  crossPct: number;
  tiltDeg: number;
  scale: number;
  layer: number;
  opacity: number;
  isActiveMoment: boolean;
  isApproaching: boolean;
  isJustLaunched: boolean;
  timeLabel: string;
  absoluteTime: string;
  icon: string;
  accentHex: string;
  secondaryHex: string;
  domainLabel: string;
  clusterCount: number;
  clusterEvents: TubeEventItem[];
}

export interface TubeRulerTick {
  id: string;
  label: string;
  clockHint: string;
  dateHint?: string;
  axisPct: number;
  deltaMs: number;
  isNow?: boolean;
  isMajor?: boolean;
}

export interface HourActivityBin {
  index: number;
  deltaHours: number;
  label: string;
  clockLabel: string;
  count: number;
  intensity: number;
  dominantHex: string;
  isNowBin: boolean;
  isFuture: boolean;
}

export interface LaunchImpulseRequest {
  mode: 'now' | 'schedule';
  title: string;
  domainKind: EventDomainKind;
  projectSlug: string;
  offsetMinutes: number;
  publishToNats: boolean;
}
