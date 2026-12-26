import { describe, expect, it } from 'vitest';
import { arriving, leaving, Lodger, Visitor, type Bird, type View } from './birds';
import { robin } from './robin/motion';

const view: View = { left: 1900, right: 2900, top: 2300, bottom: 4300 };
const PLACE = { x: 2380, y: 3391 };
const FRAME = 1 / 60;

function run(v: Visitor, seconds: number, kids: { x: number; y: number }[] = [], each?: (b: Bird | null, t: number) => void, w = view): void {
  for (let t = 0; t < seconds; t += FRAME) {
    const bird = v.update(FRAME, w, kids, false);
    each?.(bird, t);
  }
}

describe('the robins of Applebrook (D-128)', () => {
  it('fly on at the same speed beyond the drawn way in and out: no jump, no stop', () => {
    let last = arriving(-1.5);
    for (let t = -1.5 + FRAME; t < 2.56; t += FRAME) {
      const p = arriving(t);
      expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(9);
      if (t < 0.4) expect(p.x).toBeLessThan(last.x);
      last = p;
    }
    last = leaving(1.68);
    for (let t = 1.68 + FRAME; t < 7; t += FRAME) {
      const p = leaving(t);
      expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(9);
      if (t > 3) expect(p.x).toBeLessThan(last.x);
      last = p;
    }
  });

  it('a kid that comes near sends it off, past the edge of the screen; it is back when nobody is there', () => {
    const v = new Visitor('birds-bath', PLACE);
    run(v, 1);
    expect(v.doing).toBe('there');
    let last: Bird | null = null;
    run(v, 6, [{ x: PLACE.x + 60, y: PLACE.y + 80 }], (b) => {
      if (b && last) expect(Math.hypot(b.x - last.x, b.y - last.y)).toBeLessThan(12);
      last = b ?? last;
    });
    expect(v.doing).toBe('away');
    expect(PLACE.x + last!.x).toBeLessThan(view.left - 60);
    // It stays away as long as someone is there.
    run(v, 30, [{ x: PLACE.x + 60, y: PLACE.y + 80 }]);
    expect(v.doing).toBe('away');
    let first: Bird | null = null;
    run(v, 0.2, [], (b) => (first ??= b));
    expect(v.doing).toBe('in');
    expect(PLACE.x + first!.x).toBeGreaterThan(view.right + 60);
    run(v, 6);
    expect(v.doing).toBe('there');
  });

  it('each comes in from past the edge of the screen, however far out that is (Codex review, #168)', () => {
    for (const w of [view, { left: 1300, right: 3460, top: 1100, bottom: 5700 }]) {
      for (const [scene, i] of [['birds-bath', 0], ['birds-grass', 0], ['birds-grass', 1]] as const) {
        const v = new Visitor(scene, PLACE, i);
        run(v, 6, [{ x: PLACE.x, y: PLACE.y - 20 }], undefined, w);
        expect(v.doing).toBe('away');
        let first: Bird | null = null;
        run(v, 25, [], (b) => (first ??= b), w);
        const x = PLACE.x + first!.x;
        expect(Math.min(Math.abs(x - w.left + 90), Math.abs(x - w.right - 90)), `${scene} ${i}`).toBeLessThan(12);
      }
    }
  });

  it('lands where its loop begins, for each of the three places', () => {
    for (const [scene, i] of [['birds-bath', 0], ['birds-grass', 0], ['birds-grass', 1]] as const) {
      const v = new Visitor(scene, PLACE, i);
      run(v, 40, [PLACE]);
      expect(v.doing).toBe('away');
      let last: Bird | null = null;
      let landed = false;
      for (let t = 0; t < 12 && !landed; t += FRAME) {
        const b = v.update(FRAME, view, [], false);
        if (v.doing === 'there') {
          landed = true;
          expect(Math.hypot(b!.x - last!.x, b!.y - last!.y)).toBeLessThan(2);
          expect(!!b!.flip).toBe(!!last!.flip);
        }
        last = b;
      }
      expect(landed).toBe(true);
    }
  });

  it('where nobody looks it is simply there, or gone', () => {
    const v = new Visitor('birds-bath', PLACE);
    const far = { left: 0, right: 900, top: 0, bottom: 1200 };
    run(v, 1, [PLACE], undefined, far);
    expect(v.doing).toBe('away');
    run(v, 20, [], undefined, far);
    expect(v.doing).toBe('there');
  });

  it('after its loops it is off by itself, from where it stands', () => {
    const v = new Visitor('birds-bath', PLACE, 0, 2);
    let last: Bird | null = null;
    run(v, 15, [], (b) => {
      if (b && last) expect(Math.hypot(b.x - last.x, b.y - last.y)).toBeLessThan(12);
      last = b ?? last;
    });
    expect(v.doing).toBe('out');
  });

  it('reduced motion: it stands still, and is not there while a kid is', () => {
    const v = new Visitor('birds-bath', PLACE);
    expect(v.update(FRAME, view, [], true)).toEqual(robin('birds-bath', 0));
    expect(v.update(FRAME, view, [], true)).toEqual(robin('birds-bath', 0));
    expect(v.update(FRAME, view, [PLACE], true)).toBeNull();
    expect(new Lodger(PLACE).update(FRAME, true)).toBeNull();
  });

  it('the one in the birdhouse comes out, goes back in, and stays inside a while', () => {
    const l = new Lodger({ x: 1664, y: 1125 });
    let [out, inside] = [0, 0];
    for (let t = 0; t < 60; t += FRAME) if (l.update(FRAME, false)) out += FRAME;
      else inside += FRAME;
    expect(out).toBeGreaterThan(15);
    expect(inside).toBeGreaterThan(20);
  });
});
