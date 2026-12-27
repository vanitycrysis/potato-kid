import { SKIES } from '../sim/weather';
import { BUILDING_IDS, type Content, type KidDef } from './types';

/** Unordered pair key, so `a+b` and `b+a` are the same recipe. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Checks the content contract from ENGINEERING_PLAN.md §2. Returns a list of
 * human-readable problems; empty means valid.
 */
export function validateContent(content: Content): string[] {
  const errors: string[] = [];
  const kids = new Map(content.kids.map((k) => [k.id, k]));

  if (kids.size !== content.kids.length) {
    const seen = new Set<string>();
    for (const k of content.kids) {
      if (seen.has(k.id)) errors.push(`duplicate kid id "${k.id}"`);
      seen.add(k.id);
    }
  }
  for (const k of content.kids) {
    if (!Number.isInteger(k.tier) || k.tier < 1) errors.push(`kid "${k.id}" has invalid tier ${k.tier}`);
  }

  const pairs = new Set<string>();
  for (const r of content.recipes) {
    const label = `${r.a} + ${r.b} → ${r.result}`;
    const key = pairKey(r.a, r.b);
    if (pairs.has(key)) errors.push(`duplicate recipe pair ${label}`);
    pairs.add(key);
    const a = kids.get(r.a);
    const b = kids.get(r.b);
    const result = kids.get(r.result);
    if (!a) errors.push(`recipe ${label}: unknown parent "${r.a}"`);
    if (!b) errors.push(`recipe ${label}: unknown parent "${r.b}"`);
    if (!result) errors.push(`recipe ${label}: unknown result "${r.result}"`);
    if (a && b && result && result.tier <= Math.max(a.tier, b.tier)) {
      errors.push(`recipe ${label}: result tier ${result.tier} must exceed both parents`);
    }
  }

  const weights = Object.entries(content.balance.spawnWeights);
  if (weights.length === 0) errors.push('spawn pool is empty');
  for (const [id, w] of weights) {
    if (!kids.has(id)) errors.push(`spawn weight for unknown kid "${id}"`);
    if (!Number.isFinite(w) || w <= 0) errors.push(`spawn weight for "${id}" must be > 0, got ${w}`);
  }

  errors.push(...validateWander(content.balance.wander));
  errors.push(...validateSpawn(content.balance));
  errors.push(...validateEconomy(content.balance, content.kids.length));
  errors.push(...validatePlanting(content.balance));
  errors.push(...validateFeeding(content));
  errors.push(...validateWishes(content.balance.wishes));
  errors.push(...validateWeather(content.balance.weather));
  errors.push(...validateVisitors(content.balance.visitors, new Set(content.balance.feeding.foods.map((f) => f.id))));
  errors.push(...validateFriendship(content.balance.friendship));

  // Special kids (D-063) and rare kids (D-072): apex, tier 5 or above, in no recipe, never
  // from the Garden; a kid is one or the other.
  for (const k of content.kids.filter((x) => x.special || x.rare)) {
    const kind = k.special ? 'special' : 'rare';
    if (k.special && k.rare) errors.push(`kid "${k.id}" can't be both special and rare`);
    if (k.found && !(k.special && content.trail?.trails.some((t) => t.id === k.found && t.stops.some((s) => 'special' in s.find && s.find.special === k.id)))) errors.push(`kid "${k.id}" must be a special found on ${k.found}`);
    if (k.tier < 5) errors.push(`${kind} kid "${k.id}" must be tier 5 or above`);
    if (content.recipes.some((r) => r.a === k.id || r.b === k.id || r.result === k.id)) errors.push(`${kind} kid "${k.id}" must not be in a recipe`);
    if (k.id in content.balance.spawnWeights) errors.push(`${kind} kid "${k.id}" must not be in the spawn pool`);
  }
  // The Special and Rare tiers (D-082): every special shares one tier, every rare another,
  // and the Rare tier is above the Special one.
  const tiersOf = (pick: (k: KidDef) => boolean | undefined) => [...new Set(content.kids.filter(pick).map((k) => k.tier))];
  const specialTiers = tiersOf((k) => k.special && !k.rare);
  const rareTiers = tiersOf((k) => k.rare && !k.special);
  if (specialTiers.length > 1) errors.push(`special kids must share one tier (the Special tier), found ${specialTiers.join(', ')}`);
  if (rareTiers.length > 1) errors.push(`rare kids must share one tier (the Rare tier), found ${rareTiers.join(', ')}`);
  if (specialTiers.length && rareTiers.length && Math.min(...rareTiers) <= Math.max(...specialTiers)) errors.push('the Rare tier must be above the Special tier');

  // The kids of the weather (D-130): ordinary kinds, each with a sky of its own, never from the Garden.
  errors.push(...validateWeatherKids(content));
  // Reachability: walk from the spawn pool and the weather, adding results whose parents are both reachable.
  const reachable = new Set([...weights.map(([id]) => id), ...Object.keys(content.balance.weatherKids?.kinds ?? {})]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const r of content.recipes) {
      if (reachable.has(r.a) && reachable.has(r.b) && !reachable.has(r.result)) {
        reachable.add(r.result);
        changed = true;
      }
    }
  }
  for (const r of content.recipes) {
    if (!reachable.has(r.a) || !reachable.has(r.b)) {
      errors.push(`recipe ${r.a} + ${r.b} → ${r.result} is unreachable`);
    }
  }
  // Special and rare kids come only from planting (D-063, D-072), so they're reachable that way.
  for (const k of content.kids) {
    if (!k.special && !k.rare && !reachable.has(k.id)) errors.push(`kid "${k.id}" can never be obtained`);
  }

  return errors;
}

