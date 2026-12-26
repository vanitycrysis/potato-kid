import { expect, test, type Page } from '@playwright/test';
import { boot, frames } from './helpers';

// The kids' outlines gently redraw themselves (D-108). Off in the other specs (`boil=1` asks for it).

test.describe('line boil (D-108)', () => {
  /** A posed kid on open ground, everything else held still. */
  const pose = async (page: Page, query: string) => {
    // WebGL clears its canvas once a frame is shown; the pictures below are read after that.
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, options?: object) => unknown;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
        return get.call(this, type, type.startsWith('webgl') ? { ...options, preserveDrawingBuffer: true } : options);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    const errors = await boot(page, `?seed=3&debug=1&calm=1&${query}`);
    const id = await page.evaluate(() => {
      const pk = window.__PK__!;
      pk.debugHoldSteps!(true);
      const kid = pk.debugAdd!('plain', 1536, 2700, { body: 'round', face: 'classic', scale: 1 });
      pk.debugPose!(kid, 'idle', 0);
      return kid;
    });
    // Its place on the screen is known once it has been drawn.
    await page.waitForFunction((kid) => !!window.__PK__!.presentationOf(kid), id);
    await frames(page, 3);
    const p = (await page.evaluate((kid) => window.__PK__!.screenPointOf(kid), id))!;
    const clip = { x: Math.round(p.x) - 45, y: Math.round(p.y) - 80, width: 90, height: 90 };
    return { errors, clip };
  };

  /**
   * The canvas's own pixels under `clip`, one picture for each drawing asked for: read in the
   * frame that drew it, so the drawing named is the drawing seen.
   */
  const shots = (page: Page, clip: { x: number; y: number; width: number; height: number }, want: (number | null)[]) =>
    page.evaluate(
      async ([c, list]) => {
        const canvas = document.querySelector<HTMLCanvasElement>('#app canvas')!;
        const k = canvas.width / canvas.clientWidth;
        const copy = new OffscreenCanvas(c.width * k, c.height * k);
        const ctx = copy.getContext('2d', { willReadFrequently: true })!;
        const out: number[][] = [];
        for (const n of list) {
          for (let i = 0; ; i++) {
            await new Promise((r) => requestAnimationFrame(r));
            if (window.__PK__!.boil() === n) break;
            if (i > 600) throw new Error(`drawing ${n} never showed`);
          }
          ctx.clearRect(0, 0, copy.width, copy.height);
          ctx.drawImage(canvas, c.x * k, c.y * k, c.width * k, c.height * k, 0, 0, copy.width, copy.height);
          out.push([...ctx.getImageData(0, 0, copy.width, copy.height).data]);
        }
        return out;
      },
      [clip, want] as const,
    );
  /** How many colour values differ by more than a trace. */
  const differ = (a: number[], b: number[]) => a.filter((v, i) => Math.abs(v - b[i]!) > 24).length;

  test('the outline shifts between three drawings, and each comes back the same', async ({ page }) => {
    const { errors, clip } = await pose(page, 'boil=1');
    const [a, b, c, again] = (await shots(page, clip, [0, 1, 2, 0])) as [number[], number[], number[], number[]];
    expect(a.some((v) => v > 0)).toBe(true);
    expect(differ(a, b)).toBeGreaterThan(100);
    expect(differ(b, c)).toBeGreaterThan(100);
    expect(differ(a, c)).toBeGreaterThan(100);
    expect(differ(a, again)).toBe(0);
    expect(errors).toEqual([]);
  });

  test('reduced motion keeps the outlines still, also when it is turned on while playing', async ({ page }) => {
    await pose(page, 'boil=1');
    expect(await page.evaluate(() => window.__PK__!.boil())).not.toBeNull();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => page.evaluate(() => window.__PK__!.boil())).toBeNull();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(() => page.evaluate(() => window.__PK__!.boil())).not.toBeNull();
  });
});
