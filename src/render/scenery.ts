import { type Container, Mesh, MeshGeometry } from 'pixi.js';
import type { MapData, MapThing, Placed } from '../content/artData';
import { bend, type Plant } from './breeze';
import { gridTriangles, type Shape, type Sheet } from './sheet';

// Everything that stands on the map (D-125): trees, bushes, flowers, fences and props, sorted with
// the kids by where they stand, so a kid walks behind a tree and in front of the next. What grows
// bends in the wind. What hides a kid's face fades until the kid has gone by.

/** How see-through a thing is while it hides a kid, and about how long the change takes, in seconds. */
export const FADED = 0.38;
const FADE_SECONDS = 0.09;
/** It stays so for this long after a face is clear: a kid that breathes at its edge doesn't make it blink. */
const LINGER_SECONDS = 0.6;
/** The eyes and the mouth about the middle of a kid's face, on any face: what nothing may hide (D-045). */
const FACE: readonly (readonly [number, number])[] = [-50, -42, -34, -26, 26, 34, 42, 50].flatMap((x) => [-14, -6, 2, 10].map((y) => [x, y] as const)).concat([-14, -5, 5, 14].flatMap((x) => [-4, 4, 12].map((y) => [x, y] as const)));
const FACE_SIDES = { x: 50, up: 14, down: 12 };
/** Lower than this, a thing can't reach a face. */
const TALL = 48;

/** A kid that something may hide: its ground, the middle of its face, and the decoration it sits in. */
export interface Hidden {
  x: number;
  y: number;
  faceX: number;
  faceY: number;
  site: number | null;
}

/** How a part moves: with its own root and height, or with the thing it hangs on. */
interface Sway {
  kind: Plant;
  /** Each corner's height, 0 at the root and 1 at the tip, or 0 where it is stiff. */
  u: Float32Array;
  /** Each corner's place along the wind. */
  x: Float32Array;
}

/** A thing's drawings as one mesh, with what the wind needs to bend it. */
export class Bending {
  readonly mesh: Mesh<MeshGeometry>;
  private readonly rest: Float32Array;
  private readonly sway: Sway | null;

  constructor(sheet: Sheet, parts: readonly { name: string; at: Placed; plant?: Plant; root?: number; height?: number; stiff?: number }[], x: number, y: number) {
    const xy: number[] = [];
    const uv: number[] = [];
    const triangles: number[] = [];
    const u: number[] = [];
    const along: number[] = [];
    for (const p of parts) {
      const from = xy.length / 2;
      // Two or three cells up a part are enough for a curve to look like one.
      const tall = (sheet.bounds(p.name).bottom - sheet.bounds(p.name).top) * Math.abs(p.at[3]);
      const rows = p.plant ? (tall > 100 ? 3 : tall > 30 ? 2 : 1) : 1;
      sheet.grid(p.name, p.at, 1, rows, xy, uv);
      gridTriangles(1, rows, from, triangles);
      for (let v = from; v < xy.length / 2; v++) {
        const up = p.plant ? ((p.root ?? p.at[5]) - xy[v * 2 + 1]!) / (p.height ?? tall) : 0;
        const stiff = p.stiff ?? 0;
        u.push(Math.min(1.15, Math.max(0, (up - stiff) / (1 - stiff))));
        // Not only by x: two beds one above the other don't nod together.
        along.push(x + 0.37 * y + (p.height ? 0 : p.at[4]));
      }
    }
    this.rest = Float32Array.from(xy);
    const kind = parts.find((p) => p.plant)?.plant;
    this.sway = kind ? { kind, u: Float32Array.from(u), x: Float32Array.from(along) } : null;
    this.mesh = new Mesh({ geometry: new MeshGeometry({ positions: Float32Array.from(xy), uvs: Float32Array.from(uv), indices: Uint32Array.from(triangles) }), texture: sheet.texture });
    this.mesh.position.set(x, y);
    this.mesh.zIndex = y;
    this.mesh.eventMode = 'none';
  }

  /** Bends it as the wind has it at `t` seconds, and `more` besides, by height (0 root, 1 tip). */
  update(t: number, more?: (u: number) => number): void {
    if (!this.sway) return;
    const { kind, u, x } = this.sway;
    const buffer = this.mesh.geometry.getBuffer('aPosition');
    const xy = buffer.data as Float32Array;
    for (let v = 0; v < u.length; v++) if (u[v]! > 0) xy[v * 2] = this.rest[v * 2]! + bend(kind, t, u[v]!, x[v]) + (more ? more(u[v]!) : 0);
    buffer.update();
  }

}

/** Something that can hide a kid: what it draws, its ground, and what it covers about that ground. */
export interface Cover {
  nodes: Container[];
  x: number;
  y: number;
  /** Its sides about its ground. */
  sides: Rect;
  shapes: Shape[];
  /** The decoration it is: whoever sits in it is part of the picture. */
  site?: number;
  /** Seconds it still stays faded once it hides nobody. */
  linger?: number;
}
type Rect = { left: number; top: number; right: number; bottom: number };

/** A cover of `parts` drawn by `nodes`, standing at (x, y). */
export function coverOf(sheet: Sheet, nodes: Container[], x: number, y: number, parts: readonly { name: string; at: Placed }[], site?: number): Cover {
  const cover: Cover = { nodes, x, y, sides: { left: 0, top: 0, right: 0, bottom: 0 }, shapes: [], ...(site === undefined ? {} : { site }) };
  reshape(cover, sheet, parts);
  return cover;
}

