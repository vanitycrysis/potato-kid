// How things on the map move in the wind (D-125): Astra's motion study for Applebrook
// (`motion-a.mjs`), as functions of time. A gust travels across the map, and what bends does so
// in a wave: the root holds, the tip follows late and swings back past where it stood.

/** Seconds in one round of the wind, and how far a gust travels in a second, in world units. */
const PERIOD = 4;
const TRAVEL = 440;

/** How much harder than on a clear day it blows (D-130): 1 is a clear day's. */
let force = 1;
export const blow = (k: number): void => void (force = k);

/** One round of the wind, looked up instead of worked out for every corner of every leaf. */
const STEPS = 1024;
const table = Float32Array.from({ length: STEPS + 1 }, (_, i) => {
  const a = (i / STEPS) * 2 * Math.PI;
  return 0.52 * Math.sin(a - 0.3) + 0.32 * Math.sin(2 * a - 1.34) + 0.19 * Math.sin(3 * a - 2.69) + 0.085 * Math.sin(5 * a + 0.85);
});

/** The wind at `t` seconds, `x` world units along its way: about −1 to 1, two unequal gusts and a lull. */
export function breeze(t: number, x = 0): number {
  const p = (t - x / TRAVEL) / PERIOD;
  const at = (p - Math.floor(p)) * STEPS;
  const i = Math.floor(at);
  return table[i]! + (table[i + 1]! - table[i]!) * (at - i);
}

/** [seconds the tip lags the root, how far the tip goes, seconds the whole thing lags the wind]. */
const PLANTS = {
  grass: [0.16, 9, 0],
  stem: [0.23, 10, 0.03],
  leaf: [0.16, 7, 0.06],
  reed: [0.3, 15, 0.1],
  branch: [0.44, 6, 0.2],
  sprout: [0.26, 11, 0.04],
  crop: [0.19, 8, 0.02],
} as const;
export type Plant = keyof typeof PLANTS;

/** How far sideways a plant is blown at height `u` (0 its root, 1 its tip). */
export function bend(kind: Plant, t: number, u: number, x = 0): number {
  if (u <= 0) return 0;
  const [lag, size, mass] = PLANTS[kind];
  const d = t - mass - lag * u;
  const load = breeze(d, x);
  return force * size * u * (0.22 + 0.78 * u) * (load + 0.28 * u * (load - breeze(d - 0.22, x)));
}

/** The lantern on its hook: radians. */
export const lanternSwing = (t: number, x: number): number => 0.072 * breeze(t - 0.57, x) + 0.019 * breeze(t - 0.89, x);

/** How a kid's weight goes into what it does: it leans, gives, and its feet stay where they are. */
export interface Weight {
  /** Radians it leans over, to the right if above 0. */
  lean: number;
  /** How much of its height it gives, 0 to 1. */
  squash: number;
  /** How far its top goes sideways besides, in source px. */
  shift: number;
}

/** The swing with somebody on it, seen from in front: it comes and goes, a little larger when near. */
export function swinging(t: number): { x: number; y: number; k: number } & Weight {
  const a = (2 * Math.PI * t) / 4;
  const theta = 0.408 * Math.sin(a + 0.09 * Math.sin(a - 0.4) + 0.047 * Math.sin(2 * a));
  const depth = 190 * Math.sin(theta);
  return {
    x: depth * 0.15,
    y: 190 * Math.cos(theta) + 0.39 * depth - 190,
    k: 1 + depth / 870,
    // The seat passes its lowest point before its rider takes the load.
    lean: -0.074 * Math.cos(a - 0.51) + 0.017 * Math.sin(2 * a - 0.76),
    squash: 0.049 * Math.cos(a - 0.16) ** 4,
    shift: 0,
  };
}

/** How far a rope of the swing bows out at `u` of its length: straight under load, slack at each turn. */
export const ropeBow = (t: number, u: number, side: number): number => Math.sin(Math.PI * u) * (0.35 * breeze(t - 0.24 * u, side) + 1.88 * Math.sin((t * Math.PI) / 2 - 0.21 * u) ** 3);

/** A butterfly about its flowers: where, its turn, and where its wings are in their beat. */
export function butterfly(t: number): { x: number; y: number; roll: number; beat: number } {
  const a = (2 * Math.PI * t) / 4;
  const drift = a + 0.24 * Math.sin(a - 0.3) - 0.12 * Math.sin(2 * a + 0.2);
  return { x: 101 * Math.sin(drift), y: -118 + 34 * Math.sin(2 * drift) + 9 * Math.sin(3 * a), roll: 0.37 * Math.cos(drift) - 0.1 * Math.sin(3 * a), beat: 11 * a + 1.24 * Math.sin(2 * a) + 0.54 * Math.sin(3 * a + 1) };
}

