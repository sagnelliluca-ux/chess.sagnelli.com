/**
 * Move classification from Expected-Points loss and verified context.
 *
 * Thresholds are on EP loss (0..1) with half-open intervals and a small
 * tolerance. Priority (highest first): Book > Brilliant > Great > Best > Miss >
 * Excellent > Good > Inaccuracy > Mistake > Blunder.
 *
 * Every special category is gated on *verified* facts supplied by the review
 * orchestrator (book membership, a real material sacrifice checked via SEE/PV,
 * whether a single good move existed, whether the opponent just blundered). No
 * label is invented from vibes.
 */
import type { MoveClassification } from '@/types';

const EPS = 1e-4;

/** EP-loss thresholds (upper bound of each band). */
export const THRESHOLDS = {
  best: 0.02,
  good: 0.05,
  inaccuracy: 0.1,
  mistake: 0.2,
} as const;

export interface ClassifyInput {
  /** EP of the best move available (side-to-move perspective). */
  epBefore: number;
  /** EP after the move actually played (same perspective). */
  epAfter: number;
  /** True if the played move equals the engine's top move. */
  playedIsBest: boolean;
  /** This ply is still within known opening theory (book). */
  inBook: boolean;
  /**
   * A genuine material sacrifice, verified by the orchestrator (SEE/PV), not a
   * simple recapture or a trade.
   */
  isSacrifice: boolean;
  /**
   * Only one good move existed: the 2nd-best candidate was much worse
   * (EP gap > 0.15). Used for "Great".
   */
  onlyGoodMove: boolean;
  /**
   * The opponent's previous move was a mistake/blunder, i.e. this move had an
   * unusually good opportunity available. Used for "Miss".
   */
  opponentErredBefore: boolean;
}

export function epLoss(epBefore: number, epAfter: number): number {
  return Math.max(0, epBefore - epAfter);
}

export function classifyMove(input: ClassifyInput): MoveClassification {
  if (input.inBook) return 'book';

  const loss = epLoss(input.epBefore, input.epAfter);
  const isBest = input.playedIsBest || loss <= EPS;

  // Brilliant: a sound sacrifice that is (near-)best, keeps us at least equal,
  // and was not already trivially winning.
  if (input.isSacrifice && loss <= THRESHOLDS.best + EPS && input.epAfter >= 0.5 && input.epBefore < 0.9) {
    return 'brilliant';
  }

  // Great: the only good move, and the player found it.
  if (isBest && input.onlyGoodMove) {
    return 'great';
  }

  if (isBest && loss <= THRESHOLDS.best + EPS) {
    return 'best';
  }

  // Miss: a real opportunity (opponent just erred) thrown away by a sizeable
  // margin. Takes precedence over the generic inaccuracy/mistake/blunder label.
  if (input.opponentErredBefore && loss >= THRESHOLDS.inaccuracy - EPS) {
    return 'miss';
  }

  if (loss <= THRESHOLDS.best + EPS) return 'excellent';
  if (loss <= THRESHOLDS.good + EPS) return 'good';
  if (loss <= THRESHOLDS.inaccuracy + EPS) return 'inaccuracy';
  if (loss <= THRESHOLDS.mistake + EPS) return 'mistake';
  return 'blunder';
}
