import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// The friends' trail (D-131, D-137): from the Notebook to the lane, a trick, the bag, and home.
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

/** Fights are played at the game's own pace, and a slow computer's game runs slower than the clock. */
const PLAYED = 240_000;
const FOUGHT = 120_000;
const FOUR = ['fire', 'water', 'wind', 'stone'];
async function start(page: Page, query = '') {
  const errors = await boot(page, `?seed=3&debug=1&calm=1${query}`);
  await page.evaluate((four) => {
    const pk = window.__PK__!;
    for (const k of [...four, 'plain', 'steam']) pk.debugKnow!(k);
    pk.debugRecipes!(['fire|water']);
  }, FOUR);
  return errors;
}
const page_ = (page: Page, name: string) => page.getByRole('dialog', { name });
const trail = (page: Page) => page.evaluate(() => window.__PK__!.trail());
async function openLane(page: Page, where = 'bramble_lane') {
  await page.getByRole('button', { name: 'Notebook' }).click();
  await page_(page, 'Notebook').getByRole('button', { name: /^Trails/ }).click();
  await page_(page, 'Trails').locator(`[data-part=${where}]`).click();
  await expect(page.locator('.sheet[data-key=trailplace]')).toBeVisible();
}
/** Out walking already, just before a stop. */
async function walking(page: Page, patch: object = {}) {
  await page.evaluate((p) => window.__PK__!.debugTrail!({ team: ['water', 'fire', 'plain', 'stone'], pair: 'steam', leg: 'walk', ticks: 25, ...p }), patch);
}
/**
 * At their stop, a moment before the fight is over. A fight lasts some twenty seconds of the game's
 * time, and CI's slowest runner drew one frame a second, each a quarter of a second at most: a test
 * that waits for a whole fight does not see its end there. The same team fights the same fight, so
 * the last tick at which it still goes on can be looked up.
 */
async function nearEnd(page: Page) {
  const ticks = await page.evaluate(() => {
    const pk = window.__PK__!;
    const { hearts, taps, tries } = pk.trail().state;
    const at = (n: number) => pk.debugTrail!({ leg: 'fight', ticks: n, hearts, taps, tries });
    let n = 0;
    do at((n += 10));
    while (pk.trail().state.leg === 'fight' && n < 3000);
    at(n - 10);
    return pk.trail().state.leg === 'fight' ? n - 10 : -1;
  });
  expect(ticks).toBeGreaterThan(50);
}
async function watch(page: Page) {
  await openLane(page);
  await page_(page, 'Bramble Lane').getByRole('button', { name: 'Watch' }).click();
  await expect(page.locator('.trail-watch')).toBeVisible();
  await expect.poll(async () => (await trail(page)).shown?.friends.length).toBe(4);
}

