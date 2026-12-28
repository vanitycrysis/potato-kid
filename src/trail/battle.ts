import type { KidId } from '../content/types';
import type { Act, Aim, FoeDef, Part, TrailDef } from './types';

// One stop of a trail: four friends against whoever waits there (D-131, D-137). It runs by itself in
// ticks; the player's part is when a trick goes off. There is no chance in it: the same friends, the
// same taps, the same fight, which is what time away, a saved fight and the simulator rely on.

export const TICK = 0.1;
const EPS = 1e-6;

export interface Member {
  kind: KidId;
  tier: number;
  hearts: number;
}

export interface Body {
  id: number;
  kind: string;
  friend: boolean;
  energy: number;
  most: number;
  /** How much its hits are worth, and a friend's trick: 1 for a stranger's, and for a foe at the first stop. */
  power: number;
  /** Seconds until its next ordinary hit. */
  tap: number;
  stun: number;
  slow: { by: number; left: number } | null;
  shield: { amount: number; left: number } | null;
  haste: { by: number; left: number } | null;
  /** Friends: seconds of charge gathered, for how long it has been ready, and whether it was used here. */
  charge: number;
  ready: number;
  used: boolean;
  /** Foes: their own clock, when each act and the shell is due on it, and whether they gather now or hide. */
  clock: number;
  due: number[];
  telling: boolean;
  shut: number;
  shellDue: number;
}

export type Cause = 'tap' | 'trick' | 'pair' | 'back' | 'heat' | Act['do'];
/** Who a hit is from when it is the place's own (D-139). */
export const PLACE = -1;

export type BattleEvent =
  | { type: 'hit'; from: number; to: number; amount: number; kept: number; cause: Cause }
  | { type: 'heal'; from: number; to: number; amount: number }
  /** `echo`: whose trick it was. */
  | { type: 'trick'; who: number; echo?: KidId }
  | { type: 'pair'; who: [number, number]; result: KidId }
  /** A foe, or foes together, gather themselves. `at`: the friend it is aimed at, if one alone. */
  | { type: 'warning'; foes: number[]; act: Act['do']; seconds: number; at: number | null }
  | { type: 'stopped'; who: number }
  | { type: 'shell'; who: number; shut: boolean }
  | { type: 'part'; to: number; part: 'stun' | 'slow' | 'shield' | 'haste' | 'reflect' }
  /** The foes stand in another order. */
  | { type: 'moved'; who: number }
  | { type: 'down'; who: number }
  /** The bubble round a foe is gone: spent, or its time was up. */
  | { type: 'popped'; who: number }
  /** Squares begin to steam, and then puff. */
  | { type: 'heat'; slots: number[]; seconds: number }
  | { type: 'puff'; slots: number[] }
  | { type: 'over'; won: boolean };

export interface Warning {
  act: Act;
  left: number;
  at: number | null;
}

/** No warning is played out further than this many ticks. */
const LONGEST = 600;

/** What comes of a warning (`Battle.ahead`): what it takes from the friends, what it gives a foe, and what the trick does. */
export interface Ahead {
  /** Whether the trick was ready in time. */
  used: boolean;
  harm: number;
  poured: number;
  eased: number;
  /** The trick hits whoever gathers itself. */
  struck: boolean;
  /** Who has the least left when it is over. */
  sleepiest: number | null;
}

/** The two who move together, and what they would make. */
export interface Pair {
  who: [KidId, KidId];
  result: KidId;
}

const RANK: Record<Act['do'], number> = { jump: 2, pour: 1, throw: 0, bounce: 0 };

export class Battle {
  /** Friends first, from the back of their file to the front; then the foes as they came. */
  readonly bodies: Body[];
  /** The foes from the nearest to the furthest, by id. */
  line: number[];
  ticks = 0;
  warning: Warning | null = null;
  over: 'won' | 'lost' | null = null;
  paired = false;
  private readonly pair: { ids: [number, number]; result: KidId } | null;
  private tapped = -Infinity;
  private later: { at: number; from: number; amount: number }[] = [];
  private reflect: { left: number; amount: number; heal: number; from: number } | null = null;
  private last: { kind: KidId; parts: Part[] } | null = null;
  /** The squares that steam now, and for how long before they puff. */
  heat: { slots: number[]; left: number } | null = null;

