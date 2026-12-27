import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { Content } from '../content/types';
import { pairKey } from '../content/validate';
import { validateState } from '../save/record';
import { Game, type Command, type GameEvent } from './game';
import { createRng } from './rng';
import type { Clue, Want } from './wishes';
import { addKid, defaultBox, type Kid, type Site } from './world';

// Wishes and clues (D-130, ROADMAP step 1).
const T0 = 1_700_000_000_000;
const EVERY = content.balance.wishes.everySeconds;
const box = defaultBox(content.balance.body.radius);

/** A decoration at (x, y) with seats side by side. */
function site(id: string, x: number, y: number, seats: number): Site {
  return {
    id,
    name: id,
    drop: { minX: x - 200, minY: y - 100, maxX: x + 200, maxY: y + 100 },
    slots: Array.from({ length: seats }, (_, i) => {
      const at = { x: x - 100 + i * 200, y };
      const approach = { x: at.x, y: y + 150 };
      return { id: i ? 'right' : 'left', ...at, approach, path: [approach, at], clip: 'sit' };
    }),
  };
}
const SITES = [site('bench', 600, 2000, 2), site('pond', 1400, 2000, 2), site('swing', 2200, 2000, 1)];

function game(edit: (c: Content) => void = () => {}, seed = 3): Game {
  const c = structuredClone(content);
  c.balance.wander = { speed: 0, turnChancePerSecond: 0, idleChancePerSecond: 0, idleSeconds: [1, 1], ambientChance: 0 };
  c.balance.spawn = { ...c.balance.spawn, tutorialSpawns: 0, startingKids: 0, intervalSeconds: 1e9 };
  c.balance.wishes.maxOpen = 3;
  edit(c);
  return new Game(c, { bounds: { minX: 0, minY: 0, maxX: 3000, maxY: 3000 }, spawnAt: { x: 1000, y: 300 }, now: T0, sites: SITES }, seed);
}

let at = 0;
const place = (g: Game, type: string): Kid => addKid(g.state.world, type, 200 + (at++ % 6) * 450, 900, createRng(at), 0, box);
/** Wishes start with the first recipe found. */
const started = (g: Game) => g.state.discoveredRecipes.push('x|y');
const of = <T extends GameEvent['type']>(events: GameEvent[], type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
/** Kid `kid` wishes for `want`, and nothing else is open. */
function wishing(g: Game, kid: Kid, want: Want): void {
  g.state.wishes.open = [{ kidId: kid.id, type: kid.type, want }];
  g.state.wishes.progress = 0;
}
const put = (kid: Kid, s: Site): Command => ({ type: 'drop', kidId: kid.id, x: s.slots[0]!.x, y: s.slots[0]!.y, pointer: { x: s.slots[0]!.x, y: s.slots[0]!.y } });

describe('wishes come (D-130)', () => {
  it('none before the first recipe is found; then one at once, and one an hour up to three', () => {
    const g = game();
    for (const t of ['fire', 'water', 'snow', 'stone']) place(g, t);
    g.step([], 10 * EVERY);
    expect(g.state.wishes.open).toEqual([]);
    started(g);
    expect(of(g.step([], 0.1), 'wished')).toHaveLength(1);
    g.step([], EVERY - 1);
    expect(g.state.wishes.open).toHaveLength(1);
    g.step([], 1);
    expect(g.state.wishes.open).toHaveLength(2);
    g.step([], 20 * EVERY);
    expect(g.state.wishes.open).toHaveLength(3);
    // Three kids of three types, each with a wish of its own.
    expect(new Set(g.state.wishes.open.map((w) => w.type)).size).toBe(3);
  });

  it('with every place taken the clock stands: granting one never brings the next at once', () => {
    const g = game((c) => (c.balance.wishes.maxOpen = 1));
    const kid = place(g, 'fire');
    started(g);
    g.step([], 5 * EVERY);
    g.state.pantry.soup = 1;
    wishing(g, kid, { kind: 'food', food: 'soup' });
    const events = g.step([{ type: 'feed', kidId: kid.id, food: 'soup' }], 0.1);
    expect(of(events, 'wishGranted')).toHaveLength(1);
    expect(of(events, 'wished')).toHaveLength(0);
    g.step([], EVERY - 1);
    expect(g.state.wishes.open).toHaveLength(0);
    g.step([], 1.1);
    expect(g.state.wishes.open).toHaveLength(1);
  });

  it('they come while the player is away too, as many as there is time and room for', () => {
    for (const [hours, open] of [[0.5, 1], [1.5, 2], [50, 3]] as const) {
      const g = game();
      for (const t of ['fire', 'water', 'snow', 'stone']) place(g, t);
      started(g);
      g.reconcile(T0 + hours * EVERY * 1000);
      expect(g.state.wishes.open, `${hours} h`).toHaveLength(open);
    }
  });

  it('every wish can be granted with what the player has', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const g = game(undefined, seed);
      const fire = place(g, 'fire');
      started(g);
      g.state.materials = 0;
      g.step([], 0.1);
      // Alone, without a field, a bite or 50 Materials: only a seat is possible.
      expect(g.state.wishes.open[0]!.want.kind).toBe('seat');
      const h = game(undefined, seed);
      place(h, 'fire');
      place(h, 'snow');
      started(h);
      h.state.materials = 1000;
      h.state.pantry = { soup: 1, toast: 1 };
      h.step([], 0.1);
      const { want, type } = h.state.wishes.open[0]!;
      kinds.add(want.kind);
      if (want.kind === 'food') expect(want.food).toBe(content.personality[type]!.favouriteFood);
      if (want.kind === 'friend') expect(want.type).not.toBe(type);
      expect(fire.type).toBe('fire');
    }
    expect([...kinds].sort()).toEqual(['food', 'friend', 'name', 'seat']);
  });
});

