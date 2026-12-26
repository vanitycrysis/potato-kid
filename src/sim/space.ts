import { type Bounds, type Box, type Kid, type Obstacle, type World } from './world';

// No-overlap rules (D-039, D-043): every grounded kid occupies its lifetime silhouette
// box, and no two boxes ever intersect. Scenery stops only a kid's feet (D-125): its obstacles
// are what each thing covers on the ground. Held kids are lifted and take no part.

/** Boxes closer than this are treated as overlapping (absorbs float error). */
export const EPS = 1e-6;
const MAX_ITERATIONS = 12;

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function rectAt(box: Box, x: number, y: number): Rect {
  return { minX: x + box.left, minY: y + box.top, maxX: x + box.right, maxY: y + box.bottom };
}

export function kidRect(k: Kid): Rect {
  return rectAt(k.box, k.x, k.y);
}

/**
 * Signed gaps between two rects on each axis: positive = separated by that much,
 * negative = overlapping by that much. They intersect iff both are negative.
 */
export function gaps(a: Rect, b: Rect): { dx: number; dy: number } {
  return { dx: Math.max(a.minX - b.maxX, b.minX - a.maxX), dy: Math.max(a.minY - b.maxY, b.minY - a.maxY) };
}

export function intersects(a: Rect, b: Rect): boolean {
  // `gaps` written out: this runs for every pair of kids, every step and every frame.
  return Math.max(a.minX - b.maxX, b.minX - a.maxX) < -EPS && Math.max(a.minY - b.maxY, b.minY - a.maxY) < -EPS;
}

/**
 * Touching (D-043): the gap is at most `slack` on one axis while the intervals overlap
 * on the other. Exact corner contact counts (deterministic tolerance EPS).
 */
export function touching(a: Rect, b: Rect, slack: number): boolean {
  const { dx, dy } = gaps(a, b);
  if (dx < -EPS && dy < -EPS) return true; // overlapping (e.g. a fresh drop) also touches
  return (dx <= slack + EPS && dy <= EPS) || (dy <= slack + EPS && dx <= EPS);
}

/** The strip of ground a kid stands on, about its ground point: half its width, and its depth behind it. */
export const FOOT = { half: 42, depth: 44 };

/** The same strip as a box about the ground point. */
const FEET: Box = { left: -FOOT.half, top: -FOOT.depth, right: FOOT.half, bottom: 0 };

/** Whether a kid with its ground point at (x, y) would stand in `o`. */
export function standsIn(o: Obstacle, x: number, y: number): boolean {
  const b = o.box;
  return x + FOOT.half > b.minX + EPS && x - FOOT.half < b.maxX - EPS && y > b.minY + EPS && y - FOOT.depth < b.maxY - EPS;
}

/**
 * The obstacles near a place. A map has hundreds, asked about for every walking kid each step and
 * for every candidate of a free spot, so each list is sorted once into cells. A list may grow or
 * shrink (a field is bought): it is sorted again when its length or its last one changes.
 */
const CELL = 256;
interface Cells {
  n: number;
  last: Obstacle | undefined;
  at: Map<number, Obstacle[]>;
}
const cellsOf = new WeakMap<readonly Obstacle[], Cells>();
const cellKey = (cx: number, cy: number) => cx * 4096 + cy;
const NONE: readonly Obstacle[] = [];

function cells(list: readonly Obstacle[]): Cells {
  const known = cellsOf.get(list);
  if (known && known.n === list.length && known.last === list[list.length - 1]) return known;
  const at = new Map<number, Obstacle[]>();
  for (const o of list) {
    // Filed under every cell a kid's ground point can be in while its feet are in the obstacle.
    const [x0, x1] = [Math.floor((o.box.minX - FOOT.half) / CELL), Math.floor((o.box.maxX + FOOT.half) / CELL)];
    const [y0, y1] = [Math.floor(o.box.minY / CELL), Math.floor((o.box.maxY + FOOT.depth) / CELL)];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const here = at.get(cellKey(cx, cy));
        if (here) here.push(o);
        else at.set(cellKey(cx, cy), [o]);
      }
    }
  }
  const made = { n: list.length, last: list[list.length - 1], at };
  cellsOf.set(list, made);
  return made;
}

