import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  ProjectMapDependencyKind,
  ProjectMapEdge,
  ProjectMapLayoutMode,
  ProjectMapNode,
  ProjectMapSnapshot,
} from '../../core/models/project-stand.models';
import { ProjectMapCanvasComponent } from './project-map-canvas.component';
import { ProjectMapInspectorComponent } from './project-map-inspector.component';
import { ALL_DEPENDENCY_KINDS, DEPENDENCY_KIND_META } from './project-map.util';

export type ProjectMapScopeFilter = 'ALL' | 'UNIVERSE' | 'STANDS';

@Component({
  selector: 'app-project-map-view',
  standalone: true,
  imports: [ProjectMapCanvasComponent, ProjectMapInspectorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-map-view.component.html',
})
export class ProjectMapViewComponent {
  readonly snapshot = input<ProjectMapSnapshot | null>(null);
  readonly layoutMode = input<ProjectMapLayoutMode>('ORBITAL');

  readonly layoutChange = output<ProjectMapLayoutMode>();
  readonly refresh = output<void>();

  readonly scopeFilter = signal<ProjectMapScopeFilter>('ALL');
  readonly searchQuery = signal<string>('');
  readonly selectedNodeId = signal<string | null>('lemon-universe');
  readonly activeKinds = signal<ReadonlySet<ProjectMapDependencyKind>>(
    new Set(ALL_DEPENDENCY_KINDS),
  );

  readonly allKinds = ALL_DEPENDENCY_KINDS;

  readonly filteredNodes = computed<ProjectMapNode[]>(() => {
    const snap = this.snapshot();
    if (!snap) return [];
    const scope = this.scopeFilter();
    if (scope === 'STANDS') {
      return snap.nodes.filter((n) => n.kind !== 'UNIVERSE_INTERNAL');
    }
    if (scope === 'UNIVERSE') {
      const universeNeighbors = new Set<string>(['lemon-universe']);
      for (const node of snap.nodes) {
        if (node.kind === 'UNIVERSE_INTERNAL') {
          universeNeighbors.add(node.id);
        }
      }
      for (const edge of snap.edges) {
        if (edge.sourceId === 'lemon-universe' || edge.sourceId.startsWith('universe:')) {
          universeNeighbors.add(edge.targetId);
        }
        if (edge.targetId === 'lemon-universe' || edge.targetId.startsWith('universe:')) {
          universeNeighbors.add(edge.sourceId);
        }
      }
      return snap.nodes.filter((n) => universeNeighbors.has(n.id));
    }
    return snap.nodes;
  });

  readonly filteredEdges = computed<ProjectMapEdge[]>(() => {
    const snap = this.snapshot();
    if (!snap) return [];
    const visibleIds = new Set(this.filteredNodes().map((n) => n.id));
    const kinds = this.activeKinds();
    return snap.edges.filter(
      (e) => kinds.has(e.kind) && visibleIds.has(e.sourceId) && visibleIds.has(e.targetId),
    );
  });

  readonly highlightedNodeIds = computed<ReadonlySet<string>>(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return new Set<string>();
    const set = new Set<string>();
    for (const n of this.filteredNodes()) {
      const matches =
        n.label.toLowerCase().includes(q) ||
        n.slug.toLowerCase().includes(q) ||
        (n.route && n.route.toLowerCase().includes(q)) ||
        n.apps.some((a) => a.appName.toLowerCase().includes(q) || String(a.port).includes(q));
      if (matches) set.add(n.id);
    }
    return set;
  });

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchQuery.set(target?.value ?? '');
  }

  toggleKind(kind: ProjectMapDependencyKind): void {
    this.activeKinds.update((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) {
        if (next.size > 1) {
          next.delete(kind);
        }
      } else {
        next.add(kind);
      }
      return next;
    });
  }

  isKindActive(kind: ProjectMapDependencyKind): boolean {
    return this.activeKinds().has(kind);
  }

  getKindCount(kind: ProjectMapDependencyKind): number {
    const counts = this.snapshot()?.counts.vectorsByKind;
    return counts ? counts[kind] ?? 0 : 0;
  }

  getKindDotClass(kind: ProjectMapDependencyKind): string {
    return DEPENDENCY_KIND_META[kind].dotClass;
  }

  getKindChipClass(kind: ProjectMapDependencyKind): string {
    return this.isKindActive(kind)
      ? DEPENDENCY_KIND_META[kind].badgeClass
      : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/25 opacity-55';
  }

  getKindLabel(kind: ProjectMapDependencyKind): string {
    return DEPENDENCY_KIND_META[kind].shortLabel;
  }

  getSegmentBtnClass(active: boolean): string {
    return active
      ? 'bg-primary-container text-on-primary-container shadow-2xs'
      : 'text-on-surface-variant hover:text-on-surface';
  }
}
