import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { mapData } from '../content/artData';
import { mapOptions, mapSites } from '../content/artRules';
import { Game, type Command, type GameEvent, type PersistedState } from './game';
import { createRng } from './rng';
import { isFree, standsIn, standsInAny } from './space';
import { dropSlot, visitOf } from './visits';
import { addKid, defaultBox } from './world';

// A garden of the player's own, on the real map (D-130, ROADMAP step 3).
const map = mapOptions(mapData!);
/** Some of the shop's and a keepsake, in Astra's proposed sizes, whether or not they are drawn yet. */
const extra = {
  daisy_pot: { name: 'Daisy pot', solid: [-37, -31, 37, 0], drop: [0, 0, 0, 0], clip: '', seats: [], up: 0 },
  toadstool: { name: 'Toadstool', solid: [-71, -50, 71, 0], drop: [-90, -200, 90, 80], clip: 'decoration_sitting', seats: [[0, -89]], up: 125 },
  rose_pavilion: { name: 'Rose pavilion', solid: [-220, -94, 220, 0], drop: [-230, -260, 230, 80], clip: 'decoration_sitting', seats: [[-100, -42], [100, -42]], up: 125 },
  keepsake_flower: { name: 'Petal post', solid: [-30, -31, 30, 0], drop: [0, 0, 0, 0], clip: '', seats: [], up: 0 },
};
const options = { ...map, decor: { ...map.decor, shapes: { ...map.decor.shapes, ...extra } } };
const box = defaultBox(content.balance.body.radius);
const shop = content.balance.decorations.shop;
const [BENCH, POND, SWING] = [0, 1, 6];

function game(saved?: PersistedState): Game {
  const c = structuredClone(content);
  c.balance.wander = { speed: 0, turnChancePerSecond: 0, idleChancePerSecond: 0, idleSeconds: [1, 1], ambientChance: 0 };
  c.balance.spawn = { ...c.balance.spawn, tutorialSpawns: 0, startingKids: 0, intervalSeconds: 1e9 };
  c.balance.wishes.maxOpen = 0;
  const g = new Game(c, { ...options, now: 1 }, 3, saved);
  g.state.materials = 1e6;
  return g;
}
const run = (g: Game, ...commands: Command[]): GameEvent[] => g.step(commands, 0);
const add = (g: Game, type: string, x: number, y: number) => addKid(g.state.world, type, x, y, createRng(x), 0, box);
const solids = (g: Game) => g.state.world.obstacles.filter((o) => o.site !== undefined).sort((a, b) => a.site! - b.site!);

/** Places on a coarse grid where decoration `id` may stand. */
function room(g: Game, id: string, site: number | null = null): { x: number; y: number }[] {
  const { maxX, maxY } = options.bounds;
  const out: { x: number; y: number }[] = [];
  for (let y = 200; y < maxY; y += 240) for (let x = 200; x < maxX; x += 160) if (g.decorMisfit(id, x, y, site) === null) out.push({ x, y });
  return out;
}

/** The nearest place, within a hand's breadth of where one stands or stood, that is free for it. */
const beside = (g: Game, p: { id: string; x: number; y: number }, site: number | null = null) =>
  Array.from({ length: 49 }, (_, i) => ({ x: p.x + ((i % 7) - 3) * 14, y: p.y + (Math.floor(i / 7) - 3) * 14 })).find((q) => (q.x !== p.x || q.y !== p.y) && g.decorMisfit(p.id, q.x, q.y, site) === null);

