import { Container, FillGradient, Graphics } from 'pixi.js';
import type { TrailCloth } from '../content/artData';

// The picnic cloth of Toast Hill (D-139; Astra's design): a checked cloth seen across the ground, so its
// squares widen toward us. It is drawn here and not as a picture, since squares light up under the friends.

type XY = readonly [number, number];
/** How far beyond the screen it is drawn, in squares. */
const SPARE = 1;

export class Cloth {
  readonly root = new Container({ eventMode: 'none' });
  private readonly checks = new Graphics();
  private readonly glow = new Graphics();
  private readonly hot: FillGradient;
  private shown = '';
  private lit = '';

  constructor(private readonly about: TrailCloth) {
    this.root.addChild(this.checks, this.glow);
    const [middle, edge] = about.hot;
    this.hot = new FillGradient({ type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.62, colorStops: [{ offset: 0, color: middle }, { offset: 1, color: edge }], textureSpace: 'local' });
  }

  /** How wide a square is at `y`, in the lane's units. */
  wide(y: number): number {
    const { far, near, rows } = this.about;
    const [top, bottom] = [rows[0]!, rows.at(-1)!];
    return far + ((near - far) * (y - top)) / (bottom - top);
  }

  /** The square somebody stands on when the cloth is at rest: its row and its column. */
  squareOf([x, y]: XY): [row: number, column: number] {
    const { rows, middle } = this.about;
    const row = rows.findIndex((top, i) => y >= top && y < (rows[i + 1] ?? Infinity));
    return [Math.max(0, Math.min(rows.length - 2, row)), Math.floor((x - middle) / this.wide(y))];
  }

  private quad(row: number, column: number, moved = 0): number[] {
    const { rows, middle } = this.about;
    const [t, b] = [rows[row]!, rows[row + 1]!];
    const at = (u: number, y: number) => [middle + (u - moved) * this.wide(y), y];
    return [...at(column, t), ...at(column + 1, t), ...at(column + 1, b), ...at(column, b)];
  }

  /** `moved`: how many squares they have walked over it; from `left` to `right` is on screen. */
  update(moved: number, left: number, right: number): void {
    const key = [moved, left, right].map((n) => n.toFixed(3)).join();
    if (key === this.shown) return;
    this.shown = key;
    const { rows, middle, light, mid, dark, seam, edge } = this.about;
    const g = this.checks.clear();
    const [top, bottom] = [rows[0]!, rows.at(-1)!];
    g.rect(left, bottom, right - left, 9).fill(edge.shade);
    for (let r = 0; r < rows.length - 1; r++) {
      const w = this.wide(rows[r]!);
      const [from, to] = [Math.floor((left - middle) / w + moved) - SPARE, Math.ceil((right - middle) / w + moved) + SPARE];
      const y = rows[r]!;
      const h = rows[r + 1]! - y;
      // Gingham: dark where two coloured stripes cross, middling where there is one.
      g.rect(left, y, right - left, h).fill(r % 2 ? mid : light);
      for (let c = from; c < to; c++) if (c % 2 === 0) g.poly(this.quad(r, c, moved)).fill(r % 2 ? dark : mid);
    }
    // The seams: along, then down.
    for (const y of rows.slice(1, -1)) g.rect(left, y - 1.5, right - left, 3).fill(seam);
    const w = this.wide(top);
    for (let c = Math.floor((left - middle) / w + moved) - SPARE; c <= Math.ceil((right - middle) / w + moved) + SPARE; c++) {
      g.moveTo(middle + (c - moved) * w, top).lineTo(middle + (c - moved) * this.wide(bottom), bottom);
    }
    g.stroke({ width: 3, color: seam });
    for (const [y, tall] of [[top - 7, 9], [bottom - 2, 9]] as const) g.rect(left, y, right - left, tall).fill(edge.band).rect(left, y - 1, right - left, 2).fill(edge.ink).rect(left, y + tall, right - left, 2).fill(edge.ink);
  }

  /** The squares these stand on glow, `strength` 0 to 1; none: they are cool. */
  heat(at: readonly XY[], strength: number): void {
    const key = at.length ? `${at.join()}|${strength.toFixed(2)}` : '';
    if (key === this.lit) return;
    this.lit = key;
    this.glow.clear();
    for (const p of at) {
      const q = this.quad(...this.squareOf(p));
      this.glow.poly(q).fill(this.hot).poly(q).stroke({ width: 3, color: this.about.hot[2] });
    }
    this.glow.alpha = strength;
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.hot.destroy();
  }
}
