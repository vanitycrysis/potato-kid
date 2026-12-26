// Where a held kid can be let go besides the map: each plot (D-061, GUI_MVP §15.1) and each bought
// field (§22.4). `homeTarget.ts` has the rules of one target; this has all of them.

import type { Container } from 'pixi.js';
import type { FarmData } from '../content/artData';
import type { Game } from '../sim/game';
import type { Kid } from '../sim/world';
import { HomeTarget, type HomeState, type Rect } from './homeTarget';
import type { MapCamera } from './mapCamera';

type ScreenBox = { left: number; top: number; right: number; bottom: number };

/** What the overlay draws this frame, in screen (CSS px) coordinates. Hidden unless the finger is over a place (owner, D-129). */
export interface HomeView {
  state: HomeState;
  target: ScreenBox;
  /** The raw pointer, while over the target. */
  point: { x: number; y: number } | null;
  /** The held kid's drawn silhouette box, while one is held. */
  held: ScreenBox | null;
  /** The plot under the finger (0-based), the kids in it, and whether it takes another (`ok`) or why not (§15.1). */
  plot?: { index: number; count: number; kind: 'ok' | 'full' | 'growing' | 'ready' };
  /**
   * Or the food field (D-069, GUI_MVP §22.4): which one, its food and kids, and what a release
   * would do: farm (`ok`, or `favourite`), or not.
   */
  field?: { index: number; food: string | null; foodName: string; count: number; limit: number; kind: 'ok' | 'favourite' | 'noFood' | 'hated' | 'full'; kidName: string };
}

/** The held kid as the targets see it. */
export interface HeldKid {
  kidId: number;
  /** Where it is drawn, world units. */
  spot: { x: number; y: number };
  /** The finger, CSS px. */
  finger: { x: number; y: number };
  /** A second finger came down during this drag: nothing arms for the rest of it (§22.4). */
  interrupted: boolean;
}

/** What a release over a place does: into the plot, to work in the field, or stay on the map (it doesn't take the kid). */
export type Release = { to: 'plot'; plot: number } | { to: 'field'; field: number; food: string | null } | { to: 'map' };

/** How far above the finger a held kid floats, so the finger doesn't hide it (world units; y grows downward, so it is subtracted). */
export const HOLD_LIFT = 70;
/** The least a target spans each way to be used, CSS px (§22.4). */
const MIN_PX = 44;
/** A plot's outline about its ground, before its scale. */
const PLOT_BOX = { left: -175, top: -160, right: 175, bottom: 26 };

export interface DropTargetsDeps {
  game: Game;
  /** The world's container, for what is where on screen. */
  camera: Container;
  cam: MapCamera;
  screen: () => { width: number; height: number };
  /** The map's plots, in order; those not unlocked yet take nothing. */
  plots: readonly { x: number; y: number; scale: number }[];
  farm?: FarmData | undefined;
  /** The most kids a plot takes. */
  plotKids: number;
  /** How far above the finger a held kid floats, world units: a plot takes it with either one over it. */
  lift: number;
  /** How long a kid is held over a place before a release counts, ms. */
  dwellMs: number;
  held: () => HeldKid | null;
  inputPaused: () => boolean;
}

/** Where the finger is over a plot, or the kid that floats `lift` above it, in world units; with no lift, the plot's outline. */
export function plotDropBox(p: { x: number; y: number; scale: number }, lift: number): Rect {
  return { minX: p.x + PLOT_BOX.left * p.scale, minY: p.y + PLOT_BOX.top * p.scale, maxX: p.x + PLOT_BOX.right * p.scale, maxY: p.y + PLOT_BOX.bottom * p.scale + lift };
}

/** One place a kid can be let go into. */
interface Place {
  kind: 'plot' | 'field';
  index: number;
  target: HomeTarget;
  /** Its outline, world units. */
  outline: Rect;
  /** What its dwell was started for (what is in it): a change starts it over (§§15.1, 22.4). */
  key: string;
}

export class DropTargets {
  /**
   * Whether the overlay can place the target's label (GUI_MVP §13.1); without room for it
   * the target is not offered. Set by the GUI.
   */
  fits: (target: HomeView['target'], held: HomeView['held']) => boolean = () => true;
  private readonly places: Place[] = [];
  /** The view last frame, to tell when the map moved under the finger. */
  private lastView = '';
  private shown: HomeState = 'hidden';

