import { pairKey } from '../content/validate';
import type { KidId } from '../content/types';
import type { SimContext } from './context';
import type { GameEvent, KidRef } from './game';
import type { Rng } from './rng';
import { visitOf } from './visits';
import type { Site } from './world';

// Wishes (D-130, ROADMAP step 1): now and then a kid on the map wants something small. Granting it
// gives a clue to a recipe the player hasn't found. Nothing is ever lost by not granting one.

/** What a kid wishes for: always something the player can do with what they have. */
export type Want =
  /** A bite of its favourite food. */
  | { kind: 'food'; food: string }
  /** To be put on this decoration (`Site.id`). */
  | { kind: 'seat'; site: string }
  /** To sit on a decoration beside a kid of this type. */
  | { kind: 'friend'; type: KidId }
  | { kind: 'name' }
  /** To walk the friends' trail: its kind among the four, as a stop is done (D-138). */
  | { kind: 'trail' };

export interface Wish {
  /** Whose wish it is now: a kid on the map or farming. */
  kidId: number;
  type: KidId;
  want: Want;
  /** A wish to walk that came true while the player was away: its kind is closer already, the thanks and the clue wait for them (D-138). */
  walked?: true;
}

/** What the player knows of a recipe they have a clue to; kept once it is found. */
export interface Clue {
  /** The recipe (`pairKey`). */
  recipe: string;
  /** The parent the first clue shows. */
  known: KidId;
  /** The second clue: kids of which one is the other parent, in the order they are shown. */
  options?: KidId[];
}

export interface WishState {
  open: Wish[];
  /** Seconds toward the next wish, in [0, everySeconds]. */
  progress: number;
  /** Wishes granted so far. */
  granted: number;
  clues: Clue[];
}

export function noWishes(everySeconds: number): WishState {
  // The first comes at once when wishes start.
  return { open: [], progress: everySeconds, granted: 0, clues: [] };
}

interface Asker {
  id: number;
  type: KidId;
  name?: string;
}

export class Wishes {
  private readonly tiers: Map<KidId, number>;
  /** Types a recipe uses: only these can be offered as a parent. */
  private readonly parents: ReadonlySet<KidId>;

  constructor(
    private readonly ctx: SimContext,
    private readonly sites: readonly Site[],
    /** Its own stream, so wishes never shift another roll. */
    private readonly rng: Rng,
    private readonly earn: (potatokens: number, events: GameEvent[]) => void,
  ) {
    this.tiers = new Map(ctx.content.kids.map((k) => [k.id, k.tier]));
    this.parents = new Set(ctx.content.recipes.flatMap((r) => [r.a, r.b]));
  }

  /** A loaded save: clues to recipes the game no longer has, or has differently, go. */
  settle(): void {
    const s = this.state;
    const recipes = new Map(this.ctx.content.recipes.map((r) => [pairKey(r.a, r.b), r]));
    s.clues = s.clues.filter((c) => {
      const r = recipes.get(c.recipe);
      if (!r || (c.known !== r.a && c.known !== r.b)) return false;
      return !c.options || c.options.includes(c.known === r.a ? r.b : r.a);
    });
  }

  /** One step, after everything else in it: grants what `events` fulfilled, then goes on. */
  step(dt: number, events: GameEvent[]): void {
    const { open } = this.state;
    const walked = events.some((e) => e.type === 'trail' && e.events.some((x) => x.type === 'stopDone'));
    for (const wish of [...open]) {
      const kid = this.fulfilled(wish, events, walked);
      if (!kid) continue;
      open.splice(open.indexOf(wish), 1);
      this.grant(wish, kid, events);
    }
    this.advance(dt, events);
  }

  /** The friends did a stop while the player is away: whose wish to walk came true by it. */
  walkedAway(): KidRef[] {
    const { team } = this.ctx.state.trail;
    const kids = this.askers();
    const granted = this.state.open.filter((w) => w.want.kind === 'trail' && !w.walked && team.includes(w.type) && kids.some((k) => k.id === w.kidId));
    for (const w of granted) w.walked = true;
    return granted.map((w) => ({ id: w.kidId, type: w.type }));
  }

  /** Time passes, here or away: wishes of kids that left move on, and new ones come. */
  advance(dt: number, events: GameEvent[]): void {
    const s = this.state;
    const { everySeconds, maxOpen } = this.ctx.content.balance.wishes;
    this.follow();
    // They start with the first fusion: before it the player has enough to learn.
    if (this.ctx.state.discoveredRecipes.length === 0) return;
    let left = dt;
    while (s.open.length < maxOpen) {
      const wait = Math.max(0, everySeconds - s.progress);
      if (left < wait - 1e-6) {
        s.progress += left;
        return;
      }
      const wish = this.roll();
      // Nobody has anything to wish for now: the wish that is due waits.
      if (!wish) {
        s.progress = everySeconds;
        return;
      }
      left = Math.max(0, left - wait);
      s.progress = 0;
      s.open.push(wish);
      events.push({ type: 'wished', wish });
    }
    // With every place taken the clock stands: granting one never brings the next at once.
  }

