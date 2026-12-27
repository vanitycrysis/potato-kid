import type { FriendshipBalance, KidId } from '../content/types';
import type { SimContext } from './context';
import type { GameEvent, KidRef } from './game';

// Friendship (D-130, ROADMAP step 2): the player and a kind of kid grow closer through what they do
// for it. It belongs to the kind, so fusing, planting or farming a kid never costs any.

/** What counts toward it besides a granted wish. Each counts again for a kind after a rest. */
export type Deed = 'food' | 'seat' | 'name';

export interface Bond {
  points: number;
  /** Seconds until a deed counts again for this kind; one that counts now is not in it. */
  rest: Partial<Record<Deed, number>>;
}

/** By kind; one the player did nothing for yet is not in it. */
export type FriendshipState = Record<KidId, Bond>;

/** Hearts that many points are worth: 0 up to all in `balance.hearts`. */
export function heartsFor(points: number, balance: Pick<FriendshipBalance, 'hearts'>): number {
  return balance.hearts.filter((need) => points >= need).length;
}

/** The last heart's points: more would count for nothing. */
const most = (b: FriendshipBalance): number => b.hearts[b.hearts.length - 1]!;

export class Friendship {
  constructor(private readonly ctx: SimContext) {}

  /** One step, after everything else in it: what was done for a kind in `events` counts. */
  step(dt: number, events: GameEvent[]): void {
    this.advance(dt);
    const { points } = this.ctx.content.balance.friendship;
    // `earn` adds to the events: only those of the step itself are read.
    for (const e of [...events]) {
      if (e.type === 'fed') this.earn(e.kid, e.favourite ? points.favourite : points.food, 'food', events);
      else if (e.type === 'visited') this.earn(e.kid, points.seat, 'seat', events);
      else if (e.type === 'named' && e.name !== null) this.earn(e.kid, points.name, 'name', events);
      else if (e.type === 'wishGranted' && !e.wish.walked) this.earn(e.kid, points.wish, null, events);
    }
  }

  /** A kind has walked the trail for a while (D-138): counted in stops, so it needs no rest. */
  walked(kid: KidRef, events: GameEvent[]): void {
    this.earn(kid, this.ctx.content.balance.friendship.points.trail, null, events);
  }

  /** Its wish to walk came true while the player was away. */
  wished(kid: KidRef, events: GameEvent[]): void {
    this.earn(kid, this.ctx.content.balance.friendship.points.wish, null, events);
  }

  /** Time passes, here or away: what rests comes nearer to counting again. */
  advance(dt: number): void {
    for (const bond of Object.values(this.ctx.state.friendship)) {
      for (const deed of Object.keys(bond.rest) as Deed[]) {
        const left = bond.rest[deed]! - dt;
        if (left > 1e-6) bond.rest[deed] = left;
        else delete bond.rest[deed];
      }
    }
  }

  private earn({ id, type }: KidRef, points: number, deed: Deed | null, events: GameEvent[]): void {
    const b = this.ctx.content.balance.friendship;
    const bond = (this.ctx.state.friendship[type] ??= { points: 0, rest: {} });
    if (deed && bond.rest[deed] !== undefined) return;
    if (deed) bond.rest[deed] = b.restSeconds;
    const before = heartsFor(bond.points, b);
    bond.points = Math.min(most(b), bond.points + points);
    const hearts = heartsFor(bond.points, b);
    // Each new heart is said, though two may come at once.
    for (let heart = before + 1; heart <= hearts; heart++) events.push({ type: 'heart', kid: { id, type }, heart });
  }
}
