import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  formatClockTime,
  HORIZONTAL_NOW_PERCENT,
  VERTICAL_NOW_PERCENT,
} from '../../core/tube-math.utils';
import {
  ChipDensityMode,
  ProjectedTubeChip,
  TubeOrientation,
  TubeRulerTick,
} from '../../core/tube-types';
import { EventChipComponent } from '../event-chip/event-chip.component';

@Component({
  selector: 'app-starship-tube-stage',
  standalone: true,
  imports: [EventChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './starship-tube-stage.component.html',
})
export class StarshipTubeStageComponent {
  readonly chips = input<ProjectedTubeChip[]>([]);
  readonly rulerTicks = input<TubeRulerTick[]>([]);
  readonly orientation = input<TubeOrientation>('vertical');
  readonly density = input<ChipDensityMode>('simple');
  readonly paused = input(false);
  readonly isScrubbing = input(false);
  readonly isOffCenter = input(false);
  readonly focusMs = input<number>(Date.now());
  readonly selectedChipId = input<string | null>(null);
  readonly eventsPerMin = input(0);

  readonly selectChip = output<ProjectedTubeChip>();
  readonly returnCenter = output<void>();
  readonly scrubDeltaMs = output<number>();

  readonly nowAxisPct = computed(() =>
    this.orientation() === 'vertical' ? VERTICAL_NOW_PERCENT : HORIZONTAL_NOW_PERCENT,
  );

  readonly focusClock = computed(() => formatClockTime(this.focusMs(), true));

  readonly warpStars = [
    { id: 1, a: 8, b: 14, dur: 5.2, delay: 0.2, lg: false },
    { id: 2, a: 19, b: 78, dur: 4.1, delay: 1.4, lg: true },
    { id: 3, a: 31, b: 22, dur: 6.0, delay: 0.9, lg: false },
    { id: 4, a: 44, b: 86, dur: 3.8, delay: 2.1, lg: false },
    { id: 5, a: 56, b: 12, dur: 4.8, delay: 0.5, lg: true },
    { id: 6, a: 68, b: 72, dur: 5.5, delay: 1.8, lg: false },
    { id: 7, a: 79, b: 28, dur: 4.3, delay: 2.6, lg: false },
    { id: 8, a: 89, b: 82, dur: 6.4, delay: 1.1, lg: true },
    { id: 9, a: 14, b: 54, dur: 4.9, delay: 3.0, lg: false },
    { id: 10, a: 62, b: 44, dur: 3.7, delay: 0.7, lg: false },
    { id: 11, a: 38, b: 64, dur: 5.8, delay: 2.3, lg: true },
    { id: 12, a: 83, b: 18, dur: 4.4, delay: 1.5, lg: false },
  ];

  onStageWheel(event: WheelEvent): void {
    // Allow smooth 24h time-travel scrubbing with mouse wheel over the tube
    event.preventDefault();
    const dominant = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    const stepMinutes = event.shiftKey ? 90 : 25;
    const sign = dominant > 0 ? -1 : 1;
    this.scrubDeltaMs.emit(sign * stepMinutes * 60_000);
  }

  chipTopPct(chip: ProjectedTubeChip): number {
    return this.orientation() === 'vertical' ? chip.axisPct : chip.crossPct;
  }

  chipLeftPct(chip: ProjectedTubeChip): number {
    return this.orientation() === 'vertical' ? chip.crossPct : chip.axisPct;
  }
}
