import { Container, FillGradient, Graphics } from 'pixi.js';
import type { TrailCloth } from '../content/artData';

// The picnic cloth of Toast Hill (D-139; Astra's design): a checked cloth seen along the ground, so its
// squares widen toward us. It is drawn here and is no picture, since squares light up under the friends.

type XY = readonly [number, number];
/** The threads of the fringe under each square. */
const THREADS = 8;

export class Cloth {
  readonly root = new Container({ eventMode: 'none' });
  private readonly checks = new Graphics();
  private readonly glow = new Graphics();
  /** Above the glow, so that they frame a hot square. */
  private readonly seams = new Graphics();
  private readonly hem = new Graphics();
  private readonly hot: FillGradient;
  private shown = '';
  private lit = '';

  constructor(private readonly about: TrailCloth) {
    this.root.addChild(this.checks, this.glow, this.seams, this.hem);
    const middle = { x: 0.5, y: 0.5 };
    const colorStops = about.hot.map(([at, color]) => ({ offset: Number(at), color }));
    this.hot = new FillGradient({ type: 'radial', center: middle, innerRadius: 0, outerCenter: middle, outerRadius: 0.62, colorStops, textureSpace: 'local' });
  }

  /** How wide a square is at `y`. */
  wide(y: number): number {
    const { rows, far, near } = this.about;
    return far + ((near - far) * (y - rows[0]!)) / (rows.at(-1)! - rows[0]!);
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
    const now = [moved, left, right].map((n) => n.toFixed(3)).join();
    if (now === this.shown) return;
    this.shown = now;
    const { rows, middle, checks, seam, hem } = this.about;
    const [top, bottom] = [rows[0]!, rows.at(-1)!];
    // The first and last square to be seen: at the far edge, where they are narrowest.
    const [from, to] = [left, right].map((x, i) => Math.floor((x - middle) / this.wide(top) + moved) + i) as [number, number];
    const g = this.checks.clear();
    for (let r = 0; r < rows.length - 1; r++) {
      // Gingham: the lightest where no coloured stripe runs, the darkest where two cross.
      g.rect(left, rows[r]!, right - left, rows[r + 1]! - rows[r]!).fill(checks[r % 2]!);
      for (let c = from; c < to; c++) if (c % 2) g.poly(this.quad(r, c, moved)).fill(checks[1 + (r % 2)]!);
    }
    const l = this.seams.clear();
    const lines = (across: boolean) => {
      if (across) for (const y of rows.slice(1, -1)) l.moveTo(left, y).lineTo(right, y);
      else for (let c = from; c <= to; c++) l.moveTo(middle + (c - moved) * this.wide(top), top).lineTo(middle + (c - moved) * this.wide(bottom), bottom);
      return l;
    };
    for (const across of [false, true]) lines(across).stroke({ width: 7.5, color: seam.soft });
    for (const across of [false, true]) lines(across).stroke({ width: 1.2, color: seam.line });

    const h = this.hem.clear();
    // Threads that go along with the cloth, a little uneven.
    const low = bottom + 2;
    const each = this.wide(low) / THREADS;
    for (let i = Math.floor((left - middle) / each + moved * THREADS); middle + i * each - moved * this.wide(low) < right; i++) {
      const x = middle + i * each - moved * this.wide(low);
      h.moveTo(x, low).lineTo(x + (x - middle) * 0.016, low + 9 + (((i % 3) + 3) % 3));
    }
    h.stroke({ width: 2.6, color: hem.threads, cap: 'round' });
    for (const y of [top - 4, bottom - 8]) h.rect(left - 4, y, right - left + 8, 9).fill(hem.band).stroke({ width: 2, color: hem.ink });
  }

  /** The squares these stand on glow, `strength` 0 to 1; none: all is cool. */
  heat(at: readonly XY[], strength: number): void {
    const now = at.join();
    if (now !== this.lit) {
      this.lit = now;
      this.glow.clear();
      for (const p of at) this.glow.poly(this.quad(...this.squareOf(p))).fill(this.hot);
    }
    this.glow.alpha = strength;
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.hot.destroy();
  }
}
