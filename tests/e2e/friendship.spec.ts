import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// Friendship on the screen (D-130): a kind's hearts on its page, in the Dex and over the garden.
test.use({ viewport: { width: 412, height: 891 } });

const ALONE = { x: 1150, y: 2950 };
const shot = (page: Page, name: string) => (process.env.WISH_SHOTS ? page.screenshot({ path: `${process.env.WISH_SHOTS}/${name}.png` }) : null);

/** A garden with one Flower Kid, `points` close to its kind, and no wishes. */
async function friends(page: Page, points: number): Promise<number> {
  await boot(page, '?debug=1&calm=1&open=1');
  return page.evaluate(
    ({ points, at }) => {
      const pk = window.__PK__!;
      for (const t of ['plain', 'fire', 'water', 'snow', 'steam', 'wind', 'stone', 'chef', 'firefighter', 'flower', 'baker']) pk.debugKnow!(t);
      pk.debugGive!({ pantry: { berry_jam: 3 } });
      pk.debugWishes!({ open: [], progress: 0 });
      pk.debugFriends!({ flower: points, baker: 40, chef: 7 });
      return pk.debugAdd!('flower', at.x, at.y);
    },
    { points, at: ALONE },
  );
}
async function openKid(page: Page) {
  const id = await page.evaluate((at) => {
    window.__PK__!.centerOn(at.x, at.y);
    return window.__PK__!.kids().find((k) => k.type === 'flower')!.id;
  }, ALONE);
  // Its drawing has to be there: until then there is nothing to tap.
  await expect.poll(() => page.evaluate((k) => !!window.__PK__!.drawnOf!(k), id)).toBe(true);
  const p = await page.evaluate((k) => {
    const kid = window.__PK__!.kids().find((o) => o.id === k)!;
    return window.__PK__!.worldToScreen(kid.x, kid.y - 40);
  }, id);
  await page.mouse.click(p.x, p.y);
  const card = page.getByRole('dialog', { name: 'Flower Kid' });
  await expect(card).toBeVisible();
  await page.waitForTimeout(500);
  return card;
}

test('no hearts yet: the page says how they fill and names the first gift, nothing more', async ({ page }) => {
  await friends(page, 0);
  const card = await openKid(page);
  const f = card.locator('.friendship');
  await expect(f.getByRole('img')).toHaveAttribute('aria-label', '0 of 5 hearts with Flower Kid');
  await expect(f).toContainText('Every Flower Kid shares these hearts');
  await expect(f.locator('.friendship-next')).toHaveText('At 1 heart · A secret');
  await expect(f.locator('.friendship-gifts')).toBeEmpty();
  await shot(page, 'friend-0');
});

test('three hearts open the line, and the story as a page that leads back to where it was', async ({ page }) => {
  await friends(page, 50);
  const card = await openKid(page);
  const f = card.locator('.friendship');
  await expect(f.getByRole('img')).toHaveAttribute('aria-label', '3 of 5 hearts with Flower Kid, the next one filling');
  await expect(f.locator('.friendship-secret')).not.toBeEmpty();
  await expect(f.locator('.friendship-help')).toBeHidden();
  await expect(f.locator('.friendship-next')).toHaveText('At 4 hearts · A garden keepsake');
  await shot(page, 'friend-3');
  const pen = f.getByRole('button', { name: 'My doodle' });
  await expect(f.locator('.doodle-paper')).toBeHidden();
  await pen.click();
  await expect(f.locator('.doodle-paper p')).toHaveText('The bit where you tried your pen');
  await page.waitForTimeout(350);
  await shot(page, 'friend-doodle-half');
  // Dry: every stroke is whole.
  await expect.poll(() => f.locator('.doodle-paper path').evaluateAll((all) => all.every((p) => p.getAnimations().length === 0 && !(p as SVGPathElement).style.strokeDasharray))).toBe(true);
  await shot(page, 'friend-doodle');
  await pen.click();
  await expect(f.locator('.doodle-paper')).toBeHidden();
  await f.getByRole('button', { name: 'My story' }).click();
  const story = page.getByRole('dialog', { name: 'A story' });
  await expect(story.locator('.story-words')).not.toBeEmpty();
  await page.waitForTimeout(400);
  await shot(page, 'friend-story');
  await story.getByRole('button', { name: 'Flower Kid' }).click();
  await expect(card.getByRole('button', { name: 'My story' })).toBeFocused();
  // Escape goes back too.
  await card.getByRole('button', { name: 'My story' }).click();
  await expect(story).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toBeVisible();
});

