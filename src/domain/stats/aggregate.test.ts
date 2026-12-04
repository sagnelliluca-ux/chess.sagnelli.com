import { describe, expect, it } from 'vitest';
import { aggregateStats, deriveWeaknesses, MIN_SAMPLE_GAMES } from './aggregate';
import type { Color, GameResult, GameSummary, StoredReview, StoredReviewMove } from '@/types';

let autoId = 1;
function game(p: Partial<GameSummary> & { result: GameResult; humanColor: Color | null }): GameSummary {
  return {
    id: p.id ?? autoId++,
    createdAt: p.createdAt ?? '2026-01-01T00:00:00.000Z',
    whiteName: 'W',
    blackName: 'B',
    result: p.result,
    termination: 'checkmate',
    humanColor: p.humanColor,
    botElo: p.botElo ?? 1500,
    timePreset: p.timePreset ?? 'blitz',
    openingName: p.openingName ?? null,
    moveCount: p.moveCount ?? 20,
    favorite: false,
    reviewed: p.reviewed ?? false,
    accuracyWhite: p.accuracyWhite ?? null,
    accuracyBlack: p.accuracyBlack ?? null,
  };
}

function rmove(ply: number, color: Color, cls: StoredReviewMove['classification']): StoredReviewMove {
  return {
    ply,
    color,
    san: 'e4',
    uci: 'e2e4',
    fenBefore: 'startpos',
    classification: cls,
    epLost: cls === 'blunder' ? 0.3 : 0,
    accuracy: cls === 'blunder' ? 10 : 95,
    bestMoveUci: 'd2d4',
    bestMoveSan: 'd4',
    evalBeforeCp: 20,
    evalBeforeMate: null,
    pv: ['d2d4'],
  };
}

describe('aggregateStats', () => {
  it('computes totals, colour splits and win rates from the human perspective', () => {
    const games = [
      game({ result: '1-0', humanColor: 'white' }), // win
      game({ result: '0-1', humanColor: 'white' }), // loss
      game({ result: '1/2-1/2', humanColor: 'white' }), // draw
      game({ result: '0-1', humanColor: 'black' }), // win (black)
      game({ result: '*', humanColor: 'white' }), // unfinished, ignored
      game({ result: '1-0', humanColor: null }), // local 2P, ignored
    ];
    const s = aggregateStats({ games, reviews: [] });
    expect(s.totals.games).toBe(4);
    expect(s.totals.wins).toBe(2);
    expect(s.totals.losses).toBe(1);
    expect(s.totals.draws).toBe(1);
    expect(s.totals.winRate).toBeCloseTo(0.5, 5);
    expect(s.byColor.white.games).toBe(3);
    expect(s.byColor.black.games).toBe(1);
    expect(s.byColor.black.wins).toBe(1);
  });

  it('tracks trailing and best win streaks in chronological order', () => {
    const games = [
      game({ result: '1-0', humanColor: 'white', createdAt: '2026-01-01T00:00:00Z' }),
      game({ result: '1-0', humanColor: 'white', createdAt: '2026-01-02T00:00:00Z' }),
      game({ result: '0-1', humanColor: 'white', createdAt: '2026-01-03T00:00:00Z' }),
      game({ result: '1-0', humanColor: 'white', createdAt: '2026-01-04T00:00:00Z' }),
    ];
    const s = aggregateStats({ games, reviews: [] });
    expect(s.totals.bestStreak).toBe(2);
    expect(s.totals.currentStreak).toBe(1);
  });

  it('buckets by time preset and bot ELO and aggregates openings', () => {
    const games = [
      game({ result: '1-0', humanColor: 'white', timePreset: 'bullet', botElo: 900, openingName: 'Ruy López' }),
      game({ result: '1-0', humanColor: 'white', timePreset: 'bullet', botElo: 1800, openingName: 'Ruy López' }),
      game({ result: '0-1', humanColor: 'white', timePreset: 'rapid', botElo: 2600 }),
    ];
    const s = aggregateStats({ games, reviews: [] });
    expect(s.byTimePreset.find((b) => b.key === 'bullet')?.games).toBe(2);
    expect(s.byBotElo.map((b) => b.key)).toContain('2500');
    expect(s.openings[0]?.label).toBe('Ruy López');
    expect(s.openings[0]?.games).toBe(2);
  });

  it('averages accuracy only over the human side of reviewed games', () => {
    const games = [
      game({ result: '1-0', humanColor: 'white', accuracyWhite: 90, accuracyBlack: 40 }),
      game({ result: '0-1', humanColor: 'black', accuracyWhite: 30, accuracyBlack: 80 }),
    ];
    const s = aggregateStats({ games, reviews: [] });
    expect(s.accuracyTrend).toHaveLength(2);
    expect(s.averageAccuracy).toBeCloseTo(85, 5); // (90 + 80) / 2
  });

  it('attributes classification and phases only to the human moves', () => {
    const g = game({ id: 7, result: '1-0', humanColor: 'white' });
    const review: StoredReview = {
      gameId: 7,
      engineVersion: 'mock',
      depth: 4,
      multipv: 2,
      playerRating: 1500,
      createdAt: '2026-01-01T00:00:00Z',
      moves: [
        rmove(1, 'white', 'best'), // opening, human
        rmove(2, 'black', 'blunder'), // opponent, ignored
        rmove(41, 'white', 'blunder'), // endgame, human
      ],
    };
    const s = aggregateStats({ games: [g], reviews: [review] });
    expect(s.reviewedMoves).toBe(2);
    expect(s.classification.best).toBe(1);
    expect(s.classification.blunder).toBe(1);
    const endgame = s.phases.find((p) => p.phase === 'endgame')!;
    expect(endgame.moves).toBe(1);
    expect(endgame.blunders).toBe(1);
  });
});