test('four friends are chosen, walk, and one tap does a trick', async ({ page }) => {
  test.setTimeout(PLAYED);
  const errors = await start(page);
  await openLane(page);
  await page_(page, 'Bramble Lane').getByRole('button', { name: 'Choose friends' }).click();
  const four = page_(page, 'Choose four');
  await expect(four.getByRole('button', { name: 'Pick four friends.' })).toBeDisabled();
  for (const k of FOUR) await four.locator(`[data-kid=${k}]`).click();
  // A fifth stays where it is, and the page says why.
  await four.locator('[data-kid=plain]').click();
  await expect(four.locator('.trail-about')).toContainText('Take one out first.');
  await expect(four.locator('.is-chosen')).toHaveCount(4);
  await four.getByRole('button', { name: 'Team moves' }).click();
  await page_(page, 'Team moves').getByRole('button', { name: 'Use Steam' }).click();
  await expect(four.locator('.is-chosen')).toHaveCount(4);
  await four.getByRole('button', { name: 'Walk together' }).click();
  await expect(page.locator('.trail-watch')).toBeVisible();
  await expect(page.locator('.tray')).toBeHidden();
  await expect.poll(async () => (await trail(page)).state).toMatchObject({ team: FOUR, pair: 'steam' });
  // At the first stop, soon after its start: Water's trick comes first, some eight seconds in.
  await page.evaluate(() => window.__PK__!.debugTrail!({ leg: 'fight', ticks: 70 }));
  await expect.poll(async () => (await trail(page)).shown?.foes.length, { timeout: FOUGHT }).toBe(1);
  // A trick is lit for three seconds, and a click of Playwright's takes several frames: on a computer
  // that draws five a second it comes too late. So the lit button is found, seen to be uncovered and
  // pressed in one go.
  await page.waitForFunction(
    () => {
      const lit = document.querySelector<HTMLElement>('.trail-trick-button[data-state=ready]');
      if (!lit) return false;
      const r = lit.getBoundingClientRect();
      if (!lit.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return false;
      lit.click();
      return true;
    },
    null,
    { timeout: FOUGHT },
  );
  await expect.poll(async () => (await trail(page)).state.taps.length + (await trail(page)).state.done).toBeGreaterThan(0);
  // Back is the lane's page, and then the Notebook, and the garden.
  await page.evaluate(() => window.__PK__!.debugBack!());
  await expect(page.locator('.trail-watch')).toBeHidden();
  await expect(page_(page, 'Bramble Lane').getByRole('button', { name: 'Watch' })).toBeVisible();
  await page_(page, 'Bramble Lane').getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.tray')).toBeVisible();
  expect((await trail(page)).shown).toBeNull();
  expect(errors).toEqual([]);
});

test('a stop done says what was found; the bag goes home once', async ({ page }) => {
  test.setTimeout(PLAYED);
  const errors = await start(page);
  await walking(page);
  await watch(page);
  await nearEnd(page);
  const paper = page.locator('.trail-receipt');
  await expect(paper).toContainText('Stop 1 done!', { timeout: FOUGHT });
  await paper.getByRole('button', { name: 'Open bag' }).click();
  const bag = page_(page, 'Trail bag');
  await expect(bag).toContainText('Corn plane');
  await bag.getByRole('button', { name: 'Take everything home' }).dblclick();
  await expect(bag).toContainText('Home in Applebrook.');
  expect((await trail(page)).state).toMatchObject({ done: 1, bag: { pieces: [], materials: 0 } });
  await bag.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.trail-watch')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a kid who followed them comes home with the bag; with a full garden it waits in it (D-138)', async ({ page }) => {
  const errors = await start(page);
  const kids = () => page.evaluate(() => window.__PK__!.trail().state.bag.kids);
  await page.evaluate(() => {
    const pk = window.__PK__!;
    for (let i = 0; i < 11; i++) pk.debugAdd!('plain', 300 + 230 * (i % 6), 1500 + 320 * Math.floor(i / 6));
  });
  await walking(page, { done: 12, again: 60, walked: 72, ticks: 0, bag: { food: {}, materials: 4, clues: 0, seeds: 0, pieces: [], kids: ['fire', 'snow'], specials: [] } });
  await openLane(page);
  await expect(page_(page, 'Bramble Lane').locator('.trail-share')).toHaveCount(4);
  await page_(page, 'Bramble Lane').getByRole('button', { name: /^Open bag/ }).click();
  const bag = page_(page, 'Trail bag');
  await expect(bag.locator('.trail-row').first()).toContainText('Fire Kid');
  await bag.getByRole('button', { name: 'Take everything home' }).click();
  // Room for one: it is home, and the other is still in the bag.
  await expect(bag).toContainText('Home in Applebrook.');
  await expect(bag).toContainText('The garden’s full.');
  await expect(page.locator('.hud')).toContainText('12/12');
  expect(await kids()).toEqual(['snow']);
  expect(errors).toEqual([]);
});

test('all four napping: they try again by themselves, or at once', async ({ page }) => {
  test.setTimeout(PLAYED);
  await start(page);
  await walking(page, { team: ['stone', 'wind', 'fire', 'plain'], pair: null, done: 9, stop: 10 });
  await watch(page);
  await nearEnd(page);
  const paper = page.locator('.trail-receipt');
  await expect(paper).toContainText('All four are napping', { timeout: FOUGHT });
  await paper.getByRole('button', { name: 'Try again now' }).click();
  await expect(paper).toBeHidden();
  expect((await trail(page)).state).toMatchObject({ stop: 10, tries: 1 });
});

test('the pieces found are the player’s, from Bramble Lane, and a plot tells of its lucky seed', async ({ page }) => {
  const errors = await start(page);
  await walking(page, { done: 8, stop: 8, ticks: 0, bag: { food: { berries: 2 }, materials: 1, clues: 1, seeds: 1, pieces: ['beetle_cart'], kids: [], specials: [] } });
  await openLane(page);
  await page_(page, 'Bramble Lane').getByRole('button', { name: /^Open bag/ }).click();
  await page_(page, 'Trail bag').getByRole('button', { name: 'Take everything home' }).click();
  await expect(page_(page, 'Trail bag')).toContainText('Not a crumb left');
  await page_(page, 'Trail bag').getByRole('button', { name: 'See Wishes and clues' }).click();
  await expect(page_(page, 'Wishes and clues')).toBeVisible();
  await page_(page, 'Wishes and clues').getByRole('button', { name: 'Back to Notebook' }).click();
  await page_(page, 'Notebook').getByRole('button', { name: /^Decorations/ }).click();
  await expect(page.locator('.decor-row[data-piece=beetle_cart]')).toContainText('From Bramble Lane');
  expect((await trail(page)).state.seeds).toBe(1);
  expect(errors).toEqual([]);
});

test('time away counts, the garden’s summary comes after the trail, and the save keeps it', async ({ page }) => {
  await start(page);
  await walking(page);
  await watch(page);
  await page.evaluate(() => window.__PK__!.debugAway!(10 * 60 * 1000));
  await expect.poll(async () => (await trail(page)).state.done).toBeGreaterThan(1);
  const before = (await trail(page)).state;
  await page.reload();
  await page.waitForFunction(() => window.__PK__?.ready);
  expect((await trail(page)).state).toMatchObject({ team: before.team, done: before.done });
});

test('two thumbs at once, and a finger that slides, each do their trick (the owner, D-138)', async ({ page }) => {
  await start(page);
  await walking(page);
  await watch(page);
  // Real fingers: a browser gives no click for either of these.
  const touch = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { x: number; y: number; id: number }[]) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  const at = (i: number, id = 0) =>
    page.locator('.trail-trick-button').nth(i).evaluate((e, touchId) => {
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: touchId };
    }, id);
  // Held there: all four are ready, and nobody uses a trick before the fingers come.
  const ready = async () => {
    await page.evaluate(() => {
      const pk = window.__PK__!;
      for (let n = 70; n < 140; n++) {
        pk.debugTrail!({ leg: 'fight', ticks: n, taps: [] });
        if (pk.trail().ready[0] && pk.trail().ready[1]) break;
      }
      pk.debugHoldSteps!(true);
    });
    await expect(page.locator('.trail-trick-button[data-state=ready]').nth(1)).toBeVisible();
  };
  const taps = async () => {
    await page.evaluate(() => window.__PK__!.debugHoldSteps!(false));
    await expect.poll(async () => (await trail(page)).state.taps.map(([, who]) => who).sort()).toEqual([0, 1]);
  };
  await ready();
  const [a, b] = [await at(0), await at(1, 1)];
  await send('touchStart', a);
  await send('touchStart', a, b);
  await send('touchEnd', a);
  await send('touchEnd');
  await taps();
  await ready();
  for (const p of [a, { ...b, id: 0 }]) {
    await send('touchStart', p);
    await send('touchMove', { ...p, x: p.x + 16, y: p.y + 14 });
    await send('touchEnd');
  }
  await taps();
});

