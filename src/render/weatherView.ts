import { Container, Sprite, Texture } from 'pixi.js';
import { type Sky, SKIES } from '../sim/weather';
import { breeze } from './breeze';
import type { Sheet } from './sheet';
import { banks, chance, change, crosses, jump, leaves, lights, type Mark, rain, rings, sparkle, splash, star, STAR_SECONDS, type View } from './weatherMarks';

/** Astra's numbers for the weather (art/data/weather_v1.json). */
export interface WeatherData {
  version: number;
  /** How much larger than on the sheet a drawing is shown, if not as it is. */
  scale: Record<string, number>;
  sky: Record<Sky, { wash: [string, number]; marks: Record<string, number>; seconds: { in: number; out: number } }>;
  /** Where water stands on the paths in the rain: x, y, which drawing, its size. */
  puddles: [number, number, string, number][];
  bow: { x: number; y: number; scale: number; alpha: number };
}

/** How long the paths stay wet after rain, and how long the puddles take to come and to go, in seconds. */
const DAMP = 90;
const FILL = 2.4;
const DRY = 30;
/** A thing's own colour, for what the wash makes of what stands on the map: the middle of its greens and browns. */
const STANDING = [138, 160, 104] as const;

const channels = (hex: string): [number, number, number] => {
  const c = parseInt(hex.replace('#', ''), 16);
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
};

/**
 * The colour that what stands on the map is multiplied by, so that it goes with a ground under this
 * wash. The wash itself lies on the ground: trees, kids and the cottage are sorted in one layer, and
 * a kid keeps its own colours in any weather (D-045). It can only darken, so mist leaves a tree as it is.
 */
export function tintUnder(wash: readonly [number, number, number], alpha: number): number {
  const part = (i: 0 | 1 | 2) => Math.round(255 * Math.min(1, Math.max(0.2, 1 - alpha + (alpha * wash[i]) / STANDING[i])));
  return (part(0) << 16) | (part(1) << 8) | part(2);
}

/** The washes of the skies there are now, by how much each is there: one colour, one opacity. */
export function blend(data: WeatherData['sky'], amount: Record<Sky, number>): { colour: [number, number, number]; alpha: number } {
  let alpha = 0;
  const sum: [number, number, number] = [0, 0, 0];
  for (const s of SKIES) {
    const a = data[s].wash[1] * amount[s];
    if (a <= 0) continue;
    const c = channels(data[s].wash[0]);
    for (const i of [0, 1, 2] as const) sum[i] += c[i] * a;
    alpha += a;
  }
  return { colour: alpha > 0 ? [sum[0] / alpha, sum[1] / alpha, sum[2] / alpha] : [255, 255, 255], alpha };
}

/** The weather on the map (D-130): a wash and what falls, drifts and shines, all on the ground under whatever stands there. */
export class WeatherView {
  readonly root = new Container({ label: 'weather', eventMode: 'none' });
  /** Falling stars, over everything on the map: they keep off the kids themselves. */
  readonly above = new Container({ label: 'fallingStars', eventMode: 'none' });
  private readonly wash = new Sprite({ texture: Texture.WHITE });
  private readonly wet = new Container();
  private readonly marksLayer = new Container();
  private readonly bow = new Container();
  /** Where the bow glints. */
  private readonly glints: { x: number; y: number }[];
  private readonly puddles: { node: Sprite; x: number; y: number; scale: number }[];
  /** Sprites by drawing, taken again each frame. */
  private readonly pool = new Map<string, Sprite[]>();
  private readonly amount: Record<Sky, number>;
  private sky: Sky | null = null;
  /** Seconds since the sky changed; how full the puddles are, and seconds since the rain. */
  private since = Infinity;
  private from: Record<Sky, number>;
  private water = 0;
  private dryFor = Infinity;
  /** What jumping kids sent up this frame. */
  private readonly splashes: Mark[] = [];
  /** How high the last kid in a puddle was, in world units. */
  jumping = 0;
  private falling: { x: number; y: number; age: number; size: number }[] = [];
  private nextStar = 5;
  private stars = 0;
  private tint = 0xffffff;

  constructor(
    private readonly data: WeatherData,
    private readonly sheet: Sheet,
    /** Water that is always there: where the brook glints, and whether a point is in it. */
    private readonly brook: { sites: readonly { x: number; y: number }[]; has: (x: number, y: number) => boolean },
  ) {
    this.amount = Object.fromEntries(SKIES.map((s) => [s, 0])) as Record<Sky, number>;
    this.from = { ...this.amount };
    this.puddles = data.puddles.map(([x, y, part, scale]) => {
      const node = sheet.sprite(`weather_${part}`);
      node.position.set(x, y);
      this.wet.addChild(node);
      return { node, x, y, scale: scale * (data.scale[part] ?? 1) };
    });
    const k = data.bow.scale * (data.scale.bow ?? 1);
    for (const side of [1, -1]) {
      const half = sheet.sprite('weather_bow');
      half.scale.set(side * k, k);
      // Each reaches a hair over the middle: no seam at any zoom.
      half.x = -0.15 * side;
      this.bow.addChild(half);
    }
    this.bow.position.set(data.bow.x, data.bow.y);
    const r = 142 * k;
    this.glints = [0.62, 1.4, 2.3].map((a) => ({ x: data.bow.x + r * Math.cos(a), y: data.bow.y - r * Math.sin(a) }));
    this.root.addChild(this.wash, this.wet, this.bow, this.marksLayer);
  }