/**
 * JSON bypasses TypeScript (content/index.ts casts it), so check the balance
 * shape at runtime: a missing or malformed value would otherwise put NaN into
 * kid coordinates (Codex review, PR #4).
 */
function validateWander(w: unknown): string[] {
  const errors: string[] = [];
  if (typeof w !== 'object' || w === null) return ['balance.wander is missing'];
  const o = w as Record<string, unknown>;
  const chance = o.ambientChance;
  if (typeof chance !== 'number' || !Number.isFinite(chance) || chance < 0 || chance > 1) {
    errors.push('balance.wander.ambientChance must be a number from 0 to 1');
  }
  for (const key of ['speed', 'turnChancePerSecond', 'idleChancePerSecond'] as const) {
    const v = o[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) errors.push(`balance.wander.${key} must be a finite number >= 0`);
  }
  const idle = o.idleSeconds;
  if (
    !Array.isArray(idle) ||
    idle.length !== 2 ||
    !idle.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0) ||
    (idle[0] as number) > (idle[1] as number)
  ) {
    errors.push('balance.wander.idleSeconds must be [min, max] with 0 <= min <= max');
  }
  return errors;
}

/** Wishes (D-130): whole counts, and a wait that ends. */
function validateWishes(w: unknown): string[] {
  if (typeof w !== 'object' || w === null) return ['balance.wishes is missing'];
  const o = w as Record<string, unknown>;
  const errors: string[] = [];
  for (const key of ['maxOpen', 'openRiddles', 'potatokens'] as const) {
    const v = o[key];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) errors.push(`balance.wishes.${key} must be a whole number >= 0`);
  }
  if (typeof o.everySeconds !== 'number' || !Number.isFinite(o.everySeconds) || o.everySeconds <= 0) errors.push('balance.wishes.everySeconds must be > 0');
  return errors;
}

/** Weather (D-130) only ever helps: a share of 0 or more. */
function validateWeather(w: unknown): string[] {
  if (typeof w !== 'object' || w === null) return ['balance.weather is missing'];
  return ['breeze', 'rain', 'mist', 'rainbow', 'stars'].flatMap((sky) =>
    ['plots', 'fields'].flatMap((crop) => {
      const v = ((w as Record<string, unknown>)[sky] as Record<string, unknown> | undefined)?.[crop];
      return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? [] : [`balance.weather.${sky}.${crop} must be a finite number >= 0`];
    }),
  );
}

function validateWeatherKids(content: Content): string[] {
  const w = content.balance.weatherKids as Partial<Content['balance']['weatherKids']> | undefined;
  if (!w?.kinds) return ['balance.weatherKids is missing'];
  const errors: string[] = [];
  const chance = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1;
  if (!chance(w.firstChance) || !chance(w.againChance)) errors.push('balance.weatherKids chances must be 0 to 1');
  const whole = (v: unknown) => Number.isInteger(v) && (v as number) >= 1;
  if (!whole(w.sureBy) || !Object.values(w.sure ?? { none: 0 }).every(whole)) errors.push('balance.weatherKids.sureBy and sure must be whole numbers >= 1');
  const skies = Object.values(w.kinds);
  if (new Set(skies).size !== skies.length || !skies.every((s) => SKIES.includes(s))) errors.push('balance.weatherKids.kinds: each needs a sky of its own');
  for (const id of Object.keys(w.kinds)) {
    const kid = content.kids.find((k) => k.id === id);
    if (!kid || kid.special || kid.rare) errors.push(`weather kid "${id}" must be an ordinary kid`);
    if (id in content.balance.spawnWeights) errors.push(`weather kid "${id}" must not be in the spawn pool`);
    if (content.recipes.some((r) => r.result === id)) errors.push(`weather kid "${id}" must not be a recipe's result`);
  }
  return errors;
}

