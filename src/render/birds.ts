// Applebrook's robins (D-128): one at the bird bath, two in the grass, one in the birdhouse. Astra
// drew them and their motion (`robin/`); this decides what each does now. They come in from past
// the screen's edge, stay a while, and are off again when a kid comes near, so none ever stands in
// front of a face. Pure: `birdsView.ts` draws them.

import { ease, flight, robin, seconds, type RobinScene } from './robin/motion';
import type { RobinPose } from './robin/robin';

export interface View {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Spot {
  x: number;
  y: number;
}
export type Bird = RobinPose & { k: number };

/** Where in `flight` a robin's feet are down, and where it stands still again. */
const DOWN = 1.34;
const SETTLED = 2.56;
/** Where it starts on its way off: at rest, and, startled, crouching for the jump. */
const REST = 1.68;
const STARTLED = 2.46;
/** It has left the ground. */
const LAUNCHED = 2.64;
/** Before this it has not come into the drawn approach; after `GONE`, it has left the drawn way off. */
const COMING = 0.16;
const GONE = LAUNCHED + 1.09;
/** How fast it flies beyond them, in world units a second: as fast as it does at their ends. */
const IN_SPEED = (265 * 1.62) / 1.1;
const OUT_SPEED = 366 / 1.09;
/** Where the approach comes from, and where it ends, from the bath. */
const FROM = 333;
const EDGE = { x: 68, y: -171 };
/** Beyond the screen's edge it is out of sight. */
const PAST = 90;

/** A kid this near sends it off, and this near keeps it away. */
const SHY = { x: 150, up: 210, down: 130 };
const CLEAR = 1.7;

/** Seconds away, and seconds the birdhouse's stays inside: unequal, so nothing repeats in step. */
const AWAY = [9, 14, 11, 17] as const;
const INSIDE = [5, 9, 6.5, 12] as const;
/** The birdhouse's robin is wholly inside at the start of its loop. */
const HIDDEN = 0;

type State = { name: 'there'; t: number } | { name: 'in'; t: number } | { name: 'out'; t: number; at: Spot; right: boolean } | { name: 'away'; left: number };

/** One robin that comes and goes: at the bath, or one of the two in the grass. */
export class Visitor {
  private state: State = { name: 'away', left: 0 };
  private round = 0;
  private started = false;

  constructor(
    private readonly scene: 'birds-bath' | 'birds-grass',
    readonly place: Spot,
    private readonly i = 0,
    /** Loops it stays before it is off again by itself; 0: until a kid comes. */
    private readonly stays = 0,
  ) {}

  /** It isn't there yet: it comes flying, even with everybody watching. */
  come(): this {
    this.started = true;
    return this;
  }

  /** Where it stands at the start of its loop, and how it faces. */
  get home(): RobinPose {
    return robin(this.scene, 0, this.i);
  }

  /** Test hook: what it does now. */
  get doing(): State['name'] {
    return this.state.name;
  }

  /** One frame: what it shows now, or null while it is away. `still`: no wind, so it only stands there, or is gone. */
  update(dt: number, view: View, kids: readonly Spot[], still: boolean): Bird | null {
    const near = (k: number) => kids.some((q) => Math.abs(q.x - this.place.x - (this.scene === 'birds-grass' ? this.home.x : 0)) < SHY.x * k && q.y - this.place.y < SHY.down * k && this.place.y - q.y < SHY.up * k);
    if (still) {
      this.started = false;
      return near(1) ? null : robin(this.scene, 0, this.i);
    }
    if (!this.started) {
      this.started = true;
      this.state = near(CLEAR) ? { name: 'away', left: AWAY[0] } : { name: 'there', t: 0 };
    }
    const s = this.state;
    if (s.name === 'away') {
      s.left -= dt;
      if (s.left > 0 || near(CLEAR)) return null;
      // From past the screen's edge, or, where nobody looks, simply there.
      this.state = this.looked(view) ? { name: 'in', t: COMING - this.lead(view) } : { name: 'there', t: 0 };
      return null;
    }
    if (s.name === 'there') {
      s.t += dt;
      const bird = robin(this.scene, s.t, this.i);
      const over = this.stays > 0 && s.t >= this.stays * seconds[this.scene];
      if (!over && !near(1)) return bird;
      const right = !!bird.flip;
      // Off by itself it leaves from where it stands; startled, from where it is.
      this.state = over ? { name: 'out', t: REST, at: { x: this.home.x, y: this.home.y }, right: !!this.home.flip } : { name: 'out', t: STARTLED, at: { x: bird.x, y: bird.y }, right };
      return over ? this.out(this.state as Extract<State, { name: 'out' }>, view) : bird;
    }
    if (s.name === 'in') {
      s.t += dt;
      // Someone is there by the time it is down: straight off again.
      if (s.t >= DOWN + 0.3 && near(1)) {
        this.state = { name: 'out', t: STARTLED, at: { x: this.home.x, y: this.home.y }, right: !!this.home.flip };
        return this.out(this.state as Extract<State, { name: 'out' }>, view);
      }
      if (s.t >= SETTLED) {
        this.state = { name: 'there', t: s.t - SETTLED };
        return robin(this.scene, s.t - SETTLED, this.i);
      }
      return this.flown(arriving(s.t), { x: this.home.x, y: this.home.y }, !!this.home.flip);
    }
    s.t += dt;
    return this.out(s, view);
  }

