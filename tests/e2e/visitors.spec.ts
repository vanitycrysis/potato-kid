import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// The visitors at the flower arch (D-130): the name, the note, the trade, the favour, the goodbye.
test.use({ viewport: { width: 412, height: 891 }, hasTouch: true });

async function visit(page: Page, who: string, patch: object = {}, query = '') {
  const errors = await boot(page, `?seed=3&debug=1&calm=1&visitors=1${query}`);
  await page.evaluate(
    ({ who, patch }) => {
      const pk = window.__PK__!;
      pk.debugGive!({ materials: 2456, pantry: { apple: 5 } });
      pk.debugAdd!('plain', 1250, 1950);
      pk.debugVisitor!(who, patch);
      pk.centerOn(1360, 1800);
    },
    { who, patch },
  );
  await expect.poll(() => page.evaluate(() => window.__PK__!.visitor().shown?.ready)).toBe(true);
  await expect(page.locator('.visitor-plate')).toBeVisible();
  return errors;
}
const here = (page: Page) => page.evaluate(() => window.__PK__!.visitor().state.here);
async function tapVisitor(page: Page) {
  const at = await page.evaluate(() => window.__PK__!.visitor().shown!);
  await page.touchscreen.tap((at.left + at.right) / 2, (at.top + at.bottom) / 2);
}
const note = (page: Page, name: string) => page.getByRole('dialog', { name });
/** The guest in full view: under the counters, over the note. */
async function inView(page: Page) {
  await page.waitForTimeout(450);
  const at = await page.evaluate(() => {
    const v = window.__PK__!.visitor().shown!;
    return { top: v.top, bottom: v.bottom, left: v.left, right: v.right, note: document.querySelector('.sheet')!.getBoundingClientRect().top, bar: document.querySelector('[aria-label^="Materials:"]')!.getBoundingClientRect().bottom, w: innerWidth };
  });
  expect(at.bottom).toBeLessThanOrEqual(at.note);
  expect(at.top).toBeGreaterThanOrEqual(at.bar);
  expect(at.left).toBeGreaterThanOrEqual(0);
  expect(at.right).toBeLessThanOrEqual(at.w);
}

test('Pip: hello, terms, one trade, thanks and the way to the gift', async ({ page }) => {
  const errors = await visit(page, 'pip', { price: 2 });
  await tapVisitor(page);
  const n = note(page, 'Pip the hedgehog');
  await expect(n).toBeVisible();
  await inView(page);
  // Reading is free, and Later leaves everything as it was.
  await expect(n.getByRole('button', { name: 'Pass' })).toHaveCount(0);
  await n.getByRole('button', { name: 'Later' }).click();
  await expect(n).toBeHidden();
  expect(await here(page)).toMatchObject({ who: 'pip', asked: false });
  await tapVisitor(page);
  await n.getByRole('button', { name: 'Have a look' }).click();
  await expect(n).toContainText('5 bites in the pantry');
  await inView(page);
  await n.getByRole('button', { name: 'Trade 2 bites of apple for Berry pincushion' }).dblclick();
  await expect(n).toContainText('Put away · From Pip · 3 bites left');
  await n.getByRole('button', { name: 'Decorations' }).click();
  const page2 = page.getByRole('dialog', { name: 'Decorations' });
  await expect(page2).toContainText('Berry pincushion');
  await page.keyboard.press('Escape');
  await expect(page2).toBeHidden();
  // Still there for a while, with a word of goodbye.
  await expect.poll(async () => (await here(page))?.left).not.toBeNull();
  expect(errors).toEqual([]);
});

