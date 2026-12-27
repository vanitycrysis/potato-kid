import { Graphics, type Container } from 'pixi.js';
import type { Game, GameEvent } from '../sim/game';
import type { DecorCommand, DecorShape, Misfit } from '../sim/decor';
import type { DecorationsView } from './decorationsView';
import type { MapCamera } from './mapCamera';

// Decorating (D-130; Astra's design): one decoration in the player's hand, over the live map. Its
// ground follows the finger, the footprint says whether it may stand there, and only letting go
// where it may does anything: buys it, places it or moves it. Everything here is the drawing and
// the gesture; the game has the rules.

type Point = { x: number; y: number };
type Box = { left: number; top: number; right: number; bottom: number };

export interface InHand {
  id: string;
  /** The place it stands in; null: a new one. */
  site: number | null;
  /** It is still to be bought. */
  buy: boolean;
  /** Its ground now, in the world. */
  x: number;
  y: number;
  /** Why it can't stand there, or null where it can. */
  misfit: Misfit | null;
  dragging: boolean;
  /** Let go: `sent` until the game has answered, `landing` while it comes down. */
  state: 'chosen' | 'sent' | 'landing';
  /** The game wouldn't, though it looked free: somebody had nowhere to step aside. */
  refused: boolean;
}

/** CSS px of travel that make a press a drag. */
const TRAVEL = 6;
/** How far above the finger the ground is carried, and the travel it takes to get there. */
const ABOVE = 56;
const ABOVE_BY = 24;
/** The least a decoration is pressed on, each way. */
const TARGET = 44;
/** How high it is lifted, and the seconds up and down. */
const LIFT = 10;
const UP_SECONDS = 0.09;
const DOWN_SECONDS = 0.11;
const AWAY_SECONDS = 0.14;
/** A finger held in the map's edge moves the map: the strip, the wait, and the speed (CSS px, seconds). */
const EDGE = { strip: 28, wait: 0.25, speed: 160 };
/** The most places asked about for a new piece, the nearest first. */
const NEAREST = 400;
const COLOURS = { yes: 0x236451, no: 0xa53f2c, cream: 0xfffcf0 };

export interface DecoratingDeps {
  game: Game;
  shapes: Readonly<Record<string, DecorShape>>;
  /** The world's container, for what is where on screen. */
  camera: Container;
  cam: MapCamera;
  screen: () => { width: number; height: number };
  /** The garden's size. */
  world: readonly [number, number];
  view: DecorationsView;
  /** Under every kid: the footprint is drawn there. */
  ground: Container;
  send: (c: DecorCommand) => void;
  /** Reduced motion now. */
  still: () => boolean;
}

export class Decorating {
  /** Whether the player is arranging the garden: the map's own taps and drags rest meanwhile. */
  on = false;
  hand: InHand | null = null;
  private finger: ({ pointerId: number; from: Point; grab: Point; travelled: number } & Point) | null = null;
  private lift = 0;
  /** The one in the hand was taken from where it stood, and the game told so. */
  private held = false;
  private edge = 0;
  private leaving: { id: string; x: number; y: number; t: number } | null = null;
  private readonly foot = new Graphics({ eventMode: 'none', visible: false });
  private drawnFoot = '';

  constructor(private readonly deps: DecoratingDeps) {
    deps.ground.addChild(this.foot);
  }

  get dragging(): boolean {
    return this.hand?.dragging ?? false;
  }

  start(): void {
    this.on = true;
  }

  stop(): void {
    this.letGo();
    this.on = false;
  }

  /** Takes a new one, to buy or put away, and shows it on the free ground nearest to the middle of the view. */
  choose(id: string, buy: boolean): void {
    this.letGo();
    this.start();
    const c = this.deps.cam.bandCentre();
    const at = this.freeNear(id, { x: c.x, y: c.y + this.depth(id) / 2 }) ?? c;
    this.hand = { id, site: null, buy, x: Math.round(at.x), y: Math.round(at.y), misfit: null, dragging: false, state: 'chosen', refused: false };
    this.judge();
    this.deps.view.carry(id);
  }

  /** Picks out one that stands in the garden. */
  select(site: number): void {
    const d = this.deps.game.state.decor.placed[site];
    if (!d) return;
    this.letGo();
    this.start();
    this.hand = { id: d.id, site, buy: false, x: d.x, y: d.y, misfit: null, dragging: false, state: 'chosen', refused: false };
  }

  /** Nothing in the hand: a new one goes back, one that stands stays where it stood. */
  letGo(): void {
    this.dropFinger();
    this.putDown();
    this.hand = null;
    this.lift = 0;
    this.deps.view.carry(null);
    this.deps.view.hide(null);
    this.foot.visible = false;
  }

