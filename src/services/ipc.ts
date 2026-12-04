import { isTauri } from '@/lib/platform';

/**
 * Thin, typed wrapper over Tauri's `invoke`. All backend commands go through
 * here. In a non-Tauri context (tests, web preview) callers should branch on
 * `isTauri()` and use the mock backend instead; `invoke` will throw if called.
 */
export class IpcError extends Error {
  constructor(
    public command: string,
    message: string,
  ) {
    super(`[${command}] ${message}`);
    this.name = 'IpcError';
  }
}

type InvokeFn = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

let cachedInvoke: InvokeFn | null = null;

async function getInvoke(): Promise<InvokeFn> {
  if (cachedInvoke) return cachedInvoke;
  const mod = await import('@tauri-apps/api/core');
  cachedInvoke = mod.invoke as InvokeFn;
  return cachedInvoke;
}

export async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    throw new IpcError(command, 'Tauri runtime not available (running in browser context)');
  }
  try {
    const fn = await getInvoke();
    return await fn<T>(command, args);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new IpcError(command, message);
  }
}

/** Subscribe to a Tauri event. Returns an unlisten function. No-op in browser. */
export async function listen<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<() => void> {
  if (!isTauri()) return () => {};
  const mod = await import('@tauri-apps/api/event');
  const unlisten = await mod.listen<T>(event, (e) => handler(e.payload));
  return unlisten;
}
