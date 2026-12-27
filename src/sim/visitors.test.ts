import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { mapData } from '../content/artData';
import { mapOptions, VISITOR_PLACE } from '../content/artRules';
import { pairKey } from '../content/validate';
import { Game, type Command, type GameEvent, type PersistedState } from './game';
import { createRng } from './rng';
import { isFree, standsIn } from './space';
import { addKid, defaultBox } from './world';

// Visitors at the flower arch (D-130, ROADMAP step 4), on the real map.
const map = mapOptions(mapData!);
const gift = { name: 'A gift', solid: [-30, -30, 30, 0], drop: [0, 0, 0, 0], clip: '', seats: [], up: 0 };
const shapes = { ...map.decor.shapes, berry_pincushion: gift, log_engine: gift, pond_chime: gift, jam_lantern: gift };
const { firstSeconds, gapSeconds, staySeconds, guests } = content.balance.visitors;
const HOUR = 3600;
const FIRST = pairKey(content.recipes[0]!.a, content.recipes[0]!.b);
const [KID_BOX, ALL] = [defaultBox(content.balance.body.radius), Object.keys(guests)];

function game(change: (c: typeof content) => void = () => {}, saved?: PersistedState, seed = 3, spots = VISITOR_PLACE.spots): Game {
  const c = structuredClone(content);
  c.balance.wander = { speed: 0, turnChancePerSecond: 0, idleChancePerSecond: 0, idleSeconds: [1, 1], ambientChance: 0 };
  c.balance.spawn = { ...c.balance.spawn, tutorialSpawns: 0, startingKids: 0, intervalSeconds: 1e12 };
  c.balance.wishes.maxOpen = 0;
  change(c);
  const g = new Game(c, { ...map, decor: { ...map.decor, shapes }, visitors: { ...VISITOR_PLACE, spots }, now: 0 }, seed, saved);
  if (!saved) g.state.discoveredRecipes.push(FIRST);
  return g;
}
/** A garden only this guest calls at. */
const only = (who: string, seed = 3) => game((c) => (c.balance.visitors.guests = { [who]: guests[who]! }), undefined, seed);
const run = (g: Game, ...commands: Command[]): GameEvent[] => g.step(commands, 0);
const wait = (g: Game, seconds: number) => g.reconcile(g.state.accountedUntil + seconds * 1000);
const to = (who: string, act: 'ask' | 'deal' | 'pass'): Command => ({ type: 'visitor', who, act });
const solids = (g: Game) => g.state.world.obstacles.filter((o) => o.what === 'visitor');
const done = (events: GameEvent[]) => events.find((e) => e.type === 'visitorDone');
const kid = (g: Game, x = 1000, y = 3000) => addKid(g.state.world, 'plain', x, y, createRng(x), 0, KID_BOX);