  /** The one picked out is put away. */
  putAway(): void {
    const h = this.hand;
    if (!h || h.site === null || h.state !== 'chosen') return;
    this.letGo();
    this.deps.send({ type: 'storeDecoration', site: h.site });
    if (this.deps.still()) return;
    this.leaving = { id: h.id, x: h.x, y: h.y, t: 0 };
    this.deps.view.carry(h.id);
  }

  /** A finger comes down: whether it takes hold of what is in the hand. */
  press(pointerId: number, at: Point): boolean {
    const h = this.hand;
    if (!h || h.state !== 'chosen' || this.finger) return false;
    const b = this.onScreen(h.id, h);
    const [px, py] = [Math.max(0, TARGET - (b.right - b.left)) / 2, Math.max(0, TARGET - (b.bottom - b.top)) / 2];
    if (at.x < b.left - px || at.x > b.right + px || at.y < b.top - py || at.y > b.bottom + py) return false;
    const g = this.deps.camera.toGlobal({ x: h.x, y: h.y });
    this.finger = { pointerId, from: { x: at.x, y: at.y }, grab: { x: g.x - at.x, y: g.y - at.y }, travelled: 0, x: at.x, y: at.y };
    this.edge = 0;
    return true;
  }

  /** The finger on what is in the hand while it hasn't dragged it yet: with a second one, a pinch. */
  get pressing(): ({ id: number } & Point) | null {
    const f = this.finger;
    return f && !this.dragging ? { id: f.pointerId, x: f.x, y: f.y } : null;
  }

  holds(pointerId: number): boolean {
    return this.finger?.pointerId === pointerId;
  }

  move(at: Point): void {
    const [f, h] = [this.finger, this.hand];
    if (!f || !h) return;
    [f.x, f.y] = [at.x, at.y];
    f.travelled = Math.max(f.travelled, Math.hypot(at.x - f.from.x, at.y - f.from.y));
    if (h.dragging || f.travelled < TRAVEL) return;
    h.dragging = true;
    h.refused = false;
    if (h.site === null) return;
    this.takeUp(h.site, h.id);
  }

  /** One that stands is carried from here on: its kids hop off, nobody sits down on it, and it is not drawn twice. */
  private takeUp(site: number, id: string): void {
    if (!this.held) this.deps.send({ type: 'holdDecoration', site });
    this.held = true;
    this.deps.view.hide(site);
    this.deps.view.carry(id);
  }

  /** It is carried no more. */
  private putDown(): void {
    if (this.held) this.deps.send({ type: 'holdDecoration', site: null });
    this.held = false;
  }

  /** The finger is up. Only on good ground does that do anything; `cancel`: the touch was taken away. */
  release(cancel: boolean): void {
    const h = this.hand;
    if (!h) return void this.dropFinger();
    if (!h.dragging) return void this.dropFinger();
    this.follow();
    this.dropFinger();
    if (cancel || h.misfit) return this.back();
    this.commit();
  }

  /** A second finger, or the map is no longer the player's: as if it had never been moved. */
  cancel(): void {
    if (this.dragging) this.release(true);
    this.dropFinger();
  }

  /** Moves what is in the hand by hand's breadths, without a finger (a keyboard). */
  nudge(dx: number, dy: number): void {
    const h = this.hand;
    if (!h || h.state !== 'chosen' || this.finger) return;
    if (h.site !== null) this.takeUp(h.site, h.id);
    [h.x, h.y, h.refused] = [h.x + dx, h.y + dy, false];
    this.judge();
  }

  /** Puts it down where it is now: whether it may stand there. */
  commit(): boolean {
    const h = this.hand;
    if (!h || h.state !== 'chosen' || h.misfit) return false;
    h.state = 'sent';
    this.putDown();
    if (h.site === null) this.deps.send({ type: 'placeDecoration', id: h.id, x: h.x, y: h.y, ...(h.buy ? { buy: true as const } : {}) });
    else this.deps.send({ type: 'moveDecoration', site: h.site, x: h.x, y: h.y });
    return true;
  }

  /** What the game made of it. */
  heard(events: readonly GameEvent[]): void {
    for (const e of events) {
      // The one picked out was just taken back: it stands elsewhere now, or not at all.
      if (e.type !== 'decorationUndone' || this.hand?.site !== e.site) continue;
      this.letGo();
      this.select(e.site);
    }
    const h = this.hand;
    if (!h || h.state !== 'sent') return;
    for (const e of events) {
      if ((e.type === 'decorationPlaced' || e.type === 'decorationMoved') && e.id === h.id) {
        // It comes down before the one that stands there now is drawn.
        [h.state, h.site] = ['landing', e.site];
        this.deps.view.hide(e.site);
        return;
      }
      if (e.type === 'rejected' && (e.command === 'placeDecoration' || e.command === 'moveDecoration')) {
        h.state = 'chosen';
        h.refused = true;
        return this.back();
      }
    }
  }

