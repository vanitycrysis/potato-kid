import type { TrailWords } from '../content/artData';
import type { KidId } from '../content/types';
import type { Battle, BattleEvent } from '../trail/battle';
import type { Find, TrailDef } from '../trail/types';

// What the trail says while it is watched (D-137): Astra's words, chosen by what happens. Nothing here
// names a trick that no friend on the way has.

/** A word's gaps filled: `{who}` and the like. */
export const fill = (text: string, by: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (all, k: string) => String(by[k] ?? all));

/** "Pepper, Cobb and Pollen"; three of a kind are named once. */
export function together(names: readonly string[], plural: (name: string) => string = (n) => `the ${n}s`): string {
  const each = [...new Set(names)].map((n) => (names.filter((m) => m === n).length > 1 ? plural(n) : n));
  return each.length < 2 ? (each[0] ?? '') : `${each.slice(0, -1).join(', ')} and ${each.at(-1)}`;
}

export interface Said {
  /** The line above the lane. */
  cue?: string;
  /** The line under it. */
  line?: string;
}

export interface Names {
  words: TrailWords;
  def: TrailDef;
  kid: (kind: KidId) => string;
}

/** A foe at most this long in a warning, or it says it without the name. */
const LONGEST = 26;

/** What lands next: a foe's act, or the hot squares under friends who are awake (D-139). */
export function coming(battle: Battle): { heat: boolean; left: number; tell: number } | null {
  const { heat, warning } = battle;
  const place = battle.def.place;
  const act = warning && battle.foes.some((f) => f.telling) ? { heat: false, left: warning.left, tell: warning.act.tell } : null;
  if (!heat || place?.do !== 'squares' || !hotOnes(battle)) return act;
  return act && act.left <= heat.left ? act : { heat: true, left: heat.left, tell: place.tell };
}

/** How many who are awake stand on a hot square. */
const hotOnes = (battle: Battle): number => battle.heat?.slots.filter((i) => battle.bodies[i]!.energy > 0).length ?? 0;

/** The warning over the lane while something gathers itself. */
export function warningLine(n: Names, battle: Battle): string {
  const { warning } = battle;
  if (coming(battle)?.heat) return n.words.captions[hotOnes(battle) > 1 ? 'twoHot' : 'oneHot']!;
  const foe = battle.foes.find((f) => f.telling);
  if (!warning || !foe) return '';
  const w = n.words.foes[foe.kind]!;
  // The second of a pair of landings, close behind the first.
  const twice = n.def.foes[foe.kind]!.acts.filter((a) => a.do === warning.act.do);
  if (twice.length > 1 && warning.act.tell < twice[0]!.tell) return n.words.captions.second!;
  const own = w.tells?.[warning.act.do];
  if (own) return own;
  const who = warning.act.do === 'throw' && warning.at !== null ? n.kid(battle.bodies[warning.at]!.kind) : '';
  const line = fill(w.tell, { who });
  return line.length <= LONGEST || !w.tellBack ? line : w.tellBack;
}

/** What helps against it, by a friend who is awake and has it ready in time; '' when nobody has. */
export function adviceLine(n: Names, battle: Battle): string {
  if (coming(battle)?.heat) return coolLine(n, battle);
  const { warning } = battle;
  if (!warning) return '';
  const foe = battle.foes.find((f) => f.telling);
  const w = n.words;
  const own = w.foes[foe?.kind ?? '']?.advice?.[warning.act.do];
  const lines = { ...w.advice[warning.act.do], ...own };
  const without = battle.ahead(null);
  if (!foe || !without) return '';
  const able = battle.friends.filter((b) => {
    if (!lines[b.kind]) return false;
    const { charge, parts } = n.def.friends[b.kind]!;
    if (charge - b.charge > warning.left) return false;
    // A sip kept for afterwards: it goes to the one who was hit only if that one is the sleepiest then.
    if (lines[b.kind] === w.captions.afterDrop) return warning.at !== null && without.sleepiest === warning.at;
    const then = battle.ahead(b.id)!;
    if (then.harm < without.harm - 1 || then.poured < without.poured - 1) return true;
    if (parts.some((p) => p.do === 'heal') && then.eased > 1) return true;
    return then.struck && parts.every((p) => p.do === 'hit' || p.do === 'heal');
  });
  const best = able.sort((a, b) => b.charge / n.def.friends[b.kind]!.charge - a.charge / n.def.friends[a.kind]!.charge)[0];
  return best ? lines[best.kind]! : '';
}

