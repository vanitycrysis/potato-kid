import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { createRng } from '../sim/rng';
import { Battle, type BattleEvent, type Body, type Tap } from './battle';
import { inOrder, makes, member, nobodyMakes, player, trail, walkFor, watcher } from './play';
import type { Part, TrailDef } from './types';
import { Walk } from './walk';

const def = (change: (d: TrailDef) => void = () => {}): TrailDef => {
  const d = structuredClone(trail);
  change(d);
  return d;
};
/** Four friends at a stop of these enemies, none of whom hits unless told to. */
function fight(kinds: string[], enemies: string[], change: (d: TrailDef) => void = () => {}, pairs = nobodyMakes as typeof makes): Battle {
  const d = def((x) => {
    x.stops = [enemies];
    x.rules.patience = 1e9;
    change(x);
  });
  return new Battle(d, kinds.map((k) => member(k, 0)), 0, createRng(1), pairs);
}
const run = (b: Battle, seconds: number, taps: Tap[] = []): BattleEvent[] => {
  const events = b.step(0.1, taps);
  for (let t = 0.1; t < seconds - 1e-9; t += 0.1) events.push(...b.step(0.1));
  return events;
};
const foe = (b: Battle, i = 0): Body => b.state.bodies.filter((x) => x.side === 'enemy')[i]!;
const quiet = (d: TrailDef) => {
  for (const e of [...Object.values(d.friends), ...Object.values(d.enemies)]) e.every = 1e9;
};
/** A fight where only the first friend's ability, of these parts, does anything. */
function only(parts: Part[], enemies = ['beetle'], change: (d: TrailDef) => void = () => {}): Battle {
  const b = fight(['plain', 'water', 'stone', 'chef'], enemies, (d) => {
    quiet(d);
    for (const e of Object.values(d.enemies)) e.tricks = [];
    d.friends.plain!.ability = { name: 'x', seconds: 10, parts };
    change(d);
  });
  b.state.bodies[0]!.charge = 1;
  return b;
}

describe('the data of the trail (D-131)', () => {
  it('twelve friends of the game, and only enemies that exist', () => {
    const ids = new Set(content.kids.map((k) => k.id));
    expect(Object.keys(trail.friends)).toHaveLength(12);
    for (const id of Object.keys(trail.friends)) expect(ids).toContain(id);
    expect(trail.stops).toHaveLength(12);
    for (const s of trail.stops) for (const e of s) expect(trail.enemies[e]).toBeDefined();
    for (const e of Object.values(trail.enemies)) for (const t of e.tricks) if (t.do === 'call') expect(trail.enemies[t.who]).toBeDefined();
  });

  it('seven figures at most stand on a stop at once, help included', () => {
    for (const s of trail.stops) {
      const help = s.flatMap((e) => trail.enemies[e]!.tricks).reduce((n, t) => n + (t.do === 'call' ? t.count : 0), 0);
      expect(s.length + help).toBeLessThanOrEqual(4);
    }
  });
});