/** Seconds in one round of a kid's work in a field. */
export const FARM_SECONDS = 3;
/** When it has pressed the earth down on either side, and what of it flies up: [start, side, how far, how high]. */
const PRESSES = { right: 0.58, left: 2.03 };
const CRUMBS = [
  [0.54, 1, 30, 19],
  [0.625, 1, 23, 33],
  [0.71, 1, 41, 21],
  [2, -1, 30, 19],
  [2.085, -1, 23, 33],
  [2.17, -1, 41, 21],
] as const;
export const FARM_CRUMBS = CRUMBS.length;

/** A kid pressing the earth down about its plants, `t` seconds into its round: long to its right, then shorter to its left. */
export function farming(t: number): Weight {
  const right = bump(t, 0.1, 0.51, 0.91, 1.37);
  const left = bump(t, 1.51, 1.97, 2.26, 2.84);
  const pat = bump(t, 0.45, 0.57, 0.79, 1.02);
  const tamp = bump(t, 1.91, 2.04, 2.17, 2.39);
  const release = bump(t, 0.92, 1.07, 1.12, 1.29) + 0.66 * bump(t, 2.29, 2.42, 2.46, 2.65);
  return { lean: 0.117 * right - 0.081 * left + 0.022 * pat - 0.014 * tamp, squash: 0.074 * pat + 0.053 * tamp - 0.019 * release, shift: 4.7 * right - 3.9 * left };
}

/**
 * How much of its lean a farming kid has room for, 0 to 1: with that much, none of `points` (its
 * drawing's corners about its feet) ever goes further than `room` to either side. `top`: the height
 * a shift is given at. Only the widest kids get less than all of it (Codex review, #168).
 */
export function leanWithin(points: readonly { x: number; y: number }[], room: number, top: number): number {
  let most = 1;
  for (let t = 0; t < FARM_SECONDS; t += 0.05) {
    const { lean, squash, shift } = farming(t);
    const over = lean + shift / top;
    const wider = 1 + 0.32 * squash;
    for (const p of points) {
      const push = -p.y * over;
      if (push === 0) continue;
      const left = room - Math.sign(push) * wider * p.x;
      most = Math.min(most, Math.max(0, left / Math.abs(push)));
    }
  }
  return most;
}

/** Crumb `i` about a farming kid's feet, or null while it isn't in the air. */
export function farmCrumb(i: number, t: number): { x: number; y: number; size: number } | null {
  const [start, side, far, high] = CRUMBS[i]!;
  const n = i % 3;
  const u = (t - start) / (0.41 + 0.06 * n);
  if (u <= 0 || u >= 1) return null;
  const up = 4 * u * (1 - u);
  return { x: side * (69 + far * u), y: -14 - high * up, size: Math.sqrt(up) * (1 - n / 6) };
}

/** How far the tip of a plant swings after a kid has pressed the earth on its side (`right` of the kid or left). */
export function cropKick(t: number, right: boolean, u: number): number {
  const since = ((((t - (right ? PRESSES.right : PRESSES.left)) % FARM_SECONDS) + FARM_SECONDS) % FARM_SECONDS) - 0.09 * u;
  return (right ? 1 : -1) * 12 * u * u * ringing(since, 18);
}

/** Seconds in one round of a kid's splashing. */
export const SPLASH_SECONDS = 3;
/** A drop's start, which side it flies to, how far and how high. */
const DROPS = [[0.32, -1, 47, 37], [0.42, 1, 66, 45], [0.51, -1, 25, 25], [1.47, 1, 78, 50], [1.53, -1, 60, 32], [1.68, -1, 38, 54], [1.81, 1, 30, 34]] as const;
export const SPLASH_DROPS = DROPS.length;
const bump = (t: number, a: number, b: number, c: number, d: number) => ease((t - a) / (b - a)) - ease((t - c) / (d - c));
const ringing = (t: number, w: number) => (t > 0 ? Math.sin(w * t) * Math.exp(-6 * t) : 0);