describe('wishes come true (D-130)', () => {
  function one(want: Want, type = 'fire') {
    const g = game();
    const kid = place(g, type);
    started(g);
    g.state.materials = 1000;
    g.state.pantry = { soup: 5, toast: 5 };
    wishing(g, kid, want);
    const granted = (...c: Command[]) => of(g.step(c, 0.1), 'wishGranted').length;
    return { g, kid, granted };
  }

  it('food: a bite of that food, no other', () => {
    const { kid, granted } = one({ kind: 'food', food: 'soup' });
    expect(granted({ type: 'feed', kidId: kid.id, food: 'toast' })).toBe(0);
    expect(granted({ type: 'feed', kidId: kid.id, food: 'soup' })).toBe(1);
  });

  it('a seat: put there by the player, on that decoration', () => {
    const { kid, granted } = one({ kind: 'seat', site: 'pond' });
    expect(granted(put(kid, SITES[0]!))).toBe(0);
    expect(granted(put(kid, SITES[1]!))).toBe(1);
  });

  it('a friend: both on one decoration, whoever sits down last', () => {
    for (const first of ['kid', 'friend']) {
      const { g, kid, granted } = one({ kind: 'friend', type: 'snow' });
      const friend = place(g, 'snow');
      const other = place(g, 'stone');
      const [a, b] = first === 'kid' ? [kid, friend] : [friend, kid];
      expect(granted(put(other, SITES[1]!), put(a, SITES[0]!))).toBe(0);
      expect(granted(put(b, SITES[0]!))).toBe(1);
    }
  });

  it('the trail: its kind among the four as a stop is done, and only while it can walk (D-138)', () => {
    const { g } = one({ kind: 'trail' });
    g.state.discoveredKids = ['fire', 'water', 'plain', 'stone', 'snow'];
    const walk = (team: string[]): Command => ({ type: 'trail', act: 'walk', team, pair: null });
    const until = (n: number) => {
      const events: GameEvent[] = [];
      for (let i = 0; i < 6000 && events.filter((e) => e.type === 'trail' && e.events.some((x) => x.type === 'stopDone')).length < n; i++) events.push(...g.step([]));
      return of(events, 'wishGranted').length;
    };
    g.step([walk(['water', 'plain', 'stone', 'snow'])]);
    expect(until(1)).toBe(0);
    g.step([walk(['water', 'plain', 'stone', 'fire'])]);
    expect(until(1)).toBe(1);
    // Walked while the player was away, it comes true as they are back to see it (Codex review, #182).
    const { g: away } = one({ kind: 'trail' });
    away.state.discoveredKids = ['fire', 'water', 'plain', 'stone'];
    away.step([walk(['water', 'plain', 'stone', 'fire'])]);
    away.reconcile(away.state.accountedUntil + 600_000);
    expect(away.state.wishes.open.filter((w) => w.want.kind === 'trail')).toHaveLength(1);
    // Its kind is closer from the stop on, so the next fights go as they would have (and once only).
    const { wish } = content.balance.friendship.points;
    expect(away.state.friendship.fire!.points).toBe(wish);
    const back = new Game(content, { bounds: { minX: 0, minY: 0, maxX: 3000, maxY: 3000 }, spawnAt: { x: 1000, y: 300 }, now: T0, sites: SITES }, 3, JSON.parse(JSON.stringify(away.persisted())));
    for (const h of [away, back]) {
      expect(of(h.step([]), 'wishGranted')).toHaveLength(1);
      expect(h.state.friendship.fire!.points).toBe(wish);
    }
    expect(of(away.step([]), 'wishGranted')).toHaveLength(0);
    // A kid who leaves as the stop is done has no wish granted.
    const left = one({ kind: 'trail' });
    left.g.state.wishes.open[0]!.walked = true;
    left.g.state.world.kids = [];
    expect(of(left.g.step([]), 'wishGranted')).toHaveLength(0);
    // A kid whose kind can't walk there never wishes it.
    const other = one({ kind: 'trail' }, 'baker');
    other.g.state.discoveredKids = ['fire', 'water', 'plain', 'stone', 'baker'];
    other.g.step([], 0.1);
    expect(other.g.state.wishes.open.some((w) => w.want.kind === 'trail')).toBe(false);
  });

  it('a name: any allowed one; clearing it is none', () => {
    const { kid, granted } = one({ kind: 'name' });
    expect(granted({ type: 'name', kidId: kid.id, name: null })).toBe(0);
    expect(granted({ type: 'name', kidId: kid.id, name: 'Ember' })).toBe(1);
  });

  it('granted once: the wish is gone, and counted', () => {
    const { g, kid, granted } = one({ kind: 'food', food: 'soup' });
    const again: Command = { type: 'feed', kidId: kid.id, food: 'soup' };
    expect(granted(again)).toBe(1);
    expect(granted(again)).toBe(0);
    expect(g.state.wishes).toMatchObject({ open: [], granted: 1 });
  });
});

