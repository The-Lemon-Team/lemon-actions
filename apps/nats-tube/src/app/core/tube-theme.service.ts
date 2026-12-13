import { Injectable, effect, signal } from '@angular/core';
import { TubeThemeKey } from './tube-types';

const STORAGE_KEY = 'lemon_nats_tube_theme_v1';

export interface TubeThemeMeta {
  key: TubeThemeKey;
  label: string;
  icon: string;
}

export const TUBE_THEMES: readonly TubeThemeMeta[] = [
  { key: 'deep-cosmos', label: 'Космос', icon: '🌌' },
  { key: 'nebula', label: 'Туманность', icon: '🪐' },
  { key: 'day-orbit', label: 'Дневная орбита', icon: '☀️' },
];

@Injectable({ providedIn: 'root' })
export class TubeThemeService {
  readonly themes = TUBE_THEMES;
  readonly active = signal<TubeThemeKey>(this.restore());

  constructor() {
    effect(() => {
      const theme = this.active();
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-tube-theme', theme);
      }
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        // ignore storage errors
      }
    });
  }

  setTheme(theme: TubeThemeKey): void {
    this.active.set(theme);
  }

  cycle(): void {
    const idx = this.themes.findIndex((t) => t.key === this.active());
    const next = this.themes[(idx + 1) % this.themes.length];
    this.active.set(next.key);
  }

  private restore(): TubeThemeKey {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as TubeThemeKey | null;
      if (saved && this.themes.some((t) => t.key === saved)) return saved;
    } catch {
      // ignore
    }
    return 'deep-cosmos';
  }
}
