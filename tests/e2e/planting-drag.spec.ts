import { expect, test, type Page } from '@playwright/test';
import { boot, soilOf } from './helpers';

test.describe('Planting, drag path (D-061, GUI_MVP §15.1)', () => {
  /** Plot 1's soil: the plot itself takes the kid (owner, D-129). */
  const PLOT = soilOf(0);
  const label = (page: Page) => page.locator('.home-label:not(.home-probe)');
  /** Picks a kid up and holds it over plot 1 for `ms`, then releases. */
  async function holdOverPlot(page: Page, id: number, ms: number): Promise<void> {
    const k = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
    const t = await page.evaluate((w) => window.__PK__!.worldToScreen(w.x, w.y), PLOT);
    await page.mouse.move(k.x, k.y - 20);
    await page.mouse.down();
    await page.mouse.move(t.x, t.y, { steps: 8 });
    await page.waitForTimeout(ms);
    await page.mouse.up();
  }

  async function setup(page: Page): Promise<{ id: number; errors: string[] }> {
    const errors = await boot(page, '?seed=3&debug=1&calm=1');
    await page.evaluate(() => window.__PK__!.centerOn(1536, 2488));
    const id = await page.evaluate(() => window.__PK__!.debugAdd!('fire', 1216, 2728));
    await page.waitForTimeout(200);
    return { id, errors };
  }

  test('holding over a plot, then releasing, adds the kid to it', async ({ page }) => {
    const { id, errors } = await setup(page);
    const wallet = await page.evaluate(() => window.__PK__!.wallet());
    await holdOverPlot(page, id, 450);
    await expect.poll(() => page.evaluate((i) => window.__PK__!.kids().some((k) => k.id === i), id)).toBe(false);
    // It leaves the map at once, with no farewell (§15.1), and the plot gains it.
    expect(await page.evaluate(() => window.__PK__!.plots()[0]!.kids)).toBe(1);
    await expect(page.locator('.toast-home')).toContainText('Fire Kid added to Plot 1.');
    await expect(page.locator('.toast-home')).toContainText('Add 3–5 kids, then press Start growing.');
    // Still discovered; no refund.
    await page.locator('[data-nav=dex]').click();
    await expect(page.getByRole('button', { name: 'Fire Kid, Tier 1' })).toBeVisible();
    const after = await page.evaluate(() => window.__PK__!.wallet());
    expect(after.potatokens).toBe(wallet.potatokens);
    expect(errors).toEqual([]);
  });

  test('a cancelled plot gives its kids back to the map with their ids, drawn (D-074)', async ({ page }) => {
    const { errors } = await setup(page);
    const ids = await page.evaluate(() => {
      const pk = window.__PK__!;
      const ids = [0, 1, 2].map((i) => pk.debugAdd!('plain', 1856 + i * 250, 4328));
      pk.debugCommand!({ type: 'plant', kidIds: ids, plot: 0 });
      pk.debugCommand!({ type: 'startGrowing', plot: 0 });
      return ids;
    });
    await expect.poll(() => page.evaluate(() => window.__PK__!.plots()[0]!.state)).toBe('growing');
    await page.evaluate(() => window.__PK__!.debugCommand!({ type: 'emptyPlot', plot: 0 }));
    await expect.poll(() => page.evaluate(() => window.__PK__!.plots()[0]!.state)).toBe('empty');
    // Back on the map with their ids, each drawn (it has a view).
    const back = await page.evaluate((list) => list.map((i) => ({ live: window.__PK__!.kids().some((k) => k.id === i), drawn: window.__PK__!.screenPointOf(i) !== undefined })), ids);
    expect(back).toEqual(ids.map(() => ({ live: true, drawn: true })));
    expect(errors).toEqual([]);
  });

  test('releasing before the 400 ms dwell keeps the kid on the map', async ({ page }) => {
    const { id } = await setup(page);
    // Straight in and straight out: a stepped move can itself take 400 ms on a slow runner.
    const k = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
    const t = await page.evaluate((w) => window.__PK__!.worldToScreen(w.x, w.y), PLOT);
    await page.mouse.move(k.x, k.y - 20);
    await page.mouse.down();
    await page.mouse.move(t.x, t.y);
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect(await page.evaluate((i) => window.__PK__!.kids().some((k) => k.id === i), id)).toBe(true);
    expect(await page.evaluate(() => window.__PK__!.home())).toMatchObject({ state: 'hidden' });
  });

  test('the popup shows only over the plot, and says what a release does', async ({ page }) => {
    const { id } = await setup(page);
    const k = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
    await expect(label(page)).toBeHidden();
    await page.mouse.move(k.x, k.y - 20);
    await page.mouse.down();
    // Held anywhere else, however long: no popup (owner, D-129). Not at the cottage either.
    const cottage = await page.evaluate(() => window.__PK__!.worldToScreen(1536, 2300));
    for (const p of [{ x: k.x + 30, y: k.y + 60 }, cottage]) {
      await page.mouse.move(p.x, p.y, { steps: 6 });
      await page.waitForTimeout(600);
      await expect(label(page)).toBeHidden();
      await expect(page.locator('.home-target')).toBeHidden();
    }
    const t = await page.evaluate((w) => window.__PK__!.worldToScreen(w.x, w.y), PLOT);
    // Each state's heading, as it comes: a slow machine may pass over the first between two looks.
    await page.evaluate(() => {
      const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
      new MutationObserver(() => seen.push(document.querySelector('.home-label:not(.home-probe) .home-heading')!.textContent!)).observe(document.querySelector('.home-label:not(.home-probe) .home-heading')!, { childList: true, characterData: true, subtree: true });
    });
    await page.mouse.move(t.x, t.y, { steps: 6 });
    await expect(label(page).locator('.home-heading')).toHaveText('Release to add this kid');
    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['Add to Plot 1', 'Release to add this kid']);
    await expect(label(page)).toContainText('Plot 1: 0 → 1 / 5.');
    await expect(page.locator('.home-target')).toHaveAttribute('data-state', 'ready');
    // Moving off: it goes, and releasing there drops normally.
    await page.mouse.move(k.x + 30, k.y + 60, { steps: 6 });
    await expect(label(page)).toBeHidden();
    await page.mouse.up();
    await expect(label(page)).toBeHidden();
    expect(await page.evaluate((i) => window.__PK__!.kids().some((k) => k.id === i), id)).toBe(true);
  });

  test('a full plot never arms, and a release over it keeps the kid (GUI_MVP §15.1)', async ({ page }) => {
    const { id } = await setup(page);
    // Fill the only plot (five kids, not started).
    await page.evaluate(() => {
      const pk = window.__PK__!;
      const ids = Array.from({ length: 5 }, (_, i) => pk.debugAdd!('plain', 756 + i * 250, 4328));
      pk.debugCommand!({ type: 'plant', kidIds: ids });
    });
    await expect.poll(() => page.evaluate(() => window.__PK__!.plots()[0]!.kids)).toBe(5);
    // The first-time explanation for that add goes first.
    await page.locator('.toast-home').getByRole('button', { name: 'Dismiss' }).click();
    const k = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
    const t = await page.evaluate((w) => window.__PK__!.worldToScreen(w.x, w.y), PLOT);
    await page.mouse.move(k.x, k.y - 20);
    await page.mouse.down();
    await page.mouse.move(t.x, t.y, { steps: 8 });
    await expect(page.locator('.home-label:not(.home-probe) .home-heading')).toHaveText('Plot 1 is full.');
    await page.waitForTimeout(600); // well past the 400 ms dwell
    // The map held still under the finger, though the target never armed.
    expect(await page.evaluate((w) => window.__PK__!.worldToScreen(w.x, w.y), PLOT)).toEqual(t);
    await expect(page.locator('.home-target')).not.toHaveAttribute('data-state', 'ready');
    await page.mouse.up();
    await expect(label(page)).toBeHidden();
    expect(await page.evaluate((i) => window.__PK__!.kids().some((c) => c.id === i), id)).toBe(true);
    expect(await page.evaluate(() => window.__PK__!.plots()[0]!.kids)).toBe(5);
  });

  test('a view change just before release restarts the dwell (Codex review, PR #50)', async ({ page }) => {
    const { id } = await setup(page);
    const k = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
    const t = await page.evaluate((w) => window.__PK__!.worldToScreen(w.x, w.y), PLOT);
    await page.mouse.move(k.x, k.y - 20);
    await page.mouse.down();
    await page.mouse.move(t.x, t.y, { steps: 8 });
    await expect.poll(() => page.evaluate(() => window.__PK__!.home().state)).toBe('ready');
    // In one task, with no frame between: the camera moves a world unit, then release.
    // Sideways: vertically the view is clamped at the world's top edge here.
    await page.evaluate(([x, y]) => {
      window.__PK__!.centerOn(1537, 2488);
      document.querySelector('canvas')!.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, bubbles: true }));
    }, [t.x, t.y] as const);
    await page.waitForTimeout(300);
    expect(await page.evaluate((i) => window.__PK__!.kids().some((c) => c.id === i), id)).toBe(true);
  });

  test('each plot takes the kid held over it, whichever was being filled', async ({ page }) => {
    const { id } = await setup(page);
    await page.evaluate(() => {
      const pk = window.__PK__!;
      pk.debugGive!({ materials: 100_000 });
      pk.debugCommand!({ type: 'unlockPlot' });
      pk.debugCommand!({ type: 'plant', kidIds: [pk.debugAdd!('plain', 756, 4328)], plot: 0 });
    });
    await expect.poll(() => page.evaluate(() => window.__PK__!.plots().map((p) => p.kids))).toEqual([1, 0]);
    const second = soilOf(1);
    await page.evaluate((w) => window.__PK__!.centerOn(w.x + 100, w.y), second);
    await page.waitForTimeout(100);
    const k = await page.evaluate((i) => window.__PK__!.screenPointOf(i)!, id);
    const t = await page.evaluate((w) => window.__PK__!.worldToScreen(w.x, w.y), second);
    await page.mouse.move(k.x, k.y - 20);
    await page.mouse.down();
    await page.mouse.move(t.x, t.y, { steps: 8 });
    await expect(label(page)).toContainText('Plot 2');
    await expect(page.locator('.home-target')).toHaveAttribute('data-state', 'ready');
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => window.__PK__!.plots().map((p) => p.kids))).toEqual([1, 1]);
  });
});
