import { Injectable, computed, signal } from '@angular/core';
import { ServerEnvKey, ServerEnvOption } from './tube-types';

const STORAGE_KEY = 'lemon_nats_tube_env_v1';

export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { __TAURI__?: unknown; __TAURI_INTERNALS__?: unknown };
  return Boolean(w.__TAURI__ || w.__TAURI_INTERNALS__);
}

export const SERVER_ENV_OPTIONS: readonly ServerEnvOption[] = [
  {
    key: 'proxy',
    label: 'Dev Proxy (LAN)',
    shortLabel: 'Proxy · LAN',
    coreApiBase: '/core-api',
    mediaApiBase: '/media-api',
  },
  {
    key: 'lan',
    label: 'Prod LAN (192.168.1.100)',
    shortLabel: 'Prod LAN',
    coreApiBase: 'http://192.168.1.100:3000/api',
    mediaApiBase: 'http://192.168.1.100:3005',
  },
  {
    key: 'local',
    label: 'Localhost (127.0.0.1)',
    shortLabel: 'Local Dev',
    coreApiBase: 'http://127.0.0.1:3000/api',
    mediaApiBase: 'http://127.0.0.1:3005',
  },
  {
    key: 'tailscale',
    label: 'Tailscale (100.72.50.18)',
    shortLabel: 'Tailscale',
    coreApiBase: 'http://100.72.50.18:3000/api',
    mediaApiBase: 'http://100.72.50.18:3005',
  },
];

@Injectable({ providedIn: 'root' })
export class TubeEnvironmentService {
  readonly options = SERVER_ENV_OPTIONS;
  readonly isDesktopTauri = isTauriRuntime();

  private readonly envKey = signal<ServerEnvKey>(this.restore());

  readonly activeKey = this.envKey.asReadonly();
  readonly current = computed<ServerEnvOption>(
    () => this.options.find((opt) => opt.key === this.envKey()) ?? this.options[0],
  );
  readonly coreApiBase = computed(() => this.current().coreApiBase);
  readonly busApiBase = computed(() => `${this.current().coreApiBase}/bus`);
  readonly mediaApiBase = computed(() => this.current().mediaApiBase);

  setEnv(key: ServerEnvKey): void {
    if (!this.options.some((opt) => opt.key === key)) return;
    this.envKey.set(key);
    try {
      localStorage.setItem(STORAGE_KEY, key);
    } catch {
      // ignore storage errors
    }
  }

  private restore(): ServerEnvKey {
    const fallback: ServerEnvKey = this.isDesktopTauri ? 'lan' : 'proxy';
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as ServerEnvKey | null;
      if (saved && this.options.some((opt) => opt.key === saved)) {
        if (this.isDesktopTauri && saved === 'proxy') return 'lan';
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return fallback;
  }
}