  constructor(
    readonly def: TrailDef,
    team: readonly Member[],
    stop: number,
    pair: Pair | null,
  ) {
    const { rules } = def;
    const fresh = { stun: 0, slow: null, shield: null, haste: null, charge: 0, ready: 0, used: false, clock: 0, telling: false, shut: 0 };
    const friends = team.map((m, i): Body => {
      const tier = Math.min(rules.tier.most, rules.tier.each * (m.tier - 1));
      const energy = rules.energy * (1 + rules.heart.energy * m.hearts + tier);
      return { ...fresh, id: i, kind: m.kind, friend: true, energy, most: energy, power: 1 + rules.heart.power * m.hearts + tier, tap: rules.tap.first * (i + 1), due: [], shellDue: Infinity };
    });
    const foes = def.stops[stop]!.foes.map(([kind, energy], i): Body => {
      const f = def.foes[kind]!;
      return { ...fresh, id: team.length + i, kind, friend: false, energy, most: energy, power: 1 + rules.grow * stop, tap: f.tap?.every ?? Infinity, due: f.acts.map((a) => a.first), shellDue: f.shell?.first ?? Infinity };
    });
    this.bodies = [...friends, ...foes];
    this.line = foes.map((f) => f.id);
    const ids = pair?.who.map((k) => team.findIndex((m) => m.kind === k));
    this.pair = pair && ids!.every((i) => i >= 0) ? { ids: ids as [number, number], result: pair.result } : null;
  }

  get time(): number {
    return this.ticks * TICK;
  }

  /** Who sends the next thing thrown back, while somebody does. */
  get bouncing(): number | null {
    return this.reflect?.from ?? null;
  }

  /** The friends who are awake, from the back to the front. */
  get friends(): Body[] {
    return this.bodies.filter((b) => b.friend && b.energy > 0);
  }

  /** The foes still up, from the nearest to the furthest. */
  get foes(): Body[] {
    return this.line.map((i) => this.bodies[i]!).filter((b) => b.energy > 0);
  }

  foe(b: Body): FoeDef {
    return this.def.foes[b.kind]!;
  }

  /** How full a friend's trick is, 0 to 1. */
  charged(i: number): number {
    const b = this.bodies[i]!;
    return Math.min(1, b.charge / this.def.friends[b.kind]!.charge);
  }

  ready(i: number): boolean {
    const b = this.bodies[i];
    return !this.over && !!b?.friend && b.energy > 0 && this.charged(i) >= 1 - EPS;
  }

  /** In how many real seconds the warning lands: its own clock runs slower while whoever gathers itself is slowed. */
  landsIn(): number {
    const { left } = this.warning ?? { left: Infinity };
    const each = this.foes.filter((f) => f.telling).map((f) => {
      const pace = this.speed(f);
      const slowed = f.slow?.left ?? 0;
      return left <= slowed * pace ? left / pace : slowed + left - slowed * pace;
    });
    return Math.min(Infinity, ...each);
  }

  /**
   * How what gathers itself now goes, if a friend's trick goes off as soon as it can before it lands,
   * or nobody's (null). It is played out on a copy, so advice is what is so, not a rule of thumb.
   * `heat`: the same of the hot squares, until they puff.
   */
  ahead(friend: number | null, heat = false): Ahead | null {
    const w = heat ? this.heat : this.warning;
    if (!w || this.over) return null;
    const cause: Cause = heat ? 'heat' : this.warning!.act.do;
    const { def, ...rest } = this;
    const b = Object.assign(Object.create(Battle.prototype) as Battle, structuredClone(rest), { def });
    const tellers = this.foes.filter((f) => f.telling).map((f) => f.id);
    // Only this one's trick is asked about.
    for (const f of b.friends) if (f.id !== friend) Object.assign(f, { charge: 0, ready: 0 });
    const seen: BattleEvent[] = [];
    let used = false;
    // Until it has landed or was stopped, however long that takes whoever is slowed.
    const next = () => (heat ? b.heat : b.warning);
    const coming = next();
    for (let i = 0; i < LONGEST && next() === coming && !b.over; i++) {
      const now = !used && friend !== null && b.ready(friend);
      if (now) used = true;
      seen.push(...b.step(now ? [friend] : []));
    }
    const sum = (of: (e: BattleEvent) => number) => seen.reduce((n, e) => n + of(e), 0);
    return {
      used,
      harm: sum((e) => (e.type === 'hit' && e.cause === cause ? e.amount : 0)),
      poured: sum((e) => (e.type === 'heal' && e.from >= this.bodies.findIndex((x) => !x.friend) ? e.amount : 0)),
      eased: sum((e) => (e.type === 'heal' && e.from === friend ? e.amount : 0)),
      struck: seen.some((e) => e.type === 'hit' && e.cause === 'trick' && tellers.includes(e.to)),
      sleepiest: b.weakest([...b.friends].reverse())?.id ?? null,
    };
  }

