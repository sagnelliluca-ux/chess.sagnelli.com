/** Shared types for engine IPC. These mirror the Rust structs in src-tauri. */

export type EngineKind = 'play' | 'analysis';

export interface EngineOptionSpec {
  name: string;
  type: 'check' | 'spin' | 'combo' | 'button' | 'string';
  default: string | null;
  min: number | null;
  max: number | null;
  varValues: string[];
}

export interface EngineInfo {
  name: string;
  author: string;
  path: string;
  /** SHA-256 of the executable, when verified. */
  sha256: string | null;
  options: EngineOptionSpec[];
  /** Native UCI_Elo range as announced by this build, if supported. */
  uciEloMin: number | null;
  uciEloMax: number | null;
  supportsLimitStrength: boolean;
  supportsWdl: boolean;
}

export type EngineState =
  | { status: 'uninitialized' }
  | { status: 'starting' }
  | { status: 'ready'; info: EngineInfo }
  | { status: 'thinking' }
  | { status: 'error'; message: string };

/** A single principal variation returned during search. */
export interface PvLine {
  multipv: number;
  depth: number;
  selDepth: number | null;
  /** Centipawn score from the side-to-move's perspective. Null if mate. */
  scoreCp: number | null;
  /** Mate distance (positive = side to move mates in N). Null if not mate. */
  mateIn: number | null;
  /** WDL permille (win/draw/loss) from side to move, if the engine reports it. */
  wdl: [number, number, number] | null;
  nodes: number | null;
  nps: number | null;
  timeMs: number | null;
  /** Moves in UCI long algebraic notation (e.g. "e2e4"). */
  pv: string[];
}

/** Progress event streamed during an analysis/search. */
export interface SearchProgress {
  engine: EngineKind;
  fen: string;
  requestId: string;
  lines: PvLine[];
  depth: number;
  done: boolean;
}

/** Final result of a `go` search. */
export interface SearchResult {
  requestId: string;
  bestMove: string | null;
  ponder: string | null;
  lines: PvLine[];
  fen: string;
  engineVersion: string;
}

/** Search budget — maps to UCI `go` parameters. */
export interface SearchLimits {
  depth?: number;
  movetimeMs?: number;
  nodes?: number;
  multipv?: number;
}

/** Resource budget applied via setoption (Threads/Hash). */
export interface ResourceBudget {
  threads: number;
  hashMb: number;
}
