import type { Container } from 'pixi.js';

/** Width of world shown across a portrait screen; height follows the screen's aspect (D-040). */
const VIEW_WIDTH = 1080;
/** On short/landscape screens, at least this much world height stays visible. */
const VIEW_MIN_HEIGHT = 1920;
/** Compact screens are at most this tall, CSS px (GUI_MVP §§3, 20.1). */
const COMPACT_HEIGHT = 520;
/** The fitted zoom's floor on compact landscape screens: 65 CSS px per 180 world units (§20.1). */
const LANDSCAPE_FIT_FLOOR = 65 / 180;
/**
 * Pinch-zoom range (D-071), as a factor on the fitted zoom (1080 units across a portrait
 * screen). Farthest: twice as much map each way, kids at about half size; nearest: twice.
 */
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2;
/** Pan inertia decay rate per second (higher stops sooner). */
const PAN_FRICTION = 6;
/** World units per second below which a coasting map counts as still. */
const STILL = 5;

interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

/**
 * What of the map is on screen, and the fingers that move it: the fitted zoom and the player's
 * own (D-071), panning with its fling, and pinching. Screen points are CSS px, `now` is ms.
 * What a press means (a tap, a kid, the ground) is the scene's business.
 */
export class MapCamera {
  /** The world point at the screen's top-left. */
  x = 0;
  y = 0;
  /** World → CSS px: the fitted zoom times the player's. */
  zoom = 1;
  /**
   * Screen space covered by DOM overlays (HUD on top, tray at the bottom), in CSS px. The
   * camera may scroll this far past the world edges so nothing stays hidden underneath
   * (Codex review, PR #15).
   */
  insets = { top: 0, bottom: 0 };
  /** The fitted zoom for this screen (`layout`), and the player's zoom on top of it. */
  private fit = 1;
  private zoomFactor = 1;
  /** Screen size the camera was last laid out for, to keep the view centre across resizes. */
  private laidOut = { width: 0, height: 0 };
  private pan: { pointerId: number; lastX: number; lastY: number; vx: number; vy: number; lastT: number } | undefined;
  /**
   * Two fingers on the map (D-071): where each is now, how far apart they started, the zoom
   * then, and the world point under their midpoint then, which stays under it.
   */
  private pinch: { points: Map<number, Point>; startDist: number; startFactor: number; anchor: Point } | undefined;
  private velocity = { x: 0, y: 0 };

  constructor(
    /** What the camera moves: the world's container. */
    private readonly root: Pick<Container, 'scale' | 'position'>,
    /** The screen now, CSS px. */
    private readonly screen: () => Size,
    private readonly world: Size,
  ) {}

  /** The player's zoom on top of the fitted zoom, in [ZOOM_MIN, ZOOM_MAX]. */
  get factor(): number {
    return this.zoomFactor;
  }

  /** Everything about the view that moves a world point on screen. */
  key(): string {
    const { width, height } = this.screen();
    return `${this.x},${this.y},${this.zoom},${width},${height},${this.insets.top},${this.insets.bottom}`;
  }

  /** How much of the screen the GUI overlays cover. */
  setInsets(top: number, bottom: number): void {
    this.insets = { top: Math.max(0, top), bottom: Math.max(0, bottom) };
    this.apply();
  }

  /** World (x, y) at the centre of the screen (clamped to the world). */
  centerOn(x: number, y: number): void {
    const { width, height } = this.screen();
    this.x = x - width / this.zoom / 2;
    this.y = y - height / this.zoom / 2;
    this.apply();
  }

