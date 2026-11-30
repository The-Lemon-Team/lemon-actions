import {
  ProjectMapCounts,
  ProjectMapDependencyKind,
  ProjectMapEdge,
  ProjectMapLayoutMode,
  ProjectMapNode,
  ProjectMapSnapshot,
  ProjectStand,
  UniverseInternalAppInfo,
} from '../../core/models/project-stand.models';

export interface DependencyKindMeta {
  kind: ProjectMapDependencyKind;
  label: string;
  shortLabel: string;
  stroke: string;
  badgeClass: string;
  dotClass: string;
}

export const DEPENDENCY_KIND_META: Record<ProjectMapDependencyKind, DependencyKindMeta> = {
  API: {
    kind: 'API',
    label: 'HTTP / REST API',
    shortLabel: 'API',
    stroke: '#10b981',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dotClass: 'bg-emerald-500',
  },
  SDK: {
    kind: 'SDK',
    label: 'Workspace SDK',
    shortLabel: 'SDK',
    stroke: '#8b5cf6',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    dotClass: 'bg-violet-500',
  },
  BUS: {
    kind: 'BUS',
    label: 'NATS Stack Bus',
    shortLabel: 'BUS',
    stroke: '#f59e0b',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-500',
  },
  BRIDGE: {
    kind: 'BRIDGE',
    label: 'Sync Bridge',
    shortLabel: 'BRIDGE',
    stroke: '#06b6d4',
    badgeClass: 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border-cyan-500/30',
    dotClass: 'bg-cyan-500',
  },
  INTERNAL: {
    kind: 'INTERNAL',
    label: 'Universe Internal',
    shortLabel: 'INTERNAL',
    stroke: '#f43f5e',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    dotClass: 'bg-rose-500',
  },
  MCP: {
    kind: 'MCP',
    label: 'MCP Protocol',
    shortLabel: 'MCP',
    stroke: '#3b82f6',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    dotClass: 'bg-sky-500',
  },
};

export const ALL_DEPENDENCY_KINDS: readonly ProjectMapDependencyKind[] = [
  'API',
  'SDK',
  'BUS',
  'BRIDGE',
  'INTERNAL',
  'MCP',
];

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
    dependsOn: ['lemon-universe', 'lemon-heroes', 'seasons', 'universe:timelines'],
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
    dependsOn: ['lemon-universe', 'seasons', 'lemon-media-hub', 'actions'],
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

interface CanonicalEdgeSpec {
  id: string;
  source: string;
  target: string;
  kind: ProjectMapDependencyKind;
  label: string;
  protocol?: string;
  bidirectional?: boolean;
  weight?: number;
}

