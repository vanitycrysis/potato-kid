import { describe, expect, it } from 'vitest';
import { banks, crosses, leaves, lights, type Mark, rain, rings, spot, star, STAR_SECONDS, type View } from './weatherMarks';

const view: View = { left: 900, top: 1800, right: 1980, bottom: 4200 };
const at = (dx: number, dy: number): View => ({ left: view.left + dx, top: view.top + dy, right: view.right + dx, bottom: view.bottom + dy });
const all = (t: number, v: View): Mark[] => {
  const out: Mark[] = [];
  rain(t, 36, v, () => false, out);
  leaves(t, 17, 3, v, out);
  banks(t, 9, v, out);
  lights(t, 8, 6, v, out);
  return out;
};

describe('how the weather moves (D-130)', () => {
  it('stays on the ground as the map is moved: a mark still in view is where it was', () => {
    for (const t of [0, 3.3, 1000.7]) {
      const [a, b] = [all(t, view), all(t, at(37, -52))];
      const key = (m: Mark) => `${m.part} ${m.x.toFixed(2)} ${m.y.toFixed(2)}`;
      const there = new Set(b.map(key));
      const middle = a.filter((m) => m.x > view.left + 100 && m.x < view.right - 100 && m.y > view.top + 100 && m.y < view.bottom - 100);
      expect(middle.length).toBeGreaterThan(20);
      for (const m of middle) expect(there.has(key(m)), key(m)).toBe(true);
    }
  });

  it('moves without a jump, but for a mark that is not to be seen then', () => {
    const dt = 1 / 60;
    const slots = (t: number) => {
      const out: Mark[] = [];
      banks(t, 9, view, out);
      return out;
    };
    for (let t = 0; t < 60; t += dt) {
      const [a, b] = [slots(t), slots(t + dt)];
      a.forEach((m, i) => {
        const inside = m.x > view.left - 300 && m.x < view.right + 300;
        if (inside) expect(Math.hypot(b[i]!.x - m.x, b[i]!.y - m.y)).toBeLessThan(2);
      });
    }
  });

  it('covers the view, at every zoom', () => {
    for (const k of [0.5, 1, 1.9]) {
      const v = { left: 0, top: 0, right: 1080 * k, bottom: 2400 * k };
      const quarters = new Set<string>();
      for (let i = 0; i < 400; i++) {
        const p = spot((i * 0.618) % 1, (i * 0.377) % 1, v, 0);
        expect(p.x).toBeGreaterThanOrEqual(0);
        if (p.x < v.right && p.y < v.bottom) quarters.add(`${Math.floor((4 * p.x) / v.right)} ${Math.floor((4 * p.y) / v.bottom)}`);
      }
      expect(quarters.size).toBe(16);
    }
  });

  it('rings only on water, and ticks only off it', () => {
    const sites = [{ x: 1000, y: 2000, across: 30, up: 10 }, { x: 1500, y: 3000, across: 30, up: 10 }];
    let [seen, ticks] = [0, 0];
    for (let t = 0; t < 20; t += 0.05) {
      const out: Mark[] = [];
      rings(t, 6, sites, out);
      rain(t, 36, view, (x) => x < 1400, out);
      for (const m of out) {
        if (m.part === 'weather_ring') {
          seen++;
          expect(sites.some((s) => Math.abs(m.x - s.x) <= s.across && Math.abs(m.y - s.y) <= s.up)).toBe(true);
        }
        if (m.part === 'weather_tick') {
          ticks++;
          expect(m.x).toBeGreaterThanOrEqual(1400);
        }
        expect(m.alpha).toBeGreaterThanOrEqual(0);
        expect(m.alpha).toBeLessThanOrEqual(1);
      }
    }
    expect(seen).toBeGreaterThan(50);
    expect(ticks).toBeGreaterThan(50);
  });

  it('there are about as many in view as asked for, at every zoom', () => {
    for (const k of [0.6, 1, 1.7]) {
      const v = { left: 500, top: 700, right: 500 + 1080 * k, bottom: 700 + 2400 * k };
      let [drops, blown] = [0, 0];
      for (let t = 0; t < 40; t += 0.25) {
        const out: Mark[] = [];
        rain(t, 30, v, () => true, out);
        leaves(t, 17, 0, v, out);
        const seen = out.filter((m) => m.x > v.left && m.x < v.right && m.y > v.top && m.y < v.bottom);
        drops += seen.filter((m) => m.part === 'weather_drop').length / 160;
        blown += seen.filter((m) => m.part.startsWith('weather_leaf')).length / 160;
      }
      expect(drops).toBeGreaterThan(22);
      expect(drops).toBeLessThan(40);
      expect(blown).toBeGreaterThan(11);
      expect(blown).toBeLessThan(22);
    }
  });

  it('a star falls to the right and down, and goes', () => {
    const [a, b, c]: Mark[][] = [[], [], []];
    star(0.2, 0, 0, 1, a!);
    star(1.2, 0, 0, 1, b!);
    star(STAR_SECONDS, 0, 0, 1, c!);
    expect(b![0]!.x).toBeGreaterThan(a![0]!.x);
    expect(b![0]!.y).toBeGreaterThan(a![0]!.y);
    expect(c).toEqual([]);
  });

  it('a star keeps off every kid on its way', () => {
    expect(crosses(0, 0, [{ x: 270, y: 180 }])).toBe(true);
    expect(crosses(0, 0, [{ x: 270, y: 500 }, { x: 270, y: -60 }, { x: 900, y: 300 }])).toBe(false);
  });
});
