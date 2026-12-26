import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { Content } from '../content/types';
import { Game, type GameEvent } from './game';
import { createRng } from './rng';
import { addKid, createWorld, defaultBox, type Kid } from './world';
import { FOOT, gaps, isFree, kidRect, standsIn } from './space';

const bounds = { minX: 0, minY: 0, maxX: 1000, maxY: 1000 };
const garden = { x: 500, y: 200 };

/** Content with frozen wander and no starting kids, so tests place kids exactly. */
function testContent(overrides: Partial<Content['balance']['spawn']> = {}): Content {
  const c = structuredClone(content);
  c.balance.wander = { speed: 0, turnChancePerSecond: 0, idleChancePerSecond: 0, idleSeconds: [1, 1], ambientChance: 0 };
  c.balance.spawn = { ...c.balance.spawn, tutorialSpawns: 0, startingKids: 0, newbornGraceSeconds: 0, ...overrides };
  return c;
}

function place(game: Game, type: string, x: number, y: number) {
  return addKid(game.state.world, type, x, y, createRng(0), 0, defaultBox(content.balance.body.radius));
}

function run(game: Game, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < Math.round(seconds * 10); t++) events.push(...game.step([]));
  return events;
}

describe('fusion', () => {
  it('consumes both parents and produces the recipe result (R1)', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    place(game, 'plain', 300, 300);
    place(game, 'water', 340, 300);
    const events = game.step([]);
    expect(game.state.world.kids.map((k) => k.type)).toEqual(['firefighter']);
    const fused = events.find((e) => e.type === 'fused');
    expect(fused).toMatchObject({ type: 'fused', firstDiscovery: true });
  });

  it('fuses only when boxes touch: gap <= touchSlack on one axis (D-043)', () => {
    const { radius: r, touchSlack } = content.balance.body;
    // Bodies exactly touching (gap 0): contact.
    const at = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    place(at, 'plain', 300, 300);
    place(at, 'water', 300 + 2 * r, 300);
    at.step([]);
    expect(at.state.world.kids.map((k) => k.type)).toEqual(['firefighter']);
    // Gap exactly touchSlack: still contact.
    const slackGap = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    place(slackGap, 'plain', 300, 300);
    place(slackGap, 'water', 300 + 2 * r + touchSlack, 300);
    slackGap.step([]);
    expect(slackGap.state.world.kids.map((k) => k.type)).toEqual(['firefighter']);
    // Just beyond: no contact, both stay.
    const beyond = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    place(beyond, 'plain', 300, 300);
    place(beyond, 'water', 300 + 2 * r + touchSlack + 0.5, 300);
    beyond.step([]);
    expect(beyond.state.world.kids.map((k) => k.type).sort()).toEqual(['plain', 'water']);
  });

  it('does nothing for a pair with no recipe', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    place(game, 'fire', 300, 300);
    place(game, 'snow', 320, 300);
    game.step([]);
    expect(game.state.world.kids.map((k) => k.type).sort()).toEqual(['fire', 'snow']);
  });

  it('never lets one kid fuse twice in a step, and breaks ties by distance then id', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    // water touches both plain (R1) and fire (R4); plain is closer, so R1 wins.
    place(game, 'fire', 270, 300);
    place(game, 'water', 330, 300);
    place(game, 'plain', 360, 300);
    const events = game.step([]);
    expect(events.filter((e) => e.type === 'fused')).toHaveLength(1);
    expect(game.state.world.kids.map((k) => k.type).sort()).toEqual(['fire', 'firefighter']);
  });

  it('breaks exact distance ties by the lower kid id', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    const plainA = place(game, 'plain', 300, 300);
    place(game, 'water', 360, 300);
    place(game, 'plain', 420, 300); // same distance to water as plainA
    const events = game.step([]);
    const fused = events.find((e) => e.type === 'fused');
    expect(fused?.type === 'fused' && fused.parents.map((p) => p.id)).toContain(plainA.id);
  });

  it('excludes held kids until they are dropped', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    const plain = place(game, 'plain', 100, 100);
    place(game, 'water', 600, 600);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    // Dragged right on top of the water kid: still no fusion while held.
    plain.x = 600;
    plain.y = 600;
    game.step([]);
    expect(game.state.world.kids).toHaveLength(2);
    game.step([{ type: 'drop', kidId: plain.id, x: 610, y: 600 }]);
    expect(game.state.world.kids.map((k) => k.type)).toEqual(['firefighter']);
  });

  it('respects the newborn grace period', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9, newbornGraceSeconds: 2 }), { bounds: bounds, spawnAt: garden }, 1);
    place(game, 'plain', 300, 300);
    place(game, 'water', 340, 300);
    game.step([]);
    const child = game.state.world.kids[0]!;
    expect(child.grace).toBeGreaterThan(0);
    place(game, 'fire', child.x + 10, child.y); // R5 fire + firefighter
    run(game, 1);
    expect(game.state.world.kids.map((k) => k.type).sort()).toEqual(['fire', 'firefighter']);
    run(game, 1.2);
    expect(game.state.world.kids.map((k) => k.type)).toEqual(['hero']);
  });

  it('reports first discovery only once per recipe', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    place(game, 'plain', 100, 100);
    place(game, 'water', 120, 100);
    place(game, 'plain', 700, 700);
    place(game, 'water', 720, 700);
    const fused = game.step([]).filter((e) => e.type === 'fused');
    expect(fused.map((e) => e.type === 'fused' && e.firstDiscovery)).toEqual([true, false]);
    expect(game.state.discoveredRecipes).toEqual(['plain|water']);
    expect(game.state.discoveredKids).toContain('firefighter');
  });

  it('cancelling a drag puts the kid back without a drop event', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    const kid = place(game, 'fire', 200, 200);
    game.step([{ type: 'pickUp', kidId: kid.id }]);
    const events = game.step([{ type: 'cancelDrag', kidId: kid.id, x: 200, y: 200 }]);
    expect(kid.held).toBe(false);
    expect(events.some((e) => e.type === 'dropped')).toBe(false);
  });
});