  private get state(): WishState {
    return this.ctx.state.wishes;
  }

  /** Every kid that can have a wish: on the map, or farming (it keeps its page, GUI_MVP §22.6). */
  private askers(): Asker[] {
    const { world, fields } = this.ctx.state;
    return [...world.kids, ...fields.flatMap((f) => f.workers)];
  }

  /** The kid whose wish came true in this step, or null. */
  private fulfilled({ kidId, type, want, walked: before }: Wish, events: readonly GameEvent[], walked: boolean): KidRef | null {
    // Friends side by side, whoever sat down last, and whether or not the player put them there.
    if (want.kind === 'friend') {
      const seated = this.ctx.state.world.kids.filter((k) => !k.held && visitOf(k)?.phase === 'stay');
      const kid = seated.find((k) => k.id === kidId);
      return kid && seated.some((k) => k !== kid && k.type === want.type && visitOf(k)!.site === visitOf(kid)!.site) ? { id: kidId, type, ...(kid.name ? { name: kid.name } : {}) } : null;
    }
    if (want.kind === 'trail') {
      if (!before && !(walked && this.ctx.state.trail.team.includes(type))) return null;
      // One who has just left (planted, fused) has none granted: `follow` sees to its wish.
      const kid = this.askers().find((k) => k.id === kidId);
      return kid ? { id: kidId, type, ...(kid.name ? { name: kid.name } : {}) } : null;
    }
    for (const e of events) {
      if (e.type === 'fed' && want.kind === 'food' && e.kid.id === kidId && e.food === want.food) return e.kid;
      if (e.type === 'named' && want.kind === 'name' && e.kid.id === kidId && e.name !== null) return e.kid;
      if (e.type === 'visited' && want.kind === 'seat' && e.kid.id === kidId && this.sites[e.site]?.id === want.site) return e.kid;
    }
    return null;
  }

  /**
   * A wish whose kid left (fused or planted) goes to another of its type, or is dropped, as is
   * one the player could no longer grant. No penalty: another comes at once in its place.
   */
  private follow(): void {
    const s = this.state;
    if (!s.open.length) return;
    const kids = this.askers();
    const taken = new Set(s.open.map((w) => w.kidId));
    const before = s.open.length;
    s.open = s.open.filter((w) => {
      if (!kids.some((k) => k.id === w.kidId)) {
        const next = kids.find((k) => k.type === w.type && !taken.has(k.id) && (w.want.kind !== 'name' || !k.name));
        if (!next) return false;
        taken.add(next.id);
        w.kidId = next.id;
      }
      return this.possible(w, kids);
    });
    if (s.open.length < before) s.progress = this.ctx.content.balance.wishes.everySeconds;
  }

  /** Whether the player can grant it with what they have. */
  private possible({ type, want }: Pick<Wish, 'type' | 'want'>, kids: readonly Asker[]): boolean {
    const { fields, pantry } = this.ctx.state;
    if (want.kind === 'food') return fields.length > 0 || (pantry[want.food] ?? 0) >= 1;
    if (want.kind === 'seat') return this.sites.some((s) => s.id === want.site);
    if (want.kind === 'friend') return this.sites.some((s) => s.slots.length > 1) && kids.some((k) => k.type === want.type);
    if (want.kind === 'trail') return this.canWalk(type);
    return true;
  }

  /** Whether a kind can be among the four: the trail is there, and four who walk are known. */
  private canWalk(type: KidId): boolean {
    const walkers = Object.keys(this.ctx.content.trail?.friends ?? {});
    const { discoveredKids } = this.ctx.state;
    return walkers.includes(type) && walkers.filter((k) => discoveredKids.includes(k)).length >= 4;
  }

