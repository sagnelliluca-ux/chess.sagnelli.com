import type { Color, MoveClassification } from './game';
import type { ClassificationCounts } from './profile';

/** One move of a persisted review, enriched with its game-move context. */
export interface StoredReviewMove {
  ply: number;
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  classification: MoveClassification;
  epLost: number;
  accuracy: number | null;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  evalBeforeCp: number | null;
  evalBeforeMate: number | null;
  pv: string[];
}

/** A persisted Game Review run for one game. */
export interface StoredReview {
  gameId: number;
  engineVersion: string;
  depth: number;
  multipv: number;
  playerRating: number;
  createdAt: string;
  moves: StoredReviewMove[];
}

export interface WinLossDraw {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
}

export interface BucketStat {
  key: string;
  label: string;
  games: number;
  wins: number;
  winRate: number;
}

export interface MonthlyStat {
  month: string; // YYYY-MM
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface AccuracyPoint {
  gameId: number;
  at: string;
  accuracy: number;
}

export interface PhaseStat {
  phase: 'opening' | 'middlegame' | 'endgame';
  moves: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  avgAccuracy: number | null;
  /** (blunders + mistakes) per 100 moves. */
  errorRate: number;
}

export interface Weakness {
  id: string;
  title: string;
  detail: string;
  /** How many games/moves the finding is based on (for honesty). */
  sample: number;
  severity: 'low' | 'medium' | 'high';
}

export interface StatsBundle {
  totals: WinLossDraw & { currentStreak: number; bestStreak: number };
  byColor: { white: WinLossDraw; black: WinLossDraw };
  byTimePreset: BucketStat[];
  byBotElo: BucketStat[];
  monthly: MonthlyStat[];
  accuracyTrend: AccuracyPoint[];
  averageAccuracy: number | null;
  openings: BucketStat[];
  classification: ClassificationCounts;
  phases: PhaseStat[];
  weaknesses: Weakness[];
  reviewedGames: number;
  reviewedMoves: number;
}
