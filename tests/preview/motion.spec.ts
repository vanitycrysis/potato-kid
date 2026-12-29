import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

// Animation review strips through the real engine (docs/ART.md): each clip named in PK_MOTION
// laid out frame by frame, left to right and top to bottom, on one kind of kid.
//   PK_MOTION=walk,drop PK_TYPE=wizard PK_BODY=round PK_FACE=classic npx playwright test -c playwright.preview.config.ts motion.spec
// A name of the form habit:<type> shows that kid's own habit on that kid. Every frame is
// shown, twenty to a sheet (a longer clip's later sheets end in -2, -3), with the event effects
// that play over it. Output: PK_REVIEW_OUT, or .review/ (not tracked).
const OUT = process.env.PK_REVIEW_OUT ?? '.review';
const clips = (process.env.PK_MOTION ?? '').split(',').map((t) => t.trim()).filter(Boolean);
const TYPE = process.env.PK_TYPE ?? 'plain';
const BODY = process.env.PK_BODY ?? 'round';
const FACE = process.env.PK_FACE ?? 'classic';
const motion = JSON.parse(readFileSync('assets/data/kid_motion_v1.json', 'utf8')) as { fps: number; clips: Record<string, { frames: unknown[] }>; habits: Record<string, string> };
/** The kids stand in a grid on plain paper: nothing of the map is drawn or in their way (`open=1`). */
const GRID = { x: 1100, y: 3000 };
const CELLS = 20;

test.skip(clips.length === 0, 'set PK_MOTION to the clip names to capture');

for (const name of clips) {
  const habitOf = name.startsWith('habit:') ? name.slice(6) : undefined;
  const type = habitOf ?? TYPE;
  const clip = habitOf ? motion.habits[habitOf] : name;
  const total = clip ? (motion.clips[clip]?.frames.length ?? 0) : 0;
  test(`motion: ${name}, frame by frame`, async ({ browser }) => {
    expect(total, `no clip for ${name}`).toBeGreaterThan(0);
    mkdirSync(OUT, { recursive: true });
    const face = FACE === 'classic' ? '' : `-${FACE}`;
    for (let sheet = 0; sheet * CELLS < total; sheet++) {
      const frames = Array.from({ length: Math.min(CELLS, total - sheet * CELLS) }, (_, i) => sheet * CELLS + i);
      const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('/?seed=34&debug=1&calm=1&open=1');
      await page.waitForFunction(() => window.__PK__?.ready === true);
      await page.evaluate(
        ({ type, body, face, clip, frames, fps, g }) => {
          const pk = window.__PK__!;
          pk.centerOn(g.x + 432, g.y + 300);
          frames.forEach((f, i) => {
            const id = pk.debugAdd!(type, g.x + (i % 5) * 216, g.y + Math.floor(i / 5) * 260, { body, face, scale: 1 });
            // The middle of the frame's time, so rounding never shows its neighbour.
            pk.debugPose!(id, clip, (f + 0.5) / fps);
          });
        },
        { type, body: BODY, face: FACE, clip: clip!, frames, fps: motion.fps, g: GRID },
      );
      // Every kid drawn (a costume loads when its type first appears), then a moment to settle: on a
      // slow machine a fixed wait alone captured an empty map.
      await page.waitForFunction(() => window.__PK__!.kids().every((k) => !!window.__PK__!.presentationOf(k.id)), undefined, { timeout: 60_000 });
      // And in its habit's own frames, which load after its stand.
      await page.waitForFunction(() => window.__PK__!.kids().every((k) => !window.__PK__!.drawnOf!(k.id)?.poseMissing), undefined, { timeout: 60_000 });
      await page.evaluate(() => window.__PK__!.debugPlainGround!());
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${OUT}/motion-${name.replace(':', '-')}-${type}-${BODY}${face}${sheet ? `-${sheet + 1}` : ''}.png` });
      expect(errors).toEqual([]);
      await page.close();
    }
  });
}
