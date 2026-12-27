import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { trailPlaces } from '../content/artData';
import { Cloth } from './cloth';

describe('Toast Hill’s cloth (D-139)', () => {
  const { cloth: about, file } = trailPlaces.toast_hill!;
  const cloth = new Cloth(about!);
  const place = content.trail!.trails.find((t) => t.place?.do === 'squares')!.place!;

  it('its squares widen toward us, and each friend stands well inside one of their own', () => {
    expect(cloth.wide(about!.rows[0]!)).toBe(about!.far);
    expect(cloth.wide(about!.rows.at(-1)!)).toBeCloseTo(about!.near);
    const squares = file!.map((at) => cloth.squareOf(at));
    expect(new Set(squares.map(String)).size).toBe(4);
    for (const [i, [x, y]] of file!.entries()) {
      const [row, column] = squares[i]!;
      expect(y).toBeGreaterThan(about!.rows[row]!);
      expect(y).toBeLessThan(about!.rows[row + 1]!);
      // A kid's feet are some 20 to either side.
      const left = about!.middle + column * cloth.wide(y);
      expect(x - left).toBeGreaterThan(22);
      expect(left + cloth.wide(y) - x).toBeGreaterThan(22);
    }
  });

  it('two hot squares never touch along a side, and every friend has a turn', () => {
    if (place.do !== 'squares') throw new Error('no squares');
    expect(place.slots.flat().sort()).toEqual([0, 1, 2, 3]);
    for (const pair of place.slots) {
      const [a, b] = pair.map((i) => cloth.squareOf(file![i]!));
      expect(Math.abs(a![0] - b![0]) + Math.abs(a![1] - b![1])).toBeGreaterThan(1);
    }
  });
});
