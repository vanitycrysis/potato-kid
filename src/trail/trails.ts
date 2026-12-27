import type { KidId } from '../content/types';
import { pairKey } from '../content/validate';
import type { SimContext } from '../sim/context';
import { heartsFor } from '../sim/friendship';
import type { Command, GameEvent, RejectReason } from '../sim/game';
import type { Clue } from '../sim/wishes';
import { Battle, TICK, type BattleEvent, type Member, type Pair } from './battle';
import type { Find, TrailDef } from './types';

// The friends out on the trail (D-131, D-137): they walk from stop to stop by themselves, here, unseen
// or while the game is closed, and what they find waits in their bag for as long as it takes. A friend
// is a kind from the Dex: no kid leaves the garden, and nothing is ever lost.

export interface Bag {
  food: Record<string, number>;
  materials: number;
  clues: number;
  seeds: number;
  pieces: string[];
  /** Who follows them home, the first to come first (D-138). */
  kids: KidId[];
}

export interface TrailState {
  /** Who walks, from the back to the front; nobody before the player has chosen. */
  team: KidId[];
  /** What the two who move together would make; null: no two do. */
  pair: KidId | null;
  /** Stops done for the first time, from the first on. */
  done: number;
  stop: number;
  leg: 'walk' | 'fight' | 'nap';
  /** Ticks into it, and the part of a tick over. */
  ticks: number;
  spare: number;
  /** Tries at this stop without luck, in a row. */
  tries: number;
  /** For the fight that is on: its friends' hearts as it began, and what the player tapped when. */
  hearts: number[];
  taps: [tick: number, friend: number][];
  /** Stops done again, and how often the lucky seed's was. */
  again: number;
  lucky: number;
  /** Stops done together, for the friends' hearts. */
  walked: number;
  bag: Bag;
  /** Lucky seeds brought home, for the next plots. */
  seeds: number;
}

export type TrailEvent =
  | BattleEvent
  | { type: 'arrived'; stop: number }
  /** `finds`: what went into the bag; `first`: the stop's own find, not what it gives again. */
  | { type: 'stopDone'; stop: number; first: boolean; finds: Find[] }
  | { type: 'napping'; stop: number; next: number };

export type TrailCommand = Extract<Command, { type: 'trail' }>;

export const emptyBag = (): Bag => ({ food: {}, materials: 0, clues: 0, seeds: 0, pieces: [], kids: [] });
export const noTrail = (): TrailState => ({ team: [], pair: null, done: 0, stop: 0, leg: 'walk', ticks: 0, spare: 0, tries: 0, hearts: [], taps: [], again: 0, lucky: 0, walked: 0, bag: emptyBag(), seeds: 0 });

export const bagEmpty = (b: Bag): boolean => !b.materials && !b.clues && !b.seeds && !b.pieces.length && !b.kids.length && !Object.values(b.food).some((n) => n > 0);

const TEAM = 4;
/** How long they take to get up from a nap, in seconds. */
export const WAKE = 0.5;

export class Trails {
  /** The fight that is on. */
  battle: Battle | null = null;
  private readonly results: ReadonlyMap<string, KidId>;
  private readonly tiers: ReadonlyMap<KidId, number>;
  private queued: number[] = [];

  constructor(
    private readonly ctx: SimContext,
    readonly def: TrailDef,
    private readonly game: {
      /** One more clue, or null when there is none to give. */
      giveClue: () => Clue | null;
      /** A decoration for the player, put away. */
      give: (decoration: string) => void;
      /** A kid comes home, if there is room for it. */
      bring: (kind: KidId, events: GameEvent[]) => boolean;
      /** A kind has walked with the friends for a while. */
      closer: (kind: KidId, events: GameEvent[]) => void;
      /** They did their first stop of the time the player was away. */
      walkedAway: () => void;
    },
  ) {
    this.results = new Map(ctx.content.recipes.map((r) => [pairKey(r.a, r.b), r.result]));
    this.tiers = new Map(ctx.content.kids.map((k) => [k.id, k.tier]));
  }