test('a warning that the game could not save leaves the way back and the bag free (Codex review, #179)', async ({ page }) => {
  await start(page);
  await walking(page);
  await watch(page);
  await page.evaluate(() => window.__PK__!.debugSaveStatus!({ unsaved: true, recovery: false, readOnly: false }));
  const under = () => page.evaluate(() => document.querySelector('.trail-bar')!.getBoundingClientRect().top - document.querySelector('.banner')!.getBoundingClientRect().bottom);
  await expect.poll(under).toBeGreaterThanOrEqual(0);
  await page.locator('.trail-bar').getByRole('button', { name: 'Trail' }).tap();
  await expect(page_(page, 'Bramble Lane')).toBeVisible();
});

test('the next trail opens with the last stop of the one before; they go over when their stop is done (D-139)', async ({ page }) => {
  test.setTimeout(PLAYED);
  const errors = await start(page);
  await walking(page, { done: 11, stop: 11 });
  const open = () => page.evaluate(() => window.__PK__!.trail().state);
  await page.getByRole('button', { name: 'Notebook' }).click();
  await page_(page, 'Notebook').getByRole('button', { name: /^Trails/ }).click();
  const cards = page_(page, 'Trails');
  // Locked, with the reason, and nothing to press.
  await expect(cards.locator('[data-part=lily_steps]')).toContainText('Finish Bramble Lane to open this trail.');
  await expect(cards.getByRole('button', { name: /Lily Steps/ })).toHaveCount(0);
  await page.evaluate(() => window.__PK__!.debugTrail!({ done: 12, stop: 3, leg: 'fight', ticks: 5 }));
  await cards.getByRole('button', { name: /Lily Steps.*Start at stop 1/ }).click();
  const lily = page_(page, 'Lily Steps');
  await lily.getByRole('button', { name: 'Pick friends' }).click();
  const four = page_(page, 'Choose four');
  await four.locator('[data-kid=stone]').click();
  await four.locator('[data-kid=wind]').click();
  await four.getByRole('button', { name: 'Use these four' }).click();
  // Nobody has gone anywhere yet, and it can be taken back.
  expect(await open()).toMatchObject({ where: 'bramble_lane', next: null, team: ['water', 'fire', 'plain', 'stone'] });
  await lily.getByRole('button', { name: 'Switch to Lily Steps' }).click();
  await expect(lily).toContainText('Off to Lily Steps after this stop.');
  await lily.getByRole('button', { name: 'Undo switch' }).click();
  await expect(lily.getByRole('button', { name: 'Switch to Lily Steps' })).toBeVisible();
  expect((await open()).next).toBeNull();
  await lily.getByRole('button', { name: 'Switch to Lily Steps' }).click();
  await nearEnd(page);
  await expect.poll(async () => (await open()).where, { timeout: FOUGHT }).toBe('lily_steps');
  expect(await open()).toMatchObject({ team: ['water', 'fire', 'plain', 'wind'], done: 0, next: null, rest: { bramble_lane: { done: 12, stop: 4 } } });
  await expect(lily.getByRole('button', { name: 'Change friends' })).toBeVisible();
  await lily.getByRole('button', { name: 'Watch' }).click();
  await expect(page.locator('.trail-title')).toContainText('Lily Steps');
  await expect.poll(async () => (await trail(page)).shown?.friends.length).toBe(4);
  expect(errors).toEqual([]);
});

