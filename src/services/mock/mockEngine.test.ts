import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { mockAnalyze, mockBestMove } from './mockEngine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('mockEngine (browser fallback)', () => {
  it('returns legal best moves from the start position', () => {
    const res = mockBestMove(START, 1500, 42);
    expect(res.bestMove).toBeTruthy();
    const chess = new Chess(START);
    const legal = chess.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
    expect(legal).toContain(res.bestMove);
  });

  it('is deterministic for a fixed seed and elo', () => {
    const a = mockBestMove(START, 800, 7);
    const b = mockBestMove(START, 800, 7);
    expect(a.bestMove).toBe(b.bestMove);
  });

  it('ranks analysis lines best-first by score', () => {
    const lines = mockAnalyze(START, { depth: 2, multipv: 4 });
    expect(lines.length).toBeGreaterThan(0);
    for (let i = 1; i < lines.length; i++) {
      const prev = lines[i - 1]!.scoreCp ?? -Infinity;
      const cur = lines[i]!.scoreCp ?? -Infinity;
      expect(prev).toBeGreaterThanOrEqual(cur);
    }
  });

  it('finds a mate-in-one (back-rank) as the top move', () => {
    // White: Ra1 delivers Ra8# against a boxed-in black king.
    const fen = '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1';
    const res = mockBestMove(fen, 2000, 1);
    // Ra8 is checkmate here.
    expect(res.bestMove).toBe('a1a8');
    expect(res.lines[0]?.mateIn).not.toBeNull();
  });
});
