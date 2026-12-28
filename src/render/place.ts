import { type Container } from 'pixi.js';
import type { TrailPlace } from '../content/artData';
import { Layers, type Parts } from './layers';

// A trail's place as Astra composed it (D-139, art/data/trail_places_v1.json): which drawing stands
// where, in layers from the back to the front.

export class Place extends Layers {
  /** What turns, and how long once round takes, in seconds. */
  private readonly wheels: { node: Container; seconds: number }[] = [];

  constructor(parts: Parts, about: TrailPlace, prefix: string) {
    const first = Math.min(...about.layers.flatMap((l) => l.bands.map((b) => b.y)));
    const last = Math.max(...about.layers.flatMap((l) => l.bands.map((b) => b.y)));
    super(parts, about.round, { stops: about.sky.map(([at, color]) => ({ offset: Number(at), color })), to: first, under: last + 20, ground: about.ground });
    for (const l of about.layers) {
      const layer = this.layer(l.speed);
      for (const b of l.bands) this.band(layer, b.y, b.colour, b.uneven);
      for (const t of l.things) {
        this.part(layer, `${prefix}${t.part}`, t.x, t.y, t.scale, (t.turn * Math.PI) / 180);
        if (t.spin) this.wheels.push({ node: layer.things.at(-1)!.node, seconds: t.spin });
      }
    }
  }

  /** Whatever turns, `clock` seconds on. */
  turn(clock: number): void {
    for (const w of this.wheels) w.node.rotation = ((clock / w.seconds) % 1) * 2 * Math.PI;
  }
}
