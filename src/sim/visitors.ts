import { takeGround, type SimContext } from './context';
import { blocks } from './decor';
import type { Clue } from './wishes';
import type { Command, GameEvent, RejectReason } from './game';
import type { Rng } from './rng';
import type { Obstacle, Point, Site } from './world';

// Visitors (D-130, ROADMAP step 4): now and then somebody calls at the flower arch, one at a time,
// with a small trade, a favour to ask or a letter. Nobody leaves unanswered: an offer waits as long
// as it takes, and sending a guest on costs nothing.

/** What a guest is here for. */
export type Business =
  /** Bites of a food from the pantry, for its gift. */
  | { kind: 'bites'; food: string; count: number }
  /** Materials, for its gift: so many seconds of the garden's income, and never fewer than `least`. */
  | { kind: 'materials'; least: number; seconds: number }
  /** A kid put on one of these decorations. */
  | { kind: 'seat'; decorations: string[] }
  /** A kid fed this. */
  | { kind: 'feed'; food: string }
  /** To see a granted wish, for a clue. */
  | { kind: 'letter' };

export interface Guest {
  who: string;
  /** The player has seen what it asks: from then on a favour counts. */
  asked: boolean;
  /** What a trade costs, fixed as it comes: bites or Materials; else 0. */
  price: number;
  /** Which of the spots it stands on. */
  spot: number;
  /** Which of its lines it says, two bits apart for each beat, chosen as it comes. */
  lines: number;
  /** Seconds until it walks on, once its business is done; null: it waits. */
  left: number | null;
}

export interface VisitorState {
  here: Guest | null;
  /** Seconds until somebody may come; it stands while a guest is here. */
  wait: number;
  /** Who came since everybody last had a turn. */
  round: string[];
  last: string | null;
  /** Wishes granted when the last letter came. */
  read: number;
}

export interface VisitorOptions {
  /** Where a guest may stand, best first. */
  spots: readonly Point[];
  /** Its ground about its feet: left, top, right, bottom. */
  solid: readonly [number, number, number, number];
}

export type VisitorCommand = Extract<Command, { type: 'visitor' }>;

export const noVisitors = (firstSeconds: number): VisitorState => ({ here: null, wait: firstSeconds, round: [], last: null, read: 0 });

export class Visitors {
  constructor(
    private readonly ctx: SimContext,
    private readonly options: VisitorOptions,
    private readonly sites: readonly Site[],
    /** Its own stream, so visits never shift another roll. */
    private readonly rng: Rng,
    private readonly game: {
      /** Materials a second. */
      income: () => number;
      /** Whether there is a clue to give, and one more of them. */
      hasClue: () => boolean;
      giveClue: () => Clue | null;
      /** A decoration for the player, put away. */
      give: (decoration: string) => void;
    },
  ) {}

  private get state(): VisitorState {
    return this.ctx.state.visitors;
  }

  private get guests(): Record<string, { business: Business; gift: string | null }> {
    return this.ctx.content.balance.visitors.guests;
  }

  /** A loaded save: a guest the game no longer has is gone, and one that is here has its ground. */
  settle(): void {
    const s = this.state;
    if (s.here && !this.guests[s.here.who]) s.here = null;
    if (!s.here) return;
    if (!this.options.spots[s.here.spot]) s.here.spot = 0;
    this.settleOn(s.here.spot);
  }

  /** One step, after everything else in it: a favour done in `events` counts, then time passes. */
  step(dt: number, events: GameEvent[]): void {
    const { here } = this.state;
    if (here) this.keepGround(here.spot);
    if (here?.asked && here.left === null) {
      const { business } = this.guests[here.who]!;
      const did = events.some(
        (e) =>
          (business.kind === 'feed' && e.type === 'fed' && e.food === business.food) ||
          (business.kind === 'seat' && e.type === 'visited' && business.decorations.includes(this.sites[e.site]?.id ?? '')),
      );
      if (did) this.finish(here, events);
    }
    this.advance(dt, events);
  }

  /**
   * Time passes, here or away. However long, one guest at most comes and waits. `income`: materials a
   * second, `at` seconds into this time: a price is that of the moment its guest came (Codex review).
   */
  advance(dt: number, events: GameEvent[], income: (at: number) => number = this.game.income): void {
    const s = this.state;
    let left = dt;
    if (s.here) {
      if (s.here.left === null) return;
      if (left < s.here.left) {
        s.here.left -= left;
        return;
      }
      left -= s.here.left;
      this.leave(s.here, events);
    }
    // They hear of the garden with its first recipe.
    if (this.ctx.state.discoveredRecipes.length === 0) return;
    const at = dt - left + s.wait;
    s.wait = Math.max(0, s.wait - left);
    if (s.wait <= 1e-6) this.arrive(events, income(Math.min(dt, at)));
  }

