import {
  ProjectMapCounts,
  ProjectMapDependencyKind,
  ProjectMapEdge,
  ProjectMapLayoutMode,
  ProjectMapNode,
  ProjectMapNodeAppSummary,
  ProjectMapSnapshot,
  ProjectariumApp,
  ProjectariumProject,
  UniverseInternalAppInfo,
} from '../types/projectarium.types';

export const DEFAULT_UNIVERSE_INTERNAL_APPS: readonly UniverseInternalAppInfo[] = [
  {
    id: 'universe:party-hub',
    name: 'Party Suite Hub',
    route: '/party',
    category: 'hub',
    description: 'Игровое лобби, выбор режимов и мультикомнатный SSE-оркестратор',
    icon: 'celebration',
    accentColor: '#8b5cf6',
    dependsOn: ['lemon-universe', 'lemon-heroes', 'lemon-themes'],
  },
  {
    id: 'universe:arena',
    name: 'Neuron Arena',
    route: '/party/field',
    category: 'game',
    description: 'Игровое поле, Combine & Versus баттлы с живым голосованием',
    icon: 'swords',
    accentColor: '#a855f7',
    dependsOn: ['lemon-universe', 'lemon-heroes', 'universe:party-hub'],
  },
  {
    id: 'universe:chrono-cloud',
    name: 'Chrono-Cloud',
    route: '/party/cloud',
    category: 'game',
    description: 'Хроно-облако левитации: дневной таймлайн и реплики 30 персонажей',
    icon: 'cloud',
    accentColor: '#f59e0b',
    dependsOn: ['lemon-universe', 'lemon-heroes', 'lemon-seasons', 'universe:timelines'],
  },
  {
    id: 'universe:desire-cards',
    name: 'Desire Cards Deck',
    route: '/party/cards',
    category: 'game',
    description: 'Колода карточек досуга и конструктор активностей компании',
    icon: 'style',
    accentColor: '#d97706',
    dependsOn: ['lemon-universe', 'universe:arena'],
  },
  {
    id: 'universe:voice-studio',
    name: 'Voice Studio & AI Dataset',
    route: '/party/chronicle',
    category: 'game',
    description: 'Запись живых аудио-реплик, хроника споров и AI-датасет',
    icon: 'spatial_audio_off',
    accentColor: '#10b981',
    dependsOn: ['lemon-universe', 'lemon-media-hub', 'lemon-ai-service'],
  },
  {
    id: 'universe:roulette',
    name: 'Fortune Roulette',
    route: '/party/roulette',
    category: 'game',
    description: 'Колесо Фортуны: случайные сюжеты и быстрый старт спора на Арене',
    icon: 'casino',
    accentColor: '#f43f5e',
    dependsOn: ['lemon-universe', 'universe:arena', 'universe:desire-cards'],
  },
  {
    id: 'universe:timelines',
    name: 'TimeLines App',
    route: '/timelines',
    category: 'productivity',
    description: 'Дневники, PostgreSQL ltree ветки, сводки агентов, Seasons sync и MCP',
    icon: 'view_timeline',
    accentColor: '#0ea5e9',
    dependsOn: ['lemon-universe', 'lemon-seasons', 'lemon-media-hub', 'actions'],
  },
  {
    id: 'universe:proposals',
    name: 'Proposals Exchange',
    route: '/proposals',
    category: 'governance',
    description: 'Биржа предложений, ставки башен (Air/Earth/Water/Fire) и вердикты',
    icon: 'lightbulb',
    accentColor: '#eab308',
    dependsOn: ['lemon-universe', 'lemon-heroes', 'lemon-economy'],
  },
];

interface CanonicalVectorSpec {
  id: string;
  source: string;
  target: string;
  kind: ProjectMapDependencyKind;
  label: string;
  protocol?: string;
  bidirectional?: boolean;
  weight?: number;
}

