/**
 * Browser-only fallback engine. This is NOT Stockfish and never claims to be:
 * on desktop the real Stockfish process is used. This exists so the UI, play
 * flow and E2E tests work in a plain browser. It is a compact negamax search
 * with alpha-beta and piece-square tables over chess.js move generation, with
 * an ELO-scaled blunder/temperature model for the "play" path.
 */
import { Chess } from 'chess.js';
import type { PvLine, SearchResult, SearchLimits } from '@/types';

const PIECE_VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Midgame piece-square tables (white perspective, a8..h1 ordering per rank).
// Compact tables sufficient for a believable fallback opponent.
const PST: Record<string, number[]> = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5,
    10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20,
    -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10,
    0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10,
    5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0,
    -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10,
    -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0,
    0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0,
    5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0,
    0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40,
    -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30,
    -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0,
    10, 30, 20,
  ],
};

/** Static evaluation in centipawns, from White's perspective. */
function evaluate(chess: Chess): number {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? -100000 : 100000;
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) return 0;
  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r]![f]!;
      if (!piece) continue;
      const base = PIECE_VALUE[piece.type]!;
      const idx = r * 8 + f;
      const pst = PST[piece.type]!;
      const pstVal = piece.color === 'w' ? pst[idx]! : pst[63 - idx]!;
      const val = base + pstVal;
      score += piece.color === 'w' ? val : -val;
    }
  }
  return score;
}

interface SearchNode {
  score: number;
  move: string | null; // UCI
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  color: 1 | -1,
): SearchNode {
  if (depth === 0 || chess.isGameOver()) {
    return { score: color * evaluate(chess), move: null };
  }
  const moves = chess.moves({ verbose: true });
  // Move ordering: captures first.
  moves.sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0));
  let best: SearchNode = { score: -Infinity, move: null };
  for (const m of moves) {
    chess.move(m);
    const child = negamax(chess, depth - 1, -beta, -alpha, (color * -1) as 1 | -1);
    chess.undo();
    const score = -child.score;
    if (score > best.score) best = { score, move: m.from + m.to + (m.promotion ?? '') };
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}

/** Deterministic PRNG (mulberry32) so the ELO model is reproducible with a seed. */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Scalar score for a PV line in centipawns, with mate folded in as a large value. */
function lineScore(l: PvLine): number {
  if (l.mateIn !== null) return l.mateIn > 0 ? 1_000_000 - l.mateIn : -1_000_000 - l.mateIn;
  return l.scoreCp ?? 0;
}

function depthForElo(elo: number): number {
  if (elo < 600) return 1;
  if (elo < 1200) return 2;
  if (elo < 1800) return 3;
  return 4;
}

/** Produce ranked PV lines for a position (used by analysis path). */
export function mockAnalyze(fen: string, limits: SearchLimits): PvLine[] {
  const chess = new Chess(fen);
  const depth = Math.min(limits.depth ?? 4, 4);
  const multipv = limits.multipv ?? 1;
  const color = chess.turn() === 'w' ? 1 : -1;
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return [];
  const scored = moves.map((m) => {
    chess.move(m);
    const node = negamax(chess, depth - 1, -Infinity, Infinity, (color * -1) as 1 | -1);
    chess.undo();
    return { move: m, score: -node.score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, multipv).map((s, i) => {
    const mateScore = Math.abs(s.score) >= 90000;
    return {
      multipv: i + 1,
      depth,
      selDepth: depth,
      scoreCp: mateScore ? null : Math.round(s.score),
      mateIn: mateScore ? (s.score > 0 ? 1 : -1) : null,
      wdl: null,
      nodes: null,
      nps: null,
      timeMs: null,
      pv: [s.move.from + s.move.to + (s.move.promotion ?? '')],
    } satisfies PvLine;
  });
}

/** Pick a move for the bot at a target ELO, with reproducible seed. */
export function mockBestMove(fen: string, elo: number, seedBase: number): SearchResult {
  const depth = depthForElo(elo);
  const lines = mockAnalyze(fen, { depth, multipv: 6 });
  if (lines.length === 0) {
    return {
      requestId: 'mock',
      bestMove: null,
      ponder: null,
      lines: [],
      fen,
      engineVersion: 'mock-fallback',
    };
  }
  // ELO-scaled selection: lower ELO => higher temperature + larger allowed loss.
  // Mate scores are folded into a large centipawn-equivalent so a forced mate is
  // always treated as the strongest line.
  const rng = makeRng(seedBase ^ Math.floor(elo));
  const bestScore = lineScore(lines[0]!);
  const temperature = Math.max(0.05, (2000 - elo) / 900); // higher at low elo
  const maxLoss = Math.max(0, (1800 - elo) * 0.6); // cp of acceptable loss
  const candidates = lines.filter((l) => bestScore - lineScore(l) <= maxLoss + 40);
  const pool = candidates.length ? candidates : [lines[0]!];
  const weights = pool.map((l) => Math.exp((lineScore(l) - bestScore) / 100 / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  let chosen = pool[0]!;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i]!;
    if (r <= 0) {
      chosen = pool[i]!;
      break;
    }
  }
  return {
    requestId: 'mock',
    bestMove: chosen.pv[0] ?? null,
    ponder: null,
    lines,
    fen,
    engineVersion: 'mock-fallback',
  };
}
