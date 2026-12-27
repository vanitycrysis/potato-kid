import { Container, Graphics, Mesh, MeshGeometry, type Sprite, type Texture } from 'pixi.js';
import type { Placed } from '../content/artData';
import type { PlacedDecor } from '../sim/decor';
import { decorAsset, decorKey } from './art';
import { ropeBow, SPLASH_DROPS, SPLASH_SECONDS, splashDrop, splashing, splashRing, swinging, waterRing, type Weight } from './breeze';
import { Bending, coverOf, type Cover } from './scenery';
import { gridTriangles, type Sheet } from './sheet';

// The decorations of the player's garden (D-090, D-130), wherever they stand now. Each stands among the kids at its
// ground: a walker behind it is covered and one in front is not. A kid in a slot draws over it; one
// in water shows only down to the ring it makes there. The swing goes with whoever rides it.

/** What moves on the pond by itself, about its ground. */
const POND = {
  lilies: [[-140, -123], [-93, -152], [121, -133], [92, -157]],
  flower: [-94, -157],
  ring: [-13, -87],
  /** On the far bank, behind whoever is in the water, and on the near one. */
  behind: [{ name: 'pond_reeds', at: [1, 0, 0, 1, -167, -162], plant: 'reed' }, { name: 'pond_reeds', at: [0.71, 0, 0, 0.71, 136, -177], plant: 'reed' }],
  before: [{ name: 'pond_tuft', at: [1, 0, 0, 1, -147, -26], plant: 'grass' }, { name: 'pond_tuft', at: [1, 0, 0, 1, 56, -10], plant: 'grass' }],
} as const;
/** Seconds the pond's own ring takes to come, spread and go. */
const RING_SECONDS = 3.4;
const RING_COLOUR = 0xd5f9ec;
/** Corners of the ring round a kid in the water. */
const RING_STEPS = 48;
/** The swing's hooks about its ground, and its seat below them when it hangs still. */
const HOOK = { x: 69, y: -248 };
const SEAT_Y = -58;
/** About how long the swing takes to get going under a kid, or to come to rest. */
const SWING_SECONDS = 0.35;
/** A swing goes less far as soon as another kid is this near to where it would bring its rider. */
const SWING_CLEAR = 30;
/** How much an empty swing moves in the wind, of a ridden one. */
const IDLE = 0.07;
const ROPE_CELLS = 6;
/** The swing's whole round, in steps small enough that nothing between two of them reaches farther. */
const ROUND = Array.from({ length: 32 }, (_, i) => swinging((4 * i) / 32));

/** A kid as others keep clear of it: where it stands, and its box there. */
export interface Standing {
  x: number;
  y: number;
  box: { left: number; top: number; right: number; bottom: number };
  /** In the player's hand: the swing makes room for it, but it is not in the way yet. */
  held?: boolean;
}

/**
 * How much of its whole arc the swing may take `rider` through, 0 to 1, and bring it no nearer than
 * `clear` to anyone: kids never overlap, wherever a drawing carries them (D-039; Codex review, #165).
 */
export function swingRoom(rider: Standing, others: Iterable<Standing>, clear = 0): number {
  const near = [...others].filter((o) => Math.abs(o.x - rider.x) < 420 && Math.abs(o.y - rider.y) < 460);
  if (!near.length) return 1;
  const { left, top, right, bottom } = rider.box;
  for (let much = 1; much > 0.04; much -= 0.1) {
    const r = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const m of ROUND) {
      const k = 1 + (m.k - 1) * much;
      const [cos, sin] = [Math.cos(m.lean * much) * k, Math.sin(m.lean * much) * k];
      for (const px of [left, right]) {
        for (const py of [top, bottom]) {
          const [x, y] = [rider.x + m.x * much + px * cos - py * sin, rider.y + m.y * much + px * sin + py * cos];
          r.left = Math.min(r.left, x);
          r.right = Math.max(r.right, x);
          r.top = Math.min(r.top, y);
          r.bottom = Math.max(r.bottom, y);
        }
      }
    }
    if (!near.some((o) => o.x + o.box.left < r.right + clear && o.x + o.box.right > r.left - clear && o.y + o.box.top < r.bottom + clear && o.y + o.box.bottom > r.top - clear)) return much;
  }
  return 0;
}

