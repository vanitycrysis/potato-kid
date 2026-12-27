import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// Wishes on the screen (D-130): the bubble over a kid, its page, the note and the Notebook's page.
test.use({ viewport: { width: 412, height: 891 } });

type Want = { kind: 'food'; food: string } | { kind: 'seat'; site: string } | { kind: 'friend'; type: string } | { kind: 'name' };
const ALONE = { x: 1150, y: 2950 };

/** A garden with these recipes found, one kid of `type`, and its wish; no other wish comes. */
async function wishing(page: Page, type: string, want: Want, clues: unknown[] = []): Promise<number> {
  await boot(page, '?debug=1&calm=1&open=1');
  return page.evaluate(
    ({ type, want, clues, at }) => {
      const pk = window.__PK__!;
      for (const t of ['plain', 'fire', 'water', 'snow', 'steam', 'wind', 'stone', 'chef', 'firefighter', 'flower', 'baker', 'blacksmith']) pk.debugKnow!(t);
      // A bite to give: a food nobody can give is no wish.
      if (want.kind === 'food') pk.debugGive!({ pantry: { [want.food]: 1 } });
      const id = pk.debugAdd!(type, at.x, at.y);
      pk.debugWishes!({ open: [{ kidId: id, type, want } as never], progress: 0, clues: clues as never });
      return id;
    },
    { type, want, clues, at: ALONE },
  );
}
const bubble = (page: Page, id: number) => page.evaluate((k) => window.__PK__!.wishes().bubbles.find((b) => b.id === k) ?? null, id);
const shot = (page: Page, name: string) => (process.env.WISH_SHOTS ? page.screenshot({ path: `${process.env.WISH_SHOTS}/${name}.png` }) : null);

test('a bubble over the kid shows its wish, and a tap on it opens the kid', async ({ page }) => {
  const id = await wishing(page, 'flower', { kind: 'food', food: 'berry_jam' });
  await expect.poll(() => bubble(page, id)).toMatchObject({ icon: 'icon_food_berry_jam' });
  await page.waitForTimeout(300);
  await shot(page, 'map');
  const { rect: r } = (await bubble(page, id))!;
  await page.mouse.click((r.left + r.right) / 2, r.top + 14);
  const card = page.getByRole('dialog', { name: 'Flower Kid' });
  await expect(card.locator('.wish-card')).toContainText('My wish');
  await expect(card.locator('.wish-card')).toContainText('Berry jam');
  await page.waitForTimeout(500);
  await shot(page, 'kid');
});

test('zoomed out, a press on a bubble is its kid’s, not a neighbour’s whose target reaches there (Codex review, #172)', async ({ page }) => {
  const id = await wishing(page, 'flower', { kind: 'food', food: 'berry_jam' });
  await page.locator('[data-nav=notebook]').click();
  await page.locator('[data-row=mapview]').click();
  const out = page.getByRole('button', { name: 'Zoom out' });
  while ((await out.getAttribute('aria-disabled')) !== 'true') await out.click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect.poll(() => bubble(page, id)).not.toBeNull();
  const { rect: r } = (await bubble(page, id))!;
  // A Mini whose drawn body ends just beside the bubble: its 44 px target reaches onto it.
  const near = await page.evaluate(
    ({ x, y, at }) => {
      const pk = window.__PK__!;
      const [a, b] = [pk.worldToScreen(at.x, at.y), pk.worldToScreen(at.x + 100, at.y)];
      const k = (b.x - a.x) / 100;
      return pk.debugAdd!('plain', at.x + (x - a.x) / k, at.y + (y - a.y) / k, { body: 'round', scale: 0.5 });
    },
    { x: r.right + 12, y: r.bottom - 6, at: ALONE },
  );
  await expect.poll(() => bubble(page, id)).not.toBeNull();
  await page.waitForTimeout(300);
  // Down while a frame is drawn, as a finger is: what it draws must not change whose tap it is. In the
  // page, one frame long: a slow computer's round trips would make it longer than a tap may be.
  // On a slow one even a frame can be: then it is pressed again.
  await expect(async () => {
    await page.evaluate(async ({ x, y }) => {
      const canvas = document.querySelector('#app canvas')!;
      const at = { pointerId: 1, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 };
      await new Promise(requestAnimationFrame);
      canvas.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 }));
      await new Promise(requestAnimationFrame);
      await Promise.resolve();
      canvas.dispatchEvent(new PointerEvent('pointerup', { ...at, buttons: 0 }));
    }, { x: r.right - 3, y: r.bottom - 14 });
    await expect(page.getByRole('dialog', { name: 'Flower Kid' })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  expect(near).not.toBe(id);
});