const ECOSYSTEM_DEPENDENCY_VECTORS: readonly CanonicalVectorSpec[] = [
  // Lemon Actions & Projectarium Core vectors
  {
    id: 'vec-actions-seasons',
    source: 'actions',
    target: 'seasons',
    kind: 'BRIDGE',
    label: 'Projectarium Workspace Sync',
    protocol: '@lemon/seasons-neurons · :3001',
    bidirectional: true,
    weight: 3,
  },
  {
    id: 'vec-actions-media',
    source: 'actions',
    target: 'lemon-media-hub',
    kind: 'SDK',
    label: 'Media Neurons Admin',
    protocol: '@lemon/media-hub-neurons · :3005',
    weight: 2,
  },
  {
    id: 'vec-actions-ai',
    source: 'actions',
    target: 'lemon-ai-service',
    kind: 'SDK',
    label: 'Umniy Lemon AI',
    protocol: '@lemon/ai-neurons · :3006',
    weight: 2,
  },
  {
    id: 'vec-actions-universe',
    source: 'actions',
    target: 'lemon-universe',
    kind: 'BRIDGE',
    label: 'Timelines Chronicle Sync',
    protocol: 'HTTP Sync · :3010',
    bidirectional: true,
    weight: 2,
  },
  {
    id: 'vec-actions-nats',
    source: 'actions',
    target: 'infra:nats-bus',
    kind: 'BUS',
    label: 'Core Shards & Projectarium Bus',
    protocol: 'NATS JetStream · :4222',
    bidirectional: true,
    weight: 3,
  },

  // Lemon Universe external dependency vectors
  {
    id: 'vec-universe-heroes',
    source: 'lemon-universe',
    target: 'lemon-heroes',
    kind: 'SDK',
    label: 'HeroesBridge & Roster',
    protocol: '@lemon/heroes-sdk · :3050 / :4250',
    weight: 3,
  },
  {
    id: 'vec-universe-seasons',
    source: 'lemon-universe',
    target: 'seasons',
    kind: 'BRIDGE',
    label: 'SeasonsBridge Timeline Sync',
    protocol: '@lemon/seasons-neurons · :3001',
    bidirectional: true,
    weight: 3,
  },
  {
    id: 'vec-universe-media',
    source: 'lemon-universe',
    target: 'lemon-media-hub',
    kind: 'SDK',
    label: 'Media Upload & Voice Assets',
    protocol: '@lemon/media-hub-neurons · :3005',
    weight: 2,
  },
  {
    id: 'vec-universe-themes',
    source: 'lemon-universe',
    target: 'infra:lemon-themes',
    kind: 'SDK',
    label: 'Atom & Slate Design Tokens',
    protocol: '@lemon/themes',
    weight: 1,
  },
  {
    id: 'vec-universe-mcp',
    source: 'lemon-universe',
    target: 'actions',
    kind: 'MCP',
    label: 'Port Shield & Stand Links',
    protocol: 'MCP :4320 · REST :3200',
    weight: 2,
  },

  // Lemon Heroes, Tasks, Economy, Watchers, HUD vectors
  {
    id: 'vec-heroes-seasons',
    source: 'lemon-heroes',
    target: 'seasons',
    kind: 'SDK',
    label: 'Hero Feeds',
    protocol: '@lemon/seasons-neurons · :3001',
    weight: 2,
  },
  {
    id: 'vec-heroes-media',
    source: 'lemon-heroes',
    target: 'lemon-media-hub',
    kind: 'SDK',
    label: 'Avatar & Asset Pipelines',
    protocol: '@lemon/media-hub-neurons · :3005',
    weight: 2,
  },
  {
    id: 'vec-heroes-themes',
    source: 'lemon-heroes',
    target: 'infra:lemon-themes',
    kind: 'SDK',
    label: 'Theme Tokens',
    protocol: '@lemon/themes',
    weight: 1,
  },
  {
    id: 'vec-tasks-actions',
    source: 'lemon-tasks',
    target: 'actions',
    kind: 'SDK',
    label: 'Flow Combinator SDK',
    protocol: '@lemon/core-combinator-sdk',
    weight: 2,
  },
  {
    id: 'vec-tasks-seasons',
    source: 'lemon-tasks',
    target: 'seasons',
    kind: 'SDK',
    label: 'Task Feeds',
    protocol: '@lemon/seasons-neurons',
    weight: 2,
  },
  {
    id: 'vec-tasks-media',
    source: 'lemon-tasks',
    target: 'lemon-media-hub',
    kind: 'SDK',
    label: 'Task Attachments',
    protocol: '@lemon/media-hub-neurons',
    weight: 1,
  },
  {
    id: 'vec-tasks-nats',
    source: 'lemon-tasks',
    target: 'infra:nats-bus',
    kind: 'BUS',
    label: 'Task Events',
    protocol: 'NATS · :4222',
    weight: 2,
  },
  {
    id: 'vec-economy-nats',
    source: 'lemon-economy',
    target: 'infra:nats-bus',
    kind: 'BUS',
    label: 'Ledger & AP/GAP/FP Bus',
    protocol: 'NATS · :4222',
    weight: 2,
  },
  {
    id: 'vec-economy-actions',
    source: 'lemon-economy',
    target: 'actions',
    kind: 'MCP',
    label: 'Economy MCP & Port Shield',
    protocol: 'MCP :4329 · :3200',
    weight: 2,
  },
  {
    id: 'vec-watchers-actions',
    source: 'lemon-watchers',
    target: 'actions',
    kind: 'API',
    label: 'Dedicated Core Shard',
    protocol: 'Core Combinator · :3040',
    weight: 2,
  },
  {
    id: 'vec-watchers-ai',
    source: 'lemon-watchers',
    target: 'lemon-ai-service',
    kind: 'API',
    label: 'News AI Enrichment',
    protocol: 'HTTP · :3006',
    weight: 2,
  },
  {
    id: 'vec-watchers-media',
    source: 'lemon-watchers',
    target: 'lemon-media-hub',
    kind: 'API',
    label: 'Cover Generation',
    protocol: 'HTTP · :3005',
    weight: 2,
  },
  {
    id: 'vec-watchers-seasons',
    source: 'lemon-watchers',
    target: 'seasons',
    kind: 'BRIDGE',
    label: 'Moderation Candidate Feed',
    protocol: '@lenta/lemon-bus',
    weight: 2,
  },
  {
    id: 'vec-hud-actions',
    source: 'lemon-hud',
    target: 'actions',
    kind: 'API',
    label: 'Ecosystem Telemetry',
    protocol: 'Projectarium REST · :3200',
    weight: 2,
  },
  {
    id: 'vec-hud-themes',
    source: 'lemon-hud',
    target: 'infra:lemon-themes',
    kind: 'SDK',
    label: 'HUD Glass Theme',
    protocol: '@lemon/themes',
    weight: 1,
  },
  {
    id: 'vec-seasons-media',
    source: 'seasons',
    target: 'lemon-media-hub',
    kind: 'API',
    label: 'Feed Media Delivery',
    protocol: 'HTTP · :3005',
    weight: 2,
  },
  {
    id: 'vec-ai-nats',
    source: 'lemon-ai-service',
    target: 'infra:nats-bus',
    kind: 'BUS',
    label: 'AI Job Events',
    protocol: 'NATS · :4222',
    weight: 1,
  },
  {
    id: 'vec-media-nats',
    source: 'lemon-media-hub',
    target: 'infra:nats-bus',
    kind: 'BUS',
    label: 'media.created / ready',
    protocol: 'NATS · :4222',
    weight: 2,
  },
];

