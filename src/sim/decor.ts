import { giveGrace, moveClear, takeGround, type SimContext } from './context';
import type { Command, GameEvent, RejectReason } from './game';
import { standsIn, standsInAny } from './space';
import { heartsFor } from './friendship';
import { visitOf } from './visits';
import type { Obstacle, Point, Site } from './world';

// A garden of the player's own (D-130, ROADMAP step 3): decorations are bought, put where there is
// room, moved and put away; a kind's keepsake comes with its fourth heart. Each that stands keeps its place in the list for good: a kid's visit
// names a decoration by it, so one put away leaves an empty place, which the next one takes.

type Sides = readonly number[];

/** How a decoration stands and is used, about its ground (`MapSeats`). */
export interface DecorShape {
  name: string;
  solid: Sides;
  drop: Sides;
  clip: string;
  seats: readonly (readonly number[])[];
  up: number;
}

export interface PlacedDecor {
  id: string;
  x: number;
  y: number;
}

export interface DecorState {
  /** How many of each the player has, in the garden or put away. */
  owned: Record<string, number>;
  /** By place; null: an empty one. */
  placed: (PlacedDecor | null)[];
  /** What the player last got, placed, moved or put away, newest first: the page shows them in this order. */
  recent: string[];
}

export interface DecorOptions {
  shapes: Readonly<Record<string, DecorShape>>;
  /** Those a new garden has. */
  start: readonly PlacedDecor[];
  /** Ground kept free: plots and fields, bought or not, and the way out of the cottage. */
  reserved: readonly Obstacle[];
}

/**
 * Why a decoration may not stand somewhere: what is there (`Obstacle.what`, another decoration, or
 * else scenery), a seat it would shut (`of`: whose), no way out of its own, or a part of the garden
 * it would close off.
 */
export interface Misfit {
  why: NonNullable<Obstacle['what']> | 'scenery' | 'decoration' | 'seat' | 'exit' | 'way';
  of?: string;
}

export type DecorCommand = Extract<Command, { type: 'placeDecoration' | 'moveDecoration' | 'storeDecoration' | 'holdDecoration' | 'undoDecoration' }>;

/** The keepsake a kind gives with its fourth heart (D-130). */
export const keepsakeOf = (type: string): string => `keepsake_${type}`;
const KEEPSAKE_HEART = 4;

const about = ([l, t, r, b]: Sides, { x, y }: Point) => ({ minX: x + l!, minY: y + t!, maxX: x + r!, maxY: y + b! });

/** A decoration's seats and drop target where it stands. */
export function siteAt(id: string, shape: DecorShape, at: Point): Site {
  return {
    id,
    name: shape.name,
    drop: about(shape.drop, at),
    slots: shape.seats.map(([x, y], i) => {
      const seat = { x: at.x + x!, y: at.y + y! };
      const approach = { x: seat.x, y: at.y + shape.up };
      return { id: i ? 'right' : 'left', ...seat, approach, path: [approach, seat], clip: shape.clip };
    }),
  };
}

/** An empty place: nothing to sit on, and nowhere a drop could hit. */
const nowhere = (): Site => ({ id: '', name: '', drop: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }, slots: [] });

/** World units between the points asked about whether a kid can walk there. */
const STRIDE = 32;
/** Between two decorations' ground. */
const MARGIN = 12;

export class Decor {
  /** The last change, while it can be undone: where it was before (null: put away), and what was paid. Never saved. */
  private last: { site: number; id: string; from: Point | null; paid: number } | null = null;
  /** Where kids can walk without the decoration in hand: asked again and again while it is dragged. */
  private open: { n: number; last: Obstacle | undefined; site: number | null; cells: Set<number> } | null = null;

  constructor(
    private readonly ctx: SimContext,
    private readonly options: DecorOptions,
    /** The game's own list, changed in place: kids, wishes and the drawing read it. */
    private readonly sites: Site[],
    private readonly door: Point,
  ) {}

