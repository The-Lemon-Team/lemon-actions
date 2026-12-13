import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { ChipInspectorDrawerComponent } from './components/chip-inspector-drawer/chip-inspector-drawer.component';
import { ImpulseLaunchpadComponent } from './components/impulse-launchpad/impulse-launchpad.component';
import { QuickBusFeedComponent } from './components/quick-bus-feed/quick-bus-feed.component';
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
    QuickBusFeedComponent,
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
      this.flight.setViewMode('horizontal');
    } else if (preset === 'rail') {
      this.flight.setViewMode('feed');
    }
  }

  onRailJumpHours(deltaHours: number): void {
    if (this.flight.viewMode() === 'feed') {
      const targetId =
        deltaHours > 0
          ? 'sec-future'
          : deltaHours === 0
            ? 'sec-recent'
            : `sec-hour-${deltaHours}`;
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    this.flight.jumpToRelativeHours(deltaHours);
  }

  onFilterByProject(projectSlug: string): void {
    this.flight.activeProject.set(projectSlug);
  }
}
