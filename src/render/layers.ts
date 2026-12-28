import { Container, FillGradient, Graphics } from 'pixi.js';

// What the trails' scenery is made of (D-137, D-139): layers that pass at different speeds, in the
// lane's units, 412 across on a phone. It goes round for ever: whatever leaves on one side comes back
// on the other.

/** Drawings by name: a sprite about the drawing's own origin, and how far it reaches from there. */
export interface Parts {
  sprite(name: string): Container;
  bounds(name: string): { left: number; top: number; right: number; bottom: number };
}

export interface Layer {
  root: Container;
  /** Of the lane's own speed. */
  speed: number;
  /** What stands at its own place, `x`, and how far it reaches to either side. */
  things: { node: Container; x: number; reach: number }[];
}

/** From the top of the lane's screen down to where the ground begins, and the ground's colour at its end. */
export interface Sky {
  stops: { offset: number; color: string }[];
  /** Where the sky ends, and where nothing but `ground` is left. */
  to: number;
  under: number;
  ground: string;
}

export abstract class Layers {
  readonly root = new Container({ eventMode: 'none' });
  private readonly sky = new Graphics();
  protected readonly layers: Layer[] = [];
  private seed = 118;
  private shown = '';
  private covered = '';
  private readonly dusk: FillGradient;

  constructor(
    protected readonly parts: Parts,
    /** After this far it is the same again. */
    protected readonly round: number,
    private readonly about: Sky,
  ) {
    this.dusk = new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: about.to }, colorStops: about.stops, textureSpace: 'global' });
    this.root.addChild(this.sky);
  }

  /** What is on screen, from `left` to `right` and `top` to `bottom`, after walking `shift`. */
  update(shift: number, left: number, right: number, top: number, bottom: number): void {
    const now = [shift, left, right, top, bottom].map((n) => n.toFixed(2)).join();
    if (now === this.shown) return;
    this.shown = now;
    for (const l of this.layers) {
      const by = shift * l.speed;
      for (const t of l.things) {
        const x = left - t.reach + mod(t.x - by - left + t.reach, this.round);
        t.node.x = x;
        t.node.visible = x - t.reach < right;
      }
    }
    const room = [left, right, top, bottom].map(Math.round).join();
    if (room === this.covered) return;
    this.covered = room;
    const w = right - left;
    this.sky.clear();
    const { stops, to, under, ground } = this.about;
    this.sky.rect(left, top, w, 1 - Math.min(0, top)).fill(stops[0]!.color).rect(left, 0, w, to + 23).fill(this.dusk).rect(left, under, w, Math.max(0, bottom - under + 20)).fill(ground);
  }

  protected layer(speed: number): Layer {
    const l = { root: new Container(), speed, things: [] };
    this.layers.push(l);
    this.root.addChild(l.root);
    return l;
  }

  protected add(l: Layer, node: Container, x: number, y: number, reach: number): void {
    node.y = y;
    l.root.addChild(node);
    l.things.push({ node, x, reach });
  }

  protected part(l: Layer, name: string, x: number, y: number, scale: number, turn = 0): void {
    const s = this.parts.sprite(name);
    s.scale.set(scale);
    s.rotation = turn;
    const b = this.parts.bounds(name);
    this.add(l, s, x, y, Math.max(-b.left, b.right, turn ? -b.top : 0) * scale + 2);
  }

  /** Ground from `y` down, with an uneven edge that meets itself again. */
  protected band(l: Layer, y: number, colour: string, uneven: number): void {
    const step = 14.07;
    // In fours, for the four pieces.
    const n = 4 * Math.round(this.round / step / 4);
    const edge: number[] = [];
    const waves = (x: number) => Math.sin((x / this.round) * 2 * Math.PI * 5) + Math.sin((x / this.round) * 2 * Math.PI * 12) * 0.35;
    for (let i = 0; i < n; i++) edge.push(waves((i * this.round) / n) * uneven + (this.random() - 0.5) * uneven * 0.46);
    // In four pieces, each a little wide, so that none is far off the screen.
    for (let k = 0; k < 4; k++) {
      const g = new Graphics();
      const from = (k * n) / 4;
      const points = [-this.round / 8 - 0.6, 700];
      for (let i = 0; i <= n / 4; i++) points.push(-this.round / 8 + (i * this.round) / n + (i === 0 ? -0.6 : i === n / 4 ? 0.6 : 0), edge[(from + i) % n]!);
      points.push(this.round / 8 + 0.6, 700);
      this.add(l, g.poly(points).fill(colour), (k * this.round) / 4 + this.round / 8, y, this.round / 8 + 1);
    }
  }

  protected random(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.dusk.destroy();
  }
}

const mod = (a: number, b: number) => ((a % b) + b) % b;