/** Visitors (D-130): each is here for something the game knows. */
function validateVisitors(v: unknown, foods: ReadonlySet<string>): string[] {
  if (typeof v !== 'object' || v === null) return ['balance.visitors is missing'];
  const { firstSeconds, gapSeconds, staySeconds, guests } = v as Record<string, unknown>;
  const errors: string[] = [];
  const more = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (!more(firstSeconds)) errors.push('balance.visitors.firstSeconds must be > 0');
  if (!more(staySeconds)) errors.push('balance.visitors.staySeconds must be > 0');
  if (!Array.isArray(gapSeconds) || gapSeconds.length === 0 || !gapSeconds.every(more)) errors.push('balance.visitors.gapSeconds must be a list of numbers > 0');
  if (typeof guests !== 'object' || guests === null) return [...errors, 'balance.visitors.guests is missing'];
  for (const [who, raw] of Object.entries(guests)) {
    const { business: b, gift } = (raw ?? {}) as { business?: Record<string, unknown>; gift?: unknown };
    const whole = (n: unknown) => more(n) && Number.isInteger(n);
    const ok =
      (b?.kind === 'bites' && foods.has(b.food as string) && whole(b.count)) ||
      (b?.kind === 'feed' && foods.has(b.food as string)) ||
      (b?.kind === 'materials' && whole(b.least) && more(b.seconds)) ||
      (b?.kind === 'seat' && Array.isArray(b.decorations) && b.decorations.length > 0 && b.decorations.every((d) => typeof d === 'string')) ||
      b?.kind === 'letter';
    if (!ok) errors.push(`balance.visitors.guests.${who} has no business the game knows`);
    if (gift !== null && typeof gift !== 'string') errors.push(`balance.visitors.guests.${who}.gift must be a decoration or null`);
  }
  return errors;
}

function validateFriendship(f: unknown): string[] {
  if (typeof f !== 'object' || f === null) return ['balance.friendship is missing'];
  const { points, restSeconds, hearts } = f as Record<string, unknown>;
  const errors: string[] = [];
  const count = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;
  for (const key of ['favourite', 'food', 'seat', 'name', 'wish', 'trail']) if (!count((points as Record<string, unknown> | undefined)?.[key])) errors.push(`balance.friendship.points.${key} must be a whole number > 0`);
  if (typeof restSeconds !== 'number' || !Number.isFinite(restSeconds) || restSeconds <= 0) errors.push('balance.friendship.restSeconds must be > 0');
  if (!Array.isArray(hearts) || !hearts.length || !hearts.every((h, i) => count(h) && (i === 0 || h > hearts[i - 1]))) errors.push('balance.friendship.hearts must be rising whole numbers > 0');
  return errors;
}

function validateSpawn(balance: unknown): string[] {
  const errors: string[] = [];
  const b = balance as Record<string, unknown>;
  const body = b.body as Record<string, unknown> | undefined;
  const r = body?.radius;
  const slack = body?.touchSlack;
  if (typeof r !== 'number' || !Number.isFinite(r) || r <= 0) errors.push('balance.body.radius must be a finite number > 0');
  if (typeof slack !== 'number' || !Number.isFinite(slack) || slack < 0) errors.push('balance.body.touchSlack must be a finite number >= 0');
  const s = b.spawn;
  if (typeof s !== 'object' || s === null) return [...errors, 'balance.spawn is missing'];
  const o = s as Record<string, unknown>;
  const num = (key: string, ok: (v: number) => boolean, rule: string) => {
    const v = o[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || !ok(v)) errors.push(`balance.spawn.${key} must be ${rule}`);
  };
  num('intervalSeconds', (v) => v > 0, 'a finite number > 0');
  num('tutorialSpawns', (v) => Number.isInteger(v) && v >= 0, 'an integer >= 0');
  num('tutorialIntervalSeconds', (v) => v > 0, 'a finite number > 0');
  num('capacity', (v) => Number.isInteger(v) && v >= 2, 'an integer >= 2');
  num('startingKids', (v) => Number.isInteger(v) && v >= 0, 'an integer >= 0');
  num('newbornGraceSeconds', (v) => v >= 0, 'a finite number >= 0');
  const cap = o.capacity;
  const start = o.startingKids;
  if (typeof cap === 'number' && typeof start === 'number' && start > cap) {
    errors.push('balance.spawn.startingKids must not exceed capacity');
  }
  return errors;
}

