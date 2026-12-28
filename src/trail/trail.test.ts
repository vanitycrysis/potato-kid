import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { pairKey } from '../content/validate';
import { Game, type Command, type GameEvent } from '../sim/game';
import { Battle, type BattleEvent, type Body, type Pair } from './battle';
import { fight, member, pairsOf, timed, teams, trail, trails, watcher } from './play';
import { bagEmpty, emptyBag, noTrail, type TrailEvent } from './trails';
import type { Find, Part, Place, TrailDef } from './types';

const T = trail;
const FOUR = ['water', 'fire', 'plain', 'stone'];

/** A fight against these, in which only what a test changes does anything; the first friend's trick is ready. */
function still(parts: Part[], foes: [string, number][], change: (d: TrailDef) => void = () => {}, pair: Pair | null = null): Battle {
  const d = structuredClone(T);
  d.stops = [{ foes, find: { materials: 1 } }];
  d.rules.tap.amount = 0;
  d.rules.patience = d.rules.patienceTapped = 1e9;
  for (const f of Object.values(d.foes)) {
    f.tap = null;
    f.acts = [];
    delete f.shell;
  }
  d.friends.water = { charge: 1e9, parts };
  change(d);
  const b = new Battle(d, FOUR.map((k) => ({ kind: k, tier: 1, hearts: 0 })), 0, pair);
  b.bodies[0]!.charge = 1e9;
  return b;
}
const run = (b: Battle, seconds: number, taps: number[] = []): BattleEvent[] => {
  const events = b.step(taps);
  for (let i = 1; i < Math.round(seconds * 10); i++) events.push(...b.step());
  return events;
};
const lost = (b: Body) => Math.round((b.most - b.energy) * 1000) / 1000;
const foes = (b: Battle) => b.bodies.filter((x) => !x.friend);
const jump = { do: 'jump', first: 1, every: 100, tell: 2, amount: 40 } as const;

const bounds = { minX: 60, minY: 200, maxX: 2100, maxY: 3780 };
const options = { bounds, spawnAt: { x: 1080, y: 900 }, now: 0 };
const walk = (team = FOUR, pair: string | null = null): Command => ({ type: 'trail', act: 'walk', team, pair });
const heard = (events: GameEvent[]): TrailEvent[] => events.flatMap((e) => (e.type === 'trail' ? e.events : []));
const steps = (g: Game, seconds: number) => {
  const out: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 10); i++) out.push(...g.step([]));
  return out;
};

describe('the trail’s numbers (D-131, D-137)', () => {
  it('friends of the game, foes and finds that exist, and a move for every pair among them', () => {
    const ids = new Set(content.kids.map((k) => k.id));
    const kinds = Object.keys(T.friends);
    expect(kinds).toHaveLength(24);
    for (const k of kinds) expect(ids).toContain(k);
    const finds = trails.flatMap((t) => t.stops.flatMap((s) => Object.entries(s.find).map(([what, of]) => `${what} ${of}`)));
    const own = finds.filter((f) => /^(piece|special) /.test(f));
    expect(new Set(own).size).toBe(own.length);
    for (const [i, t] of trails.entries()) {
      expect(t.after).toBe(trails[i - 1]?.id);
      expect(t.stops).toHaveLength(12);
      for (const s of t.stops) {
        expect(s.foes.length).toBeLessThanOrEqual(3);
        for (const [f, energy] of s.foes) expect(t.foes[f] && energy > 0, f).toBe(true);
        if ('food' in s.find) expect(content.balance.feeding.foods.map((f) => f.id)).toContain(s.find.food);
        // A kid found nowhere else is a Special (D-139): no tier, no recipe, and no seed brings it.
        const { find } = s;
        if ('special' in find) expect(content.kids.find((k) => k.id === find.special), find.special).toMatchObject({ special: true });
      }
    }
    for (const r of content.recipes) if (kinds.includes(r.a) && kinds.includes(r.b)) expect(T.moves[r.result], r.result).toBeDefined();
  });

  it('whoever walks gets past the first five stops with a little care, and nobody is a must', () => {
    for (const team of [['plain', 'fire', 'water', 'snow'], ['wind', 'stone', 'plain', 'water'], ['jelly', 'rubber_duck', 'kite', 'chef']])
      for (let s = 0; s < 5; s++) expect(fight(team.map((k) => member(k)), s, timed, pairsOf(team)[0] ?? null).won, `${team.join('+')} at ${s + 1}`).toBe(true);
  });

  it('each trail asks about as much as the last, and more than looking on', () => {
    const some = teams().filter((_, i) => i % 101 === 0);
    const through = trails.map((on) => [timed, watcher].map((who) => some.filter((t) => on.stops.every((_, s) => fight(t.map((k) => member(k, 2)), s, who, pairsOf(t)[0] ?? null, on).won)).length / some.length));
    for (const [care, none] of through) {
      expect(care).toBeGreaterThan(0.45);
      expect(care).toBeLessThan(0.85);
      expect(none).toBeLessThan(0.15);
    }
  }, 30_000);

  it('hearts and good moments both get further', () => {
    const past = (hearts: number, who: typeof watcher) => T.stops.filter((_, s) => fight(FOUR.map((k) => member(k, hearts)), s, who, null).won).length;
    expect(past(0, timed)).toBeGreaterThan(past(0, watcher));
    expect(past(5, watcher)).toBeGreaterThan(past(0, watcher));
  });
});