test('Pass asks first; Back returns to the terms, then closes', async ({ page }) => {
  await visit(page, 'moss', { asked: true });
  // Met before: straight to the terms. A keyboard finds the name.
  await page.locator('.visitor-plate').focus();
  await page.keyboard.press('Enter');
  const n = note(page, 'Moss the frog');
  await expect(n).toContainText('Seat a kid on the bench');
  await n.getByRole('button', { name: 'Pass on Moss’s offer' }).click();
  const ask = note(page, 'Let Moss go on?');
  await expect(ask).toBeVisible();
  expect(await page.evaluate(() => window.__PK__!.debugBack!())).toBe(true);
  await expect(n).toBeVisible();
  await n.getByRole('button', { name: 'Pass on Moss’s offer' }).click();
  await ask.getByRole('button', { name: 'Keep waiting' }).click();
  expect((await here(page))!.left).toBeNull();
  await n.getByRole('button', { name: 'Pass on Moss’s offer' }).click();
  await ask.getByRole('button', { name: 'Say goodbye' }).click();
  await expect(page.locator('.sheet')).toHaveCount(0);
  expect((await here(page))!.left).not.toBeNull();
});

test('Dot: the favour is done with the note closed, its gift comes on a card, and its thanks with the next tap', async ({ page }) => {
  await visit(page, 'dot', { asked: true });
  await tapVisitor(page);
  await note(page, 'Dot the rabbit').getByRole('button', { name: 'Choose a kid' }).click();
  await page.getByRole('dialog', { name: 'Which kid?' }).getByRole('button', { name: /Potato Kid/ }).click();
  const kid = page.getByRole('dialog', { name: 'Potato Kid' });
  await kid.getByRole('button', { name: 'Feed', exact: true }).click();
  await page.getByRole('button', { name: 'Feed Apple to Potato Kid, uses 1 pantry bite' }).click();
  await expect.poll(async () => (await here(page))!.left).not.toBeNull();
  while (await page.locator('.sheet').count()) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
  }
  await expect(page.locator('.toast-button', { hasText: 'Jam lantern' })).toContainText('From Dot · Put away');
  await page.evaluate(() => window.__PK__!.centerOn(1360, 1800));
  await page.waitForTimeout(100);
  await tapVisitor(page);
  await expect(note(page, 'Dot the rabbit')).toContainText('Put away · From Dot');
  await note(page, 'Dot the rabbit').getByRole('button', { name: 'Goodbye' }).click();
  await tapVisitor(page);
  await expect(note(page, 'Dot the rabbit').getByRole('button', { name: 'See you soon' })).toBeVisible();
});

test('"Welcome back" says who waits, and finds them', async ({ page }) => {
  await visit(page, 'dell', { price: 90 });
  await page.evaluate(() => window.__PK__!.centerOn(900, 4600));
  await page.evaluate(() => window.__PK__!.debugAway!(120_000));
  const summary = page.getByRole('dialog', { name: 'Welcome back' });
  await summary.getByRole('button', { name: 'Dell is at the flower arch.' }).click();
  await expect(summary).toBeHidden();
  await expect.poll(() => page.evaluate(() => {
    const v = window.__PK__!.visitor().shown!;
    return v.left > 0 && v.right < innerWidth && v.top > 60 && v.bottom < innerHeight - 100;
  })).toBe(true);
  // Found, not opened.
  await expect(page.locator('.sheet')).toHaveCount(0);
  await page.locator('[data-nav=notebook]').click();
  await page.locator('[data-row=mapview]').click();
  await expect(page.getByRole('button', { name: 'Find Dell' })).toBeVisible();
});