describe('spawning', () => {
  it('spawns one kid per interval', () => {
    const game = new Game(testContent({ intervalSeconds: 12, capacity: 50 }), { bounds: bounds, spawnAt: garden }, 3);
    const spawned = run(game, 60).filter((e) => e.type === 'spawned');
    expect(spawned).toHaveLength(5);
  });

  it('holds progress at the interval while full, then spawns as soon as a slot frees', () => {
    const game = new Game(testContent({ intervalSeconds: 5, capacity: 2 }), { bounds: bounds, spawnAt: garden }, 3);
    const a = place(game, 'fire', 100, 900);
    place(game, 'snow', 900, 900);
    run(game, 20);
    expect(game.state.world.kids).toHaveLength(2);
    expect(game.state.spawnProgress).toBe(5);
    // Free a slot: the banked spawn fires on the very next step.
    game.state.world.kids = game.state.world.kids.filter((k) => k.id !== a.id);
    const events = game.step([]);
    expect(events.filter((e) => e.type === 'spawned')).toHaveLength(1);
    expect(game.state.spawnProgress).toBeLessThan(0.2);
  });

  it('filling the last slot does not bank a spawn (plan rev. 3 phase rule)', () => {
    const game = new Game(testContent({ intervalSeconds: 12, capacity: 2 }), { bounds: bounds, spawnAt: garden }, 3);
    const a = place(game, 'fire', 100, 900);
    game.state.spawnProgress = 11;
    // One step past the interval fills the map (2/2); progress keeps only the overshoot.
    const events = run(game, 1.05);
    expect(events.filter((e) => e.type === 'spawned')).toHaveLength(1);
    expect(game.state.spawnProgress).toBeLessThan(0.2);
    // Freeing a slot right away must not spawn immediately.
    game.state.world.kids = game.state.world.kids.filter((k) => k.id !== a.id);
    expect(game.step([]).filter((e) => e.type === 'spawned')).toHaveLength(0);
  });

  it('carries partial progress (11 s accumulated + 1 s = one spawn)', () => {
    const game = new Game(testContent({ intervalSeconds: 12, capacity: 50 }), { bounds: bounds, spawnAt: garden }, 3);
    game.state.spawnProgress = 11;
    expect(run(game, 1).filter((e) => e.type === 'spawned')).toHaveLength(1);
  });

  it('only spawns types from the spawn pool', () => {
    const roomy = { minX: 0, minY: 0, maxX: 4000, maxY: 4000 };
    const game = new Game(testContent({ intervalSeconds: 1, capacity: 500 }), { bounds: roomy, spawnAt: garden }, 9);
    const types = new Set(run(game, 200).flatMap((e) => (e.type === 'spawned' ? [e.kid.type] : [])));
    expect([...types].sort()).toEqual(Object.keys(content.balance.spawnWeights).sort());
  });

  it('is deterministic for a seed', () => {
    const real = structuredClone(content);
    const a = new Game(real, { bounds: bounds, spawnAt: garden }, 42);
    const b = new Game(real, { bounds: bounds, spawnAt: garden }, 42);
    run(a, 120);
    run(b, 120);
    expect(a.state).toEqual(b.state);
  });
});