describe('a fight', () => {
  it('goes the same way each time, and always ends', () => {
    const once = () => {
      const b = new Battle(T, FOUR.map((k) => member(k, 1)), 11, null);
      const events: BattleEvent[] = [];
      while (!b.over) events.push(...b.step());
      return { time: b.time, events };
    };
    expect(once()).toEqual(once());
    // Even four who only mend each other.
    const b = new Battle(T, ['water', 'chef', 'rubber_duck', 'jelly'].map((k) => member(k, 5)), 1, null);
    while (!b.over) b.step();
    expect(b.time).toBeLessThan(120);
  });

  it('a trick goes off at a tap once it is ready, or by itself; after a tap the player has longer', () => {
    const at = (tap: boolean) => {
      const d = structuredClone(T);
      d.stops = [{ foes: [['tuck', 1e6]], find: { materials: 1 } }];
      d.foes.tuck = { tap: null, acts: [] };
      const b = new Battle(d, FOUR.map((k) => member(k)), 0, null);
      const first = new Map<number, number>();
      while (first.size < 4) for (const e of b.step(tap && b.ready(0) && !first.has(0) ? [0] : [])) if (e.type === 'trick' && !first.has(e.who)) first.set(e.who, Math.round(b.time));
      return first;
    };
    // Water 8 s, Potato 9, Fire and Stone 10; three more seconds of patience.
    expect([...at(false)]).toEqual([[0, 11], [2, 12], [1, 13], [3, 13]]);
    const tapped = at(true);
    expect(tapped.get(0)).toBe(8);
    expect(tapped.get(2)).toBe(19);
  });

  it('a big landing is seen coming; a stun calls it off, a shield bears it', () => {
    const with_ = (parts: Part[]) => {
      const b = still(parts, [['cobb', 500]], (d) => (d.foes.cobb!.acts = [jump]));
      expect(run(b, 1)).toContainEqual({ type: 'warning', foes: [4], act: 'jump', seconds: 2, at: null });
      const events = run(b, 3, [0]);
      return [b.friends.map(lost), events.some((e) => e.type === 'stopped')];
    };
    expect(with_([{ do: 'slow', to: 'all', by: 0, seconds: 1 }])).toEqual([[40, 40, 40, 40], false]);
    expect(with_([{ do: 'stun', to: 'warning', seconds: 1 }])).toEqual([[0, 0, 0, 0], true]);
    expect(with_([{ do: 'shield', amount: 30, seconds: 4 }])).toEqual([[10, 10, 10, 10], false]);
    // A slower one takes longer over it.
    const slow = still([{ do: 'slow', to: 'all', by: 0.5, seconds: 9 }], [['cobb', 500]], (d) => (d.foes.cobb!.acts = [jump]));
    run(slow, 1);
    run(slow, 2.5, [0]);
    expect(lost(slow.friends[0]!)).toBe(0);
    run(slow, 2);
    expect(lost(slow.friends[0]!)).toBe(40);
  });

  it('one warning at a time, and nothing runs into a big landing', () => {
    for (let s = 0; s < T.stops.length; s++) {
      const b = new Battle(T, FOUR.map((k) => member(k)), s, null);
      let until = 0;
      while (!b.over)
        for (const e of b.step()) {
          if (e.type !== 'warning') continue;
          const act = b.warning!.act;
          expect(b.time, `stop ${s + 1}`).toBeGreaterThanOrEqual(until - 1e-6);
          for (const f of b.foes) b.foe(f).acts.forEach((a, i) => a.do === 'jump' && act.do !== 'jump' && expect(f.due[i]! - f.clock).toBeGreaterThanOrEqual(act.tell - 0.2));
          until = b.time;
        }
    }
  });

  it('each part does what it says', () => {
    const three: [string, number][] = [['tuck', 300], ['cobb', 300], ['pepper', 300]];
    const after = (parts: Part[], change?: (d: TrailDef) => void) => {
      const b = still(parts, three, change);
      run(b, 0.1, [0]);
      return b;
    };
    expect(foes(after([{ do: 'hit', to: 'front', amount: 9 }, { do: 'hit', to: 'others', amount: 4 }])).map(lost)).toEqual([9, 4, 4]);
    expect(foes(after([{ do: 'roll', amounts: [1, 2, 3] }])).map(lost)).toEqual([1, 2, 3]);
    expect(after([{ do: 'shoo' }]).foes.map((f) => f.kind)).toEqual(['cobb', 'pepper', 'tuck']);
    const fetched = after([{ do: 'fetch', stun: 1 }], (d) => (d.foes.pepper!.acts = [{ do: 'throw', first: 50, every: 50, tell: 1, amount: 5 }]));
    expect(fetched.foes.map((f) => f.kind)).toEqual(['pepper', 'tuck', 'cobb']);
    expect(fetched.foes[0]!.stun).toBeGreaterThan(0);
    const mended = still([{ do: 'heal', to: 'weakest', amount: 20 }, { do: 'heal', to: 'weakest', amount: 5, after: 2 }], three);
    mended.bodies[2]!.energy = 30;
    run(mended, 1, [0]);
    expect(mended.bodies[2]!.energy).toBe(50);
    run(mended, 1.5);
    expect(mended.bodies[2]!.energy).toBe(55);
    const quick = after([{ do: 'haste', by: 0.5, seconds: 4, charge: 1 }]);
    expect(quick.friends.every((f) => f.haste)).toBe(true);
    expect([quick.bodies[0]!.charge, quick.bodies[1]!.charge]).toEqual([0.1, 1.1].map((v) => expect.closeTo(v)));
  });

  it('a thrown seed goes back; if none comes, the weakest is mended', () => {
    const parts: Part[] = [{ do: 'reflect', seconds: 3, amount: 36, heal: 18 }];
    const b = still(parts, [['pepper', 300]], (d) => (d.foes.pepper!.acts = [{ do: 'throw', first: 0.5, every: 90, tell: 1, amount: 18 }]));
    run(b, 2, [0]);
    expect([lost(foes(b)[0]!), ...b.friends.map(lost)]).toEqual([36, 0, 0, 0, 0]);
    const none = still(parts, [['pepper', 300]]);
    none.bodies[1]!.energy = 50;
    run(none, 3.2, [0]);
    expect(none.bodies[1]!.energy).toBe(68);
  });

  it('an echo does the last friend’s trick again, a little less of it', () => {
    const b = still([{ do: 'echo', share: 0.5, heal: 10 }], [['tuck', 300]], (d) => (d.friends.fire = { charge: 1, parts: [{ do: 'hit', to: 'front', amount: 20 }] }));
    run(b, 1);
    expect(b.step([1])).toContainEqual({ type: 'trick', who: 1 });
    expect(b.step([0])).toContainEqual({ type: 'trick', who: 0, echo: 'fire' });
    expect(lost(foes(b)[0]!)).toBe(30);
  });

  it('in its shell a foe feels little', () => {
    const b = still([{ do: 'hit', to: 'front', amount: 50 }], [['tuck', 300]], (d) => (d.foes.tuck!.shell = { first: 1, every: 9, seconds: 3, takes: 0.2 }));
    expect(run(b, 1.1)).toContainEqual({ type: 'shell', who: 4, shut: true });
    run(b, 0.1, [0]);
    expect(lost(foes(b)[0]!)).toBe(10);
  });

  it('two whose recipe is found move together once both have used their tricks, once', () => {
    const pair: Pair = { who: ['fire', 'water'], result: 'steam' };
    const b = still([{ do: 'heal', to: 'friends', amount: 1 }], [['tuck', 300], ['cobb', 300]], (d) => (d.friends.fire = { charge: 1, parts: [{ do: 'heal', to: 'friends', amount: 1 }] }), pair);
    expect(run(b, 1, [0]).some((e) => e.type === 'pair')).toBe(false);
    expect(b.step([1])).toContainEqual({ type: 'pair', who: [1, 0], result: 'steam' });
    expect(foes(b).map(lost)).toEqual([34, 34]);
    expect(run(b, 9, [1]).some((e) => e.type === 'pair')).toBe(false);
  });
});

