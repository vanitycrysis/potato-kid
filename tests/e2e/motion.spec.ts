import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// Motion v1 on the map (D-099..D-101): the fusion's moment, marks and their zoom gate, the
// squash of a kid put down. Timings are sampled in the page, frame by frame (docs/TESTING.md).
test.describe('motion on the map (D-099, D-100, D-101)', () => {
  test('a fusion: the parents stay on screen a moment as ghosts, then only the child is left (D-101)', async ({ page }) => {
    const errors = await boot(page, '?seed=3&debug=1&calm=1');
    await page.evaluate((t) => window.__PK__!.debugKnow!(t), 'firefighter');
    const seen = await page.evaluate(async () => {
      const pk = window.__PK__!;
      // Side by side and touching: they fuse on the next step.
      const plain = pk.debugAdd!('plain', 1300, 3300, { body: 'round', scale: 1 });
      const box = pk.kids().find((k) => k.id === plain)!.box;
      const water = pk.debugAdd!('water', 1300 + (box.right - box.left) + 2, 3300, { body: 'round', scale: 1 });
      const frames: { ms: number; ghosts: number; types: string[]; clip?: string | undefined; childScaleY?: number | undefined }[] = [];
      const start = performance.now();
      while (performance.now() - start < 2200) {
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        const kids = pk.kids();
        const child = kids.find((k) => k.type === 'firefighter');
        frames.push({
          ms: performance.now() - start,
          ghosts: pk.ghosts!(),
          types: kids.map((k) => k.type),
          ...(child ? { clip: pk.presentationOf(child.id)?.clip, childScaleY: pk.drawnOf!(child.id)?.scale[1] } : {}),
        });
      }
      return { frames, plain, water, ids: pk.kids().map((k) => k.id) };
    });
    // The sim took the parents at once: from the first frame with the child, they are not kids.
    const born = seen.frames.findIndex((f) => f.types.includes('firefighter'));
    expect(born).toBeGreaterThanOrEqual(0);
    for (const f of seen.frames.slice(born)) expect(f.types).toEqual(['firefighter']);
    expect(seen.ids).not.toContain(seen.plain);
    expect(seen.ids).not.toContain(seen.water);
    // On screen both parents stayed, for about the rig's 5/12 s, and then were gone for good.
    const withGhosts = seen.frames.filter((f) => f.ghosts > 0);
    expect(withGhosts.length).toBeGreaterThan(2);
    expect(Math.max(...seen.frames.map((f) => f.ghosts))).toBe(2);
    const lasted = withGhosts.at(-1)!.ms - withGhosts[0]!.ms;
    expect(lasted).toBeGreaterThan(150);
    expect(lasted).toBeLessThan(900);
    expect(seen.frames.at(-1)!.ghosts).toBe(0);
    // The child played its fusion birth (not the Garden's spawn), and then went about its day at
    // its own size.
    const clips = seen.frames.map((f) => f.clip).filter(Boolean);
    expect(clips[0]).toBe('fusion_child');
    expect(clips).not.toContain('spawn');
    expect(seen.frames.at(-1)!.clip).not.toBe('fusion_child');
    expect(seen.frames.at(-1)!.childScaleY).toBeCloseTo(1, 1);
    // It stretches as it comes up. The stretch lasts one clip frame, which a slow runner can draw
    // straight past, so that frame is looked at posed (as the landing's squash is, below).
    const stretch = await page.evaluate(async () => {
      const pk = window.__PK__!;
      const child = pk.kids().find((k) => k.type === 'firefighter')!.id;
      pk.debugPose!(child, 'fusion_child', 7.5 / 12);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
      return pk.drawnOf!(child)!.scale[1];
    });
    expect(stretch).toBeGreaterThan(1.1);
    expect(errors).toEqual([]);
  });

  /**
   * Fuses a hero and a glassblower into a lantern, a kind already known by a recipe that is
   * not, whose costume takes `delay` ms to come. Per frame, for `ms`: the parents on screen,
   * whether the child is drawn, its clip and its effects.
   */
  const slowFusion = async (page: Page, delay: number, ms: number) => {
    // The delay runs once, from the costume's first file. One per file would add up: Pixi loads
    // one file per processor core at a time (four on CI), and a costume may have more files than that.
    let ready: Promise<void> | undefined;
    await page.route('**/kid_lantern_*', async (route) => {
      ready ??= new Promise((r) => setTimeout(r, delay));
      await ready;
      await route.continue();
    });
    const errors = await boot(page, '?seed=3&debug=1&calm=1');
    await page.evaluate((t) => window.__PK__!.debugKnow!(t), 'lantern');
    // Both parents drawn, well apart, before they meet: their own costumes load too.
    const hero = await page.evaluate(() => window.__PK__!.debugAdd!('hero', 1300, 3300, { body: 'round', scale: 1 }));
    const far = await page.evaluate(() => window.__PK__!.debugAdd!('glassblower', 1300, 2700, { body: 'round', scale: 1 }));
    for (const id of [hero, far]) await expect.poll(() => page.evaluate((k) => !!window.__PK__!.screenPointOf(k), id)).toBe(true);
    const frames = await page.evaluate(async (span) => {
      const pk = window.__PK__!;
      const box = pk.kids().find((k) => k.type === 'hero')!.box;
      pk.debugAdd!('glassblower', 1300 + (box.right - box.left) + 2, 3300, { body: 'round', scale: 1 });
      const out: { ms: number; ghosts: number; born: boolean; drawn: boolean; clip: string | undefined; effects: string[] }[] = [];
      const start = performance.now();
      while (performance.now() - start < span) {
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        const child = pk.kids().find((k) => k.type === 'lantern');
        const shown = child ? pk.presentationOf(child.id) : undefined;
        out.push({ ms: performance.now() - start, ghosts: pk.ghosts!(), born: !!child, drawn: !!shown, clip: shown?.clip, effects: shown?.effects ?? [] });
      }
      return out;
    }, ms);
    return { frames, errors };
  };

  test('a fusion whose child is still loading: the parents wait, then all of it plays together (Codex review, PR #128)', async ({ page }) => {
    const { frames, errors } = await slowFusion(page, 300, 3500);
    const waiting = frames.filter((f) => f.born && !f.drawn);
    expect(waiting.length).toBeGreaterThan(2);
    for (const f of waiting) expect(f.ghosts).toBe(2);
    // Once the child is there the parents still have their whole moment (5/12 s) to come.
    const shown = frames.find((f) => f.drawn)!;
    expect(shown.clip).toBe('fusion_child');
    expect(frames.filter((f) => f.ghosts > 0).at(-1)!.ms - shown.ms).toBeGreaterThan(200);
    // The discovery spark (0.5 s) waits for the child to come up out of the puff.
    const spark = frames.filter((f) => f.effects.includes('discovery'));
    expect(spark.at(-1)!.ms - spark[0]!.ms).toBeGreaterThan(700);
    expect(frames.at(-1)!.ghosts).toBe(0);
    expect(errors).toEqual([]);
  });

  test('a child that takes too long does not hold its parents: they go, and it is born when it comes', async ({ page }) => {
    const { frames, errors } = await slowFusion(page, 3500, 6500);
    const gone = frames.find((f) => f.born && f.ghosts === 0)!;
    expect(gone.drawn).toBe(false);
    expect(frames.find((f) => f.drawn)?.clip).toBe('fusion_child');
    expect(frames.at(-1)!.ghosts).toBe(0);
    expect(errors).toEqual([]);
  });

  test('waking long after a fusion began keeps its parents’ costumes until they are gone (Codex review, PR #128)', async ({ page }) => {
    const errors = await boot(page, '?seed=3&debug=1&calm=1');
    await page.evaluate((t) => window.__PK__!.debugKnow!(t), 'lantern');
    const hero = await page.evaluate(() => window.__PK__!.debugAdd!('hero', 1300, 3300, { body: 'round', scale: 1 }));
    const far = await page.evaluate(() => window.__PK__!.debugAdd!('glassblower', 1300, 2700, { body: 'round', scale: 1 }));
    for (const id of [hero, far]) await expect.poll(() => page.evaluate((k) => !!window.__PK__!.screenPointOf(k), id)).toBe(true);
    const after = await page.evaluate(async () => {
      const pk = window.__PK__!;
      const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
      const box = pk.kids().find((k) => k.type === 'hero')!.box;
      pk.debugAdd!('glassblower', 1300 + (box.right - box.left) + 2, 3300, { body: 'round', scale: 1 });
      while (pk.ghosts!() === 0) await frame();
      await frame(); // the hero's absence is timed from here at the latest
      // The clock jumps 20 s, as it does when the app sleeps, with the parents mid-way.
      const now = performance.now.bind(performance);
      performance.now = () => now() + 20_000;
      const out: { ghosts: number; loaded: boolean }[] = [];
      for (const start = now(); now() - start < 2500; ) {
        await frame();
        out.push({ ghosts: pk.ghosts!(), loaded: pk.debugLoadedCostumes!().includes('hero') });
      }
      return out;
    });
    const withGhosts = after.filter((f) => f.ghosts > 0);
    expect(withGhosts.length).toBeGreaterThan(1);
    for (const f of withGhosts) expect(f.loaded).toBe(true);
    expect(after.at(-1)!.ghosts).toBe(0);
    expect(errors).toEqual([]);
  });

  test('reduced motion: a fusion’s parents vanish at once and the child is simply there', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = await boot(page, '?seed=3&debug=1&calm=1');
    await page.evaluate((t) => window.__PK__!.debugKnow!(t), 'firefighter');
    const seen = await page.evaluate(async () => {
      const pk = window.__PK__!;
      const plain = pk.debugAdd!('plain', 1300, 3300, { body: 'round', scale: 1 });
      const box = pk.kids().find((k) => k.id === plain)!.box;
      pk.debugAdd!('water', 1300 + (box.right - box.left) + 2, 3300, { body: 'round', scale: 1 });
      let ghosts = 0;
      const scales: number[] = [];
      const start = performance.now();
      while (performance.now() - start < 1200) {
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        ghosts = Math.max(ghosts, pk.ghosts!());
        const child = pk.kids().find((k) => k.type === 'firefighter');
        if (child) scales.push(pk.drawnOf!(child.id)?.scale[1] ?? 1);
      }
      return { ghosts, scales, types: pk.kids().map((k) => k.type) };
    });
    expect(seen.types).toEqual(['firefighter']);
    expect(seen.ghosts).toBe(0);
    expect(seen.scales.length).toBeGreaterThan(0);
    for (const s of seen.scales) expect(s).toBe(1);
    expect(errors).toEqual([]);
  });

  test('motion marks show at the zoom the map opens at and closer, and hide when zoomed out (D-100)', async ({ page }) => {
    const errors = await boot(page, '?seed=3&debug=1&calm=1');
    const id = await page.evaluate(() => {
      const pk = window.__PK__!;
      const kid = pk.debugAdd!('plain', 1300, 3300, { body: 'round', scale: 1 });
      pk.centerOn(1300, 3200);
      // Held on a frame of sleep with both z's showing.
      pk.debugPose!(kid, 'sleep', 1);
      return kid;
    });
    const marks = () => page.evaluate((k) => window.__PK__!.drawnOf!(k)?.marks ?? -1, id);
    await expect.poll(marks).toBe(2);
    const zoom = () => page.evaluate(() => window.__PK__!.zoom());
    const opened = await zoom();
    const at = await page.evaluate((k) => window.__PK__!.screenPointOf(k)!, id);
    // Zoom out a step (the wheel, over the map): the marks go.
    await page.mouse.move(at.x, at.y + 120);
    await page.mouse.wheel(0, 300);
    await expect.poll(zoom).toBeLessThan(opened);
    await expect.poll(marks).toBe(0);
    // Back in, past where it opened: they return.
    await page.mouse.wheel(0, -600);
    await expect.poll(zoom).toBeGreaterThan(opened);
    await expect.poll(marks).toBe(2);
    expect(errors).toEqual([]);
  });

  test('a kid put down squashes as it lands and settles at its own size; the walk rocks it', async ({ page }) => {
    const errors = await boot(page, '?seed=3&debug=1&calm=1');
    const id = await page.evaluate(() => {
      const pk = window.__PK__!;
      const kid = pk.debugAdd!('plain', 1300, 3300, { body: 'round', scale: 1 });
      pk.centerOn(1300, 3200);
      return kid;
    });
    await page.waitForTimeout(200);
    const from = await page.evaluate((k) => window.__PK__!.screenPointOf(k)!, id);
    await page.mouse.move(from.x, from.y - 20);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 40, { steps: 6 });
    // Sample from before the release, in the page, so no frame of the landing is missed.
    const sampling = page.evaluate(async (k) => {
      const pk = window.__PK__!;
      const out: { clip: string | undefined; sy: number; sx: number }[] = [];
      const start = performance.now();
      // Longer while it still lands: a busy computer draws the clip late.
      while (performance.now() - start < 1600 || (out.at(-1)?.clip === 'drop' && performance.now() - start < 8000)) {
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        const d = pk.drawnOf!(k);
        if (d) out.push({ clip: pk.presentationOf(k)?.clip, sy: d.scale[1], sx: d.scale[0] });
      }
      return out;
    }, id);
    await page.waitForTimeout(250);
    await page.mouse.up();
    const frames = await sampling;
    // Let go, it plays the landing. Its squash lasts one clip frame (1/12 s), which a slow
    // runner can draw straight past, so that frame is looked at posed.
    expect(frames.filter((f) => f.clip === 'drop').length).toBeGreaterThan(0);
    // Afterwards it is back to its own proportions (the idle breathes by under 2 %).
    const after = frames.at(-1)!;
    expect(after.clip).not.toBe('drop');
    expect(Math.abs(after.sy - 1)).toBeLessThan(0.03);
    const squash = await page.evaluate(async (k) => {
      const pk = window.__PK__!;
      pk.debugPose!(k, 'drop', 1.5 / 12);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
      return pk.drawnOf!(k)!.scale;
    }, id);
    expect(squash[1]).toBeLessThan(0.9);
    expect(squash[0]).toBeGreaterThan(1.05);
    // Posed on a walk frame, the body leans: the waddle, not a foot swap alone.
    const lean = await page.evaluate(async (k) => {
      const pk = window.__PK__!;
      pk.debugPose!(k, 'walk', 1 / 12);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
      const d = pk.drawnOf!(k)!;
      pk.debugPose!(k, null);
      return { rotation: d.rotation, body: d.body };
    }, id);
    expect(Math.abs(lean.rotation)).toBeGreaterThan(2);
    expect(lean.body).toBe('kid_body_round_step_left');
    expect(errors).toEqual([]);
  });

  test('a sleeper\'s z\'s go under the kid standing close behind it, never over its face (D-045)', async ({ page }) => {
    const errors = await boot(page, '?seed=3&debug=1&calm=1');
    const drawn = await page.evaluate(async () => {
      const pk = window.__PK__!;
      // The pair from Codex's review of PR #153: as close as two kids stand, and Rainbow's face is low.
      const sleeper = pk.debugAdd!('plain', 1300, 3300, { body: 'tall', scale: 1 });
      const behind = pk.debugAdd!('rainbow', 1314.06, 3143.2, { scale: 1 });
      const alone = pk.debugAdd!('plain', 1900, 3300, { body: 'round', scale: 1 });
      for (const id of [sleeper, alone]) pk.debugPose!(id, 'sleep', 17.5 / 12);
      while (![sleeper, behind, alone].every((id) => pk.drawnOf!(id))) await new Promise((r) => requestAnimationFrame(() => r(null)));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
      return [sleeper, behind, alone].map((id) => pk.drawnOf!(id)!);
    });
    const [sleeper, behind, alone] = drawn as [(typeof drawn)[0], (typeof drawn)[0], (typeof drawn)[0]];
    expect(sleeper.marks).toBe(2);
    expect(sleeper.underDepth).not.toBeNull();
    expect(sleeper.underDepth!).toBeLessThan(behind.depth);
    expect(behind.depth).toBeLessThan(sleeper.depth);
    // Nobody behind it: right behind the kid itself, in front of anything further back.
    expect(alone.depth - alone.underDepth!).toBeLessThan(1);
    expect(behind.underDepth).toBeNull();
    expect(errors).toEqual([]);
  });
});
