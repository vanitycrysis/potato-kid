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
/** With nothing moving, one star hangs in each patch of the garden this large, world px. */
const STILL = { across: 1100, down: 2000 };
const DAMP = 90;
const FILL = 2.4;
const DRY = 30;
const channels = (hex: string): [number, number, number] => {
  const c = parseInt(hex.replace('#', ''), 16);
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
};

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

/**
 * The weather on the map (D-130): a wash on the ground, and what falls, drifts and shines. What stands
 * there takes the same wash as it is drawn (washed.ts).
 */
export class WeatherView {
  readonly root = new Container({ label: 'weather', eventMode: 'none' });
  /** Banks, rain and falling stars that pass over what stands on the map: they keep off the kids themselves. */
  readonly above = new Container({ label: 'weatherAbove', eventMode: 'none' });
  /** How far each of those banks is over the map, 0 to 1: it slips under where a kid is. */
  private readonly over = new Map<number, number>();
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
  private laid: { colour: readonly [number, number, number]; alpha: number } = { colour: [255, 255, 255], alpha: 0 };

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
      // Cut where it is still whole, so the two meet edge to edge: no seam at any zoom.
      const half = sheet.half('weather_bow');
      half.scale.set(side * k, k);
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
   * the gusts, and one that `stands` in a puddle while it rains, or soon after, jumps in it, as high as
   * there is `room` above it. Null: nothing.
   */
  move(id: number, x: number, y: number, half: number, stands: boolean, room: () => number, t: number): { lean: number; squash: number; lift: number } | null {
    if (stands && this.water > 0.6 && this.amount.stars < 0.5 && this.puddles.some((p) => Math.hypot(p.x - x, 3 * (p.y - y)) < 95 * p.scale + 15)) {
      const j = jump(t, id);
      j.lift = Math.min(j.lift, room());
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

  /** What lies on the ground, for what stands on it. */
  get washing(): { colour: readonly [number, number, number]; alpha: number } {
    return this.laid;
  }

  /** How full the puddles are, 0 to 1. */
  get wetness(): number {
    return this.water;
  }

  /** How many of each drawing are out. */
  get inUse(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [key, all] of this.pool) out[key.replace('^', '')] = (out[key.replace('^', '')] ?? 0) + all.filter((s) => s.visible).length;
    return out;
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
    this.wash.visible = this.wash.alpha > 0;
    this.wash.position.set(view.left, view.top);
    this.wash.setSize(view.right - view.left, view.bottom - view.top);
    this.laid = { colour, alpha: alpha * day };

    const deep = change(this.water, 1);
    this.wet.visible = deep > 0;
    for (const p of this.puddles) {
      p.node.scale.set(p.scale * (0.6 + 0.4 * deep), p.scale * (0.7 + 0.3 * deep));
      p.node.alpha = deep;
    }
    this.bow.visible = this.amount.rainbow > 0;
    this.bow.alpha = this.amount.rainbow * this.data.bow.alpha * day;
    // Nothing of it is drawn while a Rare's night is all the way down.
    if (day <= 0) this.splashes.length = 0;
    this.draw(day > 0 ? this.keepOff(this.marks(t, dt, view, kids), t, dt, kids) : [], day);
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
    add('breeze', (o) => leaves(now, t === null ? 10 : count('breeze', 'leaf'), t === null ? 4 : count('breeze', 'curl'), view, o));
    add('rain', (o) => {
      // Half of them fall behind trees and beds.
      rain(now, t === null ? 12 : 1.5 * count('rain', 'drop'), view, this.brook.has, o);
      // A kid in a puddle makes its own.
      const free = (p: { x: number; y: number }) => !kids.some((q) => Math.hypot(q.x - p.x, 3 * (q.y - p.y)) < 110);
      const sites = [...this.brook.sites.filter(inView).map((s) => ({ ...s, across: 60, up: 40 })), ...this.puddles.filter((p) => inView(p) && free(p)).map((p) => ({ x: p.x, y: p.y, across: 45 * p.scale, up: 10 * p.scale }))];
      rings(t, t === null ? 3 : count('rain', 'ring'), sites, o);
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
    if (t === null) {
      // Held still: here and there one hangs over the garden, caught on its way, but never by a kid.
      for (let cx = Math.floor(view.left / STILL.across); cx * STILL.across < view.right; cx++)
        for (let cy = Math.floor(view.top / STILL.down); cy * STILL.down < view.bottom; cy++) {
          const at = { x: STILL.across * (cx + 0.1 + 0.4 * chance(cx, 81, cy)), y: STILL.down * (cy + 0.15 + 0.5 * chance(cx, 82, cy)) };
          if (!crosses(at.x, at.y, kids)) star(0.6, at.x, at.y, 1, out);
        }
      return;
    }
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

  /** What passes over the map goes under it wherever a kid is: a bank gently, a streak at once. */
  private keepOff(marks: Mark[], t: number | null, dt: number, kids: readonly { x: number; y: number }[]): Mark[] {
    const out: Mark[] = [];
    const seen = new Set<number>();
    for (const m of marks) {
      if (m.part === 'weather_drop') {
        // None ends between a kid's feet, where it would look like a third leg.
        if (kids.some((k) => Math.abs(k.x - m.x) < 80 && Math.abs(k.y - m.y) < 45)) continue;
        if (m.over !== undefined && kids.some((k) => Math.abs(k.x - m.x) < 125 && m.y < k.y + 60 && m.y > k.y - 260)) delete m.over;
      } else if (m.over !== undefined) {
        const b = this.sheet.bounds(m.part);
        const s = this.data.scale[m.part.slice(8)] ?? 1;
        const [across, up] = [((b.right - b.left) / 2) * s + 110, ((b.bottom - b.top) / 2) * s + 40];
        const free = !kids.some((k) => Math.abs(k.x - m.x) < across && m.y - up < k.y + 10 && m.y + up > k.y - 210) ? 1 : 0;
        const was = t === null ? undefined : this.over.get(m.over);
        const now = was === undefined ? free : was + (free - was) * (1 - Math.exp(-dt / (free ? 0.9 : 0.22)));
        seen.add(m.over);
        this.over.set(m.over, now);
        if (now < 0.99) out.push({ part: m.part, x: m.x, y: m.y, across: m.across, up: m.up, turn: m.turn, alpha: m.alpha * (1 - now) });
        if (now <= 0.01) continue;
        m.alpha *= now;
      }
      out.push(m);
    }
    for (const id of this.over.keys()) if (!seen.has(id)) this.over.delete(id);
    return out;
  }

  private draw(marks: readonly Mark[], day: number): void {
    const used = new Map<string, number>();
    for (const m of marks) {
      const above = m.over !== undefined || m.part === 'weather_star';
      const key = above ? `${m.part}^` : m.part;
      const i = used.get(key) ?? 0;
      used.set(key, i + 1);
      let sprites = this.pool.get(key);
      if (!sprites) this.pool.set(key, (sprites = []));
      let s = sprites[i];
      if (!s) {
        sprites.push((s = this.sheet.sprite(m.part)));
        (above ? this.above : this.marksLayer).addChild(s);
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
