// How things on the map move in the wind (D-125): Astra's motion study for Applebrook
// (`motion-a.mjs`), as functions of time. A gust travels across the map, and what bends does so
// in a wave: the root holds, the tip follows late and swings back past where it stood.

/** Seconds in one round of the wind, and how far a gust travels in a second, in world units. */
const PERIOD = 4;
const TRAVEL = 440;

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
  return size * u * (0.22 + 0.78 * u) * (load + 0.28 * u * (load - breeze(d - 0.22, x)));
}

/** The lantern on its hook: radians. */
export const lanternSwing = (t: number, x: number): number => 0.072 * breeze(t - 0.57, x) + 0.019 * breeze(t - 0.89, x);

/** The swing with somebody on it, seen from in front: it comes and goes, a little larger when near. */
export function swinging(t: number): { x: number; y: number; k: number; lean: number } {
  const a = (2 * Math.PI * t) / 4;
  const theta = 0.408 * Math.sin(a + 0.09 * Math.sin(a - 0.4) + 0.047 * Math.sin(2 * a));
  const depth = 190 * Math.sin(theta);
  return { x: depth * 0.15, y: 190 * Math.cos(theta) + 0.39 * depth - 190, k: 1 + depth / 870, lean: -0.077 * Math.cos(a - 0.35) + 0.025 * Math.sin(2 * a - 0.7) };
}

/** A butterfly about its flowers: where, its turn, and where its wings are in their beat. */
export function butterfly(t: number): { x: number; y: number; roll: number; beat: number } {
  const a = (2 * Math.PI * t) / 4;
  const drift = a + 0.24 * Math.sin(a - 0.3) - 0.12 * Math.sin(2 * a + 0.2);
  return { x: 101 * Math.sin(drift), y: -118 + 34 * Math.sin(2 * drift) + 9 * Math.sin(3 * a), roll: 0.37 * Math.cos(drift) - 0.1 * Math.sin(3 * a), beat: 11 * a + 1.24 * Math.sin(2 * a) + 0.54 * Math.sin(3 * a + 1) };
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