/** A kid splashing, `t` seconds into its round: how hard its hands are down (0 to 1), and how it bobs. */
export function splashing(t: number): { hit: number; bob: number } {
  const hit = bump(t, 0.24, 0.36, 0.51, 0.72) + bump(t, 1.36, 1.5, 1.81, 2.03);
  const dip = bump(t, 0.05, 0.22, 0.24, 0.39) + bump(t, 1.06, 1.31, 1.36, 1.52);
  return { hit, bob: 6 * dip - 7 * hit + 3 * Math.sin((2 * Math.PI * t) / SPLASH_SECONDS) + 4 * ringing(t - 0.62, 12) + 5 * ringing(t - 1.87, 11) };
}

/** Drop `i` of a splash about the water's middle, or null while it isn't in the air. */
export function splashDrop(i: number, t: number): { x: number; y: number; size: number; angle: number } | null {
  const [start, side, high, reach] = DROPS[i]!;
  const u = (t - start) / (0.32 + high * 0.005);
  if (u <= 0 || u >= 1) return null;
  const up = 4 * u * (1 - u);
  return { x: side * (65 + reach * u), y: -high * up, size: Math.sqrt(up) * (0.7 + high / 280), angle: Math.atan2(side * reach, 4 * high * (1 - 2 * u)) };
}

/** The little ring drop `i` makes where it falls back: where, and how far it has spread (0 to 1), or null. */
export function splashRing(i: number, t: number): { x: number; u: number } | null {
  const [start, side, high, reach] = DROPS[i]!;
  const u = (t - start - 0.32 - high * 0.005) / 0.37;
  return u > 0 && u < 1 ? { x: side * (65 + reach), u } : null;
}

/** The ring of water about a splashing kid, `a` radians round it. */
export function waterRing(a: number, t: number, hit: number): { x: number; y: number } {
  const x = (81 + 6 * hit) * Math.cos(a);
  const u = Math.sin(a);
  return { x, y: (12 + hit) * u + 1.7 * Math.sin(0.078 * x - (10 * Math.PI * t) / SPLASH_SECONDS) * (0.3 + 0.7 * hit) * u * u };
}

