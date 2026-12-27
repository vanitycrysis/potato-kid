import { expect, test, type Page } from '@playwright/test';
import { boot, frames } from './helpers';

// The weather over the garden (D-130, ROADMAP step 4), as the map draws it.
const weather = (page: Page) => page.evaluate(() => window.__PK__!.weather()!);
const count = (marks: Record<string, number>, part: string) => Object.entries(marks).reduce((n, [name, k]) => n + (name.startsWith(`weather_${part}`) ? k : 0), 0);

for (const [sky, part, least] of [['breeze', 'leaf', 6], ['rain', 'drop', 12], ['mist', 'bank', 9], ['stars', 'light', 5]] as const) {
  test(`${sky}: it is there when the garden opens, and is its own`, async ({ page }) => {
    const errors = await boot(page, `?seed=3&debug=1&calm=1&sky=${sky}`);
    await frames(page, 3);
    await expect.poll(async () => count((await weather(page)).marks, part)).toBeGreaterThanOrEqual(least);
    const w = await weather(page);
    expect(w.amount[sky]).toBe(1);
    expect(w.wetness).toBe(sky === 'rain' ? 1 : 0);
    expect(w.lit > 0).toBe(sky !== 'breeze');
    expect(errors).toEqual([]);
  });
}

test('a test\'s garden is clear unless it asks, and the game\'s own sky is the save\'s', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  expect((await weather(page)).amount.clear).toBe(1);
  await boot(page, '?seed=3&debug=1&calm=1&sky=own');
  const { sky, to } = await page.evaluate(() => window.__PK__!.sky());
  expect(to).toBeGreaterThan(Date.now());
  expect((await weather(page)).amount[sky]).toBe(1);
});

test('in the rain a kid at a puddle jumps in it', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1&sky=rain');
  const at = (await weather(page)).puddles.find((p) => p.x === 1376)!;
  // How it gets there on its own is the sim's test (puddles.test.ts).
  const id = await page.evaluate((p) => {
    window.__PK__!.centerOn(p.x, p.y);
    return window.__PK__!.debugAdd!('plain', p.x + 8, p.y);
  }, at);
  const kid = () => page.evaluate((i) => window.__PK__!.kids().find((k) => k.id === i)?.activity, id);
  await expect.poll(kid).toBe('pause');
  // Looked at on every frame: a jump is short.
  await page.waitForFunction(() => window.__PK__!.weather()!.jumping > 10, null, { timeout: 10_000 });
});

test('reduced motion: the rain is there and stands still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page, '?seed=3&debug=1&calm=1&sky=rain');
  await frames(page, 3);
  const first = await weather(page);
  expect(first.amount.rain).toBe(1);
  expect(count(first.marks, 'drop')).toBeGreaterThan(3);
  await page.waitForTimeout(900);
  expect((await weather(page)).marks).toEqual(first.marks);
});

test('the return summary has one quiet line about the sky, or none', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1&sky=rain');
  await page.evaluate(() => window.__PK__!.debugAway!(120_000));
  const summary = page.getByRole('dialog', { name: 'Welcome back' });
  await expect(summary.locator('.offline-sky')).toHaveText('It’s raining in Applebrook.');
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => window.__PK__!.debugAway!(120_000));
  await expect(summary).toBeVisible();
  await expect(summary.locator('.offline-sky')).toHaveCount(0);
});

test('a Rare\'s night takes the weather\'s place while it is met, and gives it back', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1&sky=rain');
  const drops = async () => count((await weather(page)).marks, 'drop');
  await expect.poll(drops).toBeGreaterThanOrEqual(12);
  await page.evaluate(() => window.__PK__!.debugMeet!('rainbow', { body: 'round', face: 'classic' }));
  await expect.poll(drops, { timeout: 10_000 }).toBe(0);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect.poll(drops, { timeout: 10_000 }).toBeGreaterThanOrEqual(12);
});
