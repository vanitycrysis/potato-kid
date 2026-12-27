// How the weather moves (D-130), as functions of time after Astra's motion study
// (`mockups-4/surprises/motion.md`): what falls, drifts and shines, with nothing remembered from
// frame to frame. Places are the world's own, so the map can be moved under the weather: each mark
// has one spot in a tile a little larger than the view, and is drawn where that tile meets the view.

export interface View {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** One drawing for this frame, in world units. */
export interface Mark {
  part: string;
  x: number;
  y: number;
  across: number;
  up: number;
  turn: number;
  alpha: number;
}

/** World units in one CSS px of the opening view: the study's lengths are in those. */
const PX = 1080 / 412;
/** The slant of the rain: sideways for each unit down. */
const SLANT = -0.29;

/** A number from 0 to 1 that is always the same for the same three. */
export function chance(a: number, b: number, c = 0): number {
  let h = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const smooth = (u: number): number => {
  const v = Math.min(1, Math.max(0, u));
  return v * v * (3 - 2 * v);
};
/** In over `a` seconds, out over the last `b` of `life`. */
const ramp = (age: number, life: number, a: number, b = a): number => Math.max(0, Math.min(1, age / a, (life - age) / b));
const mod = (v: number, by: number): number => ((v % by) + by) % by;

/** How far a streak or a leaf is from its own spot at most: the tile must reach that far past the view. */
const FALL = 1020;
const DRIFT = 1260;

const near = (m: { x: number; y: number }, view: View): boolean => m.x > view.left - 90 && m.x < view.right + 90 && m.y > view.top - 90 && m.y < view.bottom + 90;

/** The size of the tile: in steps of a half, so that a pinch doesn't slide every mark along. */
function tile(view: View, room: number): [number, number] {
  const step = (size: number) => 1.5 ** Math.ceil(Math.log(size) / Math.log(1.5) - 1e-9);
  return [step(view.right - view.left + 2 * room), step(view.bottom - view.top + 2 * room)];
}

/** How many marks the tile needs for `n` of them to be in view. */
function fill(n: number, view: View, room: number): number {
  const [w, h] = tile(view, room);
  return Math.round((n * w * h) / ((view.right - view.left) * (view.bottom - view.top)));
}

/** Where a spot of the endless tile (0 to 1 both ways) is in this view, `room` beyond its edges. */
export function spot(u: number, v: number, view: View, room: number): { x: number; y: number } {
  const [w, h] = tile(view, room);
  const [l, t] = [view.left - room, view.top - room];
  return { x: l + mod(u * w - l, w), y: t + mod(v * h - t, h) };
}

/** A mark's turn in its own endless round: which round it is in, and seconds into it. */
function turn(t: number, i: number, round: number): { k: number; age: number } {
  const at = t / round + chance(i, 1);
  const k = Math.floor(at);
  return { k, age: (at - k) * round };
}

/** Rain: streaks that end on the ground, each with a tick where it lands, unless that is water. */
export function rain(t: number, n: number, view: View, wet: (x: number, y: number) => boolean, out: Mark[]): void {
  const all = fill(n / 0.62, view, FALL);
  // From far off a streak is wider, or it would be too fine to see.
  const wide = Math.min(1.55, Math.max(1, (view.right - view.left) / 1080));
  for (let i = 0; i < all; i++) {
    const round = 0.95 + 0.35 * chance(i, 2);
    const { k, age } = turn(t, i, round);
    const life = 0.58 + 0.3 * chance(i, k, 1);
    const at = spot(chance(i, k, 2), chance(i, k, 3), view, FALL);
    if (age < life) {
      const speed = (320 + 110 * chance(i, k, 4)) * PX;
      const left = (life - age) * speed;
      const size = 0.55 + 0.45 * chance(i, k, 5);
      const [x, y] = [at.x - SLANT * left, at.y - left];
      if (near({ x, y }, view)) out.push({ part: 'weather_drop', x, y, across: wide, up: size, turn: Math.atan(-SLANT), alpha: ramp(age, life, 0.06) });
    } else if (i % 3 === 0 && near(at, view) && !wet(at.x, at.y)) {
      const after = (age - life) / 0.2;
      if (after < 1) out.push({ part: 'weather_tick', x: at.x, y: at.y, across: 0.6 + 0.4 * after, up: 0.6 + 0.4 * after, turn: 0, alpha: 0.8 * (1 - after) });
    }
  }
}

/** Rings on water: at most `n` at once, on the sites in view. A site: its middle, and how far from it rain falls. */
export function rings(t: number, n: number, sites: readonly { x: number; y: number; across: number; up: number }[], out: Mark[]): void {
  let shown = 0;
  sites.forEach((s, i) => {
    if (shown >= n) return;
    const { k, age } = turn(t, Math.round(s.x) + i, 1.15);
    if (age >= 0.46) return;
    shown++;
    const u = 1 - (1 - age / 0.46) ** 3;
    const a = 2 * Math.PI * chance(i, k, 6);
    const far = Math.sqrt(chance(i, k, 7));
    out.push({ part: 'weather_ring', x: s.x + s.across * far * Math.cos(a), y: s.y + s.up * far * Math.sin(a), across: 0.11 + 0.89 * u, up: 0.14 + 0.86 * u, turn: 0, alpha: Math.min(1, (0.46 - age) / 0.28) });
  });
}

/** Loose leaves on the wind, and now and then the curl of a gust. */
export function leaves(t: number, n: number, curls: number, view: View, out: Mark[]): void {
  const all = fill(n, view, DRIFT);
  for (let i = 0; i < all; i++) {
    const life = 4 + 3 * chance(i, 11);
    const { k, age } = turn(t, i, life + 0.6);
    if (age >= life) continue;
    const from = spot(chance(i, k, 12), chance(i, k, 13), view, DRIFT);
    const speed = (85 + 50 * chance(i, k, 14)) * PX;
    const lift = Math.sin((2 * Math.PI * age) / 1.8 + 6 * chance(i, k, 15));
    const [x, y] = [from.x + speed * (age - life / 2), from.y + 0.12 * speed * (age - life / 2) + 9 * PX * lift];
    if (near({ x, y }, view)) out.push({ part: `weather_leaf_${1 + (i % 3)}`, x, y, across: 1, up: 1, turn: 2.2 * age + 0.6 * lift, alpha: ramp(age, life, 0.4) });
  }
  for (let i = 0; i < curls; i++) {
    const { k, age } = turn(t, 40 + i, 3.4);
    if (age >= 0.9) continue;
    const at = spot(chance(i, k, 16), chance(i, k, 17), view, -60);
    out.push({ part: `weather_curl_${1 + (i % 3)}`, x: at.x + 40 * PX * age, y: at.y, across: 1, up: 1, turn: 0, alpha: 0.75 * ramp(age, 0.9, 0.25, 0.4) });
  }
}

/** Banks of mist, in three layers, each at its own pace and never still. */
export function banks(t: number, n: number, view: View, out: Mark[]): void {
  for (let i = 0; i < n; i++) {
    const layer = i % 3;
    // They come round on their own tile: rows apart, so no two lie on each other for long.
    const at = spot(chance(i, 21), (i + 0.5 * chance(i, 22)) / n, { left: view.left - [4, 7, 10][layer]! * PX * t, right: view.right - [4, 7, 10][layer]! * PX * t, top: view.top, bottom: view.bottom }, 420);
    const drift = 3 * PX * Math.sin((2 * Math.PI * t) / [24, 32, 40][layer]! + 6 * chance(i, 23));
    out.push({ part: `weather_bank_${1 + layer}`, x: at.x + [4, 7, 10][layer]! * PX * t, y: at.y + drift, across: chance(i, 24) < 0.5 ? -1 : 1, up: 1, turn: 0, alpha: 1 - 0.14 * layer });
  }
}

/** A night's small lights on the lawn: pins, and among them a few with four points. */
export function lights(t: number, pins: number, glints: number, view: View, out: Mark[]): void {
  const [all, small] = [fill(pins + glints, view, 20), fill(pins, view, 20)];
  for (let i = 0; i < all; i++) {
    const at = spot(chance(i, 31), chance(i, 32), view, 20);
    const breath = Math.sin((2 * Math.PI * t) / (3.2 + 2.9 * chance(i, 33)) + 6 * chance(i, 34));
    out.push({ part: i < small ? 'weather_light' : 'weather_glint', x: at.x, y: at.y, across: 1, up: 1, turn: 0, alpha: 0.75 + 0.17 * breath });
  }
}

/** Glints that come and go on the bow and the wet paths. */
export function sparkle(t: number, places: readonly { x: number; y: number }[], out: Mark[]): void {
  places.forEach((p, i) => {
    const { age } = turn(t, 60 + i, 8);
    if (age < 1.2) out.push({ part: 'weather_glint', x: p.x, y: p.y, across: 1, up: 1, turn: 0, alpha: Math.sin((Math.PI * age) / 1.2) });
  });
}

/** A jump in a puddle, and the wait until the next: seconds. */
const JUMP = 0.78;
const REST = 1.1;

/** Kid `id` standing in a puddle at `t`: how high it is, how much it gives, and seconds since it pushed off and landed (below 0: not yet). */
export function jump(t: number, id: number): { lift: number; squash: number; pushed: number; landed: number } {
  const { age } = turn(t, id, JUMP + REST + 1.5 * chance(id, 81));
  const u = (age - 0.2) / 0.4;
  const lift = u > 0 && u < 1 ? 11 * PX * 4 * u * (1 - u) : 0;
  // It gathers itself, and gives again where it lands.
  const squash = age < 0.2 ? 0.05 * Math.sin((Math.PI * age) / 0.2) : u >= 1 && age < JUMP ? 0.06 * Math.sin((Math.PI * (age - 0.6)) / 0.18) : 0;
  return { lift, squash, pushed: age - 0.2, landed: age - 0.6 };
}

/** The water a jump sends up beside its feet, never under the belly, where it would look like more legs. */
export function splash(x: number, y: number, half: number, { pushed, landed }: { pushed: number; landed: number }, out: Mark[]): void {
  const age = landed >= 0 ? landed : pushed;
  if (age < 0 || age >= 0.46) return;
  const [size, u] = [landed >= 0 ? 1 : 0.6, age / 0.32];
  if (landed >= 0) out.push({ part: 'weather_ring', x, y, across: 1.2 * (0.3 + 0.7 * (1 - (1 - age / 0.46) ** 3)), up: 1.2 * (0.3 + 0.7 * (1 - (1 - age / 0.46) ** 3)), turn: 0, alpha: Math.min(1, (0.46 - age) / 0.28) });
  if (u >= 1) return;
  for (const side of [-1, 1]) {
    for (const far of [0.45, 1]) {
      out.push({ part: 'weather_tick', x: x + side * (half + size * far * 17 * PX * u), y: y - size * 13 * PX * 4 * u * (1 - u) * (1.3 - 0.5 * far), across: size, up: size, turn: side * 0.7 * far, alpha: 1 - u * u });
    }
  }
}

/** A falling star `age` seconds after it was seen at (x, y): gone after `STAR_SECONDS`. */
export const STAR_SECONDS = 1.32;
const PATH = [206 * PX, 61 * PX, 24 * PX] as const;
/** Whether a star from (x, y), tail and all, would pass over any of these kids. */
export function crosses(x: number, y: number, kids: readonly { x: number; y: number }[]): boolean {
  for (let u = -0.5; u <= 1; u += 0.05) {
    const at = { x: x + PATH[0] * u, y: y + PATH[1] * u + (u > 0 ? PATH[2] * u * u : 0) };
    if (kids.some((k) => Math.abs(k.x - at.x) < 110 && at.y < k.y + 30 && at.y > k.y - 200)) return true;
  }
  return false;
}
export function star(age: number, x: number, y: number, size: number, out: Mark[]): void {
  if (age < 0 || age >= STAR_SECONDS) return;
  const u = age / STAR_SECONDS;
  const [ax, ay, by] = PATH;
  out.push({ part: 'weather_star', x: x + ax * u, y: y + ay * u + by * u * u, across: size * Math.min(1, (STAR_SECONDS - age) / 0.36), up: size, turn: Math.atan2(ay + 2 * by * u, ax), alpha: ramp(age, STAR_SECONDS, 0.16, 0.3) });
}

/** How far a change is, `age` seconds into one of `seconds`: 0 to 1, gently at both ends. */
export const change = (age: number, seconds: number): number => (seconds > 0 ? smooth(age / seconds) : 1);
