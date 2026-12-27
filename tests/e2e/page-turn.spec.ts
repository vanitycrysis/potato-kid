import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// The Dex's pages turn like paper (D-126, D-128). What turns is a picture: the real page is
// there, and takes taps, from the moment of the tap.

const KINDS = ['fire', 'water', 'snow', 'wind', 'gift', 'acorn'];

async function openDex(page: Page): Promise<void> {
  await boot(page, '?seed=3&debug=1&arrivals=0&lessons=0&calm=1&turn=1');
  await page.evaluate((all) => all.forEach((t) => window.__PK__!.debugKnow!(t)), KINDS);
  await page.locator('[data-nav=dex]').click();
  await expect(page.locator('.sheet[data-key=dex]')).toBeVisible();
  // Up, and its first print made.
  await page.waitForFunction(() => document.querySelector('.sheet')!.getAnimations().length === 0);
  await page.waitForTimeout(1200);
}
/** The real page, not a picture of one. */
const REAL = '.sheet[data-key=dex] > .sheet-body';
const settled = (page: Page) => expect(page.locator('.book-turn')).toHaveCount(0);

test('a tap shows the new page under the turning one at once, with its focus, and the picture goes', async ({ page }) => {
  await openDex(page);
  const seen = await page.evaluate(async (real) => {
    const out: { turning: boolean; inert: boolean; pressed: string | null | undefined; hit: boolean }[] = [];
    let curled = false;
    new MutationObserver((all) => (curled ||= all.some((m) => [...m.addedNodes].some((n) => n instanceof Element && (n.matches('canvas') || n.querySelector('canvas') !== null))))).observe(document.querySelector('.sheet')!, { childList: true, subtree: true });
    document.querySelector<HTMLElement>(`${real} [data-segment=special]`)!.click();
    const t0 = performance.now();
    do {
      const stack = document.querySelector<HTMLElement>('.book-turn');
      const tile = document.querySelector<HTMLElement>(`${real} [data-kid=gift]`)!;
      const r = tile.getBoundingClientRect();
      out.push({
        turning: !!stack,
        inert: stack?.inert ?? true,
        pressed: document.querySelector(`${real} [data-segment=special]`)?.getAttribute('aria-pressed'),
        hit: tile.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
      });
      await new Promise((done) => requestAnimationFrame(done));
    } while (document.querySelector('.book-turn') && performance.now() - t0 < 5000);
    return { out, curled };
  }, REAL);
  expect(seen.out[0]!.turning).toBe(true);
  expect(seen.curled).toBe(true);
  for (const s of seen.out) expect(s).toMatchObject({ inert: true, pressed: 'true', hit: true });
  await settled(page);
  await expect(page.locator(`${REAL} [data-kid=gift]`)).toBeVisible();
});