describe('who comes, and when', () => {
  it('nobody before the first recipe; then the first after some hours, and it stays', () => {
    const g = game();
    g.state.discoveredRecipes = [];
    wait(g, 100 * HOUR);
    expect(g.state.visitors).toMatchObject({ here: null, wait: firstSeconds });
    g.state.discoveredRecipes = [FIRST];
    wait(g, firstSeconds - 1);
    expect(g.state.visitors.here).toBeNull();
    const came = g.step([], 1);
    const here = g.state.visitors.here!;
    expect(came).toContainEqual({ type: 'visitorCame', who: here.who });
    // A year later it is the same guest, with the same terms.
    const was = structuredClone(here);
    wait(g, 365 * 24 * HOUR);
    expect(g.state.visitors.here).toEqual(was);
  });

  it('the same guests come whether the player is there or away', () => {
    const see = (steps: number) => {
      const g = game();
      const who: string[] = [];
      for (let visit = 0; visit < 6; visit++) {
        for (let i = 0; i < steps; i++) wait(g, firstSeconds / steps);
        while (!g.state.visitors.here) for (let i = 0; i < steps; i++) wait(g, (12 * HOUR) / steps);
        who.push(g.state.visitors.here.who);
        run(g, to(g.state.visitors.here.who, 'pass'));
        wait(g, staySeconds);
      }
      return who;
    };
    expect(see(1)).toEqual(see(7));
  });

  it('who may come is settled as they come, not by whom the player met later (Codex review)', () => {
    const came = (seed: number, parts: number[]) => {
      const g = game((c) => (c.balance.spawn.intervalSeconds = 1200), undefined, seed);
      // A wish granted, but no clue to give before the Garden's next kid.
      g.state.wishes.granted = 1;
      g.state.visitors.wait = 100;
      for (const p of parts) wait(g, p);
      return g.state.visitors.here?.who;
    };
    for (let seed = 1; seed <= 25; seed++) expect(came(seed, [2400])).toBe(came(seed, [100, 2300]));
  });

  it('everybody has a turn before anybody comes again, and never twice in a row', () => {
    const g = game();
    g.state.fields.push({ food: 'apple', workers: [], progress: 0 });
    g.state.discoveredKids = content.kids.map((k) => k.id);
    const who: string[] = [];
    for (let i = 0; i < 40; i++) {
      g.state.wishes.granted++;
      wait(g, Math.max(firstSeconds, ...gapSeconds) + staySeconds);
      who.push(g.state.visitors.here!.who);
      run(g, to(who[i]!, 'pass'));
    }
    for (let i = 0; i < 40; i += ALL.length) expect(who.slice(i, i + ALL.length).sort()).toEqual([...ALL].sort());
    who.forEach((w, i) => expect(w).not.toBe(who[i - 1]));
  });

  it('only somebody the player can help comes', () => {
    // No field and no apple, no bench, no wish granted: only Dell has a reason.
    for (let seed = 1; seed < 12; seed++) {
      const g = game(undefined, undefined, seed);
      g.state.decor.placed.forEach((p, site) => p && ['bench', 'flower_bench'].includes(p.id) && run(g, { type: 'storeDecoration', site }));
      wait(g, firstSeconds);
      expect(g.state.visitors.here!.who).toBe('dell');
    }
    // And with no reason at all nobody comes, until there is one.
    const g = only('pip');
    wait(g, 90 * HOUR);
    expect(g.state.visitors.here).toBeNull();
    g.state.pantry.apple = 2;
    expect(g.step([], 0.1)).toContainEqual({ type: 'visitorCame', who: 'pip' });
  });
});

