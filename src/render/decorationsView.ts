import { type Container, Graphics, Mesh, MeshGeometry, type Sprite } from 'pixi.js';
import type { MapData, Placed } from '../content/artData';
import { ropeBow, SPLASH_DROPS, SPLASH_SECONDS, splashDrop, splashing, splashRing, swinging, waterRing, type Weight } from './breeze';
import { Bending, coverOf, type Cover } from './scenery';
import { gridTriangles, type Sheet } from './sheet';

// The decorations kids use (D-090), as Applebrook has them. Each stands among the kids at its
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

export class DecorationsView {
  private readonly depths: number[] = [];
  /** Each slot's water, by site and slot, made when first needed. */
  private readonly baths = new Map<string, Bath>();
  private readonly bends: Bending[] = [];
  private readonly floating: { node: Sprite; y: number }[] = [];
  private readonly rings: Sprite[] = [];
  private swing: { site: number; x: number; y: number; seat: Sprite; ropes: Mesh<MeshGeometry>[]; much: number } | null = null;
  private pose = { x: 0, y: 0, k: 1, lean: 0, squash: 0, shift: 0 };

  constructor(
    map: MapData,
    private readonly sheet: Sheet,
    /** The sorted layer kids are in. */
    private readonly kidLayer: Container,
    /** Takes what can hide a kid behind it. */
    addCover: (c: Cover) => void,
  ) {
    map.decorations.forEach((d, site) => {
      this.depths.push(d.y);
      const add = (part: string, depth: number) => {
        const s = sheet.sprite(part);
        s.position.set(d.x, d.y);
        s.zIndex = d.y + depth;
        kidLayer.addChild(s);
        return s;
      };
      const drawn: Container[] = [add(d.definition, 0)];
      const covers: { name: string; at: Placed }[] = [{ name: d.definition, at: [1, 0, 0, 1, 0, 0] }];
      const cover = () => addCover(coverOf(sheet, drawn, d.x, d.y, covers, site));
      if (d.definition === 'shallow_pond') this.furnishPond(d.x, d.y, site, addCover);
      if (d.definition !== 'swing') return cover();
      const ropes = [-1, 1].map(() => {
        const g = ropeGeometry(sheet);
        const rope = new Mesh({ geometry: g, texture: sheet.texture });
        rope.eventMode = 'none';
        rope.zIndex = d.y + 0.1;
        kidLayer.addChild(rope);
        return rope;
      });
      this.swing = { site, x: d.x, y: d.y, seat: add('swing_seat', 0.11), ropes, much: IDLE };
      this.placeSwing(0);
      drawn.push(this.swing.seat, ...ropes);
      covers.push({ name: 'swing_seat', at: [1, 0, 0, 1, 0, SEAT_Y] });
      // The ropes as they hang; they sway a little about that.
      const rope = sheet.bounds('swing_rope');
      const long = (SEAT_Y - 12 - HOOK.y) / (rope.bottom - rope.top);
      for (const side of [-1, 1]) for (const sway of [-4, 0, 4]) covers.push({ name: 'swing_rope', at: [1, 0, 0, long, side * HOOK.x + sway, HOOK.y - rope.top * long] });
      cover();
    });
  }

  private furnishPond(x: number, y: number, site: number, addCover: (c: Cover) => void): void {
    const put = (name: string, [dx, dy]: readonly [number, number], depth: number) => {
      const node = this.sheet.sprite(name);
      node.position.set(x + dx, y + dy);
      node.zIndex = y + depth;
      this.kidLayer.addChild(node);
      return node;
    };
    this.rings.push(put('pond_ring', POND.ring, 0.01));
    for (const at of POND.lilies) this.floating.push({ node: put('pond_lily', at, 0.02), y: y + at[1] });
    this.floating.push({ node: put('pond_flower', POND.flower, 0.03), y: y + POND.flower[1] });
    for (const [plants, depth] of [[POND.behind, 0.04], [POND.before, 0.35]] as const) {
      for (const p of plants) {
        const part = { ...p, at: [...p.at] as Placed };
        const b = new Bending(this.sheet, [part], x, y);
        b.mesh.zIndex = y + depth;
        this.kidLayer.addChild(b.mesh);
        this.bends.push(b);
        addCover(coverOf(this.sheet, [b.mesh], x, y, [part], site));
      }
    }
  }

  /** Where a kid in slot `order` (0, 1) of site `site` sorts among the kids. */
  slotDepth(site: number, order: number): number {
    return (this.depths[site] ?? 0) + 0.2 + order * 0.01;
  }

  /** One frame of the swing and the pond, at `t` seconds (null: still); `riding`: who sits on it, and everybody else. */
  update(t: number | null, dt: number, riding: (site: number) => { rider: Standing; others: readonly Standing[] } | null): void {
    for (const b of this.baths.values()) b.used = false;
    if (t === null) return;
    for (const b of this.bends) b.update(t);
    this.floating.forEach(({ node, y }, i) => (node.y = y + 2 * Math.sin((2 * Math.PI * t) / SPLASH_SECONDS + Math.min(i, 3))));
    for (const r of this.rings) {
      const age = (t / RING_SECONDS) % 1;
      r.scale.set(0.7 + 0.38 * (1 - (1 - age) ** 1.5));
      r.alpha = Math.sin(Math.PI * age) ** 1.4;
    }
    const s = this.swing;
    if (!s) return;
    s.much = swingNext(s.much, dt, riding(s.site));
    this.placeSwing(t);
  }

  /** How a kid seated at `site` moves with it now, or null where it sits still. */
  ride(site: number): ({ x: number; y: number; k: number } & Weight) | null {
    return this.swing?.site === site ? this.pose : null;
  }

  private placeSwing(t: number): void {
    const s = this.swing!;
    const full = swinging(t);
    const much = s.much;
    this.pose = { x: full.x * much, y: full.y * much, k: 1 + (full.k - 1) * much, lean: full.lean * much, squash: full.squash * much, shift: 0 };
    const { x, y, k, lean } = this.pose;
    s.seat.position.set(s.x + x, s.y + SEAT_Y + y);
    s.seat.scale.set(k);
    s.seat.rotation = lean * 0.4;
    s.ropes.forEach((rope, i) => {
      const side = i ? 1 : -1;
      hang(rope, s.x + side * HOOK.x, s.y + HOOK.y, s.x + x + side * HOOK.x * k, s.y + SEAT_Y - 12 + y, (u) => ropeBow(t, u, side) * much);
    });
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
