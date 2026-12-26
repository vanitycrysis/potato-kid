import { describe, expect, it } from 'vitest';
import { BOIL, boilVariant, CELLS, wobble } from './boil';

describe('line boil (D-108)', () => {
  it('redraws seven times a second, three drawings in turn', () => {
    const seen = Array.from({ length: 7 }, (_, i) => boilVariant(((i + 0.5) * 1000) / BOIL.fps));
    expect(seen).toEqual([0, 1, 2, 0, 1, 2, 0]);
    expect(new Set([0, 1, 2].map((n) => wobble(100, 100, n).join())).size).toBe(BOIL.variants);
  });

  it('moves lines smoothly: no step a line could break at', () => {
    let most = 0;
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const [a, b] = [wobble(x, y, 1), wobble(x + 1, y, 1)];
        most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
    }
    expect(most).toBeLessThan(0.25);
  });

  it('wobbles about where the art is drawn, sideways and up and down apart', () => {
    const period = CELLS / BOIL.frequency;
    const points = Array.from({ length: 64 * 64 }, (_, i) => wobble(((i % 64) * period) / 64, (Math.floor(i / 64) * period) / 64, 0));
    for (const c of [0, 1] as const) {
      const v = points.map((p) => p[c]);
      expect(Math.abs(v.reduce((a, b) => a + b, 0) / v.length)).toBeLessThan(BOIL.amplitudePx * 0.08);
      expect(Math.max(...v.map(Math.abs))).toBeGreaterThan(BOIL.amplitudePx / 2);
      expect(Math.max(...v.map(Math.abs))).toBeLessThanOrEqual(BOIL.amplitudePx);
    }
    expect(points.filter(([a, b]) => Math.abs(a - b) < 0.02).length / points.length).toBeLessThan(0.1);
  });
});