describe('no overlap (D-039, D-043 boxes)', () => {
  function minGap(game: Game): number {
    const ks = game.state.world.kids.filter((k) => !k.held);
    let min = Infinity;
    for (let i = 0; i < ks.length; i++) {
      for (let j = i + 1; j < ks.length; j++) {
        const a = ks[i]!;
        const b = ks[j]!;
        const g = gaps(kidRect(a), kidRect(b));
        min = Math.min(min, Math.max(g.dx, g.dy));
      }
    }
    return min;
  }

  it('never lets grounded kids overlap while a busy map runs', () => {
    const big = { minX: 0, minY: 0, maxX: 2160, maxY: 3840 };
    const c = structuredClone(content);
    c.balance.spawn = { ...c.balance.spawn, tutorialSpawns: 0, capacity: 40, startingKids: 12, intervalSeconds: 2 };
    const game = new Game(c, { bounds: big, spawnAt: { x: 1080, y: 300 } }, 21);
    for (let s = 0; s < 3000; s++) {
      game.step([]);
      expect(minGap(game)).toBeGreaterThanOrEqual(-1e-3);
    }
  });

  it('a kid dropped onto a non-partner slides to a free spot instead of overlapping', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    const fire = place(game, 'fire', 500, 500);
    const snow = place(game, 'snow', 200, 200); // fire + snow is not a recipe
    game.step([{ type: 'pickUp', kidId: snow.id }]);
    game.step([{ type: 'drop', kidId: snow.id, x: 505, y: 500 }]);
    expect(game.state.world.kids).toHaveLength(2);
    expect(minGap(game)).toBeGreaterThanOrEqual(-1e-3);
    // The kid that was already there didn't get shoved.
    expect(fire.x).toBe(500);
    expect(fire.y).toBe(500);
  });

  it('a kid dropped onto its recipe partner fuses', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds: bounds, spawnAt: garden }, 1);
    place(game, 'water', 500, 500);
    const plain = place(game, 'plain', 200, 200);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    game.step([{ type: 'drop', kidId: plain.id, x: 505, y: 500 }]);
    expect(game.state.world.kids.map((k) => k.type)).toEqual(['firefighter']);
  });

  it('spawns land on free spots even when the Garden area is crowded', () => {
    const game = new Game(testContent({ intervalSeconds: 1, capacity: 30 }), { bounds: bounds, spawnAt: garden }, 4);
    for (let s = 0; s < 400; s++) game.step([]);
    expect(game.state.world.kids.length).toBeGreaterThan(20);
    expect(minGap(game)).toBeGreaterThanOrEqual(-1e-3);
  });

  it('when there is no room left, spawning waits with the spawn banked', () => {
    const tiny = { minX: 0, minY: 0, maxX: 300, maxY: 300 };
    const game = new Game(testContent({ intervalSeconds: 1, capacity: 50 }), { bounds: tiny, spawnAt: { x: 150, y: 0 } }, 2);
    for (let s = 0; s < 200; s++) game.step([]);
    // Only a handful of 120-unit boxes fit in 300 x 300; the rest is waiting, not overlapping.
    expect(game.state.world.kids.length).toBeLessThan(10);
    expect(game.state.spawnProgress).toBe(1);
    expect(minGap(game)).toBeGreaterThanOrEqual(-1e-3);
  });

  it('a corner-only gap is not contact; an overlapping axis is required', () => {
    const r = content.balance.body.radius;
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    // Diagonal neighbours 5 units apart on both axes: no axis overlaps, so no contact.
    place(game, 'plain', 300, 300);
    place(game, 'water', 300 + 2 * r + 5, 300 + 2 * r + 5);
    game.step([]);
    expect(game.state.world.kids.map((k) => k.type).sort()).toEqual(['plain', 'water']);
  });

  it('dropping onto a partner lands flush against it and fuses', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    place(game, 'water', 500, 500);
    const plain = place(game, 'plain', 200, 200);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    // The landing spot for a point right on top of the partner is flush against it.
    const spot = game.landingSpot(plain.id, 520, 510)!;
    const g = gaps(kidRect({ ...plain, x: spot.x, y: spot.y }), { minX: 440, minY: 440, maxX: 560, maxY: 560 });
    expect(Math.max(g.dx, g.dy)).toBeCloseTo(0, 6);
    game.step([{ type: 'drop', kidId: plain.id, x: spot.x, y: spot.y }]);
    expect(game.state.world.kids.map((k) => k.type)).toEqual(['firefighter']);
  });
});