  constructor(private readonly deps: DropTargetsDeps) {}

  /** The state of the place under the finger (tests). */
  get state(): HomeState {
    return this.shown;
  }

  /** Every dwell starts over: a new gesture, a second finger, a cancelled one, or the app went away. */
  reset(): void {
    for (const p of this.places) p.target.reset();
    this.shown = 'hidden';
  }

  /** The finger moved to world point `p`, between frames. */
  move(p: { x: number; y: number }): void {
    for (const place of this.places) place.target.move(p);
  }

  /** World point `p` is over a place, so a release there never means the kid under the finger (D-051). */
  covers(p: { x: number; y: number }): boolean {
    return this.at(p) !== undefined;
  }

  /** The finger, at world point `p`, is over a place that holds the map still, armed or not (§§13.1, 15.1, 22.4). */
  holdsMap(p: { x: number; y: number }): boolean {
    const place = this.at(p);
    return !!place && this.eligible(place);
  }

  /** The held kid is let go at world point `p`, foreground time `now`: what its place does with it, if it is over one. */
  release(p: { x: number; y: number }, now: number): Release | null {
    const place = this.at(p);
    if (!place) return null;
    // A view change since the last frame (camera, viewport, insets) also restarts the dwell,
    // checked here too: no frame may have run in between (Codex review, PR #50). So does a change
    // in what the place holds (§22.4).
    if (this.deps.cam.key() !== this.lastView || place.key !== this.keyOf(place)) place.target.restartDwell();
    const info = this.info(place);
    // Any release that doesn't count keeps the kid on the map, safely, never fusing.
    if (!info || !takes(info) || !place.target.releases(now, this.eligible(place), p)) return { to: 'map' };
    this.reset();
    return info.field ? { to: 'field', field: place.index, food: info.field.food } : { to: 'plot', plot: place.index };
  }

  /** One frame, at foreground time `now`: every dwell, and what the overlay shows. */
  update(now: number): HomeView {
    this.follow();
    // The view this frame, against the last: a moved camera restarts any dwell.
    const view = this.deps.cam.key();
    const moved = view !== this.lastView;
    this.lastView = view;
    const held = this.deps.held();
    const point = held ? this.deps.camera.toLocal(held.finger) : null;
    const place = point ? this.at(point) : undefined;
    for (const p of this.places) if (p !== place) p.target.reset();
    const info = place && this.info(place);
    if (!held || !point || !place || !info) {
      this.shown = 'hidden';
      return { state: 'hidden', target: { left: 0, top: 0, right: 0, bottom: 0 }, point: null, held: null };
    }
    const key = this.keyOf(place);
    if (place.key !== key) {
      place.target.restartDwell();
      place.key = key;
    }
    // One that won't take the kid never arms: no dwell, no ready (§§15.1, 22.4).
    this.shown = place.target.update(now, this.eligible(place), takes(info) ? { x: point.x, y: point.y } : null, moved);
    return { state: this.shown, target: this.onScreen(place.outline), point: { x: held.finger.x, y: held.finger.y }, held: this.heldOnScreen(), ...info };
  }

  /** The unlocked plots and bought fields, as the game has them now (D-069). */
  private follow(): void {
    const { game, plots, farm, dwellMs, lift } = this.deps;
    const add = (kind: Place['kind'], index: number, target: HomeTarget, outline = target.rect) => this.places.push({ kind, index, target, outline, key: '' });
    const have = (kind: Place['kind']) => this.places.filter((p) => p.kind === kind).length;
    for (let i = have('plot'); i < Math.min(game.state.plots.length, plots.length); i++) {
      const { x, y } = plots[i]!;
      const b = plotDropBox(plots[i]!, lift);
      add('plot', i, new HomeTarget({ x, y }, { rectRelativeWorld: [b.minX - x, b.minY - y, b.maxX - x, b.maxY - y], dwellMs }), plotDropBox(plots[i]!, 0));
    }
    const sites = farm?.fields ?? [];
    for (let i = have('field'); i < Math.min(game.state.fields.length, sites.length); i++) {
      const f = sites[i]!;
      add('field', i, new HomeTarget({ x: f.worldGround[0], y: f.worldGround[1] }, { rectRelativeWorld: f.dragRelative, dwellMs }));
    }
  }

