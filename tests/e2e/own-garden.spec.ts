import { expect, test, type Page } from '@playwright/test';
import { boot, frames } from './helpers';

// Decorations bought, placed, moved and put away (D-130, ROADMAP step 3), as the map draws them.
const BENCH = { x: 781, y: 2433 };
const command = (page: Page, cmd: object) => page.evaluate((c) => window.__PK__!.debugCommand!(c as never), cmd);
const shot = async (page: Page, name: string) => {
  if (process.env.WISH_SHOTS) await page.screenshot({ path: `${process.env.WISH_SHOTS}/${name}.png` });
};

test('a bench that moves takes its seats, its shadow and its sitter\'s leave with it', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  const id = await page.evaluate((b) => {
    const pk = window.__PK__!;
    pk.centerOn(b.x, b.y + 200);
    return pk.debugAdd!('plain', b.x - 98, b.y + 125);
  }, BENCH);
  await page.waitForTimeout(400);
  const k = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
  const seat = await page.evaluate((b) => window.__PK__!.worldToScreen(b.x - 98, b.y - 44), BENCH);
  await page.mouse.move(k.x, k.y - 20);
  await page.mouse.down();
  await page.mouse.move(seat.x, seat.y, { steps: 10 });
  await page.mouse.up();
  const kid = () => page.evaluate((i) => window.__PK__!.kids().find((q) => q.id === i)!, id);
  await expect.poll(async () => (await kid()).activity).toBe('visit');
  await shot(page, 'own-1-before');
  const to = { x: 960, y: 2520 };
  await command(page, { type: 'moveDecoration', site: 0, ...to });
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden()[0])).toEqual({ id: 'bench', ...to });
  await expect.poll(async () => (await kid()).activity).not.toBe('visit');
  await frames(page, 10);
  await shot(page, 'own-2-moved');
  // It sits down again where the bench stands now.
  const k2 = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
  const seat2 = await page.evaluate((b) => window.__PK__!.worldToScreen(b.x + 98, b.y - 44), to);
  await page.mouse.move(k2.x, k2.y - 20);
  await page.mouse.down();
  await page.mouse.move(seat2.x, seat2.y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => { const q = await kid(); return [Math.round(q.x), Math.round(q.y)]; }).toEqual([to.x + 98, to.y - 44]);
  await shot(page, 'own-3-seated');
});

test('the pond and the swing go and come whole, and two swings each go their own way', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => window.__PK__!.centerOn(1104, 4042));
  const garden = () => page.evaluate(() => window.__PK__!.garden().map((d) => d?.id));
  await command(page, { type: 'storeDecoration', site: 1 });
  await expect.poll(garden).not.toContain('shallow_pond');
  await frames(page, 10);
  await shot(page, 'own-4-no-pond');
  await page.evaluate(() => window.__PK__!.debugGive!({ materials: 1e6 }));
  await command(page, { type: 'buyDecoration', id: 'swing' });
  await command(page, { type: 'placeDecoration', id: 'swing', x: 1060, y: 4030 });
  await expect.poll(async () => (await garden()).filter((d) => d === 'swing').length).toBe(2);
  await frames(page, 20);
  await shot(page, 'own-5-swing');
  await command(page, { type: 'storeDecoration', site: 1 });
  // The pond's old corner lay under a bush: it comes back a hand's breadth up and left.
  await command(page, { type: 'placeDecoration', id: 'shallow_pond', x: 1062, y: 4000 });
  await expect.poll(garden).toContain('shallow_pond');
  await frames(page, 20);
  await shot(page, 'own-6-pond-back');
});

test('the bath\'s robin goes with the bath', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => window.__PK__!.centerOn(2380, 3391));
  const bath = () => page.evaluate(() => window.__PK__!.birds!().find((b) => b.place === 'bath')!);
  await expect.poll(async () => (await bath()).visible).toBe(true);
  await command(page, { type: 'storeDecoration', site: 3 });
  await expect.poll(async () => (await bath()).visible).toBe(false);
  await command(page, { type: 'placeDecoration', id: 'bird_bath', x: 2380, y: 3400 });
  await expect.poll(async () => (await bath()).doing).toBe('there');
});
