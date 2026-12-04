import { test, expect } from '@playwright/test';

/**
 * E2E over the web build (mock backend). Covers the Play setup flow: the ELO
 * numeric field and slider stay in sync, a game starts, a legal move is made on
 * the board, and the fallback bot replies.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.clear();
    } catch {
      /* ignore */
    }
  });
  await page.goto('/');
});

test('app loads and shows the Play setup', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Jugar' })).toBeVisible();
  await expect(page.getByTestId('elo-value')).toBeVisible();
});

test('ELO numeric input and slider stay in sync', async ({ page }) => {
  const input = page.getByTestId('elo-input');
  await input.fill('1873');
  await input.press('Enter');
  await expect(page.getByTestId('elo-value')).toHaveText('1873');

  // Slider reflects the value and is adjustable with the keyboard.
  const slider = page.getByRole('slider');
  await expect(slider).toHaveAttribute('aria-valuenow', '1873');
  await slider.focus();
  await slider.press('ArrowRight');
  const after = Number(await slider.getAttribute('aria-valuenow'));
  expect(after).toBeGreaterThan(1873);
  await expect(page.getByTestId('elo-value')).toHaveText(String(after));
});

test('exact ELO is not rounded to the 50-step marks', async ({ page }) => {
  const input = page.getByTestId('elo-input');
  await input.fill('1327');
  await input.press('Enter');
  await expect(page.getByTestId('elo-value')).toHaveText('1327');
});

test('start a game, play a move, bot replies', async ({ page }) => {
  // Play as white vs the bot, unlimited time to keep the test deterministic.
  await page.getByRole('button', { name: 'Sin límite' }).click();
  await page.getByRole('button', { name: 'Jugar contra la computadora' }).click();

  // Board is visible.
  const board = page.getByRole('grid', { name: 'Tablero de ajedrez' });
  await expect(board).toBeVisible();

  // Make the move e2-e4 by clicking the pawn then the target square.
  // Pieces/cells are positioned; click via the piece glyph on e2 then e4 cell.
  // We click the center of the board coordinates for e2 and e4.
  const box = await board.boundingBox();
  if (!box) throw new Error('no board box');
  const sq = box.width / 8;
  const fileX = (f: number) => box.x + (f + 0.5) * sq; // a=0
  const rankY = (r: number) => box.y + (7 - r) * sq + sq / 2; // rank1 at bottom
  // e2 -> file e=4, rank 2 (index 1); e4 -> rank 4 (index 3)
  await page.mouse.click(fileX(4), rankY(1));
  await page.mouse.click(fileX(4), rankY(3));

  // After our move and the bot's reply, at least 2 half-moves are in the list.
  await expect(page.getByText('1.', { exact: false })).toBeVisible({ timeout: 10_000 });
  // The bot should have answered: a black move cell exists on row 1.
  await expect
    .poll(async () => {
      const text = await page.locator('button', { hasText: /^[a-hNBRQKO0-9x+#=-]+$/ }).count();
      return text;
    }, { timeout: 10_000 })
    .toBeGreaterThanOrEqual(2);
});
