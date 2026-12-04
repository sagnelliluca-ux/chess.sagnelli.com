/** Game, move and analysis record types (mirror the SQLite schema). */

export type Color = 'white' | 'black';

export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export type Termination =
  | 'checkmate'
  | 'stalemate'
  | 'repetition'
  | 'fifty_move'
  | 'insufficient'
  | 'timeout'
  | 'resignation'
  | 'agreement'
  | 'in_progress'
  | 'unknown';

export type BotStyle = 'balanced' | 'aggressive' | 'defensive' | 'positional';

export interface TimeControl {
  /** Base time in seconds. 0 = unlimited. */
  baseSeconds: number;
  /** Fischer increment per move in seconds. */
  incrementSeconds: number;
  /** Human-facing preset key (bullet/blitz/rapid/classical/custom/unlimited). */
  preset: string;
}

export interface BotConfig {
  targetElo: number;
  estimatedElo: number | null;
  style: BotStyle;
  name: string;
}

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface MoveRecord {
  /** Ply number starting at 1. */
  ply: number;
  san: string;
  uci: string;
  /** FEN *before* the move was played. */
  fenBefore: string;
  /** FEN *after* the move was played. */
  fenAfter: string;
  color: Color;
  /** Clock remaining after the move, ms. Null if untimed. */
  clockMs: number | null;
  /** Time spent on this move, ms. */
  timeSpentMs: number | null;
}

export interface GameRecord {
  id: number;
  createdAt: string;
  updatedAt: string;
  whiteName: string;
  blackName: string;
  /** Which side the human played, if any. */
  humanColor: Color | null;
  result: GameResult;
  termination: Termination;
  timeControl: TimeControl;
  bot: BotConfig | null;
  /** Starting position FEN (standard start unless a custom setup). */
  startFen: string;
  pgn: string;
  moves: MoveRecord[];
  ecoCode: string | null;
  openingName: string | null;
  favorite: boolean;
  /** Whether a full Game Review has been computed. */
  reviewed: boolean;
  /** Player accuracy from the latest review, if any. */
  accuracyWhite?: number | null;
  accuracyBlack?: number | null;
}

export interface GameSummary {
  id: number;
  createdAt: string;
  whiteName: string;
  blackName: string;
  result: GameResult;
  termination: Termination;
  humanColor: Color | null;
  botElo: number | null;
  timePreset: string;
  openingName: string | null;
  moveCount: number;
  favorite: boolean;
  reviewed: boolean;
  /** Player accuracy, if reviewed. */
  accuracyWhite: number | null;
  accuracyBlack: number | null;
}
