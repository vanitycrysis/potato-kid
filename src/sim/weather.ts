import { createRng } from './rng';

// The weather over the garden (D-130, ROADMAP step 4): worked out from the save's own seed and the
// garden's clock, never stored and never drawn from the game's random streams. A fortnight has the
// same hours of every sky in every garden, so any number of them past is one multiplication, and a
// year away costs no more to credit than an hour (D-080). Which days and hours differ each time.

export type Sky = 'clear' | 'breeze' | 'rain' | 'mist' | 'rainbow' | 'stars';
export const SKIES: readonly Sky[] = ['clear', 'breeze', 'rain', 'mist', 'rainbow', 'stars'];

/** What grows: each sky helps plots and fields by its own share (never less than ordinary). */
export type Crop = 'plots' | 'fields';
export type WeatherBalance = Record<Exclude<Sky, 'clear'>, Record<Crop, number>>;

/** The garden's own sky: saved once and kept, so travel or a clock change never moves the weather. */
export interface SkyState {
  seed: number;
  /** Ms to add to the wall clock (UTC) for the garden's own time of day. */
  offset: number;
}

/** One stretch of one sky, in wall-clock ms. */
export interface Spell {
  sky: Sky;
  from: number;
  to: number;
}

/** One spell's moment for its kid (`weatherKids.ts`): the same however often the game is opened. */
export interface Moment {
  sky: Sky;
  /** Wall-clock ms. */
  at: number;
  /** The garden's own day, counted from long ago. */
  day: number;
  /** 0 to 1, this spell's own. */
  luck: number;
}

/** A kid comes out this long after its weather began, ms. */
const COMES_AFTER = 20 * 60_000;

const HOUR = 3_600_000;
const DAYS = 14;
const FORTNIGHT = DAYS * 24 * HOUR;
/** Six-hour windows in a day; a patch of weather stays inside its own. */
const WINDOWS = 4;
const WINDOW_HOURS = 6;

/** Days with two, three and four patches of weather. */
const PATCHES = [...Array<number>(4).fill(2), ...Array<number>(6).fill(3), ...Array<number>(4).fill(4)];
/** Hours of each ordinary patch in a fortnight: the same list every time, dealt out differently. */
const LENGTHS: Record<'breeze' | 'rain' | 'mist', readonly number[]> = {
  breeze: [3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5],
  rain: [3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5],
  mist: [3, 3, 4, 4, 4, 4, 5, 5],
};
/** A rainbow follows its own rain at once; a night of stars is the evening's. */
const BOW = { nights: 2, rain: 4, bow: 1 };
const STARS = { nights: 2, from: 20, hours: 4 };

const mod = (v: number, by: number): number => ((v % by) + by) % by;

const mix = (a: number, b: number): number => {
  let h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
};