  /** One tick; `taps`: the friends whose tricks the player used. */
  step(taps: readonly number[] = []): BattleEvent[] {
    const events: BattleEvent[] = [];
    if (this.over) return events;
    const { rules } = this.def;
    this.ticks++;
    for (const b of this.bodies) this.wear(b, events);
    this.bubble(events);
    for (const i of taps)
      if (this.ready(i)) {
        this.tapped = this.time;
        this.use(this.bodies[i]!, events);
      }
    const patience = this.time - this.tapped < rules.tapLasts ? rules.patienceTapped : rules.patience;
    for (const b of this.friends) {
      if (this.over) break;
      b.charge += TICK;
      if (!this.ready(b.id)) continue;
      b.ready += TICK;
      if (b.ready > patience + EPS) this.use(b, events);
    }
    for (const l of this.later.filter((x) => this.time >= x.at - EPS)) this.healWeakest(l.from, l.amount, events);
    this.later = this.later.filter((x) => this.time < x.at - EPS);
    if (this.reflect && (this.reflect.left -= TICK) <= EPS) {
      const { from, heal } = this.reflect;
      this.reflect = null;
      this.healWeakest(from, heal, events);
    }
    if (!this.over) this.squares(events);
    if (!this.over) this.foesTurn(events);
    const harder = Math.max(0, Math.floor((this.time - rules.long.after) / rules.long.every + EPS));
    for (const b of [...this.friends, ...this.foes]) this.ordinary(b, harder, events);
    return events;
  }

  /** What was put on somebody wears off. */
  private wear(b: Body, events: BattleEvent[]): void {
    for (const k of ['slow', 'shield', 'haste'] as const) {
      const e = b[k];
      if (!e || (e.left -= TICK) > EPS) continue;
      b[k] = null;
      if (k === 'shield' && !b.friend) events.push({ type: 'popped', who: b.id });
    }
  }

  /** How often something the place does every so often has come round by now; null: not in this tick. */
  private round(first: number, every: number): number | null {
    const since = Math.round((this.time - first) / TICK);
    const each = Math.round(every / TICK);
    return since >= 0 && since % each === 0 ? since / each : null;
  }

  private bubble(events: BattleEvent[]): void {
    const { place } = this.def;
    if (place?.do !== 'bubble' || this.round(place.first, place.every) === null) return;
    const to = this.foes[0];
    if (!to) return;
    to.shield = { amount: place.amount, left: place.seconds };
    events.push({ type: 'part', to: to.id, part: 'shield' });
  }

  private squares(events: BattleEvent[]): void {
    const { place } = this.def;
    if (place?.do !== 'squares') return;
    const { first, every, tell, amount, slots } = place;
    if (this.heat) this.heat.left = Math.max(0, this.heat.left - TICK);
    const told = this.round(first - tell, every);
    if (told !== null) {
      this.heat = { slots: slots[told % slots.length]!, left: tell };
      events.push({ type: 'heat', slots: this.heat.slots, seconds: tell });
    }
    const now = this.round(first, every);
    if (now === null) return;
    const hot = slots[now % slots.length]!;
    this.heat = null;
    events.push({ type: 'puff', slots: hot });
    for (const i of hot) this.hit(null, this.bodies[i]!, amount, 'heat', events);
  }

  private speed(b: Body): number {
    return b.friend ? 1 + (b.haste?.by ?? 0) : 1 - (b.slow?.by ?? 0);
  }