/**
 * How far the swing goes a frame later, of its whole arc, from `much`. It eases there, but is never
 * farther than there is room for, not for one frame (Codex review, #165).
 */
export function swingNext(much: number, dt: number, on: { rider: Standing; others: readonly Standing[] } | null): number {
  const to = on ? swingRoom(on.rider, on.others, SWING_CLEAR) : IDLE;
  const eased = much + (to - much) * (1 - Math.exp(-dt / SWING_SECONDS));
  return on ? Math.min(eased, swingRoom(on.rider, on.others.filter((o) => !o.held))) : eased;
}

/** The swing as it hangs and goes. */
interface Swing {
  x: number;
  y: number;
  seat: Sprite;
  ropes: Mesh<MeshGeometry>[];
  much: number;
  /** How its rider moves with it now. */
  pose: { x: number; y: number; k: number } & Weight;
}

/** What `TextureStore` does for a decoration's picture. */
export interface PictureStore {
  readonly map: ReadonlyMap<string, Texture>;
  ensure(key: string): Promise<void>;
  release(key: string): void;
}
/** One put away and taken out again soon has not to load anew. */
const KEEP_MS = 5000;
const RETRY_MS = 2000;

/**
 * The decorations' own pictures: each is loaded while something shows it, so that the memory follows
 * what stands in the garden (forty at most), not how many decorations there are.
 */
class Pictures {
  private readonly uses = new Map<string, number>();
  private readonly waiting = new Map<string, Set<Sprite>>();

  constructor(
    private readonly sheet: Sheet,
    private readonly store: PictureStore,
  ) {}

  /** A sprite that shows it as soon as it can. Every `want` is ended by one `drop`. */
  want(id: string): Sprite {
    if (this.sheet.isAlone(id)) {
      this.uses.set(id, (this.uses.get(id) ?? 0) + 1);
      if (this.store.map.has(decorAsset(id))) this.arrived(id);
    }
    const sprite = this.sheet.sprite(id);
    if (!this.sheet.isAlone(id) || this.shown.has(id)) return sprite;
    const all = this.waiting.get(id) ?? new Set();
    this.waiting.set(id, all.add(sprite));
    this.load(id);
    return sprite;
  }

  drop(id: string, sprite: Sprite, keep = KEEP_MS): void {
    if (!this.sheet.isAlone(id)) return;
    this.waiting.get(id)?.delete(sprite);
    this.uses.set(id, this.uses.get(id)! - 1);
    if (keep) setTimeout(() => this.free(id), keep);
    else this.free(id);
  }

  /** Until its picture can be shown. */
  async ready(id: string): Promise<void> {
    if (!this.sheet.isAlone(id) || this.shown.has(id)) return;
    await this.store.ensure(decorKey(id));
    this.arrived(id);
  }

  /** Those whose picture the sheet has. */
  private readonly shown = new Set<string>();

  private load(id: string): void {
    this.ready(id).catch(() => setTimeout(() => this.uses.get(id) && this.load(id), RETRY_MS));
  }

  private arrived(id: string): void {
    const picture = this.store.map.get(decorAsset(id));
    if (!picture || this.shown.has(id)) return;
    this.shown.add(id);
    this.sheet.give(id, picture);
    for (const sprite of this.waiting.get(id) ?? []) this.sheet.fill(sprite, id);
    this.waiting.delete(id);
  }

  private free(id: string): void {
    if (this.uses.get(id) !== 0) return;
    this.uses.delete(id);
    this.shown.delete(id);
    this.sheet.give(id, null);
    this.store.release(decorKey(id));
  }
}