  private at(p: { x: number; y: number }): Place | undefined {
    return this.places.find((q) => q.target.contains(p));
  }

  // --- what is where on screen (CSS px) ----------------------------------------------------

  private boxOnScreen(minX: number, minY: number, maxX: number, maxY: number): ScreenBox {
    const a = this.deps.camera.toGlobal({ x: minX, y: minY });
    const b = this.deps.camera.toGlobal({ x: maxX, y: maxY });
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  }

  private onScreen(r: Rect): ScreenBox {
    return this.boxOnScreen(r.minX, r.minY, r.maxX, r.maxY);
  }

  private heldKid(): Kid | undefined {
    const held = this.deps.held();
    return held ? this.deps.game.state.world.kids.find((k) => k.id === held.kidId) : undefined;
  }

  /** The held kid's drawn silhouette box. */
  private heldOnScreen(): ScreenBox | null {
    const held = this.deps.held();
    const kid = this.heldKid();
    if (!held || !kid) return null;
    return this.boxOnScreen(held.spot.x + kid.box.left, held.spot.y + kid.box.top, held.spot.x + kid.box.right, held.spot.y + kid.box.bottom);
  }

  /**
   * A place is offered only while a kid is held, input isn't paused and no second finger came down
   * (§§13.1, 22.4), and while the whole of it is inside the unobscured world view, at least
   * `MIN_PX` each way, with room for its label. Without it, the panels do the same job.
   */
  private eligible({ outline }: Place): boolean {
    const held = this.deps.held();
    if (!held || held.interrupted || this.deps.inputPaused()) return false;
    const r = this.onScreen(outline);
    const { width, height } = this.deps.screen();
    const { insets } = this.deps.cam;
    const inView = r.left >= 0 && r.right <= width && r.top >= insets.top && r.bottom <= height - insets.bottom;
    return inView && r.right - r.left >= MIN_PX && r.bottom - r.top >= MIN_PX && this.fits(r, this.heldOnScreen());
  }

  // --- what a release would do ---------------------------------------------------------------

  /** What a place holds now, as its dwell sees it. */
  private keyOf({ kind, index }: Place): string {
    const { plots, fields } = this.deps.game.state;
    if (kind === 'field') return `${fields[index]?.food}|${fields[index]?.workers.length}`;
    const seed = plots[index]?.seed;
    return `${seed?.planted.length ?? 0}|${!!seed?.sprout}`;
  }

  /** What a release of the held kid there would do (§§15.1, 22.4), or null. */
  private info({ kind, index }: Place): Pick<HomeView, 'plot' | 'field'> | null {
    const { game } = this.deps;
    const kid = this.heldKid();
    if (!kid) return null;
    if (kind === 'plot') {
      const plot = game.state.plots[index];
      if (!plot) return null;
      const count = plot.seed?.planted.length ?? 0;
      return { plot: { index, count, kind: game.plotReady(plot) ? 'ready' : plot.seed?.sprout ? 'growing' : count >= this.deps.plotKids ? 'full' : 'ok' } };
    }
    const field = game.state.fields[index];
    if (!field) return null;
    const limit = game.kidsPerField;
    const likes = game.likes(kid.type);
    const does = field.food === null ? 'noFood' : likes?.hatedFood === field.food ? 'hated' : field.workers.length >= limit ? 'full' : likes?.favouriteFood === field.food ? 'favourite' : 'ok';
    return { field: { index, food: field.food, foodName: field.food ? game.foodName(field.food) : '', count: field.workers.length, limit, kind: does, kidName: kid.name ?? game.kidName(kid.type) } };
  }
}

/** The place takes the kid: a plot still filling, or a field with a food the kid doesn't hate and a free place. */
function takes(info: Pick<HomeView, 'plot' | 'field'>): boolean {
  const kind = info.plot?.kind ?? info.field?.kind;
  return kind === 'ok' || kind === 'favourite';
}
