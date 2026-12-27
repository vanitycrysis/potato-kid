import type { VisitorArt } from '../content/artData';
import type { Content } from '../content/types';
import type { GameState } from '../sim/game';
import type { Business, Guest } from '../sim/visitors';
import type { Sky } from '../sim/weather';
import { formatExact } from './format';

// What a visitor at the arch says and asks (D-130). The words are Astra's: the lines in
// `visitors_v1.json`, the rest in `mockups-4/surprises/notes.md`, "Shared interface words".

export type Beat = keyof VisitorArt['lines'];
const BEATS: readonly Beat[] = ['arrival', 'asking', 'thanks', 'leaving'];
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export interface Row {
  /** An icon, or a decoration to picture. */
  picture: { icon: string } | { piece: string };
  title: string;
  line: string;
}

export interface Terms {
  rows: [Row, Row];
  /** Under the rows: where the gift goes, or why it can't be now. */
  foot: string;
  /** The button, what it says to a screen reader, and whether it can be pressed. */
  act: { face: string; label: string; ready: boolean };
  /** What the button does: its business now, or a way to it. */
  go: 'deal' | { seat: number } | { feed: number[] };
}

/** "Two", or "two" inside a sentence; past ten, figures. */
export function inWords(n: number, starts: boolean): string {
  const w = NUMBERS[n];
  return w === undefined ? formatExact(n) : starts ? w : w.toLowerCase();
}

/** Its line for a beat: always the same one during a visit. */
export function lineOf(art: VisitorArt, guest: Pick<Guest, 'lines' | 'price'>, beat: Beat, kind: Business['kind']): string {
  const line = art.lines[beat][(guest.lines >> BEATS.indexOf(beat)) & 1]!;
  return line.replace('{n}', (_, at: number) => (kind === 'materials' ? formatExact(guest.price) : inWords(guest.price, at === 0)));
}

const bites = (n: number) => `${formatExact(n)} ${n === 1 ? 'bite' : 'bites'}`;

/** The terms as they are now: what it asks, what it gives, and whether the garden has it. */
export function termsOf(content: Content, state: Pick<GameState, 'pantry' | 'fields' | 'materials' | 'decor' | 'world'>, guest: Pick<Guest, 'who' | 'price'>, name: string, shapes: Readonly<Record<string, { name: string; seats: readonly unknown[] }>>, hasClue: boolean): Terms {
  const { business, gift } = content.balance.visitors.guests[guest.who]!;
  const food = (id: string) => (content.balance.feeding.foods.find((f) => f.id === id)?.name ?? id).toLowerCase();
  const piece = gift ? (shapes[gift]?.name ?? gift) : '';
  const get: Row = gift
    ? { picture: { piece: gift }, title: piece, line: `From ${name} · For looks` }
    : { picture: { icon: 'icon_clue' }, title: 'One earned clue', line: 'Filed in Wishes and clues' };
  const { price } = guest;
  switch (business.kind) {
    case 'bites': {
      const have = state.pantry[business.food] ?? 0;
      const need = price - have;
      return {
        rows: [{ picture: { icon: `icon_food_${business.food}` }, title: `${bites(price)} of ${food(business.food)}`, line: `${bites(have)} in the pantry` }, get],
        foot: need > 0 ? `${inWords(need, true)}${have > 0 ? ' more' : ''} ${need === 1 ? 'bite' : 'bites'} needed. ${name} can wait.` : 'You’ll find it in Decorations.',
        act: { face: `Trade ${bites(price)}`, label: `Trade ${bites(price)} of ${food(business.food)} for ${piece}`, ready: need <= 0 },
        go: 'deal',
      };
    }
    case 'materials': {
      const n = formatExact(price);
      const ready = state.materials >= price;
      return {
        rows: [{ picture: { icon: 'icon_materials' }, title: `${n} Materials`, line: `${formatExact(state.materials)} Materials on hand` }, get],
        foot: ready ? 'You’ll find it in Decorations.' : `You need ${n} Materials. ${name} can wait.`,
        act: { face: `Trade ${n}`, label: `Trade ${n} Materials for ${piece}`, ready },
        go: 'deal',
      };
    }
    case 'seat': {
      const free = state.decor.placed.flatMap((d, site) => {
        if (!d || !business.decorations.includes(d.id)) return [];
        const taken = state.world.kids.filter((k) => k.activity.kind === 'visit' && k.activity.site === site).length;
        return [{ site, places: Math.max(0, (shapes[d.id]?.seats.length ?? 0) - taken) }];
      });
      const best = free.reduce<(typeof free)[number] | null>((a, b) => (a && a.places >= b.places ? a : b), null);
      const places = best?.places ?? 0;
      return {
        rows: [
          { picture: { piece: business.decorations[0]! }, title: 'Seat a kid on the bench', line: !best ? 'The bench is put away.' : places === 0 ? 'The bench is busy.' : places === 1 ? 'One place is free' : `${inWords(places, true)} places are free` },
          get,
        ],
        foot: 'I’ll wait here while you help.',
        act: { face: 'Find the bench', label: 'Find the bench', ready: !!best },
        go: { seat: best?.site ?? -1 },
      };
    }
    case 'feed': {
      const have = Math.floor(state.pantry[business.food] ?? 0);
      // A kid in a field eats there, too.
      const who = [...state.world.kids, ...state.fields.flatMap((f) => f.workers)].filter((k) => content.personality[k.type]?.hatedFood !== business.food).map((k) => k.id);
      return {
        rows: [{ picture: { icon: `icon_food_${business.food}` }, title: `Feed a kid some ${food(business.food)}`, line: have === 0 ? `No ${food(business.food)} in the pantry.` : `${bites(have)} in the pantry` }, get],
        foot: have > 0 && !who.length ? `No one wants ${food(business.food)} just now.` : 'I’ll wait here while you help.',
        act: { face: 'Choose a kid', label: 'Choose a kid', ready: have > 0 && who.length > 0 },
        go: { feed: who },
      };
    }
    default:
      return {
        rows: [{ picture: { icon: 'icon_wish' }, title: 'Show a granted wish', line: 'No wish is used up' }, get],
        foot: hasClue ? 'You’ve already done the kind part.' : 'I’ll keep this letter for you.',
        act: { face: 'Show wish', label: 'Show wish', ready: hasClue },
        go: 'deal',
      };
  }
}

/** Under the gift, once it is the player's: where it is, whose it was, and what is left. */
export function receipt(content: Content, state: Pick<GameState, 'pantry' | 'fields' | 'materials'>, who: string, name: string): string {
  const business = content.balance.visitors.guests[who]?.business;
  const parts = ['Put away', `From ${name}`];
  if (business?.kind === 'bites') parts.push(`${bites(state.pantry[business.food] ?? 0)} left`);
  if (business?.kind === 'materials') parts.push(`${formatExact(state.materials)} Materials left`);
  return parts.join(' · ');
}

/** The line in "Welcome back" for a visitor who waits, with the sky it waits under. */
export function waitingLine(name: string, sky: Sky): string {
  switch (sky) {
    case 'rain':
      return `Rain at the arch. ${name} is here.`;
    case 'breeze':
      return `A breeze at the arch. ${name} is here.`;
    case 'mist':
      return `Mist at the arch. ${name} is here.`;
    case 'rainbow':
      return `A rainbow. ${name} is at the arch.`;
    case 'stars':
      return `Shooting stars. ${name} is at the arch.`;
    default:
      return `${name} is at the flower arch.`;
  }
}