describe('a wish whose kid leaves (D-130)', () => {
  it('goes to another of its type, else it is dropped', () => {
    const g = game();
    const [a, b] = [place(g, 'fire'), place(g, 'fire')];
    started(g);
    wishing(g, a, { kind: 'seat', site: 'bench' });
    g.state.world.kids = g.state.world.kids.filter((k) => k !== a);
    g.step([], 0.1);
    expect(g.state.wishes.open).toEqual([{ kidId: b.id, type: 'fire', want: { kind: 'seat', site: 'bench' } }]);
    g.state.world.kids = [];
    expect(g.step([], 0.1)).toEqual([]);
    expect(g.state.wishes.open).toEqual([]);
  });

  it('one that can no longer come true is replaced at once: no such friend, no way to the food, no such decoration', () => {
    for (const want of [{ kind: 'friend', type: 'snow' }, { kind: 'food', food: 'soup' }, { kind: 'seat', site: 'gone' }] as const) {
      const g = game();
      const kid = place(g, 'fire');
      started(g);
      wishing(g, kid, want);
      expect(of(g.step([], 0.1), 'wished'), want.kind).toHaveLength(1);
      expect(g.state.wishes.open).toHaveLength(1);
      expect(g.state.wishes.open[0]!.want).not.toEqual(want);
    }
  });
});

