import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { Content } from '../content/types';
import { heartsFor } from './friendship';
import { Game, type Command, type GameEvent } from './game';
import { createRng } from './rng';
import { addKid, defaultBox } from './world';

// Friendship with a kind of kid (D-130, ROADMAP step 2).
const T0 = 1_700_000_000_000;
const F = content.balance.friendship;
const box = defaultBox(content.balance.body.radius);

function game(edit: (c: Content) => void = () => {}): Game {
  const c = structuredClone(content);
  c.balance.wander = { speed: 0, turnChancePerSecond: 0, idleChancePerSecond: 0, idleSeconds: [1, 1], ambientChance: 0 };
  c.balance.spawn = { ...c.balance.spawn, tutorialSpawns: 0, startingKids: 0, intervalSeconds: 1e9 };
  c.balance.wishes.maxOpen = 0;
  edit(c);
  const g = new Game(c, { bounds: { minX: 0, minY: 0, maxX: 3000, maxY: 3000 }, spawnAt: { x: 1000, y: 300 }, now: T0 }, 3);
  g.state.materials = 1e6;
  for (const f of c.balance.feeding.foods) g.state.pantry[f.id] = 50;
  return g;
}
const add = (g: Game, type: string, x: number) => addKid(g.state.world, type, x, 1500, createRng(x), 0, box).id;
const run = (g: Game, ...commands: Command[]): GameEvent[] => g.step(commands, 0.1);
const taste = (type: string) => content.personality[type]!;
const other = (type: string) => content.balance.feeding.foods.find((f) => f.id !== taste(type).favouriteFood && f.id !== taste(type).hatedFood)!.id;

describe('friendship (D-130)', () => {
  it('grows with what the player does for a kind: its favourite food more than another, and a name', () => {
    const g = game();
    const [a, b] = [add(g, 'fire', 600), add(g, 'snow', 1600)];
    run(g, { type: 'feed', kidId: a, food: taste('fire').favouriteFood }, { type: 'feed', kidId: b, food: other('snow') });
    expect(g.state.friendship.fire!.points).toBe(F.points.favourite);
    expect(g.state.friendship.snow!.points).toBe(F.points.food);
    run(g, { type: 'name', kidId: b, name: 'Flake' });
    expect(g.state.friendship.snow!.points).toBe(F.points.food + F.points.name);
    // Taking the name away is nothing done for it.
    run(g, { type: 'name', kidId: b, name: null });
    expect(g.state.friendship.snow!.points).toBe(F.points.food + F.points.name);
  });

  it('a refused bite counts for nothing', () => {
    const g = game();
    run(g, { type: 'feed', kidId: add(g, 'fire', 600), food: taste('fire').hatedFood });
    expect(g.state.friendship).toEqual({});
  });

  it('the same thing counts again for a kind only after a rest, whichever kid it is, here or away', () => {
    const g = game();
    const [a, b] = [add(g, 'fire', 600), add(g, 'fire', 1600)];
    const food = taste('fire').favouriteFood;
    run(g, { type: 'feed', kidId: a, food }, { type: 'feed', kidId: b, food });
    run(g, { type: 'feed', kidId: a, food });
    expect(g.state.friendship.fire!.points).toBe(F.points.favourite);
    g.reconcile(g.state.accountedUntil + F.restSeconds * 1000);
    expect(g.state.friendship.fire!.rest).toEqual({});
    run(g, { type: 'feed', kidId: b, food });
    expect(g.state.friendship.fire!.points).toBe(2 * F.points.favourite);
  });

  it('a granted wish counts every time, beside what granted it', () => {
    const g = game();
    const id = add(g, 'fire', 600);
    const food = taste('fire').favouriteFood;
    for (let i = 0; i < 2; i++) {
      g.state.wishes.open = [{ kidId: id, type: 'fire', want: { kind: 'food', food } }];
      run(g, { type: 'feed', kidId: id, food });
    }
    expect(g.state.friendship.fire!.points).toBe(F.points.favourite + 2 * F.points.wish);
  });

  it('belongs to the kind: the kid leaving takes nothing with it', () => {
    const g = game();
    const id = add(g, 'fire', 600);
    run(g, { type: 'feed', kidId: id, food: taste('fire').favouriteFood });
    g.state.world.kids = [];
    run(g);
    expect(g.state.friendship.fire!.points).toBe(F.points.favourite);
  });

  it('says each new heart once, two at once too, and stops at the last', () => {
    const g = game((c) => (c.balance.friendship = { ...c.balance.friendship, hearts: [1, 3, 5] }));
    const id = add(g, 'fire', 600);
    const hearts = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'heart' ? [[e.kid.type, e.heart]] : []));
    expect(hearts(run(g, { type: 'feed', kidId: id, food: taste('fire').favouriteFood }))).toEqual([['fire', 1], ['fire', 2]]);
    expect(hearts(run(g, { type: 'name', kidId: id, name: 'Ember' }))).toEqual([['fire', 3]]);
    g.reconcile(g.state.accountedUntil + F.restSeconds * 1000);
    expect(hearts(run(g, { type: 'feed', kidId: id, food: taste('fire').favouriteFood }))).toEqual([]);
    expect(g.state.friendship.fire!.points).toBe(5);
  });

  it('counts hearts by points', () => {
    expect([0, 4, 5, 14, 15, 119, 120, 999].map((n) => heartsFor(n, { hearts: [5, 15, 35, 70, 120] }))).toEqual([0, 0, 1, 1, 2, 4, 5, 5]);
  });
});