test("to a kid's page: the ribbons' shelf goes with the paper, not before it, and no scroll line comes in (the owner, D-138)", async ({ page }) => {
  await openDex(page);
  const seen = await page.evaluate(async (real) => {
    const shelf = document.querySelector<HTMLElement>('.sheet > .sheet-shelf')!;
    const place = () => (({ x, y, width }) => [x, y, width])(shelf.getBoundingClientRect());
    const look = () => {
      const s = getComputedStyle(shelf, '::before');
      return { drawn: s.content !== 'none' && s.backgroundImage + s.backgroundColor !== 'nonergba(0, 0, 0, 0)', gone: parseFloat(shelf.style.getPropertyValue('--gone')) };
    };
    const still = place();
    document.querySelector<HTMLElement>(`${real} [data-kid=water]`)!.click();
    const first = { ...look(), moved: Math.max(...place().map((v, i) => Math.abs(v - still[i]!))), overflow: getComputedStyle(document.querySelector('.turn-page .sheet-body')!).overflowY };
    const gone: number[] = [];
    while (document.querySelector('.book-turn')) {
      gone.push(look().gone);
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { first, gone };
  }, REAL);
  expect(seen.first).toMatchObject({ drawn: true, gone: 0, overflow: 'hidden' });
  expect(seen.first.moved).toBeLessThan(0.1);
  // From whole to gone, never back.
  const going = seen.gone.filter((g) => !Number.isNaN(g));
  expect(going).toEqual([...going].sort((a, b) => a - b));
  expect(going.at(-1)).toBeGreaterThan(100);
});

test('quick taps, there and back, end on the right page and leave nothing behind', async ({ page }) => {
  await openDex(page);
  const tap = (sel: string) => page.evaluate((s) => document.querySelector<HTMLElement>(s)!.click(), sel);
  await tap(`${REAL} [data-segment=special]`);
  await page.waitForTimeout(60);
  await tap(`${REAL} [data-segment=ordinary]`);
  await page.waitForTimeout(90);
  await tap(`${REAL} [data-segment=rare]`);
  await tap('#dex-tab-recipes');
  await page.waitForTimeout(40);
  await tap('#dex-tab-kids');
  await page.waitForTimeout(40);
  await tap(`${REAL} [data-segment=ordinary]`);
  await tap(`${REAL} [data-kid=fire]`);
  await page.waitForTimeout(120);
  await tap('.sheet > .sheet-page-nav .sheet-page-back');
  await page.waitForTimeout(50);
  await tap(`${REAL} [data-kid=water]`);
  await settled(page);
  await expect(page.locator('.dex-detail-name')).toHaveText('Water Kid');
  await expect(page.locator('.sheet-shelf')).toBeHidden();
  await expect(page.locator('.sheet[data-key=dex] > .sheet-body')).toHaveCount(1);
  await page.locator('.sheet-page-back').click();
  await settled(page);
  await expect(page.locator('.sheet-shelf')).toBeVisible();
  await expect(page.locator('.dex-tabs')).toHaveAttribute('style', '');
  await expect(page.locator(`${REAL} [data-kid=water]`)).toBeFocused();
});

test('closed in the middle of a turn, the book goes; reduced motion turns nothing', async ({ page }) => {
  await openDex(page);
  await page.evaluate((real) => document.querySelector<HTMLElement>(`${real} [data-segment=special]`)!.click(), REAL);
  await page.waitForTimeout(80);
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet[data-key=dex]')).toHaveCount(0);
  await expect(page.locator('.book-turn')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDex(page);
  const pictures = await page.evaluate((real) => {
    document.querySelector<HTMLElement>(`${real} [data-segment=special]`)!.click();
    return document.querySelectorAll('.turn-page').length;
  }, REAL);
  expect(pictures).toBe(0);
});

for (const wait of [0, 60, 700]) {
  test(`Back ${wait} ms into a kid's page: the list is where it was, down to its end`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await openDex(page);
    const seen = await page.evaluate(async ([real, ms]) => {
      const list = () => document.querySelector<HTMLElement>(real as string)!;
      list().scrollTop = 1e6;
      await new Promise((done) => setTimeout(done, 300));
      const was = list().scrollTop;
      const tiles = [...list().querySelectorAll<HTMLElement>('.dex-tile[data-kid]')];
      tiles.at(-1)!.click();
      await new Promise((done) => setTimeout(done, ms as number));
      document.querySelector<HTMLElement>('.sheet > .sheet-page-nav .sheet-page-back')!.click();
      const places = [list().scrollTop];
      do {
        await new Promise((done) => requestAnimationFrame(done));
        places.push(list().scrollTop);
      } while (document.querySelector('.book-turn'));
      return { was, places };
    }, [REAL, wait] as const);
    expect(seen.was).toBeGreaterThan(200);
    expect(new Set(seen.places)).toEqual(new Set([seen.was]));
  });
}

test('Back in the very frame a turn ends: the list is where it was', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await openDex(page);
  const seen = await page.evaluate(async (real) => {
    const list = () => document.querySelector<HTMLElement>(real)!;
    list().scrollTop = 1e6;
    await new Promise((done) => setTimeout(done, 300));
    const was = list().scrollTop;
    [...list().querySelectorAll<HTMLElement>('.dex-tile[data-kid]')].at(-1)!.click();
    // The turning paper goes first, the rest is put away a frame later.
    await new Promise<void>((done) => {
      let curled = false;
      new MutationObserver((_, o) => {
        const now = document.querySelector('.book-turn canvas') !== null;
        if (curled && !now) {
          o.disconnect();
          done();
        }
        curled ||= now;
      }).observe(document.querySelector('.sheet')!, { childList: true, subtree: true });
    });
    const floating = document.querySelector('.sheet-shelf.is-leaving') !== null;
    document.querySelector<HTMLElement>('.sheet > .sheet-page-nav .sheet-page-back')!.click();
    return { was, floating, at: list().scrollTop };
  }, REAL);
  expect(seen).toEqual({ was: seen.was, floating: true, at: seen.was });
});