describe('clues (D-130)', () => {
  const recipe = (key: string) => content.recipes.find((r) => pairKey(r.a, r.b) === key)!;
  /** Grants wishes of `type` one after another and returns the clue of each. */
  function grants(g: Game, type: string, n: number): (Clue | null)[] {
    const kid = place(g, type);
    const food = content.personality[type]!.favouriteFood;
    return Array.from({ length: n }, () => {
      g.state.pantry[food] = 1;
      wishing(g, kid, { kind: 'food', food });
      return of(g.step([{ type: 'feed', kidId: kid.id, food }], 0.1), 'wishGranted')[0]!.clue;
    });
  }

  it('are to recipes not found whose parents the player has both met, the wishing kid’s own first', () => {
    const g = game();
    started(g);
    g.state.discoveredKids = ['plain', 'fire', 'water', 'stone'];
    g.state.discoveredRecipes.push(pairKey('fire', 'water'));
    const [clue] = grants(g, 'fire', 1);
    expect(clue!.known).toBe('fire');
    const r = recipe(clue!.recipe);
    expect(clue!.recipe).not.toBe(pairKey('fire', 'water'));
    for (const p of [r.a, r.b]) expect(g.state.discoveredKids).toContain(p);
    expect(clue!.options).toBeUndefined();
  });

  it('three riddles at most, then more help with one of them; at last a Potatoken', () => {
    const g = game();
    started(g);
    g.state.discoveredKids = content.kids.filter((k) => k.tier <= 2).map((k) => k.id);
    // The Dex milestones these kids reach pay first.
    g.step([], 0);
    const before = g.state.potatokens;
    const open = content.recipes.filter((r) => [r.a, r.b].every((x) => g.state.discoveredKids.includes(x))).length;
    const clues = grants(g, 'fire', 2 * open + 1);
    expect(clues.slice(0, 4).map((c) => !!c!.options)).toEqual([false, false, false, true]);
    // Each recipe gave its two clues, and only then is nothing left.
    expect(clues.indexOf(null)).toBe(2 * open);
    expect(g.state.wishes.clues).toHaveLength(open);
    expect(g.state.wishes.clues.every((c) => c.options)).toBe(true);
    expect(g.state.potatokens).toBe(before + 1);
  });

  it('with too few kids met to hide the other parent among, the second clue waits (Codex review, #171)', () => {
    const g = game();
    started(g);
    g.state.discoveredKids = ['plain', 'fire', 'water', 'chef'];
    const clues = grants(g, 'fire', 12);
    expect(clues.filter(Boolean).length).toBeGreaterThan(0);
    expect(clues.at(-1)).toBeNull();
    expect(g.state.wishes.clues.every((c) => !c.options)).toBe(true);
    // It comes once there are two more it could be.
    g.state.discoveredKids.push('kite', 'sail', 'blizzard', 'builder');
    grants(g, 'fire', 12);
    expect(g.state.wishes.clues.some((c) => c.options)).toBe(true);
    expect(g.state.wishes.clues.every((c) => !c.options || c.options.length === 3)).toBe(true);
  });

  it('the second shows the other parent among kids the player knows, none of which makes anything else with the first', () => {
    const places = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const g = game((c) => (c.balance.wishes.openRiddles = 1), seed);
      started(g);
      g.state.discoveredKids = content.kids.map((k) => k.id);
      const clue = grants(g, 'fire', 2)[1]!;
      const r = recipe(clue.recipe);
      const other = clue.known === r.a ? r.b : r.a;
      expect(clue.options).toHaveLength(3);
      expect(new Set(clue.options).size).toBe(3);
      places.add(clue.options!.indexOf(other));
      for (const k of clue.options!) expect(content.recipes.some((x) => pairKey(x.a, x.b) === pairKey(k, clue.known)), k).toBe(k === other);
    }
    expect([...places].sort()).toEqual([0, 1, 2]);
  });
});

