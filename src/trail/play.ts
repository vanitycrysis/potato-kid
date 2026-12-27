import { content } from '../content';
import trailJson from '../content/trail.json';
import type { KidId } from '../content/types';
import { Battle, type Member, type Pair } from './battle';
import type { TrailDef } from './types';

// `npm run trail`: every team of four at every stop of the trail (D-131), by a player who only
// watches, one who taps a trick as soon as it is ready, and one who keeps it for its moment.

export const trail = trailJson as unknown as TrailDef;
const tierOf = new Map(content.kids.map((k) => [k.id, k.tier]));
const made = new Map(content.recipes.flatMap((r) => [[`${r.a}|${r.b}`, r.result], [`${r.b}|${r.a}`, r.result]]));

export const member = (kind: KidId, hearts = 0): Member => ({ kind, hearts, tier: tierOf.get(kind) ?? 1 });

/** Every pair of a team with a recipe that has a move here; `found`: whether the player knows it. */
export function pairsOf(team: readonly KidId[], found: (result: KidId) => boolean = () => true): Pair[] {
  const out: Pair[] = [];
  team.forEach((a, i) => {
    for (const b of team.slice(i + 1)) {
      const result = made.get(`${a}|${b}`);
      if (result && trail.moves[result] && found(result)) out.push({ who: [a, b], result });
    }
  });
  return out;
}

export type Player = (b: Battle) => number[];
export const watcher: Player = () => [];
export const eager: Player = (b) => b.friends.filter((f) => b.ready(f.id)).map((f) => f.id);
/** Keeps what stops or bears a big hit for that hit if it couldn't be ready again by then, energy for the tired. */
export const timed: Player = (b) => {
  const { foes, friends, warning: w } = b;
  const big = w?.act.do === 'jump' ? w : null;
  const next = Math.min(...foes.flatMap((f) => b.foe(f).acts.map((a, i) => (a.do === 'jump' ? f.due[i]! - f.clock + a.tell : Infinity))));
  const throws = foes.some((f) => b.foe(f).acts.some((a) => a.do === 'throw'));
  const taps: number[] = [];
  let answered = friends.some((f) => (f.shield?.amount ?? 0) > 20);
  for (const f of friends) {
    if (!b.ready(f.id)) continue;
    const { parts, charge } = trail.friends[f.kind]!;
    const has = (d: string) => parts.some((p) => p.do === d);
    const tired = friends.filter((o) => o.energy / o.most < 0.7).length;
    let now = !foes[0]?.shut || has('haste') || has('slow');
    if (has('stun') || has('shield')) now = big ? big.left < 1.2 && !answered : next > charge && (has('stun') || !!w);
    else if (has('heal')) now = has('heal') && tired > 0;
    else if (has('reflect')) now = w?.act.do === 'throw' || (!throws && tired > 0);
    if (!now) continue;
    taps.push(f.id);
    if (big && (has('stun') || has('shield'))) answered = true;
  }
  return taps;
};

export function fight(team: Member[], stop: number, who: Player, pair: Pair | null): { won: boolean; seconds: number; left: number } {
  const b = new Battle(trail, team, stop, pair);
  while (!b.over) b.step(who(b));
  return { won: b.over === 'won', seconds: b.time, left: b.friends.reduce((n, f) => n + f.energy / f.most, 0) / team.length };
}

export function teams(kinds: readonly KidId[] = Object.keys(trail.friends)): KidId[][] {
  const out: KidId[][] = [];
  const pick = (from: number, list: KidId[]) => {
    if (list.length === 4) return void out.push(list);
    for (let i = from; i < kinds.length; i++) pick(i + 1, [...list, kinds[i]!]);
  };
  pick(0, []);
  return out;
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (v: number) => `${Math.round(100 * v)}`.padStart(4);

export function report(): string {
  const all = teams();
  const kinds = Object.keys(trail.friends);
  const lines = [`${all.length} teams; of a hundred, how many get past each stop`, `${' '.repeat(22)}${trail.stops.map((_, i) => String(i + 1).padStart(4)).join('')}   all  seconds`];
  for (const hearts of [0, 2, 5])
    for (const [name, who] of [['watching', watcher], ['at once', eager], ['timed', timed]] as const) {
      const r = all.map((t) => ({ t, at: trail.stops.map((_, s) => fight(t.map((k) => member(k, hearts)), s, who, pairsOf(t)[0] ?? null)) }));
      const whole = r.filter((x) => x.at.every((o) => o.won));
      lines.push(`${`${hearts} hearts, ${name}`.padEnd(22)}${trail.stops.map((_, s) => pct(mean(r.map((x) => Number(x.at[s]!.won))))).join('')} ${pct(whole.length / r.length)}  ${mean(r.flatMap((x) => x.at.map((o) => o.seconds))).toFixed(1)}`);
      if (hearts === 2) {
        const won = (x: (typeof r)[number]) => x.at.filter((o) => o.won).length;
        const more = kinds.map((k) => [k, mean(r.filter((x) => x.t.includes(k)).map(won)) - mean(r.filter((x) => !x.t.includes(k)).map(won))] as const);
        lines.push(`   stops more with one: ${more.sort((a, b) => b[1] - a[1]).map(([k, d]) => `${k} ${d.toFixed(1)}`).join(', ')}`);
        lines.push(`   fewest: ${[...r].sort((a, b) => won(a) - won(b)).slice(0, 3).map((x) => `${x.t.join('+')} ${won(x)}`).join('; ')}`);
      }
    }
  return lines.join('\n');
}
