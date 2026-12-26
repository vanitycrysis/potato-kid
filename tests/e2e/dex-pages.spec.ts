import { expect, test } from '@playwright/test';
import { boot } from './helpers';

// A kid's page in the Dex (Codex review, #166).

test('back from a kid’s page, the list is where it was', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => {
    for (const t of ['plain', 'fire', 'water', 'snow', 'wind', 'chef', 'snowman', 'sprout', 'steam', 'sail', 'firefighter', 'hero']) window.__PK__!.debugKnow!(t);
  });
  await page.locator('[data-nav=dex]').click();
  const body = page.locator('.sheet[role=dialog] .sheet-body');
  await body.evaluate((n) => (n.scrollTop = 260));
  await page.waitForTimeout(150);
  await page.locator('.dex-tile[data-kid]').nth(8).click({ position: { x: 40, y: 40 } });
  await expect(page.getByRole('button', { name: 'Back to kids' })).toBeVisible();
  const before = await page.evaluate(() => window.__PK__ && document.querySelector('.sheet[role=dialog] .sheet-body')!.scrollTop);
  expect(before).toBe(0);
  await page.getByRole('button', { name: 'Back to kids' }).click();
  await expect.poll(() => body.evaluate((n) => n.scrollTop)).toBeGreaterThan(200);
});

for (const width of [320, 360, 412]) {
  test(`${width} px: a Rare’s sparkles keep clear of its facts and inside the page`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await boot(page, '?seed=3&debug=1&calm=1');
    await page.evaluate(() => window.__PK__!.debugKnow!('rainbow'));
    await page.locator('[data-nav=dex]').click();
    await page.locator('.page-tab', { hasText: 'Rares' }).click();
    await page.locator('.dex-tile[data-kid=rainbow]').click();
    const box = async (l: string) => (await page.locator(`.sheet[role=dialog] ${l}`).boundingBox())!;
    const [art, facts, body] = [await box('.kid-top .portrait-sleeve img'), await box('.kid-top-facts'), await box('.sheet-body')];
    expect(art.x).toBeGreaterThanOrEqual(body.x);
    expect(art.x + art.width).toBeLessThanOrEqual(facts.x + 1);
    expect(facts.width).toBeGreaterThan(100);
  });
}
