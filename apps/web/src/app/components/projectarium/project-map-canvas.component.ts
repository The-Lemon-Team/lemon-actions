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
  ProjectMapNode,
} from '../../core/models/project-stand.models';
import {
  ALL_DEPENDENCY_KINDS,
  DEPENDENCY_KIND_META,
  computeEdgeCurve,
} from './project-map.util';

export interface RenderedMapEdge {
  edge: ProjectMapEdge;
  path: string;
  labelX: number;
  labelY: number;
  stroke: string;
  markerEnd: string;
  markerStart: string;
  isHighlighted: boolean;
  isDimmed: boolean;
  strokeWidth: number;
}

@Component({
  selector: 'app-project-map-canvas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-map-canvas.component.html',
  styleUrl: './project-map-canvas.component.css',
})
export class ProjectMapCanvasComponent {
  readonly nodes = input<ProjectMapNode[]>([]);
  readonly edges = input<ProjectMapEdge[]>([]);
  readonly selectedNodeId = input<string | null>(null);
  readonly highlightedNodeIds = input<ReadonlySet<string>>(new Set());

  readonly selectNode = output<string | null>();

  readonly hoveredNodeId = signal<string | null>(null);
  readonly hoveredEdgeId = signal<string | null>(null);
  readonly zoom = signal<number>(1);
  readonly panX = signal<number>(0);
  readonly panY = signal<number>(0);
  readonly customPositions = signal<Record<string, { x: number; y: number }>>({});

  private dragMode: 'none' | 'pan' | 'node' = 'none';
  private draggedNodeId: string | null = null;
  private dragStartClientX = 0;
  private dragStartClientY = 0;
  private dragStartPanX = 0;
  private dragStartPanY = 0;
  private dragStartNodeX = 0;
  private dragStartNodeY = 0;
  private didMoveDuringDrag = false;

  readonly dependencyKinds = ALL_DEPENDENCY_KINDS;

  readonly positionedNodes = computed<ProjectMapNode[]>(() => {
    const overrides = this.customPositions();
    return this.nodes().map((node) => {
      const custom = overrides[node.id];
      return custom ? { ...node, x: custom.x, y: custom.y } : node;
    });
  });

  readonly activeFocusId = computed<string | null>(
    () => this.hoveredNodeId() ?? this.selectedNodeId(),
  );

  readonly connectedNodeIds = computed<ReadonlySet<string>>(() => {
    const focusId = this.activeFocusId();
    if (!focusId) return new Set<string>();
    const set = new Set<string>([focusId]);
    for (const edge of this.edges()) {
      if (edge.sourceId === focusId) set.add(edge.targetId);
      if (edge.targetId === focusId) set.add(edge.sourceId);
    }
    return set;
  });

  readonly renderedEdges = computed<RenderedMapEdge[]>(() => {
    const nodeList = this.positionedNodes();
    const byId = new Map<string, ProjectMapNode>(nodeList.map((n) => [n.id, n]));
    const edgeList = this.edges();
    const focusId = this.activeFocusId();
    const hoveredEdge = this.hoveredEdgeId();

    const pairGroups = new Map<string, ProjectMapEdge[]>();
    for (const edge of edgeList) {
      const pairKey = [edge.sourceId, edge.targetId].sort().join('::');
      const group = pairGroups.get(pairKey) ?? [];
      group.push(edge);
      pairGroups.set(pairKey, group);
    }

    const result: RenderedMapEdge[] = [];
    for (const edge of edgeList) {
      const source = byId.get(edge.sourceId);
      const target = byId.get(edge.targetId);
      if (!source || !target) continue;

      const pairKey = [edge.sourceId, edge.targetId].sort().join('::');
      const group = pairGroups.get(pairKey) ?? [edge];
      const pairIndex = group.indexOf(edge);
      const curve = computeEdgeCurve(source, target, pairIndex, group.length);
      const meta = DEPENDENCY_KIND_META[edge.kind];
      const touchesFocus = focusId !== null && (edge.sourceId === focusId || edge.targetId === focusId);
      const isHighlighted = hoveredEdge === edge.id || touchesFocus;
      const isDimmed = (focusId !== null && !touchesFocus) || (hoveredEdge !== null && hoveredEdge !== edge.id && !touchesFocus);

      result.push({
        edge,
        path: curve.path,
        labelX: curve.labelX,
        labelY: curve.labelY,
        stroke: meta.stroke,
        markerEnd: `url(#arrow-${edge.kind})`,
        markerStart: edge.bidirectional ? `url(#arrow-start-${edge.kind})` : '',
        isHighlighted,
        isDimmed,
        strokeWidth: isHighlighted ? Math.max(2.6, edge.weight + 1.1) : Math.max(1.5, edge.weight * 0.75),
      });
    }
    return result;
  });