describe('what a place does (D-139)', () => {
  const bubble: Place = { do: 'bubble', first: 2, every: 5, seconds: 3, amount: 68 };
  const squares: Place = { do: 'squares', first: 4, every: 3, tell: 2, amount: 22, slots: [[0, 2], [1, 3]] };
  const at = (events: BattleEvent[], type: string) => events.filter((e) => e.type === type);

  it('a bubble closes round the nearest, takes what is meant for it, and is gone when spent or late', () => {
    const b = still([{ do: 'hit', to: 'front', amount: 50 }], [['cobb', 500], ['tuck', 500]], (d) => (d.place = bubble));
    run(b, 1.9);
    expect(foes(b)[0]!.shield).toBeNull();
    b.step();
    expect(foes(b).map((f) => f.shield?.amount)).toEqual([68, undefined]);
    b.step([0]);
    expect(lost(foes(b)[0]!)).toBe(0);
    expect(foes(b)[0]!.shield!.amount).toBeCloseTo(18);
    // What is over goes through.
    b.bodies[0]!.charge = 1e9;
    expect(at(b.step([0]), 'popped')).toEqual([{ type: 'popped', who: 4 }]);
    expect(lost(foes(b)[0]!)).toBeCloseTo(32);
    // The next one, untouched, lasts three seconds.
    run(b, 7 - b.time);
    expect(foes(b)[0]!.shield).toMatchObject({ amount: 68 });
    expect(at(run(b, 2.9), 'popped')).toHaveLength(0);
    expect(at(b.step(), 'popped')).toHaveLength(1);
    expect(foes(b)[0]!.shield).toBeNull();
  });

  it('it goes along with whom it is round, and the next is for whoever is nearest then', () => {
    const b = still([{ do: 'shoo' }], [['cobb', 500], ['tuck', 500]], (d) => (d.place = bubble));
    run(b, 2);
    b.step([0]);
    expect(b.foes.map((f) => [f.kind, !!f.shield])).toEqual([['tuck', false], ['cobb', true]]);
    run(b, 7 - b.time);
    expect(b.foes.map((f) => [f.kind, !!f.shield])).toEqual([['tuck', true], ['cobb', false]]);
  });

  it('two squares steam, then take energy from who stands there; the pairs take turns, and a shield covers', () => {
    const b = still([{ do: 'shield', amount: 30, seconds: 9 }], [['cobb', 500]], (d) => (d.place = squares));
    expect(at(run(b, 1.9), 'heat')).toEqual([]);
    expect(at(b.step(), 'heat')).toEqual([{ type: 'heat', slots: [0, 2], seconds: 2 }]);
    expect(b.heat).toMatchObject({ slots: [0, 2], left: 2 });
    const friends = () => b.bodies.slice(0, 4).map(lost);
    run(b, 1.9);
    expect([friends(), b.heat!.left]).toEqual([[0, 0, 0, 0], expect.closeTo(0.1)]);
    const puffed = b.step();
    expect(at(puffed, 'puff')).toEqual([{ type: 'puff', slots: [0, 2] }]);
    const warmed = (events: BattleEvent[]) => events.filter((e) => e.type === 'hit' && e.cause === 'heat');
    expect(warmed(puffed)).toMatchObject([{ from: -1, to: 0, cause: 'heat' }, { from: -1, to: 2, cause: 'heat' }]);
    expect([friends(), b.heat]).toEqual([[22, 0, 22, 0], null]);
    b.step([0]);
    run(b, 7 - b.time);
    expect(friends()).toEqual([22, 0, 22, 0]);
    // Nobody is there to be warmed: nothing happens to who sleeps.
    b.bodies[0]!.energy = 0;
    for (const f of b.bodies) f.shield = null;
    expect(warmed(run(b, 10 - b.time)).map((e) => (e as { to: number }).to)).toEqual([2]);
  });

  it('nothing holds the squares up: no stun, and no slowness', () => {
    const b = still([{ do: 'stun', to: 'all', seconds: 60 }, { do: 'slow', to: 'all', by: 0.9, seconds: 60 }], [['cobb', 500]], (d) => (d.place = squares));
    const events = b.step([0]);
    events.push(...run(b, 9.9));
    expect(at(events, 'puff')).toHaveLength(3);
  });
});

