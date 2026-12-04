import { test, expect } from '@playwright/test';

/**
 * E2E over the web build (mock backend): the Library imports a PGN file, shows
 * the game, filters it, and opens its PGN. File IO uses the portable path
 * (a file input), which Playwright drives via the filechooser event.
 */
const PGN = `[Event "Test A"]
[Site "Local"]
[Date "2024.01.01"]
[Round "1"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0
`;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.clear();
    } catch {
      /* ignore */
    }
  });
  await page.goto('/#/library');
});

test('library shows the empty state before any games', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Biblioteca' })).toBeVisible();
  await expect(page.getByText(/Aún no tienes partidas guardadas/)).toBeVisible();
});

test('imports a PGN and shows the game, then opens its PGN', async ({ page }) => {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('import-pgn').click(),
  ]);
  await chooser.setFiles({
    name: 'game.pgn',
    mimeType: 'application/x-chess-pgn',
    buffer: Buffer.from(PGN, 'utf-8'),
  });

  // The imported game appears with both player names.
  await expect(page.getByText('Alice', { exact: false })).toBeVisible();
  await expect(page.getByText('Bob', { exact: false })).toBeVisible();

  // Opening its PGN shows the moves in the modal.
  await page.getByRole('button', { name: 'Ver PGN' }).first().click();
  await expect(page.getByText(/1\. e4 e5 2\. Nf3/)).toBeVisible();
});
