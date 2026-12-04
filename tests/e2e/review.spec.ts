import { test, expect } from '@playwright/test';

/**
 * E2E over the web build (mock backend). Game Review runs the whole pipeline
 * over the browser fallback engine (a slow pure-JS negamax, depth-capped), and
 * the live Analysis board streams MultiPV lines. These assert the UI wiring,
 * not engine strength — the browser engine is explicitly a weak fallback.
 */

// A tiny, real 4-ply game seeded straight into the mock DB (FENs computed with
// chess.js) so the review test needs no dependency on the Library import flow.
const SEED_DB = {
  nextGameId: 2,
  games: [
    {
      id: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      whiteName: 'Alice',
      blackName: 'Bob',
      humanColor: 'white',
      result: '*',
      termination: 'in_progress',
      timeControl: { baseSeconds: 300, incrementSeconds: 0, preset: 'blitz' },
      bot: null,
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      pgn: '',
      moves: [
        {
          ply: 1,
          san: 'e4',
          uci: 'e2e4',
          fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
          color: 'white',
          clockMs: null,
          timeSpentMs: null,
        },
        {
          ply: 2,
          san: 'e5',
          uci: 'e7e5',
          fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
          fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
          color: 'black',
          clockMs: null,
          timeSpentMs: null,
        },
        {
          ply: 3,
          san: 'Nf3',
          uci: 'g1f3',
          fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
          fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
          color: 'white',
          clockMs: null,
          timeSpentMs: null,
        },
        {
          ply: 4,
          san: 'Nc6',
          uci: 'b8c6',
          fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
          fenAfter: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
          color: 'black',
          clockMs: null,
          timeSpentMs: null,
        },
      ],
      ecoCode: null,
      openingName: null,
      favorite: false,
      reviewed: false,
      accuracyWhite: null,
      accuracyBlack: null,
    },
  ],
};

test.describe('Game Review', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((seed) => {
      try {
        localStorage.clear();
        const raw = localStorage.getItem('chess-sagnelli-mockdb-v1');
        const base = raw ? JSON.parse(raw) : {};
        localStorage.setItem(
          'chess-sagnelli-mockdb-v1',
          JSON.stringify({ ...base, games: seed.games, nextGameId: seed.nextGameId }),
        );
      } catch {
        /* ignore */
      }
    }, SEED_DB);
  });

  test('lists the seeded game and reviews it end-to-end', async ({ page }) => {
    // The browser fallback engine is a synchronous pure-JS negamax that blocks
    // the main thread in bursts during a review, so allow generous time.
    test.setTimeout(180_000);
    await page.goto('/#/review');
    // Picker shows the seeded game.
    const row = page.getByRole('link', { name: /Alice/ });
    await expect(row).toBeVisible();
    await row.click();

    // Run the review over the fallback engine. Don't wait for post-click
    // stability: the review freezes the thread while it computes.
    await page.getByTestId('run-review').click({ noWaitAfter: true });

    // The summary appears with two accuracy figures once analysis completes.
    const summary = page.getByTestId('review-summary');
    await expect(summary).toBeVisible({ timeout: 60_000 });
    await expect(summary.getByText('Blancas')).toBeVisible();
    await expect(summary.getByText('Negras')).toBeVisible();

    // The move list rendered the four plies (e4 appears as a move button).
    await expect(page.getByRole('button', { name: /^e4/ })).toBeVisible();
  });
});

test.describe('Live analysis', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {
        /* ignore */
      }
    });
  });

  test('streams engine lines for the start position', async ({ page }) => {
    await page.goto('/#/analysis');
    await page.getByRole('button', { name: 'Analizar', exact: true }).click();
    // At least one PV line row shows up from the fallback engine.
    await expect(page.getByTestId('pv-line').first()).toBeVisible({ timeout: 30_000 });
  });
});
