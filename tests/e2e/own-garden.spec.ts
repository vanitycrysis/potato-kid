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
  const to = { x: 840, y: 2440 };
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

test('a decoration\'s picture is loaded while it stands in the garden, and the book has its pictures before the page turns', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  const loaded = () => page.evaluate(() => window.__PK__!.debugLoadedDecorations!().sort());
  // The seven of a new garden are on the map's own sheet.
  expect(await loaded()).toEqual([]);
  await page.evaluate(() => window.__PK__!.debugGive!({ materials: 100 }));
  await command(page, { type: 'placeDecoration', id: 'daisy_pot', x: 1420, y: 2760, buy: true });
  await expect.poll(loaded).toEqual(['daisy_pot']);
  // It is in the garden's first picture after a reload, too.
  await page.reload();
  await page.waitForFunction(() => window.__PK__?.ready);
  expect(await loaded()).toEqual(['daisy_pot']);
  await command(page, { type: 'storeDecoration', site: 7 });
  await expect.poll(loaded, { timeout: 15_000 }).toEqual([]);
  // Drawn while the Notebook is open: they are there as the page is, not a moment later.
  await page.getByRole('button', { name: 'Notebook' }).click();
  await expect(page.getByRole('dialog', { name: 'Notebook' })).toBeVisible();
  await page.waitForTimeout(3000);
  const drawn = await page.evaluate(async () => {
    [...document.querySelectorAll<HTMLElement>('[data-row]')].find((b) => b.dataset.row === 'decorations')!.click();
    const pictures = [...document.querySelectorAll<HTMLCanvasElement>('.decor-picture canvas')].slice(0, 5);
    // All of its ink: soft edges too, which would darken if it were drawn over itself.
    const ink = () => pictures.map((c) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.reduce((n, v) => n + v, 0));
    const first = ink();
    await new Promise((r) => setTimeout(r, 300));
    return { first, later: ink() };
  });
  expect(drawn.first).toHaveLength(5);
  for (const ink of drawn.first) expect(ink).toBeGreaterThan(0);
  expect(drawn.later).toEqual(drawn.first);
  // And they hold nothing: what the page shows was only borrowed.
  await expect.poll(loaded, { timeout: 15_000 }).toEqual([]);
});

test('the bath\'s robin goes with the bath', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => window.__PK__!.centerOn(2380, 3391));
  const bath = () => page.evaluate(() => window.__PK__!.birds!().find((b) => b.place === 'bath')!);
  await expect.poll(async () => (await bath()).visible).toBe(true);
  await command(page, { type: 'storeDecoration', site: 3 });
  await expect.poll(async () => (await bath()).visible).toBe(false);
  await command(page, { type: 'placeDecoration', id: 'bird_bath', x: 2380, y: 3400 });
  // It flies in: some seconds, and more on a slow computer.
  await expect.poll(async () => (await bath()).doing, { timeout: 20_000 }).toBe('there');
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
  await expect(book.locator('.decor-row').first()).toContainText('Daisy pot');
  await shot(page, 'own-11-page');
  await book.getByRole('searchbox').fill('water');
  await expect(book.locator('.decor-name')).toHaveText(['Shell pool', 'Bird bath', 'Little pond']);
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
  const lawn = await page.evaluate(() => window.__PK__!.worldToScreen(840, 2440));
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

