import type { PvLine } from '@/types';

/**
 * Minimal centipawn → Expected-Points mapping used by the bot's style
 * selector. EP = P(win) + 0.5·P(draw) in [0, 1], from the side-to-move's
 * perspective, via a logistic on the engine's centipawn score.
 *
 * This is a deliberately simple, documented model for *move selection*. The
 * richer, rating-dependent Expected-Points model used by Game Review (with
 * Stockfish WDL when available) lands in milestone 6; this one is intentionally
 * independent of player rating.
 */
export function cpToEp(cp: number): number {
  return 1 / (1 + Math.pow(10, -cp / 400));
}

/** EP of a PV line from the side-to-move's perspective; mates collapse to 1/0. */
export function lineEp(line: PvLine): number {
  if (line.mateIn !== null && line.mateIn !== undefined) {
    return line.mateIn > 0 ? 1 : 0;
  }
  return cpToEp(line.scoreCp ?? 0);
}
