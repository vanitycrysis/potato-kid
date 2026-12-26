// One place a held kid can be let go into, a plot or a field (docs/archive/GUI_MVP.md §13.1, Codex's
// design; it began as Send home's, D-048): a fixed rectangle, armed only by a continuous dwell of the raw pointer while the
// camera holds still. Pure, so its rules are unit-tested.

export type HomeState = 'hidden' | 'shown' | 'waiting' | 'ready';

export interface HomeSpec {
  /** [left, top, right, bottom] relative to the place's world ground point. */
  rectRelativeWorld: [number, number, number, number];
  dwellMs: number;
}

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export class HomeTarget {
  readonly rect: Rect;
  private since: number | null = null;
  private current: HomeState = 'hidden';

  constructor(
    ground: { x: number; y: number },
    private readonly spec: HomeSpec,
  ) {
    const [l, t, r, b] = spec.rectRelativeWorld;
    this.rect = { minX: ground.x + l, minY: ground.y + t, maxX: ground.x + r, maxY: ground.y + b };
  }

  get state(): HomeState {
    return this.current;
  }

  /** All four edges count as inside (inclusive), as the spec requires. */
  contains(p: { x: number; y: number }): boolean {
    const r = this.rect;
    return p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY;
  }

  /**
   * One frame. `now` is foreground time in ms (it must not advance while the app is
   * hidden). `eligible`: a kid is held and the whole target is usable on screen.
   * `cameraMoved`: the view moved since the last frame, which restarts the dwell, so a
   * target that scrolls under a still finger never arms by itself.
   */
  update(now: number, eligible: boolean, point: { x: number; y: number } | null, cameraMoved: boolean): HomeState {
    if (!eligible || !point) {
      this.since = null;
      return (this.current = eligible ? 'shown' : 'hidden');
    }
    if (!this.contains(point)) {
      this.since = null;
      return (this.current = 'shown');
    }
    if (this.since === null || cameraMoved) this.since = now;
    return (this.current = now - this.since >= this.spec.dwellMs ? 'ready' : 'waiting');
  }

  /** Release check, re-evaluated at pointerup with the release point (§13.1). */
  releases(now: number, eligible: boolean, point: { x: number; y: number }): boolean {
    return eligible && this.since !== null && this.contains(point) && now - this.since >= this.spec.dwellMs;
  }

  /**
   * A pointer move, between frames: leaving the target ends the dwell at once, so leaving
   * and coming back before the next frame can't keep an old armed timer (Codex review,
   * PR #50). Only a frame starts a new dwell.
   */
  move(point: { x: number; y: number }): void {
    if (!this.contains(point)) {
      this.since = null;
      if (this.current !== 'hidden') this.current = 'shown';
    }
  }

  /** The view moved: the dwell starts over (the target may have slid under the finger). */
  restartDwell(): void {
    this.since = null;
  }

  /** Cancel, eligibility loss, lifecycle: the dwell starts over. */
  reset(): void {
    this.since = null;
    this.current = 'hidden';
  }
}