/** What draws one decoration where it stands, and what of it can hide a kid. */
class Piece {
  readonly bends: Bending[] = [];
  readonly floating: { node: Sprite; y: number }[] = [];
  readonly rings: Sprite[] = [];
  readonly covers: Cover[] = [];
  readonly swing: Swing | null = null;
  private readonly nodes: Container[] = [];
  private readonly picture: Sprite;

  constructor(
    /** The decoration it draws: another object in its place is another piece. */
    readonly of: PlacedDecor,
    private readonly sheet: Sheet,
    private readonly pictures: Pictures,
    private readonly layer: Container,
    private readonly site: number,
    ground: Container,
  ) {
    const { id, x, y } = of;
    const shadow = sheet.shadow(id);
    shadow.position.set(x, y);
    ground.addChild(shadow);
    this.nodes.push(shadow);
    this.picture = pictures.want(id);
    const drawn: Container[] = [this.add(this.picture, x, y, 0)];
    const parts: { name: string; at: Placed }[] = [{ name: id, at: [1, 0, 0, 1, 0, 0] }];
    if (id === 'shallow_pond') this.furnishPond();
    if (id === 'swing') {
      const ropes = [-1, 1].map(() => {
        const rope = new Mesh({ geometry: ropeGeometry(sheet), texture: sheet.texture });
        rope.eventMode = 'none';
        return this.add(rope, 0, 0, 0.1, y);
      });
      const seat = this.add(sheet.sprite('swing_seat'), x, y, 0.11);
      this.swing = { x, y, seat, ropes, much: IDLE, pose: { x: 0, y: 0, k: 1, lean: 0, squash: 0, shift: 0 } };
      placeSwing(this.swing, 0);
      drawn.push(seat, ...ropes);
      parts.push({ name: 'swing_seat', at: [1, 0, 0, 1, 0, SEAT_Y] });
      // The ropes as they hang; they sway a little about that.
      const rope = sheet.bounds('swing_rope');
      const long = (SEAT_Y - 12 - HOOK.y) / (rope.bottom - rope.top);
      for (const side of [-1, 1]) for (const sway of [-4, 0, 4]) parts.push({ name: 'swing_rope', at: [1, 0, 0, long, side * HOOK.x + sway, HOOK.y - rope.top * long] });
    }
    this.covers.push(coverOf(sheet, drawn, x, y, parts, site));
  }

  /** Puts `node` at (x, y), `depth` in front of that ground. */
  private add<T extends Container>(node: T, x: number, y: number, depth: number, ground = y): T {
    node.position.set(x, y);
    node.zIndex = ground + depth;
    this.layer.addChild(node);
    this.nodes.push(node);
    return node;
  }

  private furnishPond(): void {
    const { x, y } = this.of;
    const put = (name: string, [dx, dy]: readonly [number, number], depth: number) => this.add(this.sheet.sprite(name), x + dx, y + dy, depth, y);
    this.rings.push(put('pond_ring', POND.ring, 0.01));
    for (const at of POND.lilies) this.floating.push({ node: put('pond_lily', at, 0.02), y: y + at[1] });
    this.floating.push({ node: put('pond_flower', POND.flower, 0.03), y: y + POND.flower[1] });
    for (const [plants, depth] of [[POND.behind, 0.04], [POND.before, 0.35]] as const) {
      for (const p of plants) {
        const part = { ...p, at: [...p.at] as Placed };
        const bending = new Bending(this.sheet, [part], x, y);
        this.bends.push(bending);
        this.covers.push(coverOf(this.sheet, [this.add(bending.mesh, x, y, depth)], x, y, [part], this.site));
      }
    }
  }

  set visible(on: boolean) {
    for (const node of this.nodes) node.visible = on;
  }