/** Economy and building tracks (plan §3): every value finite and in range, so no NaN reaches a save. */
/** Planting (D-054): every value finite and in range, so no NaN reaches a save. */
function validatePlanting(balance: unknown): string[] {
  const p = (balance as Record<string, unknown>).planting as Record<string, unknown> | undefined;
  if (typeof p !== 'object' || p === null) return ['balance.planting is missing'];
  const errors: string[] = [];
  const num = (key: string, ok: (v: number) => boolean, rule: string) => {
    const v = p[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || !ok(v)) errors.push(`balance.planting.${key} must be ${rule}`);
  };
  num('growSeconds', (v) => v > 0, 'a finite number > 0');
  num('startPlots', (v) => Number.isInteger(v) && v >= 1, 'an integer >= 1');
  num('maxPlots', (v) => Number.isInteger(v) && v >= 1, 'an integer >= 1');
  num('unlockCostBase', (v) => v >= 0, 'a finite number >= 0');
  num('unlockCostGrowth', (v) => v >= 1, 'a finite number >= 1');
  if (typeof p.startPlots === 'number' && typeof p.maxPlots === 'number' && p.startPlots > p.maxPlots) {
    errors.push('balance.planting.startPlots must not exceed maxPlots');
  }
  num('minKids', (v) => Number.isInteger(v) && v >= 1, 'an integer >= 1');
  num('maxKids', (v) => Number.isInteger(v) && v >= 1, 'an integer >= 1');
  if (typeof p.minKids === 'number' && typeof p.maxKids === 'number' && p.minKids > p.maxKids) errors.push('balance.planting.minKids must not exceed maxKids');
  for (const key of ['specialOdds', 'rareOdds'] as const) {
    const v = p[key];
    const ok = Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1) && v[0] <= v[1];
    if (!ok) errors.push(`balance.planting.${key} must be [floor, ceiling] chances in 0..1, floor <= ceiling`);
  }
  return errors;
}

/** Feeding and naming (D-056, D-057), and every type's personality with two known, different foods. */
function validateFeeding(content: Content): string[] {
  const errors: string[] = [];
  const f = (content.balance as unknown as Record<string, unknown>).feeding as Content['balance']['feeding'] | undefined;
  if (typeof f !== 'object' || f === null) return ['balance.feeding is missing'];
  const ids = new Set<string>();
  if (!Array.isArray(f.foods) || f.foods.length === 0) errors.push('balance.feeding.foods must list the foods');
  for (const food of f.foods ?? []) {
    if (typeof food.id !== 'string' || !food.id || ids.has(food.id)) errors.push(`food "${String(food.id)}" needs a distinct id`);
    ids.add(food.id);
    if (typeof food.name !== 'string' || !food.name) errors.push(`food "${food.id}" needs a name`);
  }
  const pos = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!pos(f.happySeconds) || !pos(f.favouriteSeconds)) errors.push('balance.feeding happy durations must be > 0');
  if (!(f.happyMultiplier >= 1) || !(f.favouriteMultiplier >= 1)) errors.push('balance.feeding multipliers must be >= 1');
  // A favourite is never worse than any other food (GUI_MVP §17.2).
  if (f.favouriteSeconds < f.happySeconds || f.favouriteMultiplier < f.happyMultiplier) errors.push('balance.feeding: a favourite must last and pay at least as much as other foods');
  // Farming (D-069): up to Codex's four sites and four pads; prices that never fall.
  const fm = (content.balance as unknown as Record<string, unknown>).farming as Content['balance']['farming'] | undefined;
  const whole = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  if (!fm) errors.push('balance.farming is missing');
  else {
    if (!whole(fm.maxFields, 1, 4)) errors.push('balance.farming.maxFields must be a whole 1-4');
    if (!whole(fm.kidsPerField, 1, 4)) errors.push('balance.farming.kidsPerField must be a whole 1-4');
    if (!Array.isArray(fm.unlockPrices) || fm.unlockPrices.length !== fm.maxFields || !fm.unlockPrices.every((v, i, a) => Number.isFinite(v) && v >= 0 && (i === 0 || v >= a[i - 1]!))) {
      errors.push('balance.farming.unlockPrices needs one non-decreasing price >= 0 per field');
    }
    if (!pos(fm.biteSeconds)) errors.push('balance.farming.biteSeconds must be > 0');
    if (!(fm.favouriteFactor >= 1)) errors.push('balance.farming.favouriteFactor must be >= 1');
  }
  const n = (content.balance as unknown as Record<string, unknown>).naming as Content['balance']['naming'] | undefined;
  if (!n || !(n.price >= 0) || !Number.isInteger(n.maxLength) || n.maxLength < 1) errors.push('balance.naming needs a price >= 0 and a whole maxLength >= 1');
  for (const k of content.kids) {
    const p = content.personality?.[k.id];
    if (!p) {
      errors.push(`kid "${k.id}" has no personality`);
      continue;
    }
    if (!ids.has(p.favouriteFood) || !ids.has(p.hatedFood)) errors.push(`kid "${k.id}" has an unknown food`);
    if (p.favouriteFood === p.hatedFood) errors.push(`kid "${k.id}" can't like and hate the same food`);
  }
  return errors;
}

