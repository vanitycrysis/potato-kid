import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { Game } from './game';
import { type Sky, SKIES, Weather } from './weather';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const FORTNIGHT = 14 * DAY;
const at0 = Date.UTC(2026, 11, 27);
const sky = (seed: number, offset = 0) => new Weather({ seed, offset }, content.balance.weather);

/** Every stretch from `from` to `to`, walked one after another as the game would. */
function walk(w: Weather, from: number, to: number) {
  const out = [];
  for (let t = from; t < to; ) {
    const s = w.at(t);
    out.push(s);
    expect(s.to).toBeGreaterThan(t);
    t = s.to;
  }
  return out;
}

describe('the weather (D-130)', () => {
  it('has the same hours of every sky in every fortnight, and the days differ', () => {
    const hours = { clear: 166, breeze: 72, rain: 56, mist: 32, rainbow: 2, stars: 8 };
    const seen = new Set<string>();
    for (const seed of [1, 7, 4_000_000_000]) {
      for (let n = 1480; n < 1484; n++) {
        const sum = Object.fromEntries(SKIES.map((s) => [s, 0])) as Record<Sky, number>;
        const from = n * FORTNIGHT;
        const spells = walk(sky(seed), from, from + FORTNIGHT);
        for (const s of spells) sum[s.sky] += (Math.min(s.to, from + FORTNIGHT) - Math.max(s.from, from)) / HOUR;
        expect(sum).toEqual(hours);
        seen.add(spells.map((s) => `${s.sky}${(s.from - from) / HOUR}`).join());
      }
    }
    expect(seen.size).toBe(12);
  });

  it('a rainbow follows its rain at once and by daylight; stars fall in the evening of the garden\'s own clock', () => {
    const offset = -5 * HOUR;
    for (let seed = 1; seed <= 20; seed++) {
      const spells = walk(sky(seed, offset), at0, at0 + 3 * FORTNIGHT);
      spells.forEach((s, i) => {
        const hour = (((s.from + offset) % DAY) + DAY) % DAY / HOUR;
        if (s.sky === 'rainbow' && i > 0) {
          expect(spells[i - 1]!.sky).toBe('rain');
          expect(hour).toBeGreaterThanOrEqual(10);
          expect(hour).toBeLessThanOrEqual(17);
        }
        if (s.sky === 'stars') expect([hour, (s.to - s.from) / HOUR]).toEqual([20, 4]);
        // Neighbours differ, and no stretch but a clear one outlasts two windows.
        if (i > 0) expect(s.sky).not.toBe(spells[i - 1]!.sky);
        if (s.sky !== 'clear') expect(s.to - s.from).toBeLessThanOrEqual(12 * HOUR);
      });
    }
  });

  it('gives the same answer whatever was asked before', () => {
    const forward = sky(5);
    const times = Array.from({ length: 400 }, (_, i) => at0 + ((i * 7919) % 2000) * 0.37 * HOUR);
    const first = times.map((t) => forward.at(t));
    times.forEach((t, i) => expect(sky(5).at(t)).toEqual(first[i]));
  });

  it('adds the same growth in one jump, in hours and in steps', () => {
    const w = sky(9);
    for (const crop of ['plots', 'fields'] as const) {
      const whole = w.extra(at0, at0 + 40 * DAY, crop);
      let hourly = 0;
      for (let t = at0; t < at0 + 40 * DAY; t += HOUR / 4) hourly += w.extra(t, t + HOUR / 4, crop);
      expect(hourly).toBeCloseTo(whole, 3);
    }
    // A little, never less than ordinary: about 2% over a fortnight of its own.
    const own = 1482 * FORTNIGHT;
    expect(w.extra(own, own + FORTNIGHT, 'plots') / (FORTNIGHT / 1000)).toBeCloseTo(7.4 / 336, 6);
    expect(w.extra(own, own + FORTNIGHT, 'fields') / (FORTNIGHT / 1000)).toBeCloseTo(8.36 / 336, 6);
    expect(w.extra(at0, at0, 'plots')).toBe(0);
    expect(w.extra(at0, at0 - HOUR, 'plots')).toBe(0);
  });

  it('credits a hundred years as fast as a day', () => {
    const w = sky(3);
    const t = performance.now();
    for (let i = 0; i < 200; i++) w.extra(at0 + i * DAY, at0 + i * DAY + 100 * 365 * DAY, 'plots');
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe('the garden under the weather', () => {
  const bounds = { minX: 60, minY: 200, maxX: 2100, maxY: 3780 };
  const game = (now: number, skyOffset?: number) => new Game(content, { bounds, spawnAt: { x: 1080, y: 900 }, now, ...(skyOffset === undefined ? {} : { skyOffset }) }, 11);
  const planted = (g: Game) => {
    g.state.plots[0] = { seed: { planted: [], sprout: { type: 'plain' }, grown: 0 } };
    return () => g.state.plots[0]!.seed!.grown;
  };

  it('a plot in the rain grows 8% faster, playing or away', () => {
    const w = sky(11);
    let t = at0;
    while (w.at(t).sky !== 'rain') t = w.at(t).to;
    const play = game(t, 0);
    const grown = planted(play);
    for (let i = 0; i < 6000; i++) play.step([]);
    expect(grown()).toBeCloseTo(648, 3);
    const away = game(t, 0);
    const slept = planted(away);
    away.reconcile(t + 600_000);
    expect(slept()).toBeCloseTo(648, 3);
    const dry = game(t);
    const plain = planted(dry);
    dry.reconcile(t + 600_000);
    expect(plain()).toBe(600);
  });

  it('what is said about waits and rates is what happens, through whatever weather comes', () => {
    const w = sky(11);
    let t = at0;
    while (w.at(t).sky !== 'rain') t = w.at(t).to;
    // From the last minutes of a rain into what follows, and over days.
    for (const [from, seconds] of [[t, 600], [w.at(t).to - 120_000, 3600], [t, 400_000]] as const) {
      const wait = w.wait(from, seconds, 'plots');
      expect(wait).toBeLessThan(seconds);
      expect(wait + w.extra(from, from + wait * 1000, 'plots')).toBeCloseTo(seconds, 3);
      expect(w.at(from + 1).sky).toBe('rain');
    }
    expect(w.wait(t, 0, 'plots')).toBe(0);
    expect(w.wait(t, Infinity, 'fields')).toBe(Infinity);
    const g = game(t, 0);
    g.state.fields[0] = { food: 'apple', progress: 0.25, workers: [{ type: 'plain' }] } as unknown as (typeof g.state.fields)[number];
    const said = g.nextBite(0);
    expect(g.fieldRate(0)).toBeCloseTo((1 + content.balance.weather.rain.fields) / content.balance.farming.biteSeconds, 9);
    const before = g.state.pantry.apple ?? 0;
    g.reconcile(t + (said - 1) * 1000);
    expect(g.state.pantry.apple ?? 0).toBe(before);
    g.reconcile(t + (said + 1) * 1000);
    expect(g.state.pantry.apple).toBe(before + 1);
  });

  it('a save keeps its own sky, on another clock too, and one from before the weather begins its own', () => {
    const g = game(at0, 2 * HOUR);
    const saved = g.persisted();
    expect(saved.sky).toEqual({ seed: 11, offset: 2 * HOUR });
    const moved = new Game(content, { bounds, spawnAt: { x: 1080, y: 900 }, now: at0, skyOffset: -8 * HOUR }, 99, saved);
    expect(moved.state.sky).toEqual(saved.sky);
    const old = new Game(content, { bounds, spawnAt: { x: 1080, y: 900 }, now: at0, skyOffset: HOUR }, 99, { ...saved, sky: null });
    expect(old.state.sky).toEqual({ seed: 99, offset: HOUR });
  });

  it('never touches the game\'s own dice', () => {
    const [a, b] = [game(at0, 0), game(at0)];
    a.reconcile(at0 + 9 * DAY);
    b.reconcile(at0 + 9 * DAY);
    expect([a.state.rngState, a.state.spawnRngState, a.state.wishRngState]).toEqual([b.state.rngState, b.state.spawnRngState, b.state.wishRngState]);
  });
});