test('on Toast Hill two squares grow hot under the friends, and it is said (D-139)', async ({ page }) => {
  test.setTimeout(PLAYED);
  const errors = await start(page);
  const none = { food: {}, materials: 0, clues: 0, seeds: 0, pieces: [], kids: [], specials: [] };
  const all = { done: 12, stop: 0, tries: 0, again: 0, lucky: 0, bag: none };
  // Just before the first two warm up: 11.2 seconds in, two of them told.
  await walking(page, { where: 'toast_hill', rest: { bramble_lane: all, lily_steps: all }, team: ['water', 'fire', 'plain', 'stone'], pair: null, done: 0, stop: 0, leg: 'fight', ticks: 88, hearts: [0, 0, 0, 0], taps: [] });
  await openLane(page, 'toast_hill');
  await page_(page, 'Toast Hill').getByRole('button', { name: 'Watch' }).click();
  await expect(page.locator('.trail-title')).toContainText('Toast Hill');
  await expect(page.locator('.trail-cue')).toContainText('Two hot squares!', { timeout: FOUGHT });
  await expect(page.locator('.trail-cue')).toHaveClass(/is-warning/);
  await expect.poll(async () => (await trail(page)).shown?.friends.length).toBe(4);
  expect(errors).toEqual([]);
});

test('the friend at the end of Lily Steps comes home from that trail’s own bag (D-139)', async ({ page }) => {
  const errors = await start(page);
  const bag = { food: {}, materials: 0, clues: 0, seeds: 0, pieces: [], kids: [], specials: ['lily_pad'] };
  await walking(page, { done: 12, ticks: 0, rest: { lily_steps: { done: 12, stop: 0, tries: 0, again: 0, lucky: 0, bag } } });
  await openLane(page, 'lily_steps');
  await page_(page, 'Lily Steps').getByRole('button', { name: /^Open bag/ }).click();
  const paper = page_(page, 'Trail bag');
  await expect(paper).toContainText('From Lily Steps');
  await expect(paper).toContainText('Lily Pad Kid');
  await paper.getByRole('button', { name: 'Take everything home' }).click();
  await expect(paper).toContainText('Home in Applebrook.');
  expect(await page.evaluate(() => window.__PK__!.kids().map((k) => k.type))).toContain('lily_pad');
  expect(errors).toEqual([]);
});

