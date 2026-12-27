import type { KidId } from '../content/types';
import type { Rng } from '../sim/rng';
import type { Aim, EnemyDef, FriendDef, Part, TrailDef } from './types';

// One stop of a trail: four friends against whoever waits there (D-131). It runs by itself, in
// steps; the player's part is when an ability goes off. Pure: the same start, seed and taps give the
// same fight, which is what the simulator and the time away rely on.

export interface Body {
  id: number;
  /** A kind of kid, or an enemy's. */
  kind: string;
  side: 'friend' | 'enemy';
  energy: number;
  most: number;
  hit: number;
  every: number;
  /** Seconds until it hits. */
  next: number;
  stun: number;
  slow: { by: number; left: number } | null;
  burn: { rate: number; left: number } | null;
  shield: { amount: number; left: number } | null;
  boost: { by: number; left: number } | null;
  bounce: { share: number; left: number } | null;
  guard: number;
  muddled: boolean;
  /** Friends: how full the ability is, 0 to 1, and since when it has been full. */
  charge: number;
  full: number;
  /** Enemies: seconds left of gathering for a big hit; whether it is in its shell; the clock of each trick. */
  gather: number | null;
  shut: boolean;
  clocks: number[];
  called: number;
}

export type BattleEvent =
  | { type: 'hit'; from: number; to: number; amount: number; big: boolean; blocked: boolean }
  | { type: 'heal'; from: number; to: number; amount: number }
  | { type: 'ability'; who: number }
  | { type: 'pair'; who: [number, number]; result: KidId }
  | { type: 'part'; from: number; to: number; part: Part['do'] }
  | { type: 'gather'; who: number; seconds: number }
  | { type: 'foiled'; who: number }
  | { type: 'shell'; who: number; shut: boolean }
  | { type: 'came'; who: number }
  | { type: 'down'; who: number }
  | { type: 'over'; won: boolean };

/** What the player tapped: a friend's ability, or the move of the pair. */
export type Tap = number | 'pair';

export interface BattleState {
  bodies: Body[];
  time: number;
  /** The pair who have a move at this stop, and what they make. */
  pair: { who: [number, number]; result: KidId } | null;
  paired: boolean;
  tapped: number;
  over: 'won' | 'lost' | null;
}

export interface Member {
  kind: KidId;
  tier: number;
  hearts: number;
  /** Its energy as it arrives, as a share. */
  energy: number;
}

const body = (id: number, kind: string, side: Body['side'], d: { energy: number; hit: number; every: number }, k: { energy: number; hit: number }): Body => ({
  id, kind, side,
  energy: d.energy * k.energy, most: d.energy * k.energy, hit: d.hit * k.hit, every: d.every, next: d.every,
  stun: 0, slow: null, burn: null, shield: null, boost: null, bounce: null, guard: 0, muddled: false,
  charge: 0, full: 0, gather: null, shut: false, clocks: [], called: 0,
});

export class Battle {
  readonly state: BattleState;

  constructor(
    private readonly def: TrailDef,
    team: readonly Member[],
    private readonly stop: number,
    private readonly rng: Rng,
    /** What two kinds make, if the player has found it. */
    makes: (a: KidId, b: KidId) => KidId | null,
  ) {
    const { rules } = def;
    const bodies = team.map((m, i) => {
      const k = 1 + rules.heart * m.hearts + rules.tier * (m.tier - 1);
      const b = body(i, m.kind, 'friend', def.friends[m.kind]!, { energy: k, hit: k });
      b.energy *= m.energy;
      // They don't all hit at once.
      b.next = b.every * (0.4 + 0.2 * i);
      return b;
    });
    this.state = { bodies, time: 0, pair: null, paired: false, tapped: -Infinity, over: null };
    for (const kind of def.stops[stop]!) this.come(kind);
    const pairs: NonNullable<BattleState['pair']>[] = [];
    for (let a = 0; a < team.length; a++)
      for (let b = a + 1; b < team.length; b++) {
        const result = makes(team[a]!.kind, team[b]!.kind);
        if (result) pairs.push({ who: [a, b], result });
      }
    // Another pair at each stop, in turn.
    this.state.pair = pairs[stop % pairs.length] ?? null;
  }

