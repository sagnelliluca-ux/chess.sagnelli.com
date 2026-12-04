import { test, expect } from '@playwright/test';

/**
 * E2E over the web build (mock backend). Verifies the Settings backup export
 * produces a JSON download of the user's data.
 */
test('exports a JSON backup from Settings', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.clear();
    } catch {
      /* ignore */
    }
  });
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-backup').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/chess-sagnelli-backup.*\.json$/);
});