  private get state(): TrailState {
    return this.ctx.state.trail;
  }

  /** The trail as it stands: to read, not to change. */
  get now(): Readonly<TrailState> {
    return this.state;
  }

  /** The kinds the player has met who can walk here. */
  get known(): KidId[] {
    return Object.keys(this.def.friends).filter((k) => this.ctx.state.discoveredKids.includes(k));
  }

  /** The trail is there once four who can walk it are known. */
  get open(): boolean {
    return this.known.length >= TEAM;
  }

  hearts(kind: KidId): number {
    return heartsFor(this.ctx.state.friendship[kind]?.points ?? 0, this.ctx.content.balance.friendship);
  }

  /** The pairs of a team whose recipe the player has found, in its order. */
  pairs(team: readonly KidId[]): Pair[] {
    return team.flatMap((a, i) =>
      team.slice(i + 1).flatMap((b): Pair[] => {
        const key = pairKey(a, b);
        const result = this.results.get(key);
        return result && this.def.moves[result] && this.ctx.state.discoveredRecipes.includes(key) ? [{ who: [a, b], result }] : [];
      }),
    );
  }

  /** A loaded save: somebody the trail no longer has stays at home, and a fight goes on where it was. */
  settle(): void {
    const s = this.state;
    if (s.team.length !== TEAM || s.team.some((k) => !this.def.friends[k]) || s.stop >= this.def.stops.length) {
      Object.assign(s, { team: [], pair: null, stop: 0, leg: 'walk', ticks: 0, tries: 0, hearts: [], taps: [] });
      return;
    }
    if (s.leg !== 'fight') return;
    const battle = this.begin();
    while (battle.ticks < s.ticks && !battle.over) battle.step(this.tapsAt(battle.ticks + 1));
    // As it ended, it would have been done with: only other rules can bring this about.
    if (battle.over) this.leg('walk');
    else this.battle = battle;
  }

  private tapsAt(tick: number): number[] {
    return this.state.taps.filter(([t]) => t === tick).map(([, friend]) => friend);
  }

  apply(c: TrailCommand, events: GameEvent[]): void {
    const s = this.state;
    const reject = (reason: RejectReason): void => void events.push({ type: 'rejected', command: c.type, reason });
    if (c.act === 'trick') {
      if (!this.battle?.ready(c.friend)) return reject('notReady');
      if (!this.queued.includes(c.friend)) this.queued.push(c.friend);
      return;
    }
    if (c.act === 'again') {
      // They get up at once, and no later than they would have by themselves (Codex review, #179).
      if (s.leg === 'nap') s.ticks = Math.max(s.ticks, Math.round((this.def.rules.nap - WAKE) / TICK));
      return;
    }
    if (c.act === 'take') {
      if (bagEmpty(s.bag)) return reject('gone');
      return this.take(events);
    }
    if (c.act !== 'walk') return;
    const { team } = c;
    if (team.length !== TEAM || new Set(team).size !== TEAM || !team.every((k) => this.known.includes(k))) return reject('invalid');
    const pairs = this.pairs(team);
    const same = team.every((k, i) => s.team[i] === k);
    s.pair = (pairs.find((p) => p.result === c.pair) ?? pairs[0])?.result ?? null;
    s.team = [...team];
    // Others try at once where the last ones got to; the same four go on, with the pair now chosen.
    if (!same || s.leg === 'fight') {
      if (!same) Object.assign(s, { stop: s.done < this.def.stops.length ? s.done : 0, tries: 0 });
      this.leg('walk');
    }
  }

