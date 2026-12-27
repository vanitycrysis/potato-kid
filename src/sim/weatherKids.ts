import type { SimContext } from './context';
import type { GameEvent } from './game';
import type { KidId } from '../content/types';
import type { Kid } from './world';
import type { Moment, Sky, Weather } from './weather';

// The kids of the weather (D-130, ROADMAP step 4): one ordinary kind for each sky, in no recipe and
// never from the Garden's own timer. A spell of its weather may bring one, whether anybody is
// looking or not, and its first comes by the third spell at the latest: nobody can miss one for
// good. With the map full, a first one waits on the cottage's step for as long as it takes.
//
// Whether a spell brings a kid is worked out from the save's seed and the spell itself, so opening
// the game more often, or at other hours, changes nothing.

export interface WeatherKidState {
  /** On the step, the first to come first: one of a kind at most. */
  waiting: KidId[];
  /** Spells that brought nobody, by kinds not met yet. */
  tried: Record<KidId, number>;
  /** The garden's day on which a kind already known last came again. */
  day: number | null;
}

export const noWeatherKids = (): WeatherKidState => ({ waiting: [], tried: {}, day: null });

/** How one looks on the step, and as it walks in from there: the same kid. */
export const STEP_LOOK = { body: 'round', face: 'classic', scale: 1 } as const;

/** How a kid comes out: onto the map, or null where there is no spot for it. `waited`: from the step. */
type Bring = (type: KidId, source: 'weather' | 'offline', events: GameEvent[], waited: boolean) => Kid | null;

export class WeatherKids {
  private readonly skies: Map<Sky, KidId>;
  /** No spot was free for the last one, and nobody moves while away: until the next step, no more are tried. */
  private crowded = false;

  constructor(
    private readonly ctx: SimContext,
    private readonly weather: Weather,
    private readonly hasRoom: () => boolean,
    private readonly bring: Bring,
  ) {
    this.skies = new Map(Object.entries(ctx.content.balance.weatherKids.kinds).map(([type, sky]) => [sky, type]));
  }

  private get state(): WeatherKidState {
    return this.ctx.state.weatherKids;
  }

  private met(type: KidId): boolean {
    return this.ctx.state.discoveredKids.includes(type);
  }

  /** Kinds still to come for the first time, neither met nor on the step. */
  private get missing(): KidId[] {
    return [...this.skies.values()].filter((t) => !this.met(t) && !this.state.waiting.includes(t));
  }

  /** Whoever waits on the step comes in while there is room, first come first. */
  letIn(source: 'weather' | 'offline', events: GameEvent[]): Kid[] {
    const s = this.state;
    const came: Kid[] = [];
    this.crowded = false;
    while (s.waiting.length && this.hasRoom()) {
      const kid = this.place(s.waiting[0]!, source, events, true);
      if (!kid) break;
      s.waiting.shift();
      came.push(kid);
    }
    return came;
  }

  private place(type: KidId, source: 'weather' | 'offline', events: GameEvent[], waited: boolean): Kid | null {
    if (this.crowded) return null;
    const kid = this.bring(type, source, events, waited);
    this.crowded = !kid;
    return kid;
  }

  /**
   * The next spell after `from`, up to and with `to`, that could bring anybody, or null. They begin
   * with the first recipe, as wishes and visitors do. However long the absence, this ends soon: once
   * every kind has come, only a map with a spot for one has any use for more.
   */
  next(from: number, to: number): Moment | null {
    if (this.ctx.state.discoveredRecipes.length === 0) return null;
    if (!this.missing.length && (this.crowded || !this.hasRoom())) return null;
    return this.weather.next(from, to);
  }

  /** A spell's one chance. Returns the kid that came onto the map with it. */
  call(m: Moment, source: 'weather' | 'offline', events: GameEvent[]): Kid | null {
    const s = this.state;
    const type = this.skies.get(m.sky);
    if (type === undefined || s.waiting.includes(type)) return null;
    const b = this.ctx.content.balance.weatherKids;
    if (this.met(type)) {
      if (m.luck >= b.againChance || s.day === m.day || !this.hasRoom()) return null;
      const kid = this.place(type, source, events, false);
      if (kid) s.day = m.day;
      return kid;
    }
    const tried = s.tried[type] ?? 0;
    if (tried + 1 < (b.sure[m.sky] ?? b.sureBy) && m.luck >= b.firstChance) {
      s.tried[type] = tried + 1;
      return null;
    }
    delete s.tried[type];
    // Those who wait go first.
    const kid = this.hasRoom() && !s.waiting.length ? this.place(type, source, events, false) : null;
    if (!kid) s.waiting.push(type);
    return kid;
  }
}