describe('decorations of the player\'s own (D-130)', () => {
  it('a new garden has the map\'s seven; each may stay, and put away would find room beside its old place', () => {
    const g = game();
    expect(g.sites).toEqual(mapSites(mapData!));
    for (const [i, p] of g.state.decor.placed.entries()) {
      expect(g.decorMisfit(p!.id, p!.x, p!.y, i), p!.id).toBeNull();
      expect(beside(g, p!, i), p!.id).toBeDefined();
    }
  });

  it('buys one only by placing it: one press of the finger pays, and only where it stands', () => {
    const g = game();
    const before = g.state.materials;
    const at = room(g, 'toadstool')[0]!;
    expect(run(g, { type: 'placeDecoration', id: 'toadstool', ...options.spawnAt, buy: true })).toEqual([{ type: 'rejected', command: 'placeDecoration', reason: 'noRoom' }]);
    expect(g.state.materials).toBe(before);
    expect(run(g, { type: 'placeDecoration', id: 'toadstool', ...at, buy: true })).toEqual([{ type: 'decorationPlaced', id: 'toadstool', site: 7, paid: shop.toadstool }]);
    expect(g.state.materials).toBe(before - shop.toadstool!);
    expect(g.decorStored('toadstool')).toBe(0);
    // It is solid, and a kid can take its seat.
    expect(isFree(g.state.world, box, at.x, at.y)).toBe(false);
    const kid = add(g, 'plain', 1536, 2800);
    run(g, { type: 'pickUp', kidId: kid.id });
    expect(run(g, { type: 'drop', kidId: kid.id, ...at, pointer: at })).toContainEqual({ type: 'visited', kid: { id: kid.id, type: 'plain' }, site: 7, slot: 'left' });
    // None is put away to place for free; the seven were never sold; the rest isn't there.
    for (const c of [{ id: 'toadstool' }, { id: 'bench', buy: true as const }, { id: 'rocket', buy: true as const }]) {
      expect(run(g, { type: 'placeDecoration', ...room(g, 'toadstool')[0]!, ...c })).toEqual([{ type: 'rejected', command: 'placeDecoration', reason: 'invalid' }]);
    }
    g.state.materials = shop.rose_pavilion! - 1;
    expect(run(g, { type: 'placeDecoration', id: 'rose_pavilion', ...room(g, 'rose_pavilion')[0]!, buy: true })).toEqual([{ type: 'rejected', command: 'placeDecoration', reason: 'cost' }]);
  });

  it('takes the last change back: a purchase, a move, and one put away', () => {
    const g = game();
    const [owned, materials] = [structuredClone(g.state.decor.owned), g.state.materials];
    expect(g.decorUndoable).toBe(false);
    expect(run(g, { type: 'undoDecoration' })).toEqual([{ type: 'rejected', command: 'undoDecoration', reason: 'gone' }]);
    run(g, { type: 'placeDecoration', id: 'toadstool', ...room(g, 'toadstool')[0]!, buy: true });
    expect(run(g, { type: 'undoDecoration' })).toEqual([{ type: 'decorationUndone', id: 'toadstool', site: 7 }]);
    expect([g.state.decor.owned, g.state.materials, g.state.decor.recent]).toEqual([owned, materials, []]);
    // Even the pond, whose corner lies where nothing new may stand.
    const pond = { ...g.state.decor.placed[POND]! };
    for (const c of [{ type: 'moveDecoration', site: POND, ...room(g, 'shallow_pond', POND)[0]! }, { type: 'storeDecoration', site: POND }] as const) {
      run(g, c);
      expect(g.state.decor.placed[POND]).not.toEqual(pond);
      run(g, { type: 'undoDecoration' });
      expect(g.state.decor.placed[POND]).toEqual(pond);
      expect(solids(g)).toEqual(solids(game()));
      expect(g.decorUndoable).toBe(false);
    }
    // One of the player's own that was placed is put away again, not lost.
    run(g, { type: 'storeDecoration', site: BENCH });
    run(g, { type: 'placeDecoration', id: 'bench', ...room(g, 'bench')[0]! });
    run(g, { type: 'undoDecoration' });
    expect(g.decorStored('bench')).toBe(1);
  });

  it('in the hand its kids hop off and nobody sits down, until it is let go', () => {
    const g = game();
    const s = g.sites[BENCH]!;
    const seat = s.slots[0]!;
    const kid = add(g, 'plain', seat.x, seat.y);
    kid.activity = { kind: 'visit', site: BENCH, slot: seat.id, phase: 'stay', left: 99, leg: 1 };
    run(g, { type: 'holdDecoration', site: BENCH });
    expect(visitOf(kid)).toBeNull();
    expect(isFree(g.state.world, kid.box, kid.x, kid.y, kid.id)).toBe(true);
    expect(dropSlot(g.state.world, g.sites, seat, kid.id)).toBeNull();
    run(g, { type: 'holdDecoration', site: null });
    expect(dropSlot(g.state.world, g.sites, seat, kid.id)?.site).toBe(BENCH);
    run(g, { type: 'holdDecoration', site: BENCH });
    run(g, { type: 'moveDecoration', site: BENCH, ...room(g, 'bench', BENCH)[0]! });
    expect(g.sites[BENCH]!.closed).toBeUndefined();
  });

  it('where two decorations reach the same ground, a kid dropped there takes a free seat of either', () => {
    const g = game();
    // One over the other, near enough that what they reach overlaps.
    const site = g.sites.length;
    const at = room(g, 'toadstool').find((p) => g.decorMisfit('toadstool', p.x, p.y + 240) === null)!;
    for (const y of [at.y, at.y + 240]) run(g, { type: 'placeDecoration', id: 'toadstool', x: at.x, y, buy: true });
    // A point that both reach.
    const [a, b] = [g.sites[site]!, g.sites[site + 1]!];
    const p = { x: (Math.max(a.drop.minX, b.drop.minX) + Math.min(a.drop.maxX, b.drop.maxX)) / 2, y: (Math.max(a.drop.minY, b.drop.minY) + Math.min(a.drop.maxY, b.drop.maxY)) / 2 };
    expect(dropSlot(g.state.world, g.sites, p)?.site).toBe(site);
    const sitter = add(g, 'plain', a.slots[0]!.x, a.slots[0]!.y);
    sitter.activity = { kind: 'visit', site, slot: a.slots[0]!.id, phase: 'stay', left: 99, leg: 1 };
    expect(dropSlot(g.state.world, g.sites, p)?.site).toBe(site + 1);
  });

  it('a kind gives its keepsake with its fourth heart, once, also to a save from before it was drawn', () => {
    const g = game();
    const F = content.balance.friendship;
    const kid = add(g, 'flower', 1536, 2800);
    g.state.friendship.flower = { points: F.hearts[3]! - 1, rest: {} };
    g.state.pantry = { [content.personality.flower!.favouriteFood]: 5 };
    expect(g.decorStored('keepsake_flower')).toBe(0);
    run(g, { type: 'feed', kidId: kid.id, food: content.personality.flower!.favouriteFood });
    expect(g.decorStored('keepsake_flower')).toBe(1);
    expect(g.state.decor.recent[0]).toBe('keepsake_flower');
    expect(run(g, { type: 'placeDecoration', id: 'keepsake_flower', ...room(g, 'keepsake_flower')[0]! })[0]!.type).toBe('decorationPlaced');
    const again = game(g.persisted());
    expect(again.state.decor.owned.keepsake_flower).toBe(1);
    const older = g.persisted();
    older.decor = { owned: {}, placed: [], recent: [] };
    expect(game(older).state.decor).toEqual({ owned: { keepsake_flower: 1 }, placed: [], recent: ['keepsake_flower'] });
  });

  it('lists what was last got, placed, moved or put away first', () => {
    const g = game();
    run(g, { type: 'storeDecoration', site: SWING });
    run(g, { type: 'placeDecoration', id: 'daisy_pot', ...room(g, 'daisy_pot')[0]!, buy: true });
    run(g, { type: 'storeDecoration', site: BENCH });
    run(g, { type: 'placeDecoration', id: 'swing', ...room(g, 'swing')[0]! });
    expect(g.state.decor.recent).toEqual(['swing', 'bench', 'daisy_pot']);
  });

  it('refuses the plots and fields, bought or not, the way out of the cottage, the brook, another decoration and the edge', () => {
    const g = game();
    const middle = ({ box: b }: { box: { minX: number; minY: number; maxX: number; maxY: number } }) => [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2] as const;
    for (const o of [...options.plotGrounds, ...options.fieldBays]) expect(g.decorMisfit('bench', ...middle(o))?.why).toBe(options.plotGrounds.includes(o) ? 'plot' : 'field');
    expect(g.decorMisfit('bench', options.spawnAt.x, options.spawnAt.y)?.why).toBe('door');
    const brook = mapData!.water[Math.floor(mapData!.water.length / 2)]!;
    expect(g.decorMisfit('bench', brook[0]!, brook[1]!)?.why).toBe('water');
    const pond = g.state.decor.placed[POND]!;
    expect(g.decorMisfit('toadstool', pond.x, pond.y - 60)?.why).toBe('decoration');
    // But not itself, when it is the one that moves.
    expect(beside(g, pond, POND)).toBeDefined();
    expect(g.decorMisfit('bench', 5, 5)?.why).toBe('edge');
    expect(run(g, { type: 'moveDecoration', site: BENCH, x: pond.x, y: pond.y })).toEqual([{ type: 'rejected', command: 'moveDecoration', reason: 'noRoom' }]);
    expect(run(g, { type: 'moveDecoration', site: BENCH, x: NaN, y: 0 })).toEqual([{ type: 'rejected', command: 'moveDecoration', reason: 'invalid' }]);
    expect(solids(g)).toEqual(solids(game()));
  });

  it('never stands in the way to a seat', () => {
    const g = game();
    const seat = g.sites[BENCH]!.slots[0]!;
    // Its ground clears the bench's, and would shut the seat's way in.
    expect(g.decorMisfit('daisy_pot', seat.approach.x, seat.approach.y + 10)).toEqual({ why: 'seat', of: 'bench' });
  });

  it('keeps the way to a seat clear of plots and fields not bought yet (Codex review, #174)', () => {
    const g = game();
    const later = options.decor.reserved.filter((o) => o.what !== 'door');
    // Behind an unbought field: its own ground is free, but its kid would step off into the field.
    expect(g.decorMisfit('toadstool', 1370, 780)).not.toBeNull();
    let n = 0;
    for (const id of ['toadstool', 'rose_pavilion'] as const) {
      for (const f of later) {
        for (let y = f.box.minY - 60; y < f.box.maxY + 200; y += 20) {
          for (let x = f.box.minX - 60; x < f.box.maxX + 60; x += 60) {
            if (g.decorMisfit(id, x, y) !== null) continue;
            n++;
            const shape = options.decor.shapes[id]!;
            for (const [sx, sy] of shape.seats) expect(standsInAny(later, x + sx!, y + sy!), `${id} at ${x}, ${y}`).toBe(false);
          }
        }
      }
    }
    expect(n).toBeGreaterThan(20);
  });

  it('leaves every seat within reach and every kid free, wherever forty of them go', () => {
    const g = game();
    let n = 0;
    const rng = createRng(11);
    // Anywhere at random that is free.
    for (let i = 0; n < 33 && i < 3000; i++) {
      const id = Object.keys(extra)[n % 3]!;
      const at = { x: Math.round(200 + rng.next() * (options.bounds.maxX - 400)), y: Math.round(200 + rng.next() * (options.bounds.maxY - 400)) };
      if (g.decorMisfit(id, at.x, at.y) !== null) continue;
      expect(run(g, { type: 'placeDecoration', id, ...at, buy: true })[0]!.type).toBe('decorationPlaced');
      n++;
    }
    expect(n).toBe(33);
    // Walk the whole garden from the cottage.
    const step = 32;
    const seen = new Set<string>();
    const queue = [[Math.round(options.spawnAt.x / step), Math.round(options.spawnAt.y / step)]];
    while (queue.length) {
      const [i, j] = queue.pop() as [number, number];
      if (seen.has(`${i},${j}`) || !isFree(g.state.world, box, i * step, j * step)) continue;
      seen.add(`${i},${j}`);
      queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    const reached = (x: number, y: number) => [0, 1].some((a) => [0, 1].some((b) => seen.has(`${Math.floor(x / step) + a},${Math.floor(y / step) + b}`)));
    g.sites.forEach((s, site) => {
      for (const q of s.slots) {
        expect(reached(q.approach.x, q.approach.y), `${s.id} ${site}`).toBe(true);
        for (let t = 0; t <= 1; t += 0.05) {
          const [x, y] = [q.approach.x + (q.x - q.approach.x) * t, q.approach.y + (q.y - q.approach.y) * t];
          expect(g.state.world.obstacles.filter((o) => o.site !== site && standsIn(o, x, y))).toEqual([]);
        }
      }
    });
  });

  it('moves with its seats; whoever sat there gets up, and kids on the new ground step aside', () => {
    const g = game();
    const seat = g.sites[BENCH]!.slots[0]!;
    const sitter = add(g, 'plain', seat.x, seat.y);
    sitter.activity = { kind: 'visit', site: BENCH, slot: seat.id, phase: 'stay', left: 99, leg: 1 };
    const to = room(g, 'bench', BENCH).at(-1)!;
    const stood = add(g, 'fire', to.x, to.y - 20);
    expect(run(g, { type: 'moveDecoration', site: BENCH, ...to })).toEqual([{ type: 'decorationMoved', id: 'bench', site: BENCH }]);
    expect(g.sites[BENCH]!.slots[0]).toMatchObject({ x: to.x + (seat.x - mapData!.decorations[BENCH]!.x) });
    expect(solids(g).filter((o) => o.site === BENCH)).toHaveLength(1);
    for (const k of [sitter, stood]) {
      expect(visitOf(k)).toBeNull();
      expect(isFree(g.state.world, k.box, k.x, k.y, k.id)).toBe(true);
    }
  });

  it('put away, its place stays empty and the others keep theirs; the next one takes it', () => {
    const g = game();
    const swing = g.sites[SWING];
    const at = { x: g.state.decor.placed[POND]!.x, y: g.state.decor.placed[POND]!.y };
    expect(run(g, { type: 'storeDecoration', site: POND })).toEqual([{ type: 'decorationStored', id: 'shallow_pond', site: POND }]);
    expect(g.decorStored('shallow_pond')).toBe(1);
    expect(g.sites[POND]!.slots).toEqual([]);
    expect(g.sites[SWING]).toBe(swing);
    expect(run(g, { type: 'storeDecoration', site: POND })).toEqual([{ type: 'rejected', command: 'storeDecoration', reason: 'gone' }]);
    const back = beside(g, { id: 'shallow_pond', ...at })!;
    expect(run(g, { type: 'placeDecoration', id: 'shallow_pond', ...back })).toEqual([{ type: 'decorationPlaced', id: 'shallow_pond', site: POND, paid: 0 }]);
    expect(g.sites.map((s) => s.id)).toEqual(mapSites(mapData!).map((s) => s.id));
  });

  it('a sitter in the hand has no seat to go back to once its decoration is gone', () => {
    const g = game();
    const seat = g.sites[BENCH]!.slots[0]!;
    const kid = add(g, 'plain', seat.x, seat.y);
    kid.activity = { kind: 'visit', site: BENCH, slot: seat.id, phase: 'stay', left: 99, leg: 1 };
    run(g, { type: 'pickUp', kidId: kid.id });
    run(g, { type: 'storeDecoration', site: BENCH });
    expect(g.restoredSeat(kid.id)).toBeNull();
    run(g, { type: 'cancelDrag', kidId: kid.id, x: seat.x, y: seat.y });
    expect(visitOf(kid)).toBeNull();
    expect(isFree(g.state.world, kid.box, kid.x, kid.y, kid.id)).toBe(true);
  });

  it('holds no more than the most', () => {
    const g = game();
    const at = room(g, 'toadstool')[0]!;
    g.state.decor.placed.push(...Array.from({ length: 33 }, () => ({ id: 'bench', x: 0, y: 0 })));
    expect(run(g, { type: 'placeDecoration', id: 'toadstool', ...at, buy: true })).toEqual([{ type: 'rejected', command: 'placeDecoration', reason: 'gardenFull' }]);
  });

  it('is there again when the game is loaded, empty places and all', () => {
    const g = game();
    run(g, { type: 'placeDecoration', id: 'toadstool', ...room(g, 'toadstool')[0]!, buy: true }, { type: 'storeDecoration', site: BENCH });
    run(g, { type: 'moveDecoration', site: POND, ...room(g, 'shallow_pond', POND)[0]! });
    const again = game(g.persisted());
    expect(again.state.decor).toEqual(g.state.decor);
    expect(again.sites).toEqual(g.sites);
    expect(solids(again)).toEqual(solids(g));
  });

  it('empties the place of one the art no longer has', () => {
    const g = game();
    const saved = g.persisted();
    saved.decor.placed[BENCH] = { id: 'rocket', x: 900, y: 900 };
    saved.decor.owned.rocket = 1;
    const again = game(saved);
    expect(again.state.decor.placed[BENCH]).toBeNull();
    expect(again.state.decor.owned.rocket).toBeUndefined();
    expect(again.sites[POND]).toEqual(g.sites[POND]);
  });

});