  /** `keep`: how long its picture may stay loaded for the next one. */
  destroy(keep?: number): void {
    this.pictures.drop(this.of.id, this.picture, keep);
    for (const node of this.nodes) {
      // A mesh's geometry is its own; every texture is the map's sheet or `pictures`'.
      if (node instanceof Mesh) node.geometry.destroy();
      node.destroy({ children: true });
    }
  }
}

export class DecorationsView {
  /** By place, as the game's list has them. */
  private readonly pieces: (Piece | null)[] = [];
  /** Each slot's water, by site and slot, made when first needed. */
  private readonly baths = new Map<string, Bath>();
  /** The one in the player's hand, in one piece about its ground, and its shadow on the lawn (D-130). */
  private hand: { piece: Piece; at: Container; shadow: Container } | null = null;
  private hidden: number | null = null;
  private readonly pictures: Pictures;

  constructor(
    private readonly sheet: Sheet,
    /** The sorted layer kids are in. */
    private readonly kidLayer: Container,
    /** Where shadows lie: under every kid. */
    private readonly ground: Container,
    /** What can hide a kid behind it. */
    private readonly covers: { addCover: (c: Cover) => void; removeCover: (c: Cover) => void },
    store: PictureStore,
  ) {
    this.pictures = new Pictures(sheet, store);
  }

  /** Draws what stands in the garden now (D-130). Whether anything has changed since the last time. */
  follow(placed: readonly (PlacedDecor | null)[]): boolean {
    let changed = false;
    for (let site = 0; site < Math.max(placed.length, this.pieces.length); site++) {
      const [is, was] = [placed[site] ?? null, this.pieces[site] ?? null];
      if ((was?.of ?? null) === is) continue;
      changed = true;
      if (was) {
        for (const c of was.covers) this.covers.removeCover(c);
        was.destroy();
      }
      const piece = is ? new Piece(is, this.sheet, this.pictures, this.kidLayer, site, this.ground) : null;
      for (const c of piece?.covers ?? []) this.covers.addCover(c);
      this.pieces[site] = piece;
      if (piece && site === this.hidden) piece.visible = false;
    }
    return changed;
  }

  /** What stands at `site` isn't drawn while it is in the hand; null: everything is. */
  hide(site: number | null): void {
    if (site === this.hidden) return;
    const was = this.hidden === null ? null : this.pieces[this.hidden];
    if (was) was.visible = true;
    this.hidden = site;
    const is = site === null ? null : this.pieces[site];
    if (is) is.visible = false;
  }

  /** Takes a decoration into the hand, or puts down what is there. */
  carry(id: string | null): void {
    if (this.hand?.piece.of.id === id) return;
    if (this.hand) {
      this.hand.piece.destroy();
      this.hand.at.destroy();
      this.hand.shadow.destroy();
      this.hand = null;
    }
    if (id === null) return;
    const [at, shadow] = [new Container({ eventMode: 'none', sortableChildren: true }), new Container({ eventMode: 'none' })];
    this.kidLayer.addChild(at);
    this.ground.addChild(shadow);
    this.hand = { piece: new Piece({ id, x: 0, y: 0 }, this.sheet, this.pictures, at, -1, shadow), at, shadow };
  }

  /** A decoration as it stands, by itself, for a picture in the book: `use` gets it once it can be drawn. */
  async whole(id: string, use: (all: Container) => void): Promise<void> {
    const all = new Container();
    const [shadow, at] = [new Container(), new Container({ sortableChildren: true })];
    all.addChild(shadow, at);
    const piece = new Piece({ id, x: 0, y: 0 }, this.sheet, this.pictures, at, -1, shadow);
    try {
      await this.pictures.ready(id);
      use(all);
    } finally {
      piece.destroy(0);
      all.destroy({ children: true });
    }
  }

  get carrying(): boolean {
    return this.hand !== null;
  }

