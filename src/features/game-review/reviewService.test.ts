import { describe, expect, it } from 'vitest';
import { ChessGame } from '@/domain/chess/ChessGame';
import { reviewGame } from './reviewService';
import { CLASSIFICATIONS } from '@/features/statistics/counts';
import { STARTING_FEN } from '@/domain/chess/types';
import type { GameRecord, MoveRecord } from '@/types';

/** Build a GameRecord by playing a list of UCI moves from the start. */
function buildGame(ucis: string[]): GameRecord {
  const g = new ChessGame();
  const moves: MoveRecord[] = [];
  ucis.forEach((uci, i) => {
    const fenBefore = g.fen();
    const mv = g.moveUci(uci);
    if (!mv) throw new Error(`illegal setup move ${uci}`);
    moves.push({
      ply: i + 1,
      san: mv.san,
      uci: mv.uci,
      fenBefore,
      fenAfter: g.fen(),
      color: mv.color === 'w' ? 'white' : 'black',
      clockMs: null,
      timeSpentMs: null,
    });
  });
  return {
    id: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    whiteName: 'White',
    blackName: 'Black',
    humanColor: 'white',
    result: '*',
    termination: 'in_progress',
    timeControl: { baseSeconds: 300, incrementSeconds: 0, preset: 'blitz' },
    bot: null,
    startFen: STARTING_FEN,
    pgn: '',
    moves,
    ecoCode: null,
    openingName: null,
    favorite: false,
    reviewed: false,
    accuracyWhite: null,
    accuracyBlack: null,
  };
}

describe('reviewGame (over the mock engine)', () => {
  it('analyzes every move and produces a coherent summary', async () => {
    const game = buildGame(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6']);
    const progress: number[] = [];
    const result = await reviewGame(
      game,
      { depth: 2, multipv: 2, rating: 1500 },
      { onProgress: (p) => progress.push(p.done) },
    );

    expect(result.moves).toHaveLength(6);
    for (const m of result.moves) {
      expect(CLASSIFICATIONS).toContain(m.classification);
      expect(m.accuracy).toBeGreaterThanOrEqual(0);
      expect(m.accuracy).toBeLessThanOrEqual(100);
      expect(m.epBefore).toBeGreaterThanOrEqual(0);
      expect(m.epBefore).toBeLessThanOrEqual(1);
      expect(m.epLoss).toBeGreaterThanOrEqual(0);
    }
    // Progress was reported for each ply, in order.
    expect(progress).toEqual([1, 2, 3, 4, 5, 6]);

    for (const side of [result.summary.white, result.summary.black]) {
      expect(side.accuracy).toBeGreaterThanOrEqual(0);
      expect(side.accuracy).toBeLessThanOrEqual(100);
    }
    // Three moves each colour.
    const whiteCount = Object.values(result.summary.white.counts).reduce((a, b) => a + b, 0);
    expect(whiteCount).toBe(3);
  }, 60000);

  it('stops early when cancelled and returns partial results', async () => {
    const game = buildGame(['e2e4', 'e7e5', 'g1f3', 'b8c6']);
    let calls = 0;
    const result = await reviewGame(
      game,
      { depth: 2, multipv: 1, rating: 1500 },
      { shouldCancel: () => calls++ >= 2 },
    );
    expect(result.moves.length).toBeLessThan(4);
  }, 60000);
});
