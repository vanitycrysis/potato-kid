import { expect, test } from '@playwright/test';
import { boot } from './helpers';

// Codex review of #166.

test('a book closed on its way up goes back from where it is', async ({ page }) => {
  await boot(page, '?seed=3&debug=1');
  const { before, after } = await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    document.querySelector<HTMLElement>('[data-nav=notebook]')!.click();
    const sheet = document.querySelector<HTMLElement>('.sheet[role=dialog]')!;
    const top = () => new DOMMatrix(getComputedStyle(sheet).transform).f;
    await frame();
    // Its entrance, held a third of the way.
    const [up] = sheet.getAnimations();
    up!.currentTime = 60;
    const before = top();
    sheet.querySelector<HTMLElement>('.sheet-close')!.click();
    const down = sheet.getAnimations().at(-1)!;
    down.pause();
    down.currentTime = 0;
    return { before, after: top() };
  });
  expect(before).toBeGreaterThan(50);
  expect(Math.abs(after - before)).toBeLessThan(12);
});

test('the Notebook counts the pantry while it is open', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => window.__PK__!.debugGive!({ pantry: { apple: 2 } }));
  await page.locator('[data-nav=notebook]').click();
  const note = page.locator('.sheet[role=dialog] [data-row=pantry] .notebook-note');
  await expect(note).toHaveText('2 bites stored');
  await page.evaluate(() => window.__PK__!.debugGive!({ pantry: { apple: 3 } }));
  await expect(note).not.toHaveText('2 bites stored');
});