  /** Sites and solid ground as the state has them: a new game's, or a loaded one's. */
  settle(): void {
    const { world, decor } = this.ctx.state;
    // The art no longer has it: its place is empty, and nobody owns it.
    decor.placed = decor.placed.map((p) => (p && this.options.shapes[p.id] ? p : null));
    for (const id of Object.keys(decor.owned)) if (!this.options.shapes[id]) delete decor.owned[id];
    world.obstacles = world.obstacles.filter((o) => o.site === undefined);
    this.sites.length = 0;
    decor.placed.forEach((p, site) => {
      this.sites.push(p ? siteAt(p.id, this.options.shapes[p.id]!, p) : nowhere());
      if (p) world.obstacles.push(this.ground(p, site));
    });
    decor.recent = decor.recent.filter((id) => this.options.shapes[id]);
    // Hearts filled before their keepsakes were drawn are owed them.
    for (const type of Object.keys(this.ctx.state.friendship)) this.keepsake(type);
  }

  /** A kind's keepsake, once it has the hearts for it: put away, and never a second one. */
  keepsake(type: string): string | null {
    const { decor, friendship } = this.ctx.state;
    const id = keepsakeOf(type);
    if (!this.options.shapes[id] || decor.owned[id] || heartsFor(friendship[type]?.points ?? 0, this.ctx.content.balance.friendship) < KEEPSAKE_HEART) return null;
    decor.owned[id] = 1;
    this.touched(id);
    return id;
  }

  /** One more of a decoration, put away: a visitor's gift. */
  give(id: string): void {
    if (!this.options.shapes[id]) return;
    const { owned } = this.ctx.state.decor;
    owned[id] = (owned[id] ?? 0) + 1;
    this.touched(id);
  }

  /** Whether the last change can still be taken back. */
  get undoable(): boolean {
    return this.last !== null;
  }

  /** How many of these are put away. */
  stored(id: string): number {
    const { owned, placed } = this.ctx.state.decor;
    return (owned[id] ?? 0) - placed.filter((p) => p?.id === id).length;
  }