  /** How much of each sky there is, 0 to 1. */
  get shown(): Readonly<Record<Sky, number>> {
    return this.amount;
  }

  /**
   * What a kid with its feet at (x, y) does in this weather, `half` as wide as it is: it leans with
   * the gusts, and one that `stands` in a puddle while it rains, or soon after, jumps in it. Null: nothing.
   */
  move(id: number, x: number, y: number, half: number, stands: boolean, t: number): { lean: number; squash: number; lift: number } | null {
    if (stands && this.water > 0.6 && this.amount.stars < 0.5 && this.puddles.some((p) => Math.hypot(p.x - x, 3 * (p.y - y)) < 95 * p.scale + 15)) {
      const j = jump(t, id);
      splash(x, y, half, j, this.splashes);
      this.jumping = j.lift;
      return { lean: 0, squash: j.squash, lift: j.lift };
    }
    const gust = this.amount.breeze;
    return gust > 0 ? { lean: 0.1 * gust * breeze(t, x + 0.37 * y), squash: 0, lift: 0 } : null;
  }

  /** How dark or misty it is, for the lit windows, 0 to 1. */
  get lit(): number {
    return Math.min(1, this.amount.stars + 0.58 * this.amount.mist + 0.55 * this.amount.rain);
  }

  /** How much it is weather for butterflies, 0 to 1. */
  get fair(): number {
    return 1 - Math.min(1, this.amount.rain + this.amount.stars);
  }

  /** The colour of what stands on the map. */
  get standing(): number {
    return this.tint;
  }

  /** How full the puddles are, 0 to 1. */
  get wetness(): number {
    return this.water;
  }

  /** How many of each drawing are out. */
  get inUse(): Record<string, number> {
    return Object.fromEntries([...this.pool].map(([part, all]) => [part, all.filter((s) => s.visible).length]));
  }

  get puddleSpots(): readonly { x: number; y: number }[] {
    return this.puddles;
  }

  /**
   * One frame. `rained`: seconds since the last rain ended, or its bow went.
   * `t`: seconds, or null to hold everything still (reduced motion). `dark`: how far a Rare's own
   * night has fallen (D-126): two nights never lie on each other.
   */
  /** The next frame shows the weather as it is, not coming: the garden was away for a while. */
  reopen(): void {
    this.sky = null;
    this.falling = [];
  }

  update(sky: Sky, rained: number, t: number | null, dt: number, view: View, dark: number, kids: readonly { x: number; y: number }[]): void {
    if (sky !== this.sky) {
      // Opening the game shows the weather there is; only a change while playing is seen to come.
      this.since = this.sky === null || t === null ? Infinity : 0;
      this.sky = sky;
      this.from = { ...this.amount };
    }
    this.since += dt;
    const { seconds } = this.data.sky[sky];
    const u = change(this.since, seconds.in);
    for (const s of SKIES) this.amount[s] = this.from[s] + ((s === sky ? 1 : 0) - this.from[s]) * u;

    this.dryFor = sky === 'rain' ? 0 : rained;
    // The paths hold their water as long as the bow stands.
    const full = sky === 'rain' || sky === 'rainbow' || this.dryFor < DAMP - DRY;
    if (this.since === Infinity || t === null) this.water = full || this.dryFor < DAMP ? 1 : 0;
    else this.water = Math.min(1, Math.max(0, this.water + (full ? dt / FILL : -dt / DRY)));

    const day = 1 - dark;
    const { colour, alpha } = blend(this.data.sky, this.amount);
    this.wash.tint = (Math.round(colour[0]) << 16) | (Math.round(colour[1]) << 8) | Math.round(colour[2]);
    this.wash.alpha = alpha * day;
    this.wash.position.set(view.left, view.top);
    this.wash.setSize(view.right - view.left, view.bottom - view.top);
    this.tint = tintUnder(colour, alpha * day);

    const deep = change(this.water, 1);
    this.wet.visible = deep > 0;
    for (const p of this.puddles) {
      p.node.scale.set(p.scale * (0.6 + 0.4 * deep), p.scale * (0.7 + 0.3 * deep));
      p.node.alpha = deep;
    }
    this.bow.visible = this.amount.rainbow > 0;
    this.bow.alpha = this.amount.rainbow * this.data.bow.alpha * day;
    // Nothing of it is drawn while a Rare's night is all the way down.
    this.draw(day > 0 ? this.marks(t, dt, view, kids) : [], day);
  }

