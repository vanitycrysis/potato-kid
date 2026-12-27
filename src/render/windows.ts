import { type Container, Sprite, type Texture } from 'pixi.js';
import { glowOver, type Lamp, paint, paneOver } from './night';
import type { Sheet } from './sheet';
import { LIT } from './washed';

/** The light is sorted this much before its wall, just before the pane. */
const GLOW_OVER = 2.6;

/** A soft pool of light: the colours of Astra's `beam`, whose three rings would show as steps this large. */
let soft: Texture | null = null;
function beam(): Texture {
  return (soft ??= paint(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, colour] of [[0, 'rgba(255, 208, 100, 0.4)'], [0.3, 'rgba(255, 203, 92, 0.3)'], [0.6, 'rgba(255, 188, 72, 0.13)'], [0.82, 'rgba(255, 176, 68, 0.04)'], [1, 'rgba(255, 173, 67, 0)']] as const) r.addColorStop(at, colour);
    return r;
  }));
}

/**
 * The cottage's windows and the lantern, lit in rain, mist and a night of stars (D-130). Unlike a
 * Rare's nightfall (night.ts) they are on the map itself, each sorted by where its wall stands: a
 * kid in front of the cottage is in front of its light too.
 */
export class Windows {
  private lights: { lamp: Lamp; pane: Sprite | null; box: Sprite | null; glow: Sprite }[] = [];
  private of = '';

  constructor(
    private readonly sheet: Sheet,
    private readonly layer: Container,
  ) {}

  private get nodes(): Sprite[] {
    return this.lights.flatMap((l) => [l.glow, l.pane, l.box].filter((s) => s !== null));
  }

  /** One frame: `lit` 0 to 1; `drawing`: which cottage stands there; a pane and its light go out over a kid behind them (D-045); one before the wall is drawn before them. */
  update(lit: number, drawing: string, lamps: () => Lamp[], dt: number, kids: readonly { x: number; y: number; faceX: number; faceY: number }[]): void {
    if (lit <= 0 && this.lights.length === 0) return;
    if (lit > 0 && drawing !== this.of) {
      this.clear();
      this.of = drawing;
      for (const lamp of lamps()) {
        const ground = lamp.ground ?? lamp.y;
        const put = (s: Sprite, across: number, up: number, above: number, y = lamp.y) => {
          s.position.set(lamp.x, y);
          s.scale.set(across, up);
          s.zIndex = ground + above;
          this.layer.addChild(s);
          return s;
        };
        const light = new Sprite({ texture: beam(), anchor: 0.5, eventMode: 'none', label: LIT });
        const glow = put(light, lamp.glow.across / 64, lamp.glow.up / 64, GLOW_OVER);
        // A pool on the grass lies under everyone.
        if (lamp.pool) glow.zIndex = -1e6;
        const { pane } = lamp;
        const glass = pane && put(this.sheet.sprite(`weather_${pane.part}`), pane.across / pane.r, pane.up / pane.r, 2.5);
        if (glass) glass.label = LIT;
        // The flowers in its box stand before the glass, by night as by day.
        const box = pane?.box ? put(this.sheet.sprite('window_flowers'), pane.box.across, pane.box.up, 2.55, pane.box.y) : null;
        this.lights.push({ lamp, glow, pane: glass, box });
      }
    }
    if (lit <= 0) return this.clear();
    for (const { lamp, pane, box, glow } of this.lights) {
      const ease = 1 - Math.exp(-dt / 0.06);
      // Its light is on the wall as the pane is, and goes out over a face behind it too.
      const behind = kids.filter((k) => k.y < (lamp.ground ?? lamp.y) + GLOW_OVER);
      glow.alpha += ((!lamp.pool && behind.some((k) => paneOver(lamp, k) || glowOver(lamp, k)) ? 0 : lit) - glow.alpha) * ease;
      if (!pane) continue;
      const want = behind.some((k) => paneOver(lamp, k)) ? 0 : lit;
      pane.alpha += (want - pane.alpha) * ease;
      if (box) box.alpha = Math.min(1, 4 * pane.alpha);
    }
  }

  private clear(): void {
    for (const s of this.nodes) s.destroy();
    this.lights = [];
    this.of = '';
  }
}