interface KnownStandMeta {
  canonicalSlug: string;
  label: string;
  group: ProjectMapNode['group'];
  icon: string;
  color: string;
  defaultPorts?: number[];
  domain?: string;
  stack?: string[];
}

const KNOWN_ECOSYSTEM_META: readonly KnownStandMeta[] = [
  {
    canonicalSlug: 'actions',
    label: 'Lemon Actions · Projectarium',
    group: 'core',
    icon: 'domain',
    color: '#eab308',
    defaultPorts: [3000, 3200, 4201, 4205, 5432, 5436],
    domain: 'Core Combinator, Port Shield & Projectarium Cockpit',
    stack: ['Angular 18', 'NestJS', 'PostgreSQL', 'NATS'],
  },
  {
    canonicalSlug: 'lemon-universe',
    label: 'Lemon Universe',
    group: 'universe',
    icon: 'sports_esports',
    color: '#8b5cf6',
    defaultPorts: [3010, 4210, 4320, 5442],
    domain: 'TimeLines, Party Games, Neuron Arena & Proposals',
    stack: ['Angular 18', 'NestJS', 'PostgreSQL ltree', 'MCP'],
  },
  {
    canonicalSlug: 'seasons',
    label: 'Lemon Seasons',
    group: 'domain',
    icon: 'calendar_month',
    color: '#f59e0b',
    defaultPorts: [8090, 3001, 5173, 5174, 5175, 5435],
    domain: 'Streams, Feeds, CMS & Calendar Engine',
    stack: ['React/Vite', 'NestJS', 'PostgreSQL', 'Nginx'],
  },
  {
    canonicalSlug: 'lemon-heroes',
    label: 'Lemon Heroes',
    group: 'domain',
    icon: 'diversity_3',
    color: '#ec4899',
    defaultPorts: [3050, 4250, 4350, 5445],
    domain: '30 Character Profiles, Voices & Heroes SDK',
    stack: ['Angular', 'NestJS', '@lemon/heroes-sdk'],
  },
  {
    canonicalSlug: 'lemon-media-hub',
    label: 'Lemon Media Hub',
    group: 'domain',
    icon: 'perm_media',
    color: '#06b6d4',
    defaultPorts: [3005, 5440],
    domain: 'Media Pipeline, Covers & Asset Storage',
    stack: ['NestJS', 'PostgreSQL', 'Media Neurons'],
  },
  {
    canonicalSlug: 'lemon-ai-service',
    label: 'Lemon AI Service',
    group: 'domain',
    icon: 'auto_awesome',
    color: '#14b8a6',
    defaultPorts: [3006, 5441],
    domain: 'Umniy Lemon AI Enrichment & Inference',
    stack: ['NestJS', 'PostgreSQL', 'AI Neurons'],
  },
  {
    canonicalSlug: 'lemon-economy',
    label: 'Lemon Economy',
    group: 'domain',
    icon: 'payments',
    color: '#22c55e',
    defaultPorts: [3020, 4220, 4329, 5443],
    domain: 'AP / GAP / FP Bounties & Ledger',
    stack: ['Angular', 'NestJS', 'MCP', 'NATS'],
  },
  {
    canonicalSlug: 'lemon-tasks',
    label: 'Lemon Tasks',
    group: 'domain',
    icon: 'task_alt',
    color: '#3b82f6',
    defaultPorts: [3030, 4230, 4330, 5444],
    domain: 'Tasks Backlog & Combinator Execution',
    stack: ['Angular', 'NestJS', 'MCP', 'NATS'],
  },
  {
    canonicalSlug: 'lemon-watchers',
    label: 'Lemon Watchers',
    group: 'domain',
    icon: 'visibility',
    color: '#f97316',
    defaultPorts: [3040, 4200, 5182],
    domain: 'Reactive News Aggregation & Pre-Moderation',
    stack: ['NestJS Shard', 'Angular 21', 'RxJS'],
  },
  {
    canonicalSlug: 'lemon-hud',
    label: 'Lemon HUD',
    group: 'domain',
    icon: 'dashboard_customize',
    color: '#a3e635',
    defaultPorts: [4325],
    domain: 'Transparent Desktop Widget Board & Launcher',
    stack: ['Angular 21', 'Tauri v2', 'Rust'],
  },
  {
    canonicalSlug: 'sportdrop',
    label: 'Sportdrop',
    group: 'domain',
    icon: 'podcasts',
    color: '#64748b',
    defaultPorts: [4311, 8443, 443],
    domain: 'Streaming Relay & Tailscale Mesh',
    stack: ['Go', 'WebRTC', 'Tailscale'],
  },
];

