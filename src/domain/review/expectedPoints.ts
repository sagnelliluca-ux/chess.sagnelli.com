/**
 * Expected Points (EP) model — our own documented model, not an engine output.
 *
 * EP = P(win) + 0.5·P(draw), in [0, 1], always from the perspective of the side
 * to move. Sources, in order of preference:
 *   1. Mate score        → 1 (we mate) or 0 (we are mated).
 *   2. Stockfish WDL      → (win + 0.5·draw) / 1000, when the engine reports it.
 *   3. Centipawn logistic → rating-dependent slope (steeper at higher ratings,
 *      because stronger players convert small edges more reliably).
 *
 * This is deliberately simple and transparent; it is documented in
 * docs/CLASSIFICATION_MODEL.md and is independent of any third-party "win%".
 */

export interface MoveEval {
  /** Centipawns from the side-to-move's perspective (null when mate). */
  cp: number | null;
  /** Mate distance (positive = side to move mates in N; null when not mate). */
  mate: number | null;
  /** Win/Draw/Loss permille from the side to move, if the engine reports it. */
  wdl?: [number, number, number] | null;
}

/**
 * Logistic slope (in centipawns) as a function of player rating. Smaller = a
 * steeper curve = small edges matter more. Clamped to a sane band.
 */
export function logisticScale(rating: number): number {
  const scale = 500 - rating * 0.14;
  return Math.max(170, Math.min(470, scale));
}

/** Expected Points for an evaluation, from the side-to-move's perspective. */
export function expectedPoints(evaln: MoveEval, playerRating = 1500): number {
  if (evaln.mate !== null && evaln.mate !== undefined) {
    return evaln.mate > 0 ? 1 : 0;
  }
  if (evaln.wdl) {
    const [w, d] = evaln.wdl;
    return clamp01((w + 0.5 * d) / 1000);
  }
  const cp = evaln.cp ?? 0;
  const scale = logisticScale(playerRating);
  return clamp01(1 / (1 + Math.pow(10, -cp / scale)));
}

/**
 * EP from the perspective of the OTHER side. Used to turn "EP after my move"
 * (which the engine reports for the opponent now on move) into my own EP.
 */
export function flipEp(ep: number): number {
  return 1 - ep;
}

function clamp01(x: number): number {
  if (Number.isNaN(x)) return 0.5;
  return Math.max(0, Math.min(1, x));
}
