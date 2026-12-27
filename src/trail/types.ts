import type { KidId } from '../content/types';

// The trail's rules as data (D-131, ROADMAP step 5). An ability is a few of these parts in a row:
// what is new about a kid is which parts it joins, and on whom.

/** Whom a part falls on: enemies first, then friends. */
export type Aim =
  | 'front' // the nearest enemy
  | 'back' // the furthest
  | 'backTwo'
  | 'all'
  | 'threat' // whoever gathers itself for a big hit, else the nearest
  | 'self'
  | 'friends' // all of them who are awake
  | 'weakest' // the friend with the least of its energy left
  | 'first'; // the friend in front

export type Part =
  /** `power`: times its own hit. */
  | { do: 'hit'; to: Aim; power: number }
  /** So much over the time, as a hit. */
  | { do: 'burn'; to: Aim; power: number; seconds: number }
  /** Does nothing for a while; a big hit it was gathering for is off, and a shell stays open. */
  | { do: 'stun'; to: Aim; seconds: number }
  /** Its next hit comes later; a big hit is off. */
  | { do: 'push'; to: Aim; seconds: number }
  /** Its time runs slower by this share. */
  | { do: 'slow'; to: Aim; by: number; seconds: number }
  /** `share`: of the most energy of whoever gets it, as for the shield. */
  | { do: 'heal'; to: Aim; share: number }
  | { do: 'shield'; to: Aim; share: number; seconds: number }
  /** Hits so much harder. */
  | { do: 'boost'; to: Aim; by: number; seconds: number }
  /** Whoever hits it gets this share back, and it gets the rest. */
  | { do: 'bounce'; to: Aim; share: number; seconds: number }
  /** Enemies who could choose hit this one. */
  | { do: 'guard'; seconds: number }
  /** Its next hit lands on its own side. */
  | { do: 'muddle'; to: Aim };

export interface FriendDef {
  /** Energy, a hit, and seconds between hits. */
  energy: number;
  hit: number;
  every: number;
  ability: { name: string; seconds: number; parts: Part[] };
}

export type Trick =
  /** In turns: `out` seconds out, `shut` seconds in, when it doesn't hit and takes only this share. */
  | { do: 'shell'; out: number; shut: number; takes: number }
  /** Now and then the one of its side with the least left gets this share back. */
  | { do: 'mend'; every: number; share: number }
  /** Every so often it gathers itself for so long, then hits this many times as hard. */
  | { do: 'gather'; every: number; seconds: number; power: number; all?: boolean }
  /** Each time it is down to this share, help comes. */
  | { do: 'call'; at: number[]; who: string; count: number };

export interface EnemyDef {
  name: string;
  energy: number;
  hit: number;
  every: number;
  /** Whom it hits: the friend in front, the last one, or any. */
  aim: 'front' | 'back' | 'any';
  /** The back row: behind everybody of the front one. */
  back?: boolean;
  tricks: Trick[];
}

export interface TrailDef {
  friends: Record<KidId, FriendDef>;
  enemies: Record<string, EnemyDef>;
  /** Who waits at each stop, from the front to the back. */
  stops: string[][];
  rules: {
    team: number;
    /** More energy and harder hits with each stop, as shares. */
    grow: { energy: number; hit: number };
    /** A friend's, with each heart and with each tier over the first. */
    heart: number;
    tier: number;
    /** An ability that is full goes off by itself after so long; after a tap the player has longer. */
    patience: number;
    patienceTapped: number;
    tapLasts: number;
    /** Once at each stop: from when, how hard on everybody (times both their hits), and how long they reel. */
    pair: { after: number; power: number; stun: number };
    /** Between stops: so long, and this share of the most energy comes back. A sleeper wakes with it. */
    walk: { seconds: number; rest: number };
    nap: number;
    /** A stop never takes longer: then the friends give up and nap. */
    longest: number;
  };
}