test('a toadstool is bought by letting go of it, and a kid sits on it', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => {
    const pk = window.__PK__!;
    pk.debugGive!({ materials: 100 });
    pk.centerOn(940, 2640);
  });
  await page.locator('[data-nav=notebook]').click();
  await page.locator('.notebook-row[data-row=decorations]').click();
  const book = page.getByRole('dialog', { name: 'Decorations' });
  await book.getByRole('button', { name: 'Shop', exact: true }).click();
  await expect(book.locator('.decor-row').first()).toContainText('Daisy pot');
  await shot(page, 'own-20-shop');
  // Too dear: the row says by how much, and nothing happens on the map.
  await book.getByRole('button', { name: 'Buy Shell pool for 432 Materials' }).click({ force: true });
  await expect(book.locator('.decor-row[data-piece=shell_pool]')).toContainText(/33\d more Materials needed\./);
  await book.getByRole('button', { name: 'Buy Toadstool for 72 Materials' }).click();
  const note = page.getByRole('region', { name: 'Decorating' });
  await expect(note).toContainText('1 seat · 72 Materials');
  const at = await page.evaluate(() => window.__PK__!.hand()!);
  const from = await page.evaluate((h) => window.__PK__!.worldToScreen(h.x, h.y - 40), at);
  const to = await page.evaluate(() => window.__PK__!.worldToScreen(1100, 2560));
  // Its ground rises over the finger as that travels: well away first, then by where it is held.
  const far = { x: to.x, y: to.y + 160 };
  await drag(page, from, far, false);
  await frames(page, 3);
  const held = await page.evaluate(() => { const h = window.__PK__!.hand()!; return window.__PK__!.worldToScreen(h.x, h.y); });
  await page.mouse.move(far.x + to.x - held.x, far.y + to.y - held.y, { steps: 4 });
  await expect(note.locator('.decorating-status')).toHaveText(/Let go to buy for 72 Materials\./);
  const before = await page.evaluate(() => window.__PK__!.wallet().materials);
  await page.mouse.up();
  await expect(page.locator('.decorating-undo')).toContainText('Toadstool · 72 Materials');
  expect(await page.evaluate(() => window.__PK__!.wallet().materials)).toBeLessThan(before - 71);
  const stood = await page.evaluate(() => window.__PK__!.garden()[7]!);
  expect(stood.id).toBe('toadstool');
  await note.getByRole('button', { name: 'Done' }).click();
  const id = await page.evaluate((d) => window.__PK__!.debugAdd!('plain', d.x, d.y + 130), stood);
  await expect.poll(() => page.evaluate((k) => !!window.__PK__!.drawnOf!(k), id)).toBe(true);
  const kid = await page.evaluate((k) => window.__PK__!.screenPointOf(k)!, id);
  const seat = await page.evaluate((d) => window.__PK__!.worldToScreen(d.x, d.y - 89), stood);
  await drag(page, { x: kid.x, y: kid.y - 20 }, seat);
  await expect.poll(() => page.evaluate((k) => { const q = window.__PK__!.kids().find((o) => o.id === k)!; return [Math.round(q.x), Math.round(q.y)]; }, id)).toEqual([stood.x, stood.y - 89]);
  await frames(page, 20);
  await shot(page, 'own-21-toadstool');
});

test('the four new pieces stand in the garden with kids on them', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => {
    const pk = window.__PK__!;
    pk.debugGive!({ materials: 1e5 });
    pk.centerOn(1140, 2820);
  });
  for (const site of [0, 4]) await command(page, { type: 'storeDecoration', site });
  const put: [string, number, number][] = [['rose_pavilion', 1000, 2840], ['shell_pool', 1240, 2640], ['toadstool', 1300, 2940], ['daisy_pot', 1420, 2760]];
  for (const [id, x, y] of put) await command(page, { type: 'placeDecoration', id, x, y, buy: true });
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden().map((d) => d?.id))).toEqual(expect.arrayContaining(put.map(([id]) => id)));
  const seats: [string, number, number][] = [['plain', 900, 2798], ['lifeguard', 1100, 2798], ['flower', 1240, 2606], ['fire', 1300, 2851]];
  for (const [type, x, y] of seats) {
    const id = await page.evaluate((t) => window.__PK__!.debugAdd!(t.type, t.x, t.y + 180), { type, x, y });
    await expect.poll(() => page.evaluate((k) => !!window.__PK__!.drawnOf!(k), id)).toBe(true);
    const [kid, seat] = await page.evaluate(([k, sx, sy]) => [window.__PK__!.screenPointOf(k!)!, window.__PK__!.worldToScreen(sx!, sy!)], [id, x, y]);
    await drag(page, { x: kid!.x, y: kid!.y - 20 }, seat!);
    await expect.poll(() => page.evaluate((k) => window.__PK__!.kids().find((o) => o.id === k)!.activity, id), { message: type }).toBe('visit');
  }
  await frames(page, 30);
  await shot(page, 'own-22-pieces');
});

