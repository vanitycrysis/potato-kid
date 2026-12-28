import type { Content } from '../content/types';
import { createRng } from '../sim/rng';
import { noTrail } from '../trail/trails';
import type { Migration } from './manager';

/** Mini's size when schema 4 shipped (D-062); the balance no longer has it (D-072). */
const MINI_SCALE_V4 = 0.72;

/** Where the Garden moved from map v2 to v3 (D-071): (1080, 620) to (2160, 3500). */
const V3_GARDEN_SHIFT = { x: 1080, y: 2880 };

/** Where the Garden moved from map v3 to v4 (D-076): (2160, 3500) to (1536, 2348). */
const V4_GARDEN_SHIFT = { x: -624, y: -1152 };

/** Where each decoration's seats were on Applebrook when schema 16 shipped (D-125), by site and slot. */
const APPLEBROOK_SEATS: readonly Record<string, [number, number]>[] = [
  { left: [683, 2389], right: [879, 2389] },
  { left: [1006, 3979], right: [1202, 3979] },
  { left: [2194, 4922], right: [2390, 4922] },
  { left: [2380, 3275] },
  { left: [401, 3668], right: [597, 3668] },
  { left: [920, 4628], right: [1116, 4628] },
];

/** The special taken out of the game in schema 15 (D-123). */
const RETIRED = 'accordion';

/** Where Applebrook had its decorations before they were the player's (schema 20): a save counted its kids' seats in this order. */
const FIRST_SEVEN = [
  { id: 'bench', x: 781, y: 2433 },
  { id: 'shallow_pond', x: 1104, y: 4042 },
  { id: 'sitting_log', x: 2292, y: 4984 },
  { id: 'bird_bath', x: 2380, y: 3391 },
  { id: 'flower_bench', x: 499, y: 3712 },
  { id: 'picnic_blanket', x: 1018, y: 4668 },
  { id: 'swing', x: 492, y: 4988 },
];

/**
 * `migrations(content)[n]` upgrades a schema-n state to n+1 (plan §4). A shipped step is
 * never edited: a new format adds the next one and bumps SAVE_SCHEMA.
 */
