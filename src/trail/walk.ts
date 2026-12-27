import type { KidId } from '../content/types';
import type { Rng } from '../sim/rng';
import { Battle, type BattleEvent, type Member, type Tap } from './battle';
import type { TrailDef } from './types';

// The way along a trail: a stop, a short walk with some rest, the next (D-131). When all four nap
// they wake rested one stop back and try again; at the end they begin anew. Nothing is ever lost.

export type WalkEvent = BattleEvent | { type: 'stopDone'; stop: number; last: boolean } | { type: 'arrived'; stop: number } | { type: 'napping'; stop: number };

export interface WalkState {
  stop: number;
  phase: 'walk' | 'fight' | 'nap';
  /** Seconds left of a walk or a nap. */
  left: number;
  team: Member[];
}

export class Walk {
  battle: Battle | null = null;

  constructor(
    private readonly def: TrailDef,
    readonly state: WalkState,
    private readonly rng: Rng,
    private readonly makes: (a: KidId, b: KidId) => KidId | null,
  ) {
    // A fight under way isn't kept: its stop begins again.
    if (state.phase === 'fight') Object.assign(state, { phase: 'walk', left: 0 });
  }

  static start(def: TrailDef, team: Member[], stop = 0): WalkState {
    return { stop, phase: 'walk', left: def.rules.walk.seconds, team: team.map((m) => ({ ...m, energy: 1 })) };
  }

  step(dt: number, taps: readonly Tap[] = []): WalkEvent[] {
    const s = this.state;
    const { rules, stops } = this.def;
    if (s.phase !== 'fight') {
      s.left -= dt;
      if (s.left > 1e-9) return [];
      s.phase = 'fight';
      this.battle = new Battle(this.def, s.team, s.stop, this.rng, this.makes);
      return [{ type: 'arrived', stop: s.stop }];
    }
    const battle = this.battle!;
    const events: WalkEvent[] = battle.step(dt, taps);
    if (!battle.state.over) return events;
    const { stop } = s;
    if (battle.state.over === 'won') {
      battle.friends.forEach((b, i) => (s.team[i]!.energy = Math.min(1, b.energy / b.most + rules.walk.rest)));
      const last = stop === stops.length - 1;
      s.stop = last ? 0 : stop + 1;
      if (last) for (const m of s.team) m.energy = 1;
      Object.assign(s, { phase: 'walk', left: rules.walk.seconds });
      events.push({ type: 'stopDone', stop, last });
    } else {
      for (const m of s.team) m.energy = 1;
      s.stop = Math.max(0, stop - 1);
      Object.assign(s, { phase: 'nap', left: rules.nap });
      events.push({ type: 'napping', stop });
    }
    return events;
  }
}