test('a heart that fills on the page is said there, not again over the garden', async ({ page }) => {
  await friends(page, 34);
  const card = await openKid(page);
  await card.locator('[data-action=feed]').click();
  await card.locator('.feed-row.is-favourite button').click();
  await expect(card.locator('.kid-status')).toContainText('Heart 3 with Flower Kid! New story.');
  await shot(page, 'friend-feed');
  await card.getByRole('button', { name: 'Back' }).click();
  await expect(card.getByRole('button', { name: 'New story' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await expect(page.locator('.heart-note')).toHaveCount(0);
});

test('a heart that fills in the garden brings a note, which opens the kind in the Dex', async ({ page }) => {
  const id = await friends(page, 34);
  await page.evaluate((at) => window.__PK__!.centerOn(at.x, at.y), ALONE);
  await page.evaluate((kidId) => window.__PK__!.debugCommand!({ type: 'feed', kidId, food: 'berry_jam' }), id);
  await expect(page.locator('.heart-rise')).toHaveCount(1);
  await page.waitForTimeout(250);
  await shot(page, 'friend-rise');
  const note = page.locator('.heart-note');
  // The card about what it ate has its few seconds first.
  if (process.env.WISH_SHOTS) {
    await expect(note).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(600);
    await shot(page, 'friend-note');
  }
  // It is up for a few seconds, and a click of Playwright's takes several frames: on a computer that
  // draws one a second it comes too late. So it is read, seen to be uncovered and pressed in one go.
  const said = await page.waitForFunction(
    () => {
      const n = document.querySelector<HTMLElement>('.heart-note');
      if (!n) return null;
      const r = n.getBoundingClientRect();
      if (!n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return null;
      const text = n.textContent!;
      n.click();
      return text;
    },
    null,
    { timeout: 30_000 },
  );
  expect(await said.jsonValue()).toContain('Flower Kid');
  expect(await said.jsonValue()).toContain('New story');
  const dex = page.getByRole('dialog', { name: 'Potato-Dex' });
  await expect(dex.getByRole('button', { name: 'My story' })).toBeVisible();
});

test('a wish that fills a heart says both on one note', async ({ page }) => {
  const id = await friends(page, 0);
  await page.evaluate((kidId) => {
    const pk = window.__PK__!;
    pk.debugWishes!({ open: [{ kidId, type: 'flower', want: { kind: 'food', food: 'berry_jam' } } as never] });
    pk.debugCommand!({ type: 'feed', kidId, food: 'berry_jam' });
  }, id);
  const note = page.locator('.wish-note');
  await expect(note.locator('.heart-line')).toContainText('New secret');
  await page.waitForTimeout(1100);
  await shot(page, 'friend-wish');
  await expect(page.locator('.heart-note')).toHaveCount(0);
});

test('five hearts: every gift, and the golden frame in the Dex', async ({ page }) => {
  await friends(page, 120);
  const card = await openKid(page);
  const f = card.locator('.friendship');
  await expect(f.getByRole('img')).toHaveAttribute('aria-label', '5 of 5 hearts with Flower Kid');
  await expect(f.locator('.friendship-next')).toBeHidden();
  await expect(f).toContainText('Garden keepsake');
  await shot(page, 'friend-5');
  await f.getByRole('button', { name: 'See in Dex' }).click();
  const dex = page.getByRole('dialog', { name: 'Potato-Dex' });
  await expect(dex.locator('.kid-top.is-framed')).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, 'friend-dex-detail');
  await dex.getByRole('button', { name: 'My story' }).click();
  await page.getByRole('dialog', { name: 'A story' }).getByRole('button', { name: 'Flower Kid' }).click();
  await expect(dex.getByRole('button', { name: 'My story' })).toBeFocused();
  await dex.getByRole('button', { name: 'Back to kids' }).click();
  await expect(dex.locator('.dex-tile[data-kid=flower]')).toHaveClass(/is-framed/);
  await expect(dex.locator('.dex-tile.is-framed')).toHaveCount(1);
  await expect(dex.locator('.dex-tile[data-kid=flower]')).toHaveAttribute('aria-label', /5 hearts$/);
  await page.waitForTimeout(700);
  await shot(page, 'friend-dex');
});

test.describe('on the smallest phone', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test('every name and every keepsake stays on its page, beside its picture', async ({ page }) => {
    const names = (JSON.parse(readFileSync('src/content/kids.json', 'utf8')) as { name: string }[]).map((k) => k.name);
    const kinds = (JSON.parse(readFileSync('assets/data/friendship_v1.json', 'utf8')) as { kinds: Record<string, { keepsake: { name: string } }> }).kinds;
    await friends(page, 120);
    const card = await openKid(page);
    // The icon and the first line of the words are side by side, however long the name.
    const under = await card.locator('.friendship-kept').first().evaluate((row, all) => {
      const [picture, words] = [row.querySelector('img')!, row.querySelector('span')!];
      return all.filter((name) => {
        words.querySelector('strong')!.textContent = name;
        return words.getBoundingClientRect().left < picture.getBoundingClientRect().right || row.scrollWidth > row.clientWidth;
      });
    }, Object.values(kinds).map((k) => k.keepsake.name));
    expect(under).toEqual([]);
    await card.locator('.friendship-kept').last().scrollIntoViewIfNeeded();
    await shot(page, 'small-kept');
    await card.locator('.friendship').getByRole('button', { name: 'See in Dex' }).click();
    const top = page.getByRole('dialog', { name: 'Potato-Dex' }).locator('.kid-top.is-framed');
    await expect(top).toBeVisible();
    const cut = () => top.evaluate((node, all) => {
      const name = node.querySelector('.dex-detail-name')!;
      const was = name.textContent;
      const out = all.filter((n) => {
        name.textContent = n;
        return name.scrollWidth > node.querySelector('.kid-top-facts')!.clientWidth;
      });
      name.textContent = was;
      return out;
    }, names);
    expect(await cut()).toEqual([]);
    await top.evaluate((node) => node.classList.remove('is-framed'));
    expect(await cut()).toEqual([]);
    await shot(page, 'small-dex');
  });

  test('a golden frame over the garden has its kid in it, and a Rare tells its story without its stars', async ({ page }) => {
    await friends(page, 119);
    const id = await page.evaluate((at) => {
      const pk = window.__PK__!;
      pk.centerOn(at.x, at.y);
      return pk.debugAdd!('flying_saucer', at.x + 220, at.y + 60);
    }, ALONE);
    await page.evaluate((k) => {
      const pk = window.__PK__!;
      pk.debugFriends!({ flying_saucer: 119 });
      pk.debugCommand!({ type: 'name', kidId: k, name: 'Beam' });
      pk.debugGive!({ materials: 1e6 });
      pk.debugCommand!({ type: 'name', kidId: k, name: 'Beam' });
    }, id);
    const note = page.locator('.heart-note');
    await expect(note.locator('.friendship-framed .portrait')).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(600);
    await shot(page, 'small-note');
    await note.click();
    await page.getByRole('dialog', { name: 'Potato-Dex' }).locator('.friendship-story').click();
    await expect(page.locator('.story-picture .portrait')).toBeVisible();
    await expect(page.locator('.story-picture .portrait-sleeve')).toHaveCount(0);
    await page.waitForTimeout(400);
    await shot(page, 'small-story');
  });
});