export function migrations(content: Content): Record<number, Migration> {
  return {
    // Schema 2 (D-052): the Garden counts its spawns for the tutorial. A schema-1 save was
    // played on the old fast schedule, so it starts past the tutorial.
    1: (state) => ({ ...(state as object), gardenSpawns: content.balance.spawn.tutorialSpawns }),
    // Schema 3 (D-054): planting replaces Send home; the game starts with its first plots, empty.
    2: (state) => ({ ...(state as object), plots: Array.from({ length: content.balance.planting.startPlots }, () => ({ seed: null })) }),
    // Schema 4 (D-062): the Dex records rare variants found. A schema-3 save may already hold
    // rares, on the map or planted: they count as found. A seed's hidden result does not.
    // A Mini from before shrinks now, once, like a new one: its look (the box follows it on
    // load), on the map or planted (Codex review, PR #77).
    3: (state) => {
      type Rare = { type: string; variant?: string; look?: { scale: number } };
      const s = structuredClone(state) as { world?: { kids?: Rare[] }; plots?: { seed: { planted: Rare[] } | null }[] };
      const found: Record<string, string[]> = {};
      const rares = [...(s.world?.kids ?? []), ...(s.plots ?? []).flatMap((p) => p.seed?.planted ?? [])];
      for (const k of rares) {
        if (k.variant && !(found[k.type] ??= []).includes(k.variant)) found[k.type]!.push(k.variant);
        if (k.variant === 'mini' && k.look) k.look.scale *= MINI_SCALE_V4;
      }
      return { ...(s as object), discoveredVariants: found };
    },
    // Schema 5 (D-056, D-057): kids may carry a name and happiness, and a planted kid whether
    // it was happy. Nothing to add: a schema-4 save has none. The bump keeps an older build
    // from loading a save it can't read.
    4: (state) => state,
    // Schema 6 (D-074): a planted kid can come back to the map, so it keeps an id. Kids
    // planted before had theirs dropped: they get new ones, past every id in use.
    5: (state) => {
      const s = structuredClone(state) as { world?: { nextKidId?: number }; plots?: { seed: { planted: { id?: number }[] } | null }[] };
      for (const plot of s.plots ?? []) for (const k of plot.seed?.planted ?? []) if (s.world && typeof s.world.nextKidId === 'number') k.id = s.world.nextKidId++;
      return s;
    },
    // Schema 7 (D-072): ten rare kid types replace the rare variants. A variant kid becomes an
    // ordinary kid of its type, on the map or planted, at its normal size (a Mini grows back),
    // and a seed decided as a variant sprouts its type, ordinary. The record of variants found
    // goes; what the Dex knows of the types themselves stays.
    6: (state) => {
      type Variant = { variant?: unknown; look?: { scale: number } };
      const s = structuredClone(state) as {
        discoveredVariants?: unknown;
        world?: { kids?: Variant[] };
        plots?: { seed: { planted: Variant[]; sprout: Variant | null } | null }[];
      };
      const strip = (k: Variant) => {
        if (k.variant === 'mini' && k.look) k.look.scale /= MINI_SCALE_V4;
        delete k.variant;
      };
      for (const k of s.world?.kids ?? []) strip(k);
      for (const plot of s.plots ?? []) {
        for (const k of plot.seed?.planted ?? []) strip(k);
        if (plot.seed?.sprout) delete plot.seed.sprout.variant;
      }
      delete s.discoveredVariants;
      return s;
    },
    // Schema 8 (D-071): the world grows from about 2 × 2 screens to 4 × 4 (map v3), with the
    // Garden in its middle. Kids on the map move with the Garden, so they stay where they
    // were relative to it: (1080, 620) in v2, (2160, 3500) in v3. Planted kids have no
    // position. The current map's scenery may now stand where a kid is: loading moves it.
    7: (state) => {
      const s = structuredClone(state) as { world?: { kids?: { x: number; y: number }[] } };
      for (const k of s.world?.kids ?? []) {
        k.x += V3_GARDEN_SHIFT.x;
        k.y += V3_GARDEN_SHIFT.y;
      }
      return s;
    },
    // Schema 9 (D-069): food is farmed, not bought. No fields yet, and an empty pantry.
    8: (state) => ({ ...(state as object), fields: [], pantry: {} }),
    // Schema 10 (D-076): the map shrinks to half its area (map v4), the Garden still in its
    // middle. Kids on the map move with the Garden, as in schema 8; the fields moved with it
    // too (farm_v2), and farming and planted kids have no position. A kid now outside the
    // smaller world, or in its scenery, is moved inside by loading, clear of partners.
    9: (state) => {
      const s = structuredClone(state) as { world?: { kids?: { x: number; y: number }[] } };
      for (const k of s.world?.kids ?? []) {
        k.x += V4_GARDEN_SHIFT.x;
        k.y += V4_GARDEN_SHIFT.y;
      }
      return s;
    },
    // Schema 11 (D-087): nothing yet to show. Arrivals an older build kept with the settings
    // stay there unseen; a save never shows popups for its history (§27.3).
    10: (state) => ({ ...(state as object), presentation: { arrivals: [], recaps: [] } }),
    // Schema 12 (D-086): lessons. Adopted at load from the old tutorial's record and this
    // save's own evidence (§27.3), which a migration can't see.
    11: (state) => ({ ...(state as object), lessons: null }),
    // Schema 13 (D-090): kids may visit decorations and be a little happy from one. Nothing
    // changes in an older save; the bump keeps a visit away from a build that can't read it.
    12: (state) => state,
    // Schema 14 (D-099): a kid may be in the middle of its habit. Nothing changes in an older
    // save; the bump keeps a habit away from a build that can't read it.
    13: (state) => state,
    // Schema 15 (D-123): Accordion Kid leaves the game. Every one a player has becomes another
    // special, picked at random, and stays the same kid otherwise: id, name, look, happiness and
    // place, on the map, in a plot or in a field. A seed that was to sprout one sprouts another.
    // The Dex forgets it and knows the kids that took its place; milestones paid stay paid.
    14: (state) => retireAccordion(state, content),
    // Schema 16 (D-125): Applebrook, the same size as map v4 with the Garden in its place, so kids
    // stay where they are; loading moves one out of new scenery. The decorations are the same six in
    // the same order, elsewhere, and a swing: a kid sitting on one goes on sitting on it there. The
    // bird bath now has room for one. A kid on its way to one, or leaving, walks on from there.
    15: (state) => {
      type Visit = { kind: string; phase?: string; site?: number; slot?: string; leg?: number };
      const s = structuredClone(state) as { world?: { kids?: { x: number; y: number; activity?: Visit }[] } };
      for (const k of s.world?.kids ?? []) {
        const v = k.activity;
        if (v?.kind !== 'visit') continue;
        const seat = v.phase === 'stay' ? APPLEBROOK_SEATS[v.site!]?.[v.slot!] : undefined;
        if (seat) {
          [k.x, k.y] = seat;
          v.leg = 1;
        } else k.activity = { kind: 'walk' };
      }
      return s;
    },
    // Schema 17 (D-130): wishes and clues. None yet; the first comes soon after loading, if the
    // player has found a recipe. Its random stream starts from the save's own.
    16: (state) => {
      const { everySeconds } = content.balance.wishes;
      const from = (state as { cosmeticRngState?: number }).cosmeticRngState ?? 0;
      return { ...(state as object), wishRngState: (from ^ 0xc2b2ae35) >>> 0, wishes: { open: [], progress: everySeconds, granted: 0, clues: [] } };
    },
    // Schema 18 (D-130): a lesson about wishes, an id an older build refuses. Nothing to change.
    17: (state) => state,
    // Schema 19 (D-130): friendship with each kind of kid, which starts now.
    18: (state) => ({ ...(state as object), friendship: {} }),
    // Schema 20 (D-130): the seven decorations every garden had become the player's own, where they stood.
    19: (state) => ({ ...(state as object), decor: { owned: Object.fromEntries(FIRST_SEVEN.map((d) => [d.id, 1])), placed: FIRST_SEVEN.map((d) => ({ ...d })), recent: [] } }),
    // Schema 21 (D-130): the garden's weather, which begins when the game next opens.
    20: (state) => ({ ...(state as object), sky: null }),
    // Schema 22 (D-130): visitors at the flower arch, on a random stream of their own.
    21: (state) => {
      const from = (state as { cosmeticRngState?: number }).cosmeticRngState ?? 0;
      return { ...(state as object), visitorRngState: (from ^ 0x27d4eb2f) >>> 0, visitors: { here: null, wait: content.balance.visitors.firstSeconds, round: [], last: null, read: 0 } };
    },
    // Schema 23 (D-130): the kids of the weather, who begin to come now.
    22: (state) => ({ ...(state as object), weatherKids: { waiting: [], tried: {}, day: null } }),
    // Schema 24 (D-131): the trail, which nobody walks yet.
    23: (state) => ({ ...(state as object), trail: noTrail() }),
    // Schema 25 (D-138): kids may follow the friends home, and stops done together count.
    24: (state) => {
      const s = state as { trail: { bag: object } };
      return { ...s, trail: { ...s.trail, walked: 0, bag: { ...s.trail.bag, kids: [] } } };
    },
    // Schema 26 (D-139): several trails, of which the friends are on the first.
    25: (state) => {
      const s = state as { trail: { bag: object } };
      return { ...s, trail: { ...s.trail, where: 'bramble_lane', rest: {}, next: null, bag: { ...s.trail.bag, specials: [] } } };
    },
    // Schema 27 (D-139): Lily Pad Kid. Nothing changes; a build that doesn't know them must refuse the save.
    26: (state) => state,
    // Schema 28 (D-139): Toast Kid, in the same way.
    27: (state) => state,
  };
}