/** The patches of fortnight `n`, in hours from its start, in order; the time between is clear. */
function patches(seed: number, n: number): { sky: Sky; from: number; to: number }[] {
  const rng = createRng(mix(seed, n));
  const shuffled = <T>(list: readonly T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const k = rng.int(0, i);
      [out[i], out[k]] = [out[k]!, out[i]!];
    }
    return out;
  };
  const count = shuffled(PATCHES);
  const out: { sky: Sky; from: number; to: number }[] = [];
  const taken = Array.from({ length: DAYS }, () => new Set<number>());
  // The rare ones choose their windows first: two evenings, and two days with a bow by daylight.
  const days = shuffled(count.map((_, d) => d));
  for (const d of days.splice(0, STARS.nights)) {
    taken[d]!.add(WINDOWS - 1);
    out.push({ sky: 'stars', from: d * 24 + STARS.from, to: d * 24 + STARS.from + STARS.hours });
  }
  for (const d of days.splice(0, BOW.nights)) {
    const w = rng.int(1, 2);
    taken[d]!.add(w);
    const from = d * 24 + w * WINDOW_HOURS + rng.int(0, WINDOW_HOURS - BOW.rain - BOW.bow);
    out.push({ sky: 'rain', from, to: from + BOW.rain }, { sky: 'rainbow', from: from + BOW.rain, to: from + BOW.rain + BOW.bow });
  }
  const free: number[] = [];
  count.forEach((patchesToday, d) => {
    const open = shuffled([0, 1, 2, 3].filter((w) => !taken[d]!.has(w)));
    for (const w of open.slice(0, patchesToday - taken[d]!.size)) free.push(d * WINDOWS + w);
  });
  free.sort((a, b) => a - b);
  // Kinds spread out: not twice running, nor at the same hour on two days, while there is another.
  const left = { breeze: shuffled(LENGTHS.breeze), rain: shuffled(LENGTHS.rain), mist: shuffled(LENGTHS.mist) };
  const kinds = Object.keys(left) as (keyof typeof left)[];
  const at = new Map<number, Sky>(out.map((p) => [Math.floor(p.from / WINDOW_HOURS), p.sky]));
  for (const slot of free) {
    const open = kinds.filter((k) => left[k].length > 0);
    const near = new Set([at.get(slot - 1), at.get(slot + 1), at.get(slot - WINDOWS)]);
    const other = open.filter((k) => !near.has(k));
    const pool = other.length ? other : open;
    let pick = rng.next() * pool.reduce((sum, k) => sum + left[k].length, 0);
    const sky = pool.find((k) => (pick -= left[k].length) < 0) ?? pool[pool.length - 1]!;
    const hours = left[sky].pop()!;
    const from = slot * WINDOW_HOURS + rng.int(0, WINDOW_HOURS - hours);
    at.set(slot, sky);
    out.push({ sky, from, to: from + hours });
  }
  return out.sort((a, b) => a.from - b.from);
}

export class Weather {
  /** The fortnights last asked about: the present one, and one beside it. */
  private readonly known = new Map<number, Spell[]>();
  private last: Spell | null = null;
  /** The next kid's moment, kept while the clock is before it. */
  private soon: { after: number; moment: Moment } | null = null;
  /** One sky for good, for tests and pictures; null for the garden's own. */
  private pinned: Spell | null = null;

  /** `state` null: a garden without weather, always clear. */
  constructor(
    readonly state: SkyState | null,
    private readonly balance: WeatherBalance,
  ) {}

  pin(sky: Sky | null): void {
    this.pinned = sky && { sky, from: -Infinity, to: Infinity };
  }

  /** The sky at a moment, and from when to when it stays. */
  at(ms: number): Spell {
    if (this.pinned) return this.pinned;
    if (this.last && ms >= this.last.from && ms < this.last.to) return this.last;
    if (!this.state) return { sky: 'clear', from: -Infinity, to: Infinity };
    const n = this.fortnight(ms);
    let i = this.spells(n).findIndex((s) => ms < s.to);
    // A stretch that runs over the fortnight's edge is one stretch.
    let spell = { ...this.spells(n)[i]! };
    if (i === 0) {
      const before = this.spells(n - 1).at(-1)!;
      if (before.sky === spell.sky) spell.from = before.from;
    }
    i++;
    if (i === this.spells(n).length) {
      const after = this.spells(n + 1)[0]!;
      if (after.sky === spell.sky) spell = { ...spell, to: after.to };
    }
    return (this.last = spell);
  }

  /** The garden's own hour, 0 to 24. */
  hour(ms: number): number {
    return mod(ms + (this.state?.offset ?? 0), 24 * HOUR) / HOUR;
  }

  /** How much faster `crop` grows under the sky at a moment: 0.08 is 8% faster. */
  bonus(ms: number, crop: Crop): number {
    const { sky } = this.at(ms);
    return sky === 'clear' ? 0 : this.balance[sky][crop];
  }

  /** The seconds of growth the weather adds between two moments, besides the time itself. */
  extra(from: number, to: number, crop: Crop): number {
    if (!(to > from)) return 0;
    // One step of the game is inside one stretch, as good as always.
    if (to <= this.at(from).to) return ((to - from) / 1000) * this.bonus(from, crop);
    return this.upTo(to, crop) - this.upTo(from, crop);
  }

