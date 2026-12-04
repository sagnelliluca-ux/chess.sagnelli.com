import { chromium } from 'playwright';

const exe = process.env.PW_CHROMIUM_PATH;
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 2 });
await page.goto('http://localhost:1420/');
await page.waitForSelector('[data-testid="elo-value"]');
await page.screenshot({ path: process.argv[2] + '/setup.png' });

// Start a game and play a couple moves to show the board populated.
await page.getByRole('button', { name: 'Sin límite' }).click();
await page.getByRole('button', { name: 'Jugar contra la computadora' }).click();
await page.waitForSelector('[role="grid"][aria-label="Tablero de ajedrez"]');
const board = page.getByRole('grid', { name: 'Tablero de ajedrez' });
const box = await board.boundingBox();
const sq = box.width / 8;
const fx = (f) => box.x + (f + 0.5) * sq;
const ry = (r) => box.y + (7 - r) * sq + sq / 2;
await page.mouse.click(fx(4), ry(1));
await page.mouse.click(fx(4), ry(3));
await page.waitForTimeout(1200);
await page.mouse.click(fx(3), ry(1));
await page.mouse.click(fx(3), ry(3));
await page.waitForTimeout(1200);
await page.screenshot({ path: process.argv[2] + '/game.png' });
await browser.close();
console.log('screenshots written');