  get friends(): Body[] {
    return this.state.bodies.filter((b) => b.side === 'friend');
  }

  /** Those still up, from the front to the back. */
  up(side: Body['side']): Body[] {
    const list = this.state.bodies.filter((b) => b.side === side && b.energy > 0);
    return side === 'friend' ? list : [...list.filter((b) => !this.enemy(b).back), ...list.filter((b) => this.enemy(b).back)];
  }

  enemy(b: Body): EnemyDef {
    return this.def.enemies[b.kind]!;
  }

  friend(b: Body): FriendDef {
    return this.def.friends[b.kind]!;
  }

  /** Whether the pair's move can be tapped now. */
  get pairReady(): boolean {
    const { pair, paired, time, over, bodies } = this.state;
    return !over && !!pair && !paired && time >= this.def.rules.pair.after && pair.who.every((i) => bodies[i]!.energy > 0 && bodies[i]!.stun <= 0);
  }

  ready(i: number): boolean {
    const b = this.state.bodies[i];
    return !this.state.over && !!b && b.side === 'friend' && b.energy > 0 && b.stun <= 0 && b.charge >= 1;
  }

  step(dt: number, taps: readonly Tap[] = []): BattleEvent[] {
    const s = this.state;
    const events: BattleEvent[] = [];
    if (s.over) return events;
    const { rules } = this.def;
    s.time += dt;
    for (const t of taps) {
      if (t === 'pair' ? !this.pairReady : !this.ready(t)) continue;
      s.tapped = s.time;
      if (t === 'pair') this.pairMove(events);
      else this.use(s.bodies[t]!, events);
    }
    const patience = s.time - s.tapped < rules.tapLasts ? rules.patienceTapped : rules.patience;
    if (this.pairReady && s.time >= rules.pair.after + patience) this.pairMove(events);
    // A copy: help that is called has its first turn in the next step.
    for (const b of [...s.bodies]) if (b.energy > 0 && !s.over) this.turn(b, dt, patience, events);
    if (!s.over && s.time >= rules.longest) this.end(false, events);
    return events;
  }

  private turn(b: Body, dt: number, patience: number, events: BattleEvent[]): void {
    for (const k of ['slow', 'burn', 'shield', 'boost', 'bounce'] as const) {
      const e = b[k];
      if (!e) continue;
      if (k === 'burn') this.lose(b, (e as { rate: number }).rate * Math.min(dt, e.left), events);
      e.left -= dt;
      if (e.left <= 1e-9) b[k] = null;
    }
    if (b.energy <= 0) return;
    b.guard = Math.max(0, b.guard - dt);
    if (b.stun > 0) {
      b.stun = Math.max(0, b.stun - dt);
      return;
    }
    const time = dt * (1 - (b.slow?.by ?? 0));
    if (b.side === 'friend') {
      b.charge = Math.min(1, b.charge + time / this.friend(b).ability.seconds);
      if (b.charge >= 1) {
        b.full += dt;
        if (b.full >= patience) this.use(b, events);
      }
    } else if (this.trick(b, time, events)) return;
    b.next -= time;
    if (b.next > 0) return;
    b.next += b.every;
    this.strike(b, 1, false, events);
  }

