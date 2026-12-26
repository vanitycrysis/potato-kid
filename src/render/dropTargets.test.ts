import type { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { farmData, mapData, type FarmData } from '../content/artData';
import { mapSites } from '../content/artRules';
import type { Game } from '../sim/game';
import { DropTargets, plotDropBox, type HeldKid, HOLD_LIFT } from './dropTargets';
import type { MapCamera } from './mapCamera';

const DWELL = 400;
const LIFT = 40;
/** Over the first plot's soil. */
const PLOT = { x: 200, y: 230 };
const PLOT_2 = { x: 200, y: 730 };
const FIELD = { x: 600, y: 200 };

/** A 1000 × 1000 screen showing the world one to one, with two plots of three unlocked, one bought field and a held kid. */
function setup() {
  const field = { food: 'corn' as string | null, workers: [] as number[] };
  const state = { world: { kids: [{ id: 7, type: 'plain', box: { left: -40, top: -90, right: 40, bottom: 0 } }] }, plots: [{ seed: null }, { seed: null }] as { seed: { planted: number[]; sprout: string | null } | null; ready?: boolean }[], fields: [field] };
  const game = {
    state,
    kidsPerField: 2,
    hates: null as string | null,
    likes: () => ({ hatedFood: game.hates, favouriteFood: null }),
    foodName: (f: string) => f,
    kidName: () => 'Plain Kid',
    plotReady: (p: { ready?: boolean }) => !!p.ready,
  };
  const view = { key: 'still' };
  const now = { held: { kidId: 7, spot: { x: 500, y: 600 }, finger: { x: 500, y: 600 }, interrupted: false } as HeldKid | null, paused: false };
  const targets = new DropTargets({
    game: game as unknown as Game,
    camera: { toGlobal: (p: object) => ({ ...p }), toLocal: (p: object) => ({ ...p }) } as unknown as Container,
    cam: { zoom: 1, insets: { top: 50, bottom: 50 }, key: () => view.key } as unknown as MapCamera,
    screen: () => ({ width: 1000, height: 1000 }),
    plots: [250, 750, 750].map((y, k) => ({ x: k === 2 ? 800 : 200, y, scale: 0.5 })),
    plotKids: 5,
    lift: LIFT,
    dwellMs: DWELL,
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
  return { targets, game, state, field, view, now, rest };
}

describe('DropTargets', () => {
  it('a kid held over a plot long enough goes into that plot; let go sooner it stays on the map', () => {
    for (const [at, plot] of [[PLOT, 0], [PLOT_2, 1]] as const) {
      const { targets, rest } = setup();
      expect(rest(at, 0, DWELL - 1)).toMatchObject({ state: 'waiting', plot: { index: plot, count: 0, kind: 'ok' } });
      expect(targets.release(at, DWELL - 1)).toEqual({ to: 'map' });
      expect(targets.update(DWELL).state).toBe('ready');
      expect(targets.release(at, DWELL)).toEqual({ to: 'plot', plot });
      expect(targets.state).toBe('hidden');
    }
  });

  it('it is over the plot with the finger on the soil, or with the kid that floats above the finger there', () => {
    const { targets, rest } = setup();
    for (const [dy, over] of [[-75, true], [10, true], [LIFT + 10, true], [LIFT + 20, false], [-85, false]] as const) {
      const p = { x: 200, y: 250 + dy };
      expect(rest(p, 0, 100).state, String(dy)).toBe(over ? 'waiting' : 'hidden');
      expect(targets.covers(p)).toBe(over);
      // The outline keeps to the plot.
      if (over) expect(rest(p, 200, 300).target).toEqual({ left: 112.5, top: 170, right: 287.5, bottom: 263 });
    }
  });

  it('nothing shows away from the plots and fields, however long the kid is held (owner, D-129)', () => {
    const { targets, now, rest } = setup();
    for (const p of [{ x: 500, y: 600 }, { x: 200, y: 400 }, { x: 400, y: 200 }, { x: 800, y: 730 }]) {
      const seen = rest(p, 0, DWELL * 3);
      expect(seen).toMatchObject({ state: 'hidden', point: null });
      expect(seen.plot ?? seen.field).toBeUndefined();
      expect(targets.covers(p)).toBe(false);
      expect(targets.release(p, DWELL * 3)).toBeNull();
    }
    // Over one, then off it again: gone at once.
    expect(rest(PLOT, 5000, 5100).state).toBe('waiting');
    now.held!.finger = { x: 500, y: 600 };
    expect(targets.update(5110).state).toBe('hidden');
  });

  it('a plot that takes no kid says why, never arms, holds the map, and keeps the kid', () => {
    const plots = { full: { seed: { planted: [1, 2, 3, 4, 5], sprout: null } }, growing: { seed: { planted: [1, 2, 3], sprout: 'plain' } }, ready: { seed: { planted: [1, 2, 3], sprout: 'plain' }, ready: true } };
    for (const [kind, plot] of Object.entries(plots)) {
      const { targets, state, rest } = setup();
      state.plots[0] = plot;
      expect(rest(PLOT, 0, DWELL * 2)).toMatchObject({ state: 'shown', plot: { index: 0, kind } });
      expect(targets.holdsMap(PLOT)).toBe(true);
      expect(targets.release(PLOT, DWELL * 2)).toEqual({ to: 'map' });
    }
  });

  it('a plot that is unlocked during the game takes kids too', () => {
    const { state, rest } = setup();
    expect(rest({ x: 800, y: 730 }, 0, 100).state).toBe('hidden');
    state.plots.push({ seed: null });
    expect(rest({ x: 800, y: 730 }, 200, 300)).toMatchObject({ state: 'waiting', plot: { index: 2 } });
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
    view.rest(PLOT, 0, DWELL);
    view.view.key = 'moved';
    expect(view.targets.release(PLOT, DWELL)).toEqual({ to: 'map' });
    const plot = setup();
    plot.rest(PLOT, 0, DWELL);
    plot.state.plots[0] = { seed: { planted: [1], sprout: null } };
    expect(plot.targets.release(PLOT, DWELL)).toEqual({ to: 'map' });
  });

  it('nothing arms without a held kid, under a sheet, or without room for the label', () => {
    for (const change of [(s: ReturnType<typeof setup>) => (s.now.held = null), (s: ReturnType<typeof setup>) => (s.now.paused = true), (s: ReturnType<typeof setup>) => (s.targets.fits = () => false)]) {
      const s = setup();
      s.now.held!.finger = PLOT;
      change(s);
      s.targets.update(0);
      expect(s.targets.update(DWELL).state).toBe('hidden');
      expect(s.targets.release(PLOT, DWELL)).toEqual({ to: 'map' });
    }
  });

  it('a second finger stops every place for the rest of the drag', () => {
    const { targets, now, rest } = setup();
    now.held!.interrupted = true;
    for (const p of [FIELD, PLOT]) {
      rest(p, 0, DWELL);
      expect(targets.release(p, DWELL)).toEqual({ to: 'map' });
    }
  });
});

describe("Applebrook's places to let a kid go", () => {
  it('no plot, field or decoration reaches into another', () => {
    const map = mapData!;
    const boxes = [
      ...map.plots.map((p, i) => ({ name: `plot ${i + 1}`, ...plotDropBox(p, HOLD_LIFT) })),
      ...farmData!.fields.map((f, i) => ({ name: `field ${i + 1}`, minX: f.worldGround[0] + f.dragRelative[0], minY: f.worldGround[1] + f.dragRelative[1], maxX: f.worldGround[0] + f.dragRelative[2], maxY: f.worldGround[1] + f.dragRelative[3] })),
      ...mapSites(map).map((s) => ({ name: s.id, ...s.drop })),
    ];
    const meeting = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY).map((b) => `${a.name} and ${b.name}`));
    expect(meeting).toEqual([]);
  });
});