  /** The one in the hand over (x, y), `lift` above it. */
  placeCarried(x: number, y: number, lift: number, alpha: number, shade: number): void {
    if (!this.hand) return;
    const { at, shadow } = this.hand;
    at.position.set(x, y - lift);
    at.zIndex = y;
    at.alpha = alpha;
    shadow.position.set(x, y);
    shadow.alpha = shade;
  }

  /** The sides of a decoration's drawing about its ground. */
  boundsOf(id: string): { left: number; top: number; right: number; bottom: number } {
    return this.sheet.bounds(id);
  }

  /** Where a kid in slot `order` (0, 1) of site `site` sorts among the kids. */
  slotDepth(site: number, order: number): number {
    return (this.pieces[site]?.of.y ?? 0) + 0.2 + order * 0.01;
  }

  /** One frame of the swings and ponds, at `t` seconds (null: still); `riding`: who sits on one, and everybody else. */
  update(t: number | null, dt: number, riding: (site: number) => { rider: Standing; others: readonly Standing[] } | null): void {
    for (const b of this.baths.values()) b.used = false;
    if (t === null) return;
    for (const [site, piece] of this.pieces.entries()) {
      if (!piece) continue;
      for (const b of piece.bends) b.update(t);
      piece.floating.forEach(({ node, y }, i) => (node.y = y + 2 * Math.sin((2 * Math.PI * t) / SPLASH_SECONDS + Math.min(i, 3))));
      for (const r of piece.rings) {
        const age = (t / RING_SECONDS) % 1;
        r.scale.set(0.7 + 0.38 * (1 - (1 - age) ** 1.5));
        r.alpha = Math.sin(Math.PI * age) ** 1.4;
      }
      const s = piece.swing;
      if (!s) continue;
      s.much = swingNext(s.much, dt, riding(site));
      placeSwing(s, t);
    }
  }

  /** How a kid seated at `site` moves with it now, or null where it sits still. */
  ride(site: number): ({ x: number; y: number; k: number } & Weight) | null {
    return this.pieces[site]?.swing?.pose ?? null;
  }

  /**
   * A kid in the water at (x, y), slot `order` of `site`, `t` seconds of the clock (null: still): the
   * ring it makes, its drops, and what of `kid` shows above it. Returns how it moves meanwhile.
   */
  bathe(site: number, order: number, id: number, x: number, y: number, up: number, kid: Container, t: number | null): { hit: number; bob: number } {
    const key = `${site}:${order}`;
    let b = this.baths.get(key);
    if (!b) this.baths.set(key, (b = new Bath(this.sheet, this.kidLayer)));
    return b.show(kid, x, y - up, this.slotDepth(site, order), t === null ? null : (t + id * 1.301) % SPLASH_SECONDS);
  }

  /** The water closes where nobody splashes any more, once every kid of the frame is placed. */
  settle(): void {
    for (const b of this.baths.values()) if (!b.used) b.leave();
  }
}

/** The swing `t` seconds into its round, as far as it goes now. */
function placeSwing(s: Swing, t: number): void {
  const full = swinging(t);
  const { much } = s;
  s.pose = { x: full.x * much, y: full.y * much, k: 1 + (full.k - 1) * much, lean: full.lean * much, squash: full.squash * much, shift: 0 };
  const { x, y, k, lean } = s.pose;
  s.seat.position.set(s.x + x, s.y + SEAT_Y + y);
  s.seat.scale.set(k);
  s.seat.rotation = lean * 0.4;
  s.ropes.forEach((rope, i) => {
    const side = i ? 1 : -1;
    hang(rope, s.x + side * HOOK.x, s.y + HOOK.y, s.x + x + side * HOOK.x * k, s.y + SEAT_Y - 12 + y, (u) => ropeBow(t, u, side) * much);
  });
}

/** The water about one kid in it: a ring, the drops it throws up, and the edge it is hidden below. */
class Bath {
  used = false;
  private kid: Container | null = null;
  private readonly ring = new Graphics({ eventMode: 'none' });
  private readonly above = new Graphics({ eventMode: 'none' });
  private readonly drops: Sprite[];
  /** The little rings the drops make where they fall. */
  private readonly falls: Sprite[];