/** Gives a cover other parts: the cottage grows, a plot's plant too. */
export function reshape(cover: Cover, sheet: Sheet, parts: readonly { name: string; at: Placed }[]): void {
  const xy: number[] = [];
  for (const p of parts) sheet.grid(p.name, p.at, 1, 1, xy, []);
  const s = cover.sides;
  s.left = s.top = Infinity;
  s.right = s.bottom = -Infinity;
  for (let i = 0; i < xy.length; i += 2) {
    s.left = Math.min(s.left, xy[i]!);
    s.right = Math.max(s.right, xy[i]!);
    s.top = Math.min(s.top, xy[i + 1]!);
    s.bottom = Math.max(s.bottom, xy[i + 1]!);
  }
  cover.shapes = parts.map((p) => sheet.shape(p.name, p.at)).filter((q) => q !== null);
}

interface Standing {
  bending: Bending;
  cover: Cover;
  hides: boolean;
}

export class Scenery {
  private readonly things: Standing[] = [];
  /** Covers that aren't scenery things (the cottage, plots, decorations), faded alike. */
  private readonly extra: Cover[] = [];
  private readonly near: Hidden[] = [];

  /** `low`: under every kid, for what grows behind the fields' beds. */
  constructor(map: MapData, sheet: Sheet, layer: Container, low: Container) {
    for (const o of map.objects) {
      // The swing is a decoration: it moves with whoever sits on it.
      if (o.kind === 'swing' || o.kind === 'lantern') continue;
      const parts = partsOf(o, sheet);
      const bending = new Bending(sheet, parts, o.x, o.y);
      const cover = coverOf(sheet, [bending.mesh], o.x, o.y, parts);
      this.things.push({ bending, cover, hides: !o.low && -cover.sides.top > TALL });
      (o.low ? low : layer).addChild(bending.mesh);
    }
  }

  addCover(c: Cover): void {
    this.extra.push(c);
  }

  /** What it was is gone: put away, or standing elsewhere. */
  removeCover(c: Cover): void {
    const i = this.extra.indexOf(c);
    if (i >= 0) this.extra.splice(i, 1);
  }

  /** What is drawn of the thing at (x, y): a robin in the birdhouse fades with it. */
  at(x: number, y: number): Container | undefined {
    return this.things.find((s) => s.cover.x === x && s.cover.y === y && s.hides)?.cover.nodes[0];
  }

  /**
   * One frame: `t` seconds of wind (null: still), what of the world shows, and where kids stand.
   * Things out of sight are neither bent nor drawn.
   */
  update(t: number | null, dt: number, view: Rect, kids: Iterable<Hidden>): void {
    const near = this.near;
    near.length = 0;
    for (const k of kids) near.push(k);
    for (const { bending, cover, hides } of this.things) {
      const { x, y, sides: s } = cover;
      // The wind stays within this margin.
      const seen = x + s.right + 20 > view.left && x + s.left - 20 < view.right && y + s.bottom > view.top && y + s.top < view.bottom;
      bending.mesh.visible = seen;
      if (!seen) continue;
      if (t !== null) bending.update(t);
      if (hides) fade(cover, near, dt);
    }
    for (const c of this.extra) fade(c, near, dt);
  }

  /** Test hook: how many things are faded now. */
  get faded(): number {
    return [...this.things.map((s) => s.cover), ...this.extra].filter((c) => c.nodes[0]?.visible && c.nodes[0].alpha < 0.6).length;
  }
}

/** Whether `c` is drawn over an eye or the mouth of a kid behind it. */
export function hides(c: Cover, k: Hidden): boolean {
  if (k.y >= c.y || (c.site !== undefined && k.site === c.site)) return false;
  const [x, y] = [k.faceX - c.x, k.faceY - c.y];
  const s = c.sides;
  if (x + FACE_SIDES.x < s.left || x - FACE_SIDES.x > s.right || y + FACE_SIDES.down < s.top || y - FACE_SIDES.up > s.bottom) return false;
  return c.shapes.some((covers) => FACE.some(([dx, dy]) => covers(x + dx, y + dy)));
}

export function fade(c: Cover, kids: readonly Hidden[], dt: number): void {
  // One with no width isn't there now (a robin that has flown off).
  c.linger = c.sides.left <= c.sides.right && kids.some((k) => hides(c, k)) ? LINGER_SECONDS : Math.max(0, (c.linger ?? 0) - dt);
  const to = c.linger > 0 ? FADED : 1;
  // Something that isn't there now (a field's crops, dug up).
  if (!c.nodes.length) return;
  const now = c.nodes[0]!.alpha;
  if (now === to) return;
  const next = Math.abs(to - now) < 0.01 ? to : now + (to - now) * (1 - Math.exp(-dt / FADE_SECONDS));
  for (const n of c.nodes) n.alpha = next;
}

/** A thing's parts, and how each one bends. */
function partsOf(o: MapThing, sheet: Sheet): ConstructorParameters<typeof Bending>[1] {
  const parts = o.parts.map(([id, at]) => ({ name: sheet.nameOf(id), at }));
  if (o.kind === 'tree') {
    const top = Math.max(...parts.map((p) => -sheet.bounds(p.name).top * Math.abs(p.at[3]) - p.at[5]));
    // The trunk holds; the crown and everything on it goes together.
    return parts.map((p) => ({ ...p, plant: 'branch', root: 0, height: top, stiff: 0.2 }));
  }
  if (o.kind === 'bush') return parts.map((p) => ({ ...p, plant: 'leaf', root: 0, height: 130, stiff: 0.1 }));
  if (o.kind === 'rush') return parts.map((p) => ({ ...p, plant: 'reed' }));
  if (o.kind === 'plant') return parts.map((p) => ({ ...p, plant: p.name.startsWith('stem') ? 'stem' : 'grass' }));
  return parts;
}
