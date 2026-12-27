import { describe, expect, it } from 'vitest';
import type { Candidate, Rect } from './nameplates';
import { BUBBLE, layoutBubbles, wishIcon } from './wishBubbles';

// Wishes on the map (D-130): where a bubble may stand.
const band: Rect = { left: 0, top: 80, right: 412, bottom: 780 };
const kid = (id: number, x: number, y: number, held = false): Candidate => ({ id, name: '', feet: { x, y }, box: { left: x - 30, top: y - 60, right: x + 30, bottom: y + 4 }, held });
const place = (kids: Candidate[], wishing: number[], exclusions: Rect[] = [], finger: { x: number; y: number } | null = null) => layoutBubbles(kids, new Set(wishing), band, exclusions, finger);
const hits = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe('wish bubbles on the map (D-130)', () => {
  it('stands over the middle of its kid, clear of it, and only over a kid with a wish', () => {
    const at = place([kid(1, 200, 400), kid(2, 320, 400)], [1]);
    expect([...at.keys()]).toEqual([1]);
    expect(at.get(1)).toEqual({ left: 200 - BUBBLE.width / 2, right: 200 + BUBBLE.width / 2, bottom: 340 - BUBBLE.gap, top: 340 - BUBBLE.gap - BUBBLE.height, lift: 0 });
  });

  it('never covers another kid: it stands a little higher, or is left out', () => {
    const me = kid(1, 200, 400);
    // The top of one beside it is in the way: over that it is free.
    const beside = { ...kid(2, 235, 410), box: { left: 205, top: 331, right: 265, bottom: 414 } };
    const at = place([me, beside], [1]).get(1)!;
    expect(at.lift).toBeGreaterThan(0);
    expect(hits(at, beside.box)).toBe(false);
    // One right behind it: nowhere to go.
    expect(place([me, { ...kid(3, 200, 335), box: { left: 120, top: 270, right: 280, bottom: 339 } }], [1]).size).toBe(0);
  });

  it('keeps the height it has while that is free, so it does not hop as others walk by', () => {
    const me = kid(1, 200, 400);
    expect(layoutBubbles([me], new Set([1]), band, [], null, new Map([[1, 12]])).get(1)!.lift).toBe(12);
    const over = { left: 150, top: 270, right: 250, bottom: 284 };
    expect(layoutBubbles([me], new Set([1]), band, [over], null, new Map([[1, 12]])).get(1)!.lift).toBe(0);
  });

  it('keeps inside the map’s band, off signs, the finger and other bubbles', () => {
    expect(place([kid(1, 200, 160)], [1]).size).toBe(0);
    const sign = { left: 150, top: 280, right: 250, bottom: 330 };
    expect(place([kid(1, 200, 400)], [1], [sign]).size).toBe(0);
    expect(place([kid(1, 200, 400)], [1], [], { x: 200, y: 310 }).size).toBe(0);
    const two = [...place([kid(1, 200, 400), kid(2, 230, 401)], [1, 2]).values()];
    if (two.length === 2) expect(hits(two[0]!, two[1]!)).toBe(false);
  });

  it('waits while its kid is held', () => {
    expect(place([kid(1, 200, 400, true)], [1]).size).toBe(0);
  });

  it('shows what is wished for', () => {
    expect([wishIcon({ kind: 'food', food: 'soup' }), wishIcon({ kind: 'seat', site: 'swing' }), wishIcon({ kind: 'friend', type: 'snow' }), wishIcon({ kind: 'name' })]).toEqual(['icon_food_soup', 'icon_swing', 'icon_friend', 'icon_name']);
  });
});