test('the other eight stand in the garden, sat on, and none hides a kid behind it', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => window.__PK__!.debugGive!({ materials: 1e5 }));
  for (let site = 0; site < 7; site++) await command(page, { type: 'storeDecoration', site });
  const put: [string, number, number][] = [['hay_wagon', 1180, 2840], ['moon_cradle', 1160, 2600], ['deck_chair', 880, 2920], ['berry_barrow', 1180, 3080], ['party_flags', 1500, 2900], ['rabbit_topiary', 860, 2560], ['book_swap', 880, 3160], ['carp_windsock', 1480, 3140]];
  for (const [id, x, y] of put) await command(page, { type: 'placeDecoration', id, x, y, buy: true });
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden().map((d) => d?.id))).toEqual(expect.arrayContaining(put.map(([id]) => id)));
  // Each seat takes the kid let go over it.
  const seats: [string, number, number][] = [['plain', 1080, 2722], ['lifeguard', 1280, 2722], ['flower', 1160, 2527], ['fire', 880, 2889]];
  for (const [type, x, y] of seats) {
    await page.evaluate(([cx, cy]) => window.__PK__!.centerOn(cx!, cy!), [x, y + 60]);
    const id = await page.evaluate((t) => window.__PK__!.debugAdd!(t.type, t.x, t.y + 190), { type, x, y });
    await expect.poll(() => page.evaluate((k) => !!window.__PK__!.drawnOf!(k), id)).toBe(true);
    const [kid, seat] = await page.evaluate(([k, sx, sy]) => [window.__PK__!.screenPointOf(k!)!, window.__PK__!.worldToScreen(sx!, sy!)], [id, x, y]);
    await drag(page, { x: kid!.x, y: kid!.y - 20 }, seat!);
    await expect.poll(() => page.evaluate((k) => window.__PK__!.kids().find((o) => o.id === k)!.activity, id), { message: type }).toBe('visit');
  }
  for (const [x, y] of [[860, 2495], [880, 3103], [1180, 3010]]) await page.evaluate((p) => window.__PK__!.debugAdd!('plain', p.x!, p.y!), { x, y });
  await page.evaluate(() => window.__PK__!.centerOn(1000, 2680));
  await frames(page, 40);
  await shot(page, 'own-23-pieces');
  await page.evaluate(() => window.__PK__!.centerOn(1200, 3060));
  await frames(page, 40);
  await shot(page, 'own-24-pieces');
});

for (const [width, height] of [[320, 568], [640, 360], [915, 412]] as const) {
  test(`${width}x${height}: the page and the note stay on the screen, and the piece in sight`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await boot(page, '?seed=3&debug=1&calm=1');
    await page.evaluate(() => {
      window.__PK__!.debugGive!({ materials: 1e4 });
      window.__PK__!.centerOn(1000, 2600);
    });
    await page.locator('[data-nav=notebook]').click();
    await page.locator('.notebook-row[data-row=decorations]').click();
    const book = page.getByRole('dialog', { name: 'Decorations' });
    await expect(book.locator('.decor-row').first()).toBeVisible();
    expect(await book.evaluate((b) => [...b.querySelectorAll('.decor-row, .decor-tabs, .decor-search')].every((r) => r.scrollWidth <= r.clientWidth + 1 && r.getBoundingClientRect().right <= innerWidth))).toBe(true);
    await page.waitForTimeout(700);
    await shot(page, `own-30-page-${width}`);
    await book.getByRole('button', { name: 'Buy Rose pavilion for 2,592 Materials' }).click();
    const note = page.getByRole('region', { name: 'Decorating' });
    await expect(note).toBeVisible();
    await frames(page, 5);
    await shot(page, `own-31-note-${width}`);
    const n = (await note.boundingBox())!;
    const hud = (await page.locator('.hud').boundingBox())!;
    expect(n.x).toBeGreaterThanOrEqual(0);
    expect(n.x + n.width).toBeLessThanOrEqual(width);
    expect(n.y + n.height).toBeLessThanOrEqual(height);
    expect(n.y).toBeGreaterThan(hud.y + hud.height + 44);
    const at = await page.evaluate(() => { const h = window.__PK__!.hand()!; return window.__PK__!.worldToScreen(h.x, h.y); });
    expect(at.y).toBeLessThan(n.y);
    expect(at.y).toBeGreaterThan(hud.y + hud.height);
    // It is shown where it may stand, wherever the nearest such ground is.
    await expect(note.locator('.decorating-status')).not.toHaveClass(/is-no/);
    // Back: to the page it came from, and nothing was bought.
    await note.getByRole('button', { name: 'Cancel' }).click();
    await expect(book).toBeVisible();
    expect(await page.evaluate(() => window.__PK__!.garden().length)).toBe(7);
  });
}

