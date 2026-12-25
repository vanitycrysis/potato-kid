import { describe, expect, it } from 'vitest';
import { createRng } from './rng';
import { DrawnPositions, intersects, type Point, rectAt } from './space';
import type { Kid, Obstacle } from './world';
import { addKid, createWorld, defaultBox } from './world';

/** One frame on fresh memory, with `prev` as the interpolated positions. */
const resolveDrawn = (kids: Kid[], prev: Map<number, Point>, fixed: Map<number, Point>, obstacles: Obstacle[] = []) => new DrawnPositions().resolve(kids, prev, 0, fixed, obstacles);

describe('DrawnPositions (render-time separation, D-043)', () => {
  it('draws kids whose interpolated boxes would overlap at their non-overlapping sim positions', () => {
    const world = createWorld({ minX: 0, minY: 0, maxX: 2000, maxY: 2000 });
    const a = addKid(world, 'plain', 500, 500, createRng(1), 0, defaultBox(60));
    const b = addKid(world, 'fire', 620, 500, createRng(2), 0, defaultBox(60)); // touching, not overlapping
    // Mid-step, both were interpolated toward each other by 4 units.
    const interp = new Map([
      [a.id, { x: 504, y: 500 }],
      [b.id, { x: 616, y: 500 }],
    ]);
    const out = resolveDrawn(world.kids, interp, new Map());
    expect(out.get(a.id)).toEqual({ x: 500, y: 500 });
    expect(out.get(b.id)).toEqual({ x: 620, y: 500 });
    expect(intersects(rectAt(a.box, 500, 500), rectAt(b.box, 620, 500))).toBe(false);
  });

  it('keeps interpolated positions that do not overlap, and fixed (pending-drop) positions as given', () => {
    const world = createWorld({ minX: 0, minY: 0, maxX: 2000, maxY: 2000 });
    const a = addKid(world, 'plain', 300, 300, createRng(1), 0, defaultBox(60));
    const b = addKid(world, 'fire', 900, 900, createRng(2), 0, defaultBox(60));
    const interp = new Map([[a.id, { x: 302, y: 300 }]]);
    const fixed = new Map([[b.id, { x: 880, y: 900 }]]);
    const out = resolveDrawn(world.kids, interp, fixed);
    expect(out.get(a.id)).toEqual({ x: 302, y: 300 });
    expect(out.get(b.id)).toEqual({ x: 880, y: 900 });
  });

  it('draws a just-released kid (still held in the sim) at its pending drop position', () => {
    const world = createWorld({ minX: 0, minY: 0, maxX: 2000, maxY: 2000 });
    const k = addKid(world, 'plain', 300, 300, createRng(1), 0, defaultBox(60));
    k.held = true; // released, but the drop command hasn't been applied yet
    const out = resolveDrawn(world.kids, new Map(), new Map([[k.id, { x: 1200, y: 900 }]]));
    expect(out.get(k.id)).toEqual({ x: 1200, y: 900 });
  });

  it('never draws an interpolated kid inside a scenery reserve', () => {
    const obstacle = { box: { minX: 700, minY: 700, maxX: 800, maxY: 800 }, circle: { x: 750, y: 800, r: 40 } };
    const world = createWorld({ minX: 0, minY: 0, maxX: 2000, maxY: 2000 }, [obstacle]);
    const k = addKid(world, 'plain', 600, 640, createRng(1), 0, defaultBox(40));
    // Its interpolated midpoint would cut into the obstacle box.
    const out = resolveDrawn(world.kids, new Map([[k.id, { x: 670, y: 690 }]]), new Map(), [obstacle]);
    expect(out.get(k.id)).toEqual({ x: 600, y: 640 });
  });

  it('interpolates by alpha, and keeps the same points from frame to frame (FRAME-ALLOC)', () => {
    const world = createWorld({ minX: 0, minY: 0, maxX: 2000, maxY: 2000 });
    const a = addKid(world, 'plain', 300, 300, createRng(1), 0, defaultBox(60));
    const b = addKid(world, 'fire', 900, 900, createRng(2), 0, defaultBox(60));
    const drawn = new DrawnPositions();
    const prev = new Map([[a.id, { x: 290, y: 300 }]]);
    const out = drawn.resolve(world.kids, prev, 0.25, new Map());
    const point = out.get(a.id)!;
    expect(point).toEqual({ x: 292.5, y: 300 });
    drawn.resolve(world.kids, prev, 0.5, new Map());
    expect(out.get(a.id)).toBe(point);
    expect(point).toEqual({ x: 295, y: 300 });
    expect(prev.get(a.id)).toEqual({ x: 290, y: 300 });
    // Nothing of a frame carries into the next: a kid snapped or fixed once moves freely again.
    drawn.resolve(world.kids, prev, 0, new Map([[a.id, { x: 500, y: 500 }]]));
    expect(point).toEqual({ x: 500, y: 500 });
    drawn.resolve(world.kids, prev, 0, new Map());
    expect(point).toEqual({ x: 290, y: 300 });
    // A held kid and one that is gone are not drawn here.
    a.held = true;
    drawn.resolve(world.kids, prev, 0, new Map());
    expect([...out.keys()]).toEqual([b.id]);
    a.held = false;
    drawn.resolve([a], prev, 0, new Map());
    expect([...out.keys()]).toEqual([a.id]);
  });
});

describe('findFreeSpot cost', () => {
  it('gives up quickly when a small allowed area is full (no per-frame freeze)', async () => {
    const { findFreeSpot } = await import('./space');
    const world = createWorld({ minX: 0, minY: 0, maxX: 2160, maxY: 3840 });
    // A row of kids fills a 200-unit-tall band completely.
    for (let x = 60; x < 2160; x += 120) addKid(world, 'plain', x, 1000, createRng(x), 0, defaultBox(60));
    const limit = { minX: 0, minY: 990, maxX: 2160, maxY: 1010 };
    // Counted, not timed: a busy computer must not fail it. Each spot tried walks the kids once.
    let tried = 0;
    const kids = world.kids;
    kids[Symbol.iterator] = () => {
      tried++;
      return kids.values();
    };
    expect(findFreeSpot(world, defaultBox(60), 1000, 1000, undefined, limit)).toBeNull();
    expect(tried).toBeGreaterThan(8);
    // Searching past the allowed area would try about 45,000.
    expect(tried).toBeLessThan(25_000);
  });
});