const CANONICAL_ECOSYSTEM_EDGES: readonly CanonicalEdgeSpec[] = [
  { id: 'vec-actions-seasons', source: 'actions', target: 'seasons', kind: 'BRIDGE', label: 'Projectarium Workspace Sync', protocol: '@lemon/seasons-neurons · :3001', bidirectional: true, weight: 3 },
  { id: 'vec-actions-media', source: 'actions', target: 'lemon-media-hub', kind: 'SDK', label: 'Media Neurons Admin', protocol: '@lemon/media-hub-neurons · :3005', weight: 2 },
  { id: 'vec-actions-ai', source: 'actions', target: 'lemon-ai-service', kind: 'SDK', label: 'Umniy Lemon AI', protocol: '@lemon/ai-neurons · :3006', weight: 2 },
  { id: 'vec-actions-universe', source: 'actions', target: 'lemon-universe', kind: 'BRIDGE', label: 'Timelines Chronicle Sync', protocol: 'HTTP Sync · :3010', bidirectional: true, weight: 2 },
  { id: 'vec-actions-nats', source: 'actions', target: 'infra:nats-bus', kind: 'BUS', label: 'Core Shards & Projectarium Bus', protocol: 'NATS JetStream · :4222', bidirectional: true, weight: 3 },
  { id: 'vec-universe-heroes', source: 'lemon-universe', target: 'lemon-heroes', kind: 'SDK', label: 'HeroesBridge & Roster', protocol: '@lemon/heroes-sdk · :3050', weight: 3 },
  { id: 'vec-universe-seasons', source: 'lemon-universe', target: 'seasons', kind: 'BRIDGE', label: 'SeasonsBridge Timeline Sync', protocol: '@lemon/seasons-neurons · :3001', bidirectional: true, weight: 3 },
  { id: 'vec-universe-media', source: 'lemon-universe', target: 'lemon-media-hub', kind: 'SDK', label: 'Media & Voice Assets', protocol: '@lemon/media-hub-neurons · :3005', weight: 2 },
  { id: 'vec-universe-themes', source: 'lemon-universe', target: 'infra:lemon-themes', kind: 'SDK', label: 'Atom & Slate Design Tokens', protocol: '@lemon/themes', weight: 1 },
  { id: 'vec-universe-mcp', source: 'lemon-universe', target: 'actions', kind: 'MCP', label: 'Port Shield & Stand Links', protocol: 'MCP :4320 · REST :3200', weight: 2 },
  { id: 'vec-heroes-seasons', source: 'lemon-heroes', target: 'seasons', kind: 'SDK', label: 'Hero Feeds', protocol: '@lemon/seasons-neurons · :3001', weight: 2 },
  { id: 'vec-heroes-media', source: 'lemon-heroes', target: 'lemon-media-hub', kind: 'SDK', label: 'Avatar Pipelines', protocol: '@lemon/media-hub-neurons · :3005', weight: 2 },
  { id: 'vec-heroes-themes', source: 'lemon-heroes', target: 'infra:lemon-themes', kind: 'SDK', label: 'Theme Tokens', protocol: '@lemon/themes', weight: 1 },
  { id: 'vec-tasks-actions', source: 'lemon-tasks', target: 'actions', kind: 'SDK', label: 'Flow Combinator SDK', protocol: '@lemon/core-combinator-sdk', weight: 2 },
  { id: 'vec-tasks-seasons', source: 'lemon-tasks', target: 'seasons', kind: 'SDK', label: 'Task Feeds', protocol: '@lemon/seasons-neurons', weight: 2 },
  { id: 'vec-tasks-media', source: 'lemon-tasks', target: 'lemon-media-hub', kind: 'SDK', label: 'Task Attachments', protocol: '@lemon/media-hub-neurons', weight: 1 },
  { id: 'vec-tasks-nats', source: 'lemon-tasks', target: 'infra:nats-bus', kind: 'BUS', label: 'Task Events', protocol: 'NATS · :4222', weight: 2 },
  { id: 'vec-economy-nats', source: 'lemon-economy', target: 'infra:nats-bus', kind: 'BUS', label: 'Ledger & AP/GAP/FP Bus', protocol: 'NATS · :4222', weight: 2 },
  { id: 'vec-economy-actions', source: 'lemon-economy', target: 'actions', kind: 'MCP', label: 'Economy MCP & Port Shield', protocol: 'MCP :4329 · :3200', weight: 2 },
  { id: 'vec-watchers-actions', source: 'lemon-watchers', target: 'actions', kind: 'API', label: 'Dedicated Core Shard', protocol: 'Core Combinator · :3040', weight: 2 },
  { id: 'vec-watchers-ai', source: 'lemon-watchers', target: 'lemon-ai-service', kind: 'API', label: 'News AI Enrichment', protocol: 'HTTP · :3006', weight: 2 },
  { id: 'vec-watchers-media', source: 'lemon-watchers', target: 'lemon-media-hub', kind: 'API', label: 'Cover Generation', protocol: 'HTTP · :3005', weight: 2 },
  { id: 'vec-watchers-seasons', source: 'lemon-watchers', target: 'seasons', kind: 'BRIDGE', label: 'Moderation Candidate Feed', protocol: '@lenta/lemon-bus', weight: 2 },
  { id: 'vec-hud-actions', source: 'lemon-hud', target: 'actions', kind: 'API', label: 'Ecosystem Telemetry', protocol: 'Projectarium REST · :3200', weight: 2 },
  { id: 'vec-hud-themes', source: 'lemon-hud', target: 'infra:lemon-themes', kind: 'SDK', label: 'HUD Glass Theme', protocol: '@lemon/themes', weight: 1 },
  { id: 'vec-seasons-media', source: 'seasons', target: 'lemon-media-hub', kind: 'API', label: 'Feed Media Delivery', protocol: 'HTTP · :3005', weight: 2 },
  { id: 'vec-ai-nats', source: 'lemon-ai-service', target: 'infra:nats-bus', kind: 'BUS', label: 'AI Job Events', protocol: 'NATS · :4222', weight: 1 },
  { id: 'vec-media-nats', source: 'lemon-media-hub', target: 'infra:nats-bus', kind: 'BUS', label: 'media.created / ready', protocol: 'NATS · :4222', weight: 2 },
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

function normalizeSlug(slug: string): string {
  const clean = (slug || '').trim().toLowerCase();
  return SLUG_ALIASES[clean] ?? clean;
}

function colorFromStand(color: string): string {
  const map: Record<string, string> = {
    lemon: '#eab308',
    amber: '#f59e0b',
    sage: '#10b981',
    lavender: '#8b5cf6',
    sky: '#0ea5e9',
    rose: '#f43f5e',
    slate: '#64748b',
  };
  return map[color] ?? '#3b82f6';
}

function resolveStandIcon(slug: string): string {
  const icons: Record<string, string> = {
    actions: 'domain',
    'lemon-universe': 'sports_esports',
    seasons: 'calendar_month',
    'lemon-heroes': 'diversity_3',
    'lemon-media-hub': 'perm_media',
    'lemon-ai-service': 'auto_awesome',
    'lemon-economy': 'payments',
    'lemon-tasks': 'task_alt',
    'lemon-watchers': 'visibility',
    'lemon-hud': 'dashboard_customize',
    sportdrop: 'podcasts',
  };
  return icons[normalizeSlug(slug)] ?? 'hub';
}

export function buildClientProjectMap(
  stands: ProjectStand[],
  layoutMode: ProjectMapLayoutMode = 'ORBITAL',
  universeApps: readonly UniverseInternalAppInfo[] = DEFAULT_UNIVERSE_INTERNAL_APPS,
): ProjectMapSnapshot {
  const nodes: ProjectMapNode[] = [];
  const addedCanonical = new Set<string>();

  for (const stand of stands) {
    const canonical = normalizeSlug(stand.slug);
    const apps = stand.apps ?? [];
    const onlineCount = apps.filter((a) => a.status === 'HEALTHY').length;
    const hasDegraded = apps.some((a) => a.status === 'DEGRADED');
    const status: ProjectMapNode['status'] =
      apps.length === 0 ? 'ONLINE' : hasDegraded ? 'DEGRADED' : onlineCount > 0 ? 'ONLINE' : 'EVICTED';

    nodes.push({
      id: canonical === stand.slug ? canonical : stand.slug,
      label: stand.name,
      subtitle: `${apps.length} app${apps.length === 1 ? '' : 's'} · ${stand.neuronPath}`,
      kind: 'STAND',
      slug: stand.slug,
      group: canonical === 'actions' ? 'core' : canonical === 'lemon-universe' ? 'universe' : 'domain',
      status,
      icon: resolveStandIcon(stand.slug),
      color: colorFromStand(stand.color),
      x: 0,
      y: 0,
      radius: canonical === 'actions' || canonical === 'lemon-universe' ? 42 : 34,
      registeredInProjectarium: true,
      appCount: apps.length,
      onlineAppCount: onlineCount,
      ports: apps.map((a) => a.port),
      apps: apps.map((a) => ({
        id: a.id,
        appName: a.appName,
        port: a.port,
        status: a.status === 'HEALTHY' ? 'ONLINE' : a.status,
        environment: a.environment,
        networkMode: a.networkMode,
        role: a.role,
        url: a.url,
      })),
      tags: stand.tags ?? [],
      stack: [],
      description: stand.description,
    });
    addedCanonical.add(canonical);
  }

  for (const fallback of [
    { slug: 'lemon-heroes', name: 'Lemon Heroes', icon: 'diversity_3', color: '#ec4899', ports: [3050, 4250], desc: '30 Character Profiles, Voices & Heroes SDK' },
    { slug: 'lemon-tasks', name: 'Lemon Tasks', icon: 'task_alt', color: '#3b82f6', ports: [3030, 4230], desc: 'Tasks Backlog & Combinator Execution' },
  ]) {
    if (!addedCanonical.has(fallback.slug)) {
      nodes.push({
        id: fallback.slug,
        label: fallback.name,
        subtitle: 'Workspace Repo · Not in stand list',
        kind: 'STAND',
        slug: fallback.slug,
        group: 'domain',
        status: 'UNREGISTERED',
        icon: fallback.icon,
        color: fallback.color,
        x: 0,
        y: 0,
        radius: 30,
        registeredInProjectarium: false,
        appCount: 0,
        onlineAppCount: 0,
        ports: fallback.ports,
        apps: [],
        tags: ['WORKSPACE'],
        stack: [],
        description: fallback.desc,
      });
      addedCanonical.add(fallback.slug);
    }
  }

  nodes.push(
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
      tags: ['NATS', 'JETSTREAM'],
      stack: ['NATS JetStream'],
      description: 'Единая шина межсервисных событий',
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
      tags: ['ATOM', 'SLATE'],
      stack: ['CSS Variables'],
      description: 'Общие палитры Atom / Slate для всех веб-приложений Lemon',
    },
  );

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

  const nodeIdByKey = new Map<string, string>();
  for (const n of nodes) {
    nodeIdByKey.set(n.id, n.id);
    nodeIdByKey.set(n.slug, n.id);
    nodeIdByKey.set(normalizeSlug(n.slug), n.id);
  }

  const edges: ProjectMapEdge[] = [];
  const seen = new Set<string>();
  const addEdge = (edge: ProjectMapEdge) => {
    const k = `${edge.sourceId}->${edge.targetId}:${edge.kind}:${edge.label}`;
    if (seen.has(k)) return;
    seen.add(k);
    edges.push(edge);
  };

  for (const spec of CANONICAL_ECOSYSTEM_EDGES) {
    const src = nodeIdByKey.get(spec.source);
    const tgt = nodeIdByKey.get(spec.target);
    if (!src || !tgt || src === tgt) continue;
    addEdge({
      id: spec.id,
      sourceId: src,
      targetId: tgt,
      kind: spec.kind,
      label: spec.label,
      protocol: spec.protocol,
      bidirectional: spec.bidirectional,
      weight: spec.weight ?? 1,
    });
  }

  const universeNodeId = nodeIdByKey.get('lemon-universe');
  for (const uApp of universeApps) {
    for (const dep of uApp.dependsOn) {
      const targetId = nodeIdByKey.get(dep) ?? nodeIdByKey.get(normalizeSlug(dep));
      if (!targetId || targetId === uApp.id) continue;
      const isHost = targetId === universeNodeId;
      const isSibling = dep.startsWith('universe:');
      const kind: ProjectMapDependencyKind =
        isHost || isSibling
          ? 'INTERNAL'
          : dep === 'seasons' || dep === 'lemon-seasons'
            ? 'BRIDGE'
            : dep === 'lemon-heroes' || dep === 'lemon-media-hub'
              ? 'SDK'
              : 'API';
      addEdge({
        id: `vec-${uApp.id}-to-${targetId}`,
        sourceId: uApp.id,
        targetId,
        kind,
        label: isHost ? 'Hosted in :4210' : isSibling ? 'Route / State Flow' : `Uses ${dep}`,
        protocol: uApp.route,
        weight: isHost ? 1 : 2,
      });
    }
  }

  layoutClientNodes(nodes, layoutMode);

  const allApps = stands.flatMap((s) => s.apps ?? []);
  const universeStand = stands.find((s) => normalizeSlug(s.slug) === 'lemon-universe');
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
    registeredApps: allApps.length,
    onlineRegisteredApps: allApps.filter((a) => a.status === 'HEALTHY').length,
    degradedRegisteredApps: allApps.filter((a) => a.status === 'DEGRADED').length,
    evictedRegisteredApps: allApps.filter((a) => a.status === 'EVICTED').length,
    localRegisteredApps: allApps.filter((a) => a.networkMode === 'local').length,
    publicRegisteredApps: allApps.filter((a) => a.networkMode !== 'local').length,
    universeRegisteredApps: universeStand?.apps.length ?? 0,
    universeInternalApps: universeApps.length,
    combinedTrackedApps: allApps.length + universeApps.length,
    sharedInfraNodes: 2,
    totalMapNodes: nodes.length,
    totalDependencyVectors: edges.length,
    vectorsByKind,
  };

  return {
    generatedAt: new Date().toISOString(),
    layoutMode,
    universeDiscoverySource: 'catalog',
    counts,
    nodes,
    edges,
    universeInternalApps: [...universeApps],
  };
}

