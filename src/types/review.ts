import type { Color, MoveClassification } from './game';
import type { ClassificationCounts } from './profile';
import type { MoveEval } from '@/domain/review/expectedPoints';

/** One fully analyzed move of a game. */
export interface AnalyzedMove {
  ply: number;
  san: string;
  uci: string;
  color: Color;
  fenBefore: string;
  fenAfter: string;
  classification: MoveClassification;
  /** EP of the best move available before (side-to-move perspective). */
  epBefore: number;
  /** EP after the move actually played (same perspective). */
  epAfter: number;
  epLoss: number;
  /** Per-move accuracy 0..100. */
  accuracy: number;
  /** Engine's best move in the position before (UCI / SAN). */
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  /** Eval of the best line before, and of the position after the played move. */
  evalBefore: MoveEval;
  evalAfter: MoveEval;
  /** Best principal variation before the move (UCI moves). */
  pv: string[];
  /** Eval from White's perspective, in pawns, for the chart. */
  evalForChart: number;
}

export interface ReviewSide {
  accuracy: number;
  counts: ClassificationCounts;
}

export interface ReviewSummary {
  white: ReviewSide;
  black: ReviewSide;
}

export interface ReviewResult {
  moves: AnalyzedMove[];
  summary: ReviewSummary;
}

/** Progress while a review runs. */
export interface ReviewProgress {
  done: number;
  total: number;
  /** Partial results collected so far. */
  partial: AnalyzedMove[];
}