describe('wishes and the rest of the game (D-130)', () => {
  it('never change another roll: with and without them the same kids come and do the same', () => {
    const run = (maxOpen: number) => {
      const c = structuredClone(content);
      c.balance.wishes.maxOpen = maxOpen;
      const g = new Game(c, { bounds: { minX: 0, minY: 0, maxX: 3000, maxY: 3000 }, spawnAt: { x: 1000, y: 300 }, now: T0, sites: SITES }, 11);
      started(g);
      for (let i = 0; i < 6000; i++) g.step([], 0.1);
      return { kids: g.state.world.kids.map((k) => [k.type, k.x, k.y]), rng: [g.state.rngState, g.state.spawnRngState, g.state.cosmeticRngState], open: g.state.wishes.open.length };
    };
    const [without, withThem] = [run(0), run(3)];
    expect(withThem.open).toBeGreaterThan(0);
    expect({ ...withThem, open: 0 }).toEqual(without);
  });

  it('are saved and go on as they were; clues to a recipe that is no more are dropped', () => {
    const g = game();
    for (const t of ['fire', 'water', 'snow', 'stone']) place(g, t);
    started(g);
    g.step([], 2.5 * EVERY);
    const [r, q] = content.recipes as [(typeof content.recipes)[0], (typeof content.recipes)[0]];
    g.state.wishes.clues = [{ recipe: pairKey(r.a, r.b), known: r.a }, { recipe: pairKey(q.a, q.b), known: q.a, options: ['snow', q.b, 'wind'] }];
    const saved = g.persisted();
    expect(validateState(saved, content)).toEqual([]);
    const load = (s: typeof saved) => new Game(content, { bounds: { minX: 0, minY: 0, maxX: 3000, maxY: 3000 }, spawnAt: { x: 1000, y: 300 }, sites: SITES }, 1, s);
    expect(load(saved).persisted().wishes).toEqual(saved.wishes);
    expect(load(saved).persisted().wishRngState).toBe(saved.wishRngState);
    const odd = structuredClone(saved);
    odd.wishes.clues.push({ recipe: 'fire|gone', known: 'fire' });
    expect(load(odd).persisted().wishes.clues).toEqual(saved.wishes.clues);
  });

  it('a save must carry wishes that can be read', () => {
    const g = game();
    const kid = place(g, 'fire');
    const wish = { kidId: kid.id, type: 'fire', want: { kind: 'name' } };
    const bad: unknown[] = [
      undefined,
      { open: [], progress: -1, granted: 0, clues: [] },
      { open: [], progress: 0, granted: 0.5, clues: [] },
      { open: [wish, wish], progress: 0, granted: 0, clues: [] },
      { open: [{ ...wish, type: 'nobody' }], progress: 0, granted: 0, clues: [] },
      { open: [{ ...wish, want: { kind: 'food', food: 'gravel' } }], progress: 0, granted: 0, clues: [] },
      { open: [{ ...wish, want: { kind: 'moon' } }], progress: 0, granted: 0, clues: [] },
      { open: [], progress: 0, granted: 0, clues: [{ recipe: 'a|b', known: 'nobody' }] },
      { open: [], progress: 0, granted: 0, clues: [{ recipe: 'a|b', known: 'fire', options: ['water'] }] },
    ];
    const s = g.persisted();
    expect(validateState({ ...s, wishes: { open: [wish], progress: 0, granted: 0, clues: [] } }, content)).toEqual([]);
    for (const wishes of bad) expect(validateState({ ...s, wishes }, content), JSON.stringify(wishes)).toEqual(['wishes is invalid']);
  });
});