  constructor(sheet: Sheet, layer: Container) {
    this.drops = Array.from({ length: SPLASH_DROPS }, () => sheet.sprite('drop'));
    this.falls = this.drops.map(() => sheet.sprite('pond_ring'));
    for (const s of this.falls) s.visible = false;
    layer.addChild(this.ring, this.above, ...this.falls, ...this.drops);
  }

  show(kid: Container, x: number, y: number, depth: number, t: number | null): { hit: number; bob: number } {
    this.used = true;
    if (this.kid !== kid) {
      this.leave();
      this.kid = kid;
      this.above.visible = this.ring.visible = true;
      kid.mask = this.above;
    }
    const move = t === null ? { hit: 0, bob: 0 } : splashing(t);
    for (const g of [this.ring, this.above]) g.position.set(x, y);
    this.ring.zIndex = depth - 0.005;
    const all: number[] = [];
    // Everything of the kid above the ring's near half; what it wears may reach past the ring.
    const near = [-150, 0];
    for (let i = 0; i < RING_STEPS; i++) {
      const p = waterRing(Math.PI * (1 - (2 * i) / RING_STEPS), t ?? 0, move.hit);
      all.push(p.x, p.y);
      if (i <= RING_STEPS / 2) near.push(p.x, i === 0 || i === RING_STEPS / 2 ? 0 : p.y - 2);
    }
    near.push(150, 0, 150, -400, -150, -400);
    this.ring.clear().poly(all).stroke({ color: RING_COLOUR, width: 5, join: 'round' });
    this.above.clear().poly(near).fill(0xffffff);
    this.drops.forEach((s, i) => {
      const d = t === null ? null : splashDrop(i, t);
      s.visible = d !== null;
      if (!d) return;
      s.position.set(x + d.x, y + d.y);
      s.scale.set(d.size);
      s.rotation = d.angle;
      s.zIndex = depth + 0.15;
    });
    this.falls.forEach((s, i) => {
      const r = t === null ? null : splashRing(i, t);
      s.visible = r !== null;
      if (!r) return;
      s.position.set(x + r.x, y);
      s.scale.set(0.31 * r.u);
      s.alpha = 1 - r.u;
      s.zIndex = depth - 0.004;
    });
    return move;
  }

  leave(): void {
    if (this.kid && !this.kid.destroyed) this.kid.mask = null;
    this.kid = null;
    // No longer a mask, it would be drawn as the white shape it is.
    this.ring.visible = this.above.visible = false;
    for (const s of [...this.drops, ...this.falls]) s.visible = false;
  }
}

/** A rope's cells: the drawn rope cut along its length, to be laid by `hang`. */
function ropeGeometry(sheet: Sheet): MeshGeometry {
  const uv: number[] = [];
  const triangles: number[] = [];
  sheet.grid('swing_rope', [1, 0, 0, 1, 0, 0], 1, ROPE_CELLS, [], uv);
  gridTriangles(1, ROPE_CELLS, 0, triangles);
  return new MeshGeometry({ positions: new Float32Array(uv.length), uvs: Float32Array.from(uv), indices: Uint32Array.from(triangles) });
}

/** Lays a rope from (ax, ay) to (bx, by), bowed sideways by `bow` along its length. */
function hang(rope: Mesh<MeshGeometry>, ax: number, ay: number, bx: number, by: number, bow: (u: number) => number): void {
  const buffer = rope.geometry.getBuffer('aPosition');
  const xy = buffer.data as Float32Array;
  for (let j = 0; j <= ROPE_CELLS; j++) {
    const u = j / ROPE_CELLS;
    const x = ax + (bx - ax) * u + bow(u);
    const y = ay + (by - ay) * u;
    xy.set([x - 3, y, x + 3, y], j * 4);
  }
  buffer.update();
}