/** What helps on hot squares, in the same way. */
function coolLine(n: Names, battle: Battle): string {
  const { captions } = n.words;
  const without = battle.ahead(null, true)!;
  if (without.harm < 1) return hotOnes(battle) > 1 ? captions.bothCovered! : captions.covered!;
  const lines: Record<string, string> = { stone: captions.wallBoth!, builder: captions.brickBoth!, quilt: captions.tuckPuff! };
  const best = battle.friends.find((b) => lines[b.kind] && battle.ahead(b.id, true)!.harm < without.harm - 1);
  return best ? lines[best.kind]! : captions.steamNote!;
}

/** What a step of the fight has to say, the most important last. */
export function saidOf(n: Names, battle: Battle, team: readonly KidId[], events: readonly BattleEvent[]): Said {
  const { captions, friends, foes } = n.words;
  let said: Said = {};
  // Two moving together are the news, whatever else happens in that step.
  const paired = events.some((e) => e.type === 'pair');
  const kindOf = (id: number) => battle.bodies[id]!.kind;
  for (const [i, e] of events.entries()) {
    if (e.type === 'trick') {
      if (paired) continue;
      const kind = e.echo ?? team[e.who]!;
      const cue = `${friends[team[e.who]!]!.trick}!`;
      const parts = n.def.friends[kind]?.parts ?? [];
      const line = e.echo
        ? captions.echo
        : parts.some((p) => p.do === 'shield')
          ? captions.covered
          : parts.some((p) => p.do === 'haste')
            ? captions.faster
            : parts.some((p) => p.do === 'shoo')
              ? captions.pushed
              : parts.some((p) => p.do === 'fetch')
                ? captions.pulled
                : parts.some((p) => p.do === 'heal')
                  ? captions.healed
                  : parts.some((p) => p.do === 'slow')
                    ? captions.slowed
                    : undefined;
      said = { cue, ...(line ? { line } : {}) };
    } else if (e.type === 'stopped') said = { ...said, line: kindOf(e.who) === 'cobb' ? captions.missed! : captions.stopped! };
    else if (e.type === 'pair') {
      const move = n.def.moves[e.result]!;
      said = { cue: `${n.kid(team[e.who[0]]!)} + ${n.kid(team[e.who[1]]!)} · ${n.kid(e.result)}!`, line: captions[`together${move[0]!.toUpperCase()}${move.slice(1)}`]! };
    } else if (e.type === 'hit' && e.cause === 'back') said = { cue: fill(captions.backAt!, { who: foes[kindOf(e.to)]!.name }) };
    else if (e.type === 'hit' && e.cause === 'jump' && !events.slice(0, i).some((x) => x.type === 'hit' && x.cause === 'jump')) {
      const all = events.filter((x) => x.type === 'hit' && x.cause === 'jump');
      if (all.every((x) => x.type === 'hit' && x.amount < 1)) said = { cue: captions.caught!, line: captions.blocked! };
    } else if (e.type === 'shell' && e.shut) said = { ...said, cue: said.cue ?? foes[kindOf(e.who)]!.tell, line: n.words.advice.shut };
    else if (e.type === 'part' && e.part === 'shield' && e.to >= team.length) said = { cue: said.cue ?? captions.bubble!, line: said.line ?? captions.waitPop! };
    else if (e.type === 'puff') said = { ...said, line: said.line ?? captions.cool! };
    else if (e.type === 'popped') said = { ...said, cue: said.cue ?? captions.pop! };
    else if (e.type === 'down' && e.who < team.length && !paired) said = { ...said, line: fill(captions.napping!, { who: n.kid(team[e.who]!) }) };
  }
  return said;
}

/** A find in a few words: "Beetle cart", "1 bite of apple". */
export function findLine(f: Find, words: TrailWords, food: (id: string) => string, piece: (id: string) => string, kid: (id: string) => string): string {
  const c = words.captions;
  if ('food' in f) return fill(c.bite!, { food: food(f.food).toLowerCase() });
  if ('materials' in f) return f.materials === 1 ? c.material! : fill(c.materials!, { count: f.materials });
  if ('clue' in f) return c.clue!;
  if ('seed' in f) return c.seed!;
  if ('kid' in f) return kid(f.kid);
  if ('special' in f) return kid(f.special);
  return piece(f.piece);
}
