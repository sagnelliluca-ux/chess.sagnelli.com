import { create } from 'zustand';
import type { EngineInfo, EngineState } from '@/types';
import { engineService } from '@/services/engineService';
import { isTauri } from '@/lib/platform';

interface EngineStoreState {
  play: EngineState;
  analysis: EngineState;
  initialized: boolean;
  initError: string | null;
  init: (budget: {
    play: { threads: number; hashMb: number };
    analysis: { threads: number; hashMb: number };
  }) => Promise<void>;
  setState: (kind: 'play' | 'analysis', state: EngineState) => void;
}

export const useEngineStore = create<EngineStoreState>((set, get) => ({
  play: { status: 'uninitialized' },
  analysis: { status: 'uninitialized' },
  initialized: false,
  initError: null,
  init: async (budget) => {
    if (get().initialized) return;
    try {
      await engineService.init(budget);
      const [playInfo, analysisInfo]: [EngineInfo, EngineInfo] = await Promise.all([
        engineService.getInfo('play'),
        engineService.getInfo('analysis'),
      ]);
      set({
        play: { status: 'ready', info: playInfo },
        analysis: { status: 'ready', info: analysisInfo },
        initialized: true,
        initError: null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({
        initError: message,
        play: { status: 'error', message },
        analysis: { status: 'error', message },
        initialized: isTauri() ? false : true,
      });
    }
  },
  setState: (kind, state) => set({ [kind]: state } as Partial<EngineStoreState>),
}));