/** Whether a kid with its ground point at (x, y) would stand in any of `obstacles`. */
export function standsInAny(obstacles: readonly Obstacle[], x: number, y: number): boolean {
  const near = cells(obstacles).at.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL))) ?? NONE;
  for (const o of near) if (standsIn(o, x, y)) return true;
  return false;
}

/** True if a box at (x, y) is inside the world and touches no grounded kid (except `ignore`) or scenery. */
export function isFree(world: World, box: Box, x: number, y: number, ignore?: number): boolean {
  const r = rectAt(box, x, y);
  const b = world.bounds;
  if (r.minX < b.minX - EPS || r.minY < b.minY - EPS || r.maxX > b.maxX + EPS || r.maxY > b.maxY + EPS) return false;
  if (standsInAny(world.obstacles, x, y)) return false;
  for (const k of world.kids) {
    if (k.held || k.id === ignore) continue;
    if (intersects(r, kidRect(k))) return false;
  }
  return true;
}

export function blockedByScenery(world: World, x: number, y: number): boolean {
  return standsInAny(world.obstacles, x, y);
}

/** Ground-point bounds that keep the whole box inside the world. */
export function innerBounds(b: Bounds, box: Box): Bounds {
  return { minX: b.minX - box.left, minY: b.minY - box.top, maxX: b.maxX - box.right, maxY: b.maxY - box.bottom };
}

/**
 * Nearest free spot to (x, y) for `box`. Candidates are the start itself, the exact
 * flush positions against every nearby kid/scenery box (so a kid dropped onto another
 * lands touching it, which is what lets a drop onto a recipe partner fuse), and rings
 * at fixed angles. The nearest free candidate wins; ties keep the first, so the result
 * is deterministic. Null when there is no room nearby.
 */
