import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { HourActivityBin, TubeOrientation } from '../../core/tube-types';

@Component({
  selector: 'app-time-rail-scrubber',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './time-rail-scrubber.component.html',
})
export class TimeRailScrubberComponent {
  readonly bins = input.required<HourActivityBin[]>();
  readonly orientation = input<TubeOrientation>('vertical');
  readonly isOffCenter = input(false);
  readonly offsetLabel = input('СЕЙЧАС');

  readonly jumpHours = output<number>();
  readonly returnCenter = output<void>();
}
