import { describe, expect, it } from 'vitest';
import { isDue, newCard, reviewCard } from './schedule';
import { deriveDifficulty, deriveTheme, generateExercises } from './generate';
import { dueCount, selectQueue } from './select';
import type {
  Color,
  GameSummary,
  StoredReview,
  SrsCard,
  StoredReviewMove,
  TrainingExercise,
} from '@/types';

// ---------------- Scheduler ----------------

describe('SRS scheduler', () => {
  const NOW = '2026-01-01T00:00:00.000Z';

  it('a new card is always due', () => {
    expect(isDue(newCard(), NOW)).toBe(true);
  });

  it('"again" resets reps and makes the card due immediately, lowering ease', () => {
    const card = { ease: 2.5, intervalDays: 10, reps: 3, dueAt: NOW };
    const next = reviewCard(card, 'again', NOW);
    expect(next.reps).toBe(0);
    expect(next.intervalDays).toBe(0);
    expect(next.dueAt).toBe(NOW);
    expect(next.ease).toBeCloseTo(2.3, 5);
    expect(isDue(next, NOW)).toBe(true);
  });

  it('"good" grows the interval geometrically and schedules a future due date', () => {
    let card = newCard();
    card = reviewCard(card, 'good', NOW); // reps 1 -> 1 day
    expect(card.intervalDays).toBe(1);
    card = reviewCard(card, 'good', NOW); // reps 2 -> 3 days
    expect(card.intervalDays).toBe(3);
    card = reviewCard(card, 'good', NOW); // reps 3 -> round(3 * 2.5)
    expect(card.intervalDays).toBe(8);
    expect(isDue(card, NOW)).toBe(false);
  });

  it('"easy" raises ease and uses longer intervals', () => {
    const good = reviewCard(newCard(), 'good', NOW);
    const easy = reviewCard(newCard(), 'easy', NOW);
    expect(easy.ease).toBeGreaterThan(good.ease);
    expect(easy.intervalDays).toBeGreaterThanOrEqual(good.intervalDays);
  });

  it('ease never drops below the floor', () => {
    let card: SrsCard = { ease: 1.4, intervalDays: 0, reps: 0, dueAt: NOW };
    card = reviewCard(card, 'again', NOW);
    card = reviewCard(card, 'again', NOW);
    expect(card.ease).toBeGreaterThanOrEqual(1.3);
  });
});

// ---------------- Generator ----------------

function rmove(
  ply: number,
  color: Color,
  cls: StoredReviewMove['classification'],
  fenBefore: string,
  bestMoveUci: string,
  pv: string[],
): StoredReviewMove {
  return {
    ply,
    color,
    san: 'x',
    uci: 'a2a3',
    fenBefore,
    classification: cls,
    epLost: 0.3,
    accuracy: 10,
    bestMoveUci,
    bestMoveSan: 'x',
    evalBeforeCp: 100,
    evalBeforeMate: null,
    pv,
  };
}

const MATE_FEN = '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1';
const TACTIC_FEN = '4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1';
const QUIET_FEN = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

function summary(id: number, humanColor: Color | null): GameSummary {
  return {
    id,
    createdAt: '2026-01-01T00:00:00Z',
    whiteName: 'W',
    blackName: 'B',
    result: '1-0',
    termination: 'checkmate',
    humanColor,
    botElo: 1500,
    timePreset: 'blitz',
    openingName: null,
    moveCount: 10,
    favorite: false,
    reviewed: true,
    accuracyWhite: null,
    accuracyBlack: null,
  };
}

describe('exercise theme detection', () => {
  it('labels a mate-in-one as mate', () => {
    expect(deriveTheme(MATE_FEN, 'a1a8', ['a1a8'], 30)).toBe('mate');
  });
  it('labels a winning capture as tactic', () => {
    expect(deriveTheme(TACTIC_FEN, 'e4d5', ['e4d5'], 30)).toBe('tactic');
  });
  it('labels a quiet developing move as positional in the early game', () => {
    expect(deriveTheme(QUIET_FEN, 'g1f3', ['g1f3'], 3)).toBe('positional');
  });
  it('difficulty rises with the size of the mistake and clamps', () => {
    const small = deriveDifficulty(0.05, 10, 1500);
    const big = deriveDifficulty(0.6, 50, 1500);
    expect(big).toBeGreaterThan(small);
    expect(deriveDifficulty(5, 80, 3000)).toBeLessThanOrEqual(2600);
  });
});