test('a full garden says so, and Back leads out one step at a time', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1&open=1');
  await page.evaluate(() => window.__PK__!.debugGive!({ materials: 1e6 }));
  // Pots, row by row, wherever one fits.
  await page.evaluate(() => {
    const pk = window.__PK__!;
    for (let y = 1000; y < 4900; y += 130) for (let x = 400; x < 2800; x += 260) pk.debugCommand!({ type: 'placeDecoration', id: 'daisy_pot', x, y, buy: true });
  });
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden().filter(Boolean).length)).toBe(40);
  await page.locator('[data-nav=notebook]').click();
  await page.locator('.notebook-row[data-row=decorations]').click();
  const book = page.getByRole('dialog', { name: 'Decorations' });
  await expect(book.locator('.decor-count')).toHaveText('40 of 40 in the garden');
  await book.getByRole('button', { name: 'Shop', exact: true }).click();
  await book.getByRole('button', { name: 'Buy Toadstool for 72 Materials' }).click();
  const note = page.getByRole('region', { name: 'Decorating' });
  await expect(note).toContainText('40 of 40 in the garden');
  await shot(page, 'own-40-full');
  await note.getByRole('button', { name: 'Choose on map' }).click();
  await expect(note).toContainText('Tap a decoration to move it or put it away.');
  await note.getByRole('button', { name: 'Browse · 40/40' }).click();
  await book.getByRole('button', { name: 'All', exact: true }).click();
  await book.getByRole('button', { name: 'Find Daisy pot in the garden' }).click();
  await note.getByRole('button', { name: 'Next · 1 of 33' }).click();
  await expect(note.getByRole('button', { name: 'Next · 2 of 33' })).toBeVisible();
  const back = () => page.evaluate(() => window.__PK__!.debugBack!());
  expect(await back()).toBe(true);
  await expect(note).toContainText('Decorating');
  expect(await back()).toBe(true);
  await expect(note).toBeHidden();
  expect(await back()).toBe(false);
});

test('the Notebook shows that it goes on under the cards, and all of it on a taller phone', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  const lines = async (height: number) => {
    await page.setViewportSize({ width: 412, height });
    await page.locator('[data-nav=notebook]').click();
    await page.waitForTimeout(700);
    await shot(page, `own-50-notebook-${height}`);
    const seen = await page.evaluate(() => {
      const body = document.querySelector(".sheet[data-key='notebook'] .sheet-body")!.getBoundingClientRect();
      return [...document.querySelectorAll('.notebook-row.is-line')].map((r) => { const b = r.getBoundingClientRect(); return Math.min(1, Math.max(0, (body.bottom - b.top) / b.height)); });
    });
    await page.getByRole('dialog', { name: 'Notebook' }).getByRole('button', { name: 'Close' }).click();
    return seen;
  };
  expect((await lines(839))[0]).toBeGreaterThan(0.5);
  for (const share of await lines(891)) expect(share).toBeGreaterThan(0.95);
});

