import { describe, expect, it, vi } from 'vitest';
import { content } from '../content';
import { Game, type GameEvent } from './game';
import { type Sky, Weather } from './weather';
import { STEP_LOOK } from './weatherKids';

const HOUR = 3_600_000;
const at0 = Date.UTC(2026, 11, 27, 9);
const bounds = { minX: 60, minY: 200, maxX: 2100, maxY: 3780 };
const { kinds, sureBy } = content.balance.weatherKids;
const skyOf = kinds as Record<string, Sky>;
const types = Object.keys(kinds);

/** A garden with its first recipe, and the weather of its seed. */
function garden(seed: number, now = at0, recipe = true): Game {
  const g = new Game(content, { bounds, spawnAt: { x: 1080, y: 900 }, now, skyOffset: 0 }, seed);
  if (recipe) g.state.discoveredRecipes.push('fire|water');
  return g;
}
const met = (g: Game) => types.filter((t) => g.state.discoveredKids.includes(t) || g.state.weatherKids.waiting.includes(t));
const everybody = (g: Game) => g.state.world.kids.map((k) => k.type).filter((t) => t in kinds);

describe('when a spell may bring its kid', () => {
  const w = new Weather({ seed: 5, offset: 0 }, content.balance.weather);
  const all = (from: number, days: number) => {
    const out = [];
    for (let m, t = from; (m = w.next(t, from + days * 24 * HOUR)); t = m.at) out.push(m);
    return out;
  };

  it('twenty minutes into every spell, and once a day under the clear sky', () => {
    // Two whole fortnights of the garden's own.
    const fortnight = 14 * 24 * HOUR;
    const list = all(Math.ceil(at0 / fortnight) * fortnight, 28);
    for (const m of list) {
      const s = w.at(m.at);
      expect(s.sky).toBe(m.sky);
      expect(m.at - s.from).toBeGreaterThanOrEqual(20 * 60_000);
      if (m.sky !== 'clear') expect(m.at - s.from).toBe(20 * 60_000);
      expect(m.luck).toBeGreaterThanOrEqual(0);
      expect(m.luck).toBeLessThan(1);
    }
    const count = (sky: Sky) => list.filter((m) => m.sky === sky).length;
    expect([count('breeze'), count('mist'), count('rain'), count('rainbow'), count('stars')]).toEqual([36, 16, 28, 4, 4]);
    expect(count('clear')).toBe(28);
    expect(new Set(list.filter((m) => m.sky === 'clear').map((m) => m.day)).size).toBe(count('clear'));
    expect(list.map((m) => m.at)).toEqual([...list.map((m) => m.at)].sort((a, b) => a - b));
  });

  it('once for a spell that runs over a fortnight’s edge (Codex review)', () => {
    let over = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = new Weather({ seed, offset: 0 }, content.balance.weather);
      const edge = Math.ceil(at0 / (14 * 24 * HOUR)) * 14 * 24 * HOUR;
      const s = w.at(edge);
      if (s.sky === 'clear' || s.from === edge) continue;
      over++;
      expect(w.next(s.from, s.to)?.at).toBe(s.from + 20 * 60_000);
      expect(w.next(s.from + 20 * 60_000, s.to)).toBeNull();
    }
    expect(over).toBeGreaterThan(0);
  });

  it('the same whether asked once or in steps', () => {
    const once = all(at0, 3);
    const steps = [];
    for (let t = at0; t < at0 + 72 * HOUR; t += 60_000) {
      const m = w.next(t, t + 60_000);
      if (m) steps.push(m);
    }
    expect(steps).toEqual(once);
  });
});