  private ordinary(b: Body, harder: number, events: BattleEvent[]): void {
    if (this.over || b.energy <= 0 || b.stun > EPS || b.telling || b.shut > EPS) return;
    const tap = b.friend ? this.def.rules.tap : this.foe(b).tap;
    if (!tap || ('alone' in tap && tap.alone && this.foes.length > 1)) return;
    b.tap -= TICK * this.speed(b);
    if (b.tap > EPS) return;
    b.tap += tap.every;
    const to = b.friend ? this.foes[0] : this.friends.at(-1);
    if (to) this.hit(b, to, tap.amount * b.power + harder, 'tap', events);
  }

  private foesTurn(events: BattleEvent[]): void {
    for (const b of this.foes) {
      if (b.stun > EPS) {
        b.stun -= TICK;
        continue;
      }
      const by = TICK * this.speed(b);
      b.clock += by;
      const { shell } = this.foe(b);
      if (!shell) continue;
      if (b.shut > EPS) {
        b.shut -= by;
        if (b.shut <= EPS) events.push({ type: 'shell', who: b.id, shut: false });
      } else if (b.clock >= b.shellDue - EPS) {
        b.shut = shell.seconds;
        b.shellDue += shell.every;
        events.push({ type: 'shell', who: b.id, shut: true });
      }
    }
    const w = this.warning;
    if (w) {
      const tellers = this.foes.filter((b) => b.telling);
      w.left -= TICK * Math.max(0, ...tellers.map((b) => this.speed(b)));
      if (!tellers.length) this.warning = null;
      else if (w.left <= EPS) {
        this.warning = null;
        for (const b of tellers) {
          b.telling = false;
          this.act(b, w, events);
        }
      }
    }
    if (!this.warning && !this.over) this.gather(events);
  }

  /** The next to gather itself, one kind at a time: the biggest first, and nothing that would run into it. */
  private gather(events: BattleEvent[]): void {
    const foes = this.foes.filter((b) => b.stun <= EPS && b.shut <= EPS);
    let best: { b: Body; i: number; act: Act } | null = null;
    for (const b of foes)
      this.foe(b).acts.forEach((act, i) => {
        if (b.clock < b.due[i]! - EPS || (act.do === 'pour' && this.foes.length < 2)) return;
        const bigger = this.foes.some((o) => this.foe(o).acts.some((a, k) => RANK[a.do] > RANK[act.do] && o.due[k]! < o.clock + act.tell - EPS));
        if (!bigger && (!best || RANK[act.do] > RANK[best.act.do])) best = { b, i, act };
      });
    if (!best) return;
    const { b, i, act } = best as { b: Body; i: number; act: Act };
    // The peas bounce together.
    const together = foes.filter((o) => o.kind === b.kind && o.clock >= o.due[i]! - EPS);
    for (const o of together) {
      o.telling = true;
      o.due[i] = Math.max(o.due[i]! + act.every, o.clock);
    }
    const at = act.do === 'throw' ? (this.friends[0]?.id ?? null) : act.do === 'bounce' ? (this.friends.at(-1)?.id ?? null) : null;
    this.warning = { act, left: act.tell, at };
    events.push({ type: 'warning', foes: together.map((o) => o.id), act: act.do, seconds: act.tell, at });
  }

  private act(b: Body, w: Warning, events: BattleEvent[]): void {
    if (this.over || b.energy <= 0) return;
    const { act } = w;
    if (act.do === 'pour') {
      const other = this.weakest(this.foes.filter((o) => o !== b));
      if (other) this.heal(b.id, other, act.amount, events);
      return;
    }
    if (act.do === 'jump') {
      for (const f of this.friends) this.hit(b, f, act.amount * b.power, 'jump', events);
      return;
    }
    const aimed = w.at === null ? undefined : this.bodies[w.at];
    const to = aimed && aimed.energy > 0 ? aimed : act.do === 'throw' ? this.friends[0] : this.friends.at(-1);
    if (!to) return;
    if (act.do === 'throw' && this.reflect) {
      const { from, amount } = this.reflect;
      this.reflect = null;
      this.hit(this.bodies[from]!, b, amount, 'back', events);
    } else this.hit(b, to, act.amount * b.power, act.do, events);
  }

