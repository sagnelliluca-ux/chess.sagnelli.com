/**
 * Style-aware bot move selection among the engine's *real* candidate lines.
 *
 * Strength (how weak the bot is) is decided elsewhere (native UCI_Elo or the
 * Rust strength controller). Style is only a **bounded nudge**: it may pick a
 * different move among the near-best candidates, but never one that loses more
 * than `maxEpLoss` Expected Points vs. the best line. So a style can change the
 * character of play without ever making the bot stronger or play nonsense.
 *
 * Move semantics (capture / check / center / development / king safety) come
 * from chess.js via `ChessGame` — the single source of truth for the rules.
 * Pure and deterministic given `(fen, lines, style, seed)`.
 */
import { ChessGame } from '@/domain/chess/ChessGame';
import type { BotStyle, PvLine } from '@/types';
import { lineEp } from './ep';

export interface StyleSelectParams {
  /** Max EP a style nudge may cost vs. the best candidate. */
  maxEpLoss: number;
  /** Softmax temperature over EP loss (shared with the strength controller). */
  temperature: number;
  /** Deterministic seed. */
  seed: number;
}

const CENTER = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set([
  'c3', 'd3', 'e3', 'f3', 'c4', 'f4', 'c5', 'f5', 'c6', 'd6', 'e6', 'f6',
]);

interface Candidate {
  uci: string;
  ep: number;
  mult: number;
}

/**
 * Choose a bot move for `style`. Returns a UCI move, or null if there are no
 * usable candidate lines.
 */
export function selectWithStyle(
  fen: string,
  lines: PvLine[],
  style: BotStyle,
  params: StyleSelectParams,
): string | null {
  const cands: Candidate[] = [];
  for (const line of lines) {
    const uci = line.pv[0];
    if (!uci) continue;
    cands.push({ uci, ep: lineEp(line), mult: styleMultiplier(fen, uci, style) });
  }
  if (cands.length === 0) return null;
  if (cands.length === 1) return cands[0]!.uci;

  const bestEp = cands.reduce((m, c) => Math.max(m, c.ep), -Infinity);
  const pool = cands.filter((c) => bestEp - c.ep <= params.maxEpLoss + 1e-9);
  const usable = pool.length > 0 ? pool : [cands[0]!];

  const temp = Math.max(params.temperature, 1e-3);
  const weights = usable.map((c) => Math.exp(-(bestEp - c.ep) / temp) * c.mult);
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0) || !Number.isFinite(total)) return usable[0]!.uci;

  let r = unitFromSeed(params.seed) * total;
  for (let i = 0; i < usable.length; i++) {
    r -= weights[i]!;
    if (r <= 0) return usable[i]!.uci;
  }
  return usable[usable.length - 1]!.uci;
}

/**
 * A multiplicative weight (>0) reflecting how well a candidate move matches the
 * style. Balanced is always 1. Factors are modest; the EP-loss cap is the real
 * safety bound.
 */
export function styleMultiplier(fen: string, uci: string, style: BotStyle): number {
  if (style === 'balanced') return 1;

  const game = new ChessGame(fen);
  const vm = game.moveUci(uci);
  if (!vm) return 1;

  const isCapture = !!vm.captured || vm.flags.includes('e');
  const isCheck = vm.check;
  const isCastle = vm.flags.includes('k') || vm.flags.includes('q');
  const backRank = vm.color === 'w' ? '1' : '8';
  const isDevelopment =
    (vm.piece === 'n' || vm.piece === 'b') && vm.from[1] === backRank;
  const toCenter = CENTER.has(vm.to);
  const toExtended = EXTENDED_CENTER.has(vm.to);
  const kingWander = vm.piece === 'k' && !isCastle;

  let mult = 1;
  switch (style) {
    case 'aggressive':
      if (isCheck) mult *= 1.8;
      if (isCapture) mult *= 1.5;
      if (toCenter) mult *= 1.1;
      break;
    case 'defensive':
      if (isCastle) mult *= 1.9;
      if (kingWander) mult *= 0.5;
      if (isCheck) mult *= 0.9;
      break;
    case 'positional':
      if (toCenter) mult *= 1.6;
      else if (toExtended) mult *= 1.25;
      if (isDevelopment) mult *= 1.5;
      if (kingWander) mult *= 0.6;
      break;
  }
  return mult;
}

/** Deterministic uniform in [0, 1) from a 32-bit seed (mulberry32 step). */
function unitFromSeed(seed: number): number {
  let t = (seed >>> 0) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