  private marks(t: number | null, dt: number, view: View, kids: readonly { x: number; y: number }[]): Mark[] {
    const out: Mark[] = this.splashes.splice(0);
    const now = t ?? 0;
    // A leaf is any of the three leaves.
    const count = (sky: Sky, part: string) => Object.entries(this.data.sky[sky].marks).reduce((n, [name, k]) => n + (name.replace(/_\d$/, '') === part ? k : 0), 0);
    // Marks of the sky that goes are gone by the middle of the change; the new one's come after it.
    const add = (sky: Sky, make: (into: Mark[]) => void) => {
      const k = Math.max(0, this.sky === sky ? 2 * this.amount[sky] - 1 : 1 - 2 * (1 - this.amount[sky]));
      if (k <= 0) return;
      const from = out.length;
      make(out);
      for (let i = from; i < out.length; i++) out[i]!.alpha *= k;
    };
    const inView = (p: { x: number; y: number }) => p.x > view.left && p.x < view.right && p.y > view.top && p.y < view.bottom;
    add('breeze', (o) => leaves(now, t === null ? 3 : count('breeze', 'leaf'), t === null ? 0 : count('breeze', 'curl'), view, o));
    add('rain', (o) => {
      // Half of them fall behind trees and beds.
      rain(now, t === null ? 12 : 1.5 * count('rain', 'drop'), view, this.brook.has, o);
      // A kid in a puddle makes its own.
      const free = (p: { x: number; y: number }) => !kids.some((q) => Math.hypot(q.x - p.x, 3 * (q.y - p.y)) < 110);
      const sites = [...this.brook.sites.filter(inView).map((s) => ({ ...s, across: 60, up: 40 })), ...this.puddles.filter((p) => inView(p) && free(p)).map((p) => ({ x: p.x, y: p.y, across: 45 * p.scale, up: 10 * p.scale }))];
      rings(now, t === null ? 3 : count('rain', 'ring'), sites, o);
    });
    add('mist', (o) => banks(now, count('mist', 'bank'), view, o));
    add('rainbow', (o) => {
      if (t !== null) sparkle(now, [...this.glints, ...this.puddles].filter(inView), o);
    });
    add('stars', (o) => {
      lights(now, count('stars', 'light'), count('stars', 'glint'), view, o);
      this.fall(t, dt, view, kids, o);
    });
    return out;
  }

  /** A star now and then from the left edge, never from beside a kid; one in four has a companion. */
  private fall(t: number | null, dt: number, view: View, kids: readonly { x: number; y: number }[], out: Mark[]): void {
    if (t === null) return;
    this.nextStar -= dt;
    if (this.nextStar <= 0) {
      this.stars++;
      this.nextStar = 9 + 7 * chance(this.stars, 71);
      const [w, h] = [view.right - view.left, view.bottom - view.top];
      // The first way of eight that passes over nobody; with kids everywhere, this one doesn't fall.
      for (let i = 0; i < 8; i++) {
        const at = { x: view.left + w * (0.02 + 0.4 * chance(this.stars, 72, i)), y: view.top + h * (0.1 + 0.45 * chance(this.stars, 73, i)), age: 0, size: 1 };
        const companion = { x: at.x - 150, y: at.y + 130, age: -0.38, size: 0.58 };
        const two = this.stars % 4 === 0;
        if (crosses(at.x, at.y, kids) || (two && crosses(companion.x, companion.y, kids))) continue;
        this.falling.push(at, ...(two ? [companion] : []));
        break;
      }
    }
    // One goes out if a kid gets in its way.
    this.falling = this.falling.filter((s) => (s.age += dt) < STAR_SECONDS && !crosses(s.x, s.y, kids));
    for (const s of this.falling) star(s.age, s.x, s.y, s.size, out);
  }

  private draw(marks: readonly Mark[], day: number): void {
    const used = new Map<string, number>();
    for (const m of marks) {
      const i = used.get(m.part) ?? 0;
      used.set(m.part, i + 1);
      let sprites = this.pool.get(m.part);
      if (!sprites) this.pool.set(m.part, (sprites = []));
      let s = sprites[i];
      if (!s) {
        sprites.push((s = this.sheet.sprite(m.part)));
        (m.part === 'weather_star' ? this.above : this.marksLayer).addChild(s);
      }
      const k = this.data.scale[m.part.slice(8)] ?? 1;
      s.visible = true;
      s.position.set(m.x, m.y);
      s.scale.set(m.across * k, m.up * k);
      s.rotation = m.turn;
      s.alpha = m.alpha * day;
    }
    for (const [part, sprites] of this.pool) for (let i = used.get(part) ?? 0; i < sprites.length; i++) sprites[i]!.visible = false;
  }
}
