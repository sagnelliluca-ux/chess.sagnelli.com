import { test, expect } from '@playwright/test';

/**
 * Offline check. The desktop app has no network at all; this proves the web
 * build has no runtime network dependency: we load the app, cut the network,
 * then still start a game, make a legal move and get a bot reply (from the
 * local fallback engine), and navigate between sections.
 */
test('the app is fully usable with the network cut', async ({ page, context }) => {
  await page.addInitScript(() => {
    try {
      localStorage.clear();
    } catch {
      /* ignore */
    }
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Jugar' })).toBeVisible();

  // Cut the network: nothing below may rely on a server.
  await context.setOffline(true);

  await page.getByRole('button', { name: 'Sin límite' }).click();
  await page.getByRole('button', { name: 'Jugar contra la computadora' }).click();

  const board = page.getByRole('grid', { name: 'Tablero de ajedrez' });
  await expect(board).toBeVisible();

  const box = await board.boundingBox();
  if (!box) throw new Error('no board box');
  const sq = box.width / 8;
  const fileX = (f: number) => box.x + (f + 0.5) * sq;
  const rankY = (r: number) => box.y + (7 - r) * sq + sq / 2;
  await page.mouse.click(fileX(4), rankY(1)); // e2
  await page.mouse.click(fileX(4), rankY(3)); // e4

  // The local fallback engine replies without any network.
  await expect
    .poll(
      async () => page.locator('button', { hasText: /^[a-hNBRQKO0-9x+#=-]+$/ }).count(),
      { timeout: 10_000 },
    )
    .toBeGreaterThanOrEqual(2);

  // Navigation still works offline.
  await page.goto('/#/statistics');
  await expect(page.getByRole('heading', { name: 'Estadísticas' })).toBeVisible();
});