/** 0 to 1 over 0 to 1, slow at both ends. */
export function ease(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

// --- A tub: how a marker goes in, and how its seed grows (D-128) ---

/** Where the kids' markers stand in a tub about its ground, in the order they are added (plots A). */
export const MARKS = [
  { x: -14, y: -62 },
  { x: 40.6, y: -51 },
  { x: -67.2, y: -60 },
  { x: 85.4, y: -70 },
  { x: -14, y: -42 },
] as const;
/** Where the first one stands, by how many there are: it goes back to make room in front. */
const FIRST = [-62, -71, -74, -74, -84] as const;
/** Seconds the first one is ahead of the marker it makes room for, and until that one has settled. */
export const MARK_LEAD = 0.19;
export const MARK_SECONDS = 0.6;

/** How far back the first marker stands with `n` of them, the last one `t` seconds after it began to go in. */
export function firstMark(n: number, t: number): number {
  if (n < 2) return 0;
  const from = FIRST[Math.min(n, 5) - 2]!;
  return from + (FIRST[Math.min(n, 5) - 1]! - from) * ease((t + MARK_LEAD) / 0.28) - FIRST[0];
}

/** Marker `i`, `t` seconds after it began to go in: a short hop, a press into the earth, one spring back. */
export function marking(i: number, t: number): { y: number; size: number; angle: number; near: number; height: number; heap: number; sink: number; leafWidth: number; leaves: [number, number] } {
  const u = Math.min(1, Math.max(0, t / 0.205));
  const after = t - 0.205;
  const up = 4 * u * (1 - u);
  const press = bump(after, 0, 0.077, 0.086, 0.18);
  const spring = bump(after, 0.117, 0.207, 0.21, 0.303);
  const load = press - 0.49 * spring;
  const leaf = (j: number) => {
    const s = after - 0.021 - 0.017 * j;
    return (j ? 1 : -1) * (0.35 * bump(s, -0.038, 0.076, 0.081, 0.166) - 0.2 * bump(s, 0.122, 0.19, 0.196, 0.31));
  };
  return {
    y: -12 * up + 6 * load,
    size: ease(t / 0.107),
    angle: (i % 2 ? 1 : -1) * (0.125 * Math.sin(u * Math.PI) - 0.08 * load),
    // The one in front tips towards us on its way, clear of the others.
    near: i === 4 ? 1 - 0.37 * up - 0.083 * spring : 1,
    height: 1 - 0.14 * load,
    heap: ease((after + 0.045) / 0.068) * (1 + 0.24 * load),
    sink: 4.5 * press,
    leafWidth: 1 - 0.17 * bump(after, 0.015, 0.08, 0.129, 0.186),
    leaves: [leaf(0), leaf(1)],
  };
}

/** The steps of a seed's growth, in seconds of Astra's study: the shoot is up, its first leaves are open, it is ripe. */
export const GROWTH = { up: 0.5, leaves: 1.45, ripe: 2.6 } as const;
/** Seconds a harvested plant takes to go. */
export const HARVEST_SECONDS = 0.54;

/** Where each leaf hangs on the grown stem, how it is turned and how large it is, in the order they open. */
const LEAVES = [
  { at: [-5, -54], turn: -9, across: -1.77, up: 1.95, opens: [0.52, 0.44, 0.98] },
  { at: [-6, -67], turn: 0, across: 2.03, up: 1.88, opens: [0.72, 0.43, -1.02] },
  { at: [-1, -21], turn: -22, across: -1.3, up: 1.1, opens: [1.54, 0.34, 1.24] },
  { at: [0, -21], turn: 23, across: 1.35, up: 1.02, opens: [1.72, 0.35, -1.22] },
  { at: [-6, -71], turn: 0, across: 1.34, up: 1.34, opens: [1.98, 0.37, 0.44] },
] as const;
export const PLANT_LEAVES = LEAVES.length;

export interface Growth {
  /** The stem: a curve from the root by (cx, cy) to its tip, and how thick it is. */
  x: number;
  y: number;
  cx: number;
  cy: number;
  thick: number;
  /** The whole plant about its root. */
  scale: number;
  angle: number;
  leaves: { x: number; y: number; across: number; up: number; angle: number }[];
  /** 0 to 1: the darker earth about the root, the smooth earth, the ripe glow, its sign and its two stars. */
  patch: number;
  soil: number;
  glow: number;
  sign: number;
  stars: [number, number];
}

/** A plant grown as far as `m` (see `GROWTH`), in the wind at `t` seconds, `x` along its way; null: still. */
export function growth(m: number, t: number | null, x: number): Growth {
  const rise = ease((m - 0.16) / 0.67);
  // A hook in the soft tip uncurls before the first two leaves take their full weight.
  const hook = 1 - ease((m - 0.38) / 0.51);
  const full = ease((m - 1.49) / 0.65);
  const wind = t === null ? 0 : ease((m - 0.42) / 0.42);
  const tip = { x: rise * (-8 + 50 * hook) + (wind && wind * bend('sprout', t!, 1, x)), y: rise * (-84 + 55 * hook) };
  const mid = { x: rise * (3 - 15 * hook) + (wind && wind * bend('sprout', t!, 0.5, x)), y: rise * (-51 - 24 * hook) };
  const sway = wind && wind * (0.19 * breeze(t! - 0.33, x) + 0.07 * breeze(t! - 0.46, x)) * 0.46;
  return {
    x: tip.x,
    y: tip.y,
    cx: mid.x,
    cy: mid.y,
    thick: ease((m - 0.16) / 0.21),
    scale: 0.69 + 0.31 * full,
    angle: -0.122 * (1 - full),
    leaves: LEAVES.map(({ at: [sx, sy], turn, across, up, opens: [start, long, fold] }) => {
      // Each leaf stays where it hangs on the stem as that bends.
      const u = (102 - Math.sqrt(102 ** 2 + 72 * sy)) / 36;
      const age = (m - start) / long;
      const open = ease(age) + 0.09 * bump(age, 0.7, 1.01, 1.01, 1.48);
      return { x: sx + 2 * u * (1 - u) * (mid.x - 3) + u * u * (tip.x + 8), y: sy + 2 * u * (1 - u) * (mid.y + 51) + u * u * (tip.y + 84), across: across * open, up: up * open, angle: (turn * Math.PI) / 180 + (1 - open) * fold + sway };
    }),
    patch: ease((m - 0.216) / 0.084),
    soil: ease((m - 0.04) / 0.26),
    glow: ease((m - 1.72) / 0.62),
    sign: ease((m - 2.12) / 0.32),
    stars: [ease((m - 2.12) / 0.22), ease((m - 2.25) / 0.24)],
  };
}

/** The two twinkles about a ripe plant: where, about the tub's ground, and how large, at `t` seconds. */
export function twinkle(i: number, t: number): { x: number; y: number; size: number } {
  const phase = (3 * 2 * Math.PI * t) / 4 + i;
  return { x: -138 + 178 * i, y: -162 - 62 * i + 6 * Math.cos(phase), size: 0.67 + 0.34 * Math.sin(phase) };
}