  /**
   * Fits the zoom to the screen: 1080 world units across a portrait screen; short or landscape
   * screens zoom out so at least 1920 units of height stay visible. The view centre stays.
   */
  layout(): void {
    const { width, height } = this.screen();
    // The centre must come from the *previous* viewport: the screen already has the new size
    // (Codex review, PR #11). The first layout has no previous viewport, so centre is moot.
    const centre = {
      x: this.x + this.laidOut.width / this.zoom / 2,
      y: this.y + this.laidOut.height / this.zoom / 2,
    };
    this.laidOut = { width, height };
    this.fit = Math.min(width / VIEW_WIDTH, height / VIEW_MIN_HEIGHT);
    // A compact landscape screen would draw kids too small to read: the fitted zoom keeps a
    // 180-unit kid canvas at 65 CSS px (about 55 px of kid) at 1× (GUI_MVP §20.1).
    if (width > height && height <= COMPACT_HEIGHT) this.fit = Math.max(this.fit, LANDSCAPE_FIT_FLOOR);
    this.zoom = this.fit * this.zoomFactor;
    this.centerOn(centre.x, centre.y);
  }

  /** Height of the play band, between the HUD and the navigation, in world units. */
  get bandHeight(): number {
    return (this.screen().height - this.insets.top - this.insets.bottom) / this.zoom;
  }

  /** The world point at the centre of the play band (§19.1). */
  bandCentre(): Point {
    const { width, height } = this.screen();
    const sy = this.insets.top + (height - this.insets.top - this.insets.bottom) / 2;
    return { x: this.x + width / 2 / this.zoom, y: this.y + sy / this.zoom };
  }

  /** Zooms to `factor` (clamped) with world point `at` at the play band's centre (Map view, §20.1). */
  zoomAround(at: Point, factor: number): void {
    const { width, height } = this.screen();
    this.setFactor(factor);
    this.putUnder(at, { x: width / 2, y: this.insets.top + (height - this.insets.top - this.insets.bottom) / 2 });
  }

  /** Zooms to `factor` (clamped), keeping the world point under screen (sx, sy) where it is. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const anchor = this.under({ x: sx, y: sy });
    this.setFactor(factor);
    this.putUnder(anchor, { x: sx, y: sy });
  }

  /** Moves the view by world units (edge scroll). */
  moveBy(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    this.apply();
  }

  // --- fingers ---------------------------------------------------------------------------

  /** A finger is panning or two are pinching. */
  get gesture(): boolean {
    return !!(this.pan || this.pinch);
  }

  /** The panning finger and where it is, if there is one. */
  get panning(): ({ pointerId: number } & Point) | null {
    return this.pan ? { pointerId: this.pan.pointerId, x: this.pan.lastX, y: this.pan.lastY } : null;
  }

  isPanning(pointerId: number): boolean {
    return this.pan?.pointerId === pointerId;
  }

  /** Two fingers are on the map; with an id, whether that is one of them. */
  isPinching(pointerId?: number): boolean {
    return pointerId === undefined ? !!this.pinch : !!this.pinch?.points.has(pointerId);
  }

  /** The map still coasts from a fling. */
  get coasting(): boolean {
    return Math.hypot(this.velocity.x, this.velocity.y) >= STILL;
  }

  stopCoasting(): void {
    this.velocity = { x: 0, y: 0 };
  }

  /** Drops every finger and the fling: a sheet opened, or the app went away. */
  release(): void {
    this.pan = undefined;
    this.pinch = undefined;
    this.stopCoasting();
  }

  startPan(pointerId: number, at: Point, now: number): void {
    this.stopCoasting();
    this.pan = { pointerId, lastX: at.x, lastY: at.y, vx: 0, vy: 0, lastT: now };
  }

  /** The finger moved, but the map holds still: the press may yet be a tap. */
  holdPan(at: Point, now: number): void {
    if (!this.pan) return;
    this.pan.lastX = at.x;
    this.pan.lastY = at.y;
    this.pan.lastT = now;
  }

  movePan(at: Point, now: number): void {
    const pan = this.pan;
    if (!pan) return;
    const dx = at.x - pan.lastX;
    const dy = at.y - pan.lastY;
    const dt = Math.max(1, now - pan.lastT) / 1000;
    // Smoothed finger velocity in world units per second, for the release fling.
    pan.vx = pan.vx * 0.6 + (-dx / this.zoom / dt) * 0.4;
    pan.vy = pan.vy * 0.6 + (-dy / this.zoom / dt) * 0.4;
    this.holdPan(at, now);
    this.moveBy(-dx / this.zoom, -dy / this.zoom);
  }

