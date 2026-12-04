/**
 * Engine facade. On desktop, drives two separate Stockfish processes (play /
 * analysis) through Rust commands and streams `info` via Tauri events. In the
 * browser it uses the local fallback engine so the app is fully usable without
 * the desktop shell (clearly reported as `mock-fallback`).
 */
import { isTauri } from '@/lib/platform';
import { invoke, listen } from './ipc';
import { mockAnalyze, mockBestMove } from './mock/mockEngine';
import type {
  EngineInfo,
  EngineKind,
  PvLine,
  ResourceBudget,
  SearchLimits,
  SearchProgress,
  SearchResult,
} from '@/types';

const MOCK_INFO: EngineInfo = {
  name: 'Fallback (navegador)',
  author: 'Chess Sagnelli',
  path: 'builtin://mock',
  sha256: null,
  options: [],
  uciEloMin: null,
  uciEloMax: null,
  supportsLimitStrength: false,
  supportsWdl: false,
};

export interface PlayRequest {
  fen: string;
  /** Effective search strength config resolved by the strength controller. */
  limits: SearchLimits;
  /** Native UCI_Elo to set, or null to use custom candidate selection. */
  uciElo: number | null;
  /** Target ELO (used by custom controller + mock). */
  targetElo: number;
  /** Candidate selection temperature controls (custom controller). */
  style: string;
  seed: number;
}

export const engineService = {
  async init(budget: { play: ResourceBudget; analysis: ResourceBudget }): Promise<void> {
    if (!isTauri()) return;
    await invoke('engine_init', { budget });
  },

  async getInfo(kind: EngineKind): Promise<EngineInfo> {
    if (!isTauri()) return MOCK_INFO;
    return invoke('engine_info', { kind });
  },

  /** Ask the play engine for a move (bot turn). */
  async play(req: PlayRequest): Promise<SearchResult> {
    if (!isTauri()) {
      // Simulate a short think time for UX parity.
      await delay(250 + Math.random() * 350);
      return mockBestMove(req.fen, req.targetElo, req.seed);
    }
    return invoke('engine_play', { req });
  },

  /** Run an analysis search, streaming progress via callback. Resolves on done. */
  async analyze(
    fen: string,
    limits: SearchLimits,
    onProgress?: (p: SearchProgress) => void,
  ): Promise<SearchResult> {
    if (!isTauri()) {
      const lines = mockAnalyze(fen, limits);
      onProgress?.({
        engine: 'analysis',
        fen,
        requestId: 'mock',
        lines,
        depth: limits.depth ?? 4,
        done: true,
      });
      await delay(80);
      return {
        requestId: 'mock',
        bestMove: lines[0]?.pv[0] ?? null,
        ponder: null,
        lines,
        fen,
        engineVersion: 'mock-fallback',
      };
    }
    const requestId = crypto.randomUUID();
    let unlisten: (() => void) | null = null;
    if (onProgress) {
      unlisten = await listen<SearchProgress>('analysis://progress', (p) => {
        if (p.requestId === requestId) onProgress(p);
      });
    }
    try {
      return await invoke<SearchResult>('engine_analyze', { fen, limits, requestId });
    } finally {
      unlisten?.();
    }
  },

  async stop(kind: EngineKind): Promise<void> {
    if (!isTauri()) return;
    await invoke('engine_stop', { kind });
  },

  /** Analyze a single position synchronously-ish for review (no streaming). */
  async evaluate(fen: string, limits: SearchLimits): Promise<PvLine[]> {
    if (!isTauri()) return mockAnalyze(fen, limits);
    const res = await invoke<SearchResult>('engine_analyze', {
      fen,
      limits,
      requestId: crypto.randomUUID(),
    });
    return res.lines;
  },
};

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
