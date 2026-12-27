import type { KidId } from '../content/types';

// The trail's rules as data (D-131, D-137; the design is Codex's, mockups-5/trails/notes.md). A trick
// is a few of these parts in a row: what is new about a kid is which parts it joins, and on whom.
// Amounts are energy, times are seconds.

/** Which foes: the nearest, the furthest, whoever gathers itself (else the nearest), all but the nearest, or all. */
export type Aim = 'front' | 'back' | 'warning' | 'others' | 'all';

export type Part =
  | { do: 'hit'; to: Aim; amount: number }
  /** One after the other, from the nearest: a hit each. */
  | { do: 'roll'; amounts: number[] }
  /** Does nothing for a while; what it was gathering for is off. */
  | { do: 'stun'; to: Aim; seconds: number }
  /** Everything it does takes so much longer; `alone`: only where there is no other foe. */
  | { do: 'slow'; to: Aim; by: number; seconds: number; alone?: true }
  /** The nearest goes behind the others, or the furthest before them; what a moved one was gathering for is off. */
  | { do: 'shoo' }
  | { do: 'fetch'; stun: number }
  /** To the friend with the least left, or to all who are awake. `after`: a while later. */
  | { do: 'heal'; to: 'weakest' | 'friends'; amount: number; after?: number }
  | { do: 'shield'; amount: number; seconds: number }
  /** All hit so much more often; the others' tricks are so much nearer. */
  | { do: 'haste'; by: number; seconds: number; charge: number }
  /** The next thing thrown goes back; if nothing is, the weakest gets some energy. */
  | { do: 'reflect'; seconds: number; amount: number; heal: number }
  /** What another friend last did here, this share of it; with nothing yet, energy for all. */
  | { do: 'echo'; share: number; heal: number };

export interface FriendDef {
  /** Seconds until the trick is ready. */
  charge: number;
  parts: Part[];
}

/** What a foe gathers itself for, in the open: `tell` seconds, then it happens. */
export interface Act {
  do: 'jump' | 'pour' | 'throw' | 'bounce';
  /** On the foe's own clock: when it first starts to gather, and again after so long. */
  first: number;
  every: number;
  tell: number;
  amount: number;
}

export interface FoeDef {
  /** Now and then an ordinary hit on the friend in front; `alone`: only with no other foe left. */
  tap: { amount: number; every: number; alone?: true } | null;
  acts: Act[];
  /** In its shell for a while, when it doesn't hit and takes only this share. */
  shell?: { first: number; every: number; seconds: number; takes: number };
}

export type PairMove = 'all' | 'big' | 'shield' | 'heal';

/** What a stop gives. `kid`: one the player knows already, who comes home with the bag; `special`: one found nowhere else. */
export type Find = { food: string } | { materials: number } | { clue: true } | { seed: true } | { piece: string } | { kid: KidId } | { special: KidId };

/** What the place itself does (D-139), by the fight's own clock: nothing slows it, stops it or sends it back. */
export type Place =
  /** A bubble closes round the nearest foe for a while: so much is spent on it first. */
  | { do: 'bubble'; first: number; every: number; seconds: number; amount: number }
  /** Two squares of the cloth grow hot, seen `tell` seconds before; then who stands on them (0: the back) loses energy. The pairs take turns. */
  | { do: 'squares'; first: number; every: number; tell: number; amount: number; slots: number[][] };

/** One trail: its place, who waits there and what is found. */
export interface TrailPart {
  id: string;
  /** It opens when this one has been walked to its end; the first is there from the start. */
  after?: string;
  place?: Place;
  foes: Record<string, FoeDef>;
  /** Who waits at each stop with how much energy, the nearest first, and what is found there. `special`: a kid found nowhere else, once. */
  stops: { foes: [string, number][]; find: Find }[];
}

/** One trail with the rules they all share: what a fight there needs. */
export type TrailDef = TrailRules & TrailPart;
/** All of them, in the order they open. */
export type TrailSet = TrailRules & { trails: TrailPart[] };

export interface TrailRules {
  friends: Record<KidId, FriendDef>;
  /** By what two friends would make: what they do together. */
  moves: Record<KidId, PairMove>;
  pairs: { all: { hit: number }; big: { hit: number }; shield: { hit: number; shield: number; seconds: number }; heal: { hit: number; heal: number } };
  rules: {
    energy: number;
    tap: { amount: number; every: number; first: number };
    /** How much harder the foes hit with each stop, as a share. */
    grow: number;
    /** More for each heart, and for each tier over the first up to a most, as shares. */
    heart: { energy: number; power: number };
    tier: { each: number; most: number };
    /** A trick that is ready goes off by itself after so long; for a while after a tap the player has longer. */
    patience: number;
    patienceTapped: number;
    tapLasts: number;
    /** From then on every ordinary hit is one harder each so often, on both sides: no fight is for ever. */
    long: { after: number; every: number };
    /** Between a stop and the next, and a nap before another try. */
    walk: number;
    nap: number;
    /** After so many tries in a row without luck they begin the trail anew. */
    tries: number;
    /**
     * Walked again, each stop gives one thing (D-138): every so many stops a kid of a tier up to
     * `tier` (one of the second tier each fourth time) while fewer than `waiting` wait in the bag,
     * else every so many a bite, else Materials; and every so many times past its stop, a lucky seed.
     */
    again: { bite: number; materials: number; kid: number; waiting: number; tier: number; seed: number; foods: string[] };
    /** Every so many stops done together, each walker's kind is a little closer to the player. */
    closer: number;
    /** What a lucky seed adds to a plot's chances. */
    seed: { special: number; rare: number };
  };
}
