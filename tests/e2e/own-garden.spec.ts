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

test('the pond and the swing go and come whole, and what is put away can be taken back', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => window.__PK__!.centerOn(1104, 4042));
  const garden = () => page.evaluate(() => window.__PK__!.garden().map((d) => d?.id));
  await command(page, { type: 'storeDecoration', site: 1 });
  await expect.poll(garden).not.toContain('shallow_pond');
  await frames(page, 10);
  await shot(page, 'own-4-no-pond');
  await command(page, { type: 'undoDecoration' });
  await expect.poll(garden).toContain('shallow_pond');
  await command(page, { type: 'storeDecoration', site: 1 });
  // The swing goes with its ropes and its seat, and comes back into the pond's place.
  await command(page, { type: 'storeDecoration', site: 6 });
  await command(page, { type: 'placeDecoration', id: 'swing', x: 1060, y: 4030 });
  await expect.poll(async () => (await garden())[1]).toBe('swing');
  await frames(page, 20);
  await shot(page, 'own-5-swing');
  await command(page, { type: 'storeDecoration', site: 1 });
  await expect.poll(garden).not.toContain('swing');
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

/** Presses at one point, moves by steps, and lets go only if asked. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, release = true) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  if (release) await page.mouse.up();
}

test('the player moves the bench by hand, is told where it can\'t go, and takes it back', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.locator('.tray-cell').last().click();
  await expect(page.locator('.notebook-row[data-row=decorations]')).toContainText('7 in the garden');
  await shot(page, 'own-10-notebook');
  await page.locator('.notebook-row[data-row=decorations]').click();
  const book = page.getByRole('dialog', { name: 'Decorations' });
  await expect(book.locator('.decor-count')).toHaveText('7 of 40 in the garden');
  await expect(book.locator('.decor-row')).toHaveCount(7);
  await shot(page, 'own-11-page');
  await book.getByRole('searchbox').fill('water');
  await expect(book.locator('.decor-name')).toHaveText(['Bird bath', 'Little pond']);
  await book.getByRole('button', { name: 'Clear the search' }).click();
  await book.getByRole('button', { name: 'Find Bench in the garden' }).click();
  await expect(book).toBeHidden();
  const note = page.getByRole('region', { name: 'Decorating' });
  await expect(note).toContainText('Drag to move it.');
  await expect(page.locator('.tray')).toBeHidden();
  await frames(page, 5);
  await shot(page, 'own-12-selected');
  const bench = () => page.evaluate(() => { const b = window.__PK__!.garden()[0]!; return { ...window.__PK__!.worldToScreen(b.x, b.y - 40), at: { x: b.x, y: b.y } }; });
  const was = await bench();
  // Onto the hedge: a cross, a reason, and it goes back.
  await drag(page, was, { x: was.x + 130, y: was.y + 20 }, false);
  await expect(note.locator('.decorating-status')).toHaveClass(/is-no/);
  await shot(page, 'own-13-blocked');
  await page.mouse.up();
  expect((await bench()).at).toEqual(was.at);
  // Onto the lawn: a tick, and it stays.
  const lawn = await page.evaluate(() => window.__PK__!.worldToScreen(960, 2540));
  await drag(page, was, { x: lawn.x, y: lawn.y + 40 }, false);
  await expect(note.locator('.decorating-status')).toHaveText(/Let go to place it\./);
  await frames(page, 8);
  await shot(page, 'own-14-clear');
  await page.mouse.up();
  await expect.poll(async () => (await bench()).at).not.toEqual(was.at);
  const undo = page.locator('.decorating-undo');
  await expect(undo).toContainText('Bench moved.');
  await expect(note).toContainText('Tap a decoration to move it or put it away.');
  await frames(page, 10);
  await shot(page, 'own-15-moved');
  await undo.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await bench()).at).toEqual(was.at);
  await expect(undo).toBeHidden();
  // A tap picks it out, and it is put away; the book has it to place again.
  await page.mouse.click(was.x, was.y);
  await note.getByRole('button', { name: 'Put away' }).click();
  await expect(undo).toContainText('Bench put away.');
  await note.getByRole('button', { name: 'Browse · 6/40' }).click();
  await expect(book.locator('.decor-row').first()).toContainText('0 in garden · 1 away');
  await book.getByRole('button', { name: 'Put away', exact: true }).click();
  await expect(book.locator('.decor-row')).toHaveCount(1);
  await shot(page, 'own-16-away');
  await book.getByRole('button', { name: 'Place Bench' }).click();
  await expect(note).toContainText('Drag the bench to a spot you like.');
  await expect(note.locator('.decorating-status')).not.toHaveClass(/is-no/);
  await frames(page, 5);
  await shot(page, 'own-17-new');
  // By keys too: a nudge, and Enter.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(undo).toContainText('Bench placed.');
  await note.getByRole('button', { name: 'Done' }).click();
  await expect(note).toBeHidden();
  await expect(page.locator('.tray')).toBeVisible();
  expect(await page.evaluate(() => window.__PK__!.garden()[0]?.id)).toBe('bench');
});