test('a trade is saved at once, and the note is back after the return summary, on its page (Codex review)', async ({ page }) => {
  await visit(page, 'pip', { price: 2, asked: true });
  await tapVisitor(page);
  const n = note(page, 'Pip the hedgehog');
  const summary = page.getByRole('dialog', { name: 'Welcome back' });
  const away = async () => {
    await page.evaluate(() => window.__PK__!.debugAway!(120_000));
    await summary.getByRole('button', { name: 'Back to the garden' }).click();
    await expect(summary).toBeHidden();
  };
  await n.getByRole('button', { name: 'Pass' }).click();
  await expect(note(page, 'Let Pip go on?')).toBeVisible();
  await away();
  await expect(note(page, 'Let Pip go on?')).toBeVisible();
  await page.keyboard.press('Escape');
  await n.getByRole('button', { name: 'Trade 2 bites of apple for Berry pincushion' }).click();
  await expect(n).toContainText('Put away · From Pip');
  // Well before the save that comes with time.
  const left = () => page.evaluate(() => {
    const all = ['slotA', 'slotB'].flatMap((s) => { const r = localStorage.getItem(`CapacitorStorage.potato-kid/${s}`); return r ? [JSON.parse(r)] : []; });
    return all.sort((a, b) => b.revision - a.revision)[0]?.state.visitors.here?.left ?? null;
  });
  await expect.poll(left, { timeout: 2500 }).not.toBeNull();
  await away();
  await expect(n).toContainText('Put away · From Pip');
});

test('the phone turned while the guest walks off, its thanks still open (Codex review)', async ({ page }) => {
  const errors = await visit(page, 'pip', { price: 2 });
  await tapVisitor(page);
  const n = note(page, 'Pip the hedgehog');
  await n.getByRole('button', { name: 'Have a look' }).click();
  await n.getByRole('button', { name: 'Trade 2 bites of apple for Berry pincushion' }).click();
  await expect(n).toContainText('Put away · From Pip');
  // Its last half second here.
  await page.evaluate(() => window.__PK__!.debugVisitor!('pip', { price: 2, asked: true, left: 0.5 }));
  await expect.poll(() => here(page)).toBeNull();
  expect(await page.evaluate(() => window.__PK__!.visitor().shown)).not.toBeNull();
  await page.evaluate(() => window.__PK__!.centerOn(1900, 3000)); // out of view: the note wants to show it
  await page.setViewportSize({ width: 740, height: 360 });
  await page.waitForTimeout(600);
  // The counters still follow the game.
  await page.evaluate(() => window.__PK__!.debugGive!({ materials: 1000 }));
  await expect(page.locator('[aria-label^="Materials: 3"]')).toBeAttached();
  expect(errors).toEqual([]);
});

test('zoomed out, a tap on the guest is the guest’s, whoever stands near (Codex review)', async ({ page }) => {
  await visit(page, 'pip', { price: 2 });
  await page.mouse.move(206, 450);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.__PK__!.zoom())).toBe(0.5);
  await page.evaluate(() => window.__PK__!.debugAdd!('plain', 1360 - 160, 1690));
  await page.waitForTimeout(400);
  // On the guest's own side toward the kid.
  const at = await page.evaluate(() => window.__PK__!.visitor().shown!);
  await page.touchscreen.tap(at.left + 4, (at.top + at.bottom) / 2);
  await expect(note(page, 'Pip the hedgehog')).toBeVisible();
});