  /** `from`: null for the place itself. */
  private hit(from: Body | null, to: Body, amount: number, cause: Cause, events: BattleEvent[]): void {
    if (this.over || to.energy <= 0) return;
    const n = amount * (to.shut > EPS ? this.foe(to).shell!.takes : 1);
    const kept = Math.min(to.shield?.amount ?? 0, n);
    const popped = !!to.shield && (to.shield.amount -= kept) <= EPS;
    if (popped) to.shield = null;
    events.push({ type: 'hit', from: from?.id ?? PLACE, to: to.id, amount: n - kept, kept, cause });
    if (popped && !to.friend) events.push({ type: 'popped', who: to.id });
    to.energy = Math.max(0, to.energy - (n - kept));
    if (to.energy > EPS) return;
    Object.assign(to, { energy: 0, charge: 0, ready: 0, telling: false, shut: 0, shield: null, slow: null, haste: null, stun: 0 });
    events.push({ type: 'down', who: to.id });
    if (!this.foes.length || !this.friends.length) {
      this.over = this.foes.length ? 'lost' : 'won';
      events.push({ type: 'over', won: this.over === 'won' });
    }
  }

  private heal(from: number, to: Body, amount: number, events: BattleEvent[]): void {
    const n = Math.min(amount, to.most - to.energy);
    to.energy += n;
    events.push({ type: 'heal', from, to: to.id, amount: n });
  }

  private healWeakest(from: number, amount: number, events: BattleEvent[]): void {
    const to = this.weakest([...this.friends].reverse());
    if (to && !this.over) this.heal(from, to, amount, events);
  }

  private weakest(of: Body[]): Body | undefined {
    return of.reduce<Body | undefined>((a, b) => (!a || b.energy / b.most < a.energy / a.most - EPS ? b : a), undefined);
  }

  private aimed(aim: Aim): Body[] {
    const { foes } = this;
    if (aim === 'all') return foes;
    if (aim === 'others') return foes.slice(1);
    if (aim === 'back') return foes.slice(-1);
    return aim === 'warning' && foes.some((b) => b.telling) ? foes.filter((b) => b.telling).slice(0, 1) : foes.slice(0, 1);
  }

  private use(b: Body, events: BattleEvent[]): void {
    let { parts } = this.def.friends[b.kind]!;
    const echo = parts.find((p) => p.do === 'echo');
    if (echo) {
      const { last } = this;
      parts = last ? last.parts.map((p) => scaled(p, echo.share)) : [{ do: 'heal', to: 'friends', amount: echo.heal }];
      events.push(last ? { type: 'trick', who: b.id, echo: last.kind } : { type: 'trick', who: b.id });
    } else {
      this.last = { kind: b.kind, parts };
      events.push({ type: 'trick', who: b.id });
    }
    Object.assign(b, { charge: 0, ready: 0, used: true });
    this.parts(b, parts.map((p) => scaled(p, b.power, false)), events);
    const { pair } = this;
    if (pair && !this.paired && !this.over && pair.ids.every((i) => this.bodies[i]!.used && this.bodies[i]!.energy > 0)) this.together(pair, events);
  }