test('closed and opened again while another trail’s drawings load, it draws both sheets (Codex review, #186)', async ({ page }) => {
  const errors = await start(page);
  await walking(page);
  await watch(page);
  const shown = () => page.evaluate(() => window.__PK__!.trail().shown?.friends.length ?? 0);
  await expect.poll(shown).toBe(4);
  // The other trail's sheet takes its time.
  let send = () => {};
  const held = new Promise<void>((done) => (send = done));
  await page.route(/trail_lily_steps.*\.png/, async (route) => {
    await held;
    await route.continue();
  });
  const asked = page.waitForRequest(/trail_lily_steps.*\.png/);
  await walking(page, { where: 'lily_steps', rest: { bramble_lane: { done: 12, stop: 0, tries: 0, again: 0, lucky: 0, bag: { food: {}, materials: 0, clues: 0, seeds: 0, pieces: [], kids: [], specials: [] } } } });
  await asked;
  await page.getByRole('button', { name: /Trail$/ }).first().click();
  await page_(page, 'Lily Steps').getByRole('button', { name: 'Watch', exact: true }).click();
  send();
  await expect.poll(shown).toBe(4);
  // Long enough for marks of the sheet they share.
  await page.waitForTimeout(2500);
  expect(errors).toEqual([]);
});

test('what the garden did meanwhile is not acted out later (Codex review, #179)', async ({ page }) => {
  await start(page);
  await walking(page);
  await watch(page);
  const ghosts = await page.evaluate(async () => {
    const pk = window.__PK__!;
    const before = pk.kids().length;
    // Side by side and touching: they fuse on the next step.
    const one = pk.debugAdd!('plain', 1300, 3300, { body: 'round', scale: 1 });
    const box = pk.kids().find((k) => k.id === one)!.box;
    pk.debugAdd!('water', 1300 + (box.right - box.left) + 2, 3300, { body: 'round', scale: 1 });
    for (let i = 0; i < 200 && pk.kids().length !== before + 1; i++) await new Promise((r) => setTimeout(r, 20));
    return { fused: pk.kids().length === before + 1, ghosts: pk.ghosts!(), strays: pk.strays!() };
  });
  // The two are gone from the map too: left drawn, they stood there stuck (owner, D-140).
  expect(ghosts).toEqual({ fused: true, ghosts: 0, strays: 0 });
});

for (const [name, width, height] of [['a wide low screen', 844, 390], ['a small phone', 320, 568]] as const)
  test(`${name} shows all four tricks and the whole lane`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page);
    await walking(page, { done: 11, stop: 10 });
    await watch(page);
    await expect.poll(async () => (await trail(page)).shown?.foes.length).toBe(3);
    const at = await page.evaluate(() => {
      const box = (s: string) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
      return { tricks: box('.trail-trick-button'), dock: box('.trail-dock')[0]!, bar: box('.trail-bar')[0]!, shown: window.__PK__!.trail().shown! };
    });
    for (const t of at.tricks) {
      expect(t.r - t.l).toBeGreaterThanOrEqual(44);
      expect([t.l >= 0, t.t >= at.dock.t, t.r <= width, t.b <= height]).toEqual([true, true, true, true]);
    }
    const beside = at.dock.l > width * 0.3;
    for (const a of [...at.shown.friends, ...at.shown.foes]) {
      expect(a.y - 50 * at.shown.scale).toBeGreaterThan(at.bar.b);
      if (beside) expect(a.x).toBeLessThan(at.dock.l);
      else expect(a.y).toBeLessThan(at.dock.t);
    }
  });

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the lane stands still between stops', async ({ page }) => {
    await start(page);
    await walking(page, { ticks: 0 });
    await watch(page);
    const a = (await trail(page)).shown!;
    await page.waitForTimeout(500);
    const b = (await trail(page)).shown!;
    expect(b.friends).toEqual(a.friends);
  });
});
