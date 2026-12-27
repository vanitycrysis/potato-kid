import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { mapData } from '../content/artData';
import { mapOptions, mapSites } from '../content/artRules';
import { Game, type Command, type GameEvent, type PersistedState } from './game';
import { createRng } from './rng';
import { isFree, standsIn } from './space';
import { visitOf } from './visits';
import { addKid, defaultBox } from './world';

// A garden of the player's own, on the real map (D-130, ROADMAP step 3).
const options = mapOptions(mapData!);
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

  it('sells only decorations the map can draw', () => {
    for (const id of Object.keys(shop)) expect(options.decor.shapes[id], id).toBeDefined();
  });

  it('buys one, which is put away until it is placed, up to the most of its kind', () => {
    const g = game();
    const before = g.state.materials;
    expect(run(g, { type: 'buyDecoration', id: 'bench' })).toEqual([{ type: 'decorationBought', id: 'bench' }]);
    expect(g.state.materials).toBe(before - shop.bench!.price);
    expect(g.decorStored('bench')).toBe(1);
    expect(g.sites).toHaveLength(7);
    for (let n = 2; n < shop.bench!.most; n++) run(g, { type: 'buyDecoration', id: 'bench' });
    expect(run(g, { type: 'buyDecoration', id: 'bench' })).toEqual([{ type: 'rejected', command: 'buyDecoration', reason: 'maxLevel' }]);
    g.state.materials = shop.swing!.price - 1;
    expect(run(g, { type: 'buyDecoration', id: 'swing' })).toEqual([{ type: 'rejected', command: 'buyDecoration', reason: 'cost' }]);
    expect(run(g, { type: 'buyDecoration', id: 'rocket' })).toEqual([{ type: 'rejected', command: 'buyDecoration', reason: 'invalid' }]);
  });

  it('places one where there is room: solid, with seats kids can take', () => {
    const g = game();
    run(g, { type: 'buyDecoration', id: 'bench' });
    const at = room(g, 'bench')[0]!;
    expect(run(g, { type: 'placeDecoration', id: 'bench', ...at })).toEqual([{ type: 'decorationPlaced', id: 'bench', site: 7 }]);
    expect(g.decorStored('bench')).toBe(0);
    expect(isFree(g.state.world, box, at.x, at.y)).toBe(false);
    const kid = add(g, 'plain', 1536, 2800);
    run(g, { type: 'pickUp', kidId: kid.id });
    expect(run(g, { type: 'drop', kidId: kid.id, ...at, pointer: at })).toContainEqual({ type: 'visited', kid: { id: kid.id, type: 'plain' }, site: 7, slot: expect.any(String) });
    // There is no second one to place.
    expect(run(g, { type: 'placeDecoration', id: 'bench', ...room(g, 'bench')[0]! })).toEqual([{ type: 'rejected', command: 'placeDecoration', reason: 'invalid' }]);
  });

  it('refuses the plots and fields, bought or not, the way out of the cottage, the brook, another decoration and the edge', () => {
    const g = game();
    const middle = ({ box: b }: { box: { minX: number; minY: number; maxX: number; maxY: number } }) => [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2] as const;
    for (const o of [...options.plotGrounds, ...options.fieldBays]) expect(g.decorMisfit('bench', ...middle(o))).toBe('taken');
    expect(g.decorMisfit('bench', options.spawnAt.x, options.spawnAt.y)).toBe('taken');
    const brook = mapData!.water[Math.floor(mapData!.water.length / 2)]!;
    expect(g.decorMisfit('bench', brook[0]!, brook[1]!)).toBe('taken');
    const pond = g.state.decor.placed[POND]!;
    expect(g.decorMisfit('bench', pond.x, pond.y)).toBe('taken');
    // But not itself, when it is the one that moves.
    expect(beside(g, pond, POND)).toBeDefined();
    expect(g.decorMisfit('bench', 5, 5)).toBe('taken');
    expect(run(g, { type: 'moveDecoration', site: BENCH, x: pond.x, y: pond.y })).toEqual([{ type: 'rejected', command: 'moveDecoration', reason: 'noRoom' }]);
    expect(run(g, { type: 'moveDecoration', site: BENCH, x: NaN, y: 0 })).toEqual([{ type: 'rejected', command: 'moveDecoration', reason: 'invalid' }]);
    expect(solids(g)).toEqual(solids(game()));
  });

  it('never stands in the way to a seat', () => {
    const g = game();
    const seat = g.sites[BENCH]!.slots[0]!;
    // Its ground clears the bench's, and would shut the seat's way in.
    expect(g.decorMisfit('bird_bath', seat.approach.x, seat.approach.y + 10)).not.toBeNull();
  });

  it('leaves every seat within reach and every kid free, wherever forty of them go', () => {
    const g = game();
    let n = 0;
    const rng = createRng(11);
    for (const id of Object.keys(shop)) {
      while (run(g, { type: 'buyDecoration', id })[0]!.type === 'decorationBought') {
        const spots = room(g, id);
        if (!spots.length) break;
        expect(run(g, { type: 'placeDecoration', id, ...spots[Math.floor(rng.next() * spots.length)]! })[0]!.type).toBe('decorationPlaced');
        n++;
      }
    }
    expect(n).toBeGreaterThan(12);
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
    expect(run(g, { type: 'placeDecoration', id: 'shallow_pond', ...back })).toEqual([{ type: 'decorationPlaced', id: 'shallow_pond', site: POND }]);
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
    run(g, { type: 'buyDecoration', id: 'bench' });
    g.state.decor.placed.push(...Array.from({ length: 33 }, () => ({ id: 'bench', x: 0, y: 0 })));
    g.state.decor.owned.bench = 99;
    expect(run(g, { type: 'placeDecoration', id: 'bench', ...room(g, 'bench')[0]! })).toEqual([{ type: 'rejected', command: 'placeDecoration', reason: 'gardenFull' }]);
  });

  it('is there again when the game is loaded, empty places and all', () => {
    const g = game();
    run(g, { type: 'buyDecoration', id: 'swing' });
    run(g, { type: 'placeDecoration', id: 'swing', ...room(g, 'swing')[0]! }, { type: 'storeDecoration', site: BENCH });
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
