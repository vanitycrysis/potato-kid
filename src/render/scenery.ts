import { type Container, Mesh, MeshGeometry } from 'pixi.js';
import type { MapData, MapThing, Placed } from '../content/artData';
import { bend, type Plant } from './breeze';
import { gridTriangles, type Sheet } from './sheet';

// Everything that stands on the map (D-125): trees, bushes, flowers, fences and props, sorted with
// the kids by where they stand, so a kid walks behind a tree and in front of the next. What grows
// bends in the wind. What hides a kid's face fades until the kid has gone by.

/** How see-through a thing is while it hides a kid, and about how long the change takes, in seconds. */
const FADED = 0.38;
const FADE_SECONDS = 0.09;
/** A kid's face about its ground point: what nothing may hide (D-045). */
const FACE = { half: 48, top: -132, bottom: -48 };
/** Lower than this, a thing can't reach a face. */
const TALL = 70;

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

  /** Bends it as the wind has it at `t` seconds. */
  update(t: number): void {
    if (!this.sway) return;
    const { kind, u, x } = this.sway;
    const buffer = this.mesh.geometry.getBuffer('aPosition');
    const xy = buffer.data as Float32Array;
    for (let v = 0; v < u.length; v++) if (u[v]! > 0) xy[v * 2] = this.rest[v * 2]! + bend(kind, t, u[v]!, x[v]);
    buffer.update();
  }

  /** Its sides about its ground. */
  get sides(): { left: number; top: number; right: number; bottom: number } {
    const s = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (let i = 0; i < this.rest.length; i += 2) {
      s.left = Math.min(s.left, this.rest[i]!);
      s.right = Math.max(s.right, this.rest[i]!);
      s.top = Math.min(s.top, this.rest[i + 1]!);
      s.bottom = Math.max(s.bottom, this.rest[i + 1]!);
    }
    return s;
  }
}

/** Something that can hide a kid: what it draws, and the part of it that hides. */
export interface Cover {
  node: Container;
  y: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Standing {
  bending: Bending;
  cover: Cover;
  hides: boolean;
}

export class Scenery {
  private readonly things: Standing[] = [];
  /** Covers that aren't scenery things (the cottage), faded alike. */
  private readonly extra: Cover[] = [];

  constructor(map: MapData, sheet: Sheet, layer: Container) {
    for (const o of map.objects) {
      // The swing is a decoration: it moves with whoever sits on it.
      if (o.kind === 'swing' || o.kind === 'lantern') continue;
      const bending = new Bending(sheet, partsOf(o, sheet), o.x, o.y);
      const s = bending.sides;
      // A tree hides with its crown, not with the grass beside its trunk.
      const crown = o.kind === 'tree' ? 0.24 : 0.06;
      const inset = (s.right - s.left) * 0.1;
      const cover = { node: bending.mesh, y: o.y, left: o.x + s.left + inset, right: o.x + s.right - inset, top: o.y + s.top + 16, bottom: o.y + s.top * crown };
      this.things.push({ bending, cover, hides: -s.top > TALL && o.kind !== 'plant' && o.kind !== 'rush' });
      layer.addChild(bending.mesh);
    }
  }

  addCover(c: Cover): void {
    this.extra.push(c);
  }

  /**
   * One frame: `t` seconds of wind (null: still), what of the world shows, and where kids stand.
   * Things out of sight are neither bent nor drawn.
   */
  update(t: number | null, dt: number, view: { left: number; top: number; right: number; bottom: number }, kids: Iterable<{ x: number; y: number }>): void {
    const near: { x: number; y: number }[] = [];
    for (const k of kids) near.push(k);
    const step = 1 - Math.exp(-dt / FADE_SECONDS);
    for (const { bending, cover, hides } of this.things) {
      // Its sides were taken in for hiding; the wind and the inset stay within this margin.
      const seen = cover.right + 60 > view.left && cover.left - 60 < view.right && cover.y + 40 > view.top && cover.top - 40 < view.bottom;
      bending.mesh.visible = seen;
      if (!seen) continue;
      if (t !== null) bending.update(t);
      if (hides) fade(cover, near, step);
    }
    for (const c of this.extra) fade(c, near, step);
  }

  /** Test hook: how many things are faded now. */
  get faded(): number {
    return [...this.things.map((s) => s.cover), ...this.extra].filter((c) => c.node.visible && c.node.alpha < 0.6).length;
  }
}

/** Whether a kid standing at `p` has its face behind `c`. */
export function hides(c: Pick<Cover, 'y' | 'left' | 'top' | 'right' | 'bottom'>, p: { x: number; y: number }): boolean {
  return p.y < c.y && p.x + FACE.half > c.left && p.x - FACE.half < c.right && p.y + FACE.bottom > c.top && p.y + FACE.top < c.bottom;
}

function fade(c: Cover, kids: readonly { x: number; y: number }[], step: number): void {
  let to = 1;
  for (const k of kids) {
    if (!hides(c, k)) continue;
    to = FADED;
    break;
  }
  const now = c.node.alpha;
  if (now === to) return;
  c.node.alpha = Math.abs(to - now) < 0.01 ? to : now + (to - now) * step;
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
