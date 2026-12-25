import { describe, expect, it } from 'vitest';
import { BOIL, boilVariant, CELLS, noiseTile, TILE, variantOffset } from './boil';

describe('line boil (D-108)', () => {
  const tile = noiseTile();
  const at = (x: number, y: number, c: number) => tile[(((y + TILE) % TILE) * TILE + ((x + TILE) % TILE)) * 4 + c]!;

  it('redraws seven times a second, three drawings in turn', () => {
    const seen = Array.from({ length: 7 }, (_, i) => boilVariant(((i + 0.5) * 1000) / BOIL.fps));
    expect(seen).toEqual([0, 1, 2, 0, 1, 2, 0]);
    expect(new Set([0, 1, 2].map((n) => variantOffset(n).join())).size).toBe(BOIL.variants);
  });

  it('moves lines smoothly, across the tile’s edges too: no step a line could break at', () => {
    // One texel is this many source px; the shift may change by far less than that across it.
    const texelPx = 1 / BOIL.frequency / (TILE / CELLS);
    let most = 0;
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        for (const c of [0, 1]) most = Math.max(most, Math.abs(at(x + 1, y, c) - at(x, y, c)), Math.abs(at(x, y + 1, c) - at(x, y, c)));
      }
    }
    expect((most / 127) * BOIL.amplitudePx).toBeLessThan(texelPx / 4);
  });

  it('wobbles about where the art is drawn, sideways and up and down apart', () => {
    let same = 0;
    for (const c of [0, 1]) {
      const values = Array.from({ length: TILE * TILE }, (_, i) => tile[i * 4 + c]! - 128);
      expect(Math.abs(values.reduce((a, b) => a + b, 0) / values.length)).toBeLessThan(8);
      expect(Math.max(...values.map(Math.abs))).toBeGreaterThan(64);
    }
    for (let i = 0; i < TILE * TILE; i++) if (tile[i * 4] === tile[i * 4 + 1]) same++;
    expect(same / (TILE * TILE)).toBeLessThan(0.1);
  });
});