  /** A new wish: a kid without one, of a type without one if there is any, and a kind not open yet if it can. */
  private roll(): Wish | null {
    const { open } = this.state;
    const kids = this.askers();
    const free = this.ctx.state.world.kids.filter((k) => !k.held && !open.some((w) => w.kidId === k.id));
    const others = free.filter((k) => !open.some((w) => w.type === k.type));
    const from = others.length ? others : free;
    if (!from.length) return null;
    const kid = this.pick(from);
    const here = visitOf(kid);
    const wants: Want[] = [];
    const food = this.ctx.content.personality[kid.type]?.favouriteFood;
    if (food) wants.push({ kind: 'food', food });
    const seats = this.sites.filter((s, i) => s.slots.length > 0 && here?.site !== i);
    if (seats.length) wants.push({ kind: 'seat', site: this.pick(seats).id });
    const friends = [...new Set(this.ctx.state.world.kids.map((k) => k.type))].filter((t) => t !== kid.type);
    if (friends.length && this.sites.some((s) => s.slots.length > 1)) wants.push({ kind: 'friend', type: this.pick(friends) });
    if (!kid.name && this.ctx.state.materials >= this.ctx.content.balance.naming.price) wants.push({ kind: 'name' });
    if (!this.ctx.state.trail.team.includes(kid.type)) wants.push({ kind: 'trail' });
    const can = wants.filter((want) => this.possible({ type: kid.type, want }, kids));
    const fresh = can.filter((w) => !open.some((o) => o.want.kind === w.kind));
    const choice = fresh.length ? fresh : can;
    return choice.length ? { kidId: kid.id, type: kid.type, want: this.pick(choice) } : null;
  }

  /** Whether there is a clue left to give now, and one more, from a visitor's letter. */
  get hasClue(): boolean {
    return this.nextClues(null).length > 0;
  }

  letter(): Clue | null {
    return this.nextClue(null);
  }

  /** The thanks: a clue, or Potatokens when there is none to give. */
  private grant(wish: Wish, kid: KidRef, events: GameEvent[]): void {
    this.state.granted++;
    const clue = this.nextClue(wish.type);
    const potatokens = clue ? 0 : this.ctx.content.balance.wishes.potatokens;
    events.push({ type: 'wishGranted', wish, kid: { id: kid.id, type: kid.type, ...(kid.name ? { name: kid.name } : {}) }, clue: clue ? structuredClone(clue) : null, potatokens });
    if (potatokens) this.earn(potatokens, events);
  }

  /**
   * A clue to a recipe not found, whose parents the player has both met. A new riddle while few
   * are open, else more help with one that is; about the wishing kid's own recipes first, then
   * the lowest tier. Null when there is no clue to give now.
   */
  private nextClue(type: KidId | null): Clue | null {
    const { clues } = this.state;
    const about = this.nextClues(type);
    if (!about.length) return null;
    const r = this.pick(about);
    if (!r.clue) {
      const made: Clue = { recipe: r.key, known: r.a === type || r.b === type ? type : this.pick([r.a, r.b]) };
      clues.push(made);
      return made;
    }
    const wrong = this.wrongFor(r.clue, r);
    const options = [r.clue.known === r.a ? r.b : r.a];
    while (options.length < 3) options.splice(this.rng.int(0, options.length), 0, wrong.splice(this.rng.int(0, wrong.length - 1), 1)[0]!);
    r.clue.options = options;
    return r.clue;
  }

  /** The recipes it could be about, one of which it will be. */
  private nextClues(type: KidId | null): { a: KidId; b: KidId; tier: number; key: string; clue: Clue | undefined }[] {
    const { discoveredKids, discoveredRecipes } = this.ctx.state;
    const { clues } = this.state;
    const met = new Set(discoveredKids);
    const found = new Set(discoveredRecipes);
    const unfound = this.ctx.content.recipes
      .map((r) => ({ a: r.a, b: r.b, tier: this.tiers.get(r.result) ?? 1, key: pairKey(r.a, r.b), clue: clues.find((c) => c.recipe === pairKey(r.a, r.b)) }))
      .filter((r) => !found.has(r.key) && met.has(r.a) && met.has(r.b));
    const fresh = unfound.filter((r) => !r.clue);
    const riddles = unfound.filter((r) => r.clue && !r.clue.options);
    // More help needs two wrong kids to show beside the right one, or it would give it away: a
    // riddle waits until the player has met enough (Codex review, #171).
    const helped = riddles.filter((r) => this.wrongFor(r.clue!, r).length >= 2);
    const pool = fresh.length && riddles.length < this.ctx.content.balance.wishes.openRiddles ? fresh : helped.length ? helped : fresh;
    if (!pool.length) return [];
    const own = pool.filter((r) => r.a === type || r.b === type);
    const about = own.length ? own : pool;
    const low = Math.min(...about.map((r) => r.tier));
    return about.filter((x) => x.tier === low);
  }

  /** Kids the player has met that could pass for the other parent: used in recipes, but in none with the known one. */
  private wrongFor(clue: Clue, { a, b }: { a: KidId; b: KidId }): KidId[] {
    const partners = new Set(this.ctx.content.recipes.flatMap((x) => (x.a === clue.known ? [x.b] : x.b === clue.known ? [x.a] : [])));
    return this.ctx.state.discoveredKids.filter((k) => this.parents.has(k) && k !== a && k !== b && !partners.has(k));
  }

  private pick<T>(from: readonly T[]): T {
    return from[this.rng.int(0, from.length - 1)]!;
  }
}