export function layoutClientNodes(nodes: ProjectMapNode[], mode: ProjectMapLayoutMode): void {
  const standNodes = nodes.filter((n) => n.kind === 'STAND');
  const infraNodes = nodes.filter((n) => n.kind === 'SHARED_INFRA');
  const universeInternal = nodes.filter((n) => n.kind === 'UNIVERSE_INTERNAL');

  if (mode === 'LAYERED') {
    const coreNodes = standNodes.filter((n) => n.group === 'core' || n.group === 'universe');
    const domainNodes = standNodes.filter((n) => n.group === 'domain');
    placeClientRow(infraNodes, 120, 260, 1020);
    placeClientRow(domainNodes, 310, 90, 1190);
    placeClientRow(coreNodes, 510, 320, 960);
    placeClientRow(universeInternal, 705, 85, 1195);
    return;
  }

  const actionsNode = standNodes.find((n) => normalizeSlug(n.slug) === 'actions');
  const universeNode = standNodes.find((n) => normalizeSlug(n.slug) === 'lemon-universe');
  const outerStands = standNodes.filter((n) => n !== actionsNode && n !== universeNode);

  if (actionsNode) {
    actionsNode.x = 430;
    actionsNode.y = 395;
  }
  if (universeNode) {
    universeNode.x = 890;
    universeNode.y = 435;
  }
  infraNodes.forEach((n, idx) => {
    n.x = idx === 0 ? 595 : 620;
    n.y = idx === 0 ? 275 : 530;
  });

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

function placeClientRow(nodes: ProjectMapNode[], y: number, minX: number, maxX: number): void {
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

export interface ComputedEdgeCurve {
  path: string;
  labelX: number;
  labelY: number;
}

export function computeEdgeCurve(
  source: ProjectMapNode,
  target: ProjectMapNode,
  pairIndex = 0,
  pairCount = 1,
): ComputedEdgeCurve {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  // Start and end at the outer boundary of source and target circles
  const sx = source.x + ux * (source.radius + 3);
  const sy = source.y + uy * (source.radius + 3);
  const tx = target.x - ux * (target.radius + 8);
  const ty = target.y - uy * (target.radius + 8);

  // Perpendicular normal for smooth curvature and separation of parallel vectors
  const nx = -uy;
  const ny = ux;
  const baseBend = Math.min(58, Math.max(20, dist * 0.14));
  const spreadOffset = pairCount > 1 ? (pairIndex - (pairCount - 1) / 2) * 34 : 0;
  const curvature = baseBend + spreadOffset;

  const cx = (sx + tx) / 2 + nx * curvature;
  const cy = (sy + ty) / 2 + ny * curvature;

  // Quadratic Bezier midpoint at t=0.5
  const labelX = 0.25 * sx + 0.5 * cx + 0.25 * tx;
  const labelY = 0.25 * sy + 0.5 * cy + 0.25 * ty;

  return {
    path: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`,
    labelX: Math.round(labelX),
    labelY: Math.round(labelY),
  };
}
