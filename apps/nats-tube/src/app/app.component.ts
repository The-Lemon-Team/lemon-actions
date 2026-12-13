import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { ChipInspectorDrawerComponent } from './components/chip-inspector-drawer/chip-inspector-drawer.component';
import { ImpulseLaunchpadComponent } from './components/impulse-launchpad/impulse-launchpad.component';
import { StarshipTubeStageComponent } from './components/starship-tube-stage/starship-tube-stage.component';
import { TimeRailScrubberComponent } from './components/time-rail-scrubber/time-rail-scrubber.component';
import { TubeHudTopbarComponent } from './components/tube-hud-topbar/tube-hud-topbar.component';
import { NatsFlightService } from './core/nats-flight.service';
import { TauriBridgeService } from './core/tauri-bridge.service';
import { TubeEnvironmentService } from './core/tube-environment.service';
import { formatRelativeFlightTime } from './core/tube-math.utils';
import { TubeThemeService } from './core/tube-theme.service';
import { ServerEnvKey, TauriWindowPreset } from './core/tube-types';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    TubeHudTopbarComponent,
    StarshipTubeStageComponent,
    TimeRailScrubberComponent,
    ChipInspectorDrawerComponent,
    ImpulseLaunchpadComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit {
  readonly flight = inject(NatsFlightService);
  readonly env = inject(TubeEnvironmentService);
  readonly theme = inject(TubeThemeService);
  readonly tauri = inject(TauriBridgeService);

  readonly offsetLabel = computed(() => {
    const offset = this.flight.timeOffsetMs();
    if (Math.abs(offset) <= 45_000) return 'СЕЙЧАС';
    return formatRelativeFlightTime(offset);
  });

  ngOnInit(): void {
    void this.flight.connect();
  }

  onEnvChange(key: ServerEnvKey): void {
    this.env.setEnv(key);
    void this.flight.connect();
  }

  onWindowPreset(preset: TauriWindowPreset): void {
    void this.tauri.applyWindowPreset(preset);
    if (preset === 'ribbon') {
      this.flight.orientation.set('horizontal');
    } else if (preset === 'rail') {
      this.flight.orientation.set('vertical');
      this.flight.density.set('simple');
    }
  }

  onFilterByProject(projectSlug: string): void {
    this.flight.activeProject.set(projectSlug);
  }
}
