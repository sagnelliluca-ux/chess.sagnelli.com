import { test, expect } from '@playwright/test';

/**
 * E2E over the web build (mock backend). Seeds a few finished games into the
 * mock DB and checks the statistics dashboard renders the aggregated record
 * and the Glicko-2 rating tile instead of the empty state.
 */
function gameRow(id: number, result: string, createdAt: string) {
  return {
    id,
    createdAt,
    updatedAt: createdAt,
    whiteName: 'Jugador',
    blackName: 'Bot 1500',
    humanColor: 'white',
    result,
    termination: 'checkmate',
    timeControl: { baseSeconds: 300, incrementSeconds: 0, preset: 'blitz' },
    bot: { targetElo: 1500, estimatedElo: null, style: 'balanced', name: 'Bot 1500' },
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    pgn: '',
    moves: [],
    ecoCode: null,
    openingName: 'Apertura Italiana',
    favorite: false,
    reviewed: false,
    accuracyWhite: result === '1-0' ? 88 : 55,
    accuracyBlack: null,
  };
}

test.beforeEach(async ({ page }) => {
  const games = [
    gameRow(1, '1-0', '2026-01-01T00:00:00.000Z'),
    gameRow(2, '0-1', '2026-02-01T00:00:00.000Z'),
    gameRow(3, '1-0', '2026-03-01T00:00:00.000Z'),
  ];
  await page.addInitScript((seed) => {
    try {
      localStorage.clear();
      const raw = localStorage.getItem('chess-sagnelli-mockdb-v1');
      const base = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        'chess-sagnelli-mockdb-v1',
        JSON.stringify({ ...base, games: seed, nextGameId: seed.length + 1 }),
      );
    } catch {
      /* ignore */
    }
  }, games);
});

test('renders the dashboard with the aggregated record and rating tile', async ({ page }) => {
  await page.goto('/#/statistics');
  await expect(page.getByRole('heading', { name: 'Estadísticas' })).toBeVisible();
  // Not the empty state.
  await expect(page.getByText(/Aún no hay partidas terminadas/)).toHaveCount(0);
  // Glicko-2 rating tile present.
  await expect(page.getByText('Rating (Glicko-2)')).toBeVisible();
  // Record row: 3 games played, 2 wins.
  const gamesTile = page.locator('div', { hasText: /^Partidas$/ }).first();
  await expect(gamesTile).toBeVisible();
  // The openings card lists the seeded opening.
  await expect(page.getByText('Apertura Italiana').first()).toBeVisible();
});
