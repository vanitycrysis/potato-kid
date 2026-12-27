import { Container, Graphics, type Sprite, type Texture } from 'pixi.js';
import type { MapData } from '../content/artData';
import { LIT } from './washed';
import { butterfly, ease, lanternSwing } from './breeze';
import { Ground } from './ground';
import { Bending, coverOf, FADED, reshape, Scenery, type Cover, type Hidden } from './scenery';
import { Sheet } from './sheet';
import type { Lamp } from './night';
import { Windows } from './windows';

/** The cottage's drawing by Garden level, and how the level stretches it: [part, across, up]. */
const COTTAGES = [
  { from: 10, part: 'cottage_10', across: 1.03, up: 1.17 },
  { from: 5, part: 'cottage_5', across: 1, up: 1 },
  { from: 0, part: 'cottage_1', across: 0.72, up: 0.7 },
] as const;
/** The roof's sprout on the level 5 cottage, and the door's hinge and arch. */
const ROOF = { x: -5, y: -279, scale: 0.82 };
/** Its lit windows: middles and radii, on the drawing. The roof's is there from level 5. */
const PANES = [
  { x: -102, y: -82, r: 22, from: 0, part: 'pane' },
  { x: 104, y: -82, r: 22, from: 0, part: 'pane' },
  { x: 0, y: -83, r: 19, from: 0, part: 'porthole' },
  { x: 0, y: -171, r: 22, from: 5, part: 'porthole' },
];
const DOOR = { hinge: -49, half: 50, top: -128, step: -10 };
/** Seconds the door takes to open or shut. */
export const DOOR_SECONDS = 0.7;

/**
 * The cottage kids come out of: it grows with the Garden's level, and its door opens for each one.
 * The dark inside its doorway is drawn apart, a little farther off: a kid coming out, and the door,
 * are between the two.
 */
export class Cottage {
  readonly root = new Container({ label: 'cottage' });
  private readonly front = new Container({ label: 'cottageFront' });
  private house: Sprite | null = null;
  private inside: Sprite | null = null;
  private part = '';
  private across = 1;
  private up = 1;
  private readonly door: Container;
  private readonly sprout: Bending;
  private readonly shadow: Container;
  /** Seconds the door is still wanted open, and how open it is. */
  private wanted = 0;
  private open = 0;

  constructor(
    private readonly sheet: Sheet,
    private readonly at: MapData['garden'],
    layer: Container,
    ground: Container,
  ) {
    this.cover = coverOf(sheet, [this.root, this.front], at.x, at.y, []);
    this.shadow = sheet.shadow('cottage');
    this.shadow.position.set(at.x, at.y);
    ground.addChild(this.shadow);
    for (const node of [this.root, this.front]) {
      node.position.set(at.x, at.y);
      node.scale.set(at.scale);
      node.zIndex = node === this.root ? at.y : at.y + COTTAGE_FRONT;
      node.eventMode = 'none';
      layer.addChild(node);
    }
    this.door = new Container();
    const leaf = sheet.sprite('cottage_door');
    leaf.position.set(-DOOR.hinge, 0);
    this.door.addChild(leaf);
    this.sprout = new Bending(sheet, [{ name: 'sprout', at: [ROOF.scale, 0, 0, ROOF.scale, 0, 0], plant: 'sprout' }], at.x, at.y);
    this.front.addChild(this.door, this.sprout.mesh);
  }

  /** Which cottage stands there. */
  get drawing(): string {
    return this.part;
  }

  /** The house's drawn top, in world units. */
  get top(): number {
    return this.at.y + (this.part ? this.sheet.bounds(this.part).top : -329) * this.at.scale;
  }

  /** Its windows, and a glow over the whole of it, for the night (night.ts). */
  lamps(): Lamp[] {
    const [k, a, u] = [this.at.scale, this.across, this.up];
    const { x, y } = this.at;
    const tall = this.part !== 'cottage_1';
    return [
      { x, y: y - 45 * k * u, pane: null, glow: { across: 240 * k * a, up: 122 * k * u }, ground: y },
      ...PANES.filter((p) => tall || p.from === 0).map((p) => ({ x: x + p.x * k * a, y: y + p.y * k * u, pane: { across: p.r * k * a, up: p.r * k * u, part: p.part, r: p.r, ...(tall && p.part === 'pane' ? { box: { y, across: k * a, up: k * u } } : {}) }, glow: { across: 92 * k * a, up: 88 * k * u }, ground: y })),
    ];
  }

  /** What of it can hide a kid behind it: the house as it is drawn now, so it grows with it. */
  readonly cover: Cover;