export function findFreeSpot(
  world: World,
  box: Box,
  x: number,
  y: number,
  ignore?: number,
  /** Optional extra limit on the ground point, e.g. the visible play area for a held preview. */
  limit?: Bounds,
): { x: number; y: number } | null {
  let ib = innerBounds(world.bounds, box);
  if (limit) {
    const cut = { minX: Math.max(ib.minX, limit.minX), minY: Math.max(ib.minY, limit.minY), maxX: Math.min(ib.maxX, limit.maxX), maxY: Math.min(ib.maxY, limit.maxY) };
    if (cut.minX <= cut.maxX && cut.minY <= cut.maxY) ib = cut;
  }
  const clampX = (v: number) => Math.min(ib.maxX, Math.max(ib.minX, v));
  const clampY = (v: number) => Math.min(ib.maxY, Math.max(ib.minY, v));
  const sx = clampX(x);
  const sy = clampY(y);
  if (isFree(world, box, sx, sy, ignore)) return { x: sx, y: sy };

  const best = { x: 0, y: 0, d: Infinity };
  const consider = (px: number, py: number) => {
    const cx = clampX(px);
    const cy = clampY(py);
    const d = Math.hypot(cx - sx, cy - sy);
    if (d >= best.d - EPS) return;
    if (isFree(world, box, cx, cy, ignore)) {
      best.x = cx;
      best.y = cy;
      best.d = d;
    }
  };

  // Flush placements against every box within reach (pass 1, exact touching spots).
  const reach = 4 * Math.max(box.right - box.left, box.bottom - box.top);
  // Beside a kid, the boxes touch; beside scenery, the feet do.
  const around = (r: Rect, b: Box) => {
    if (r.maxX < sx - reach || r.minX > sx + reach || r.maxY < sy - reach || r.minY > sy + reach) return;
    const left = r.minX - b.right;
    const right = r.maxX - b.left;
    const up = r.minY - b.bottom;
    const down = r.maxY - b.top;
    consider(left, sy);
    consider(right, sy);
    consider(sx, up);
    consider(sx, down);
    consider(left, up);
    consider(right, up);
    consider(left, down);
    consider(right, down);
  };
  for (const k of world.kids) if (!k.held && k.id !== ignore) around(kidRect(k), box);
  for (const o of world.obstacles) around(o.box, FEET);
  // Rings (pass 2), for crowds where every flush spot is blocked by a third kid.
  const step = Math.max(8, Math.min(box.right - box.left, box.bottom - box.top) / 4);
  // Never search beyond the allowed area itself: rings past its diagonal can only clamp
  // back onto points already tried. Without this, a full small area (e.g. a held preview
  // limited to the visible band) scanned ~45k spots every frame and froze slow devices.
  const reach2 = Math.hypot(ib.maxX - ib.minX, ib.maxY - ib.minY) + step;
  for (let ring = 1; ring <= 120; ring++) {
    const dist = ring * step;
    if (dist > best.d + step || dist > reach2) break;
    const n = Math.max(8, Math.ceil((2 * Math.PI * dist) / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      consider(sx + Math.cos(a) * dist, sy + Math.sin(a) * dist);
    }
  }
  return Number.isFinite(best.d) ? { x: best.x, y: best.y } : null;
}

/**
 * Pushes intersecting grounded kids apart along the axis of least penetration (each
 * moves half), visiting pairs in id order so the result is deterministic. A pushed kid
 * turns away. Kids left inside scenery or still overlapping relocate to a free spot.
 */
export function separate(world: World): void {
  const grounded = world.kids.filter((k) => !k.held).sort((p, q) => p.id - q.id);
  // A kid inside its decoration (D-090) stays put: the other one moves the whole way.
  const fixed = (k: Kid) => k.activity.kind === 'visit' && k.activity.phase !== 'approach';
  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    let moved = false;
    for (let i = 0; i < grounded.length; i++) {
      const a = grounded[i]!;
      for (let j = i + 1; j < grounded.length; j++) {
        const c = grounded[j]!;
        const ra = kidRect(a);
        const rc = kidRect(c);
        const { dx, dy } = gaps(ra, rc);
        if (!(dx < -EPS && dy < -EPS)) continue;
        if (fixed(a) && fixed(c)) continue;
        // Shares of the push: half each, or all of it for the one that can move.
        const ka = fixed(a) ? 0 : fixed(c) ? 2 : 1;
        const kc = 2 - ka;
        // Direction: from a's box centre towards c's; exact ties break on ids (a is lower).
        const cax = (ra.minX + ra.maxX) / 2;
        const ccx = (rc.minX + rc.maxX) / 2;
        const cay = (ra.minY + ra.maxY) / 2;
        const ccy = (rc.minY + rc.maxY) / 2;
        if (-dx <= -dy) {
          const s = ccx > cax || (ccx === cax && c.id > a.id) ? 1 : -1;
          const push = -dx / 2 + EPS;
          a.x -= s * push * ka;
          c.x += s * push * kc;
          a.heading = s > 0 ? Math.PI : 0;
          c.heading = s > 0 ? 0 : Math.PI;
        } else {
          const s = ccy > cay || (ccy === cay && c.id > a.id) ? 1 : -1;
          const push = -dy / 2 + EPS;
          a.y -= s * push * ka;
          c.y += s * push * kc;
          a.heading = s > 0 ? -Math.PI / 2 : Math.PI / 2;
          c.heading = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        clampKid(world.bounds, a);
        clampKid(world.bounds, c);
        moved = true;
      }
    }
    if (!moved) break;
  }
  // Anyone still overlapping (crowded against a wall) or pushed into scenery moves to
  // the nearest free spot. If there is none, it stays (only possible in a full world).
  for (const k of grounded) {
    if (fixed(k) || isFree(world, k.box, k.x, k.y, k.id)) continue;
    const p = findFreeSpot(world, k.box, k.x, k.y, k.id);
    if (p) {
      k.x = p.x;
      k.y = p.y;
    }
  }
}

function clampKid(b: Bounds, k: Kid): void {
  const ib = innerBounds(b, k.box);
  k.x = Math.min(ib.maxX, Math.max(ib.minX, k.x));
  k.y = Math.min(ib.maxY, Math.max(ib.minY, k.y));
}

export interface Point {
  x: number;
  y: number;
}

/** Sets `id`'s point in `map`, reusing the point it has. The map owns its points: never keep one. */
export function setPoint(map: Map<number, Point>, id: number, x: number, y: number): void {
  const p = map.get(id);
  if (!p) {
    map.set(id, { x, y });
    return;
  }
  p.x = x;
  p.y = y;
}

/**
 * Render-time separation (D-043): positions to draw this frame. Interpolating two kids
 * independently can briefly overlap their boxes when collision changed the separating
 * axis (Codex review, PR #14). Any interpolated kid that would overlap another drawn kid
 * is drawn at its sim position instead; sim positions never overlap each other, so this
 * always settles.
 *
 * It runs every frame, so it keeps its working memory (FRAME-ALLOC): a frame allocates only
 * for a kid it hasn't drawn before.
 */
export class DrawnPositions {
  /** Where each kid is drawn, by id. The points change in place: copy one to keep it. */
  readonly at = new Map<number, Point>();
  private readonly grounded: Kid[] = [];
  private readonly rects: Rect[] = [];
  /** Kids that stay where they are: `fixed`, or already back at their sim position. */
  private readonly settled: boolean[] = [];

  /**
   * Each kid `alpha` of the way from `prev` (where it was a step ago; none: where it is now) to
   * its sim position. `fixed` kids (pending drops) keep their given position. A held kid has none.
   */
  resolve(kids: readonly Kid[], prev: ReadonlyMap<number, Point>, alpha: number, fixed: ReadonlyMap<number, Point>, obstacles: readonly Obstacle[] = []): ReadonlyMap<number, Point> {
    const { at, grounded, rects, settled } = this;
    let n = 0;
    for (const k of kids) {
      const given = fixed.get(k.id);
      // A just-released kid is still `held` in the sim until its drop is applied, but it has a
      // fixed pending position and must be drawn there (Codex review, PR #14: no snap-back).
      if (k.held && !given) continue;
      const from = prev.get(k.id) ?? k;
      grounded[n] = k;
      rects[n] ??= { minX: 0, minY: 0, maxX: 0, maxY: 0 };
      settled[n] = !!given;
      if (given) this.place(n, given.x, given.y);
      else this.place(n, from.x + (k.x - from.x) * alpha, from.y + (k.y - from.y) * alpha);
      n++;
    }
    grounded.length = n;
    if (at.size > n) this.forgetOthers();
    // Interpolating between two legal positions can cut across a corner of scenery
    // (Codex review, PR #14): such a kid is drawn at its (legal) sim position.
    for (let i = 0; i < n; i++) {
      if (settled[i]) continue;
      const p = at.get(grounded[i]!.id)!;
      if (standsInAny(obstacles, p.x, p.y)) this.snap(i);
    }
    for (let pass = 0; pass <= n; pass++) {
      let changed = false;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (settled[i] && settled[j]) continue;
          if (!intersects(rects[i]!, rects[j]!)) continue;
          if (!settled[i]) this.snap(i);
          if (!settled[j]) this.snap(j);
          changed = true;
        }
      }
      if (!changed) break;
    }
    return at;
  }

  private place(i: number, x: number, y: number): void {
    const k = this.grounded[i]!;
    setPoint(this.at, k.id, x, y);
    const r = this.rects[i]!;
    r.minX = x + k.box.left;
    r.minY = y + k.box.top;
    r.maxX = x + k.box.right;
    r.maxY = y + k.box.bottom;
  }

  private snap(i: number): void {
    const k = this.grounded[i]!;
    this.place(i, k.x, k.y);
    this.settled[i] = true;
  }

  /** Drops kids that are gone, or held now. */
  private forgetOthers(): void {
    for (const id of this.at.keys()) if (!this.grounded.some((k) => k.id === id)) this.at.delete(id);
  }
}
