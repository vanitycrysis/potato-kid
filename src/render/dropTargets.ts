// Where a held kid can be let go besides the map: the Garden (GUI_MVP §§13, 15.1) and each
// bought field (§22.4). `homeTarget.ts` has the rules of one target; this has all of them.

import { Graphics, type Container } from 'pixi.js';
import type { FarmData } from '../content/artData';
import type { Game } from '../sim/game';
import type { Kid } from '../sim/world';
import { HomeTarget, type HomeSpec, type HomeState } from './homeTarget';
import type { MapCamera } from './mapCamera';

/** What the Send home overlay draws this frame, in screen (CSS px) coordinates. */
export interface HomeView {
  state: HomeState;
  target: { left: number; top: number; right: number; bottom: number };
  /** The raw pointer, while over the target. */
  point: { x: number; y: number } | null;
  /** The held kid's drawn silhouette box, while one is held. */
  held: { left: number; top: number; right: number; bottom: number } | null;
  /** The plot a release would add to (0-based) and the kids already in it (GUI_MVP §15.1). */
  plot: { index: number; count: number } | null;
  /** No plot takes kids: filled plots wait to be started (`full`), or all are growing. */
  busy: 'full' | 'growing' | null;
  /**
   * A food field under the finger instead of the Garden (D-069, GUI_MVP §22.4): which one,
   * its food and kids, and what a release would do: farm (`ok`, or `favourite`), or not.
   */
  field?: { index: number; food: string | null; foodName: string; count: number; limit: number; kind: 'ok' | 'favourite' | 'noFood' | 'hated' | 'full'; kidName: string };
}

/** The Garden's drop target (GUI_MVP §15.1, from Send home's §13): Codex's tokens and its ink. */
export interface GardenTargetArt {
  target: HomeSpec;
  tether: { strokePx: number; dashPx: [number, number]; stopBeforeKidBoxPx: number };
  ink: string;
}

/** The held kid as the targets see it. */
export interface HeldKid {
  kidId: number;
  /** Where it is drawn, world units. */
  spot: { x: number; y: number };
  /** The finger, CSS px. */
  finger: { x: number; y: number };
  /** A second finger came down during this drag: no field arms for the rest of it (§22.4). */
  interrupted: boolean;
}

/** What a release over a target does: farm in a field, stay on the map (a field that doesn't take it), or be planted. */
export type Release = { to: 'field'; field: number; food: string | null } | { to: 'map' } | { to: 'garden' };

/** The least a field's target spans each way to be used, CSS px (§22.4). */
const FIELD_MIN_PX = 44;

export interface DropTargetsDeps {
  game: Game;
  /** The world's container, for what is where on screen. */
  camera: Container;
  cam: MapCamera;
  screen: () => { width: number; height: number };
  /** The Garden's ground point. */
  ground: { x: number; y: number };
  garden?: GardenTargetArt | undefined;
  farm?: FarmData | undefined;
  held: () => HeldKid | null;
  inputPaused: () => boolean;
}

export class DropTargets {
  /** The tether from the Garden's target to the held kid: drawn beneath kids, takes no input (§13.1). */
  readonly layer = new Graphics();
  /**
   * Whether the overlay can place the target's label (GUI_MVP §13.1); without room for it
   * the target is not offered. Set by the GUI.
   */
  fits: (target: HomeView['target'], held: HomeView['held']) => boolean = () => true;
  private readonly home: HomeTarget | null;
  /** Each bought field's drop target (§22.4): the Garden's dwell rules, on Codex's drag rect. */
  private readonly fields: HomeTarget[] = [];
  /** What each field's dwell was started for (its food and places): a change starts it over (§22.4). */
  private readonly fieldDwellKeys = new Map<number, string>();
  /** The plot and count the Garden target pointed at last frame; a change restarts the dwell. */
  private lastPlotKey = '';
  /** The held kid is over the target while every plot is busy: the map still holds still. */
  private overBusyHome = false;
  /** The view last frame, to tell when the map moved under the finger. */
  private lastView = '';

  constructor(private readonly deps: DropTargetsDeps) {
    this.home = deps.garden ? new HomeTarget(deps.ground, deps.garden.target) : null;
    this.layer.eventMode = 'none';
  }