describe('scenery obstacles (map v2)', () => {
  const obstacle = { box: { minX: 400, minY: 400, maxX: 600, maxY: 600 } };

  it('kids never spawn or land inside scenery', () => {
    const game = new Game(testContent({ intervalSeconds: 1, capacity: 20 }), { bounds, spawnAt: { x: 500, y: 520 }, obstacles: [obstacle] }, 3);
    for (let s = 0; s < 200; s++) game.step([]);
    expect(game.state.world.kids.length).toBeGreaterThan(5);
    for (const k of game.state.world.kids) {
      expect(standsIn(obstacle, k.x, k.y)).toBe(false);
    }
  });

  it('wandering kids never walk into scenery', () => {
    const c = structuredClone(content);
    c.balance.spawn = { ...c.balance.spawn, tutorialSpawns: 0, startingKids: 0 };
    const game = new Game(c, { bounds, spawnAt: { x: 200, y: 200 }, obstacles: [obstacle] }, 8);
    for (let i = 0; i < 6; i++) game.debugAddKid('fire', 150 + i * 130, 850);
    for (let s = 0; s < 2000; s++) {
      game.step([]);
      for (const k of game.state.world.kids) {
        expect(standsIn(obstacle, k.x, k.y)).toBe(false);
      }
    }
  });

  it('only their feet are stopped: a kid may stand close behind a tree, its body over it (D-125)', () => {
    const world = createWorld(bounds, [obstacle]);
    const box = { left: -60, top: -120, right: 60, bottom: 0 };
    // Just behind and just before its ground, and close beside it.
    expect(isFree(world, box, 500, 400)).toBe(true);
    expect(isFree(world, box, 500, 420)).toBe(false);
    expect(isFree(world, box, 500, 600 + FOOT.depth)).toBe(true);
    expect(isFree(world, box, 500, 600 + FOOT.depth - 5)).toBe(false);
    expect(isFree(world, box, 600 + FOOT.half, 500)).toBe(true);
    expect(isFree(world, box, 600 + FOOT.half - 5, 500)).toBe(false);
  });
});

describe('a save from another map (D-071)', () => {
  const obstacle = { box: { minX: 400, minY: 400, maxX: 600, maxY: 600 } };

  it('a loaded kid standing in scenery, or in another kid, moves to a free spot clear of its partners', () => {
    const c = testContent({ tutorialSpawns: 0, startingKids: 0 });
    const before = new Game(c, { bounds, spawnAt: { x: 200, y: 200 } }, 3);
    // A plain in the rock with a water beside it (plain + water is a recipe), and two fire
    // kids overlapping (no recipe: a v2 save can't hold overlapping partners, they'd have fused).
    const plain = before.debugAddKid('plain', 500, 500);
    // The water stands just clear of the first free spot the plain's search finds, (700, 500):
    // landing there it would touch, and fuse.
    const water = before.debugAddKid('water', 700 + plain.box.right - plain.box.left + 4, 500);
    const fire = before.debugAddKid('fire', 200, 650);
    const fire2 = before.debugAddKid('fire', 240, 650);
    const free = before.debugAddKid('snow', 200, 850);
    const saved = before.persisted();
    const after = new Game(c, { bounds, spawnAt: { x: 200, y: 200 }, obstacles: [obstacle] }, 3, saved);
    const kids = after.state.world.kids;
    const at = (id: number) => kids.find((k) => k.id === id)!;
    // Out of the rock, and touching no other kid's box.
    for (const k of kids) {
      expect(standsIn(obstacle, k.x, k.y)).toBe(false);
      for (const o of kids) if (o !== k) expect(Math.max(gaps(kidRect(k), kidRect(o)).dx, gaps(kidRect(k), kidRect(o)).dy)).toBeGreaterThanOrEqual(-1e-6);
    }
    // The plain landed clear of the water: nothing fuses after loading.
    const g = gaps(kidRect(at(plain.id)), kidRect(at(water.id)));
    expect(Math.max(g.dx, g.dy)).toBeGreaterThan(c.balance.body.touchSlack);
    expect(after.step([]).filter((e) => e.type === 'fused')).toEqual([]);
    // A kid already free stays exactly where it was.
    expect([at(free.id).x, at(free.id).y]).toEqual([free.x, free.y]);
    expect(kids.map((k) => k.id).sort()).toEqual([plain.id, water.id, fire.id, fire2.id, free.id].sort());
  });
});

