import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ALL_DOMAINS } from '../../core/tube-math.utils';
import { EventDomainKind, LaunchImpulseRequest } from '../../core/tube-types';

@Component({
  selector: 'app-impulse-launchpad',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './impulse-launchpad.component.html',
})
export class ImpulseLaunchpadComponent {
  readonly connected = input(false);
  readonly launch = output<LaunchImpulseRequest>();
  readonly spawnWave = output<void>();

  readonly mode = signal<'now' | 'schedule'>('now');
  readonly title = signal('');
  readonly domainKind = signal<EventDomainKind>('boards');
  readonly projectSlug = signal('lemon-core');
  readonly offsetMinutes = signal(30);
  readonly publishToNats = signal(false);

  readonly domains = ALL_DOMAINS.filter((d) => d.kind !== 'scheduler');
  readonly scheduleOffsets = [15, 30, 60, 120, 180];

  submit(): void {
    const clean = this.title().trim();
    if (!clean) return;
    this.launch.emit({
      mode: this.mode(),
      title: clean,
      domainKind: this.domainKind(),
      projectSlug: this.projectSlug(),
      offsetMinutes: this.offsetMinutes(),
      publishToNats: this.publishToNats(),
    });
    this.title.set('');
  }
}
