import { type Container } from 'pixi.js';
import type { TrailPlace } from '../content/artData';
import { Cloth } from './cloth';
import { Layers, type Parts } from './layers';

// A trail's place as Astra composed it (D-139, art/data/trail_places_v1.json): which drawing stands
// where, in layers from the back to the front.

/** How many squares of a cloth a walk crosses: after two it is the same again. */
const SQUARES = 2;

export class Place extends Layers {
  /** What turns, and how long once round takes, in seconds. */
  private readonly wheels: { node: Container; seconds: number }[] = [];

  readonly cloth: Cloth | null = null;

  constructor(
    parts: Parts,
    about: TrailPlace,
    prefix: string,
    /** How far a walk to the next stop goes. */
    private readonly walk: number,
  ) {
    const first = Math.min(...about.layers.flatMap((l) => l.bands.map((b) => b.y)));
    const last = Math.max(...about.layers.flatMap((l) => l.bands.map((b) => b.y)));
    super(parts, about.round, { stops: about.sky.map(([at, color]) => ({ offset: Number(at), color })), to: first, under: last + 20, ground: about.ground });
    for (const l of about.layers) {
      if (about.cloth && l === about.layers.at(-1)) this.root.addChild((this.cloth = new Cloth(about.cloth)).root);
      const layer = this.layer(l.speed);
      for (const b of l.bands) this.band(layer, b.y, b.colour, b.uneven);
      for (const t of l.things) {
        this.part(layer, `${prefix}${t.part}`, t.x, t.y, t.scale, (t.turn * Math.PI) / 180);
        if (t.spin) this.wheels.push({ node: layer.things.at(-1)!.node, seconds: t.spin });
      }
    }
  }

  override update(shift: number, left: number, right: number, top: number, bottom: number): void {
    super.update(shift, left, right, top, bottom);
    this.cloth?.update((shift / this.walk) * SQUARES, left, right);
  }

  /** How fast the ground passes at `y`, of the lane's own speed. */
  pace(y: number): number {
    return this.cloth ? (this.cloth.wide(y) * SQUARES) / this.walk : 1;
  }

  override destroy(): void {
    this.cloth?.destroy();
    super.destroy();
  }

  /** Whatever turns, `clock` seconds on. */
  turn(clock: number): void {
    for (const w of this.wheels) w.node.rotation = ((clock / w.seconds) % 1) * 2 * Math.PI;
  }
}