describe('appearance and rests (ART-V2)', () => {
  const looks = {
    bodies: [
      { id: 'round', weight: 1, box: { left: -78, top: -149, right: 79, bottom: 8 } },
      { id: 'tall', weight: 1, box: { left: -73, top: -152, right: 73, bottom: 8 } },
    ],
    faces: [
      { id: 'classic', weight: 1 },
      { id: 'wide', weight: 1 },
    ],
    sizes: [
      { scale: 0.9, weight: 1 },
      { scale: 1.1, weight: 1 },
    ],
  };
  const world = { minX: 0, minY: 0, maxX: 2160, maxY: 3840 };

  it('rolls looks deterministically, scales boxes by size, and keeps gameplay rolls unchanged', () => {
    const c = structuredClone(content);
    c.balance.spawn.tutorialIntervalSeconds = 12; // several spawns in the 60 s below
    const a = new Game(c, { bounds: world, spawnAt: { x: 1080, y: 1120 }, looks }, 5);
    const b = new Game(c, { bounds: world, spawnAt: { x: 1080, y: 1120 } }, 5);
    const spawnedA: string[] = [];
    const spawnedB: string[] = [];
    for (let s = 0; s < 600; s++) {
      for (const e of a.step([])) if (e.type === 'spawned') spawnedA.push(e.kid.type);
      for (const e of b.step([])) if (e.type === 'spawned') spawnedB.push(e.kid.type);
    }
    const seen = new Set(a.state.world.kids.map((k) => `${k.look.body}/${k.look.face}/${k.look.scale}`));
    expect(seen.size).toBeGreaterThan(2);
    for (const k of a.state.world.kids) {
      const base = looks.bodies.find((x) => x.id === k.look.body)!.box;
      expect(k.box.left).toBeCloseTo(base.left * k.look.scale, 9);
      expect(k.box.top).toBeCloseTo(base.top * k.look.scale, 9);
    }
    // Same seed, same spawn sequence: spawn types and cosmetics each have their own random
    // stream. (Where kids end up, and so which fusions happen, depends on box sizes.)
    expect(spawnedA.length).toBeGreaterThanOrEqual(4);
    expect(spawnedA).toEqual(spawnedB);
  });

  it('rest activities come from the ambient table and end back in walking', () => {
    const c = structuredClone(content);
    c.balance.wander = { ...c.balance.wander, idleChancePerSecond: 5 };
    const ambient = {
      weights: { look: 1, wave: 1, sit: 1, sleep: 1 },
      chance: 1,
      stationaryDelay: [0.5, 0.8] as [number, number],
      lookSeconds: 1,
      waveSeconds: 0.5,
      sitSeconds: (h: number) => h + 0.75,
      sleepSeconds: (h: number) => h + 0.75,
      seatedHold: [1, 2] as [number, number],
      sleepHold: [2, 3] as [number, number],
    };
    const game = new Game(c, { bounds: world, spawnAt: { x: 1080, y: 1120 }, ambient }, 2);
    const kinds = new Set<string>();
    for (let s = 0; s < 400; s++) {
      game.step([]);
      for (const k of game.state.world.kids) kinds.add(k.activity.kind);
    }
    expect([...kinds].sort()).toEqual(['look', 'pause', 'sit', 'sleep', 'walk', 'wave']);
  });

  it('waits the stationary delay before an ambient pose begins (rig scheduler)', () => {
    const c = structuredClone(content);
    c.balance.wander = { ...c.balance.wander, idleChancePerSecond: 5 };
    const ambient = {
      weights: { look: 1, wave: 1, sit: 1, sleep: 1 },
      chance: 1,
      stationaryDelay: [2, 3] as [number, number],
      lookSeconds: 1,
      waveSeconds: 0.5,
      sitSeconds: (h: number) => h + 0.75,
      sleepSeconds: (h: number) => h + 0.75,
      seatedHold: [1, 2] as [number, number],
      sleepHold: [2, 3] as [number, number],
    };
    const game = new Game(c, { bounds: world, spawnAt: { x: 1080, y: 1120 }, ambient }, 4);
    const stillFor = new Map<number, number>();
    let ambients = 0;
    for (let s = 0; s < 600; s++) {
      game.step([]);
      for (const k of game.state.world.kids) {
        const kind = k.activity.kind;
        if (kind === 'walk') stillFor.delete(k.id);
        else if (kind === 'pause') stillFor.set(k.id, (stillFor.get(k.id) ?? 0) + 0.1);
        else if (kind === 'wave' && k.activity.toward !== undefined) {
          // A greeting (D-101): the kid greeted waves back at once, whatever it was waiting for.
          stillFor.delete(k.id);
        } else if (stillFor.has(k.id)) {
          // The ambient started: it was preceded by at least the minimum stationary wait.
          expect(stillFor.get(k.id)!).toBeGreaterThanOrEqual(2 - 1e-6);
          stillFor.delete(k.id);
          ambients++;
        }
      }
    }
    expect(ambients).toBeGreaterThan(0);
  });

  it('a kid that waves greets a kid resting close by, which waves back; each turns to the other (D-101)', () => {
    const c = structuredClone(content);
    c.balance.wander = { ...c.balance.wander, idleChancePerSecond: 5, speed: 0 };
    c.balance.spawn = { ...c.balance.spawn, startingKids: 2, intervalSeconds: 1e9, tutorialSpawns: 0 };
    const ambient = {
      weights: { look: 0, wave: 1, sit: 0, sleep: 0 },
      chance: 1,
      stationaryDelay: [0.5, 0.5] as [number, number],
      lookSeconds: 1,
      waveSeconds: 1,
      sitSeconds: (h: number) => h,
      sleepSeconds: (h: number) => h,
      seatedHold: [1, 1] as [number, number],
      sleepHold: [1, 1] as [number, number],
    };
    const game = new Game(c, { bounds: world, spawnAt: { x: 1080, y: 1120 }, ambient }, 4);
    const [a, b] = game.state.world.kids as [Kid, Kid];
    // Side by side, a little apart: well within two kid-widths.
    [a.x, a.y, b.x, b.y] = [900, 1000, 900 + (a.box.right - a.box.left) + 20, 1000];
    let greeted = false;
    for (let s = 0; s < 200 && !greeted; s++) {
      game.step([]);
      if (a.activity.kind === 'wave' && b.activity.kind === 'wave') {
        greeted = true;
        // Both at once, for the same time, facing each other: a is on the left.
        expect(a.activity.toward).toBe(1);
        expect(b.activity.toward).toBe(-1);
        expect(a.activity.left).toBeCloseTo(b.activity.left, 5);
      } else {
        // Never one waving at the other while the other stands by.
        expect(a.activity.kind === 'wave' && b.activity.kind === 'pause').toBe(false);
      }
    }
    expect(greeted).toBe(true);
    // Far apart, a wave is to nobody.
    const far = new Game(c, { bounds: world, spawnAt: { x: 1080, y: 1120 }, ambient }, 4);
    const [p, q] = far.state.world.kids as [Kid, Kid];
    [p.x, p.y, q.x, q.y] = [300, 300, 1800, 1700];
    let waves = 0;
    for (let s = 0; s < 200; s++) {
      far.step([]);
      for (const k of [p, q]) {
        if (k.activity.kind !== 'wave') continue;
        waves++;
        expect(k.activity.toward).toBeUndefined();
      }
    }
    expect(waves).toBeGreaterThan(0);
  });

  it("a kid does its type's habit for as long as the clip lasts; a type without one never does (D-099)", () => {
    const c = structuredClone(content);
    c.balance.wander = { ...c.balance.wander, idleChancePerSecond: 5 };
    const ambient = {
      weights: { look: 1, wave: 0, sit: 0, sleep: 0, habit: 100 },
      habitSeconds: { plain: 1.5 },
      chance: 1,
      stationaryDelay: [0.5, 0.5] as [number, number],
      lookSeconds: 1,
      waveSeconds: 1,
      sitSeconds: (h: number) => h,
      sleepSeconds: (h: number) => h,
      seatedHold: [1, 1] as [number, number],
      sleepHold: [1, 1] as [number, number],
    };
    const game = new Game(c, { bounds: world, spawnAt: { x: 1080, y: 1120 }, ambient }, 4);
    const starts: number[] = [];
    const doing = new Set<number>();
    for (let s = 0; s < 600; s++) {
      game.step([]);
      for (const k of game.state.world.kids) {
        if (k.activity.kind !== 'habit') {
          doing.delete(k.id);
          continue;
        }
        expect(k.type).toBe('plain');
        if (!doing.has(k.id)) starts.push(k.activity.left);
        doing.add(k.id);
      }
    }
    expect(starts.length).toBeGreaterThan(0);
    // Seen in the step it began: the whole of the clip's 1.5 s is still ahead.
    for (const left of starts) expect(left).toBeCloseTo(1.5, 5);
    // A type without a habit gives it no weight at all: with sitting the only other choice,
    // however heavy the habit, such a kid always sits (and never falls back to looking about).
    const none = new Game(c, { bounds: world, spawnAt: { x: 1080, y: 1120 }, ambient: { ...ambient, weights: { look: 0, wave: 0, sit: 1, sleep: 0, habit: 1000 }, habitSeconds: {} } }, 4);
    const kinds = new Set<string>();
    for (let s = 0; s < 600; s++) {
      none.step([]);
      for (const k of none.state.world.kids) kinds.add(k.activity.kind);
    }
    expect(kinds.has('habit')).toBe(false);
    expect(kinds.has('look')).toBe(false);
    expect(kinds.has('sit')).toBe(true);
  });
});