  /** The bag goes home: once, whatever is found meanwhile stays for the next time. */
  private take(events: GameEvent[]): void {
    const { state } = this.ctx;
    const { bag } = this.state;
    // The kids first: with a full garden they stay in the bag, and nothing is lost.
    const home: KidId[] = [];
    while (bag.kids.length && this.game.bring(bag.kids[0]!, events)) home.push(bag.kids.shift()!);
    if (!home.length && bagEmpty({ ...bag, kids: [] })) return void events.push({ type: 'rejected', command: 'trail', reason: 'full' });
    this.state.bag = { ...emptyBag(), kids: bag.kids };
    bag.kids = home;
    const clues: Clue[] = [];
    for (let i = 0; i < bag.clues; i++) {
      const clue = this.game.giveClue();
      // With no clue left to give, a bite.
      if (clue) clues.push(structuredClone(clue));
      else bag.food.apple = (bag.food.apple ?? 0) + 1;
    }
    for (const [food, n] of Object.entries(bag.food)) state.pantry[food] = (state.pantry[food] ?? 0) + n;
    state.materials += bag.materials;
    this.state.seeds += bag.seeds;
    for (const piece of bag.pieces) this.game.give(piece);
    events.push({ type: 'bagTaken', bag, clues });
  }

  /** One step of the game, watched or not. */
  step(dt: number, events: GameEvent[]): void {
    const s = this.state;
    if (!s.team.length) return;
    s.spare += dt;
    const out: TrailEvent[] = [];
    const met: GameEvent[] = [];
    while (s.spare >= TICK - 1e-6) {
      s.spare = Math.max(0, s.spare - TICK);
      this.tick(out, met);
    }
    if (out.length) events.push({ type: 'trail', events: out });
    events.push(...met);
  }

  private tick(out: TrailEvent[], events: GameEvent[]): void {
    const s = this.state;
    const { rules } = this.def;
    s.ticks++;
    if (s.leg !== 'fight') {
      if (s.ticks < Math.round((s.leg === 'walk' ? rules.walk : rules.nap) / TICK)) return;
      this.leg('fight');
      this.battle = this.begin();
      out.push({ type: 'arrived', stop: s.stop });
      return;
    }
    const battle = (this.battle ??= this.begin());
    const taps = this.queued.filter((i) => battle.ready(i));
    this.queued = [];
    for (const i of taps) s.taps.push([battle.ticks + 1, i]);
    out.push(...battle.step(taps));
    if (battle.over) out.push(this.ended(battle.over === 'won', events));
  }

  private leg(leg: TrailState['leg']): void {
    Object.assign(this.state, { leg, ticks: 0, taps: [], hearts: leg === 'fight' ? this.state.team.map((k) => this.hearts(k)) : [] });
    this.battle = null;
    this.queued = [];
  }

  /** The team's hearts, in its order. */
  private strength(): string {
    return this.state.team.map((k) => this.hearts(k)).join();
  }

  private begin(stop = this.state.stop, hearts = this.state.hearts): Battle {
    const { team, pair } = this.state;
    const members = team.map((kind, i): Member => ({ kind, hearts: hearts[i] ?? 0, tier: this.tiers.get(kind) ?? 1 }));
    return new Battle(this.def, members, stop, this.pairs(team).find((p) => p.result === pair) ?? null);
  }

  /** A fight is over: what comes of it, and the leg after it. */
  private ended(won: boolean, events: GameEvent[]): TrailEvent {
    const s = this.state;
    const { stop } = s;
    const last = this.def.stops.length - 1;
    if (won) {
      const first = !this.found(stop);
      const finds = first ? [this.def.stops[stop]!.find] : this.foundAgain(stop);
      s.done = Math.max(s.done, stop + 1);
      for (const f of finds) this.pack(f);
      Object.assign(s, { stop: stop === last ? 0 : stop + 1, tries: 0 });
      this.leg('walk');
      if (++s.walked % this.def.rules.closer === 0) for (const k of s.team) this.game.closer(k, events);
      return { type: 'stopDone', stop, first, finds };
    }
    s.tries++;
    if (s.tries >= this.def.rules.tries) Object.assign(s, { stop: 0, tries: 0 });
    this.leg('nap');
    return { type: 'napping', stop, next: s.stop };
  }