describe('deriveWeaknesses', () => {
  const base = {
    totals: { games: 10, wins: 5, losses: 5, draws: 0, winRate: 0.5 },
    byBotElo: [],
    classification: {
      brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, book: 0,
      inaccuracy: 0, mistake: 0, miss: 0, blunder: 0,
    },
    reviewedMoves: 0,
  };

  it('stays silent when samples are below threshold', () => {
    const w = deriveWeaknesses({
      ...base,
      byColor: {
        white: { games: 2, wins: 2, losses: 0, draws: 0, winRate: 1 },
        black: { games: 1, wins: 0, losses: 1, draws: 0, winRate: 0 },
      },
      phases: [],
    });
    expect(w).toHaveLength(0);
  });

  it('flags a colour imbalance once both colours have enough games', () => {
    const w = deriveWeaknesses({
      ...base,
      byColor: {
        white: { games: MIN_SAMPLE_GAMES, wins: 5, losses: 0, draws: 0, winRate: 0.9 },
        black: { games: MIN_SAMPLE_GAMES, wins: 1, losses: 4, draws: 0, winRate: 0.2 },
      },
      phases: [],
    });
    expect(w.some((x) => x.id.startsWith('color-'))).toBe(true);
  });

  it('flags endgame fragility when the error rate is high with enough moves', () => {
    const w = deriveWeaknesses({
      ...base,
      byColor: {
        white: { games: 0, wins: 0, losses: 0, draws: 0, winRate: 0 },
        black: { games: 0, wins: 0, losses: 0, draws: 0, winRate: 0 },
      },
      phases: [
        { phase: 'opening', moves: 0, blunders: 0, mistakes: 0, inaccuracies: 0, avgAccuracy: null, errorRate: 0 },
        { phase: 'middlegame', moves: 0, blunders: 0, mistakes: 0, inaccuracies: 0, avgAccuracy: null, errorRate: 0 },
        { phase: 'endgame', moves: 40, blunders: 6, mistakes: 4, inaccuracies: 0, avgAccuracy: 50, errorRate: 25 },
      ],
    });
    expect(w.some((x) => x.id === 'phase-endgame' && x.severity === 'high')).toBe(true);
  });
});