test('fed what it wished for, the kid says thanks on its page and gives a clue, once', async ({ page }) => {
  const id = await wishing(page, 'flower', { kind: 'food', food: 'berry_jam' });
  const { rect: r } = await expect.poll(() => bubble(page, id)).not.toBeNull().then(async () => (await bubble(page, id))!);
  await page.mouse.click((r.left + r.right) / 2, r.top + 14);
  const card = page.getByRole('dialog');
  await card.locator('[data-action=feed]').click();
  await card.locator('.feed-row.is-favourite .feed-button').click();
  // Back on its card, where the wish was.
  await expect(card.locator('.wish-card')).toContainText('Wish granted');
  await expect(card.locator('.wish-card .clue-riddle p')).not.toBeEmpty();
  await page.waitForTimeout(300);
  await shot(page, 'kid-granted');
  const state = (await page.evaluate(() => window.__PK__!.wishes())).state;
  expect(state.granted).toBe(1);
  expect(state.clues).toHaveLength(1);
  await card.locator('.wish-link').click();
  await expect(page.getByRole('dialog', { name: 'Wishes and clues' }).locator('.clue-card')).toHaveCount(1);
  // Said already: no note over the garden after it.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(400);
  await expect(page.locator('.wish-note')).toHaveCount(0);
});

test('granted on the map, a note gives the clue, stays to be read, and leads to the page', async ({ page }) => {
  const id = await wishing(page, 'flower', { kind: 'name' });
  await expect.poll(() => bubble(page, id)).toMatchObject({ icon: 'icon_name' });
  await page.evaluate((k) => {
    window.__PK__!.debugGive!({ materials: 5000 });
    window.__PK__!.debugCommand!({ type: 'name', kidId: k, name: 'Posy' });
  }, id);
  const note = page.locator('.wish-note');
  // The milestone of the kids found above may be up first.
  await expect(note).toContainText('Wish granted', { timeout: 10_000 });
  await expect(note).toContainText('New recipe clue');
  await expect.poll(() => bubble(page, id)).toBeNull();
  await page.waitForTimeout(700);
  await shot(page, 'granted');
  // A press on the garden while it is new leaves it there.
  await page.mouse.click(60, 700);
  await expect(note).toBeVisible();
  await note.locator('.wish-link').click();
  await expect(page.getByRole('dialog', { name: 'Wishes and clues' })).toBeVisible();
  await expect(note).toHaveCount(0);
});

test('the Notebook has every wish and clue: a riddle, more help, and one found', async ({ page }) => {
  await wishing(page, 'flower', { kind: 'seat', site: 'swing' }, [
    { recipe: 'fire|water', known: 'fire' },
    { recipe: 'baker|blacksmith', known: 'baker', options: ['chef', 'blacksmith', 'fire'] },
    { recipe: 'fire|plain', known: 'fire' },
  ]);
  await page.locator('[data-nav=notebook]').click();
  await page.waitForTimeout(500);
  await shot(page, 'notebook');
  await expect(page.locator('[data-row=wishes] .notebook-note')).toHaveText('1 wish · 3 clues');
  await page.locator('[data-row=wishes]').click();
  const sheet = page.getByRole('dialog', { name: 'Wishes and clues' });
  await expect(sheet.locator('.wish-entry')).toHaveCount(1);
  await expect(sheet.locator('.clue-card')).toHaveCount(3);
  await expect(sheet.locator('.clue-choice')).toHaveCount(3);
  await page.waitForTimeout(500);
  await shot(page, 'page');
  await sheet.locator('.wish-entry').click();
  await expect(page.getByRole('dialog', { name: 'Flower Kid' }).locator('.wish-card')).toContainText('My wish');
  await page.getByRole('button', { name: 'Back to Wishes and clues' }).click();
  await expect(sheet.locator('.wish-entry')).toHaveCount(1);
  await page.getByRole('button', { name: 'Back to Notebook' }).click();
  await expect(page.getByRole('dialog', { name: 'Notebook' })).toBeVisible();
});

test('before the first fusion the page says how it starts, and no kid wishes', async ({ page }) => {
  await boot(page, '?debug=1&calm=1&open=1');
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__PK__!.discoveredRecipes())).toEqual([]);
  expect((await page.evaluate(() => window.__PK__!.wishes())).state.open).toEqual([]);
  await page.locator('[data-nav=notebook]').click();
  await page.locator('[data-row=wishes]').click();
  await expect(page.getByRole('dialog', { name: 'Wishes and clues' })).toContainText('After your first fusion');
  await page.waitForTimeout(500);
  await shot(page, 'empty');
});
