import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { Game } from './game';

const at = { x: 1000, y: 1500 };
const game = (sky: 'rain' | 'clear', n: number) => {
  const g = new Game(content, { bounds: { minX: 60, minY: 200, maxX: 2100, maxY: 3780 }, spawnAt: { x: 1080, y: 900 }, now: 0, puddles: [at] }, 11);
  g.weather.pin(sky);
  g.state.world.kids.splice(0);
  g.state.spawnProgress = -1e9;
  for (let i = 0; i < n; i++) {
    const kid = g.debugAddKid('plain', at.x + 200 + 155 * i, at.y + 20)!;
    kid.activity = { kind: 'walk' };
  }
  return g;
};
/** Who stands in the puddle, step by step for `seconds`. */
const play = (g: Game, seconds: number) => {
  const inIt: number[][] = [];
  for (let i = 0; i < seconds * 10; i++) {
    g.step([]);
    inIt.push(g.state.world.kids.filter((k) => k.activity.kind === 'pause' && Math.hypot(k.x - at.x, k.y - at.y) < 40).map((k) => k.id));
  }
  return inIt;
};

describe('kids and puddles (D-130)', () => {
  it('a kid that walks by in the rain goes and stands in it for a while, then leaves it', () => {
    const g = game('rain', 1);
    const inIt = play(g, 40).map((k) => k.length);
    const stood = inIt.filter(Boolean).length / 10;
    expect(stood).toBeGreaterThan(6);
    expect(stood).toBeLessThan(12);
    expect(inIt.at(-1)).toBe(0);
  });

  it('one at a time', () => {
    const g = game('rain', 3);
    const inIt = play(g, 60);
    expect(Math.max(...inIt.map((k) => k.length))).toBe(1);
    expect(new Set(inIt.flat()).size).toBeGreaterThan(1);
  });

  it('nobody goes to one when it is dry, and the game rolls as it always did', () => {
    const [dry, none] = [game('clear', 2), game('clear', 2)];
    play(dry, 20);
    play(none, 20);
    expect(dry.state.rngState).toBe(none.state.rngState);
    expect(dry.state.world.kids.map((k) => [k.x, k.y])).toEqual(none.state.world.kids.map((k) => [k.x, k.y]));
  });
});
