import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// The kids of the weather (D-130, D-135): waiting on the step of a full garden, coming in, and their page.
test.use({ viewport: { width: 412, height: 891 }, hasTouch: true });

const onStep = (page: Page) => page.evaluate(() => window.__PK__!.map().onStep?.type ?? null);

/** A full garden with somebody on the step. */
async function full(page: Page, type: string, query = '') {
  const errors = await boot(page, `?seed=3&debug=1&calm=1${query}`);
  await page.evaluate((t) => {
    const pk = window.__PK__!;
    for (let i = 0; i < 12; i++) pk.debugAdd!('plain', 700 + 300 * (i % 6), 2900 + 260 * Math.floor(i / 6));
    pk.debugOnStep!(t);
  }, type);
  await expect.poll(() => onStep(page)).toBe(type);
  return errors;
}

test('with the garden full it stands in the door; a tap says who waits, and it comes in when there is room', async ({ page }) => {
  const errors = await full(page, 'watermelon', '&arrivals=1');
  const door = await page.evaluate(() => {
    const g = window.__PK__!.gardenFrame();
    window.__PK__!.centerOn(g.x, 2330);
    return window.__PK__!.worldToScreen(g.x, 2290);
  });
  await page.touchscreen.tap(door.x, door.y);
  const garden = page.getByRole('dialog', { name: 'Garden' });
  await expect(garden.getByRole('tab', { name: 'Arrivals' })).toHaveAttribute('aria-selected', 'true');
  await expect(garden.locator('.step-waiting')).toContainText('Waiting on the step');
  await expect(garden.locator('.step-waiting')).toContainText('Watermelon Kid');
  await page.keyboard.press('Escape');
  await expect(garden).toBeHidden();

  // A place opens: it walks out, new to the player.
  await page.evaluate(() => {
    window.__PK__!.debugGive!({ materials: 1e6 });
    window.__PK__!.debugCommand!({ type: 'upgrade', building: 'capacity' });
  });
  await expect.poll(() => page.evaluate(() => window.__PK__!.kids().some((k) => k.type === 'watermelon'))).toBe(true);
  expect(await onStep(page)).toBeNull();
  await expect.poll(() => page.evaluate(() => window.__PK__!.arrival()?.type)).toBe('watermelon');
  expect(errors).toEqual([]);
});

test('"Welcome back" says who is on the step, and shows it', async ({ page }) => {
  await full(page, 'raincoat');
  await page.evaluate(() => window.__PK__!.centerOn(900, 4600));
  await page.evaluate(() => window.__PK__!.debugAway!(120_000));
  const summary = page.getByRole('dialog', { name: 'Welcome back' });
  const line = summary.getByRole('button', { name: 'Raincoat Kid is on the step.' });
  // One row: the picture, the words and the arrow.
  expect((await line.boundingBox())!.height).toBeLessThan(60);
  await line.click();
  await expect(summary).toBeHidden();
  await expect.poll(() => page.evaluate(() => {
    const at = window.__PK__!.worldToScreen(window.__PK__!.gardenFrame().x, 2290);
    return at.x > 0 && at.x < innerWidth && at.y > 60 && at.y < innerHeight - 100;
  })).toBe(true);
  expect(await onStep(page)).toBe('raincoat');
});

test('its page says when it comes out; an ordinary kid’s says nothing of the weather', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => {
    window.__PK__!.debugAdd!('plain', 1100, 2900);
    window.__PK__!.debugAdd!('quilt', 1700, 2900);
  });
  await page.getByRole('button', { name: /Potato-Dex/ }).first().click();
  await page.locator('.dex-tile[data-kid=quilt]').click();
  await expect(page.locator('.dex-comes-out')).toHaveText('Comes out on nights with shooting stars.');
  await page.getByRole('button', { name: 'Back to kids' }).click();
  await page.locator('.dex-tile[data-kid=plain]').click();
  await expect(page.getByText('No recipes found').or(page.getByText('Found recipes')).first()).toBeAttached();
  await expect(page.locator('.dex-comes-out')).toHaveCount(0);
});