describe('generateExercises', () => {
  it('builds exercises only from the human player’s trainable mistakes', () => {
    const review: StoredReview = {
      gameId: 1,
      engineVersion: 'mock',
      depth: 4,
      multipv: 2,
      playerRating: 1500,
      createdAt: '2026-01-01T00:00:00Z',
      moves: [
        rmove(1, 'white', 'blunder', MATE_FEN, 'a1a8', ['a1a8']), // human, kept
        rmove(2, 'black', 'blunder', TACTIC_FEN, 'e4d5', ['e4d5']), // opponent, skipped
        rmove(3, 'white', 'best', QUIET_FEN, 'g1f3', ['g1f3']), // not trainable, skipped
        rmove(5, 'white', 'mistake', TACTIC_FEN, 'e4d5', ['e4d5']), // human, kept (tactic)
        rmove(7, 'white', 'blunder', MATE_FEN, 'a1a8', ['a1a8']), // duplicate position, deduped
      ],
    };
    const drafts = generateExercises([review], { games: [summary(1, 'white')] });
    expect(drafts).toHaveLength(2);
    const themes = drafts.map((d) => d.theme).sort();
    expect(themes).toEqual(['mate', 'tactic']);
    expect(drafts.every((d) => d.sideToMove === 'w')).toBe(true);
    expect(drafts.find((d) => d.theme === 'mate')?.solution).toEqual(['a1a8']);
  });

  it('skips moves with no best move or missing position', () => {
    const review: StoredReview = {
      gameId: 2,
      engineVersion: 'mock',
      depth: 4,
      multipv: 1,
      playerRating: 1500,
      createdAt: '2026-01-01T00:00:00Z',
      moves: [{ ...rmove(1, 'white', 'blunder', '', '', []) }],
    };
    expect(generateExercises([review], { games: [summary(2, 'white')] })).toHaveLength(0);
  });
});

describe('selectQueue', () => {
  const NOW = '2026-06-01T00:00:00.000Z';
  function ex(id: number, p: Partial<TrainingExercise>): TrainingExercise {
    return {
      id,
      createdAt: NOW,
      sourceGameId: 1,
      sourcePly: 1,
      fen: 'startpos',
      sideToMove: 'w',
      bestMoveUci: 'e2e4',
      solution: ['e2e4'],
      theme: 'tactic',
      difficulty: 1500,
      favorite: false,
      ease: 2.5,
      intervalDays: 0,
      reps: 0,
      dueAt: null,
      ...p,
    };
  }

  it('counts and returns only due cards when any are due', () => {
    const list = [
      ex(1, { dueAt: '2026-01-01T00:00:00Z' }), // due
      ex(2, { dueAt: '2027-01-01T00:00:00Z' }), // future
      ex(3, { dueAt: null }), // new -> due
    ];
    expect(dueCount(list, NOW)).toBe(2);
    const q = selectQueue(list, { now: NOW });
    expect(q.map((e) => e.id).sort()).toEqual([1, 3]);
  });

  it('prioritizes favorites, then weak themes, among due cards', () => {
    const list = [
      ex(1, { dueAt: null, theme: 'positional' }),
      ex(2, { dueAt: null, theme: 'endgame' }), // weak theme
      ex(3, { dueAt: null, theme: 'tactic', favorite: true }), // favorite wins
    ];
    const q = selectQueue(list, { now: NOW, weakThemes: ['endgame'] });
    expect(q[0]?.id).toBe(3);
    expect(q[1]?.id).toBe(2);
  });

  it('falls back to upcoming cards when nothing is due', () => {
    const list = [
      ex(1, { dueAt: '2027-01-01T00:00:00Z' }),
      ex(2, { dueAt: '2026-12-01T00:00:00Z' }),
    ];
    expect(dueCount(list, NOW)).toBe(0);
    const q = selectQueue(list, { now: NOW });
    expect(q[0]?.id).toBe(2); // soonest upcoming first
  });
});