  /** An enemy's tricks; true: it has no ordinary hit now. */
  private trick(b: Body, time: number, events: BattleEvent[]): boolean {
    let busy = false;
    this.enemy(b).tricks.forEach((t, i) => {
      if (t.do === 'call') {
        while (b.called < t.at.length && b.energy <= b.most * t.at[b.called]!) {
          b.called++;
          for (let n = 0; n < t.count; n++) events.push({ type: 'came', who: this.come(t.who).id });
        }
        return;
      }
      if (t.do === 'gather' && b.gather !== null) {
        busy = true;
        b.gather -= time;
        if (b.gather > 0) return;
        b.gather = null;
        this.strike(b, t.power, t.all ?? false, events);
        return;
      }
      b.clocks[i] = (b.clocks[i] ?? 0) + time;
      if (t.do === 'shell') {
        if (b.clocks[i]! >= (b.shut ? t.shut : t.out)) {
          b.clocks[i] = 0;
          b.shut = !b.shut;
          events.push({ type: 'shell', who: b.id, shut: b.shut });
        }
        busy ||= b.shut;
      } else if (b.clocks[i]! >= t.every) {
        b.clocks[i] = 0;
        if (t.do === 'gather') {
          b.gather = t.seconds;
          busy = true;
          events.push({ type: 'gather', who: b.id, seconds: t.seconds });
        } else {
          const to = this.weakest('enemy');
          if (to) this.heal(b, to, t.share, events);
        }
      }
    });
    return busy;
  }

  private strike(b: Body, power: number, all: boolean, events: BattleEvent[]): void {
    const other = b.side === 'friend' ? 'enemy' : 'friend';
    const own = b.muddled;
    b.muddled = false;
    let to = this.up(other);
    if (own) {
      const beside = this.up(b.side).filter((o) => o !== b);
      to = [beside[0] ?? b];
    } else if (!all) {
      const aim = b.side === 'friend' ? 'front' : this.enemy(b).aim;
      const guard = to.find((o) => o.guard > 0);
      to = guard ? [guard] : aim === 'front' ? to.slice(0, 1) : aim === 'back' ? to.slice(-1) : to.length ? [to[this.rng.int(0, to.length - 1)]!] : [];
    }
    for (const o of to) this.hit(b, o, b.hit * power, power > 1, events);
  }

  private hit(from: Body, to: Body, amount: number, big: boolean, events: BattleEvent[]): void {
    if (to.energy <= 0 || this.state.over) return;
    let n = amount * (1 + (from.boost?.by ?? 0));
    if (to.shut) n *= this.shellOf(to);
    if (to.bounce && from !== to) {
      const back = n * to.bounce.share;
      n -= back;
      events.push({ type: 'hit', from: to.id, to: from.id, amount: back, big: false, blocked: false });
      this.lose(from, back, events);
    }
    const kept = Math.min(to.shield?.amount ?? 0, n);
    if (to.shield && kept > 0) {
      to.shield.amount -= kept;
      if (to.shield.amount <= 1e-9) to.shield = null;
    }
    events.push({ type: 'hit', from: from.id, to: to.id, amount: n - kept, big, blocked: kept >= n || to.shut });
    this.lose(to, n - kept, events);
  }

  private shellOf(b: Body): number {
    for (const t of this.enemy(b).tricks) if (t.do === 'shell') return t.takes;
    return 1;
  }

  private lose(b: Body, amount: number, events: BattleEvent[]): void {
    if (b.energy <= 0) return;
    b.energy = Math.max(0, b.energy - amount);
    if (b.energy > 1e-9) return;
    b.energy = 0;
    b.gather = null;
    b.charge = 0;
    b.full = 0;
    events.push({ type: 'down', who: b.id });
    if (!this.up('enemy').length) this.end(true, events);
    else if (!this.up('friend').length) this.end(false, events);
  }

  private heal(from: Body, to: Body, share: number, events: BattleEvent[]): void {
    const amount = Math.min(to.most * share, to.most - to.energy);
    to.energy += amount;
    events.push({ type: 'heal', from: from.id, to: to.id, amount });
  }

  private end(won: boolean, events: BattleEvent[]): void {
    if (this.state.over) return;
    this.state.over = won ? 'won' : 'lost';
    events.push({ type: 'over', won });
  }

