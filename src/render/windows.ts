import type { Container, Sprite } from 'pixi.js';
import { type Lamp, paneOver } from './night';
import type { Sheet } from './sheet';

/** The radius of Astra's pool of light, on its drawing. */
const BEAM = 15;

/**
 * The cottage's windows and the lantern, lit in rain, mist and a night of stars (D-130). Unlike a
 * Rare's nightfall (night.ts) they are on the map itself, each sorted by where its wall stands: a
 * kid in front of the cottage is in front of its light too.
 */
export class Windows {
  private lights: { lamp: Lamp; pane: Sprite | null; glow: Sprite }[] = [];
  private of = '';

  constructor(
    private readonly sheet: Sheet,
    private readonly layer: Container,
  ) {}

  /** Every light there is, for the scene to leave in its own colour. */
  get nodes(): Sprite[] {
    return this.lights.flatMap((l) => (l.pane ? [l.pane, l.glow] : [l.glow]));
  }

  /** One frame: `lit` 0 to 1; `drawing`: which cottage stands there; a pane goes out over a kid behind it (D-045). */
  update(lit: number, drawing: string, lamps: () => Lamp[], dt: number, kids: readonly { x: number; y: number; faceX: number; faceY: number }[]): void {
    if (lit <= 0 && this.lights.length === 0) return;
    if (lit > 0 && drawing !== this.of) {
      this.clear();
      this.of = drawing;
      for (const lamp of lamps()) {
        const ground = lamp.ground ?? lamp.y;
        const put = (part: string, across: number, up: number, above: number) => {
          const s = this.sheet.sprite(part);
          s.position.set(lamp.x, lamp.y);
          s.scale.set(across, up);
          s.zIndex = ground + above;
          this.layer.addChild(s);
          return s;
        };
        const glow = put('weather_beam', lamp.glow.across / BEAM, lamp.glow.up / BEAM, 2.6);
        // A pool on the grass lies under everyone.
        if (lamp.pool) glow.zIndex = -1e6;
        const { pane } = lamp;
        this.lights.push({ lamp, glow, pane: pane ? put(`weather_${pane.part}`, pane.across / pane.r, pane.up / pane.r, 2.5) : null });
      }
    }
    if (lit <= 0) return this.clear();
    for (const { lamp, pane, glow } of this.lights) {
      glow.alpha = lit;
      if (!pane) continue;
      const want = kids.some((k) => paneOver(lamp, k)) ? 0 : lit;
      pane.alpha += (want - pane.alpha) * (1 - Math.exp(-dt / 0.06));
    }
  }

  private clear(): void {
    for (const s of this.nodes) s.destroy();
    this.lights = [];
    this.of = '';
  }
}
