import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  DOMAIN_VISUAL_META,
  formatClockTime,
  formatDayHeading,
  formatRelativeFlightTime,
  formatShortDate,
} from '../../core/tube-math.utils';
import { TubeEventItem } from '../../core/tube-types';

export interface QuickFeedSection {
  id: string;
  label: string;
  dateLabel: string;
  isFuture: boolean;
  isRecent: boolean;
  hourKey: number;
  items: TubeEventItem[];
}

@Component({
  selector: 'app-quick-bus-feed',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quick-bus-feed.component.html',
})
export class QuickBusFeedComponent {
  readonly events = input<TubeEventItem[]>([]);
  readonly nowMs = input<number>(Date.now());
  readonly selectedId = input<string | null>(null);
  readonly connected = input(false);
  readonly eventsPerMin = input(0);

  readonly selectEvent = output<TubeEventItem>();
  readonly filterProject = output<string>();
  readonly spawnWave = output<void>();

  readonly copiedId = signal<string | null>(null);
  readonly failedThumbs = signal<Record<string, boolean>>({});

  readonly sections = computed<QuickFeedSection[]>(() => {
    const now = this.nowMs();
    const list = this.events();
    if (!list.length) return [];

    const future: TubeEventItem[] = [];
    const recent: TubeEventItem[] = [];
    const byHour = new Map<number, TubeEventItem[]>();

    for (const ev of list) {
      const delta = ev.timestampMs - now;
      if (delta > 30_000) {
        future.push(ev);
      } else if (delta >= -60 * 60_000) {
        recent.push(ev);
      } else {
        const d = new Date(ev.timestampMs);
        d.setMinutes(0, 0, 0);
        const hourStart = d.getTime();
        const arr = byHour.get(hourStart);
        if (arr) arr.push(ev);
        else byHour.set(hourStart, [ev]);
      }
    }

    const result: QuickFeedSection[] = [];
    if (future.length > 0) {
      future.sort((a, b) => a.timestampMs - b.timestampMs);
      result.push({
        id: 'sec-future',
        label: '☄️ Встречный план (+4ч)',
        dateLabel: formatDayHeading(future[0].timestampMs, now),
        isFuture: true,
        isRecent: false,
        hourKey: 1,
        items: future,
      });
    }

    if (recent.length > 0) {
      recent.sort((a, b) => b.timestampMs - a.timestampMs);
      result.push({
        id: 'sec-recent',
        label: '✦ Последний час · сейчас',
        dateLabel: formatDayHeading(now, now),
        isFuture: false,
        isRecent: true,
        hourKey: 0,
        items: recent,
      });
    }

    const sortedHours = Array.from(byHour.entries()).sort(([a], [b]) => b - a);
    for (const [hourStart, items] of sortedHours) {
      items.sort((a, b) => b.timestampMs - a.timestampMs);
      const from = formatClockTime(hourStart);
      const to = formatClockTime(hourStart + 3600_000);
      const deltaHrs = Math.floor((hourStart - now) / 3600_000);
      result.push({
        id: `sec-hour-${deltaHrs}`,
        label: `${from} – ${to}`,
        dateLabel: formatDayHeading(hourStart, now),
        isFuture: false,
        isRecent: false,
        hourKey: deltaHrs,
        items,
      });
    }

    return result;
  });

  metaFor(ev: TubeEventItem) {
    return DOMAIN_VISUAL_META[ev.domainKind];
  }

  clockTime(ms: number): string {
    return formatClockTime(ms);
  }

  shortDate(ms: number): string {
    return formatShortDate(ms);
  }

  relativeTime(ms: number): string {
    return formatRelativeFlightTime(ms - this.nowMs());
  }

  onThumbError(id: string): void {
    this.failedThumbs.update((m) => ({ ...m, [id]: true }));
  }

  async copyTopic(ev: TubeEventItem, domEvent: MouseEvent): Promise<void> {
    domEvent.stopPropagation();
    try {
      await navigator.clipboard.writeText(ev.topic);
      this.copiedId.set(ev.id);
      setTimeout(() => {
        if (this.copiedId() === ev.id) this.copiedId.set(null);
      }, 1200);
    } catch {
      // ignore clipboard errors
    }
  }

  onProjectClick(projectSlug: string, domEvent: MouseEvent): void {
    domEvent.stopPropagation();
    this.filterProject.emit(projectSlug);
  }
}