test('a kid that peeks out from behind the guest leaves it its taps, and keeps its own (Codex review)', async ({ page }) => {
  const errors = await visit(page, 'pip', { price: 2 });
  const spot = await page.evaluate(() => {
    const { left, right, top, bottom } = window.__PK__!.visitor().shown!;
    const [a, b] = [window.__PK__!.worldToScreen(0, 0), window.__PK__!.worldToScreen(100, 100)];
    const [k, x, y] = [(b.x - a.x) / 100, (left + right) / 2, bottom];
    // Just behind it, a little to its left: the drawings overlap, the feet don't.
    window.__PK__!.debugAdd!('plain', (x - a.x) / k - 30, (y - a.y) / k - 50, { scale: 1.3 });
    return { x, y: (top + bottom) / 2 };
  });
  await page.waitForTimeout(300);
  await page.touchscreen.tap(spot.x - 6, spot.y);
  await expect(note(page, 'Pip the hedgehog')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a note read further down stays there as the balance changes (Codex review)', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 250 });
  await visit(page, 'dell', { price: 5000 });
  await page.addStyleTag({ content: '.sheet .sheet-title, .sheet p, .sheet strong, .sheet span, .sheet button { font-size: 28px !important; line-height: 1.25 !important; }' });
  await page.locator('.visitor-plate').focus();
  await page.keyboard.press('Enter');
  await note(page, 'Dell the beaver').getByRole('button', { name: 'Have a look' }).click();
  await page.waitForTimeout(450);
  const top = () => page.evaluate(() => {
    const s = document.querySelector<HTMLElement>('.sheet')!;
    return { tight: s.dataset.tight, top: s.scrollTop };
  });
  await page.evaluate(() => (document.querySelector('.sheet')!.scrollTop = 60));
  expect(await top()).toEqual({ tight: 'true', top: 60 });
  await page.evaluate(() => window.__PK__!.debugGive!({ materials: 700 }));
  await expect(note(page, 'Dell the beaver')).toContainText('3,156');
  await page.waitForTimeout(200);
  expect(await top()).toEqual({ tight: 'true', top: 60 });
});

test('a trade pressed as the balance changes goes through (Codex review)', async ({ page }) => {
  await visit(page, 'dell', { price: 90 });
  await tapVisitor(page);
  const n = note(page, 'Dell the beaver');
  await n.getByRole('button', { name: 'Have a look' }).click();
  const deal = n.getByRole('button', { name: /^Trade 90 Materials/ });
  await deal.hover();
  await page.mouse.down();
  await page.evaluate(() => window.__PK__!.debugGive!({ materials: 700 }));
  await expect(n).toContainText('3,156 Materials on hand');
  await page.mouse.up();
  await expect(n).toContainText('Put away · From Dell');
});

for (const [w, h, text] of [[320, 568, 1], [360, 640, 1.4], [568, 320, 1], [1200, 800, 1]] as const) {
  test(`every word and button of the note is reached at ${w}x${h}${text > 1 ? ', large text' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await visit(page, 'dell', { price: 90 });
    if (text > 1) await page.addStyleTag({ content: `.sheet .sheet-title, .sheet p, .sheet strong, .sheet span, .sheet button { font-size: ${20 * text}px !important; line-height: 1.25 !important; }` });
    await page.locator('.visitor-plate').focus();
    await page.keyboard.press('Enter');
    const n = note(page, 'Dell the beaver');
    await n.getByRole('button', { name: 'Have a look' }).click();
    await page.waitForTimeout(450);
    if (process.env.WISH_SHOTS) await page.screenshot({ path: `${process.env.WISH_SHOTS}/note-${w}.png` });
    const over = await page.evaluate(() => {
      const sheet = document.querySelector<HTMLElement>('.sheet')!;
      const s = sheet.getBoundingClientRect();
      const out: string[] = [];
      if (s.top < 0 || s.bottom > innerHeight || s.left < 0 || s.right > innerWidth) out.push('off the screen');
      const parts = [...sheet.querySelectorAll<HTMLElement>('.sheet-title, .ui-button, .ui-link, .visitor-row strong, .visitor-row div > span, p')];
      for (const p of parts) {
        const r = p.getBoundingClientRect();
        if (!r.width) continue;
        if (r.left < s.left - 1 || r.right > s.right + 1) out.push(`beside: ${p.textContent}`);
      }
      const range = document.createRange();
      const inked = (q: string) => (range.selectNodeContents(sheet.querySelector(q)!), range.getBoundingClientRect());
      const [pass, title] = [inked('.visitor-pass'), inked('.sheet-title')];
      if (pass.right > title.left && title.right > pass.left && pass.bottom > title.top && title.bottom > pass.top) out.push('Pass on the title');
      return out;
    });
    expect(over).toEqual([]);
    if (h > 520) await inView(page);
    for (const name of ['Pass on Dell’s offer', 'Later', 'Trade 90 Materials for Log engine', 'Close']) {
      const b = n.getByRole('button', { name });
      await b.scrollIntoViewIfNeeded();
      await b.click({ trial: true });
    }
  });
}