  private out(s: Extract<State, { name: 'out' }>, view: View): Bird | null {
    const bird = this.flown(leaving(s.t), s.at, s.right);
    const x = this.place.x + bird.x;
    if (s.t > LAUNCHED && (x < view.left - PAST || x > view.right + PAST || !this.looked(view))) {
      this.state = { name: 'away', left: AWAY[(this.round++ + this.i * 2) % AWAY.length]! };
      return null;
    }
    return bird;
  }

  /** Its size beside the bath's robin, whose flights the drawn ones are: the way and the speed go with it. */
  private get size(): number {
    return (this.home.k as number) / (robin('birds-bath', 0).k as number);
  }

  /** The flight of the bath's robin, to and from `at`, mirrored for one that faces right. */
  private flown(p: RobinPose, at: Spot, right: boolean): Bird {
    const k = this.home.k as number;
    const s = this.size;
    return { ...p, k, flip: right, x: at.x + (right ? -1 : 1) * (p.x - EDGE.x) * s, y: at.y + (p.y - EDGE.y) * s };
  }

  /** Seconds it takes from past the screen's edge to where the drawn approach begins. */
  private lead(view: View): number {
    const right = !!this.home.flip;
    const start = this.place.x + this.home.x + (right ? -1 : 1) * (FROM - EDGE.x) * this.size;
    const way = right ? start - (view.left - PAST) : view.right + PAST - start;
    return Math.max(0, way / (IN_SPEED * this.size));
  }

  /** Whether its place is on the screen, or nearly. */
  private looked(view: View): boolean {
    const { x, y } = this.place;
    return x > view.left - 200 && x < view.right + 200 && y > view.top - 60 && y - 330 < view.bottom;
  }
}

/** The robin in the birdhouse: it looks out, comes out to its perch and goes back in, then stays inside a while. */
export class Lodger {
  private t = HIDDEN;
  private wait = 1.5;
  private round = 0;

  constructor(readonly place: Spot) {}

  update(dt: number, still: boolean): Bird | null {
    if (still) return null;
    if (this.wait > 0) {
      this.wait -= dt;
      return null;
    }
    this.t += dt;
    if (this.t < seconds['birds-house']) return robin('birds-house', this.t);
    this.t = HIDDEN;
    this.wait = INSIDE[this.round++ % INSIDE.length]!;
    return null;
  }
}

/** Coming in, `t` seconds into `flight`: before it, straight on from further off. */
export function arriving(t: number): RobinPose {
  const p = flight(t, false);
  return t < COMING ? { ...p, x: p.x + IN_SPEED * (COMING - t) } : p;
}

/** Going, `t` seconds into `flight`: after it, straight on, rising less and less. */
export function leaving(t: number): RobinPose {
  const p = flight(t, true);
  const on = t - GONE;
  return on > 0 ? { ...p, x: p.x - OUT_SPEED * on, y: p.y - 30 * ease(on / 2) } : p;
}

export type { RobinScene };