  /** The Garden target's state (tests). */
  get state(): HomeState {
    return this.home?.state ?? 'hidden';
  }

  /** Every dwell starts over: a new gesture, a cancelled one, or the app went away. */
  reset(): void {
    this.home?.reset();
    this.resetFields();
  }

  resetFields(): void {
    for (const t of this.fields) t.reset();
  }

  /** The finger moved to world point `p`, between frames. */
  move(p: { x: number; y: number }): void {
    this.home?.move(p);
    for (const t of this.fields) t.move(p);
  }

  /** World point `p` is over a target, so a release there never means the kid under the finger (D-051). */
  covers(p: { x: number; y: number }): boolean {
    if (this.home && this.homeEligible() && this.home.contains(p)) return true;
    return this.fields.some((t) => t.contains(p));
  }

  /** The finger, at world point `p`, is over a target that holds the map still, armed or not (§§13.1, 15.1, 22.4). */
  holdsMap(p: { x: number; y: number }): boolean {
    if (this.home?.state === 'waiting' || this.home?.state === 'ready' || this.overBusyHome) return true;
    return this.fields.some((t, i) => t.contains(p) && this.fieldEligible(i));
  }

  /** The held kid is let go at world point `p`, foreground time `now`: what its target does with it, if it is over one. */
  release(p: { x: number; y: number }, now: number): Release | null {
    // A view change since the last frame (camera, viewport, insets) also restarts the dwell,
    // checked here too: no frame may have run in between (Codex review, PR #50).
    if (this.deps.cam.key() !== this.lastView) {
      this.home?.restartDwell();
      for (const t of this.fields) t.restartDwell();
    }
    // Released over a field (§22.4): farming if it armed and the field takes this kid; any
    // other release there keeps the kid on the map, safely, never fusing.
    const index = this.fields.findIndex((t) => t.contains(p));
    if (index >= 0) {
      const info = this.fieldInfo(index);
      const target = this.fields[index]!;
      // Armed for the field as it is now: a change since the last frame disarms it (§22.4).
      if (this.fieldDwellKeys.get(index) !== this.fieldDwellKey(index)) target.restartDwell();
      if (!info || !takes(info) || !target.releases(now, this.fieldEligible(index), p)) return { to: 'map' };
      target.reset();
      return { to: 'field', field: index, food: info.food };
    }
    if (!this.home) return null;
    // Released over the armed target, rechecked now, or over the target while every plot is
    // busy: the plant is sent, and the sim refuses the busy one (the kid is put down clear, §15.1).
    const eligible = this.homeEligible();
    const busy = eligible && this.home.contains(p) && this.plantTarget().busy !== null;
    if (!busy && !this.home.releases(now, eligible, p)) return null;
    this.home.reset();
    return { to: 'garden' };
  }

  /** One frame, at foreground time `now`: every dwell, the tether, and what the overlay shows (null: nothing new). */
  update(now: number): HomeView | null {
    const { game, camera, cam, farm, garden } = this.deps;
    // Bought fields' targets follow the fields (D-069).
    const site = farm?.fields;
    while (site && this.fields.length < game.state.fields.length) {
      const f = site[this.fields.length];
      if (!f) break;
      this.fields.push(new HomeTarget({ x: f.worldGround[0], y: f.worldGround[1] }, { rectRelativeWorld: f.dragRelative, dwellMs: garden?.target.dwellMs ?? 400, minimumProjectedSidePx: FIELD_MIN_PX }));
    }
    // The view this frame, against the last: a moved camera restarts any dwell.
    const view = cam.key();
    const moved = view !== this.lastView;
    this.lastView = view;
    const held = this.deps.held();
    const point = held ? camera.toLocal(held.finger) : null;
    const over = point ? this.fields.findIndex((t) => t.contains(point)) : -1;
    if (point && over >= 0) return this.overField(over, point, now, moved);
    // Not over a field: the Garden's target when it's usable, else the nearest field's on
    // screen, in its entry state, so the player sees where to hold (§22.4).
    if (point && !(this.home && this.homeEligible())) {
      const near = this.nearestField(point);
      if (near >= 0) {
        this.fields.forEach((t, i) => (i === near ? t.update(now, true, null, false) : t.reset()));
        return { state: 'shown', target: this.onScreen(this.fields[near]!), point: null, held: this.heldOnScreen(), plot: null, busy: null, field: this.fieldInfo(near)! };
      }
    }
    this.resetFields();
    return this.home ? this.overGarden(this.home, held, point, now, moved) : null;
  }

