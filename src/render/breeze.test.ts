import { describe, expect, it } from 'vitest';
import { FARM_SECONDS, farming, leanWithin } from './breeze';

describe('a farming kid keeps to its own room (Codex review, #168)', () => {
  const TOP = 155;
  const box = (half: number, top: number) => [-half, half].flatMap((x) => [-top, 0].map((y) => ({ x, y })));
  /** How far the points go to either side through a whole round. */
  const reach = (points: { x: number; y: number }[], much: number) => {
    let far = 0;
    for (let t = 0; t < FARM_SECONDS; t += 0.01) {
      const { lean, squash, shift } = farming(t);
      for (const p of points) far = Math.max(far, Math.abs((1 + 0.32 * squash) * p.x - (Math.sin(lean * much) + (shift * much) / TOP) * p.y));
    }
    return far;
  };

  it('a kid with room enough leans as Astra drew it', () => {
    expect(leanWithin(box(60, 140), 97, TOP)).toBe(1);
  });

  it('a wide one leans as far as its room goes, and no less than it could', () => {
    const wide = box(85, 160);
    expect(reach(wide, 1)).toBeGreaterThan(105);
    const much = leanWithin(wide, 97, TOP);
    expect(much).toBeGreaterThan(0.2);
    expect(much).toBeLessThan(1);
    expect(reach(wide, much)).toBeLessThan(97.3);
    expect(reach(wide, much)).toBeGreaterThan(96);
  });

  it('one as wide as its room only presses', () => {
    expect(leanWithin(box(97, 160), 97, TOP)).toBe(0);
  });
});
