import { giveGrace, moveClear, takeGround, type SimContext } from './context';
import type { Command, GameEvent, RejectReason } from './game';
import { standsIn, standsInAny } from './space';
import { visitOf } from './visits';
import type { Obstacle, Point, Site } from './world';

// A garden of the player's own (D-130, ROADMAP step 3): decorations are bought, put where there is
// room, moved and put away. Each that stands keeps its place in the list for good: a kid's visit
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
}

export interface DecorOptions {
  shapes: Readonly<Record<string, DecorShape>>;
  /** Those a new garden has. */
  start: readonly PlacedDecor[];
  /** Ground kept free: plots and fields, bought or not, and the way out of the cottage. */
  reserved: readonly Obstacle[];
}

/** Why a decoration may not stand somewhere: something is there, or a kid's way would be shut. */
export type Misfit = 'taken' | 'blocks';

export type DecorCommand = Extract<Command, { type: 'buyDecoration' | 'placeDecoration' | 'moveDecoration' | 'storeDecoration' }>;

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
  }

  /** How many of these are put away. */
  stored(id: string): number {
    const { owned, placed } = this.ctx.state.decor;
    return (owned[id] ?? 0) - placed.filter((p) => p?.id === id).length;
  }

  apply(c: DecorCommand, events: GameEvent[]): void {
    const { state, content } = this.ctx;
    const { decor } = state;
    const reject = (reason: RejectReason) => void events.push({ type: 'rejected', command: c.type, reason });
    if (c.type === 'buyDecoration') {
      const offer = content.balance.decorations.shop[c.id];
      if (!offer || !this.options.shapes[c.id]) return reject('invalid');
      if ((decor.owned[c.id] ?? 0) >= offer.most) return reject('maxLevel');
      if (state.materials < offer.price) return reject('cost');
      state.materials -= offer.price;
      decor.owned[c.id] = (decor.owned[c.id] ?? 0) + 1;
      events.push({ type: 'decorationBought', id: c.id });
      return;
    }
    if (c.type === 'placeDecoration') {
      if (!this.options.shapes[c.id] || !Number.isFinite(c.x) || !Number.isFinite(c.y) || this.stored(c.id) < 1) return reject('invalid');
      if (decor.placed.filter(Boolean).length >= content.balance.decorations.mostPlaced) return reject('gardenFull');
      const free = decor.placed.indexOf(null);
      const site = free < 0 ? decor.placed.length : free;
      const at = { id: c.id, x: c.x, y: c.y };
      if (this.misfit(c.id, at) || !takeGround(this.ctx, this.ground(at, site))) return reject('noRoom');
      this.put(site, at);
      events.push({ type: 'decorationPlaced', id: c.id, site });
      return;
    }
    const was = decor.placed[c.site];
    if (!was) return reject('gone');
    if (c.type === 'storeDecoration') {
      this.lift(c.site);
      this.put(c.site, null);
      this.standUp(c.site);
      events.push({ type: 'decorationStored', id: was.id, site: c.site });
      return;
    }
    const at = { id: was.id, x: c.x, y: c.y };
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) return reject('invalid');
    if (this.misfit(was.id, at, c.site)) return reject('noRoom');
    const old = this.lift(c.site)!;
    if (!takeGround(this.ctx, this.ground(at, c.site))) {
      state.world.obstacles.push(old);
      return reject('noRoom');
    }
    this.put(c.site, at);
    this.standUp(c.site);
    events.push({ type: 'decorationMoved', id: was.id, site: c.site });
  }

  /**
   * Whether `id` may stand at `at`, or why not; `site`: the place of the one being moved, which is
   * not in its own way. It keeps to free ground, leaves every seat its way in, and never closes off
   * a part of the garden: wherever kids could walk before, they still can.
   */
  misfit(id: string, at: Point, site: number | null = null): Misfit | null {
    const shape = this.options.shapes[id];
    if (!shape) return 'taken';
    // Where it stands already it may stay: the map itself tucks the pond under a bush.
    const now = site === null ? null : this.ctx.state.decor.placed[site];
    if (now && now.x === at.x && now.y === at.y) return null;
    const { bounds, obstacles } = this.ctx.state.world;
    const mine = { box: about(shape.solid, at) };
    const b = mine.box;
    if (b.minX < bounds.minX || b.minY < bounds.minY || b.maxX > bounds.maxX || b.maxY > bounds.maxY) return 'taken';
    const meets = (o: Obstacle, by: number) => b.minX < o.box.maxX + by && b.maxX > o.box.minX - by && b.minY < o.box.maxY + by && b.maxY > o.box.minY - by;
    const others = obstacles.filter((o) => site === null || o.site !== site);
    if (others.some((o) => meets(o, o.site === undefined ? 0 : MARGIN)) || this.options.reserved.some((o) => meets(o, 0))) return 'taken';
    // Its own seats' ways are clear, and it is in nobody else's.
    for (const s of siteAt(id, shape, at).slots) if (way(s.path).some((p) => standsInAny(others, p.x, p.y))) return 'blocks';
    for (const [i, s] of this.sites.entries()) if (i !== site && s.slots.some((q) => way(q.path).some((p) => standsIn(mine, p.x, p.y)))) return 'blocks';
    const before = this.walkable(others, site);
    const after = this.flood([...others, mine]);
    for (const c of before) if (!after.has(c) && !standsIn(mine, (c >> 12) * STRIDE, (c & 4095) * STRIDE)) return 'blocks';
    for (const s of siteAt(id, shape, at).slots) if (!near(after, s.approach)) return 'blocks';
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