const SLUG_ALIASES: Record<string, string> = {
  'lemon-actions': 'actions',
  actions: 'actions',
  'lemon-seasons': 'seasons',
  seasons: 'seasons',
  'lemon-universe': 'lemon-universe',
  universe: 'lemon-universe',
  'lemon-party': 'lemon-party',
};

export function normalizeProjectSlug(slug: string): string {
  const clean = (slug || '').trim().toLowerCase();
  return SLUG_ALIASES[clean] ?? clean;
}

function resolveColorHex(standColor: unknown, fallback: string): string {
  const map: Record<string, string> = {
    lemon: '#eab308',
    amber: '#f59e0b',
    sage: '#10b981',
    lavender: '#8b5cf6',
    sky: '#0ea5e9',
    rose: '#f43f5e',
    slate: '#64748b',
  };
  if (typeof standColor === 'string') {
    if (standColor.startsWith('#')) return standColor;
    if (map[standColor.toLowerCase()]) return map[standColor.toLowerCase()];
  }
  return fallback;
}

function summarizeApps(apps: ProjectariumApp[]): ProjectMapNodeAppSummary[] {
  return apps.map((app) => ({
    id: app.id,
    appName: app.appName,
    port: app.port,
    status: app.status,
    environment: app.environment,
    networkMode: app.networkMode,
    role: typeof app.metadata?.['role'] === 'string' ? app.metadata['role'] : undefined,
    url: app.healthUrl,
  }));
}