  readonly stageTransform = computed<string>(
    () => `translate(${this.panX()}, ${this.panY()}) scale(${this.zoom()})`,
  );

  readonly universeOrbitBounds = computed<{ x: number; y: number; rx: number; ry: number } | null>(() => {
    const list = this.positionedNodes();
    const hub = list.find((n) => n.slug === 'lemon-universe');
    const children = list.filter((n) => n.kind === 'UNIVERSE_INTERNAL');
    if (!hub || children.length === 0) return null;

    let maxDx = 120;
    let maxDy = 100;
    for (const child of children) {
      maxDx = Math.max(maxDx, Math.abs(child.x - hub.x) + 64);
      maxDy = Math.max(maxDy, Math.abs(child.y - hub.y) + 56);
    }
    return { x: hub.x, y: hub.y, rx: maxDx, ry: maxDy };
  });

  getKindStroke(kind: ProjectMapDependencyKind): string {
    return DEPENDENCY_KIND_META[kind].stroke;
  }

  getKindShortLabel(kind: ProjectMapDependencyKind): string {
    return DEPENDENCY_KIND_META[kind].shortLabel;
  }

  getNodeStatusColor(status: ProjectMapNode['status']): string {
    switch (status) {
      case 'ONLINE':
        return '#10b981';
      case 'DEGRADED':
        return '#f59e0b';
      case 'EVICTED':
        return '#ef4444';
      case 'INTERNAL':
        return '#8b5cf6';
      default:
        return '#94a3b8';
    }
  }

  isNodeDimmed(nodeId: string): boolean {
    const focusId = this.activeFocusId();
    if (focusId) {
      return !this.connectedNodeIds().has(nodeId);
    }
    const highlights = this.highlightedNodeIds();
    if (highlights.size > 0) {
      return !highlights.has(nodeId);
    }
    return false;
  }

  zoomIn(): void {
    this.zoom.update((z) => Math.min(1.9, Number((z + 0.15).toFixed(2))));
  }

  zoomOut(): void {
    this.zoom.update((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))));
  }

  resetViewport(): void {
    this.zoom.set(1);
    this.panX.set(0);
    this.panY.set(0);
    this.customPositions.set({});
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    if (event.deltaY < 0) {
      this.zoomIn();
    } else {
      this.zoomOut();
    }
  }

  onCanvasPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.dragMode = 'pan';
    this.didMoveDuringDrag = false;
    this.dragStartClientX = event.clientX;
    this.dragStartClientY = event.clientY;
    this.dragStartPanX = this.panX();
    this.dragStartPanY = this.panY();
  }

  onNodePointerDown(event: PointerEvent, node: ProjectMapNode): void {
    if (event.button !== 0) return;
    event.stopPropagation();
    this.dragMode = 'node';
    this.draggedNodeId = node.id;
    this.didMoveDuringDrag = false;
    this.dragStartClientX = event.clientX;
    this.dragStartClientY = event.clientY;
    this.dragStartNodeX = node.x;
    this.dragStartNodeY = node.y;
  }

  onPointerMove(event: PointerEvent): void {
    if (this.dragMode === 'none') return;
    const dx = event.clientX - this.dragStartClientX;
    const dy = event.clientY - this.dragStartClientY;
    if (Math.hypot(dx, dy) > 4) {
      this.didMoveDuringDrag = true;
    }

    if (this.dragMode === 'pan') {
      this.panX.set(Math.round(this.dragStartPanX + dx));
      this.panY.set(Math.round(this.dragStartPanY + dy));
    } else if (this.dragMode === 'node' && this.draggedNodeId) {
      const scale = this.zoom() || 1;
      const nextX = Math.round(this.dragStartNodeX + dx / scale);
      const nextY = Math.round(this.dragStartNodeY + dy / scale);
      const id = this.draggedNodeId;
      this.customPositions.update((prev) => ({
        ...prev,
        [id]: { x: nextX, y: nextY },
      }));
    }
  }

  onPointerUp(): void {
    if (this.dragMode === 'pan' && !this.didMoveDuringDrag) {
      this.selectNode.emit(null);
    }
    this.dragMode = 'none';
    this.draggedNodeId = null;
  }

  onNodeClick(event: MouseEvent, nodeId: string): void {
    event.stopPropagation();
    if (this.didMoveDuringDrag) return;
    this.selectNode.emit(this.selectedNodeId() === nodeId ? null : nodeId);
  }
}