describe('render-time separation (Codex review, PR #14)', () => {
  it('a held preview is free against both the sim and the drawn (interpolated) neighbours', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    const fire = place(game, 'fire', 500, 500);
    const held = place(game, 'snow', 200, 800);
    game.step([{ type: 'pickUp', kidId: held.id }]);
    // The fire kid is drawn 20 units left of where the sim has it (mid-interpolation).
    const drawn = new Map([[fire.id, { x: 480, y: 500 }]]);
    const spot = game.landingSpot(held.id, 380, 500, drawn)!;
    const box = kidRect({ ...held, x: spot.x, y: spot.y });
    for (const fx of [500, 480]) {
      const g = gaps(box, { minX: fx - 60, minY: 440, maxX: fx + 60, maxY: 560 });
      expect(Math.max(g.dx, g.dy)).toBeGreaterThanOrEqual(-1e-6);
    }
  });
});


describe('Codex review, PR #14 round 2', () => {
  it('a drop against a partner that is walking away still fuses (contact before wander)', () => {
    const c = structuredClone(content);
    c.balance.spawn = { ...c.balance.spawn, tutorialSpawns: 0, startingKids: 0, intervalSeconds: 1e9, newbornGraceSeconds: 0 };
    c.balance.wander = { speed: 40, turnChancePerSecond: 0, idleChancePerSecond: 0, idleSeconds: [1, 1], ambientChance: 0 };
    const game = new Game(c, { bounds, spawnAt: garden }, 1);
    const water = place(game, 'water', 500, 500);
    water.heading = 0; // walking east, away from where plain lands, 4 units per step
    const plain = place(game, 'plain', 200, 800);
    plain.heading = Math.PI; // and plain would walk west
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    const gap = 6; // inside touchSlack (8) at release; outside it after one more step apart
    game.step([{ type: 'drop', kidId: plain.id, x: water.x - 120 - gap, y: water.y }]);
    expect(game.state.world.kids.map((k) => k.type)).toEqual(['firefighter']);
  });
});