function resolveStandStatus(apps: ProjectariumApp[], registered: boolean): ProjectMapNode['status'] {
  if (!registered) return 'UNREGISTERED';
  if (apps.length === 0) return 'ONLINE';
  const hasOnline = apps.some((a) => a.status === 'ONLINE');
  const hasDegraded = apps.some((a) => a.status === 'DEGRADED');
  if (hasDegraded) return 'DEGRADED';
  if (hasOnline) return 'ONLINE';
  return 'EVICTED';
}

export interface BuildProjectMapOptions {
  stands: ProjectariumProject[];
  universeInternalApps?: readonly UniverseInternalAppInfo[];
  universeDiscoverySource?: 'live' | 'catalog';
  layoutMode?: ProjectMapLayoutMode;
  includeWorkspaceUnregistered?: boolean;
}

export function buildProjectMapSnapshot(options: BuildProjectMapOptions): ProjectMapSnapshot {
  const layoutMode: ProjectMapLayoutMode = options.layoutMode ?? 'ORBITAL';
  const universeApps = [...(options.universeInternalApps ?? DEFAULT_UNIVERSE_INTERNAL_APPS)];
  const stands = options.stands ?? [];

  // Index registered stands by canonical slug
  const standByCanonical = new Map<string, ProjectariumProject>();
  for (const stand of stands) {
    const key = normalizeProjectSlug(stand.slug);
    const prev = standByCanonical.get(key);
    if (!prev || stand.apps.length >= prev.apps.length) {
      standByCanonical.set(key, stand);
    }
  }

  const nodes: ProjectMapNode[] = [];
  const addedStandSlugs = new Set<string>();

  // 1. Add all registered stands from Projectarium
  for (const stand of stands) {
    const canonical = normalizeProjectSlug(stand.slug);
    const meta = KNOWN_ECOSYSTEM_META.find((m) => m.canonicalSlug === canonical);
    const apps = stand.apps ?? [];
    const onlineCount = apps.filter((a) => a.status === 'ONLINE').length;

    nodes.push({
      id: canonical === stand.slug ? canonical : stand.slug,
      label: stand.name,
      subtitle: `${apps.length} app${apps.length === 1 ? '' : 's'} · ${stand.neuronWorkspace}`,
      kind: 'STAND',
      slug: stand.slug,
      group: meta?.group ?? 'domain',
      status: resolveStandStatus(apps, true),
      icon: meta?.icon ?? 'hub',
      color: resolveColorHex(stand.context?.['color'], meta?.color ?? '#3b82f6'),
      x: 0,
      y: 0,
      radius: canonical === 'actions' || canonical === 'lemon-universe' ? 42 : 34,
      registeredInProjectarium: true,
      appCount: apps.length,
      onlineAppCount: onlineCount,
      ports: apps.map((a) => a.port),
      apps: summarizeApps(apps),
      tags: Array.isArray(stand.context?.['tags']) ? stand.context['tags'] : [],
      stack: Array.isArray(stand.context?.['stack']) ? stand.context['stack'] : meta?.stack ?? [],
      description:
        typeof stand.context?.['description'] === 'string'
          ? stand.context['description']
          : meta?.domain,
    });
    addedStandSlugs.add(canonical);
  }

  // 2. Optionally include known workspace projects not yet registered in this snapshot (e.g. lemon-heroes, lemon-tasks)
  if (options.includeWorkspaceUnregistered !== false) {
    for (const meta of KNOWN_ECOSYSTEM_META) {
      if (addedStandSlugs.has(meta.canonicalSlug)) continue;
      // Only add core/key ecosystem neighbors that have active dependency vectors
      if (meta.canonicalSlug === 'lemon-heroes' || meta.canonicalSlug === 'lemon-tasks') {
        nodes.push({
          id: meta.canonicalSlug,
          label: meta.label,
          subtitle: 'Workspace Repo · Not in current stand snapshot',
          kind: 'STAND',
          slug: meta.canonicalSlug,
          group: meta.group,
          status: 'UNREGISTERED',
          icon: meta.icon,
          color: meta.color,
          x: 0,
          y: 0,
          radius: 30,
          registeredInProjectarium: false,
          appCount: 0,
          onlineAppCount: 0,
          ports: meta.defaultPorts ?? [],
          apps: [],
          tags: ['WORKSPACE'],
          stack: meta.stack ?? [],
          description: meta.domain,
        });
        addedStandSlugs.add(meta.canonicalSlug);
      }
    }
  }

  // 3. Shared Infrastructure nodes (NATS Stack Bus & @lemon/themes)
  const infraNodes: ProjectMapNode[] = [
    {
      id: 'infra:nats-bus',
      label: 'NATS Stack Bus',
      subtitle: '@lemon/stack-bus · :4222',
      kind: 'SHARED_INFRA',
      slug: 'nats-bus',
      group: 'infra',
      status: 'ONLINE',
      icon: 'bolt',
      color: '#f59e0b',
      x: 0,
      y: 0,
      radius: 30,
      registeredInProjectarium: false,
      appCount: 0,
      onlineAppCount: 0,
      ports: [4222, 8222],
      apps: [],
      tags: ['NATS', 'JETSTREAM', 'PUBSUB'],
      stack: ['NATS JetStream', '@lemon/stack-bus'],
      description: 'Единая шина межсервисных событий (lemon.<project>.<domain>.<event>)',
    },
    {
      id: 'infra:lemon-themes',
      label: '@lemon/themes',
      subtitle: 'Shared UI Design Tokens',
      kind: 'SHARED_INFRA',
      slug: 'lemon-themes',
      group: 'infra',
      status: 'ONLINE',
      icon: 'palette',
      color: '#ec4899',
      x: 0,
      y: 0,
      radius: 26,
      registeredInProjectarium: false,
      appCount: 0,
      onlineAppCount: 0,
      ports: [],
      apps: [],
      tags: ['ATOM', 'SLATE', 'DESIGN_SYSTEM'],
      stack: ['CSS Variables', 'Tailwind Preset'],
      description: 'Общая дизайн-система и палитры Atom / Slate для всех веб-приложений Lemon',
    },
  ];
  nodes.push(...infraNodes);

  // 4. Internal Lemon-Universe Apps
  for (const uApp of universeApps) {
    nodes.push({
      id: uApp.id,
      label: uApp.name,
      subtitle: `lemon-universe · ${uApp.route}`,
      kind: 'UNIVERSE_INTERNAL',
      slug: uApp.id,
      group: 'universe',
      status: 'INTERNAL',
      icon: uApp.icon,
      color: uApp.accentColor,
      x: 0,
      y: 0,
      radius: uApp.category === 'hub' ? 25 : 22,
      registeredInProjectarium: false,
      appCount: 0,
      onlineAppCount: 0,
      ports: [],
      apps: [],
      route: uApp.route,
      tags: ['INTERNAL_APP', uApp.category.toUpperCase()],
      stack: ['Angular 18', 'Lemon Universe'],
      description: uApp.description,
    });
  }

  // Build ID lookup for edges (map canonical slugs -> actual node.id)
  const nodeIdByKey = new Map<string, string>();
  for (const n of nodes) {
    nodeIdByKey.set(n.id, n.id);
    nodeIdByKey.set(n.slug, n.id);
    nodeIdByKey.set(normalizeProjectSlug(n.slug), n.id);
  }

  const edges: ProjectMapEdge[] = [];
  const seenEdgeKeys = new Set<string>();
  const pushEdge = (edge: ProjectMapEdge) => {
    const key = `${edge.sourceId}->${edge.targetId}:${edge.kind}:${edge.label}`;
    if (seenEdgeKeys.has(key)) return;
    seenEdgeKeys.add(key);
    edges.push(edge);
  };

  // Ecosystem vectors
  for (const vec of ECOSYSTEM_DEPENDENCY_VECTORS) {
    const src = nodeIdByKey.get(vec.source);
    const tgt = nodeIdByKey.get(vec.target);
    if (!src || !tgt || src === tgt) continue;
    pushEdge({
      id: vec.id,
      sourceId: src,
      targetId: tgt,
      kind: vec.kind,
      label: vec.label,
      protocol: vec.protocol,
      bidirectional: vec.bidirectional,
      weight: vec.weight ?? 1,
    });
  }

  // Internal Lemon-Universe app vectors (containment + internal & cross-stand dependencies)
  const universeNodeId = nodeIdByKey.get('lemon-universe');
  for (const uApp of universeApps) {
    for (const dep of uApp.dependsOn) {
      const targetId = nodeIdByKey.get(dep) ?? nodeIdByKey.get(normalizeProjectSlug(dep));
      if (!targetId || targetId === uApp.id) continue;

      const isParentHost = targetId === universeNodeId;
      const isInternalSibling = dep.startsWith('universe:');
      const kind: ProjectMapDependencyKind = isParentHost || isInternalSibling
        ? 'INTERNAL'
        : dep === 'lemon-seasons' || dep === 'seasons'
          ? 'BRIDGE'
          : dep === 'lemon-heroes' || dep === 'lemon-media-hub'
            ? 'SDK'
            : 'API';

      pushEdge({
        id: `vec-${uApp.id}-to-${targetId}`,
        sourceId: uApp.id,
        targetId,
        kind,
        label: isParentHost ? 'Hosted in :4210' : isInternalSibling ? 'Route / State Flow' : `Uses ${dep}`,
        protocol: uApp.route,
        weight: isParentHost ? 1 : 2,
      });
    }
  }

  // Position all nodes cleanly according to layoutMode
  applyLayoutCoordinates(nodes, layoutMode);

  // Compute exact counts
  const allRegisteredApps = stands.flatMap((s) => s.apps ?? []);
  const universeStand = standByCanonical.get('lemon-universe');
  const vectorsByKind: Record<ProjectMapDependencyKind, number> = {
    API: 0,
    SDK: 0,
    BUS: 0,
    BRIDGE: 0,
    INTERNAL: 0,
    MCP: 0,
  };
  for (const e of edges) {
    vectorsByKind[e.kind] = (vectorsByKind[e.kind] ?? 0) + 1;
  }

  const counts: ProjectMapCounts = {
    registeredProjects: stands.length,
    registeredApps: allRegisteredApps.length,
    onlineRegisteredApps: allRegisteredApps.filter((a) => a.status === 'ONLINE').length,
    degradedRegisteredApps: allRegisteredApps.filter((a) => a.status === 'DEGRADED').length,
    evictedRegisteredApps: allRegisteredApps.filter((a) => a.status === 'EVICTED').length,
    localRegisteredApps: allRegisteredApps.filter((a) => a.networkMode === 'local').length,
    publicRegisteredApps: allRegisteredApps.filter((a) => a.networkMode !== 'local').length,
    universeRegisteredApps: universeStand?.apps.length ?? 0,
    universeInternalApps: universeApps.length,
    combinedTrackedApps: allRegisteredApps.length + universeApps.length,
    sharedInfraNodes: infraNodes.length,
    totalMapNodes: nodes.length,
    totalDependencyVectors: edges.length,
    vectorsByKind,
  };

  return {
    generatedAt: new Date().toISOString(),
    layoutMode,
    universeDiscoverySource: options.universeDiscoverySource ?? 'catalog',
    counts,
    nodes,
    edges,
    universeInternalApps: universeApps,
  };
}

