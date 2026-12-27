import { describe, expect, it } from 'vitest';
import { along, gait, wayThrough } from './visitorView';

describe('how a visitor gets about (D-130)', () => {
  it('sets off and stops gently, and never goes back', () => {
    for (const way of [3.6, 6]) {
      expect([along(0, way), along(way, way), along(way + 9, way)]).toEqual([0, 1, 1]);
      let [last, fastest] = [0, 0];
      for (let t = 1 / 60; t <= way; t += 1 / 60) {
        const at = along(t, way);
        expect(at).toBeGreaterThanOrEqual(last);
        fastest = Math.max(fastest, at - last);
        last = at;
      }
      expect(along(1 / 60, way)).toBeLessThan(fastest / 10);
    }
  });

  it('steps with one foot and then the other, hops off both, and a snail glides', () => {
    const poses = (who: string, each: number) => [0.6, 1.6, 2.6].map((n) => gait(who, n * each).pose);
    expect(poses('pip', 0.3)).toEqual(['step_a', 'step_b', 'step_a']);
    expect(poses('moss', 0.46)).toEqual(['step_b', 'step_b', 'step_b']);
    expect(gait('moss', 0.1)).toMatchObject({ pose: 'step_a', lift: 0 });
    for (let t = 0; t < 5; t += 0.05) {
      expect(gait('folio', t)).toEqual({ pose: 'rest', lift: 0, lean: 0 });
      for (const who of ['pip', 'dell', 'moss', 'dot']) expect(gait(who, t).lift).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it('goes through every point of its path at an even pace', () => {
    const points = [[0, 0], [100, 200], [100, 400]] as const;
    const way = wayThrough(points);
    const [first, last] = [way[0]!, way[way.length - 1]!];
    expect([first.x, first.y]).toEqual([0, 0]);
    expect(Math.hypot(last.x - 100, last.y - 400)).toBeLessThan(0.01);
    for (const [x, y] of points) expect(Math.min(...way.map((p) => Math.hypot(p.x - x, p.y - y)))).toBeLessThan(5);
    const steps = way.slice(1).map((p, i) => Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y));
    expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.1);
  });
});