test('the Tab key goes round the real page while a picture of another turns over it', async ({ page }) => {
  await openDex(page);
  const last = await page.evaluate((real) => {
    document.querySelector<HTMLElement>(`${real} [data-segment=special]`)!.click();
    const stops = [...document.querySelectorAll<HTMLElement>('.sheet[data-key=dex] button')].filter((b) => !b.closest('.book-turn') && b.tabIndex >= 0 && b.offsetParent);
    stops[0]!.focus();
    stops[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    return { turning: !!document.querySelector('.turn-page'), copy: !!document.activeElement!.closest('.book-turn'), first: document.activeElement === stops[0] };
  }, REAL);
  expect(last).toEqual({ turning: true, copy: false, first: false });
});

test('five quick taps ask for no more frames than one', async ({ page }) => {
  await openDex(page);
  const asked = await page.evaluate(async (real) => {
    const ask = window.requestAnimationFrame.bind(window);
    let n = 0;
    window.requestAnimationFrame = (fn) => (n++, ask(fn));
    const tap = (id: string) => document.querySelector<HTMLElement>(`${real} [data-segment=${id}]`)!.click();
    const next = () => new Promise((done) => ask(done));
    /** The most asked for in a frame, once the taps are over. */
    const most = async () => {
      let max = 0;
      for (let i = 0; i < 4 && document.querySelector('.book-turn'); i++) {
        n = 0;
        await next();
        max = Math.max(max, n);
      }
      return max;
    };
    tap('special');
    await next();
    const one = await most();
    while (document.querySelector('.book-turn')) await next();
    for (const id of ['ordinary', 'special', 'rare', 'special', 'ordinary']) tap(id);
    await next();
    return { one, five: await most() };
  }, REAL);
  expect(asked.one).toBeGreaterThan(0);
  expect(asked.five).toBeGreaterThan(0);
  expect(asked.five).toBeLessThanOrEqual(asked.one);
});

test('a tap as soon as the book is up: every picture on the page turns with it', async ({ page }) => {
  // What each print leaves out: a picture without its image.
  await page.addInitScript(() => {
    const w = window as unknown as { prints: { all: number; blank: number }[] };
    w.prints = [];
    const write = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (node: Node) {
      const all = [...(node as Element).querySelectorAll('img')];
      w.prints.push({ all: all.length, blank: all.filter((i) => !i.getAttribute('src')).length });
      return write.call(this, node);
    };
  });
  await boot(page, '?seed=3&debug=1&arrivals=0&lessons=0&calm=1&turn=1');
  await page.evaluate((all) => all.forEach((t) => window.__PK__!.debugKnow!(t)), KINDS);
  await page.locator('[data-nav=dex]').click();
  // The book is up, its pictures are in, and nothing of them has been kept yet.
  await page.waitForFunction((real) => {
    const all = [...document.querySelectorAll<HTMLImageElement>(`${real} .dex-tile img`)];
    return all.length > 0 && all.every((i) => i.complete && i.naturalWidth > 0) && document.querySelector('.sheet')!.getAnimations().length === 0;
  }, REAL, { polling: 'raf' });
  await page.evaluate((real) => document.querySelector<HTMLElement>(`${real} [data-segment=special]`)!.click(), REAL);
  const prints = () => page.evaluate(() => (window as unknown as { prints: { all: number; blank: number }[] }).prints);
  await expect.poll(async () => (await prints()).length).toBeGreaterThan(0);
  await settled(page);
  // To the recipes and back: the kids' page is written anew, its pictures not in yet.
  await page.evaluate(() => document.querySelector<HTMLElement>('#dex-tab-recipes')!.click());
  await settled(page);
  await page.evaluate(() => document.querySelector<HTMLElement>('#dex-tab-kids')!.click());
  await settled(page);
  expect((await prints()).length).toBeGreaterThan(2);
  expect((await prints()).map((p) => p.blank).filter((n) => n > 0)).toEqual([]);
  expect((await prints())[0]!.all).toBeGreaterThan(3);
});