function retireAccordion(state: unknown, content: Content): unknown {
  type Typed = { id?: number; type: string };
  const s = structuredClone(state) as {
    spawnRngState?: number;
    discoveredKids?: string[];
    world?: { kids?: (Typed & { activity?: { kind: string } })[] };
    plots?: { seed: { planted: Typed[]; sprout: Typed | null } | null }[];
    fields?: { food: string | null; workers: Typed[] }[];
    presentation?: { arrivals: (Typed & { kidId?: number; isNew: boolean })[] };
  };
  const specials = content.kids.filter((k) => k.special && !k.found && k.id !== RETIRED).map((k) => k.id);
  // Its own stream, from the save: the same save always gets the same kids, and the game's rolls
  // go on as they would have.
  const rng = createRng(((s.spawnRngState ?? 0) ^ 0x5eed15) >>> 0);
  const pick = (from = specials) => from[rng.int(0, from.length - 1)] ?? RETIRED;
  const known = new Set(s.discoveredKids);
  const became = new Map<number, string>();
  const swap = (k: Typed, from?: string[]) => {
    if (k.type !== RETIRED) return false;
    k.type = pick(from);
    if (k.id !== undefined) became.set(k.id, k.type);
    return true;
  };
  // A habit runs as long as its own type's clip: a kid in the middle of one walks on.
  for (const k of s.world?.kids ?? []) if (swap(k) && k.activity?.kind === 'habit') k.activity = { kind: 'walk' };
  for (const { seed } of s.plots ?? []) for (const k of seed?.planted ?? []) swap(k);
  // Nobody farms a food it hates (D-069).
  for (const f of s.fields ?? []) for (const k of f.workers) swap(k, specials.filter((id) => content.personality[id]?.hatedFood !== f.food));
  const owned = [...became.values()];
  // A sprout has no id and stays a surprise: the Dex learns of it when it comes up.
  for (const { seed } of s.plots ?? []) if (seed?.sprout) swap(seed.sprout);
  // An arrival still to be shown shows the kid it became.
  for (const a of s.presentation?.arrivals ?? []) {
    if (a.type !== RETIRED) continue;
    a.type = (a.kidId !== undefined ? became.get(a.kidId) : undefined) ?? pick(owned.length ? owned : specials);
    a.isNew &&= !known.has(a.type);
    if (!owned.includes(a.type)) owned.push(a.type);
  }
  if (s.discoveredKids) s.discoveredKids = [...new Set([...s.discoveredKids.filter((id) => id !== RETIRED), ...owned])];
  return s;
}