  /** The finger is over field `i`. */
  private overField(i: number, point: { x: number; y: number }, now: number, moved: boolean): HomeView {
    const info = this.fieldInfo(i)!;
    const target = this.fields[i]!;
    const eligible = this.fieldEligible(i);
    // A field that won't take the kid never arms: no dwell, no ready (§22.4). A new food or a
    // place taken or freed starts the hold over (Codex review, #90).
    const key = this.fieldDwellKey(i);
    if (this.fieldDwellKeys.get(i) !== key) {
      target.restartDwell();
      this.fieldDwellKeys.set(i, key);
    }
    const state = target.update(now, eligible, takes(info) ? point : null, moved);
    for (const t of this.fields) if (t !== target) t.reset();
    const at = this.deps.camera.toGlobal(point);
    return { state, target: this.onScreen(target), point: { x: at.x, y: at.y }, held: this.heldOnScreen(), plot: null, busy: null, field: info };
  }

  /** No field has the kid: the Garden's target, and its tether. */
  private overGarden(home: HomeTarget, held: HeldKid | null, point: { x: number; y: number } | null, now: number, moved: boolean): HomeView {
    const { plot, busy } = this.plantTarget();
    // A different plot or count under a still finger starts the dwell over (GUI_MVP §15.1).
    const plotKey = plot ? `${plot.index}:${plot.count}` : '';
    if (plotKey !== this.lastPlotKey) home.restartDwell();
    this.lastPlotKey = plotKey;
    // With every plot busy the target never arms; a release over it is refused (§15.1).
    const state = home.update(now, this.homeEligible(), point && !busy ? { x: point.x, y: point.y } : null, moved);
    const over = state === 'waiting' || state === 'ready';
    this.overBusyHome = !!busy && !!point && state !== 'hidden' && home.contains(point);
    this.drawTether(over);
    return {
      state,
      target: this.onScreen(home),
      point: over && held ? { x: held.finger.x, y: held.finger.y } : null,
      held: state === 'hidden' ? null : this.heldOnScreen(),
      plot,
      busy,
    };
  }

  /** The usable field target nearest world point `p`, or -1. */
  private nearestField(p: { x: number; y: number }): number {
    let near = -1;
    let best = Infinity;
    this.fields.forEach((t, i) => {
      if (!this.fieldEligible(i)) return;
      const d = Math.hypot((t.rect.minX + t.rect.maxX) / 2 - p.x, (t.rect.minY + t.rect.maxY) / 2 - p.y);
      if (d < best) {
        best = d;
        near = i;
      }
    });
    return near;
  }

  // --- what is where on screen (CSS px) ----------------------------------------------------

  private boxOnScreen(minX: number, minY: number, maxX: number, maxY: number): HomeView['target'] {
    const a = this.deps.camera.toGlobal({ x: minX, y: minY });
    const b = this.deps.camera.toGlobal({ x: maxX, y: maxY });
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  }

  private onScreen({ rect: r }: HomeTarget): HomeView['target'] {
    return this.boxOnScreen(r.minX, r.minY, r.maxX, r.maxY);
  }

  private heldKid(held: HeldKid | null): Kid | undefined {
    return held ? this.deps.game.state.world.kids.find((k) => k.id === held.kidId) : undefined;
  }

  /** The held kid's drawn silhouette box. */
  private heldOnScreen(): HomeView['held'] {
    const held = this.deps.held();
    const kid = this.heldKid(held);
    if (!held || !kid) return null;
    return this.boxOnScreen(held.spot.x + kid.box.left, held.spot.y + kid.box.top, held.spot.x + kid.box.right, held.spot.y + kid.box.bottom);
  }

