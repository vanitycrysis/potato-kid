import { Container, Graphics, type Sprite, type Texture } from 'pixi.js';
import type { MapData } from '../content/artData';
import { butterfly, ease, lanternSwing } from './breeze';
import { Ground } from './ground';
import { Bending, Scenery, type Cover } from './scenery';
import { Sheet } from './sheet';

/** The cottage's drawing by Garden level, and how the level stretches it: [part, across, up]. */
const COTTAGES = [
  { from: 10, part: 'cottage_10', across: 1.03, up: 1.17 },
  { from: 5, part: 'cottage_5', across: 1, up: 1 },
  { from: 0, part: 'cottage_1', across: 0.72, up: 0.7 },
] as const;
/** The roof's sprout on the level 5 cottage, and the door's hinge and arch. */
const ROOF = { x: -5, y: -279, scale: 0.82 };
const DOOR = { hinge: -49, half: 50, top: -128, step: -10 };
/** Seconds the door takes to open or shut, and stays open behind a kid. */
const DOOR_SECONDS = 0.34;

/**
 * The cottage kids come out of: it grows with the Garden's level, and its door opens for each one.
 */
export class Cottage {
  readonly root = new Container({ label: 'cottage' });
  private house: Sprite | null = null;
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
    this.cover = { node: this.root, y: at.y, left: at.x, right: at.x, top: at.y, bottom: at.y - 20 };
    this.shadow = sheet.shadow('cottage');
    this.shadow.position.set(at.x, at.y);
    ground.addChild(this.shadow);
    this.root.position.set(at.x, at.y);
    this.root.scale.set(at.scale);
    this.root.zIndex = at.y;
    this.root.eventMode = 'none';
    this.door = new Container();
    const leaf = sheet.sprite('cottage_door');
    leaf.position.set(-DOOR.hinge, 0);
    this.door.addChild(leaf);
    this.sprout = new Bending(sheet, [{ name: 'sprout', at: [ROOF.scale, 0, 0, ROOF.scale, 0, 0], plant: 'sprout' }], at.x, at.y);
    this.root.addChild(this.door, this.sprout.mesh);
    layer.addChild(this.root);
  }

  /** The house's drawn top, in world units. */
  get top(): number {
    return this.at.y + (this.part ? this.sheet.bounds(this.part).top : -329) * this.at.scale;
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
      this.root.addChildAt(this.house, 0);
      this.sprout.mesh.position.set(ROOF.x * c.across, ROOF.y * c.up);
      this.sprout.mesh.scale.set(c.across, c.up);
      this.shadow.scale.set(this.at.scale * c.across, this.at.scale);
      // The roof's slopes leave its corners open; the walls and the top don't.
      const s = this.sheet.bounds(c.part);
      const { x, y, scale } = this.at;
      Object.assign(this.cover, { left: x + s.left * 0.88 * scale, right: x + s.right * 0.88 * scale, top: y + s.top * 0.94 * scale });
    }
    if (t !== null) this.sprout.update(t);
    this.wanted = Math.max(0, this.wanted - dt);
    this.open = Math.min(1, Math.max(0, this.open + (this.wanted > 0 ? dt : -dt) / DOOR_SECONDS));
    // It swings into the dark on its left side.
    const swing = ease(this.open);
    this.door.position.set(DOOR.hinge * this.across, 0);
    this.door.scale.set(this.across * (1 - 0.84 * swing), this.up);
    this.door.skew.set(0, 0.1 * swing);
    this.door.tint = swing > 0 ? shade(1 - 0.3 * swing) : 0xffffff;
  }
}

const shade = (v: number) => Math.round(255 * v) * 0x010101;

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
  private readonly fliers: { node: Container; wings: Sprite[]; x: number; y: number; t: number }[];
  private readonly lamp: { node: Sprite; x: number } | null = null;

  constructor(map: MapData, textures: ReadonlyMap<string, Texture>, kidLayer: Container) {
    const tex = (name: string) => {
      const t = textures.get(name);
      if (!t) throw new Error(`Missing map art "${name}"`);
      return t;
    };
    this.sheet = new Sheet(map, tex('applebrook_parts'));
    this.ground = new Ground(map, this.sheet, tex('applebrook_ground'), tex('applebrook_brook'));
    this.scenery = new Scenery(map, this.sheet, kidLayer);
    this.cottage = new Cottage(this.sheet, map.garden, kidLayer, this.ground.under);
    this.scenery.addCover(this.cottage.cover);
    const lantern = map.objects.find((o) => o.kind === 'lantern');
    if (lantern) {
      const node = new Container({ eventMode: 'none', zIndex: lantern.y });
      node.position.set(lantern.x, lantern.y);
      const [a, , , d] = lantern.parts[0]![1];
      node.scale.set(a, d);
      const lamp = this.sheet.sprite('lantern_lamp');
      lamp.position.set(50, -223);
      node.addChild(this.sheet.sprite('lantern'), lamp);
      kidLayer.addChild(node);
      this.lamp = { node: lamp, x: lantern.x };
    }
    this.fliers = BUTTERFLIES.map(({ x, y, t }) => {
      const node = new Container({ eventMode: 'none' });
      const wings = [this.sheet.sprite('butterfly_wing'), this.sheet.sprite('butterfly_wing')];
      node.addChild(...wings, this.sheet.sprite('butterfly_body'));
      kidLayer.addChild(node);
      return { node, wings, x, y, t };
    });
  }

  /** One frame. `t`: seconds of wind and water, or null to hold everything still (reduced motion). */
  update(t: number | null, dt: number, level: number, view: { left: number; top: number; right: number; bottom: number }, kids: Iterable<{ x: number; y: number }>): void {
    if (t !== null) this.ground.update(t);
    this.scenery.update(t, dt, view, kids);
    this.cottage.update(level, t, dt);
    if (this.lamp && t !== null) this.lamp.node.rotation = lanternSwing(t, this.lamp.x);
    for (const f of this.fliers) {
      const p = butterfly((t ?? 0) + f.t);
      f.node.position.set(f.x + p.x, f.y + p.y);
      f.node.rotation = p.roll;
      // In front of whatever stands where it hovers.
      f.node.zIndex = f.y + 40;
      f.wings.forEach((w, i) => {
        const beat = 0.59 + 0.39 * Math.cos(p.beat + 0.09 * (i ? 1 : -1));
        w.scale.set((i ? -1 : 1) * beat * 0.62, 0.62 * (1 + 0.05 * Math.sin(p.beat)));
      });
    }
  }
}