  apply(c: VisitorCommand, events: GameEvent[]): void {
    const { here } = this.state;
    const { state } = this.ctx;
    const reject = (reason: RejectReason): void => void events.push({ type: 'rejected', command: c.type, reason });
    if (!here || here.who !== c.who || here.left !== null) return reject('gone');
    const { business } = this.guests[here.who]!;
    if (c.act === 'ask') {
      here.asked = true;
      return;
    }
    if (c.act === 'pass') return this.finish(here, events, true);
    if (business.kind === 'bites') {
      if ((state.pantry[business.food] ?? 0) < here.price) return reject('noFood');
      state.pantry[business.food] = state.pantry[business.food]! - here.price;
    } else if (business.kind === 'materials') {
      if (state.materials < here.price) return reject('cost');
      state.materials -= here.price;
    } else if (business.kind !== 'letter') return reject('invalid');
    else if (!this.game.hasClue()) return reject('notReady');
    this.finish(here, events);
  }

  private arrive(events: GameEvent[], income: number): void {
    const s = this.state;
    const can = Object.keys(this.guests).filter((who) => this.suits(this.guests[who]!.business));
    let next = can.filter((who) => !s.round.includes(who));
    if (!next.length) {
      // Everybody who can come has been: a new round, begun by somebody else if there is anybody.
      s.round = [];
      next = can.filter((who) => who !== s.last || can.length === 1);
    }
    // Nobody has a reason to come now: whoever does next comes at once.
    if (!next.length) return;
    const who = next[this.rng.int(0, next.length - 1)]!;
    const { business } = this.guests[who]!;
    const price = business.kind === 'bites' ? business.count : business.kind === 'materials' ? Math.max(business.least, Math.round((income * business.seconds) / 10) * 10) : 0;
    s.here = { who, asked: false, price, spot: this.stand(), lines: this.rng.int(0, 15), left: null };
    s.round.push(who);
    s.last = who;
    events.push({ type: 'visitorCame', who });
  }

  /** Whether the player could do business with it, with what the garden has. */
  private suits(business: Business): boolean {
    const { fields, pantry, wishes } = this.ctx.state;
    if (business.kind === 'bites') return fields.length > 0 || (pantry[business.food] ?? 0) >= business.count;
    if (business.kind === 'feed') return fields.length > 0 || (pantry[business.food] ?? 0) >= 1;
    if (business.kind === 'seat') return this.sites.some((s) => business.decorations.includes(s.id) && s.slots.length > 0);
    if (business.kind === 'letter') return wishes.granted > this.state.read && this.game.hasClue();
    return true;
  }

  /**
   * Takes the first spot that is free and in no seat's way, kids stepping aside; with none, it
   * stands at the arch all the same.
   */
  private stand(): number {
    const { obstacles } = this.ctx.state.world;
    for (let spot = 0; spot < this.options.spots.length; spot++) {
      const { box } = this.ground(spot);
      if (obstacles.some((o) => o.box.minX < box.maxX && o.box.maxX > box.minX && o.box.minY < box.maxY && o.box.maxY > box.minY)) continue;
      if (!this.inWay(spot) && takeGround(this.ctx, this.ground(spot))) return spot;
    }
    this.settleOn(0);
    return 0;
  }

  /** On this spot whatever is there; in a seat's way it takes no ground, so kids still get to it (Codex review). */
  private settleOn(spot: number): void {
    if (!this.inWay(spot)) this.ctx.state.world.obstacles.push(this.ground(spot));
  }

  /**
   * Whatever is placed, moved or put away meanwhile: it gives up its ground for a seat's way, and has
   * it again, kids stepping aside, once that is clear (Codex review).
   */
  private keepGround(spot: number): void {
    const { obstacles } = this.ctx.state.world;
    const i = obstacles.findIndex((o) => o.what === 'visitor');
    if (this.inWay(spot)) {
      if (i >= 0) obstacles.splice(i, 1);
    } else if (i < 0) takeGround(this.ctx, this.ground(spot));
  }

  private inWay(spot: number): boolean {
    const mine = this.ground(spot);
    return this.sites.some((s) => blocks(mine, s));
  }

  private ground(spot: number): Obstacle {
    const { x, y } = this.options.spots[spot]!;
    const [l, t, r, b] = this.options.solid;
    return { box: { minX: x + l, minY: y + t, maxX: x + r, maxY: y + b }, what: 'visitor' };
  }

  /** Its business is done, or it was sent on: it says thanks, stays a little and goes. */
  private finish(guest: Guest, events: GameEvent[], passed = false): void {
    const { business, gift } = this.guests[guest.who]!;
    guest.left = this.ctx.content.balance.visitors.staySeconds;
    if (passed) {
      events.push({ type: 'visitorDone', who: guest.who, passed, gift: null, clue: null });
      return;
    }
    const clue = business.kind === 'letter' ? this.game.giveClue() : null;
    if (business.kind === 'letter') this.state.read = this.ctx.state.wishes.granted;
    if (gift) this.game.give(gift);
    events.push({ type: 'visitorDone', who: guest.who, passed, gift, clue: clue && structuredClone(clue) });
  }

  private leave(guest: Guest, events: GameEvent[]): void {
    const { obstacles } = this.ctx.state.world;
    const i = obstacles.findIndex((o) => o.what === 'visitor');
    if (i >= 0) obstacles.splice(i, 1);
    this.state.here = null;
    const { gapSeconds } = this.ctx.content.balance.visitors;
    this.state.wait = gapSeconds[this.rng.int(0, gapSeconds.length - 1)]!;
    events.push({ type: 'visitorLeft', who: guest.who });
  }
}
