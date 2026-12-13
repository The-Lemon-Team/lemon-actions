import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ChipDensityMode, ProjectedTubeChip, TubeOrientation } from '../../core/tube-types';

@Component({
  selector: 'app-event-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './event-chip.component.html',
})
export class EventChipComponent {
  readonly chip = input.required<ProjectedTubeChip>();
  readonly density = input<ChipDensityMode>('simple');
  readonly orientation = input<TubeOrientation>('vertical');
  readonly selected = input(false);

  readonly pick = output<ProjectedTubeChip>();

  readonly thumbFailed = signal(false);

  shortTimeLabel(): string {
    const c = this.chip();
    if (c.event.scheduled) {
      return c.timeLabel.replace(/^через\s+/i, '+');
    }
    return c.absoluteTime;
  }

  onThumbError(): void {
    this.thumbFailed.set(true);
  }
}
