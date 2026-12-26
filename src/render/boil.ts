// Line boil (D-108): the kids' outlines gently redraw themselves, as in the owner's motion
// study. The study displaced each kid by smooth noise and changed the noise seven times a
// second; these are its numbers. Each drawing's corners are displaced (`InkSprite`), so only the
// kids boil, never the scenery they walk among (D-125), and nothing is drawn twice.

/** The motion study's numbers, in source px (the 256 px kid canvas). */
export const BOIL = {
  /** Noise cells per source px: a cell is about 45 px, so a line bends and never frays. */
  frequency: 0.022,
  /** The furthest a point moves where the noise is at ±1; it is usually under half that. */
  amplitudePx: 2.5,
  /** Redraws a second. */
  fps: 7,
  /** How many drawings take turns. */
  variants: 3,
};

/** How many noise cells the noise repeats after. */
export const CELLS = 8;

/** Which drawing shows at `ms`. */
export function boilVariant(ms: number): number {
  return Math.floor((ms / 1000) * BOIL.fps) % BOIL.variants;
}

/** Where variant `n` reads the noise, as a fraction of its round: far enough apart to look unrelated. */
function variantOffset(n: number): [number, number] {
  return [(n * 0.37) % 1, (n * 0.61) % 1];
}

/**
 * How far variant `n` moves the point (x, y) of a drawing, in source px: gradient noise in two
 * octaves (the study's `fractalNoise`), another field sideways than up and down.
 */
export function wobble(x: number, y: number, n: number): [number, number] {
  const [ox, oy] = variantOffset(n);
  const u = x * BOIL.frequency + ox * CELLS;
  const v = y * BOIL.frequency + oy * CELLS;
  const at = (c: number) => Math.max(-1, Math.min(1, gradientNoise(u, v, CELLS, c) + gradientNoise(u * 2, v * 2, CELLS * 2, c + 2) / 2)) * BOIL.amplitudePx;
  return [at(0), at(1)];
}

/** Perlin noise in about ±0.7, repeating every `period` cells; `channel` picks another field. */
function gradientNoise(x: number, y: number, period: number, channel: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const corner = (i: number, j: number): number => {
    const a = hash((((x0 + i) % period) + period) % period, (((y0 + j) % period) + period) % period, channel) * 2 * Math.PI;
    return Math.cos(a) * (fx - i) + Math.sin(a) * (fy - j);
  };
  const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(corner(0, 0), corner(1, 0), ease(fx)), mix(corner(0, 1), corner(1, 1), ease(fx)), ease(fy));
}

/** A fixed pseudo-random number in [0, 1) for a lattice point. */
function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ Math.imul(z + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}