  /** The doorway, in world units: a kid still inside shows only through it. */
  doorway(g: Graphics): void {
    const k = this.at.scale;
    const { x, y } = this.at;
    const half = DOOR.half * this.across * k;
    const top = y + DOOR.top * this.up * k;
    g.clear()
      .roundRect(x - half, top, 2 * half, y + DOOR.step * k - top + half, half)
      .fill(0xffffff)
      .rect(x - 300, y + DOOR.step * k, 600, 600)
      .fill(0xffffff);
  }

  /** How large a kid with sides `b` (at scale 1) is drawn in the doorway: it fits, hat and all. */
  fit(b: { left: number; right: number; top: number }): number {
    const k = this.at.scale;
    const wide = Math.max(-b.left, b.right, 1);
    // Its feet stand on the sill; the arch is narrower at its top.
    return Math.min(0.77, (0.9 * DOOR.half * this.across * k) / wide, (0.86 * (DOOR.step - DOOR.top) * this.up * k) / Math.max(1, -b.top));
  }

  /** Keeps the door open for the next `seconds`. */
  openFor(seconds: number): void {
    this.wanted = Math.max(this.wanted, seconds);
  }

  get doorOpen(): number {
    return this.open;
  }

  update(level: number, t: number | null, dt: number): void {
    const c = COTTAGES.find((q) => level >= q.from)!;
    if (c.part !== this.part) {
      this.part = c.part;
      [this.across, this.up] = [c.across, c.up];
      this.house?.destroy();
      this.house = this.sheet.sprite(c.part);
      this.front.addChildAt(this.house, 1);
      this.inside?.destroy();
      this.inside = this.sheet.sprite(c.part.replace('cottage_', 'cottage_inside_'));
      this.root.addChild(this.inside);
      this.sprout.mesh.position.set(ROOF.x * c.across, ROOF.y * c.up);
      this.sprout.mesh.scale.set(c.across, c.up);
      this.shadow.scale.set(this.at.scale * c.across, this.at.scale);
      const k = this.at.scale;
      const leaves = [k * ROOF.scale * c.across, k * ROOF.scale * c.up] as const;
      reshape(this.cover, this.sheet, [
        { name: c.part, at: [k, 0, 0, k, 0, 0] },
        { name: 'sprout', at: [leaves[0], 0, 0, leaves[1], k * ROOF.x * c.across, k * ROOF.y * c.up] },
      ]);
    }
    if (t !== null) this.sprout.update(t);
    this.wanted = Math.max(0, this.wanted - dt);
    this.open = Math.min(1, Math.max(0, this.open + (this.wanted > 0 ? dt : -dt) / DOOR_SECONDS));
    // Shut, the door is all there is to see; the dark behind it would show through a faded one.
    this.root.visible = this.open > 0;
    // It swings into the dark on its left side.
    const swing = ease(this.open);
    this.door.position.set(DOOR.hinge * this.across, 0);
    this.door.scale.set(this.across * (1 - 0.84 * swing), this.up);
    this.door.skew.set(0, 0.1 * swing);
    this.door.tint = swing > 0 ? shade(1 - 0.3 * swing) : 0xffffff;
  }
}

/** How much nearer than the dark inside the house sorts: only a kid coming out gets between them. */
export const COTTAGE_FRONT = 2;

const shade = (v: number) => Math.round(255 * v) * 0x010101;

/** How near the middle of a face a butterfly's wings reach an eye or the mouth. */
const FLIER = { x: 92, y: 56 };
/** Where butterflies live, by the flowers, and how far out of step each is. */
const BUTTERFLIES = [
  { x: 1090, y: 2490, t: 0 },
  { x: 2370, y: 2850, t: 1.7 },
  { x: 1330, y: 3500, t: 2.6 },
  { x: 830, y: 880, t: 0.9 },
  { x: 1900, y: 4660, t: 3.1 },
];

/** Everything of the map but its plots, fields and decorations: ground, water, and what stands there. */
export class MapView {
  readonly sheet: Sheet;
  readonly ground: Ground;
  readonly scenery: Scenery;
  readonly cottage: Cottage;
  readonly windows: Windows;
  /** How much it is weather for butterflies, 0 to 1 (D-130). */
  fair = 1;
  /** What grows behind the fields' beds: over the ground, under the beds and every kid. */
  readonly low = new Container({ label: 'behindBeds', eventMode: 'none' });
  /** Every kid's face this frame. */
  private readonly faces: Hidden[] = [];
  private readonly fliers: { node: Container; wings: Sprite[]; x: number; y: number; t: number }[];
  private readonly lamp: { node: Sprite; flame: Sprite; x: number; y: number; glass: { x: number; y: number }; scale: number } | null = null;