  /** The decoration a tap at `at` (CSS px) means: the frontmost drawn there, or else the nearest within a finger's reach. */
  at(at: Point): number | null {
    let best: { site: number; off: number; y: number } | null = null;
    this.deps.game.state.decor.placed.forEach((d, site) => {
      if (!d) return;
      const b = this.onScreen(d.id, d);
      const [px, py] = [Math.max(0, TARGET - (b.right - b.left)) / 2, Math.max(0, TARGET - (b.bottom - b.top)) / 2];
      const off = Math.hypot(Math.max(b.left - at.x, 0, at.x - b.right), Math.max(b.top - at.y, 0, at.y - b.bottom));
      if (at.x < b.left - px || at.x > b.right + px || at.y < b.top - py || at.y > b.bottom + py) return;
      if (!best || off < best.off || (off === best.off && d.y > best.y)) best = { site, off, y: d.y };
    });
    return (best as { site: number } | null)?.site ?? null;
  }

  frame(dt: number): void {
    const still = this.deps.still();
    const h = this.hand;
    const { view, cam } = this.deps;
    if (this.leaving) {
      const l = this.leaving;
      l.t += dt / AWAY_SECONDS;
      if (l.t >= 1 || h || still) {
        this.leaving = null;
        if (!h) view.carry(null);
      } else view.placeCarried(l.x, l.y, (8 * l.t) / cam.zoom, 1 - l.t, 1 - l.t);
    }
    if (!h) return;
    if (h.dragging) {
      this.scroll(dt, still);
      this.follow();
    }
    const up = h.dragging ? 1 : 0;
    this.lift = still ? up : up > this.lift ? Math.min(1, this.lift + dt / UP_SECONDS) : Math.max(0, this.lift - dt / DOWN_SECONDS);
    if (h.state === 'landing' && this.lift === 0) {
      this.letGo();
      return;
    }
    const eased = up ? this.lift * this.lift * (3 - 2 * this.lift) : this.lift ** 2;
    view.placeCarried(h.x, h.y, still ? 0 : (LIFT * eased) / cam.zoom, h.misfit ? 0.73 : 1, 1);
    this.drawFoot(h);
  }

  /** Where it is on the screen, CSS px, as the overlay puts its corners and its sign: its drawing. */
  onScreen(id: string, at: Point): Box {
    const b = this.deps.view.boundsOf(id);
    const [a, c] = [this.deps.camera.toGlobal({ x: at.x + b.left, y: at.y + b.top }), this.deps.camera.toGlobal({ x: at.x + b.right, y: at.y + b.bottom })];
    return { left: a.x, top: a.y, right: c.x, bottom: c.y };
  }

  private dropFinger(): void {
    this.finger = null;
    if (!this.hand?.dragging) return;
    this.hand.dragging = false;
    this.putDown();
  }

  /** One that stands goes back to its place, still picked out; a new one stays to be tried again. */
  private back(): void {
    const h = this.hand;
    this.putDown();
    if (!h || h.site === null) return;
    const d = this.deps.game.state.decor.placed[h.site];
    if (!d) return this.letGo();
    [h.x, h.y, h.misfit] = [d.x, d.y, null];
    this.lift = 0;
    this.deps.view.carry(null);
    this.deps.view.hide(null);
    this.foot.visible = false;
  }

  private depth(id: string): number {
    const s = this.deps.shapes[id]?.solid;
    return s ? s[3]! - s[1]! : 0;
  }

  /** Its ground goes where the finger is, a little above it, so the hand hides neither. */
  private follow(): void {
    const [f, h] = [this.finger, this.hand];
    if (!f || !h) return;
    const { cam, camera } = this.deps;
    const by = Math.min(1, Math.max(0, f.travelled - TRAVEL) / ABOVE_BY);
    // Near the top of the map the ground comes back to the finger, or its last strip was out of reach.
    const above = Math.min(ABOVE, Math.max(0, f.y - cam.insets.top - 8)) - (this.depth(h.id) / 2) * cam.zoom;
    const p = camera.toLocal({ x: f.x + f.grab.x * (1 - by), y: f.y + f.grab.y * (1 - by) - above * by });
    [h.x, h.y] = [Math.round(p.x), Math.round(p.y)];
    this.judge();
  }