  /** What a stop gives when it was done before: always one small thing (D-138). */
  private foundAgain(stop: number): Find[] {
    const s = this.state;
    const { bite, materials, kid, waiting, seed, foods } = this.def.rules.again;
    s.again++;
    const who = s.again % kid === 0 && s.bag.kids.length < waiting ? this.follower(s.again / kid) : null;
    const finds: Find[] = [who ? { kid: who } : s.again % bite === 0 ? { food: foods[(s.again / bite - 1) % foods.length]! } : { materials }];
    if ('seed' in this.def.stops[stop]!.find && ++s.lucky % seed === 0) finds.push({ seed: true });
    return finds;
  }

  /** Whether a stop's own find was found. A decoration the player hasn't got lies there still: some came to the lane later (D-138). */
  found(stop: number): boolean {
    const { done, bag } = this.state;
    const { find } = this.def.stops[stop]!;
    return stop < done && (!('piece' in find) || bag.pieces.includes(find.piece) || (this.ctx.state.decor.owned[find.piece] ?? 0) > 0);
  }

  /** The `nth` kid to follow them home: a low one the player knows, no guest of the weather. The same here and away. */
  private follower(nth: number): KidId | null {
    const { content, state } = this.ctx;
    const able = (tier: (t: number) => boolean) =>
      content.kids.filter((k) => tier(k.tier) && !k.special && !k.rare && !content.balance.weatherKids.kinds[k.id] && state.discoveredKids.includes(k.id));
    const higher = nth % 4 === 0 ? able((t) => t > 1 && t <= this.def.rules.again.tier) : [];
    const from = higher.length ? higher : able((t) => t === 1);
    return from[(nth * 7) % (from.length || 1)]?.id ?? null;
  }

  private pack(f: Find): void {
    const { bag } = this.state;
    if ('food' in f) bag.food[f.food] = (bag.food[f.food] ?? 0) + 1;
    else if ('materials' in f) bag.materials += f.materials;
    else if ('clue' in f) bag.clues++;
    else if ('seed' in f) bag.seeds++;
    else if ('kid' in f) bag.kids.push(f.kid);
    else bag.pieces.push(f.piece);
  }

  /**
   * Time away, exactly as it would have gone: the fight that is on to its end, then each stop as it
   * goes without the player, played once and remembered.
   */
  advance(seconds: number): void {
    const s = this.state;
    if (!s.team.length) return;
    const { walked } = s;
    let left = Math.round((s.spare + seconds) / TICK - 0.5 + 1e-6);
    s.spare = Math.max(0, s.spare + seconds - left * TICK);
    const { rules } = this.def;
    const known = new Map<number, { won: boolean; ticks: number }>();
    while (left > 0) {
      if (s.leg === 'fight' && (this.battle?.ticks ?? 0) > 0) {
        this.tick([], []);
        left--;
        if (s.walked !== walked) this.game.walkedAway();
        continue;
      }
      if (s.leg !== 'fight') {
        const need = Math.round((s.leg === 'walk' ? rules.walk : rules.nap) / TICK) - s.ticks;
        if (left < need) {
          s.ticks += left;
          break;
        }
        left -= need;
        this.leg('fight');
        // One that is known, and over in the time left, needs no setting up.
        if ((known.get(s.stop)?.ticks ?? Infinity) > left) this.battle = this.begin();
        continue;
      }
      let outcome = known.get(s.stop);
      if (!outcome) {
        const b = this.begin();
        while (!b.over) b.step();
        known.set(s.stop, (outcome = { won: b.over === 'won', ticks: b.ticks }));
      }
      if (left < outcome.ticks) {
        for (; left > 0; left--) this.tick([], []);
        break;
      }
      left -= outcome.ticks;
      const strong = (s.walked + 1) % rules.closer === 0 || s.walked === walked ? this.strength() : null;
      this.ended(outcome.won, []);
      if (outcome.won && s.walked === walked + 1) this.game.walkedAway();
      // A new heart makes a friend stronger: what was played before holds no longer.
      if (strong !== null && this.strength() !== strong) known.clear();
    }
  }
}
