import { describe, expect, it } from 'vitest';
import { lookTable } from '../content/artRules';
import { kidRig, kidWild } from '../content/artData';
import { swinging } from './breeze';
import { swingRoom } from './decorationsView';

const of = (type: string, scale: number) => {
  const b = lookTable(kidRig!, kidWild).types![type]!;
  return { left: b.left * scale, top: b.top * scale, right: b.right * scale, bottom: b.bottom * scale };
};

describe('a kid on the swing', () => {
  const box = of('cushion', 1.1);
  const rider = { x: 492, y: 4948, box };

  it('takes the whole arc with nobody near', () => {
    expect(swingRoom(rider, [])).toBe(1);
    expect(swingRoom(rider, [{ x: 492, y: 4000, box }])).toBe(1);
  });

  it('never comes into a kid behind it (Codex review, #165)', () => {
    const behind = { x: 492, y: rider.y + box.top - box.bottom - 0.01, box };
    const much = swingRoom(rider, [behind]);
    expect(much).toBeLessThan(0.1);
    for (const gap of [0, 10, 25, 40, 60]) {
      const other = { ...behind, y: behind.y - gap };
      const m = swingRoom(rider, [other]);
      for (let t = 0; t < 4; t += 0.05) {
        const p = swinging(t);
        const top = rider.y + p.y * m + box.top * (1 + (p.k - 1) * m) * Math.cos(p.lean * m);
        expect(top).toBeGreaterThanOrEqual(other.y + other.box.bottom - 1e-6);
      }
    }
  });

  it('goes less far already before somebody is in its way', () => {
    const near = { x: 492, y: rider.y + box.top - box.bottom - 40, box };
    expect(swingRoom(rider, [near])).toBe(1);
    expect(swingRoom(rider, [near], 30)).toBeLessThan(1);
  });
});
