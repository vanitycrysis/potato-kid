import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { MapData, Placed } from '../content/artData';

/** Whether something is drawn at a point about its ground. */
export type Shape = (x: number, y: number) => boolean;

/** The map's sheet of drawings (D-125): every part is cut from one texture, so they draw together. */
export class Sheet {
  /** The whole sheet: what meshes made of its parts are drawn with. */
  readonly texture: Texture;
  private readonly frames: MapData['atlas']['frames'];
  private readonly size: readonly [number, number];
  private readonly cut = new Map<string, Texture>();
  /** The decorations with a picture of their own, which comes and goes (`give`). */
  private readonly alone: MapData['atlas']['frames'];
  private readonly bits = new Map<string, Uint8Array>();

  constructor(
    private readonly map: MapData,
    texture: Texture,
  ) {
    this.texture = texture;
    this.frames = map.atlas.frames;
    this.size = map.atlas.size;
    this.alone = map.atlas.alone ?? {};
  }

  has(name: string): boolean {
    return name in this.frames || name in this.alone;
  }

  /** Whether the part is a picture of its own: until `give` brings it, its sprites show nothing. */
  isAlone(name: string): boolean {
    return name in this.alone;
  }

  /** The picture of a part of its own has loaded, or goes (null): no sprite may show it any more then. */
  give(name: string, picture: Texture | null): void {
    this.cut.get(name)?.destroy(false);
    this.cut.delete(name);
    if (picture) this.cut.set(name, this.cutOf(name, picture));
  }

  /** Gives a sprite made before its picture had loaded what it shows. */
  fill(sprite: Sprite, name: string): void {
    const t = this.cut.get(name);
    if (t) sprite.texture = t;
  }

  /** In world units whatever size it has in the picture, so `scale` is only ever how it is placed. */
  private cutOf(name: string, from: Texture): Texture {
    const [x, y, w, h, , , k] = this.frame(name);
    return new Texture({ source: from.source, frame: new Rectangle(x, y, w, h), orig: new Rectangle(0, 0, w / k, h / k) });
  }

  nameOf(part: number): string {
    return this.map.names[part]!;
  }

  /** A part's drawn sides about its own origin, in world units. */
  bounds(name: string): { left: number; top: number; right: number; bottom: number } {
    const [, , w, h, x, y, k] = this.frame(name);
    return { left: x, top: y, right: x + w / k, bottom: y + h / k };
  }

  /** The part as a sprite whose position is the part's origin, in world units. */
  sprite(name: string): Sprite {
    const [, , w, h, ox, oy, k] = this.frame(name);
    let t = this.cut.get(name);
    if (!t && !this.isAlone(name)) this.cut.set(name, (t = this.cutOf(name, this.texture)));
    const s = new Sprite(t ?? Texture.EMPTY);
    s.anchor.set((-ox * k) / w, (-oy * k) / h);
    s.eventMode = 'none';
    return s;
  }

  /** The right half of a part that is drawn as one half, cut inside its middle edge: beside its mirror there is no seam. */
  half(name: string): Sprite {
    const [x, y, w, h, ox, oy, k] = this.frame(name);
    const off = Math.ceil(-ox * k) + 1;
    const t = new Texture({ source: this.texture.source, frame: new Rectangle(x + off, y, w - off, h), orig: new Rectangle(0, 0, (w - off) / k, h / k) });
    const s = new Sprite(t);
    s.anchor.set(0, (-oy * k) / h);
    s.eventMode = 'none';
    return s;
  }

  /** The soft shadow of a plot, a field, the cottage or a decoration, for the ground under every kid. */
  shadow(of: string): Container {
    const all = new Container({ eventMode: 'none' });
    for (const [[a, , , d, x, y], alpha] of this.map.under[of] ?? []) {
      const s = this.sprite('shade');
      s.position.set(x, y);
      s.scale.set(a, d);
      s.alpha = alpha;
      all.addChild(s);
    }
    return all;
  }

  /** What the part covers, placed by `at`, or null for one that never stands before a kid. */
  shape(name: string, [a, b, c, d, tx, ty]: Placed): Shape | null {
    const kept = this.map.shapes.of[name];
    if (!kept) return null;
    let bits = this.bits.get(name);
    if (!bits) this.bits.set(name, (bits = Uint8Array.from(atob(kept[1]), (ch) => ch.charCodeAt(0))));
    const cell = this.map.shapes.cell;
    const cols = kept[0];
    const { left, top } = this.bounds(name);
    const det = a * d - b * c;
    return (x, y) => {
      const u = x - tx;
      const v = y - ty;
      const i = Math.floor(((d * u - c * v) / det - left) / cell);
      const j = Math.floor(((a * v - b * u) / det - top) / cell);
      if (i < 0 || j < 0 || i >= cols) return false;
      const n = j * cols + i;
      return (((bits[n >> 3] ?? 0) >> (n & 7)) & 1) === 1;
    };
  }

  /**
   * The part's corners, `cols` by `rows` cells of them, placed by `m`: world points and sheet
   * coordinates, row by row from the top left, appended to `xy` and `uv`.
   */
  grid(name: string, [a, b, c, d, tx, ty]: Placed, cols: number, rows: number, xy: number[], uv: number[]): void {
    const [x, y, w, h, ox, oy, k] = this.frame(name);
    const [sw, sh] = this.size;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const px = ox + ((w / k) * i) / cols;
        const py = oy + ((h / k) * j) / rows;
        xy.push(a * px + c * py + tx, b * px + d * py + ty);
        uv.push((x + (w * i) / cols) / sw, (y + (h * j) / rows) / sh);
      }
    }
  }

  private frame(name: string): MapData['atlas']['frames'][string] {
    const f = this.frames[name] ?? this.alone[name];
    if (!f) throw new Error(`The map's sheet has no part "${name}"`);
    return f;
  }
}

/** The triangles of a grid of `cols` by `rows` cells whose first corner is number `from`. */
export function gridTriangles(cols: number, rows: number, from: number, out: number[]): void {
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const at = from + j * (cols + 1) + i;
      out.push(at, at + 1, at + cols + 2, at, at + cols + 2, at + cols + 1);
    }
  }
}
