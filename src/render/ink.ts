import { Mesh, MeshGeometry, Texture } from 'pixi.js';
import { BOIL, wobble } from './boil';
import { gridTriangles } from './sheet';

/** The most corners Pixi still draws together with its neighbours. */
const MOST = 100;
/** About how far apart the corners are, in source px: closer than the wobble's own waves. */
const CELL_PX = 24;

/** Each drawing's meshes, by where it is anchored: one still, and one for each redraw (D-108). */
const made = new WeakMap<Texture, Map<string, MeshGeometry[]>>();

/** `variant` -1 is the art as drawn; 0 up are its redraws. */
function geometryFor(t: Texture, ax: number, ay: number, variant: number): MeshGeometry {
  let all = made.get(t);
  if (!all) made.set(t, (all = new Map()));
  const key = `${ax}:${ay}`;
  let list = all.get(key);
  if (!list) all.set(key, (list = []));
  return (list[variant + 1] ??= build(t, ax, ay, variant));
}

function build(t: Texture, ax: number, ay: number, variant: number): MeshGeometry {
  const o = t.orig;
  const box = t.trim ?? { x: 0, y: 0, width: o.width, height: o.height };
  let cols = 1;
  let rows = 1;
  if (variant >= 0) {
    cols = Math.max(1, Math.ceil(box.width / CELL_PX));
    rows = Math.max(1, Math.ceil(box.height / CELL_PX));
    while ((cols + 1) * (rows + 1) > MOST) {
      if (cols > rows) cols--;
      else rows--;
    }
  }
  const xy: number[] = [];
  const uv: number[] = [];
  const triangles: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = box.x + (box.width * i) / cols;
      const y = box.y + (box.height * j) / rows;
      const [dx, dy] = variant >= 0 ? wobble(x, y, variant) : [0, 0];
      xy.push(x - ax * o.width + dx, y - ay * o.height + dy);
      uv.push(i / cols, j / rows);
    }
  }
  gridTriangles(cols, rows, 0, triangles);
  return new MeshGeometry({ positions: Float32Array.from(xy), uvs: Float32Array.from(uv), indices: Uint32Array.from(triangles) });
}

/**
 * One of a kid's drawings: used as a sprite is, but its outline can redraw itself (line boil,
 * D-108). The shapes are worked out once for each drawing and shared, so a redraw costs nothing
 * but the change, and no pass over the screen.
 */
export class InkSprite extends Mesh<MeshGeometry> {
  private ax = 0;
  private ay = 0;
  private variant = -1;

  constructor(texture: Texture = Texture.EMPTY) {
    super({ geometry: geometryFor(texture, 0, 0, -1), texture });
  }

  setAnchor(x: number, y: number): void {
    [this.ax, this.ay] = [x, y];
    this.shape();
  }

  /** A finger hits its whole canvas, as it hits a sprite's, not only the ink: small kids stay easy to pick up. */
  override containsPoint(p: { x: number; y: number }): boolean {
    const { width, height } = this.texture.orig;
    const x = p.x + this.ax * width;
    const y = p.y + this.ay * height;
    return x >= 0 && x <= width && y >= 0 && y <= height;
  }

  /** Shows another drawing. */
  show(texture: Texture): void {
    if (this.texture === texture) return;
    this.texture = texture;
    this.shape();
  }

  /** Shows redraw `variant` of its drawing; -1: as drawn. */
  redraw(variant: number): void {
    if (this.variant === variant) return;
    this.variant = variant;
    this.shape();
  }

  private shape(): void {
    const g = geometryFor(this.texture, this.ax, this.ay, this.variant < 0 ? -1 : this.variant % BOIL.variants);
    if (this.geometry !== g) this.geometry = g;
  }
}