describe('several trails (D-139)', () => {
  const trail = content.trail!;
  const easy = (id: string, after: string | undefined, last: Find, place?: Place) => ({
    id,
    ...(after ? { after } : {}),
    ...(place ? { place } : {}),
    foes: trail.trails[0]!.foes,
    stops: [{ foes: [['cobb', 30]] as [string, number][], find: { materials: 3 } }, { foes: [['tuck', 30]] as [string, number][], find: { food: 'apple' } }, { foes: [['cobb', 60]] as [string, number][], find: last }],
  });
  const several = { ...content, trail: { ...trail, trails: [easy('bramble_lane', undefined, { seed: true }), easy('two', 'bramble_lane', { special: 'gift' }, { do: 'bubble', first: 1, every: 5, seconds: 3, amount: 20 }), easy('three', 'two', { clue: true })] } };
  const OTHERS = ['wind', 'chef', 'kite', 'jelly'];
  const start = (saved?: ConstructorParameters<typeof Game>[3]) => {
    const g = new Game(several, options, 3, saved);
    if (!saved) g.state.discoveredKids = [...new Set([...g.state.discoveredKids, ...FOUR, ...OTHERS])];
    return g;
  };
  const to = (where: string, team = OTHERS): Command => ({ type: 'trail', act: 'walk', team, pair: null, where });
  const until = (g: Game, when: () => boolean) => {
    const out: GameEvent[] = [];
    for (let i = 0; !when(); i++) {
      if (i > 20_000) throw new Error('never');
      out.push(...g.step([]));
    }
    return out;
  };
  const past = (g: Game, extra: object = {}) => {
    g.step([walk()]);
    Object.assign(g.state.trail, { done: 3, stop: 1, ...extra });
  };

  it('a trail opens once the one before it is walked to its end', () => {
    const g = start();
    g.step([walk()]);
    expect(g.step([to('two')])).toContainEqual({ type: 'rejected', command: 'trail', reason: 'invalid' });
    expect(['bramble_lane', 'two', 'three', 'nowhere'].map((w) => g.trails!.unlocked(w))).toEqual([true, false, false, false]);
    until(g, () => g.state.trail.done === 3);
    expect(['bramble_lane', 'two', 'three'].map((w) => g.trails!.unlocked(w))).toEqual([true, true, false]);
  });

  it('they see the stop they are at through, then others go over; each trail keeps its place, tries and bag', () => {
    const g = start();
    past(g, { tries: 1, again: 5 });
    until(g, () => g.state.trail.leg === 'fight');
    g.state.trail.bag.materials = 7;
    g.step([to('two')]);
    expect(g.state.trail).toMatchObject({ where: 'bramble_lane', team: FOUR, next: { where: 'two', team: OTHERS } });
    const events = heard(until(g, () => g.state.trail.where === 'two'));
    expect(events.slice(-2)).toMatchObject([{ type: 'stopDone', where: 'bramble_lane', team: FOUR, stop: 1 }, { type: 'moved on', where: 'two' }]);
    expect(g.state.trail).toMatchObject({ where: 'two', team: OTHERS, next: null, leg: 'walk', stop: 0, done: 0, bag: emptyBag() });
    expect(g.state.trail.rest.bramble_lane).toMatchObject({ done: 3, stop: 2, again: 6, bag: { food: {}, materials: 8 } });
    // Its bag can be taken from here; back there, all is as it was.
    const had = g.state.materials;
    expect(g.step([{ type: 'trail', act: 'take', where: 'bramble_lane' }])).toContainEqual(expect.objectContaining({ type: 'bagTaken', where: 'bramble_lane' }));
    expect(g.state.materials).toBeGreaterThanOrEqual(had + 7);
    expect(g.trails!.record('bramble_lane').bag).toEqual(emptyBag());
    g.step([to('bramble_lane', FOUR)]);
    expect(g.state.trail).toMatchObject({ where: 'bramble_lane', done: 3, stop: 2, again: 6 });
    expect(Object.keys(g.state.trail.rest)).toEqual(['two']);
  });

  it('between two stops they go at once, and a switch can be taken back', () => {
    const g = start();
    past(g, { tries: 1 });
    expect(heard(g.step([to('two')]))).toContainEqual({ type: 'moved on', where: 'two' });
    // Going away for a while is no way round the two tries.
    expect([g.state.trail.tries, g.trails!.record('bramble_lane').tries]).toEqual([0, 1]);
    until(g, () => g.state.trail.leg === 'fight');
    g.step([to('bramble_lane', FOUR)]);
    g.step([{ type: 'trail', act: 'stay' }]);
    until(g, () => g.state.trail.done === 1);
    expect(g.state.trail).toMatchObject({ where: 'two', next: null, team: OTHERS });
  });

  it('a kid found nowhere else is found once, and comes home before the others', () => {
    const g = start();
    past(g);
    g.step([to('two')]);
    until(g, () => g.state.trail.done === 3);
    expect(g.state.trail.bag.specials).toEqual(['gift']);
    expect([g.trails!.found(2), g.trails!.found(2, 'bramble_lane'), g.trails!.unlocked('three')]).toEqual([true, true, true]);
    // Again round with it still in the bag: something small.
    const again = heard(until(g, () => g.state.trail.again === 3)).filter((e) => e.type === 'stopDone');
    expect(again.map((e) => 'first' in e && e.first)).toEqual([false, false, false]);
    g.state.trail.bag.kids = ['fire'];
    const some = new Game(content, options, 3).state.world.kids[0]!;
    while (g.state.world.kids.length < g.capacity) g.state.world.kids.push({ ...structuredClone(some), id: 20_000 + g.state.world.kids.length, type: 'plain', x: 200 + 260 * (g.state.world.kids.length % 7), y: 1800 + 260 * Math.floor(g.state.world.kids.length / 7) });
    g.step([{ type: 'trail', act: 'take' }]);
    expect(g.state.trail.bag).toEqual({ ...emptyBag(), kids: ['fire'], specials: ['gift'] });
    g.state.world.kids.pop();
    const events = g.step([{ type: 'trail', act: 'take' }]);
    expect(events.filter((e) => e.type === 'spawned')).toMatchObject([{ source: 'trail', kid: { type: 'gift' } }]);
    expect(g.state.discoveredKids).toContain('gift');
    expect(g.state.trail.bag).toEqual({ ...emptyBag(), kids: ['fire'] });
    expect(g.trails!.found(2)).toBe(true);
  });

  it('three wait at most in all the bags together', () => {
    const { kid } = trail.rules.again;
    for (const waiting of [2, 3]) {
      const g = start();
      past(g, { again: kid - 1, rest: { two: { done: 1, stop: 1, tries: 0, again: 0, lucky: 0, bag: { ...emptyBag(), kids: Array(waiting).fill('fire') } } } });
      until(g, () => g.state.trail.again === kid);
      expect(g.state.trail.bag.kids, String(waiting)).toHaveLength(3 - waiting);
    }
  });

  it('away they switch as they would have here, and a wish to walk is granted to who walked', () => {
    const about = () => {
      const g = start();
      past(g);
      until(g, () => g.state.trail.leg === 'fight');
      g.step([]);
      g.state.discoveredRecipes.push(pairKey('fire', 'water'));
      const some = new Game(content, options, 3).state.world.kids[0]!;
      g.state.world.kids = ['water', 'kite', 'snow'].map((type, i) => ({ ...structuredClone(some), id: 900 + i, type, x: 600 + 300 * i, y: 2600 }));
      g.state.wishes.open = g.state.world.kids.map((k) => ({ kidId: k.id, type: k.type, want: { kind: 'trail' as const } }));
      g.step([to('two')]);
      return g;
    };
    const [here, away] = [about(), about()];
    steps(here, 400);
    away.reconcile(away.state.accountedUntil + 400_000);
    expect(here.state.trail.where).toBe('two');
    expect(away.state.trail).toMatchObject({ ...here.state.trail, spare: expect.any(Number) });
    for (const k of ['water', 'kite', 'snow']) expect(away.state.friendship[k]?.points ?? 0, k).toBe(here.state.friendship[k]?.points ?? 0);
    expect(here.state.friendship.water!.points).toBeGreaterThan(0);
    expect(here.state.friendship.kite!.points).toBeGreaterThan(0);
  });

  it('a save keeps all of it; one from a game with more trails sends them to the first, and loses nothing', () => {
    const g = start();
    past(g);
    g.step([to('two')]);
    until(g, () => g.state.trail.leg === 'fight');
    g.step([to('bramble_lane', FOUR)]);
    const saved = JSON.parse(JSON.stringify(g.persisted()));
    const again = start(structuredClone(saved));
    expect(again.state.trail).toEqual(g.state.trail);
    steps(g, 60);
    steps(again, 60);
    expect(again.state.trail).toEqual(g.state.trail);
    const less = new Game(content, options, 3, structuredClone(saved));
    expect(less.state.trail).toMatchObject({ where: 'bramble_lane', done: 3, leg: 'walk', rest: { two: { done: 0 } } });
  });
});