function applyLayoutCoordinates(nodes: ProjectMapNode[], mode: ProjectMapLayoutMode): void {
  const standNodes = nodes.filter((n) => n.kind === 'STAND');
  const infraNodes = nodes.filter((n) => n.kind === 'SHARED_INFRA');
  const universeInternal = nodes.filter((n) => n.kind === 'UNIVERSE_INTERNAL');

  if (mode === 'LAYERED') {
    // 4 clean horizontal/vertical architectural swimlanes on a 1280x820 stage
    const coreNodes = standNodes.filter((n) => n.group === 'core' || n.group === 'universe');
    const domainNodes = standNodes.filter((n) => n.group === 'domain');

    placeRow(infraNodes, 120, 260, 1020);
    placeRow(domainNodes, 310, 90, 1190);
    placeRow(coreNodes, 510, 320, 960);
    placeRow(universeInternal, 705, 85, 1195);
    return;
  }

  // ORBITAL CONSTELLATION MODE (1280 x 820)
  // Center-left: Lemon Actions / Projectarium Core & NATS Bus
  // Center-right: Lemon Universe Hub surrounded by its 8 internal apps
  // Outer arc: Domain Services (Seasons, Heroes, Media, AI, Economy, Tasks, Watchers, HUD, Sportdrop)
  const actionsNode = standNodes.find((n) => normalizeProjectSlug(n.slug) === 'actions');
  const universeNode = standNodes.find((n) => normalizeProjectSlug(n.slug) === 'lemon-universe');
  const outerStands = standNodes.filter((n) => n !== actionsNode && n !== universeNode);

  if (actionsNode) {
    actionsNode.x = 430;
    actionsNode.y = 395;
  }
  if (universeNode) {
    universeNode.x = 890;
    universeNode.y = 435;
  }

  // Place Shared Infra near Actions Core
  infraNodes.forEach((n, idx) => {
    n.x = idx === 0 ? 595 : 620;
    n.y = idx === 0 ? 275 : 530;
  });

  // Orbit internal Lemon-Universe apps around the Lemon Universe Hub
  const uCenterX = universeNode?.x ?? 890;
  const uCenterY = universeNode?.y ?? 435;
  const uCount = Math.max(1, universeInternal.length);
  universeInternal.forEach((n, idx) => {
    const startAngle = -Math.PI * 0.42;
    const endAngle = Math.PI * 0.88;
    const t = uCount === 1 ? 0.5 : idx / (uCount - 1);
    const angle = startAngle + t * (endAngle - startAngle);
    const rx = idx % 2 === 0 ? 255 : 210;
    const ry = idx % 2 === 0 ? 235 : 195;
    n.x = Math.round(Math.min(1200, Math.max(660, uCenterX + Math.cos(angle) * rx)));
    n.y = Math.round(Math.min(755, Math.max(85, uCenterY + Math.sin(angle) * ry)));
  });

  // Arc domain stands on the left/top-left/bottom-left hemisphere around Actions
  const dCount = Math.max(1, outerStands.length);
  outerStands.forEach((n, idx) => {
    const startAngle = Math.PI * 0.62;
    const endAngle = Math.PI * 1.92;
    const t = dCount === 1 ? 0.5 : idx / (dCount - 1);
    const angle = startAngle + t * (endAngle - startAngle);
    const rx = idx % 2 === 0 ? 335 : 270;
    const ry = idx % 2 === 0 ? 305 : 245;
    n.x = Math.round(Math.min(730, Math.max(95, 435 + Math.cos(angle) * rx)));
    n.y = Math.round(Math.min(745, Math.max(85, 405 + Math.sin(angle) * ry)));
  });
}

function placeRow(nodes: ProjectMapNode[], y: number, minX: number, maxX: number): void {
  const count = nodes.length;
  if (count === 0) return;
  if (count === 1) {
    nodes[0].x = Math.round((minX + maxX) / 2);
    nodes[0].y = y;
    return;
  }
  const span = maxX - minX;
  nodes.forEach((n, i) => {
    n.x = Math.round(minX + (span * i) / (count - 1));
    n.y = y + (i % 2 === 0 ? -12 : 12);
  });
}
