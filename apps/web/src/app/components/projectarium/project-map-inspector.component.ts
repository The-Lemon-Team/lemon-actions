import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  ProjectMapCounts,
  ProjectMapDependencyKind,
  ProjectMapEdge,
  ProjectMapNode,
  UniverseInternalAppInfo,
} from '../../core/models/project-stand.models';
import { DEPENDENCY_KIND_META } from './project-map.util';

export interface NeighborVectorItem {
  edge: ProjectMapEdge;
  neighbor: ProjectMapNode;
}

@Component({
  selector: 'app-project-map-inspector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-map-inspector.component.html',
})
export class ProjectMapInspectorComponent {
  readonly nodes = input<ProjectMapNode[]>([]);
  readonly edges = input<ProjectMapEdge[]>([]);
  readonly counts = input<ProjectMapCounts | null>(null);
  readonly universeInternalApps = input<UniverseInternalAppInfo[]>([]);
  readonly selectedNodeId = input<string | null>(null);

  readonly selectNode = output<string | null>();

  readonly activeTab = signal<'INSPECTOR' | 'INVENTORY'>('INSPECTOR');

  readonly selectedNode = computed<ProjectMapNode | null>(() => {
    const id = this.selectedNodeId();
    if (!id) return null;
    return this.nodes().find((n) => n.id === id) ?? null;
  });

  readonly nodeById = computed<Map<string, ProjectMapNode>>(() => {
    return new Map(this.nodes().map((n) => [n.id, n]));
  });

  readonly outgoingVectors = computed<NeighborVectorItem[]>(() => {
    const node = this.selectedNode();
    if (!node) return [];
    const lookup = this.nodeById();
    return this.edges()
      .filter((e) => e.sourceId === node.id)
      .map((edge) => ({ edge, neighbor: lookup.get(edge.targetId) }))
      .filter((x): x is NeighborVectorItem => Boolean(x.neighbor));
  });

  readonly incomingVectors = computed<NeighborVectorItem[]>(() => {
    const node = this.selectedNode();
    if (!node) return [];
    const lookup = this.nodeById();
    return this.edges()
      .filter((e) => e.targetId === node.id)
      .map((edge) => ({ edge, neighbor: lookup.get(edge.sourceId) }))
      .filter((x): x is NeighborVectorItem => Boolean(x.neighbor));
  });

  readonly registeredStandNodes = computed<ProjectMapNode[]>(() =>
    this.nodes().filter((n) => n.kind === 'STAND' && n.registeredInProjectarium),
  );

  getTabBtnClass(active: boolean): string {
    return active
      ? 'bg-primary-container text-on-primary-container shadow-2xs'
      : 'text-on-surface-variant hover:text-on-surface';
  }

  getKindBadgeClass(kind: ProjectMapDependencyKind): string {
    return DEPENDENCY_KIND_META[kind].badgeClass;
  }

  getStatusBadgeClass(status: ProjectMapNode['status']): string {
    switch (status) {
      case 'ONLINE':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
      case 'DEGRADED':
        return 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
      case 'EVICTED':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
      case 'INTERNAL':
        return 'bg-violet-500/15 text-violet-700 dark:text-violet-300';
      default:
        return 'bg-slate-500/15 text-slate-600 dark:text-slate-300';
    }
  }

  isHttpUrl(url: string | undefined): boolean {
    return Boolean(url && (url.startsWith('http://') || url.startsWith('https://')));
  }
}