  /** How long from a moment `seconds` of ordinary growth takes in the weather to come: never longer. */
  wait(from: number, seconds: number, crop: Crop): number {
    if (!(seconds > 0) || !Number.isFinite(seconds)) return Math.max(0, seconds);
    const { last } = this;
    let [t, left, spell] = [from, seconds, this.at(from)];
    for (;;) {
      const speed = 1 + this.bonus(t, crop);
      const here = (spell.to - t) / 1000;
      if (left <= here * speed) break;
      left -= here * speed;
      t = spell.to;
      spell = this.at(t);
    }
    const all = (t - from) / 1000 + left / (1 + this.bonus(t, crop));
    // The present stretch is the one asked for all the time.
    this.last = last;
    return all;
  }

  /** Growth the weather gave since the first fortnight, in seconds. */
  private upTo(ms: number, crop: Crop): number {
    const n = this.fortnight(ms);
    let hours = 0;
    for (const k of Object.keys(LENGTHS) as (keyof typeof LENGTHS)[]) hours += LENGTHS[k].reduce((a, b) => a + b, 0) * this.balance[k][crop];
    hours += BOW.nights * (BOW.rain * this.balance.rain[crop] + BOW.bow * this.balance.rainbow[crop]) + STARS.nights * STARS.hours * this.balance.stars[crop];
    let sum = n * hours * 3600;
    for (const s of this.spells(n)) {
      if (s.from >= ms) break;
      if (s.sky !== 'clear') sum += ((Math.min(ms, s.to) - s.from) / 1000) * this.balance[s.sky][crop];
    }
    return sum;
  }

  /**
   * The next moment after `from`, up to and with `to`, at which a spell may bring its kid: twenty
   * minutes into each, and for the clear sky once a day, in the day's first clear hours.
   */
  next(from: number, to: number): Moment | null {
    if (!this.state || this.pinned || !(to > from)) return null;
    if (this.soon && from >= this.soon.after && from < this.soon.moment.at) return this.soon.moment.at <= to ? this.soon.moment : null;
    for (let n = this.fortnight(from); ; n++) {
      const moment = this.moments(n).find((m) => m.at > from);
      if (!moment) continue;
      this.soon = { after: from, moment };
      return moment.at <= to ? moment : null;
    }
  }

  private moments(n: number): Moment[] {
    const { seed, offset } = this.state!;
    const dayOf = (ms: number) => Math.floor((ms + offset) / (24 * HOUR));
    const out: Moment[] = [];
    const add = (sky: Sky, at: number) => out.push({ sky, at, day: dayOf(at), luck: mix(mix(seed, 0x51ed270b), Math.floor((at + offset) / 60_000)) / 2 ** 32 });
    const start = n * FORTNIGHT - offset;
    for (let d = 0; d < DAYS; d++) {
      const [from, to] = [start + d * 24 * HOUR, start + (d + 1) * 24 * HOUR];
      const clear = this.spells(n).find((s) => s.sky === 'clear' && Math.min(s.to, to) - Math.max(s.from, from) > COMES_AFTER);
      if (clear) add('clear', Math.max(clear.from, from) + COMES_AFTER);
    }
    // A spell that runs over the fortnight's edge had its moment in the one before.
    const before = this.spells(n - 1).at(-1)!.sky;
    this.spells(n).forEach((s, i) => {
      if (s.sky !== 'clear' && !(i === 0 && s.sky === before)) add(s.sky, s.from + COMES_AFTER);
    });
    return out.sort((a, b) => a.at - b.at);
  }

  private fortnight(ms: number): number {
    return Math.floor((ms + this.state!.offset) / FORTNIGHT);
  }

  /** Every stretch of fortnight `n`, clear ones too, from its first moment to its last. */
  private spells(n: number): Spell[] {
    const have = this.known.get(n);
    if (have) return have;
    const start = n * FORTNIGHT - this.state!.offset;
    const out: Spell[] = [];
    const add = (sky: Sky, from: number, to: number) => {
      const before = out.at(-1);
      if (before?.sky === sky) before.to = to;
      else if (to > from) out.push({ sky, from, to });
    };
    let t = start;
    for (const p of patches(this.state!.seed, n)) {
      add('clear', t, start + p.from * HOUR);
      add(p.sky, start + p.from * HOUR, (t = start + p.to * HOUR));
    }
    add('clear', t, start + FORTNIGHT);
    if (this.known.size > 3) this.known.clear();
    this.known.set(n, out);
    return out;
  }
}
