import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { trailWords } from '../content/artData';
import type { KidId } from '../content/types';
import type { TrailDef } from '../trail/types';
import { Battle, type BattleEvent, type Member } from '../trail/battle';
import { adviceLine, coming, fill, findLine, saidOf, together, warningLine, type Names } from './trailWords';

const words = trailWords!;
const defs: TrailDef[] = content.trail!.trails.map((t) => ({ ...content.trail!, ...t }));
const def = defs[0]!;
const names: Names = { words, def, kid: (k) => content.kids.find((x) => x.id === k)!.name.replace(/ Kid$/, '') };
const team = (kinds: KidId[]): Member[] => kinds.map((kind) => ({ kind, hearts: 0, tier: 1 }));
/** A fight, stepped until `when`. */
function until(kinds: KidId[], stop: number, when: (b: Battle, e: BattleEvent[]) => boolean, pair: ConstructorParameters<typeof Battle>[3] = null): { battle: Battle; events: BattleEvent[] } {
  const battle = new Battle(def, team(kinds), stop, pair);
  for (let i = 0; i < 2000 && !battle.over; i++) {
    const events = battle.step([]);
    if (when(battle, events)) return { battle, events };
  }
  throw new Error('never');
}

describe('the trail’s words (D-137)', () => {
  it('has words for every friend, opponent, move and stop the rules know', () => {
    for (const k of Object.keys(def.friends)) expect(words.friends[k]?.trick, k).toBeTruthy();
    for (const d of defs) {
      for (const s of d.stops) for (const [k] of s.foes) expect(words.foes[k]?.tell, k).toBeTruthy();
      expect(words.places?.[d.id]?.name, d.id).toBeTruthy();
      expect(!!words.places?.[d.id]?.twist, d.id).toBe(!!d.place);
      const first = d.id.split('_')[0]!.replace(/^./, (x) => x.toUpperCase());
      if (d.after) expect([words.captions[`lock${first}`], words.captions[`open${first}`]], d.id).not.toContain(undefined);
      for (const s of d.stops) if ('special' in s.find) expect(words.captions[`${s.find.special.split('_')[0]}Line`], s.find.special).toBeTruthy();
    }
    for (const m of new Set(Object.values(def.moves))) expect([words.pairs[m], words.captions[`together${m[0]!.toUpperCase()}${m.slice(1)}`]], m).not.toContain(undefined);
  });

  it('names who comes, and three of a kind once', () => {
    expect(together(['Cobb'])).toBe('Cobb');
    expect(together(['Pepper', 'Cobb', 'Pollen'])).toBe('Pepper, Cobb and Pollen');
    expect(together(['Pipkin', 'Pipkin', 'Pipkin'])).toBe('the Pipkins');
    expect(fill('{who} aims at {who}, {what}', { who: 'Pepper' })).toBe('Pepper aims at Pepper, {what}');
  });

  it('every warning fits its paper, whoever it is for, and names nobody by a gap', () => {
    for (const [def, stop] of defs.flatMap((d) => d.stops.map((_, i) => [d, i] as const)))
      for (const four of [['plain', 'fire', 'firefighter', 'rubber_duck'], ['snowman', 'wind', 'kite', 'jelly']]) {
        const names: Names = { words, def, kid: (k) => content.kids.find((x) => x.id === k)!.name.replace(/ Kid$/, '') };
        const battle = new Battle(def, team(four), stop, null);
        for (let i = 0; i < 900 && !battle.over; i++) {
          battle.step([]);
          if (!battle.foes.some((f) => f.telling)) continue;
          const line = warningLine(names, battle);
          expect(line).not.toMatch(/[{}]|^$/);
          expect(line.length, line).toBeLessThanOrEqual(27);
        }
      }
  });

  it('gives advice only for a friend who is there, awake and ready in time', () => {
    const warned = (b: Battle) => !!b.warning;
    expect(adviceLine(names, until(['water', 'fire', 'kite', 'jelly'], 0, warned).battle)).toBe('');
    const { battle } = until(['water', 'fire', 'kite', 'plain'], 0, warned);
    const plain = battle.bodies[3]!;
    plain.charge = def.friends.plain!.charge;
    expect(adviceLine(names, battle)).toBe(words.advice.jump.plain);
    plain.charge = 0;
    expect(adviceLine(names, battle)).toBe('');
    plain.charge = def.friends.plain!.charge;
    plain.energy = 0;
    expect(adviceLine(names, battle)).toBe('');
  });

  it('gives only advice that holds, played out: nobody is told to stop what the trick does not stop (D-139)', () => {
    const lily = defs[1]!;
    const own: Names = { ...names, def: lily };
    /** What is said at stop `stop` as something gathers itself, with only `kind`’s trick lit. */
    const said = (kind: KidId, stop: number, act: string, spare = 2): Set<string> => {
      const four = [...['plain', 'fire', 'water', 'kite'].filter((k) => k !== kind).slice(0, 3), kind];
      const battle = new Battle(lily, team(four), stop, null);
      const lines = new Set<string>();
      for (let i = 0; i < 400 && !battle.over; i++) {
        battle.step([]);
        // Lit, and never used by itself.
        for (const b of battle.friends) Object.assign(b, { charge: b.kind === kind ? lily.friends[kind]!.charge : 0, ready: 0 });
        for (const b of battle.friends) b.energy = Math.max(b.energy, b.most / spare);
        if (battle.warning?.act.do === act) lines.add(adviceLine(own, battle));
      }
      return lines;
    };
    // Stop 6: Skim before Dart. Shoo moves Skim, and Dart throws all the same.
    expect([...said('wind', 5, 'throw')]).toEqual(['']);
    expect(said('dandelion', 5, 'throw')).toContain(words.advice.throw.dandelion);
    expect(said('rubber_duck', 5, 'throw')).toContain(words.foes.dart!.advice!.throw!.rubber_duck);
  });

  it('warns of hot squares, and says what covers both, only if it does (D-139)', () => {
    const toast = defs.find((d) => d.place?.do === 'squares')!;
    const own: Names = { ...names, def: toast };
    const hot = (four: KidId[], lit: KidId | null, asleep: number[] = []) => {
      const battle = new Battle(toast, team(four), 0, null);
      while (!battle.heat) {
        for (const b of battle.friends) Object.assign(b, { charge: 0, energy: b.most });
        battle.step([]);
      }
      battle.warning = null;
      for (const f of battle.foes) f.telling = false;
      for (const b of battle.friends) Object.assign(b, { charge: b.kind === lit ? toast.friends[b.kind]!.charge : 0, energy: asleep.includes(b.id) ? 0 : b.most });
      return battle;
    };
    const said = (...of: Parameters<typeof hot>) => [warningLine(own, hot(...of)), adviceLine(own, hot(...of))];
    const { twoHot, oneHot, wallBoth, brickBoth, tuckPuff, steamNote, bothCovered } = words.captions;
    expect(said(['plain', 'fire', 'stone', 'kite'], 'stone')).toEqual([twoHot, wallBoth]);
    expect(said(['plain', 'fire', 'builder', 'kite'], 'builder')).toEqual([twoHot, brickBoth]);
    expect(said(['plain', 'fire', 'quilt', 'kite'], 'quilt')).toEqual([twoHot, tuckPuff]);
    // Not ready, or no help there.
    expect(said(['plain', 'fire', 'stone', 'kite'], null)).toEqual([twoHot, steamNote]);
    expect(said(['plain', 'fire', 'stone', 'kite'], 'fire')).toEqual([twoHot, steamNote]);
    // Whoever sleeps feels nothing; with both asleep there is nothing to warn of.
    const [a, b] = hot(['plain', 'fire', 'stone', 'kite'], null).heat!.slots;
    expect(said(['plain', 'fire', 'stone', 'kite'], null, [a!])[0]).toBe(oneHot);
    expect(coming(hot(['plain', 'fire', 'stone', 'kite'], null, [a!, b!]))).toBeNull();
    const covered = hot(['plain', 'fire', 'stone', 'kite'], null);
    for (const f of covered.friends) f.shield = { amount: 60, left: 9 };
    expect(adviceLine(own, covered)).toBe(bothCovered);
  });

  it('warns of the squares first when a slowed foe lands after them (Codex review, #187)', () => {
    const toast = defs.find((d) => d.place?.do === 'squares')!;
    const battle = new Battle(toast, team(['plain', 'fire', 'stone', 'snow']), 11, null);
    while (!battle.warning || !battle.heat) {
      for (const b of battle.friends) Object.assign(b, { charge: 0, energy: b.most });
      battle.step([]);
    }
    [battle.warning.left, battle.heat.left] = [0.9, 1.1];
    expect(coming(battle)!.heat).toBe(false);
    battle.foes[0]!.slow = { by: 0.45, left: 5 };
    expect(battle.landsIn()).toBeCloseTo(0.9 / 0.55);
    expect(coming(battle)!.heat).toBe(true);
    // Slowed for only a moment more, it is there first after all.
    battle.foes[0]!.slow = { by: 0.45, left: 0.2 };
    expect(battle.landsIn()).toBeCloseTo(0.99);
    expect(coming(battle)!.heat).toBe(false);
    // And that is when it does land.
    const { warning } = battle;
    const from = battle.time;
    while (battle.warning === warning) battle.step([]);
    expect(battle.time - from).toBeCloseTo(1, 1);
  });

  it('still says what helps when whoever gathers itself is slowed (Codex review, #186)', () => {
    const lily = defs[1]!;
    const battle = new Battle(lily, team(['plain', 'fire', 'stone', 'snow']), 11, null);
    const lit = () => battle.friends.forEach((b) => Object.assign(b, { charge: b.kind === 'stone' ? lily.friends.stone!.charge : 0, ready: 0, energy: b.most }));
    while (battle.warning?.act.do !== 'jump') {
      lit();
      battle.step([]);
    }
    lit();
    // Two seconds and more to go at that pace: as long as a wall stands.
    const left = (battle.warning.left = 1.3);
    for (const f of battle.foes) Object.assign(f, { slow: { by: 0.45, left: 9 }, shield: null });
    expect(battle.ahead(null)!.harm).toBeGreaterThan(10);
    expect(battle.ahead(2)!.harm).toBeLessThan(battle.ahead(null)!.harm - 10);
    // Only a copy was played.
    expect(battle.warning.left).toBe(left);
    expect(adviceLine({ ...names, def: lily }, battle)).toBe(words.foes.admiral!.advice!.jump!.stone);
  });

  it('says a trick by its name, and what a team move is', () => {
    const four: KidId[] = ['fire', 'water', 'wind', 'stone'];
    const tricked = until(four, 2, (_, e) => e.some((x) => x.type === 'trick'));
    const who = tricked.events.find((x) => x.type === 'trick')!;
    expect(saidOf(names, tricked.battle, four, tricked.events).cue).toContain(words.friends[four[(who as { who: number }).who]!]!.trick);
    const paired = until(four, 2, (_, e) => e.some((x) => x.type === 'pair'), { who: ['fire', 'water'], result: 'steam' });
    expect(saidOf(names, paired.battle, four, paired.events).cue).toBe('Fire + Water · Steam!');
  });

  it('names each find', () => {
    const line = (f: Parameters<typeof findLine>[0]) => findLine(f, words, () => 'Apple', () => 'Beetle cart', () => 'Fire Kid');
    expect([line({ food: 'apple' }), line({ materials: 1 }), line({ materials: 3 }), line({ piece: 'beetle_cart' }), line({ kid: 'fire' })]).toEqual(['1 bite of apple', '1 Material', '3 Materials', 'Beetle cart', 'Fire Kid']);
  });
});
