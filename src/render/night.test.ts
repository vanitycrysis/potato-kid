import { describe, expect, it } from 'vitest';
import { glowOver, paneOver } from './night';

describe('a lit window at night (D-126)', () => {
  const lamp = { x: 1000, y: 900, pane: { across: 14, up: 14, part: 'pane', r: 22 }, glow: { across: 90, up: 90 }, ground: 1000 };
  const kid = (x: number, y: number) => ({ x, y, faceX: x, faceY: y - 60 });

  it('goes out for a kid that walks before it, and stays lit beside one', () => {
    expect(paneOver(lamp, kid(1000, 1020))).toBe(true);
    expect(paneOver(lamp, kid(1060, 1040))).toBe(true);
    expect(paneOver(lamp, kid(1120, 1020))).toBe(false);
    expect(paneOver(lamp, kid(1000, 1200))).toBe(false);
  });

  it('goes out over the face of a kid behind the house, not over its feet', () => {
    expect(paneOver(lamp, kid(1000, 965))).toBe(true);
    expect(paneOver(lamp, kid(1000, 905))).toBe(false);
  });

  it('its light on the wall goes out over a face behind the house, and only there', () => {
    expect(glowOver(lamp, kid(1100, 960))).toBe(true);
    expect(paneOver(lamp, kid(1100, 960))).toBe(false);
    expect(glowOver(lamp, kid(1150, 960))).toBe(false);
    expect(glowOver(lamp, kid(1100, 1020))).toBe(false);
  });

  it('a glow without a pane is never put out', () => {
    expect(paneOver({ ...lamp, pane: null }, kid(1000, 1020))).toBe(false);
  });
});
