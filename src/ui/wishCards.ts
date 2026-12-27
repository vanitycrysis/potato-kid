import { kidRig, wishWords } from '../content/artData';
import type { Content, KidId } from '../content/types';
import { pairKey } from '../content/validate';
import type { GameEvent } from '../sim/game';
import type { Clue, Want, Wish } from '../sim/wishes';
import { el, icon } from './dom';
import { tokens } from './format';
import { portrait } from './portrait';
import { wishIcon } from './wishBubbles';

// Wishes in words and cards (D-130): what a kid says, a clue, and a wish come true. The words and
// the look are Astra's (`art/data/wishes_v1.json`, notes in docs/UI.md); the same cards serve the
// kid's page, the Notebook's page and the note over the garden.

export type Granted = Extract<GameEvent, { type: 'wishGranted' }>;

const nameOf = (content: Content, type: KidId): string => content.kids.find((k) => k.id === type)?.name ?? type;

/** Always the same line for the same kid and wish, wherever it is shown. */
function choose(lines: readonly string[], by: string): string {
  let n = 7;
  for (const c of by) n = (n * 31 + c.charCodeAt(0)) % 9973;
  return lines[n % lines.length] ?? '';
}

/** What the kid says it would like. */
export function wishLine(content: Content, { kidId, want }: Pick<Wish, 'kidId' | 'want'>): string {
  const lines = wishWords?.lines;
  if (!lines) return '';
  const by = `${kidId}|${wantKey(want)}`;
  if (want.kind === 'food') return choose(lines.food, by).replace('{food}', content.balance.feeding.foods.find((f) => f.id === want.food)?.name ?? want.food);
  if (want.kind === 'seat') return choose(lines.seat[want.site] ?? [], by);
  if (want.kind === 'friend') return choose(lines.friend, by).replace('{friend}', nameOf(content, want.type));
  return choose(want.kind === 'trail' ? lines.trail : lines.name, by);
}

function wantKey(want: Want): string {
  return want.kind === 'food' ? want.food : want.kind === 'seat' ? want.site : want.kind === 'friend' ? want.type : want.kind;
}

/** The recipe a clue is about. */
export function clueRecipe(content: Content, clue: Clue) {
  return content.recipes.find((r) => pairKey(r.a, r.b) === clue.recipe);
}

/** The riddle beside the parent the player is shown, and the three kids to choose from once they have them. */
export function clueParts(content: Content, clue: Clue, note?: string): HTMLElement[] {
  const recipe = clueRecipe(content, clue);
  const known = nameOf(content, clue.known);
  const head = el('h4', 'clue-name', known, el('small', 'clue-step', note ?? `Step ${clue.options ? 2 : 1} of 2`));
  const parts = [el('div', 'clue-riddle', portrait(kidRig!, clue.known, 62), el('div', 'clue-words', head, el('p', '', (recipe && wishWords?.clues[recipe.result]) ?? '')))];
  if (clue.options) {
    const kids = clue.options.map((t) => el('div', 'clue-choice', portrait(kidRig!, t, 51), el('span', '', nameOf(content, t))));
    parts.push(el('div', 'clue-choices', el('p', 'clue-ask', `Which one goes with ${known}?`), el('div', 'clue-row', ...kids)));
  }
  return parts;
}

/** A recipe a clue led to: the pair, and who came of it. */
export function foundRow(content: Content, clue: Clue): HTMLElement | null {
  const r = clueRecipe(content, clue);
  if (!r) return null;
  const short = (t: KidId) => nameOf(content, t).replace(/ Kid$/, '');
  return el(
    'div',
    'clue-found',
    icon('icon_check', '', 'ui-icon-24'),
    el('strong', '', 'Found'),
    el('span', 'clue-pair', `${short(r.a)} + ${short(r.b)}`),
    el('span', 'clue-result', portrait(kidRig!, r.result, 44), nameOf(content, r.result)),
  );
}

/**
 * A wish come true: the kid's thanks, and the clue it gives, or the Potatokens when there is no
 * clue to give. `nth`: how many were granted, so the thanks change.
 */
export function grantedParts(content: Content, e: Granted, nth: number, openPage: (from: HTMLElement) => void): HTMLElement[] {
  const thanks = wishWords?.granted[nth % wishWords.granted.length] ?? '';
  const link = el('button', 'ui-button ui-link wish-link', icon('icon_clue', '', 'ui-icon-28'), el('span', '', 'Wishes and clues'), icon('icon_next', '', 'ui-icon-20'));
  link.type = 'button';
  link.addEventListener('click', () => openPage(link));
  return [
    el('h3', 'wish-title', icon('icon_wish', '', 'ui-icon-32'), 'Wish granted'),
    el('p', 'wish-thanks', thanks),
    ...(e.clue ? [el('div', 'wish-clue', ...clueParts(content, e.clue, e.clue.options ? 'More help' : 'New recipe clue'))] : [el('p', 'wish-coins', icon('icon_potatokens', '', 'ui-icon-28'), `+${tokens(e.potatokens)}`)]),
    link,
  ];
}

/** The wish on its kid's page, under its facts. */
export function myWish(content: Content, wish: Wish): HTMLElement[] {
  return [icon(wishIcon(wish.want), '', 'wish-subject'), el('div', 'wish-says', el('h3', 'wish-title is-small', icon('icon_wish', '', 'ui-icon-24'), 'My wish'), el('p', '', wishLine(content, wish)))];
}
