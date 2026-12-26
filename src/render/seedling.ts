import { Container, Graphics, type Sprite } from 'pixi.js';
import { growth, PLANT_LEAVES, type Growth } from './breeze';
import type { Sheet } from './sheet';

/** The stem as Astra draws it: a green line in an ink one. */
const INK = 0x464638;
const GREEN = 0x90bd54;

/** The plant in a tub (D-128): a shoot that unrolls out of the earth, opens leaf by leaf, and flowers. */
export class Seedling {
  readonly root = new Container({ eventMode: 'none' });
  private readonly stem = new Graphics();
  private readonly leaves: Sprite[];

  constructor(sheet: Sheet) {
    this.leaves = Array.from({ length: PLANT_LEAVES }, (_, i) => sheet.sprite(`plant_${i + 1}`));
    this.root.addChild(this.stem, ...this.leaves);
  }

  /** How high its tip stands now, before the wind, about its root. */
  height = 0;

  /** Grown as far as `m` (`GROWTH`), in the wind at `t` seconds, `x` along its way (null: still). */
  show(m: number, t: number | null, x: number): Growth {
    const g = growth(m, t, x);
    this.root.scale.set(g.scale);
    this.root.rotation = g.angle;
    this.height = -g.y * g.scale;
    this.stem.clear();
    if (g.thick > 0) {
      for (const [color, width] of [[INK, 16], [GREEN, 7]] as const) this.stem.moveTo(0, 0).quadraticCurveTo(g.cx, g.cy, g.x, g.y).stroke({ color, width: width * g.thick, cap: 'round', join: 'round' });
    }
    this.leaves.forEach((s, i) => {
      const l = g.leaves[i]!;
      s.visible = Math.abs(l.across) > 0.01;
      s.position.set(l.x, l.y);
      s.scale.set(l.across, l.up);
      s.rotation = l.angle;
    });
    return g;
  }
}
