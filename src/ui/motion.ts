// The menus' motion (D-126), in Astra's terms (its motion-ui.md): u is ms since the action, and
// every value a function of u. Each is sampled finely into keyframes the browser runs itself, so
// it draws at the screen's full rate (120 Hz too) and never waits for the game's own frame.

const between = (u: number, a: number, b: number) => Math.min(1, Math.max(0, (u - a) / (b - a)));
/** From 0 at `a` to 1 at `b`, evenly. */
export const F = between;
/** The same, softly slowing (a cubic ease out). */
export const Q = (u: number, a: number, b: number): number => 1 - (1 - between(u, a, b)) ** 3;
/** Up and back down again between `a` and `b`: one smooth arch. */
export const A = (u: number, a: number, b: number): number => Math.sin(Math.PI * between(u, a, b));

/** Between samples the browser goes in a straight line: 6 ms apart, no eye can tell. */
const STEP = 6;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Plays `at(u)` on `node` for `ms`, and leaves it as its style says. With reduced motion, nothing
 * moves: null, and the caller goes on as if it had ended.
 */
export function play(node: Element, ms: number, at: (u: number) => Keyframe, options: KeyframeAnimationOptions = {}): Animation | null {
  if (reduced() || typeof node.animate !== 'function') return null;
  const n = Math.ceil(ms / STEP);
  const frames = Array.from({ length: n + 1 }, (_, i) => ({ ...at((i / n) * ms), offset: i / n }));
  return node.animate(frames, { duration: ms, easing: 'linear', fill: 'backwards', ...options });
}