describe('what they came for', () => {
  it('a trade takes its price once and leaves its gift put away', () => {
    const g = only('pip');
    g.state.pantry.apple = 5;
    wait(g, firstSeconds);
    expect(done(run(g, to('pip', 'deal')))).toEqual({ type: 'visitorDone', who: 'pip', passed: false, gift: 'berry_pincushion', clue: null });
    expect([g.state.pantry.apple, g.decorStored('berry_pincushion')]).toEqual([3, 1]);
    expect(run(g, to('pip', 'deal'))).toContainEqual({ type: 'rejected', command: 'visitor', reason: 'gone' });
    expect([g.state.pantry.apple, g.decorStored('berry_pincushion')]).toEqual([3, 1]);
  });

  it('a trade the player can’t pay costs nothing, and waits', () => {
    const p = only('pip');
    p.state.pantry.apple = 2;
    wait(p, firstSeconds);
    p.state.pantry.apple = 1;
    expect(run(p, to('pip', 'deal'))).toEqual([{ type: 'rejected', command: 'visitor', reason: 'noFood' }]);
    expect([p.state.pantry.apple, p.state.visitors.here!.left]).toEqual([1, null]);
    const d = only('dell');
    wait(d, firstSeconds);
    d.state.materials = 89;
    expect(run(d, to('dell', 'deal'))).toEqual([{ type: 'rejected', command: 'visitor', reason: 'cost' }]);
    d.state.materials = 91;
    expect(done(run(d, to('dell', 'deal')))).toMatchObject({ gift: 'log_engine' });
    expect(d.state.materials).toBe(1);
  });

  it('Dell asks for half an hour of what the garden earns, fixed as Dell comes', () => {
    const g = only('dell');
    for (let i = 0; i < 8; i++) kid(g, 600 + 260 * i, 3200).type = 'rainbow';
    const price = Math.round((g.income * 1800) / 10) * 10;
    expect(price).toBeGreaterThan(90);
    wait(g, firstSeconds);
    expect(g.state.visitors.here!.price).toBe(price);
    g.state.world.kids.length = 1;
    g.step([], 1);
    expect(g.state.visitors.here!.price).toBe(price);
  });

  it('Dell’s price is of the moment Dell came, however long the player was away (Codex review)', () => {
    const price = (parts: number[]) => {
      const g = only('dell');
      for (let i = 0; i < 60; i++) kid(g, 400 + 40 * i, 3000);
      // Happy until well after Dell came, but not until the player is back.
      for (const k of g.state.world.kids) k.happy = { left: firstSeconds + 100, favourite: true };
      for (const seconds of parts) wait(g, seconds);
      return g.state.visitors.here!.price;
    };
    const there = price([firstSeconds]);
    expect(there).toBeGreaterThan(guests.dell!.business.kind === 'materials' ? guests.dell!.business.least : 0);
    expect(price([firstSeconds + 200])).toBe(there);
    expect(price([firstSeconds - 1, 201])).toBe(there);
  });

  it('a favour counts once the player has seen what is asked, and only the right one', () => {
    const g = only('dot');
    g.state.pantry = { apple: 9, soup: 9 };
    wait(g, firstSeconds);
    const k = kid(g);
    const feed = (food: string) => run(g, { type: 'feed', kidId: k.id, food });
    expect(feed('apple').map((e) => e.type)).toContain('fed');
    expect(g.state.visitors.here!.left).toBeNull();
    run(g, to('dot', 'ask'));
    expect(done(feed('soup'))).toBeUndefined();
    expect(done(feed('apple'))).toMatchObject({ who: 'dot', gift: 'jam_lantern' });
    expect(g.decorStored('jam_lantern')).toBe(1);
    // Asking for the gift itself gets nothing.
    const m = only('moss');
    wait(m, firstSeconds);
    expect(run(m, to('moss', 'deal'))).toEqual([{ type: 'rejected', command: 'visitor', reason: 'invalid' }]);
    run(m, to('moss', 'ask'));
    const sitter = kid(m);
    const bench = m.sites.findIndex((s) => s.id === 'bench');
    const { x, y } = m.sites[bench]!.slots[0]!;
    m.step([{ type: 'pickUp', kidId: sitter.id }], 0);
    expect(done(m.step([{ type: 'drop', kidId: sitter.id, x, y, pointer: { x, y } }], 0))).toMatchObject({ who: 'moss', gift: 'pond_chime' });
  });

  it('a letter gives one clue for wishes granted since the last, and only while there is one to give', () => {
    const g = only('folio');
    g.state.discoveredKids = content.kids.filter((k) => k.tier <= 2).map((k) => k.id);
    wait(g, firstSeconds);
    expect(g.state.visitors.here).toBeNull();
    g.state.wishes.granted = 2;
    g.step([], 1);
    const e = done(run(g, to('folio', 'deal')));
    expect(e).toMatchObject({ who: 'folio', gift: null, clue: g.state.wishes.clues[0] });
    expect([g.state.wishes.clues.length, g.state.wishes.granted, g.state.visitors.read]).toEqual([1, 2, 2]);
    wait(g, staySeconds + Math.max(...gapSeconds));
    expect(g.state.visitors.here).toBeNull();
    // Every recipe found while Folio waited: the letter is kept, not lost.
    g.state.wishes.granted = 3;
    g.step([], 1);
    const all = content.recipes.map((r) => pairKey(r.a, r.b));
    g.state.discoveredRecipes = all;
    expect(run(g, to('folio', 'deal'))).toEqual([{ type: 'rejected', command: 'visitor', reason: 'notReady' }]);
    expect(g.state.visitors.here!.left).toBeNull();
  });

  it('sent on, it takes nothing and gives nothing, and says goodbye like the others', () => {
    const g = only('pip');
    g.state.pantry.apple = 5;
    wait(g, firstSeconds);
    expect(done(run(g, to('pip', 'pass')))).toEqual({ type: 'visitorDone', who: 'pip', passed: true, gift: null, clue: null });
    expect([g.state.pantry.apple, g.decorStored('berry_pincushion')]).toEqual([5, 0]);
    expect(g.step([], staySeconds - 1).some((e) => e.type === 'visitorLeft')).toBe(false);
    expect(g.step([], 1)).toContainEqual({ type: 'visitorLeft', who: 'pip' });
    expect(gapSeconds).toContain(g.state.visitors.wait);
  });
});

