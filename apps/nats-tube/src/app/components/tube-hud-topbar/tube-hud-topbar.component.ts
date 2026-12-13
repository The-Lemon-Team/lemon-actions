import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ALL_DOMAINS } from '../../core/tube-math.utils';
import { TUBE_THEMES } from '../../core/tube-theme.service';
import {
  ChipDensityMode,
  EventDomainKind,
  ServerEnvKey,
  ServerEnvOption,
  TauriWindowPreset,
  TubeOrientation,
  TubeScaleMode,
  TubeThemeKey,
} from '../../core/tube-types';

@Component({
  selector: 'app-tube-hud-topbar',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tube-hud-topbar.component.html',
})
export class TubeHudTopbarComponent {
  readonly connected = input(false);
  readonly loading = input(false);
  readonly paused = input(false);
  readonly showNoisy = input(false);
  readonly eventsPerMin = input(0);
  readonly noisySuppressed = input(0);
  readonly totalInWindow = input(0);
  readonly totalPublished = input(0);

  readonly orientation = input<TubeOrientation>('vertical');
  readonly scaleMode = input<TubeScaleMode>('warp');
  readonly density = input<ChipDensityMode>('simple');
  readonly activeTheme = input<TubeThemeKey>('deep-cosmos');
  readonly activeDomain = input<EventDomainKind | 'all'>('all');
  readonly activeProject = input<string>('all');
  readonly searchQuery = input<string>('');
  readonly domainCounts = input<Record<EventDomainKind, number>>({
    tasks: 0,
    economy: 0,
    boards: 0,
    media: 0,
    ai: 0,
    flows: 0,
    scheduler: 0,
    core: 0,
  });
  readonly projects = input<string[]>([]);

  readonly envOptions = input<readonly ServerEnvOption[]>([]);
  readonly activeEnvKey = input<ServerEnvKey>('proxy');
  readonly isDesktop = input(false);
  readonly alwaysOnTop = input(false);
  readonly windowPreset = input<TauriWindowPreset>('cockpit');

  readonly orientationChange = output<TubeOrientation>();
  readonly scaleModeChange = output<TubeScaleMode>();
  readonly densityChange = output<ChipDensityMode>();
  readonly themeCycle = output<void>();
  readonly domainChange = output<EventDomainKind | 'all'>();
  readonly projectChange = output<string>();
  readonly searchChange = output<string>();
  readonly envChange = output<ServerEnvKey>();
  readonly togglePause = output<void>();
  readonly toggleNoisy = output<void>();
  readonly reconnect = output<void>();
  readonly toggleAlwaysOnTop = output<void>();
  readonly presetChange = output<TauriWindowPreset>();

  readonly domains = ALL_DOMAINS;
  readonly themes = TUBE_THEMES;

  activeThemeIcon(): string {
    return this.themes.find((t) => t.key === this.activeTheme())?.icon ?? '🌌';
  }

  activeThemeLabel(): string {
    return this.themes.find((t) => t.key === this.activeTheme())?.label ?? 'Космос';
  }

  cycleDensity(): void {
    const order: ChipDensityMode[] = ['simple', 'detailed', 'orb'];
    const next = order[(order.indexOf(this.density()) + 1) % order.length];
    this.densityChange.emit(next);
  }

  densityLabel(): string {
    switch (this.density()) {
      case 'detailed':
        return '🏷️ Детали';
      case 'orb':
        return '🫧 Точки';
      default:
        return '✨ Простые';
    }
  }
}