  /** The place it changed, or null: a refusal changes nothing. */
  apply(c: DecorCommand, events: GameEvent[]): number | null {
    const { state, content } = this.ctx;
    const { decor } = state;
    const reject = (reason: RejectReason): null => {
      events.push({ type: 'rejected', command: c.type, reason });
      return null;
    };
    const done = (site: number, id: string, last: typeof this.last): number => {
      this.last = last;
      this.touched(id);
      return site;
    };
    if (c.type === 'holdDecoration') {
      for (const s of this.sites) delete s.closed;
      const s = c.site === null ? undefined : this.sites[c.site];
      if (!s || c.site === null) return null;
      s.closed = true;
      this.standUp(c.site);
      return c.site;
    }
    if (c.type === 'undoDecoration') return this.undo(reject, events);
    if (c.type === 'placeDecoration') {
      const price = c.buy ? content.balance.decorations.shop[c.id] : 0;
      if (price === undefined || !this.options.shapes[c.id] || !Number.isFinite(c.x) || !Number.isFinite(c.y) || (!c.buy && this.stored(c.id) < 1)) return reject('invalid');
      if (decor.placed.filter(Boolean).length >= content.balance.decorations.mostPlaced) return reject('gardenFull');
      if (state.materials < price) return reject('cost');
      const free = decor.placed.indexOf(null);
      const site = free < 0 ? decor.placed.length : free;
      const at = { id: c.id, x: c.x, y: c.y };
      if (this.misfit(c.id, at) || !takeGround(this.ctx, this.ground(at, site))) return reject('noRoom');
      state.materials -= price;
      if (c.buy) decor.owned[c.id] = (decor.owned[c.id] ?? 0) + 1;
      this.put(site, at);
      events.push({ type: 'decorationPlaced', id: c.id, site, paid: price });
      return done(site, c.id, { site, id: c.id, from: null, paid: price });
    }
    const was = decor.placed[c.site];
    if (!was) return reject('gone');
    if (c.type === 'storeDecoration') {
      this.store(c.site);
      events.push({ type: 'decorationStored', id: was.id, site: c.site });
      return done(c.site, was.id, { site: c.site, id: was.id, from: { x: was.x, y: was.y }, paid: 0 });
    }
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) return reject('invalid');
    if (this.misfit(was.id, c, c.site) || !this.move(c.site, c)) return reject('noRoom');
    events.push({ type: 'decorationMoved', id: was.id, site: c.site });
    return done(c.site, was.id, { site: c.site, id: was.id, from: { x: was.x, y: was.y }, paid: 0 });
  }

  /** Takes the last change back: one bought is paid back, one that moved or was put away stands where it stood. */
  private undo(reject: (reason: RejectReason) => null, events: GameEvent[]): number | null {
    const { last } = this;
    const { state } = this.ctx;
    const { decor } = state;
    if (!last) return reject('gone');
    const { site, id, from, paid } = last;
    const stands = decor.placed[site];
    // Somebody may have come to stand there since (D-130).
    if (from && this.taken(id, from)) return reject('noRoom');
    if (from && stands) {
      if (!this.move(site, from)) return reject('noRoom');
    } else if (from) {
      const at = { id, ...from };
      if (!takeGround(this.ctx, this.ground(at, site))) return reject('noRoom');
      this.put(site, at);
    } else {
      this.store(site);
      state.materials += paid;
      if (paid > 0) decor.owned[id] = decor.owned[id]! - 1;
      if (!decor.owned[id]) delete decor.owned[id];
    }
    this.last = null;
    if (!decor.owned[id]) decor.recent = decor.recent.filter((r) => r !== id);
    events.push({ type: 'decorationUndone', id, site });
    return site;
  }

  /** Whether a visitor stands where this would go back to. */
  private taken(id: string, at: Point): boolean {
    const b = about(this.options.shapes[id]!.solid, at);
    return this.ctx.state.world.obstacles.some((o) => o.what === 'visitor' && b.minX < o.box.maxX && b.maxX > o.box.minX && b.minY < o.box.maxY && b.maxY > o.box.minY);
  }

  private store(site: number): void {
    this.lift(site);
    this.put(site, null);
    this.standUp(site);
  }

  /** Whether everybody there could step aside: if not, it stays where it stood. */
  private move(site: number, to: Point): boolean {
    const at = { id: this.ctx.state.decor.placed[site]!.id, x: to.x, y: to.y };
    const old = this.lift(site)!;
    if (!takeGround(this.ctx, this.ground(at, site))) {
      this.ctx.state.world.obstacles.push(old);
      return false;
    }
    this.put(site, at);
    this.standUp(site);
    return true;
  }

  private touched(id: string): void {
    const { decor } = this.ctx.state;
    decor.recent = [id, ...decor.recent.filter((r) => r !== id)];
  }

  /**
   * Whether `id` may stand at `at`, or why not; `site`: the place of the one being moved, which is
   * not in its own way. It keeps to free ground, leaves every seat its way in, and never closes off
   * a part of the garden: wherever kids could walk before, they still can.
   */
  misfit(id: string, at: Point, site: number | null = null): Misfit | null {
    const shape = this.options.shapes[id];
    if (!shape) return { why: 'scenery' };
    // Where it stands already it may stay: the map itself tucks the pond under a bush.
    const now = site === null ? null : this.ctx.state.decor.placed[site];
    if (now && now.x === at.x && now.y === at.y) return null;
    const { bounds, obstacles } = this.ctx.state.world;
    const mine = { box: about(shape.solid, at) };
    const b = mine.box;
    if (b.minX < bounds.minX || b.minY < bounds.minY || b.maxX > bounds.maxX || b.maxY > bounds.maxY) return { why: 'edge' };
    const meets = (o: Obstacle, by: number) => b.minX < o.box.maxX + by && b.maxX > o.box.minX - by && b.minY < o.box.maxY + by && b.maxY > o.box.minY - by;
    const others = obstacles.filter((o) => site === null || o.site !== site);
    const there = this.options.reserved.find((o) => meets(o, 0)) ?? others.find((o) => meets(o, o.site === undefined ? 0 : MARGIN));
    if (there) return { why: there.what ?? (there.site === undefined ? 'scenery' : 'decoration') };
    // What kids walk round, with every plot and field there may ever be: buying one shuts no seat off.
    const later = this.options.reserved.filter((o) => o.what !== 'door');
    const shut = [...others, ...later];
    // Its own seats' ways are clear, and it is in nobody else's.
    const seats = siteAt(id, shape, at).slots;
    for (const s of seats) {
      for (const p of way(s.path)) {
        const ground = later.find((o) => standsIn(o, p.x, p.y));
        if (ground || standsInAny(others, p.x, p.y)) return { why: ground?.what ?? 'exit' };
      }
    }
    for (const [i, s] of this.sites.entries()) if (i !== site && blocks(mine, s)) return { why: 'seat', of: s.id };
    const before = this.walkable(shut, site);
    const after = this.flood([...shut, mine]);
    for (const c of before) if (!after.has(c) && !standsIn(mine, (c >> 12) * STRIDE, (c & 4095) * STRIDE)) return { why: 'way' };
    for (const s of seats) if (!near(after, s.approach)) return { why: 'exit' };
    return null;
  }

  private ground(p: PlacedDecor, site: number): Obstacle {
    return { box: about(this.options.shapes[p.id]!.solid, p), site };
  }

  private lift(site: number): Obstacle | undefined {
    const { obstacles } = this.ctx.state.world;
    const i = obstacles.findIndex((o) => o.site === site);
    return i < 0 ? undefined : obstacles.splice(i, 1)[0];
  }

  private put(site: number, p: PlacedDecor | null): void {
    this.ctx.state.decor.placed[site] = p;
    this.sites[site] = p ? siteAt(p.id, this.options.shapes[p.id]!, p) : nowhere();
    // A visitor who came meanwhile to where its seats are got to gives up its ground (Codex review).
    const { world } = this.ctx.state;
    const mine = this.sites[site]!;
    for (let i = world.obstacles.length - 1; i >= 0; i--) if (world.obstacles[i]!.what === 'visitor' && blocks(world.obstacles[i]!, mine)) world.obstacles.splice(i, 1);
  }

  /** Whoever sat there or was on the way gets up, and stands on the nearest free spot. */
  private standUp(site: number): void {
    for (const kid of this.ctx.state.world.kids) {
      if (visitOf(kid)?.site !== site) continue;
      kid.activity = { kind: 'walk' };
      kid.visitCooldown = this.ctx.content.balance.decorations.cooldownSeconds;
      if (kid.held) continue;
      moveClear(this.ctx, kid);
      giveGrace(this.ctx, kid);
    }
  }

  private walkable(others: readonly Obstacle[], site: number | null): Set<number> {
    const { obstacles } = this.ctx.state.world;
    const [n, last] = [obstacles.length, obstacles[obstacles.length - 1]];
    if (!this.open || this.open.n !== n || this.open.last !== last || this.open.site !== site) this.open = { n, last, site, cells: this.flood(others) };
    return this.open.cells;
  }

  /** Every point of the grid a kid can walk to from the cottage. */
  private flood(obstacles: readonly Obstacle[]): Set<number> {
    const { bounds } = this.ctx.state.world;
    const seen = new Set<number>();
    const shut = new Set<number>();
    const queue: number[] = [];
    const visit = (i: number, j: number) => {
      const c = (i << 12) | j;
      if (i < 0 || j < 0 || seen.has(c) || shut.has(c)) return;
      const [x, y] = [i * STRIDE, j * STRIDE];
      if (x < bounds.minX || y < bounds.minY || x > bounds.maxX || y > bounds.maxY || standsInAny(obstacles, x, y)) return void shut.add(c);
      seen.add(c);
      queue.push(c);
    };
    for (const [a, b] of corners(this.door)) visit(a, b);
    for (let c = queue.pop(); c !== undefined; c = queue.pop()) {
      const [i, j] = [c >> 12, c & 4095];
      visit(i + 1, j);
      visit(i - 1, j);
      visit(i, j + 1);
      visit(i, j - 1);
    }
    return seen;
  }
}

/** The grid's points about `p`. */
const corners = (p: Point): [number, number][] => {
  const [i, j] = [Math.floor(p.x / STRIDE), Math.floor(p.y / STRIDE)];
  return [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]];
};
const near = (cells: Set<number>, p: Point): boolean => corners(p).some(([i, j]) => cells.has((i << 12) | j));

/** Whether this ground is in the way to one of its seats. */
export const blocks = (ground: Obstacle, site: Site): boolean => site.slots.some((q) => way(q.path).some((p) => standsIn(ground, p.x, p.y)));

/** Points along a seat's path, close enough together that nothing fits between. */
function way(path: readonly Point[]): Point[] {
  const out: Point[] = [path[0]!];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12));
    for (let n = 1; n <= steps; n++) out.push({ x: a.x + ((b.x - a.x) * n) / steps, y: a.y + ((b.y - a.y) * n) / steps });
  }
  return out;
}