  /**
   * The whole target is inside the unobscured world view, at least `min` CSS px each way, and
   * its label has room (§§13.1, 22.4). Without it, the panels do the same job.
   */
  private usable(target: HomeTarget, min: number): boolean {
    const r = this.onScreen(target);
    const { width, height } = this.deps.screen();
    const { insets } = this.deps.cam;
    const inView = r.left >= 0 && r.right <= width && r.top >= insets.top && r.bottom <= height - insets.bottom;
    return inView && r.right - r.left >= min && r.bottom - r.top >= min && this.fits(r, this.heldOnScreen());
  }

  /** The Garden's target is offered only while a kid is held and input isn't paused (§13.1). */
  private homeEligible(): boolean {
    if (!this.home || !this.deps.held() || this.deps.inputPaused()) return false;
    return this.usable(this.home, this.deps.garden!.target.minimumProjectedSidePx);
  }

  /** So is a field's, unless a second finger came down (§22.4). */
  private fieldEligible(i: number): boolean {
    const held = this.deps.held();
    if (!held || held.interrupted || this.deps.inputPaused()) return false;
    return this.usable(this.fields[i]!, FIELD_MIN_PX);
  }

  // --- what a release would do ---------------------------------------------------------------

  /** Field `i`'s food and free places now, as its dwell sees them. */
  private fieldDwellKey(i: number): string {
    const f = this.deps.game.state.fields[i];
    return f ? `${f.food}|${f.workers.length}` : '';
  }

  /** What a release of the held kid over field `i` would do (§22.4), or null. */
  private fieldInfo(i: number): NonNullable<HomeView['field']> | null {
    const { game } = this.deps;
    const field = game.state.fields[i];
    const kid = this.heldKid(this.deps.held());
    if (!field || !kid) return null;
    const limit = game.kidsPerField;
    const likes = game.likes(kid.type);
    const kind = field.food === null ? 'noFood' : likes?.hatedFood === field.food ? 'hated' : field.workers.length >= limit ? 'full' : likes?.favouriteFood === field.food ? 'favourite' : 'ok';
    return { index: i, food: field.food, foodName: field.food ? game.foodName(field.food) : '', count: field.workers.length, limit, kind, kidName: kid.name ?? game.kidName(kid.type) };
  }

  /** Where a drop on the Garden goes now: a plot and its count, or why none takes kids. */
  private plantTarget(): Pick<HomeView, 'plot' | 'busy'> {
    const { game } = this.deps;
    const index = game.plotForDrop();
    if (index !== null) return { plot: { index, count: game.state.plots[index]?.seed?.planted.length ?? 0 }, busy: null };
    return { plot: null, busy: game.state.plots.some((p) => p.seed && !p.seed.sprout) ? 'full' : 'growing' };
  }

  /**
   * A static dashed line from the target's centre to the nearest point of the held kid's
   * box, stopping short of it (§13.1). Screen-constant widths, so divided by the zoom.
   */
  private drawTether(show: boolean): void {
    const g = this.layer;
    g.clear();
    const held = this.deps.held();
    const kid = this.heldKid(held);
    if (!show || !held || !this.home || !kid) return;
    const { tether: t, ink } = this.deps.garden!;
    const z = this.deps.cam.zoom;
    const r = this.home.rect;
    const cx = (r.minX + r.maxX) / 2;
    const cy = (r.minY + r.maxY) / 2;
    const s = held.spot;
    const nx = Math.min(Math.max(cx, s.x + kid.box.left), s.x + kid.box.right);
    const ny = Math.min(Math.max(cy, s.y + kid.box.top), s.y + kid.box.bottom);
    const far = Math.hypot(nx - cx, ny - cy);
    const len = far - t.stopBeforeKidBoxPx / z;
    if (len <= 0) return;
    const ux = (nx - cx) / far;
    const uy = (ny - cy) / far;
    const [dash, gap] = [t.dashPx[0] / z, t.dashPx[1] / z];
    for (let d = 0; d < len; d += dash + gap) {
      const e = Math.min(len, d + dash);
      g.moveTo(cx + ux * d, cy + uy * d).lineTo(cx + ux * e, cy + uy * e);
    }
    g.stroke({ width: t.strokePx / z, color: ink });
  }
}

/** The field takes the kid: it has a food the kid doesn't hate, and a free place. */
function takes(info: NonNullable<HomeView['field']>): boolean {
  return info.kind === 'ok' || info.kind === 'favourite';
}
