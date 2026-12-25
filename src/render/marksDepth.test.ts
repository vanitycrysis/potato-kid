import { describe, expect, it } from 'vitest';
import { marksDepth } from './marksDepth';

const at = (x: number, y: number, zIndex = y) => ({ x, y, zIndex });

describe('how deep a sleeper\'s marks are drawn', () => {
  const sleeper = at(1300, 3300);

  it('just behind the kid itself when nobody stands close behind it', () => {
    const depth = marksDepth(sleeper, [sleeper, at(1300, 3400), at(1300, 2800), at(1900, 3200)], 300);
    expect(depth).toBeLessThan(3300);
    expect(depth).toBeGreaterThan(3299);
  });

  it('under every kid close behind it, so no z crosses a face (Codex review, PR #153)', () => {
    const near = at(1314, 3143);
    const nearer = at(1240, 3180);
    const depth = marksDepth(sleeper, [near, sleeper, nearer], 300);
    expect(depth).toBeLessThan(near.zIndex);
    // Not further than it must: scenery behind that kid stays behind the marks.
    expect(depth).toBeGreaterThan(near.zIndex - 1);
  });

  it('goes by the depth a kid is drawn at, as in a decoration\'s slot', () => {
    expect(marksDepth(sleeper, [at(1300, 3200, 3150)], 300)).toBeLessThan(3150);
  });

  it('a held kid behind it floats over everything already', () => {
    expect(marksDepth(sleeper, [at(1300, 3200, 1e6)], 300)).toBeCloseTo(3300, 1);
  });
});
