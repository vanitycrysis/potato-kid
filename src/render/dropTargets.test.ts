import type { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { FarmData } from '../content/artData';
import type { Game } from '../sim/game';
import { DropTargets, type GardenTargetArt, type HeldKid } from './dropTargets';
import type { MapCamera } from './mapCamera';

const DWELL = 400;
const GARDEN = { x: 200, y: 200 };
const FIELD = { x: 600, y: 200 };

/** A 1000 × 1000 screen showing the world one to one, with a Garden, one bought field and a held kid. */
function setup() {
  const field = { food: 'corn' as string | null, workers: [] as number[] };
  const state = { world: { kids: [{ id: 7, type: 'plain', box: { left: -40, top: -90, right: 40, bottom: 0 } }] }, plots: [] as { seed: { sprout: boolean } }[], fields: [field] };
  const game = {
    state,
    kidsPerField: 2,
    plot: 0 as number | null,
    hates: null as string | null,
    likes: () => ({ hatedFood: game.hates, favouriteFood: null }),
    foodName: (f: string) => f,
    kidName: () => 'Plain Kid',
    plotForDrop: () => game.plot,
  };
  const view = { key: 'still' };
  const now = { held: { kidId: 7, spot: { x: 500, y: 600 }, finger: { x: 500, y: 600 }, interrupted: false } as HeldKid | null, paused: false };
  const targets = new DropTargets({
    game: game as unknown as Game,
    camera: { toGlobal: (p: object) => ({ ...p }), toLocal: (p: object) => ({ ...p }) } as unknown as Container,
    cam: { zoom: 1, insets: { top: 50, bottom: 50 }, key: () => view.key } as unknown as MapCamera,
    screen: () => ({ width: 1000, height: 1000 }),
    ground: GARDEN,
    garden: { target: { rectRelativeWorld: [-60, -60, 60, 60], dwellMs: DWELL, minimumProjectedSidePx: 44 }, tether: { strokePx: 2, dashPx: [4, 4], stopBeforeKidBoxPx: 8 }, ink: '#1a1a1a' } as GardenTargetArt,
    farm: { fields: [{ worldGround: [FIELD.x, FIELD.y], dragRelative: [-60, -60, 60, 60] }] } as unknown as FarmData,
    held: () => now.held,
    inputPaused: () => now.paused,
  });
  /** The finger rests at `p` from `from` to `to`, a frame at each end. */
  const rest = (p: { x: number; y: number }, from: number, to: number) => {
    now.held!.finger = p;
    targets.move(p);
    targets.update(from);
    return targets.update(to);
  };
  return { targets, game, field, view, now, rest };
}

describe('DropTargets', () => {
  it('a kid held over the Garden long enough is planted; let go sooner it is an ordinary drop', () => {
    const { targets, rest } = setup();
    expect(rest(GARDEN, 0, DWELL - 1)?.state).toBe('waiting');
    expect(targets.release(GARDEN, DWELL - 1)).toBeNull();
    expect(targets.update(DWELL)?.state).toBe('ready');
    expect(targets.release(GARDEN, DWELL)).toEqual({ to: 'garden' });
    expect(targets.state).toBe('hidden');
  });

  it('with every plot busy the Garden never arms, holds the map, and still takes the release', () => {
    const { targets, game, rest } = setup();
    game.plot = null;
    expect(rest(GARDEN, 0, DWELL * 2)).toMatchObject({ state: 'shown', plot: null, busy: 'growing' });
    expect(targets.holdsMap(GARDEN)).toBe(true);
    expect(targets.release(GARDEN, DWELL * 2)).toEqual({ to: 'garden' });
  });

  it('a field takes a kid held over it long enough, and otherwise keeps it on the map', () => {
    const { targets, rest } = setup();
    rest(FIELD, 0, 100);
    expect(targets.release(FIELD, 100)).toEqual({ to: 'map' });
    expect(rest(FIELD, 200, 200 + DWELL)).toMatchObject({ state: 'ready', field: { index: 0, kind: 'ok' } });
    expect(targets.release(FIELD, 200 + DWELL)).toEqual({ to: 'field', field: 0, food: 'corn' });
  });

  it('a field that would refuse the kid never arms: no food, hated food, or full', () => {
    const spoil: [string, (s: ReturnType<typeof setup>) => void][] = [
      ['noFood', (s) => (s.field.food = null)],
      ['hated', (s) => (s.game.hates = 'corn')],
      ['full', (s) => (s.field.workers = [1, 2])],
    ];
    for (const [kind, change] of spoil) {
      const s = setup();
      change(s);
      expect(s.rest(FIELD, 0, DWELL * 2)).toMatchObject({ state: 'shown', field: { kind } });
      expect(s.targets.release(FIELD, DWELL * 2)).toEqual({ to: 'map' });
    }
  });

  it('a change since the last frame disarms: another food in the field, or a moved view', () => {
    const food = setup();
    food.rest(FIELD, 0, DWELL);
    food.field.food = 'carrot';
    expect(food.targets.release(FIELD, DWELL)).toEqual({ to: 'map' });
    const view = setup();
    view.rest(GARDEN, 0, DWELL);
    view.view.key = 'moved';
    expect(view.targets.release(GARDEN, DWELL)).toBeNull();
  });

  it('nothing is offered without a held kid, under a sheet, or without room for the label', () => {
    for (const change of [(s: ReturnType<typeof setup>) => (s.now.held = null), (s: ReturnType<typeof setup>) => (s.now.paused = true), (s: ReturnType<typeof setup>) => (s.targets.fits = () => false)]) {
      const s = setup();
      change(s);
      expect(s.targets.update(0)?.state).toBe('hidden');
      expect(s.targets.covers(GARDEN)).toBe(false);
    }
  });

  it('a second finger stops the fields for the rest of the drag, not the Garden', () => {
    const { targets, now, rest } = setup();
    now.held!.interrupted = true;
    rest(FIELD, 0, DWELL);
    expect(targets.release(FIELD, DWELL)).toEqual({ to: 'map' });
    rest(GARDEN, 1000, 1000 + DWELL);
    expect(targets.release(GARDEN, 1000 + DWELL)).toEqual({ to: 'garden' });
  });
});
