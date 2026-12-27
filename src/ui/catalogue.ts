import type { KidId } from '../content/types';
import type { DecorState, DecorShape, Misfit } from '../sim/decor';
import type { TrailSet } from '../trail/types';

// What the player can put in the garden, as the book lists it and in what words (D-130). The order,
// the search and the words are Astra's (`own-garden/notes.md`; docs/UI.md).

export const TABS = ['all', 'away', 'shop', 'keepsakes'] as const;
export type Tab = (typeof TABS)[number];

export interface Piece {
  id: string;
  name: string;
  /** Who gave it: a keepsake. */
  giver: KidId | null;
  seats: number;
  /** Its seats are in water. */
  wet: boolean;
  /** Its places in the garden, and how many are put away. */
  sites: number[];
  away: number;
  /** Materials for one; null: not for sale. */
  price: number | null;
}

type Shape = Pick<DecorShape, 'name' | 'seats'> & { water?: number };
const GIFT = 'keepsake_';
const NO_TRAIL = { finds: new Map<string, string>(), name: () => '' };

/** The decorations that the trails' stops give, and which trail each is from. */
export const foundOn = (set: TrailSet | undefined): ReadonlyMap<string, string> =>
  new Map(set?.trails.flatMap((t) => t.stops.flatMap((s): [string, string][] => ('piece' in s.find ? [[s.find.piece, t.id]] : []))));

/** Where a gift came from, in words: a friend's keepsake, a visitor's (D-130), found on the trail (D-131); '' for the rest. */
export function giverOf(id: string, kidName: (type: KidId) => string, guests: Readonly<Record<string, { gift: string | null }>>, guestName: (who: string) => string, trail: { finds: ReadonlyMap<string, string>; name: (trail: string) => string } = NO_TRAIL): string {
  if (id.startsWith(GIFT)) return kidName(id.slice(GIFT.length));
  const who = Object.keys(guests).find((g) => guests[g]!.gift === id);
  const found = trail.finds.get(id);
  return who ? guestName(who) : found ? trail.name(found) : '';
}

/** Everything the player has or can buy. */
export function pieces(decor: DecorState, shapes: Readonly<Record<string, Shape>>, shop: Readonly<Record<string, number>>): Piece[] {
  return Object.keys(shapes)
    .filter((id) => decor.owned[id] || shop[id] !== undefined)
    .map((id) => {
      const sites = decor.placed.flatMap((p, site) => (p?.id === id ? [site] : []));
      const { name, seats, water } = shapes[id]!;
      return { id, name, giver: id.startsWith(GIFT) ? id.slice(GIFT.length) : null, seats: seats.length, wet: water !== undefined, sites, away: (decor.owned[id] ?? 0) - sites.length, price: shop[id] ?? null };
    });
}

/** The pieces of a tab, in its order. */
export function listed(all: readonly Piece[], tab: Tab, recent: readonly string[]): Piece[] {
  const newest = (p: Piece) => (recent.includes(p.id) ? recent.indexOf(p.id) : Infinity);
  const byName = (a: Piece, b: Piece) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id);
  const byNewest = (a: Piece, b: Piece) => (newest(a) === newest(b) ? byName(a, b) : newest(a) - newest(b));
  const byPrice = (a: Piece, b: Piece) => (a.price ?? Infinity) - (b.price ?? Infinity);
  if (tab === 'away') return all.filter((p) => p.away > 0).sort(byNewest);
  if (tab === 'shop') return all.filter((p) => p.price !== null).sort((a, b) => byPrice(a, b) || byName(a, b));
  if (tab === 'keepsakes') return all.filter((p) => p.giver !== null).sort(byNewest);
  // What was last in the hand, then the shop, the cheapest first, then the rest by name.
  return [...all].sort((a, b) => (newest(a) !== newest(b) ? newest(a) - newest(b) : (a.price === b.price ? 0 : byPrice(a, b)) || byName(a, b)));
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase();

/** Whether every word looked for is in the piece's name, its giver's, or what it is for. */
export function matches(p: Piece, query: string, giverName: string): boolean {
  const about = plain([p.name, giverName, seatsLine(p), p.giver ? 'keepsake gift' : p.price === null ? '' : 'shop', p.wet ? 'splash water' : '', p.seats ? 'sit' : ''].join(' '));
  return plain(query).split(/\s+/).every((w) => about.includes(w));
}

export function seatsLine(p: Pick<Piece, 'seats'>): string {
  return p.seats === 0 ? 'For looks' : p.seats === 1 ? '1 seat' : `${p.seats} seats`;
}

export function countLine(p: Piece): string {
  return `${p.sites.length} in garden${p.away ? ` · ${p.away} away` : ''}`;
}

/** Why it can't stand there, and what would. */
export function misfitLine(m: Misfit, nameOf: (id: string) => string): string {
  switch (m.why) {
    case 'water':
      return 'Try dry ground.';
    case 'plot':
      return 'Leave room for the plot.';
    case 'field':
      return 'Leave room for the field.';
    case 'door':
      return 'Leave the cottage door clear.';
    case 'decoration':
      return 'Something’s here already.';
    case 'visitor':
      return 'Leave room for the visitor.';
    case 'seat':
      return m.of ? `Leave room to get to the ${nameOf(m.of).toLowerCase()}.` : 'Leave room to get to it.';
    case 'exit':
      return 'A kid needs room to get out.';
    case 'way':
      return 'Keep the path clear.';
    default:
      return 'Try a clear patch of grass.';
  }
}