describe('Codex review, PR #14 round 4', () => {
  it('a drop the player saw touching its partner fuses even if the sim gap exceeds the slack', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    const water = place(game, 'water', 500, 500);
    const plain = place(game, 'plain', 200, 800);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    // Water drawn at 480 (sim 500): the drop flush with the drawn box leaves a 20-unit sim gap.
    const spot = game.landingSpot(plain.id, 380, 500, new Map([[water.id, { x: 480, y: 500 }]]))!;
    expect(spot.x).toBeCloseTo(360, 6);
    game.step([{ type: 'drop', kidId: plain.id, x: spot.x, y: spot.y, touching: [water.id] }]);
    expect(game.state.world.kids.map((k) => k.type)).toEqual(['firefighter']);
  });

  it('without a seen touch, the same wide gap does not fuse', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    place(game, 'water', 500, 500);
    const plain = place(game, 'plain', 200, 800);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    game.step([{ type: 'drop', kidId: plain.id, x: 360, y: 500 }]);
    expect(game.state.world.kids.map((k) => k.type).sort()).toEqual(['plain', 'water']);
  });
});

describe('forgiving drop (D-051)', () => {
  const types = (game: Game) => game.state.world.kids.map((k) => k.type).sort();

  it('a drop onto a recipe partner fuses even when the bodies never touch', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    const water = place(game, 'water', 700, 500);
    const plain = place(game, 'plain', 200, 800);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    // Lands 400 units from water, far outside touchSlack.
    game.step([{ type: 'drop', kidId: plain.id, x: 300, y: 500, target: water.id }]);
    expect(types(game)).toEqual(['firefighter']);
  });

  it('a drop onto a non-partner just lands where it was shown (D-039)', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    const other = place(game, 'plain', 700, 500);
    const plain = place(game, 'plain', 200, 800);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    game.step([{ type: 'drop', kidId: plain.id, x: 300, y: 500, target: other.id }]);
    expect(types(game)).toEqual(['plain', 'plain']);
    expect(game.state.world.kids.find((k) => k.id === plain.id)).toMatchObject({ x: 300, y: 500, held: false });
  });

  it('the kid under the finger wins over a partner the drop touches', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    // Snow has the lower id, so on an equal footing the touching snow pair would sort first.
    const snow = place(game, 'snow', 420, 500);
    const water = place(game, 'water', 800, 500);
    const plain = place(game, 'plain', 200, 800);
    expect(snow.id).toBeLessThan(water.id);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    expect(game.landingSpot(plain.id, 300, 500, new Map())).toEqual({ x: 300, y: 500 });
    // Flush against snow (gap 0), far from water.
    game.step([{ type: 'drop', kidId: plain.id, x: 300, y: 500, touching: [snow.id], target: water.id }]);
    expect(types(game)).toEqual(['firefighter', 'snow']);
  });

  it('a target that also touches still beats a closer contact', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    const snow = place(game, 'snow', 420, 500); // gap 0, right of the drop
    const water = place(game, 'water', 174, 500); // gap 6, left of it: touching, but farther
    const plain = place(game, 'plain', 200, 800);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    expect(game.landingSpot(plain.id, 300, 500, new Map())).toEqual({ x: 300, y: 500 });
    game.step([{ type: 'drop', kidId: plain.id, x: 300, y: 500, touching: [snow.id, water.id], target: water.id }]);
    expect(types(game)).toEqual(['firefighter', 'snow']);
  });

  it('a target still in newborn grace does not fuse', () => {
    const game = new Game(testContent({ intervalSeconds: 1e9 }), { bounds, spawnAt: garden }, 1);
    const water = addKid(game.state.world, 'water', 700, 500, createRng(0), 5, defaultBox(content.balance.body.radius));
    const plain = place(game, 'plain', 200, 800);
    game.step([{ type: 'pickUp', kidId: plain.id }]);
    game.step([{ type: 'drop', kidId: plain.id, x: 300, y: 500, target: water.id }]);
    expect(types(game)).toEqual(['plain', 'water']);
  });
});

describe("the drag preview's result (D-083)", () => {
  it('names what a release would make, only for a pair the fusion step takes: no newborn in its grace (Codex review, #103)', () => {
    const game = new Game(testContent(), { bounds, spawnAt: garden }, 1);
    const plain = place(game, 'plain', 200, 600);
    const water = place(game, 'water', 700, 600);
    const hero = place(game, 'hero', 450, 900);
    expect(game.dropResult(plain.id, water.id)).toBe('firefighter');
    expect(game.dropResult(plain.id, hero.id)).toBeNull();
    // Either one still in its grace: a release wouldn't fuse, so no preview.
    water.grace = 1;
    expect(game.dropResult(plain.id, water.id)).toBeNull();
    water.grace = 0;
    plain.grace = 1;
    expect(game.dropResult(plain.id, water.id)).toBeNull();
    expect(game.dropResult(plain.id, 9999)).toBeNull();
  });
});