  private come(kind: string): Body {
    const { grow } = this.def.rules;
    const b = body(this.state.bodies.length, kind, 'enemy', this.def.enemies[kind]!, { energy: 1 + grow.energy * this.stop, hit: 1 + grow.hit * this.stop });
    b.next = b.every * (0.5 + 0.5 * this.rng.next());
    this.state.bodies.push(b);
    return b;
  }

  private weakest(side: Body['side']): Body | undefined {
    return this.up(side).reduce<Body | undefined>((a, b) => (!a || b.energy / b.most < a.energy / a.most ? b : a), undefined);
  }

  private aimed(b: Body, aim: Aim): Body[] {
    const enemies = this.up('enemy');
    if (aim === 'self') return [b];
    if (aim === 'friends') return this.up('friend');
    if (aim === 'first') return this.up('friend').slice(0, 1);
    if (aim === 'weakest') return [this.weakest('friend') ?? b];
    if (aim === 'all') return enemies;
    if (aim === 'back') return enemies.slice(-1);
    if (aim === 'backTwo') return enemies.slice(-2);
    const threat = aim === 'threat' ? enemies.filter((e) => e.gather !== null).sort((p, q) => p.gather! - q.gather!)[0] : undefined;
    return threat ? [threat] : enemies.slice(0, 1);
  }

  private use(b: Body, events: BattleEvent[]): void {
    b.charge = 0;
    b.full = 0;
    events.push({ type: 'ability', who: b.id });
    // Aimed before anything falls: a hit that fells the first doesn't send the rest elsewhere.
    const aimed = new Map<Aim, Body[]>();
    for (const p of this.friend(b).ability.parts) {
      const aim: Aim = 'to' in p ? p.to : 'self';
      if (!aimed.has(aim)) aimed.set(aim, this.aimed(b, aim));
      for (const o of aimed.get(aim)!) if (o.energy > 0 && !this.state.over) this.part(b, o, p, events);
    }
  }

  private part(b: Body, o: Body, p: Part, events: BattleEvent[]): void {
    if (p.do !== 'hit' && p.do !== 'heal') events.push({ type: 'part', from: b.id, to: o.id, part: p.do });
    if (p.do === 'hit') this.hit(b, o, b.hit * p.power, true, events);
    else if (p.do === 'heal') this.heal(b, o, p.share, events);
    else if (p.do === 'burn') o.burn = { rate: (b.hit * p.power * (1 + (b.boost?.by ?? 0))) / p.seconds, left: p.seconds };
    else if (p.do === 'shield') o.shield = { amount: Math.max(o.shield?.amount ?? 0, o.most * p.share), left: p.seconds };
    else if (p.do === 'boost') o.boost = { by: p.by, left: p.seconds };
    else if (p.do === 'bounce') o.bounce = { share: p.share, left: p.seconds };
    else if (p.do === 'slow') o.slow = { by: p.by, left: p.seconds };
    else if (p.do === 'guard') o.guard = p.seconds;
    else if (p.do === 'muddle') o.muddled = true;
    else {
      if (p.do === 'stun') o.stun = Math.max(o.stun, p.seconds);
      else o.next += p.seconds;
      if (o.gather !== null) {
        o.gather = null;
        events.push({ type: 'foiled', who: o.id });
      }
    }
  }

  private pairMove(events: BattleEvent[]): void {
    const s = this.state;
    const { who, result } = s.pair!;
    const { power, stun } = this.def.rules.pair;
    s.paired = true;
    events.push({ type: 'pair', who, result });
    const [a, b] = [s.bodies[who[0]]!, s.bodies[who[1]]!];
    for (const o of this.up('enemy')) {
      this.hit(a, o, a.hit * power, true, events);
      this.hit(b, o, b.hit * power, true, events);
      if (o.energy > 0) this.part(a, o, { do: 'stun', to: 'all', seconds: stun }, events);
    }
  }
}
