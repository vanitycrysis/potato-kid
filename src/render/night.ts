import { ColorMatrixFilter, Container, Graphics, Sprite, Texture } from 'pixi.js';

/** Something that shines once it is dark: a lit pane of radius `r`, or none; its glow's half sides. */
export interface Lamp {
  x: number;
  y: number;
  pane: { across: number; up: number; /** Its drawing for the weather (windows.ts), and that one's radius. */ part: string; r: number; /** The flowers in its window box, before the glass. */ box?: { y: number; across: number; up: number } } | null;
  glow: { across: number; up: number };
  /** A pane's wall stands here: a kid lower down is before it, one higher up behind it. */
  ground?: number;
  /** Light on the grass, under everyone. */
  pool?: boolean;
}

/** Half a kid's width, and its height, in world px: a large one's. */
const KID = { across: 75, up: 165 };
/** Half its face, hood and all. */
const FACE = { across: 44, up: 34 };

/**
 * Whether a lit pane would lie over this kid: on any of it when it walks before the wall, on its
 * face when it is behind, where the wall fades for it (D-045; Codex review, #166).
 */
export function paneOver(l: Lamp, k: { x: number; y: number; faceX: number; faceY: number }): boolean {
  if (!l.pane) return false;
  const { across, up } = l.pane;
  if (k.y >= (l.ground ?? l.y)) return Math.abs(k.x - l.x) < KID.across + across && l.y - up < k.y && l.y + up > k.y - KID.up;
  return Math.abs(k.faceX - l.x) < FACE.across + across && Math.abs(k.faceY - l.y) < FACE.up + up;
}

/** Whether a lamp's light would lie over the face of a kid behind it: the light is sorted by its wall. */
export function glowOver(l: Lamp, k: { y: number; faceX: number; faceY: number }): boolean {
  return k.y < (l.ground ?? l.y) && Math.abs(k.faceX - l.x) < FACE.across + l.glow.across && Math.abs(k.faceY - l.y) < FACE.up + l.glow.up;
}

/**
 * Nightfall for a Rare (D-126; Astra's art/field-notes/evening.py): the garden in night ink under a
 * blue twilight, its windows and lantern lit. It is up only while the popup is, and costs nothing
 * by day: no filter is set and nothing of it is on the stage.
 */
export class Night {
  /** Night ink, as rows of a colour matrix over red, green, blue, alpha and one. */
  // prettier-ignore
  private static readonly INK = [
    0.76, -0.21, -0.23, 0, 0,
    -0.28, 0.88, -0.22, 0, 0,
    -0.03, 0.12, 0.63, 0, 0.105,
    0, 0, 0, 1, 0,
  ] as const;
  private readonly ink = new ColorMatrixFilter();
  private readonly sky: Sprite;
  private readonly lamps = new Container({ label: 'nightLamps', eventMode: 'none' });
  private readonly panes: { lamp: Lamp; node: Container }[] = [];
  private glow: Texture | null = null;
  private dark = 0;

  /** `world`: what darkens, placed by the camera; `stage`: where the sky and the lamps go, over it. */
  constructor(
    private readonly stage: Container,
    private readonly world: Container,
    private readonly lights: () => Lamp[],
  ) {
    this.ink.matrix = [...Night.INK];
    this.sky = new Sprite({ texture: Texture.EMPTY, eventMode: 'none', label: 'nightSky' });
  }

  /** How dark it is, 0 to 1. */
  get level(): number {
    return this.dark;
  }

  set(k: number): void {
    if (k === this.dark) return;
    const [was, is] = [this.dark > 0, k > 0];
    this.dark = k;
    if (is && !was) this.fall();
    if (!is && was) this.lift();
    this.ink.alpha = k;
    this.sky.alpha = 0.32 * k;
    this.lamps.alpha = k;
  }

  /** Each frame: over the whole screen, and the lamps where the camera has them. A pane goes out over a kid. */
  update(width: number, height: number, dt: number, kids: readonly { x: number; y: number; faceX: number; faceY: number }[]): void {
    if (this.dark === 0) return;
    for (const { lamp, node } of this.panes) node.alpha += ((kids.some((k) => paneOver(lamp, k)) ? 0 : 1) - node.alpha) * (1 - Math.exp(-dt / 0.06));
    this.sky.setSize(width, height);
    this.lamps.position.copyFrom(this.world.position);
    this.lamps.scale.copyFrom(this.world.scale);
    this.lamps.pivot.copyFrom(this.world.pivot);
  }

  private fall(): void {
    if (!this.glow) {
      this.glow = paint(64, 64, (g) => {
        const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        r.addColorStop(0, 'rgba(255, 189, 71, 0.67)');
        r.addColorStop(0.49, 'rgba(255, 157, 57, 0.24)');
        r.addColorStop(1, 'rgba(255, 151, 71, 0)');
        return r;
      });
      this.sky.texture = paint(1, 128, (g) => {
        const l = g.createLinearGradient(0, 0, 0, 128);
        for (const [at, colour] of [[0, '#123288'], [0.42, '#243bb8'], [0.79, '#533293'], [1, '#352178']] as const) l.addColorStop(at, colour);
        return l;
      });
    }
    for (const l of this.lights()) {
      const glow = new Sprite({ texture: this.glow, anchor: 0.5 });
      glow.position.set(l.x, l.y);
      glow.setSize(2 * l.glow.across, 2 * l.glow.up);
      const node = new Container();
      node.addChild(glow);
      this.lamps.addChild(node);
      if (!l.pane) continue;
      this.panes.push({ lamp: l, node });
      const { across, up } = l.pane;
      const line = { color: 0x644339, width: 0.17 * up };
      node.addChild(
        new Graphics()
          .ellipse(l.x, l.y, across, up)
          .fill(0xffe396)
          .moveTo(l.x - across, l.y)
          .lineTo(l.x + across, l.y)
          .stroke(line)
          .moveTo(l.x, l.y - up)
          .lineTo(l.x, l.y + up)
          .stroke(line),
      );
    }
    this.world.filters = [this.ink];
    this.stage.addChild(this.sky, this.lamps);
  }

  private lift(): void {
    this.world.filters = [];
    this.stage.removeChild(this.sky, this.lamps);
    this.panes.length = 0;
    for (const c of this.lamps.removeChildren()) c.destroy({ children: true });
  }
}

export function paint(width: number, height: number, fill: (g: CanvasRenderingContext2D) => CanvasGradient): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  g.fillStyle = fill(g);
  g.fillRect(0, 0, width, height);
  return Texture.from(canvas);
}
