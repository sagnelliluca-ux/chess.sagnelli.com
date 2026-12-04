/**
 * Detects whether the app is running inside the Tauri desktop shell.
 * In the browser (Vitest, Playwright web build, Vite preview) this is false,
 * which lets services fall back to a mock/in-memory backend so the UI runs
 * everywhere while the real engine + SQLite path only activates on desktop.
 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export const PLATFORM = {
  get isTauri() {
    return isTauri();
  },
};