  private judge(): void {
    const h = this.hand!;
    h.misfit = this.deps.game.decorMisfit(h.id, h.x, h.y, h.site);
  }

  /** A finger that rests at the map's edge moves the map under it. */
  private scroll(dt: number, still: boolean): void {
    const f = this.finger;
    if (!f || still) return;
    const { cam } = this.deps;
    const { width, height } = this.deps.screen();
    const [top, bottom] = [cam.insets.top, height - cam.insets.bottom];
    const push = (v: number, from: number, to: number) => (v < from + EDGE.strip ? -Math.min(1, (from + EDGE.strip - v) / EDGE.strip) : v > to - EDGE.strip ? Math.min(1, (v - to + EDGE.strip) / EDGE.strip) : 0);
    const [dx, dy] = [push(f.x, 0, width), push(f.y, top, bottom)];
    if (!dx && !dy) {
      this.edge = 0;
      return;
    }
    this.edge += dt;
    if (this.edge >= EDGE.wait) cam.moveBy((dx * EDGE.speed * dt) / cam.zoom, (dy * EDGE.speed * dt) / cam.zoom);
  }

  /**
   * The nearest free ground to `c` where the whole piece is in view, or else the nearest in the
   * garden, and the view goes there. Null: none near enough to look for.
   */
  private freeNear(id: string, c: Point): Point | null {
    const { cam, camera, game, world } = this.deps;
    const { width, height } = this.deps.screen();
    const b = this.deps.view.boundsOf(id);
    // The search has to end soon where nothing fits: only so many places, the nearest first.
    const search = (left: number, top: number, right: number, bottom: number, step: number) => {
      const spots: Point[] = [];
      for (let y = top - b.top; y <= bottom; y += step) for (let x = left - b.left; x <= right - b.right; x += step) spots.push({ x: Math.round(x), y: Math.round(y) });
      spots.sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y));
      return spots.slice(0, NEAREST).find((p) => game.decorMisfit(id, p.x, p.y) === null) ?? null;
    };
    const [a, z] = [camera.toLocal({ x: 24, y: cam.insets.top + 24 }), camera.toLocal({ x: width - 24, y: height - cam.insets.bottom - 24 })];
    const seen = search(a.x, a.y, z.x, z.y, 40);
    if (seen) return seen;
    const far = search(0, 0, world[0], world[1], 80);
    if (far) cam.zoomAround({ x: far.x, y: far.y + b.top / 2 }, cam.factor);
    return far;
  }

  /** Its solid ground: outlined where it may stand, broken and hatched where not. */
  private drawFoot(h: InHand): void {
    const shown = h.site === null || this.deps.view.carrying;
    this.foot.visible = shown && h.state === 'chosen';
    if (!this.foot.visible) return;
    this.foot.position.set(h.x, h.y);
    const { zoom } = this.deps.cam;
    const key = `${h.id} ${!h.misfit} ${zoom}`;
    if (key === this.drawnFoot) return;
    this.drawnFoot = key;
    const [l, t, r, b] = this.deps.shapes[h.id]!.solid as [number, number, number, number];
    const px = 1 / zoom;
    const g = this.foot.clear();
    if (!h.misfit) {
      g.roundRect(l, t, r - l, b - t, 6 * px).fill({ color: COLOURS.cream, alpha: 0.35 }).stroke({ color: COLOURS.cream, width: 5 * px });
      g.roundRect(l, t, r - l, b - t, 6 * px).stroke({ color: COLOURS.yes, width: 2.4 * px });
      return;
    }
    g.roundRect(l, t, r - l, b - t, 6 * px).fill({ color: COLOURS.cream, alpha: 0.35 }).stroke({ color: COLOURS.cream, width: 5 * px });
    const [w, d] = [r - l, b - t];
    for (let c = 7 * px; c < w + d; c += 7 * px) g.moveTo(l + Math.min(c, w), t + Math.max(0, c - w)).lineTo(l + Math.max(0, c - d), t + Math.min(c, d));
    g.stroke({ color: COLOURS.no, width: 1.2 * px, alpha: 0.7 });
    const corners: [number, number][] = [[l, t], [r, t], [r, b], [l, b]];
    corners.forEach(([x, y], i) => {
      const [u, v] = corners[(i + 1) % 4]!;
      const long = Math.hypot(u - x, v - y);
      for (let s = 0; s < long; s += 9 * px) {
        const e = Math.min(long, s + 5 * px);
        g.moveTo(x + ((u - x) * s) / long, y + ((v - y) * s) / long).lineTo(x + ((u - x) * e) / long, y + ((v - y) * e) / long);
      }
    });
    g.stroke({ color: COLOURS.no, width: 2.4 * px, cap: 'round' });
  }
}
