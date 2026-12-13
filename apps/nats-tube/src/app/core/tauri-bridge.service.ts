import { Injectable, signal } from '@angular/core';
import { TauriWindowPreset } from './tube-types';
import { isTauriRuntime } from './tube-environment.service';

interface GlobalTauriApi {
  core?: {
    invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
}

@Injectable({ providedIn: 'root' })
export class TauriBridgeService {
  readonly isDesktop = isTauriRuntime();
  readonly alwaysOnTop = signal(false);
  readonly windowPreset = signal<TauriWindowPreset>('cockpit');

  async toggleAlwaysOnTop(): Promise<void> {
    const next = !this.alwaysOnTop();
    this.alwaysOnTop.set(next);
    await this.invokeSafe('set_always_on_top', { enabled: next });
  }

  async applyWindowPreset(preset: TauriWindowPreset): Promise<void> {
    this.windowPreset.set(preset);
    await this.invokeSafe('set_window_preset', { preset });
  }

  async setWindowTitle(title: string): Promise<void> {
    if (typeof document !== 'undefined') {
      document.title = title;
    }
    await this.invokeSafe('set_window_title', { title });
  }

  private async invokeSafe(cmd: string, args?: Record<string, unknown>): Promise<void> {
    if (typeof window === 'undefined') return;
    const tauri = (window as unknown as { __TAURI__?: GlobalTauriApi }).__TAURI__;
    if (!tauri?.core?.invoke) return;
    try {
      await tauri.core.invoke(cmd, args);
    } catch {
      // ignore bridge errors in browser preview mode
    }
  }
}