test('taking back what is picked out again follows it, or lets go of what is gone (Codex review, #174)', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => {
    window.__PK__!.debugGive!({ materials: 100 });
    window.__PK__!.centerOn(1000, 2600);
  });
  await page.locator('[data-nav=notebook]').click();
  await page.locator('.notebook-row[data-row=decorations]').click();
  await page.getByRole('dialog', { name: 'Decorations' }).getByRole('button', { name: 'Buy Toadstool for 72 Materials' }).click();
  const note = page.getByRole('region', { name: 'Decorating' });
  const undo = page.locator('.decorating-undo').getByRole('button', { name: 'Undo' });
  const hand = () => page.evaluate(() => window.__PK__!.hand());
  const point = (p: { x: number; y: number }) => page.evaluate((q) => window.__PK__!.worldToScreen(q.x, q.y - 40), p);
  // Bought where it is offered: moved a little, and let go.
  const offered = (await hand())!;
  const from = await point(offered);
  await drag(page, from, { x: from.x, y: from.y + 60 });
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden().length)).toBe(8);
  await expect(undo).toBeVisible();
  const stood = await page.evaluate(() => window.__PK__!.garden()[7]!);
  const pick = async () => {
    const at = await point(await page.evaluate(() => window.__PK__!.garden()[7]!));
    await page.mouse.click(at.x, at.y);
    await expect.poll(async () => (await hand())?.id).toBe('toadstool');
  };
  await frames(page, 20);
  await pick();
  // Bought and taken back while it is picked out: nothing is held.
  await undo.click();
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden()[7] ?? null)).toBeNull();
  await expect.poll(hand).toBeNull();
  await expect(note).toContainText('Tap a decoration to move it or put it away.');
  // Moved and taken back: it is picked out where it stands again.
  await command(page, { type: 'placeDecoration', id: 'toadstool', x: stood.x, y: stood.y, buy: true });
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden()[7]?.id)).toBe('toadstool');
  await pick();
  await note.getByRole('button', { name: 'Leave here' }).click();
  await command(page, { type: 'moveDecoration', site: 7, x: 1100, y: 2560 });
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden()[7]!.y)).not.toBe(stood.y);
  await frames(page, 20);
  await pick();
  await undo.click();
  await expect.poll(async () => { const h = await hand(); return h && [h.x, h.y]; }).toEqual([stood.x, stood.y]);
});

