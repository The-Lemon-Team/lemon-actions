import { AppEnvironment, AppNetworkMode } from './health-checker.models';
import { LemonCardColor } from './worker.models';
import { ProjectSessionLogEntry } from './chronicle-card.models';
import { ReactiveTodoItem } from './todo-card.models';

export type StandAppStatus = 'HEALTHY' | 'DEGRADED' | 'CHECKING' | 'EVICTED' | 'OFFLINE';

export interface StandAppItem {
  id: string;
  appName: string;
  role: string;
  host?: string;
  port: number;
  url: string;
  instanceId: string;
  leaseToken: string;
  environment: AppEnvironment;
  networkMode: AppNetworkMode;
  machineId?: string;
  machineName?: string;
  status: StandAppStatus;
  lastLatencyMs: number;
  lastCheckedAt: string;
  consecutiveFailures: number;
  icon: string;
}

export type AppRunEndReason = 'ACTIVE' | 'RELEASED' | 'TTL_EXPIRED' | 'EVICTED';

export interface MachineSummary {
  machineId: string;
  machineName: string;
  activeLocalCount: number;
  activePublicCount: number;
  lastSeenAt: string;
}

export interface MachineAppBreakdown {
  appName: string;
  standSlug: string;
  standName: string;
  runs: number;
  activeCount: number;
  totalDurationSec: number;
}

export interface MachineRunStats {
  machineId: string;
  machineName: string;
  activeCount: number;
  totalRuns: number;
  totalDurationSec: number;
  lastActiveAt?: string;
  topApps: MachineAppBreakdown[];
}

export interface AppRunSummary {
  id: string;
  standSlug: string;
  standName: string;
  appName: string;
  host: string;
  port: number;
  environment: AppEnvironment;
  networkMode: AppNetworkMode;
  machineId: string;
  machineName: string;
  startedAt: string;
  lastHeartbeatAt: string;
  endedAt?: string;
  durationSec: number;
  endReason: AppRunEndReason;
}

export interface ProjectariumAnalytics {
  windowDays: number;
  generatedAt: string;
  totalRuns: number;
  activeRuns: number;
  totalDurationSec: number;
  machines: MachineRunStats[];
  topApps: Array<{
    appName: string;
    standSlug: string;
    standName: string;
    totalRuns: number;
    activeCount: number;
    totalDurationSec: number;
    machines: string[];
  }>;
  recentRuns: AppRunSummary[];
}

export interface StandNoteItem {
  id: string;
  title?: string;
  content: string;
  author: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectStand {
  id: string;
  name: string;
  slug: string;
  projectToken?: string;
  description: string;
  color: LemonCardColor;
  isPinned: boolean;
  neuronPath: string;
  tags: string[];
  environments: AppEnvironment[];
  activeEnvironment: AppEnvironment | 'ALL';
  apps: StandAppItem[];
  chronicle: ProjectSessionLogEntry[];
  todos: ReactiveTodoItem[];
  notes: StandNoteItem[];
  createdAt: string;
  updatedAt: string;
}

export type ShardTier = 'logical' | 'embedded' | 'dedicated';

export interface ActiveShardTarget {
  shardId: string;
  projectSlug: string;
  projectName?: string;
  tier: ShardTier;
  apiBaseUrl: string;
}

export interface ShardAnalyticsSnapshotPoint {
  timestamp: string;
  activeFlows: number;
  openSessions: number;
  openCircuitBreakers: number;
  reductionRatePct: number;
  dbLatencyMs: number | null;
  schedulerDurationMs: number;
}

export interface ShardAnalyticsAlert {
  timestamp: string;
  topic: string;
  severity: 'warn' | 'critical';
  message: string;
}

export interface ShardAnalyticsEntry {
  projectSlug: string;
  shardId: string;
  tier: string;
  status: string;
  lastMetricsAt: string | null;
  lastFlowEventAt: string | null;
  latestSnapshot: Record<string, any> | null;
  snapshotHistory: ShardAnalyticsSnapshotPoint[];
  totalFlowEvents: number;
  eventsByType: Record<string, number>;
  recentAlerts: ShardAnalyticsAlert[];
}

export interface ShardAnalyticsSummary {
  generatedAt: string;
  totalShards: number;
  healthyShards?: number;
  degradedShards?: number;
  totalFlowEvents?: number;
  shards: ShardAnalyticsEntry[];
}

export interface RegisteredShardView {
  projectSlug: string;
  projectName: string;
  shardId: string;
  tier: ShardTier;
  status: string;
  instanceId: string;
  appName: string;
  apiBaseUrl: string;
  healthUrl?: string;
  pingLatencyMs?: number;
  lastPingAt?: string;
  capabilities: string[];
  customFlowTypes: string[];
  customReducers: string[];
  analytics?: ShardAnalyticsEntry | null;
}

export type ProjectMapDependencyKind =
  | 'API'
  | 'SDK'
  | 'BUS'
  | 'BRIDGE'
  | 'INTERNAL'
  | 'MCP';

export type ProjectMapNodeKind = 'STAND' | 'UNIVERSE_INTERNAL' | 'SHARED_INFRA';

export type ProjectMapLayoutMode = 'ORBITAL' | 'LAYERED';

export interface UniverseInternalAppInfo {
  id: string;
  name: string;
  route: string;
  category: 'game' | 'productivity' | 'governance' | 'hub';
  description: string;
  icon: string;
  accentColor: string;
  dependsOn: string[];
}

export interface ProjectMapNodeAppSummary {
  id: string;
  appName: string;
  port: number;
  status: string;
  environment: string;
  networkMode: string;
  role?: string;
  url?: string;
}

export interface ProjectMapNode {
  id: string;
  label: string;
  subtitle: string;
  kind: ProjectMapNodeKind;
  slug: string;
  group: 'core' | 'universe' | 'domain' | 'infra';
  status: 'ONLINE' | 'DEGRADED' | 'EVICTED' | 'INTERNAL' | 'UNREGISTERED';
  icon: string;
  color: string;
  x: number;
  y: number;
  radius: number;
  registeredInProjectarium: boolean;
  appCount: number;
  onlineAppCount: number;
  ports: number[];
  apps: ProjectMapNodeAppSummary[];
  route?: string;
  tags: string[];
  stack: string[];
  description?: string;
}

export interface ProjectMapEdge {
  id: string;
  sourceId: string;
  targetId: string;
  kind: ProjectMapDependencyKind;
  label: string;
  protocol?: string;
  bidirectional?: boolean;
  weight: number;
}

export interface ProjectMapCounts {
  registeredProjects: number;
  registeredApps: number;
  onlineRegisteredApps: number;
  degradedRegisteredApps: number;
  evictedRegisteredApps: number;
  localRegisteredApps: number;
  publicRegisteredApps: number;
  universeRegisteredApps: number;
  universeInternalApps: number;
  combinedTrackedApps: number;
  sharedInfraNodes: number;
  totalMapNodes: number;
  totalDependencyVectors: number;
  vectorsByKind: Record<ProjectMapDependencyKind, number>;
}

export interface ProjectMapSnapshot {
  generatedAt: string;
  layoutMode: ProjectMapLayoutMode;
  universeDiscoverySource: 'live' | 'catalog';
  counts: ProjectMapCounts;
  nodes: ProjectMapNode[];
  edges: ProjectMapEdge[];
  universeInternalApps: UniverseInternalAppInfo[];
}

