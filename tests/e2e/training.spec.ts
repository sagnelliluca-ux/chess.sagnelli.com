import { test, expect } from '@playwright/test';

/**
 * E2E over the web build (mock backend). Seeds a reviewed game with one human
 * blunder (a missed mate), generates an exercise from it, and drives the
 * solving UI: reveal the solution, then grade to advance. Board squares have no
 * labels, so instead of clicking pieces we verify the reveal/grade wiring.
 */
const MATE_FEN = '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1';

const game = {
  id: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  whiteName: 'Jugador',
  blackName: 'Bot 1500',
  humanColor: 'white',
  result: '1-0',
  termination: 'checkmate',
  timeControl: { baseSeconds: 300, incrementSeconds: 0, preset: 'blitz' },
  bot: { targetElo: 1500, estimatedElo: null, style: 'balanced', name: 'Bot 1500' },
  startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn: '',
  moves: [
    {
      ply: 41,
      san: 'Rb1',
      uci: 'a1b1',
      fenBefore: MATE_FEN,
      fenAfter: '6k1/5ppp/8/8/8/8/8/1R5K b - - 1 1',
      color: 'white',
      clockMs: null,
      timeSpentMs: null,
    },
  ],
};

const review = {
  gameId: 1,
  engineVersion: 'mock-fallback',
  depth: 4,
  multipv: 2,
  playerRating: 1500,
  createdAt: '2026-01-01T00:00:00.000Z',
  moves: [
    {
      ply: 41,
      color: 'white',
      san: 'Rb1',
      uci: 'a1b1',
      fenBefore: MATE_FEN,
      classification: 'blunder',
      epLost: 0.5,
      accuracy: 5,
      bestMoveUci: 'a1a8',
      bestMoveSan: 'Ra8#',
      evalBeforeCp: null,
      evalBeforeMate: 1,
      pv: ['a1a8'],
    },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    (seed) => {
      try {
        localStorage.clear();
        const raw = localStorage.getItem('chess-sagnelli-mockdb-v1');
        const base = raw ? JSON.parse(raw) : {};
        localStorage.setItem(
          'chess-sagnelli-mockdb-v1',
          JSON.stringify({
            ...base,
            games: [seed.game],
            reviews: { 1: seed.review },
            exercises: [],
            nextGameId: 2,
            nextExerciseId: 1,
          }),
        );
      } catch {
        /* ignore */
      }
    },
    { game, review },
  );
});

test('generates an exercise from a mistake and drives the solve UI', async ({ page }) => {
  await page.goto('/#/training');
  await expect(page.getByRole('heading', { name: 'Entrenamiento' })).toBeVisible();

  // No exercises yet (but there is a review to mine).
  await expect(page.getByText(/Aún no hay ejercicios/)).toBeVisible();

  await page.getByTestId('generate-exercises').click();

  // The solving UI appears with the derived theme and prompt.
  await expect(page.getByText('Encuentra la mejor jugada')).toBeVisible();
  await expect(page.getByText('Mate', { exact: true })).toBeVisible();

  // Reveal the solution → best move shown + grade buttons.
  await page.getByRole('button', { name: 'Revelar solución' }).click();
  await expect(page.getByText(/La mejor jugada era/)).toBeVisible();
  await expect(page.getByTestId('grade-again')).toBeVisible();

  // Grade it → the single due card is scheduled into the future, leaving none due.
  await page.getByRole('button', { name: 'Fácil' }).click();
  await expect(page.getByText(/No hay ejercicios pendientes/)).toBeVisible();
});