  constructor(map: MapData, textures: ReadonlyMap<string, Texture>, kidLayer: Container) {
    const tex = (name: string) => {
      const t = textures.get(name);
      if (!t) throw new Error(`Missing map art "${name}"`);
      return t;
    };
    this.sheet = new Sheet(map, tex('applebrook_parts'));
    this.ground = new Ground(map, this.sheet, tex('applebrook_ground'), tex('applebrook_lawn'), tex('applebrook_brook'));
    this.scenery = new Scenery(map, this.sheet, kidLayer, this.low);
    this.cottage = new Cottage(this.sheet, map.garden, kidLayer, this.ground.under);
    this.scenery.addCover(this.cottage.cover);
    this.windows = new Windows(this.sheet, kidLayer);
    const lantern = map.objects.find((o) => o.kind === 'lantern');
    if (lantern) {
      const node = new Container({ eventMode: 'none', zIndex: lantern.y });
      node.position.set(lantern.x, lantern.y);
      const [a, , , d] = lantern.parts[0]![1];
      node.scale.set(a, d);
      const lamp = this.sheet.sprite('lantern_lamp');
      lamp.position.set(50, -223);
      // Its flame hangs in it, and swings with it (D-130).
      const flame = this.sheet.sprite('weather_glass');
      flame.label = LIT;
      flame.position.set(1, 73);
      flame.alpha = 0;
      lamp.addChild(flame);
      node.addChild(this.sheet.sprite('lantern'), lamp);
      kidLayer.addChild(node);
      this.scenery.addCover(coverOf(this.sheet, [node], lantern.x, lantern.y, [{ name: 'lantern', at: [a, 0, 0, d, 0, 0] }, { name: 'lantern_lamp', at: [a, 0, 0, d, 50 * a, -223 * d] }]));
      this.lamp = { node: lamp, flame, x: lantern.x, y: lantern.y, glass: { x: lantern.x + 50 * a, y: lantern.y - 158 * d }, scale: d };
    }
    this.fliers = BUTTERFLIES.map(({ x, y, t }) => {
      const node = new Container({ eventMode: 'none' });
      const wings = [this.sheet.sprite('butterfly_wing'), this.sheet.sprite('butterfly_wing')];
      node.addChild(this.sheet.sprite('butterfly_body'), ...wings);
      kidLayer.addChild(node);
      return { node, wings, x, y, t };
    });
  }

  /** What is lit at night: the cottage's windows, the lantern, and its pool on the ground. */
  lamps(): Lamp[] {
    const lamps = this.cottage.lamps();
    if (this.lamp) {
      const { glass, scale, x, y: ground } = this.lamp;
      lamps.push({ ...glass, ground, pane: null, glow: { across: 172 * scale, up: 188 * scale } }, { ...glass, ground, pane: null, glow: { across: 70 * scale, up: 80 * scale } });
      lamps.push({ x: x + 20 * scale, y: glass.y + 170 * scale, pane: null, glow: { across: 152 * scale, up: 72 * scale }, pool: true });
    }
    return lamps;
  }

  /** The windows and the lantern, lit this much (0 to 1), in weather that asks for it. */
  shine(lit: number, dt: number, kids: readonly Hidden[]): void {
    this.windows.update(lit, this.cottage.drawing, () => this.lamps(), dt, kids);
    if (this.lamp) this.lamp.flame.alpha = lit;
  }

  /** One frame. `t`: seconds of wind and water, or null to hold everything still (reduced motion). */
  update(t: number | null, dt: number, level: number, view: { left: number; top: number; right: number; bottom: number }, kids: Iterable<Hidden>): void {
    if (t !== null) this.ground.update(t);
    this.faces.length = 0;
    for (const k of kids) this.faces.push(k);
    this.scenery.update(t, dt, view, this.faces);
    this.cottage.update(level, t, dt);
    if (this.lamp && t !== null) this.lamp.node.rotation = lanternSwing(t, this.lamp.x);
    for (const f of this.fliers) {
      const p = butterfly((t ?? 0) + f.t);
      f.node.position.set(f.x + p.x, f.y + p.y);
      f.node.rotation = p.roll;
      // Over a face it is as faint as anything else there (D-045).
      const [x, y] = [f.x + p.x, f.y + p.y];
      const over = this.faces.some((k) => Math.abs(k.faceX - x) < FLIER.x && Math.abs(k.faceY - y) < FLIER.y);
      f.node.alpha += ((over ? FADED : 1) * this.fair - f.node.alpha) * (1 - Math.exp(-dt / 0.06));
      // In front of whatever stands where it hovers.
      f.node.zIndex = f.y + 40;
      f.wings.forEach((w, i) => {
        // Held still, its wings are open.
        const up = t === null ? 0 : p.beat;
        const beat = 0.59 + 0.39 * Math.cos(up + 0.09 * (i ? 1 : -1));
        w.scale.set((i ? -1 : 1) * beat * 0.62, 0.62 * (1 + 0.05 * Math.sin(up)));
      });
    }
  }
}

