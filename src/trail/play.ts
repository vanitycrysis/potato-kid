import { content } from '../content';
import trailJson from '../content/trail.json';
import type { KidId } from '../content/types';
import { createRng } from '../sim/rng';
import type { Battle, Member, Tap } from './battle';
import type { TrailDef } from './types';
import { Walk } from './walk';

// `npm run trail`: every team of four on the trail, by players who never tap and players who tap at
// the right moment (D-131). No four may win everywhere, and hearts count for more than tier.

export const trail = trailJson as unknown as TrailDef;
const STEP = 0.1;
const tierOf = new Map(content.kids.map((k) => [k.id, k.tier]));
const found = new Map(content.recipes.flatMap((r) => [[`${r.a}|${r.b}`, r.result], [`${r.b}|${r.a}`, r.result]]));
export const makes = (a: KidId, b: KidId): KidId | null => found.get(`${a}|${b}`) ?? null;
export const nobodyMakes = (): null => null;

export const member = (kind: KidId, hearts: number): Member => ({ kind, hearts, tier: tierOf.get(kind) ?? 1, energy: 1 });
/** The sturdiest in front, as anybody would after a try or two. */
export const inOrder = (kinds: readonly KidId[]): KidId[] => [...kinds].sort((a, b) => trail.friends[b]!.energy - trail.friends[a]!.energy);

export type Player = (b: Battle) => Tap[];
export const watcher: Player = () => [];
/** Keeps an ability for its moment: what stops or bears a big hit for that hit, a rest for the tired. */
export const player: Player = (b) => {
  const enemies = b.up('enemy');
  const friends = b.up('friend');
  const big = enemies.some((e) => e.gather !== null);
  const soon = enemies.some((e) => e.gather !== null && e.gather < 1.2);
  const later = enemies.some((e) => e.gather === null && b.enemy(e).tricks.some((t) => t.do === 'gather'));
  const shut = enemies[0]?.shut ?? false;
  const taps: Tap[] = [];
  let stopped = false;
  for (const f of friends) {
    if (!b.ready(f.id)) continue;
    const parts = b.friend(f).ability.parts;
    const has = (...d: string[]) => parts.some((p) => d.includes(p.do));
    let now: boolean;
    if (has('stun', 'push')) now = big ? soon && !stopped : !later;
    else if (has('muddle')) now = big ? soon && !stopped : !later && enemies.length > 1;
    else if (has('shield', 'bounce', 'guard') && !has('heal')) now = big ? soon && !stopped : !later;
    else if (has('heal')) now = friends.some((o) => o.energy / o.most < 0.6);
    else now = !(shut && parts.some((p) => 'to' in p && p.to === 'front'));
    if (now) {
      taps.push(f.id);
      if (big && has('stun', 'push')) stopped = true;
    }
  }
  if (b.pairReady && !shut) taps.push('pair');
  return taps;
};

export interface Outcome {
  /** The furthest stop done, 0 for none, and whether the end was reached. */
  best: number;
  /** Seconds each stop took on average, and stops done in the time. */
  seconds: number;
  done: number;
  naps: number;
}

export function walkFor(team: Member[], seconds: number, who: Player, seed: number, pairs = makes): Outcome {
  const w = new Walk(trail, Walk.start(trail, team), createRng(seed), pairs);
  let [best, fought, done, naps] = [0, 0, 0, 0];
  for (let t = 0; t < seconds; t += STEP) {
    const taps = w.state.phase === 'fight' && w.battle ? who(w.battle) : [];
    if (w.state.phase === 'fight') fought += STEP;
    for (const e of w.step(STEP, taps)) {
      if (e.type === 'stopDone') {
        best = Math.max(best, e.stop + 1);
        done++;
        if (e.last) return { best, seconds: fought / done, done, naps };
      } else if (e.type === 'napping') naps++;
    }
  }
  return { best, seconds: fought / Math.max(1, done + naps), done, naps };
}

export function teams(kinds: readonly KidId[] = Object.keys(trail.friends)): KidId[][] {
  const out: KidId[][] = [];
  const pick = (from: number, list: KidId[]) => {
    if (list.length === trail.rules.team) return void out.push(inOrder(list));
    for (let i = from; i < kinds.length; i++) pick(i + 1, [...list, kinds[i]!]);
  };
  pick(0, []);
  return out;
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const at = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))]!;

export function report(minutes = 15): string {
  const all = teams();
  const lines = [`${all.length} teams, ${minutes} minutes each, two seeds; stop reached of ${trail.stops.length}`];
  const run = (hearts: number, who: Player, pairs = makes) =>
    all.map((t) => {
      const o = [1, 2].map((seed) => walkFor(t.map((k) => member(k, hearts)), minutes * 60, who, seed, pairs));
      return { t, best: mean(o.map((x) => x.best)), seconds: mean(o.map((x) => x.seconds)), end: o.filter((x) => x.best === trail.stops.length).length / 2 };
    });
  for (const hearts of [0, 1, 2, 3, 5])
    for (const [name, who] of [['watching', watcher], ['tapping', player]] as const) {
      const r = run(hearts, who);
      const best = r.map((x) => x.best);
      lines.push(`${hearts} hearts, ${name}: worst ${at(best, 0)}, middle ${at(best, 0.5)}, best ${at(best, 1)}; to the end ${Math.round(100 * mean(r.map((x) => x.end)))}%; a stop ${mean(r.map((x) => x.seconds)).toFixed(1)} s`);
      if ((hearts === 2 || hearts === 3) && name === 'tapping') {
        const kinds = Object.keys(trail.friends);
        const with_ = kinds.map((k) => [k, mean(r.filter((x) => x.t.includes(k)).map((x) => x.best)) - mean(r.filter((x) => !x.t.includes(k)).map((x) => x.best))] as const);
        lines.push('   with one, stops more: ' + with_.sort((a, b) => b[1] - a[1]).map(([k, d]) => `${k} ${d >= 0 ? '+' : ''}${d.toFixed(2)}`).join(', '));
        lines.push('   best: ' + [...r].sort((a, b) => b.best - a.best || b.end - a.end).slice(0, 3).map((x) => `${x.t.join('+')} ${x.best}`).join('; '));
        lines.push('   worst: ' + [...r].sort((a, b) => a.best - b.best).slice(0, 3).map((x) => `${x.t.join('+')} ${x.best}`).join('; '));
      }
    }
  const none = run(2, player, nobodyMakes);
  lines.push(`2 hearts, tapping, no recipes found: middle ${at(none.map((x) => x.best), 0.5)}`);
  return lines.join('\n');
}
