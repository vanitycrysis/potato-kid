import { type Container, Mesh, MeshGeometry, Sprite, type Texture } from 'pixi.js';
import { activityEffects, type MapData } from '../content/artData';
import { breeze, swinging } from './breeze';
import { gridTriangles, type Sheet } from './sheet';

// The decorations kids use (D-090), as Applebrook has them. Each stands among the kids at its
// ground: a walker behind it is covered and one in front is not. A kid in a slot draws over it, the
// water it stands in over the kid, and a splash over that. The swing goes with whoever rides it.

const SPLASH = 'decoration_splash';
/** The swing's hooks about its ground, and its seat below them when it hangs still. */
const HOOK = { x: 69, y: -248 };
const SEAT_Y = -58;
/** Seconds for the swing to get going under a kid, or to come to rest. */
const SWING_SECONDS = 1.1;
/** How much an empty swing moves in the wind, of a ridden one. */
const IDLE = 0.07;
const ROPE_CELLS = 6;

export class DecorationsView {
  private readonly depths: number[] = [];
  /** Each slot's splash, by site and slot id, created when first needed. */
  private readonly splashes = new Map<string, Sprite>();
  private swing: { site: number; x: number; y: number; seat: Sprite; ropes: Mesh<MeshGeometry>[]; going: number } | null = null;
  private pose = { x: 0, y: 0, k: 1, lean: 0 };

  constructor(
    map: MapData,
    private readonly sheet: Sheet,
    private readonly textures: ReadonlyMap<string, Texture>,
    /** The sorted layer kids are in. */
    private readonly kidLayer: Container,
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
      add(d.definition, 0);
      const front = map.play.seats[d.definition]?.front;
      if (front) add(front, 0.3).label = `decoration-front:${d.definition}`;
      if (d.definition !== 'swing') return;
      const ropes = [-1, 1].map(() => {
        const g = ropeGeometry(sheet);
        const rope = new Mesh({ geometry: g, texture: sheet.texture });
        rope.eventMode = 'none';
        rope.zIndex = d.y + 0.1;
        kidLayer.addChild(rope);
        return rope;
      });
      this.swing = { site, x: d.x, y: d.y, seat: add('swing_seat', 0.11), ropes, going: 0 };
      this.placeSwing(0);
    });
  }

  /** Where a kid in slot `order` (0, 1) of site `site` sorts among the kids. */
  slotDepth(site: number, order: number): number {
    return (this.depths[site] ?? 0) + 0.2 + order * 0.01;
  }

  /** One frame of the swing, at `t` seconds (null: still); `ridden`: somebody sits on it. */
  update(t: number | null, dt: number, ridden: (site: number) => boolean): void {
    const s = this.swing;
    if (!s || t === null) return;
    s.going = Math.min(1, Math.max(0, s.going + (ridden(s.site) ? dt : -dt) / SWING_SECONDS));
    this.placeSwing(t);
  }

  /** How a kid seated at `site` moves with it now, or null where it sits still. */
  ride(site: number): { x: number; y: number; k: number; lean: number } | null {
    return this.swing?.site === site ? this.pose : null;
  }

  private placeSwing(t: number): void {
    const s = this.swing!;
    const full = swinging(t);
    const much = IDLE + (1 - IDLE) * s.going * s.going * (3 - 2 * s.going);
    this.pose = { x: full.x * much, y: full.y * much, k: 1 + (full.k - 1) * much, lean: full.lean * much };
    const { x, y, k, lean } = this.pose;
    s.seat.position.set(s.x + x, s.y + SEAT_Y + y);
    s.seat.scale.set(k);
    s.seat.rotation = lean * 0.4;
    s.ropes.forEach((rope, i) => {
      const side = i ? 1 : -1;
      hang(rope, s.x + side * HOOK.x, s.y + HOOK.y, s.x + x + side * HOOK.x * k, s.y + SEAT_Y - 12 + y, (u) => Math.sin(Math.PI * u) * (3.6 * breeze(t - 0.24 * u, side) + 2.1 * Math.sin((t * Math.PI) / 2 - 2 * u)) * much);
    });
  }

  /**
   * A splash kid's effect this frame (kid_activity_v1 `effects.decoration_splash`), above the
   * front layer, at the kid's ground and scale; off when `on` is false.
   */
  splash(site: number, slot: string, x: number, y: number, scale: number, on: boolean): void {
    const fx = activityEffects[SPLASH];
    if (!fx) return;
    const key = `${site}:${slot}`;
    let s = this.splashes.get(key);
    if (!s && on) {
      const t = this.textures.get(fx.asset);
      if (!t) return;
      s = new Sprite(t);
      s.anchor.set(fx.sourcePivot[0] / fx.canvas[0], fx.sourcePivot[1] / fx.canvas[1]);
      s.eventMode = 'none';
      s.zIndex = (this.depths[site] ?? 0) + 0.4;
      this.kidLayer.addChild(s);
      this.splashes.set(key, s);
    }
    if (!s) return;
    s.visible = on;
    s.position.set(x + fx.offsetPx[0], y + fx.offsetPx[1]);
    s.scale.set(scale);
  }

  /** Every splash off: each frame turns on only those of kids still splashing. */
  hideSplashes(): void {
    for (const s of this.splashes.values()) s.visible = false;
  }

  /** Whether `clip` comes with the splash effect, and on which of its frames. */
  static splashFrames(clip: string): readonly number[] {
    return clip === SPLASH ? (activityEffects[SPLASH]?.onFrames ?? []) : [];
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