  /** The finger is gone and the map stays where it is. */
  dropPan(): void {
    this.pan = undefined;
  }

  /**
   * The finger lifts: the map flings on with its recent velocity, decayed by however long it
   * then rested, so a pause before lifting doesn't fling (Codex review, PR #11). A cancelled
   * touch (`fling` false) never does.
   */
  endPan(fling: boolean, now: number): void {
    if (!this.pan) return;
    const rested = (now - this.pan.lastT) / 1000;
    const keep = fling && rested < 0.1 ? Math.exp(-PAN_FRICTION * 4 * rested) : 0;
    this.velocity = { x: this.pan.vx * keep, y: this.pan.vy * keep };
    this.pan = undefined;
  }

  /** A second finger comes down beside the first: the world point between them stays there. */
  startPinch(first: { id: number } & Point, second: { id: number } & Point): void {
    this.release();
    this.pinch = {
      points: new Map([
        [first.id, { x: first.x, y: first.y }],
        [second.id, { x: second.x, y: second.y }],
      ]),
      startDist: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
      startFactor: this.zoomFactor,
      anchor: this.under({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }),
    };
  }

  /** Both fingers are gone and the map stays where it is. */
  dropPinch(): void {
    this.pinch = undefined;
  }

  /** Spread or pinch zooms; both fingers moving together pan. The anchor stays under the midpoint. */
  movePinch(pointerId: number, at: Point): void {
    const pinch = this.pinch;
    if (!pinch) return;
    pinch.points.set(pointerId, { x: at.x, y: at.y });
    const [a, b] = [...pinch.points.values()] as [Point, Point];
    const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    this.setFactor((pinch.startFactor * dist) / pinch.startDist);
    this.putUnder(pinch.anchor, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }

  /** One finger lifts: with `goOn` the other pans on from where it is, with no fling and never a tap. */
  endPinch(pointerId: number, goOn: boolean, now: number): void {
    const pinch = this.pinch;
    if (!pinch) return;
    this.pinch = undefined;
    pinch.points.delete(pointerId);
    const [rest] = [...pinch.points];
    if (rest && goOn) this.pan = { pointerId: rest[0], lastX: rest[1].x, lastY: rest[1].y, vx: 0, vy: 0, lastT: now };
  }

  /** The fling, one frame of `dt` seconds, unless a finger holds the map. */
  coast(dt: number): void {
    if (this.pan || !(this.velocity.x || this.velocity.y)) return;
    this.moveBy(this.velocity.x * dt, this.velocity.y * dt);
    const decay = Math.exp(-PAN_FRICTION * dt);
    this.velocity.x *= decay;
    this.velocity.y *= decay;
    if (!this.coasting) this.stopCoasting();
  }

  // --- internals -------------------------------------------------------------------------

  private setFactor(factor: number): void {
    this.zoomFactor = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, factor));
    this.zoom = this.fit * this.zoomFactor;
  }

  /** The world point under a screen point. */
  private under(p: Point): Point {
    return { x: this.x + p.x / this.zoom, y: this.y + p.y / this.zoom };
  }

  /** Moves the view so that world point `at` is under screen point `p`. */
  private putUnder(at: Point, p: Point): void {
    this.x = at.x - p.x / this.zoom;
    this.y = at.y - p.y / this.zoom;
    this.apply();
  }

  /** Keeps the view inside the world (centred if the world is smaller than the view). */
  private apply(): void {
    const { width, height } = this.screen();
    const z = this.zoom;
    const vw = width / z;
    const vh = height / z;
    const { width: W, height: H } = this.world;
    this.x = vw >= W ? (W - vw) / 2 : Math.min(W - vw, Math.max(0, this.x));
    // Vertically, the usable view is between the overlays: let the world's top edge reach
    // the HUD's bottom and its bottom edge reach the tray's top.
    const minY = -this.insets.top / z;
    const maxY = H - vh + this.insets.bottom / z;
    this.y = maxY <= minY ? (minY + maxY) / 2 : Math.min(maxY, Math.max(minY, this.y));
    this.root.scale.set(z);
    this.root.position.set(-this.x * z, -this.y * z);
  }
}