describe('where they stand', () => {
  it('on ground of its own while it is here, kids stepping aside, and the garden stays open', () => {
    const g = only('dell');
    const { x, y } = VISITOR_PLACE.spots[0]!;
    const k = kid(g, x, y);
    wait(g, firstSeconds);
    expect(solids(g)).toHaveLength(1);
    expect(isFree(g.state.world, k.box, k.x, k.y, k.id)).toBe(true);
    expect(g.decorMisfit('berry_pincushion', x, y)).toEqual({ why: 'visitor' });
    run(g, to('dell', 'pass'));
    g.step([], staySeconds);
    expect(solids(g)).toHaveLength(0);
    // Wherever kids could walk before they still can: a piece fits just where it did.
    const free = only('dell');
    const at = { x: 1000, y: 2700 };
    expect(only('dell').decorMisfit('daisy_pot', at.x, at.y)).toEqual(free.decorMisfit('daisy_pot', at.x, at.y));
  });

  it('beside whatever the player has put under the arch', () => {
    const g = only('dell');
    const { x, y } = VISITOR_PLACE.spots[0]!;
    g.state.materials = 1e6;
    expect(run(g, { type: 'placeDecoration', id: 'daisy_pot', x, y, buy: true }).map((e) => e.type)).toContain('decorationPlaced');
    wait(g, firstSeconds);
    expect(g.state.visitors.here!.spot).toBeGreaterThan(0);
    const [mine] = solids(g);
    const others = g.state.world.obstacles.filter((o) => o !== mine);
    expect(others.some((o) => o.box.minX < mine!.box.maxX && o.box.maxX > mine!.box.minX && o.box.minY < mine!.box.maxY && o.box.maxY > mine!.box.minY)).toBe(false);
  });

  it('never in the way to a seat, even with every spot by one (Codex review)', () => {
    const g = only('dell');
    g.state.materials = 1e6;
    expect(run(g, { type: 'placeDecoration', id: 'deck_chair', x: 1360, y: 1580, buy: true }).map((e) => e.type)).toContain('decorationPlaced');
    const ways = () => g.sites.flatMap((s) => s.slots.flatMap((q) => q.path));
    const shut = (all: Game) => ways().filter((p) => solids(all).some((o) => standsIn(o, p.x, p.y)));
    wait(g, firstSeconds);
    expect(g.state.visitors.here!.spot).toBeGreaterThan(0);
    expect([solids(g).length, shut(g)]).toEqual([1, []]);
    // With no other spot it stands there all the same, and nobody has to go round it; so too once loaded.
    const one = game((c) => (c.balance.visitors.guests = { dell: guests.dell! }), undefined, 3, [VISITOR_PLACE.spots[0]!]);
    one.state.materials = 1e6;
    run(one, { type: 'placeDecoration', id: 'deck_chair', x: 1360, y: 1580, buy: true });
    wait(one, firstSeconds);
    expect(one.state.visitors.here).toMatchObject({ spot: 0 });
    expect(solids(one)).toEqual([]);
    expect(solids(game(undefined, one.persisted(), 3, [VISITOR_PLACE.spots[0]!]))).toEqual([]);
  });

  it('gives up its ground for a seat that Undo puts back beside it, and has it again after (Codex review)', () => {
    const g = only('dell');
    g.state.materials = 1e6;
    run(g, { type: 'placeDecoration', id: 'deck_chair', x: 1360, y: 1580, buy: true });
    const site = g.state.decor.placed.findIndex((p) => p?.id === 'deck_chair');
    run(g, { type: 'storeDecoration', site });
    g.state.visitors.wait = 0.05;
    g.step([], 0.1);
    expect(g.state.visitors.here).toMatchObject({ spot: 0 });
    expect(solids(g)).toHaveLength(1);
    expect(run(g, { type: 'undoDecoration' }).map((e) => e.type)).toContain('decorationUndone');
    expect(solids(g)).toEqual([]);
    // The chair away again, the guest has its ground back: nobody walks through it.
    run(g, { type: 'storeDecoration', site });
    expect(solids(g)).toHaveLength(1);
    // It is still there, and goes as any other does.
    run(g, to('dell', 'pass'));
    g.step([], staySeconds);
    expect(g.state.visitors.here).toBeNull();
  });

  it('a save keeps the guest, its terms and its ground; a guest the game no longer has is gone', () => {
    const g = only('dell');
    wait(g, firstSeconds);
    run(g, to('dell', 'ask'));
    const saved = g.persisted();
    const back = game(undefined, saved);
    expect(back.state.visitors).toEqual(g.state.visitors);
    expect(solids(back)).toEqual(solids(g));
    const gone = game((c) => delete c.balance.visitors.guests.dell, saved);
    expect([gone.state.visitors.here, solids(gone)]).toEqual([null, []]);
  });
});
