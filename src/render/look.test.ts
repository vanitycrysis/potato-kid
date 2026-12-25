import { describe, expect, it } from 'vitest';
import { heldLook } from './look';

describe('heldLook', () => {
  it('adds a glance to the clip\'s offset where the body sets no limit', () => {
    expect(heldLook([-5, -3], -5, undefined, [0, 0])).toEqual([-10, -3]);
  });

  it('stops at the limit to the left and up, and nowhere else', () => {
    expect(heldLook([-5, -3], 0, [-2, -1], [0, 0])).toEqual([-2, -1]);
    expect(heldLook([0, 0], -5, [-2, -1], [0, 0])).toEqual([-2, 0]);
    expect(heldLook([5, 4], 0, [-2, -1], [0, 0])).toEqual([5, 4]);
  });
});