describe('the kids of the weather (D-130)', () => {
  it('nobody before the first recipe, and nobody in a garden without weather', () => {
    const early = garden(3, at0, false);
    early.reconcile(at0 + 60 * 24 * HOUR);
    expect(met(early)).toEqual([]);
    const plain = new Game(content, { bounds, spawnAt: { x: 1080, y: 900 }, now: at0 }, 3);
    plain.state.discoveredRecipes.push('fire|water');
    plain.reconcile(at0 + 60 * 24 * HOUR);
    expect(met(plain)).toEqual([]);
  });

  it('every kind comes by its third spell, the seldom ones with their first, whatever the garden', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const g = garden(seed);
      const w = g.weather;
      const spells: Record<string, number> = {};
      const first: Record<string, number> = {};
      let from = at0;
      for (let hours = 6; Object.keys(first).length < types.length; hours += 6) {
        expect(hours).toBeLessThan(24 * 28);
        const to = at0 + hours * HOUR;
        for (let m, t = from; (m = w.next(t, to)); t = m.at) {
          const type = types.find((k) => skyOf[k] === m.sky)!;
          if (!(type in first)) spells[type] = (spells[type] ?? 0) + 1;
        }
        g.reconcile(to);
        for (const t of met(g)) first[t] ??= hours;
        from = to;
      }
      for (const t of types) expect(spells[t], `seed ${seed} ${t}`).toBeLessThanOrEqual(content.balance.weatherKids.sure[skyOf[t]!] ?? sureBy);
    }
  });

  it('one long absence and many short ones meet the same kinds', () => {
    const long = garden(7);
    const short = garden(7);
    const days = 30;
    long.reconcile(at0 + days * 24 * HOUR);
    for (let h = 1; h <= days * 24; h++) short.reconcile(at0 + h * HOUR);
    expect(met(long).sort()).toEqual([...types].sort());
    expect(met(short).sort()).toEqual(met(long).sort());
  });

  it('with the map full it waits on the step, one of a kind, and comes in as soon as there is room', () => {
    const g = garden(7);
    while (g.state.world.kids.length < g.capacity) g.debugAddKid('plain', 1000, 2000);
    g.reconcile(at0 + 60 * 24 * HOUR);
    const { waiting } = g.state.weatherKids;
    expect([...waiting].sort()).toEqual([...types].sort());
    expect(everybody(g)).toEqual([]);
    expect(types.some((t) => g.state.discoveredKids.includes(t))).toBe(false);
    const order = [...waiting];
    g.state.world.kids.splice(0, 2);
    const events: GameEvent[] = g.step([]);
    const came = events.flatMap((e) => (e.type === 'spawned' ? [[e.kid.type, e.source]] : []));
    expect(came).toEqual([[order[0], 'weather'], [order[1], 'weather']]);
    expect(waiting).toEqual(order.slice(2));
    // As it was seen in the door.
    expect(g.state.world.kids.at(-1)!.look).toMatchObject({ face: STEP_LOOK.face, scale: STEP_LOOK.scale });
    expect(g.state.discoveredKids).toContain(order[0]);
  });

  it('comes while the player watches, and leaves the Garden’s own timer alone', () => {
    const g = garden(7);
    const m = g.weather.next(at0, Infinity)!;
    // The kind this spell is for, on its last try.
    const type = types.find((t) => skyOf[t] === m.sky)!;
    g.state.weatherKids.tried[type] = sureBy - 1;
    const t0 = m.at - 1000;
    g.state.accountedUntil = t0;
    g.state.spawnProgress = 0;
    const events: GameEvent[] = [];
    for (let i = 0; i < 20; i++) events.push(...g.step([]));
    expect(events.filter((e) => e.type === 'spawned')).toMatchObject([{ source: 'weather', kid: { type } }]);
    expect(g.state.spawnProgress).toBeCloseTo(2, 6);
    expect(g.state.weatherKids.tried[type]).toBeUndefined();
  });

  it('has the last free spot before the Garden’s own, watched or away', () => {
    const came = [true, false].map((watched) => {
      const g = garden(7);
      const m = g.weather.next(at0, Infinity)!;
      const type = types.find((t) => skyOf[t] === m.sky)!;
      g.state.weatherKids.tried[type] = sureBy - 1;
      while (g.state.world.kids.length < g.capacity - 1) g.debugAddKid('plain', 1000, 2000);
      // Both are due in the same step.
      g.state.accountedUntil = m.at - 100;
      g.state.spawnProgress = g.interval - 0.1;
      if (watched) g.step([]);
      else g.reconcile(m.at);
      expect(g.state.world.kids).toHaveLength(g.capacity);
      expect(g.state.weatherKids.waiting).toEqual([]);
      return [g.state.world.kids.at(-1)!.type, type];
    });
    for (const [kid, type] of came) expect(kid).toBe(type);
  });

  it('a kind already met comes again now and then, once a day at most, and never without room', () => {
    const g = garden(11);
    g.state.discoveredKids.push(...types);
    let came = 0;
    const days = 200;
    for (let d = 1; d <= days; d++) {
      const before = g.state.weatherKids.day;
      g.reconcile(at0 + d * 24 * HOUR);
      const now = everybody(g).length;
      came += now;
      expect(now).toBeLessThanOrEqual(2);
      if (now) expect(g.state.weatherKids.day).not.toBe(before);
      // Everybody goes home, so there is always room, and the Garden's own don't fill it first.
      g.state.world.kids.length = 0;
      g.state.spawnProgress = -1e12;
    }
    // One in ten of some 3 spells a day.
    expect(came / days).toBeGreaterThan(0.15);
    expect(came / days).toBeLessThan(0.55);
    expect(g.state.weatherKids.waiting).toEqual([]);
  });

  it('a year away takes no longer than a day', () => {
    const g = garden(5);
    const t = performance.now();
    g.reconcile(at0 + 365 * 24 * HOUR);
    expect(performance.now() - t).toBeLessThan(1000);
    expect(met(g).sort()).toEqual([...types].sort());
  });

  it('with room on the map but no spot at the cottage, a year away asks little more than a day (Codex review)', () => {
    const asked = (days: number) => {
      const g = garden(5);
      g.state.discoveredKids.push(...types);
      g.state.world.obstacles.push({ box: { minX: 0, minY: 0, maxX: 4000, maxY: 4000 }, what: 'water' });
      const next = vi.spyOn(g.weather, 'next');
      g.reconcile(at0 + days * 24 * HOUR);
      expect(g.state.world.kids.length).toBeLessThan(g.capacity);
      return next.mock.calls.length;
    };
    expect(asked(365)).toBeLessThan(60);
  });

  it('never from the Garden, a bias or a plot', () => {
    for (const t of types) expect(content.balance.spawnWeights[t]).toBeUndefined();
    const g = garden(5);
    expect(g.step([{ type: 'setBias', kidType: 'raincoat' }]).some((e) => e.type === 'rejected')).toBe(true);
  });
});