describe('a fight', () => {
  it('runs by itself and ends, the same each time', () => {
    const once = () => {
      const b = new Battle(trail, inOrder(['plain', 'fire', 'water', 'snow']).map((k) => member(k, 1)), 3, createRng(9), makes);
      const events: BattleEvent[] = [];
      while (!b.state.over) events.push(...b.step(0.1));
      return { over: b.state.over, time: b.state.time, events };
    };
    expect(once()).toEqual(once());
    expect(once().over).toBe('won');
  });

  it('an ability fills, waits for a tap, and goes off by itself in the end', () => {
    const b = fight(['fire', 'water', 'stone', 'chef'], ['beetle'], (d) => {
      quiet(d);
      d.enemies.beetle!.tricks = [];
      d.rules.patience = 4;
    });
    expect(b.step(0.1, [0])).toEqual([]); // not full: a tap does nothing
    run(b, 10);
    expect(b.ready(0)).toBe(true);
    const events = run(b, 4.2);
    expect(events.filter((e) => e.type === 'ability')).toContainEqual({ type: 'ability', who: 0 });
    expect(b.ready(0)).toBe(false);
  });

  it('after a tap the player has longer with the others', () => {
    const b = fight(['fire', 'water', 'stone', 'chef'], ['beetle'], (d) => {
      quiet(d);
      d.enemies.beetle!.tricks = [];
      d.rules.patience = 4;
    });
    b.state.bodies[0]!.charge = b.state.bodies[1]!.charge = 1;
    const events = run(b, 8, [0]);
    expect(events.filter((e) => e.type === 'ability')).toEqual([{ type: 'ability', who: 0 }]);
    expect(b.ready(1)).toBe(true);
  });

  it('a stun or a push calls off the big hit; a shield bears it', () => {
    const big = (part: Part[] | null) => {
      const b = fight(['stone', 'plain', 'water', 'chef'], ['beetle'], (d) => {
        for (const f of Object.values(d.friends)) f.every = 1e9;
        d.enemies.beetle!.every = 1e9;
        if (part) d.friends.plain!.ability = { name: 'x', seconds: 1e9, parts: part };
      });
      b.state.bodies[1]!.charge = 1;
      const events = run(b, 6.5);
      expect(events.some((e) => e.type === 'gather')).toBe(true);
      events.push(...run(b, 3.5, part ? [1] : []));
      return { lost: b.state.bodies[0]!.most - b.state.bodies[0]!.energy, foiled: events.some((e) => e.type === 'foiled') };
    };
    expect(big(null)).toEqual({ lost: 44, foiled: false });
    expect(big([{ do: 'stun', to: 'threat', seconds: 2 }])).toEqual({ lost: 0, foiled: true });
    expect(big([{ do: 'push', to: 'all', seconds: 2 }])).toEqual({ lost: 0, foiled: true });
    expect(big([{ do: 'shield', to: 'friends', share: 0.2, seconds: 5 }]).lost).toBeCloseTo(44 - 150 * 0.2);
    // The rest of the hit comes back to the one who gave it.
    expect(big([{ do: 'bounce', to: 'friends', share: 0.5, seconds: 5 }]).lost).toBe(22);
  });

  it('each part does what it says', () => {
    const after = (parts: Part[], enemies?: string[]) => {
      const b = only(parts, enemies);
      run(b, 0.1, [0]);
      return b;
    };
    expect(foe(after([{ do: 'hit', to: 'front', power: 2 }])).energy).toBeCloseTo(210 - 20);
    const burnt = only([{ do: 'burn', to: 'front', power: 5, seconds: 5 }]);
    run(burnt, 8, [0]);
    expect(foe(burnt).energy).toBeCloseTo(210 - 50);
    const back = after([{ do: 'hit', to: 'backTwo', power: 1 }], ['snail', 'ladybird', 'thistle']);
    expect([0, 1, 2].map((i) => foe(back, i).most - foe(back, i).energy)).toEqual([0, 10, 10]);
    expect(foe(after([{ do: 'slow', to: 'all', by: 0.3, seconds: 3 }])).slow).toMatchObject({ by: 0.3 });
    expect(after([{ do: 'boost', to: 'friends', by: 0.5, seconds: 5 }]).friends.every((f) => f.boost)).toBe(true);
    const tired = only([{ do: 'heal', to: 'weakest', share: 0.3 }]);
    tired.state.bodies[2]!.energy = 15;
    run(tired, 0.1, [0]);
    expect(tired.state.bodies[2]!.energy).toBeCloseTo(15 + 45);
    // The muddled one hits its own side, once.
    const muddled = only([{ do: 'muddle', to: 'front' }], ['ant', 'ant'], (d) => (d.enemies.ant!.every = 1));
    const hits = run(muddled, 1.6, [0]).filter((e) => e.type === 'hit');
    expect(hits.some((e) => e.type === 'hit' && e.from === 4 && e.to === 5)).toBe(true);
  });

  it('in its shell a snail feels little, and does nothing', () => {
    const b = fight(['fire', 'water', 'stone', 'chef'], ['snail'], (d) => {
      quiet(d);
      d.friends.fire!.ability = { name: 'x', seconds: 1e9, parts: [{ do: 'hit', to: 'front', power: 1 }] };
    });
    run(b, 5.1);
    expect(foe(b).shut).toBe(true);
    b.state.bodies[0]!.charge = 1;
    run(b, 0.1, [0]);
    expect(foe(b).most - foe(b).energy).toBeCloseTo(12 * 0.2);
    run(b, 3);
    expect(foe(b).shut).toBe(false);
  });

  it('the pair whose recipe is found has one move at a stop', () => {
    const b = fight(['plain', 'water', 'stone', 'chef'], ['beetle'], quiet, (a, c) => ([a, c].sort().join() === 'plain,water' ? 'firefighter' : null));
    expect(b.pairReady).toBe(false);
    expect(run(b, 9.2, ['pair']).some((e) => e.type === 'pair')).toBe(false);
    expect(b.pairReady).toBe(true);
    expect(b.step(0.1, ['pair'])).toContainEqual({ type: 'pair', who: [0, 1], result: 'firefighter' });
    expect(foe(b).most - foe(b).energy).toBeCloseTo(30);
    expect(b.pairReady).toBe(false);
    // Without the recipe there is none.
    expect(fight(['plain', 'water', 'stone', 'chef'], ['beetle']).state.pair).toBeNull();
  });

  it('the big one calls help twice', () => {
    const b = only([{ do: 'hit', to: 'front', power: 15 }], ['turnip'], (d) => (d.enemies.turnip!.tricks = trail.enemies.turnip!.tricks));
    run(b, 0.2, [0]);
    expect(b.up('enemy')).toHaveLength(3);
  });

  it('never goes on for ever', () => {
    const b = fight(['plain', 'water', 'stone', 'chef'], ['beetle'], (d) => {
      quiet(d);
      for (const f of Object.values(d.friends)) f.ability.seconds = 1e9;
      d.enemies.beetle!.tricks = [];
    });
    run(b, trail.rules.longest + 1);
    expect(b.state.over).toBe('lost');
  });
});