test('a keepsake: from the fourth heart to its place in the garden, and back to the friend', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  const id = await page.evaluate(() => {
    const pk = window.__PK__!;
    pk.centerOn(1100, 2600);
    pk.debugFriends!({ flower: 69 });
    pk.debugGive!({ materials: 1000 });
    return pk.debugAdd!('flower', 1100, 2700);
  });
  await command(page, { type: 'name', kidId: id, name: 'Petal' });
  const open = async () => {
    const at = await page.evaluate((k) => window.__PK__!.screenPointOf(k)!, id);
    await page.mouse.click(at.x, at.y - 20);
  };
  // The note about the heart goes first, wherever it stands.
  await expect(page.locator('.heart-note')).toBeVisible({ timeout: 15_000 });
  await shot(page, 'own-60-heart');
  await expect(page.locator('.heart-note')).toBeHidden({ timeout: 15_000 });
  await open();
  const card = page.getByRole('dialog', { name: 'Petal' });
  const kept = card.locator('.friendship-kept', { hasText: 'Petal post' });
  await kept.scrollIntoViewIfNeeded();
  await shot(page, 'own-61-kid');
  await kept.getByRole('button', { name: 'Place in garden' }).click();
  const book = page.getByRole('dialog', { name: 'Decorations' });
  await expect(book.getByRole('button', { name: 'Keepsakes', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(book.locator('.decor-row')).toHaveCount(1);
  await expect(book.locator('.decor-row')).toContainText('From Flower Kid');
  await shot(page, 'own-62-keepsakes');
  await book.getByRole('button', { name: 'Petal', exact: true }).click();
  await expect(card).toBeVisible();
  await kept.getByRole('button', { name: 'Place in garden' }).click();
  await book.getByRole('button', { name: /^Place Petal post/ }).click();
  const note = page.getByRole('region', { name: 'Decorating' });
  await expect(note).toContainText('Petal post');
  await frames(page, 5);
  await shot(page, 'own-63-place');
  const hand = (await page.evaluate(() => window.__PK__!.hand()))!;
  const from = await page.evaluate((h) => window.__PK__!.worldToScreen(h.x, h.y - 40), hand);
  const materials = await page.evaluate(() => window.__PK__!.wallet().materials);
  await drag(page, from, { x: from.x + 10, y: from.y + 50 });
  await expect.poll(() => page.evaluate(() => window.__PK__!.garden().filter((d) => d?.id === 'keepsake_flower').length)).toBe(1);
  // It costs nothing.
  expect(await page.evaluate(() => window.__PK__!.wallet().materials)).toBeGreaterThanOrEqual(materials);
  await note.getByRole('button', { name: 'Done' }).click();
  await frames(page, 20);
  await shot(page, 'own-64-placed');
  await open();
  await kept.getByRole('button', { name: 'Find in garden' }).click();
  await expect(book.locator('.decor-row')).toContainText('1 in garden');
});

test('a second finger on a pressed piece zooms and moves nothing, and a press stops a gliding map (Codex review, #174)', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => window.__PK__!.centerOn(781, 2500));
  await page.locator('[data-nav=notebook]').click();
  await page.locator('.notebook-row[data-row=decorations]').click();
  await page.getByRole('dialog', { name: 'Decorations' }).getByRole('button', { name: 'Find Bench in the garden' }).click();
  await expect.poll(() => page.evaluate(() => window.__PK__!.hand()?.id)).toBe('bench');
  await frames(page, 20);
  /** Touches in one task, so that nothing comes between them. */
  const touches = (steps: [string, number, number, number][]) =>
    page.evaluate((all) => {
      const canvas = document.querySelector('canvas')!;
      for (const [type, id, x, y] of all) canvas.dispatchEvent(new PointerEvent(type!, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
    }, steps);
  const bench = () => page.evaluate(() => { const d = window.__PK__!.garden()[0]!; return window.__PK__!.worldToScreen(d.x, d.y - 40); });
  const was = await page.evaluate(() => window.__PK__!.garden()[0]);
  const zoom = await page.evaluate(() => window.__PK__!.zoom());
  const at = await bench();
  await touches([['pointerdown', 1, at.x, at.y], ['pointerdown', 2, at.x + 80, at.y], ['pointermove', 1, at.x - 30, at.y], ['pointermove', 2, at.x + 110, at.y], ['pointerup', 1, at.x - 30, at.y], ['pointerup', 2, at.x + 110, at.y]]);
  await frames(page, 10);
  expect(await page.evaluate(() => window.__PK__!.zoom())).toBeGreaterThan(zoom * 1.3);
  expect(await page.evaluate(() => window.__PK__!.garden()[0])).toEqual(was);
  // Flung over free lawn, then caught by the bench.
  await page.evaluate(() => window.__PK__!.centerOn(900, 2500));
  await frames(page, 5);
  const lawn = await bench();
  await page.mouse.move(lawn.x + 150, lawn.y + 120);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(lawn.x + 150 - i * 3, lawn.y + 120 - i * 14);
  await page.mouse.up();
  const now = await bench();
  await page.mouse.move(now.x, now.y);
  await page.mouse.down();
  const held = await bench();
  await frames(page, 20);
  expect(await bench()).toEqual(held);
  await page.mouse.up();
});

test('moved by keys, a bench lets its kid off too, and is free to sit on again when it is left (Codex review, #174)', async ({ page }) => {
  await boot(page, '?seed=3&debug=1&calm=1');
  const id = await page.evaluate((b) => {
    window.__PK__!.centerOn(b.x, b.y + 200);
    return window.__PK__!.debugAdd!('plain', b.x - 98, b.y + 125);
  }, BENCH);
  await expect.poll(() => page.evaluate((k) => !!window.__PK__!.drawnOf!(k), id)).toBe(true);
  const kid = () => page.evaluate((k) => window.__PK__!.kids().find((q) => q.id === k)!, id);
  const sit = async () => {
    const k = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
    const seat = await page.evaluate((b) => window.__PK__!.worldToScreen(b.x - 98, b.y - 44), BENCH);
    await drag(page, { x: k.x, y: k.y - 20 }, seat);
    await expect.poll(async () => (await kid()).activity).toBe('visit');
  };
  await sit();
  await page.locator('[data-nav=notebook]').click();
  await page.locator('.notebook-row[data-row=decorations]').click();
  await page.getByRole('dialog', { name: 'Decorations' }).getByRole('button', { name: 'Find Bench in the garden' }).click();
  const note = page.getByRole('region', { name: 'Decorating' });
  await expect(note).toContainText('Bench');
  await note.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await kid()).activity).not.toBe('visit');
  await note.getByRole('button', { name: 'Leave here' }).click();
  await note.getByRole('button', { name: 'Done' }).click();
  expect(await page.evaluate(() => window.__PK__!.garden()[0])).toEqual({ id: 'bench', ...BENCH });
  await sit();
});