  private parts(b: Body, parts: Part[], events: BattleEvent[]): void {
    // Aimed before anything falls: a first one that goes down doesn't send the rest elsewhere.
    const aims = new Map<Aim, Body[]>((['front', 'back', 'warning', 'others', 'all'] as const).map((a) => [a, this.aimed(a)]));
    const alone = this.foes.length < 2;
    for (const p of parts) {
      if (this.over) return;
      const at = 'to' in p && p.do !== 'heal' ? aims.get(p.to)!.filter((o) => o.energy > 0) : [];
      if (p.do === 'hit') for (const o of at) this.hit(b, o, p.amount, 'trick', events);
      else if (p.do === 'roll') aims.get('all')!.forEach((o, i) => this.hit(b, o, p.amounts[Math.min(i, p.amounts.length - 1)]!, 'trick', events));
      else if (p.do === 'stun') for (const o of at) this.stun(o, p.seconds, events);
      else if (p.do === 'slow') {
        if (p.alone && !alone) continue;
        for (const o of at) {
          o.slow = { by: p.by, left: p.seconds };
          events.push({ type: 'part', to: o.id, part: 'slow' });
        }
      } else if (p.do === 'shoo' || p.do === 'fetch') {
        const o = aims.get(p.do === 'shoo' ? 'front' : 'back')![0];
        if (!o || o.energy <= 0) continue;
        if (!alone) {
          const rest = this.line.filter((i) => i !== o.id);
          this.line = p.do === 'shoo' ? [...rest, o.id] : [o.id, ...rest];
          this.stop(o, events);
          events.push({ type: 'moved', who: o.id });
        }
        if (p.do === 'fetch' && this.foe(o).acts.some((a) => a.do === 'throw')) this.stun(o, p.stun, events);
      } else if (p.do === 'heal') {
        if (p.after) this.later.push({ at: this.time + p.after, from: b.id, amount: p.amount });
        else if (p.to === 'weakest') this.healWeakest(b.id, p.amount, events);
        else for (const f of this.friends) this.heal(b.id, f, p.amount, events);
      } else if (p.do === 'shield') this.shield(p.amount, p.seconds, events);
      else if (p.do === 'haste')
        for (const f of this.friends) {
          f.haste = { by: p.by, left: p.seconds };
          if (f !== b) f.charge += p.charge;
          events.push({ type: 'part', to: f.id, part: 'haste' });
        }
      else if (p.do === 'reflect') {
        this.reflect = { left: p.seconds, amount: p.amount, heal: p.heal, from: b.id };
        events.push({ type: 'part', to: b.id, part: 'reflect' });
      }
    }
  }

  private shield(amount: number, seconds: number, events: BattleEvent[]): void {
    for (const f of this.friends) {
      f.shield = { amount: Math.max(amount, f.shield?.amount ?? 0), left: Math.max(seconds, f.shield?.left ?? 0) };
      events.push({ type: 'part', to: f.id, part: 'shield' });
    }
  }

  private stun(o: Body, seconds: number, events: BattleEvent[]): void {
    o.stun = Math.max(o.stun, seconds);
    events.push({ type: 'part', to: o.id, part: 'stun' });
    this.stop(o, events);
  }

  /** What it was gathering for is off. */
  private stop(o: Body, events: BattleEvent[]): void {
    if (!o.telling) return;
    o.telling = false;
    if (!this.foes.some((f) => f.telling)) this.warning = null;
    events.push({ type: 'stopped', who: o.id });
  }

  private together(pair: { ids: [number, number]; result: KidId }, events: BattleEvent[]): void {
    this.paired = true;
    events.push({ type: 'pair', who: pair.ids, result: pair.result });
    const by = this.bodies[pair.ids[0]]!;
    const { pairs, moves } = this.def;
    const move = moves[pair.result]!;
    for (const o of move === 'all' ? this.foes : this.foes.slice(0, 1)) this.hit(by, o, pairs[move].hit, 'pair', events);
    if (this.over) return;
    if (move === 'shield') this.shield(pairs.shield.shield, pairs.shield.seconds, events);
    else if (move === 'heal') for (const f of this.friends) this.heal(by.id, f, pairs.heal.heal, events);
  }
}

/** A part so many times as strong; `times`: what it does for a time too. */
function scaled(p: Part, by: number, times = true): Part {
  const t = times ? by : 1;
  if (p.do === 'hit') return { ...p, amount: p.amount * by };
  if (p.do === 'roll') return { ...p, amounts: p.amounts.map((a) => a * by) };
  if (p.do === 'heal') return { ...p, amount: p.amount * by };
  if (p.do === 'shield') return { ...p, amount: p.amount * by, seconds: p.seconds * t };
  if (p.do === 'stun') return { ...p, seconds: p.seconds * t };
  if (p.do === 'slow') return { ...p, seconds: p.seconds * t };
  if (p.do === 'fetch') return { ...p, stun: p.stun * t };
  if (p.do === 'haste') return { ...p, seconds: p.seconds * t, charge: p.charge * t };
  if (p.do === 'reflect') return { ...p, amount: p.amount * by, heal: p.heal * by, seconds: p.seconds * t };
  return p;
}