describe('the friends out on the trail', () => {
  const game = (saved?: ReturnType<Game['persisted']>, hearts = 0) => {
    const g = new Game(content, options, 3, saved);
    if (!saved) {
      g.state.discoveredKids = [...FOUR, 'chef'];
      g.state.world.kids = [];
      g.state.spawnProgress = -1e12;
      for (const k of FOUR) g.state.friendship[k] = { points: [0, 5, 15, 35, 70, 120][hearts]!, rest: {} };
    }
    return g;
  };

  it('four different kinds the player has met, and only a pair whose recipe is found', () => {
    const g = game();
    expect(g.trails!.open).toBe(true);
    for (const team of [['water', 'fire', 'plain'], ['water', 'fire', 'plain', 'plain'], ['water', 'fire', 'plain', 'snow'], ['water', 'fire', 'plain', 'baker']])
      expect(g.step([walk(team)]).some((e) => e.type === 'rejected')).toBe(true);
    g.step([walk(FOUR, 'steam')]);
    expect(g.state.trail).toMatchObject({ team: FOUR, pair: null });
    g.state.discoveredRecipes.push(pairKey('fire', 'water'), pairKey('fire', 'plain'));
    g.step([walk(FOUR, 'chef')]);
    expect(g.state.trail.pair).toBe('chef');
    // Nobody left the garden for it.
    expect(g.state.world.kids).toEqual([]);
  });

  it('a stop done gives its find once; what is in the bag comes home once', () => {
    const g = game(undefined, 2);
    g.step([walk()]);
    const events = heard(steps(g, 60));
    expect(events.find((e) => e.type === 'stopDone')).toEqual({ type: 'stopDone', where: T.id, team: FOUR, stop: 0, first: true, finds: [T.stops[0]!.find] });
    const { bag } = g.state.trail;
    bag.food.apple = 1;
    const had = g.state.pantry.apple ?? 0;
    const taken = g.step([{ type: 'trail', act: 'take' }, { type: 'trail', act: 'take' }]);
    expect(taken.filter((e) => e.type === 'bagTaken')).toHaveLength(1);
    expect(taken.filter((e) => e.type === 'rejected')).toHaveLength(1);
    expect(g.state.pantry.apple).toBe(had + 1);
    expect(bagEmpty(g.state.trail.bag)).toBe(true);
  });

  it('time away goes exactly as time here, a fight in the middle too', () => {
    for (const hearts of [0, 2]) {
      const [here, away] = [game(undefined, hearts), game(undefined, hearts)];
      here.step([walk()]);
      away.step([walk()]);
      steps(here, 1500.3);
      for (const part of [7.1, 13.2, 400, 1080]) away.reconcile(away.state.accountedUntil + part * 1000);
      const { spare: a, ...one } = here.state.trail;
      const { spare: b, ...two } = away.state.trail;
      expect(two).toEqual(one);
      expect(b).toBeCloseTo(a, 5);
    }
  });

  it('"Try again now" is never later than waiting, however long they have napped (Codex review, #179)', () => {
    const wait = (napped: number, press: boolean) => {
      const g = game();
      g.step([walk()]);
      const leg = (): string => g.state.trail.leg;
      while (leg() !== 'nap') g.step([]);
      steps(g, napped);
      g.step(press ? [{ type: 'trail', act: 'again' }] : []);
      let n = 0;
      for (; leg() !== 'fight'; n++) g.step([]);
      return n;
    };
    for (const napped of [0, 1, 2, 2.7]) expect(wait(napped, true), String(napped)).toBeLessThanOrEqual(Math.min(6, wait(napped, false)));
  });

  it('after two tries without luck they begin anew, and a year away is quickly told', () => {
    const g = game();
    g.step([walk()]);
    const events = heard(steps(g, 900));
    const naps = events.filter((e) => e.type === 'napping');
    expect(naps.length).toBeGreaterThan(1);
    expect(naps[0]).toMatchObject({ next: naps[0]!.stop });
    expect(naps[1]).toMatchObject({ stop: naps[0]!.stop, next: 0 });
    const from = performance.now();
    g.reconcile(g.state.accountedUntil + 365 * 24 * 3_600_000);
    expect(performance.now() - from).toBeLessThan(4000);
    expect(g.state.trail.again).toBeGreaterThan(100_000);
    expect(g.state.trail.bag.food.apple).toBeGreaterThan(100);
  });

  /** Every decoration of the lane is the player's already. */
  const had = (g: Game) => {
    for (const { find } of T.stops) if ('piece' in find) g.state.decor.owned[find.piece] = 1;
  };
  /** Again and again at stops they win: nothing but what a stop done again gives. */
  const around = (again: number, more: object = {}) => {
    const g = game(undefined, 5);
    g.step([walk()]);
    had(g);
    Object.assign(g.state.trail, { done: T.stops.length, stop: 0, again, ...more });
    const finds: Find[][] = [];
    for (let i = 0; finds.length < 3 && i < 30_000; i++) for (const e of g.step([])) if (e.type === 'trail') for (const x of e.events) if (x.type === 'stopDone') finds.push(x.finds);
    return { g, finds };
  };

  it('each stop done again gives one small thing: a Material, or once a round a bite, each time another (D-138)', () => {
    const { g, finds } = around(10);
    expect(finds).toEqual([[{ materials: 1 }], [{ food: T.rules.again.foods[0] }], [{ materials: 1 }]]);
    expect(g.state.trail.bag).toMatchObject({ materials: 2, food: { [T.rules.again.foods[0]!]: 1 } });
    expect(around(23).finds[0]).toEqual([{ food: T.rules.again.foods[1] }]);
  });

  it('now and then a low kid the player knows follows them home, while fewer than three wait (D-138)', () => {
    const { kid, waiting } = T.rules.again;
    const { g, finds } = around(kid - 1);
    const who = (finds[0]![0] as { kid: string }).kid;
    expect(g.state.discoveredKids).toContain(who);
    expect(content.kids.find((k) => k.id === who)!.tier).toBe(1);
    expect(g.state.trail.bag.kids).toEqual([who]);
    // With three waiting, it is a bite.
    expect(around(kid - 1, { bag: { ...emptyBag(), kids: Array(waiting).fill('fire') } }).finds[0]).toEqual([{ food: expect.any(String) }]);
    // Each fourth is of the second tier, if the player knows one; never higher, nor a guest of the weather.
    const tiers = new Set<number>();
    for (let n = 1; n <= 24; n++) {
      const all = game(undefined, 5);
      all.state.discoveredKids = content.kids.map((k) => k.id);
      all.step([walk()]);
      had(all);
      Object.assign(all.state.trail, { done: T.stops.length, again: kid * n - 1 });
      while (!all.state.trail.bag.kids.length) all.step([]);
      const found = content.kids.find((k) => k.id === all.state.trail.bag.kids[0])!;
      expect(found.special || found.rare || content.balance.weatherKids.kinds[found.id]).toBeFalsy();
      tiers.add(found.tier);
    }
    expect([...tiers].sort()).toEqual([1, 2]);
  });

  it('they come home with the bag while there is room; the others wait in it, and nothing is lost (D-138)', () => {
    const g = game(undefined, 1);
    g.step([walk()]);
    const full = g.capacity;
    g.state.trail.bag = { ...emptyBag(), materials: 4, kids: ['fire', 'water', 'plain'] };
    // Room for one only.
    const some = new Game(content, options, 3).state.world.kids[0]!;
    for (let i = 0; i < full - 1; i++) g.state.world.kids.push({ ...structuredClone(some), id: 10_000 + i, type: 'plain', x: 200 + 260 * (i % 7), y: 1800 + 260 * Math.floor(i / 7) });
    const materials = g.state.materials;
    const events = g.step([{ type: 'trail', act: 'take' }]);
    expect(events.find((e) => e.type === 'bagTaken')).toMatchObject({ bag: { kids: ['fire'], materials: 4 } });
    expect(events.filter((e) => e.type === 'spawned')).toMatchObject([{ source: 'trail', kid: { type: 'fire' } }]);
    expect(g.state.world.kids).toHaveLength(full);
    expect(g.state.materials).toBeGreaterThanOrEqual(materials + 4);
    expect(g.state.trail.bag).toEqual({ ...emptyBag(), kids: ['water', 'plain'] });
    // Now only kids wait, and there is no room: said, and nothing changes.
    expect(g.step([{ type: 'trail', act: 'take' }])).toContainEqual({ type: 'rejected', command: 'trail', reason: 'full' });
    expect(g.state.trail.bag.kids).toEqual(['water', 'plain']);
  });

  it('a stop whose decoration the player has not got gives it, however often it was done (D-138)', () => {
    const at = T.stops.findIndex((s) => 'piece' in s.find);
    const { piece } = T.stops[at]!.find as { piece: string };
    const stand = { stop: at, team: FOUR, done: T.stops.length };
    const g = game(undefined, 5);
    g.step([walk()]);
    Object.assign(g.state.trail, stand);
    expect(g.trails!.found(at)).toBe(false);
    const next = () => {
      for (;;) for (const e of heard(g.step([]))) if (e.type === 'stopDone') return e;
    };
    expect(next()).toMatchObject({ stop: at, first: true, finds: [{ piece }] });
    // It lies in the bag, then in the store: never a second one.
    expect(g.trails!.found(at)).toBe(true);
    Object.assign(g.state.trail, { stop: at, leg: 'walk', ticks: 0 });
    expect(next().first).toBe(false);
    g.state.trail.bag = emptyBag();
    g.state.decor.owned[piece] = 1;
    Object.assign(g.state.trail, { stop: at, leg: 'walk', ticks: 0 });
    expect(next().first).toBe(false);
    expect(g.state.trail.bag.pieces).toEqual([]);
    expect(g.state.trail.done).toBe(T.stops.length);
  });

  it('who follows them home is one the player knew by then, not one who came later in the same absence (Codex review, #182)', () => {
    const { kid } = T.rules.again;
    const about = () => {
      const g = game(undefined, 5);
      g.step([walk()]);
      had(g);
      // The follower comes at the first stop, a kid of the Garden's a while after it, one the player hasn't met.
      Object.assign(g.state.trail, { done: T.stops.length, stop: 0, again: kid - 1 });
      g.state.discoveredKids = [...FOUR];
      g.state.gardenSpawns = 1000; // past the quick first ones
      g.state.spawnProgress = g.interval - 600;
      return g;
    };
    const [here, away] = [about(), about()];
    steps(here, 1200);
    away.reconcile(away.state.accountedUntil + 1200 * 1000);
    expect(away.state.trail.bag.kids).toHaveLength(1);
    expect(away.state.discoveredKids).toHaveLength(FOUR.length + 1);
    expect(away.state.discoveredKids).toEqual(here.state.discoveredKids);
    expect(away.state.trail).toMatchObject({ ...here.state.trail, spare: expect.any(Number) });
  });

  it('a wish to walk makes its kind stronger from the same stop on, here and away (Codex review, #182)', () => {
    const wishing = () => {
      const g = game();
      g.state.discoveredRecipes.push(pairKey('fire', 'water'));
      g.state.world.kids = [{ ...structuredClone(new Game(content, options, 3).state.world.kids[0]!), id: 900, type: 'water', x: 600, y: 2600 }];
      g.state.wishes.open = [{ kidId: 900, type: 'water', want: { kind: 'trail' } }];
      g.step([walk()]);
      return g;
    };
    const [here, away] = [wishing(), wishing()];
    steps(here, 1500);
    away.reconcile(away.state.accountedUntil + 1500 * 1000);
    expect(away.state.friendship.water!.points).toBe(here.state.friendship.water!.points);
    expect(away.state.trail).toMatchObject({ ...here.state.trail, spare: expect.any(Number) });
  });

  it('walking brings the four closer, and a heart gained away makes them stronger away (D-138)', () => {
    const { closer } = T.rules;
    const g = game();
    g.step([walk()]);
    g.state.trail.walked = closer - 1;
    for (const k of FOUR) g.state.friendship[k] = { points: content.balance.friendship.hearts[0]! - 1, rest: {} };
    const events: GameEvent[] = [];
    while (g.state.trail.walked < closer) events.push(...g.step([]));
    expect(events.filter((e) => e.type === 'heart').map((e) => (e as { kid: { type: string } }).kid.type)).toEqual(FOUR);
    const away = game();
    away.step([walk()]);
    away.state.trail.walked = closer - 1;
    for (const k of FOUR) away.state.friendship[k] = { points: content.balance.friendship.hearts[0]! - 1, rest: {} };
    const here = game(JSON.parse(JSON.stringify(away.persisted())));
    away.reconcile(away.state.accountedUntil + 1500 * 1000);
    steps(here, 1500);
    expect(away.state.trail).toMatchObject({ ...here.state.trail, spare: expect.any(Number) });
    expect(away.trails!.hearts(FOUR[0]!)).toBe(1);
  });

  it('a save in the middle of a fight goes on with it, taps and all', () => {
    const g = game(undefined, 1);
    g.step([walk()]);
    while (!g.trails!.battle?.ready(0)) g.step([]);
    g.step([{ type: 'trail', act: 'trick', friend: 0 }]);
    steps(g, 1);
    const again = game(JSON.parse(JSON.stringify(g.persisted())));
    expect(again.trails!.battle!.bodies).toEqual(g.trails!.battle!.bodies);
    steps(g, 20);
    steps(again, 20);
    expect(again.state.trail).toEqual(g.state.trail);
  });

  it('others try at once where the last ones got to', () => {
    const g = game();
    Object.assign(g.state.trail, { ...noTrail(), team: FOUR, done: 7, stop: 2 });
    g.step([walk(['chef', 'fire', 'plain', 'stone'])]);
    expect(g.state.trail).toMatchObject({ stop: 7, leg: 'walk', tries: 0 });
  });

  it('a lucky seed betters the next plot, that one only', () => {
    const g = game();
    const kinds = ['plain', 'plain', 'plain'];
    const plain = g.oddsFor(kinds);
    g.state.trail.seeds = 1;
    expect(g.oddsFor(kinds).special).toBeCloseTo(plain.special + T.rules.seed.special);
    expect(g.oddsFor(kinds).rare).toBeCloseTo(plain.rare + T.rules.seed.rare);
    g.state.plots[0]!.seed = { planted: kinds.map((type) => ({ type }) as never), sprout: null, grown: 0 };
    g.step([{ type: 'startGrowing', plot: 0 } as Command]);
    expect(g.state.plots[0]!.seed).toMatchObject({ lucky: true });
    expect(g.state.trail.seeds).toBe(0);
    expect(g.oddsFor(kinds)).toEqual(plain);
  });
});