function validateEconomy(balance: unknown, kidCount: number): string[] {
  const errors: string[] = [];
  const b = balance as Record<string, unknown>;
  const e = b.economy as Record<string, unknown> | undefined;
  if (typeof e !== 'object' || e === null) return ['balance.economy is missing'];
  const num = (key: string, ok: (v: number) => boolean, rule: string) => {
    const v = e[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || !ok(v)) errors.push(`balance.economy.${key} must be ${rule}`);
  };
  const whole = (v: number) => Number.isInteger(v) && v >= 0;
  num('materialsPerSecond', (v) => v > 0, 'a finite number > 0');
  num('startingMaterials', (v) => v >= 0, 'a finite number >= 0');
  num('startingPotatokens', whole, 'an integer >= 0');
  num('gardenIntervalFactor', (v) => v > 0 && v <= 1, 'in (0, 1]');
  num('capacityPerLevel', whole, 'an integer >= 0');
  num('biasWeightPerLevel', (v) => v >= 0, 'a finite number >= 0');
  num('instantSpawnPotatokens', (v) => Number.isInteger(v) && v >= 1, 'an integer >= 1');
  num('respawnMaterials', (v) => v > 0, 'a finite number > 0');
  num('respawnPotatokensPerTier', (v) => Number.isInteger(v) && v >= 1, 'an integer >= 1');
  num('discoveryPotatokens', whole, 'an integer >= 0');
  num('offlineSummaryMinSeconds', (v) => v >= 0, 'a finite number >= 0');
  const ms = e.dexMilestones;
  if (!Array.isArray(ms)) {
    errors.push('balance.economy.dexMilestones must be a list');
  } else {
    let prev = 0;
    for (const m of ms as { kids?: unknown; potatokens?: unknown }[]) {
      const kids = m?.kids;
      const pt = m?.potatokens;
      if (typeof kids !== 'number' || !Number.isInteger(kids) || kids <= prev) {
        errors.push('balance.economy.dexMilestones must have strictly increasing whole kid counts');
        break;
      }
      if (kids > kidCount) errors.push(`balance.economy.dexMilestones: ${kids} kids is more than the roster has (${kidCount})`);
      if (typeof pt !== 'number' || !Number.isInteger(pt) || pt < 0) errors.push('balance.economy.dexMilestones potatokens must be integers >= 0');
      prev = kids;
    }
  }

  const buildings = b.buildings as Record<string, unknown> | undefined;
  if (typeof buildings !== 'object' || buildings === null) return [...errors, 'balance.buildings is missing'];
  for (const id of BUILDING_IDS) {
    const t = buildings[id] as Record<string, unknown> | undefined;
    if (typeof t !== 'object' || t === null) {
      errors.push(`balance.buildings.${id} is missing`);
      continue;
    }
    const start = t.startLevel;
    const max = t.maxLevel;
    const base = t.costBase;
    const growth = t.costGrowth;
    const okInt = (v: unknown, min: number) => typeof v === 'number' && Number.isInteger(v) && v >= min;
    if (!okInt(start, 0)) errors.push(`balance.buildings.${id}.startLevel must be an integer >= 0`);
    if (!okInt(max, 1) || (okInt(start, 0) && (max as number) < (start as number))) {
      errors.push(`balance.buildings.${id}.maxLevel must be an integer >= max(1, startLevel)`);
    }
    if (typeof base !== 'number' || !Number.isFinite(base) || base <= 0) errors.push(`balance.buildings.${id}.costBase must be a finite number > 0`);
    if (typeof growth !== 'number' || !Number.isFinite(growth) || growth < 1) errors.push(`balance.buildings.${id}.costGrowth must be a finite number >= 1`);
  }
  // The Garden and capacity formulas count levels from 1.
  for (const id of ['garden', 'capacity'] as const) {
    const t = buildings[id] as Record<string, unknown> | undefined;
    if (t && t.startLevel !== 1) errors.push(`balance.buildings.${id}.startLevel must be 1`);
  }
  return errors;
}
