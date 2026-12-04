/**
 * Player accuracy from Expected-Points loss. Our own documented model (not
 * Lichess CAPS). Per-move accuracy decays exponentially with EP loss; the
 * game accuracy for a side combines a harmonic mean (which punishes the worst
 * moves) with a volatility-weighted mean (sharp positions count for more).
 */

/** Decay constant: calibrated so EP loss 0.1 ≈ 65% accuracy. */
const K = 4.31;

/** Per-move accuracy in [0, 100] from EP loss in [0, 1]. */
export function moveAccuracy(loss: number): number {
  const l = Math.max(0, loss);
  return clamp(100 * Math.exp(-K * l), 0, 100);
}

export interface AccuracyEntry {
  /** Per-move accuracy, 0..100. */
  accuracy: number;
  /** Position volatility weight (how sharp the position was). >= 0. */
  weight: number;
}

/**
 * Aggregate per-move accuracies for one side into a single 0..100 figure:
 * the mean of the harmonic mean and the volatility-weighted mean.
 */
export function aggregateAccuracy(entries: AccuracyEntry[]): number {
  if (entries.length === 0) return 100;

  // Harmonic mean (floor each term so a single 0 doesn't collapse everything).
  let invSum = 0;
  for (const e of entries) invSum += 1 / Math.max(e.accuracy, 1);
  const harmonic = entries.length / invSum;

  // Volatility-weighted mean (fall back to a flat mean if all weights are ~0).
  let wSum = 0;
  let waSum = 0;
  for (const e of entries) {
    const w = Math.max(e.weight, 0) + 1e-3;
    wSum += w;
    waSum += e.accuracy * w;
  }
  const weighted = wSum > 0 ? waSum / wSum : flatMean(entries);

  return clamp((harmonic + weighted) / 2, 0, 100);
}

function flatMean(entries: AccuracyEntry[]): number {
  return entries.reduce((s, e) => s + e.accuracy, 0) / entries.length;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}
