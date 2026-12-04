import { useEffect } from 'react';
import { listen } from '@/services/ipc';
import { useEngineStore } from './engineStore';
import { useProfileStore } from '@/stores/profileStore';
import type { EngineKind, EngineState } from '@/types';

/**
 * Boots the engines once settings are loaded and keeps engine state in sync
 * with backend status events. Mounted once at the app root.
 */
export function useEngineStatus() {
  const settings = useProfileStore((s) => s.settings);
  const init = useEngineStore((s) => s.init);
  const setState = useEngineStore((s) => s.setState);
  const initialized = useEngineStore((s) => s.initialized);

  useEffect(() => {
    if (!settings || initialized) return;
    void init({
      play: { threads: settings.playThreads, hashMb: settings.playHashMb },
      analysis: { threads: settings.analysisThreads, hashMb: settings.analysisHashMb },
    });
  }, [settings, initialized, init]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    void listen<{ kind: EngineKind; state: EngineState }>('engine://status', (p) => {
      setState(p.kind, p.state);
    }).then((u) => {
      unlisten = u;
    });
    return () => unlisten?.();
  }, [setState]);
}