describe('the way along the trail', () => {
  const team = inOrder(['plain', 'fire', 'water', 'stone']);

  it('from stop to stop with some rest; napping, they wake one stop back', () => {
    const w = new Walk(trail, Walk.start(trail, team.map((k) => member(k, 0))), createRng(4), nobodyMakes);
    const seen: string[] = [];
    let from = 0;
    for (let i = 0; i < 6000 && !seen.includes('napping'); i++)
      for (const e of w.step(0.1)) {
        if (e.type === 'stopDone' || e.type === 'napping') {
          seen.push(e.type);
          from = e.stop;
        }
        if (e.type === 'stopDone') for (const m of w.state.team) expect(m.energy).toBeGreaterThanOrEqual(trail.rules.walk.rest);
      }
    expect(seen.at(-1)).toBe('napping');
    expect(w.state).toMatchObject({ stop: from - 1, phase: 'nap' });
    expect(w.state.team.every((m) => m.energy === 1)).toBe(true);
  });

  it('a walk kept in the save goes on where it was, a fight from its beginning', () => {
    const w = new Walk(trail, Walk.start(trail, team.map((k) => member(k, 0))), createRng(4), nobodyMakes);
    while (w.state.phase !== 'fight' || w.state.stop < 1) w.step(0.1);
    const again = new Walk(trail, JSON.parse(JSON.stringify(w.state)), createRng(4), nobodyMakes);
    expect(again.step(0.1)).toEqual([{ type: 'arrived', stop: 1 }]);
  });

  it('tapping well gets further than watching, and hearts further than none', () => {
    const reach = (hearts: number, who: typeof watcher) =>
      [1, 2, 3, 4].reduce((n, seed) => n + walkFor(team.map((k) => member(k, hearts)), 600, who, seed).best, 0);
    const [plain, tapped, friends] = [reach(0, watcher), reach(0, player), reach(4, watcher)];
    expect(tapped).toBeGreaterThan(plain);
    expect(friends).toBeGreaterThan(plain);
  });
});
