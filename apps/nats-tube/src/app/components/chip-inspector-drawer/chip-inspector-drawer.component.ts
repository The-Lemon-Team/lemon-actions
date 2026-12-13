import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { DOMAIN_VISUAL_META, formatClockTime, formatRelativeFlightTime } from '../../core/tube-math.utils';
import { TubeEventItem } from '../../core/tube-types';

@Component({
  selector: 'app-chip-inspector-drawer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chip-inspector-drawer.component.html',
  host: {
    '(document:keydown.escape)': 'close.emit()',
  },
})
export class ChipInspectorDrawerComponent {
  readonly event = input.required<TubeEventItem>();
  readonly clusterEvents = input<TubeEventItem[] | null>(null);
  readonly nowMs = input<number>(Date.now());

  readonly close = output<void>();
  readonly selectClusterItem = output<TubeEventItem>();
  readonly filterByProject = output<string>();

  readonly copiedState = signal<'topic' | 'json' | null>(null);

  readonly domainMeta = computed(() => DOMAIN_VISUAL_META[this.event().domainKind]);

  readonly exactTime = computed(() => formatClockTime(this.event().timestampMs, true));

  readonly relativeTime = computed(() =>
    formatRelativeFlightTime(this.event().timestampMs - this.nowMs()),
  );

  readonly payloadJson = computed(() => {
    const ev = this.event();
    const source = ev.raw?.payload ?? {
      topic: ev.topic,
      projectSlug: ev.projectSlug,
      domain: ev.domainKind,
      scheduled: ev.scheduled,
      status: ev.statusBadge ?? null,
      actor: ev.actorName ?? null,
      tags: ev.tags ?? [],
    };
    try {
      return JSON.stringify(source, null, 2);
    } catch {
      return null;
    }
  });

  async copyText(kind: 'topic' | 'json'): Promise<void> {
    const text = kind === 'topic' ? this.event().topic : this.payloadJson() ?? JSON.stringify(this.event(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      this.copiedState.set(kind);
      setTimeout(() => this.copiedState.set(null), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  }
}
