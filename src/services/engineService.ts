/**
 * Engine facade. On desktop, drives two separate Stockfish processes (play /
 * analysis) through Rust commands and streams `info` via Tauri events. In the
 * browser it uses the local fallback engine so the app is fully usable without
 * the desktop shell (clearly reported as `mock-fallback`).
 *
 * The TS request/response shapes here are mapped to/from the Rust structs in
 * `src-tauri/src/engine/mod.rs` (serde camelCase).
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

/** Parameters for the custom sub-native strength controller. */
export interface ControllerParams {
  temperature: number;
  maxEpLoss: number;
  candidates: number;
}

export interface PlayRequest {
  fen: string;
  /** Effective search budget resolved by the strength controller. */
  limits: SearchLimits;
  /** Native UCI_Elo to set, or null to use custom candidate selection. */
  uciElo: number | null;
  /** Target ELO (used by the mock and for reporting). */
  targetElo: number;
  /** Style label (reserved for candidate reweighting). */
  style: string;
  /** Custom-controller parameters (used when uciElo is null). */
  controller: ControllerParams;
  /** Deterministic seed for candidate selection. */
  seed: number;
}

/** Rust `PlayResponse` (serde camelCase). */
interface RustPlayResponse {
  bestMove: string | null;
  ponder: string | null;
  mode: string;
  scoreCp: number | null;
  mateIn: number | null;
  lines: PvLine[];
  elapsedMs: number;
}

/** Rust `AnalyzeResponse` (serde camelCase). */
interface RustAnalyzeResponse {
  bestMove: string | null;
  ponder: string | null;
  lines: PvLine[];
  elapsedMs: number;
}

/** Cached handshake info (same binary backs both engines). */
let cachedInfo: EngineInfo | null = null;

export const engineService = {
  /**
   * Locate + handshake the engine. `budget` is accepted for API stability;
   * resource budgeting is applied engine-side (play is single-threaded for
   * reproducibility; analysis uses the CPU budget).
   */
  async init(_budget?: { play: ResourceBudget; analysis: ResourceBudget }): Promise<void> {
    if (!isTauri()) return;
    cachedInfo = await invoke<EngineInfo>('engine_init');
  },

  async getInfo(_kind: EngineKind): Promise<EngineInfo> {
    if (!isTauri()) return MOCK_INFO;
    if (!cachedInfo) cachedInfo = await invoke<EngineInfo>('engine_init');
    return cachedInfo;
  },

  /** Ask the play engine for a move (bot turn). */
  async play(req: PlayRequest): Promise<SearchResult> {
    if (!isTauri()) {
      // Simulate a short think time for UX parity.
      await delay(250 + Math.random() * 350);
      return mockBestMove(req.fen, req.targetElo, req.seed);
    }
    const useNativeLimit = req.uciElo !== null;
    const request = {
      fen: req.fen,
      movetimeMs: req.limits.movetimeMs ?? null,
      depth: req.limits.depth ?? null,
      nodes: req.limits.nodes ?? null,
      useNativeLimit,
      uciElo: req.uciElo,
      controller: useNativeLimit
        ? null
        : {
            temperature: req.controller.temperature,
            maxEpLoss: req.controller.maxEpLoss,
            candidates: req.controller.candidates,
            seed: req.seed,
          },
    };
    const res = await invoke<RustPlayResponse>('engine_play', { request });
    return {
      requestId: crypto.randomUUID(),
      bestMove: res.bestMove,
      ponder: res.ponder,
      lines: res.lines,
      fen: req.fen,
      engineVersion: `${cachedInfo?.name ?? 'Stockfish'} (${res.mode})`,
    };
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
    const byPv = new Map<number, PvLine>();
    let unlisten: (() => void) | null = null;
    if (onProgress) {
      unlisten = await listen<PvLine>('analysis://info', (line) => {
        byPv.set(line.multipv, line);
        const lines = [...byPv.values()].sort((a, b) => a.multipv - b.multipv);
        onProgress({
          engine: 'analysis',
          fen,
          requestId,
          lines,
          depth: lines[0]?.depth ?? limits.depth ?? 0,
          done: false,
        });
      });
    }
    try {
      const request = {
        fen,
        multipv: limits.multipv ?? null,
        movetimeMs: limits.movetimeMs ?? null,
        depth: limits.depth ?? null,
        nodes: limits.nodes ?? null,
      };
      const res = await invoke<RustAnalyzeResponse>('engine_analyze', { request });
      onProgress?.({
        engine: 'analysis',
        fen,
        requestId,
        lines: res.lines,
        depth: res.lines[0]?.depth ?? 0,
        done: true,
      });
      return {
        requestId,
        bestMove: res.bestMove,
        ponder: res.ponder,
        lines: res.lines,
        fen,
        engineVersion: cachedInfo?.name ?? 'Stockfish',
      };
    } finally {
      unlisten?.();
    }
  },

  async stop(kind: EngineKind): Promise<void> {
    if (!isTauri()) return;
    await invoke(kind === 'play' ? 'engine_stop_play' : 'engine_stop_analysis');
  },

  /** Analyze a single position for review (no streaming). */
  async evaluate(fen: string, limits: SearchLimits): Promise<PvLine[]> {
    if (!isTauri()) return mockAnalyze(fen, limits);
    const request = {
      fen,
      multipv: limits.multipv ?? null,
      movetimeMs: limits.movetimeMs ?? null,
      depth: limits.depth ?? null,
      nodes: limits.nodes ?? null,
    };
    const res = await invoke<RustAnalyzeResponse>('engine_analyze', { request });
    return res.lines;
  },
};

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
