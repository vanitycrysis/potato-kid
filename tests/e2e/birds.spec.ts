import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// Applebrook's robins (D-128): one in the bird bath, one in the birdhouse, two in the grass.

const birds = (page: Page) => page.evaluate(() => window.__PK__!.birds!());
const at = async (page: Page, x: number, y: number) => page.evaluate(([a, b]) => window.__PK__!.centerOn(a!, b!), [x, y]);

test('the robin in the bath flies off from a kid beside it, and those far away stay', async ({ page }) => {
  const errors = await boot(page, '?seed=3&debug=1&calm=1');
  await at(page, 2440, 3360);
  await expect.poll(async () => (await birds(page))[0]).toEqual({ place: 'bath', doing: 'there', visible: true });
  await page.evaluate(() => window.__PK__!.debugAdd!('plain', 2440, 3480));
  await expect.poll(async () => (await birds(page))[0]!.doing).toMatch(/out|away/);
  await expect.poll(async () => (await birds(page))[0], { timeout: 10_000 }).toEqual({ place: 'bath', doing: 'away', visible: false });
  expect((await birds(page)).slice(1).map((b) => b.doing)).toEqual(['there', 'there', 'there']);
  expect(errors).toEqual([]);
});

test('reduced motion: the robins sit still, and a kid beside one hides it without a flight', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page, '?seed=3&debug=1&calm=1');
  await at(page, 2440, 3360);
  await expect.poll(async () => (await birds(page))[0]!.visible).toBe(true);
  await page.evaluate(() => window.__PK__!.debugAdd!('plain', 2440, 3480));
  await expect.poll(async () => (await birds(page))[0]!.visible).toBe(false);
  expect((await birds(page))[0]!.doing).toBe('away');
});
