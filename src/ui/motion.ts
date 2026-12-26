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

/** A raised tab goes down and another comes up in its place, with its page after it (Astra's Garden tabs). */
export function turnTab(from: HTMLElement | null, to: HTMLElement, page: readonly HTMLElement[]): void {
  // Cloth: it snaps up through the middle.
  const raised = (v: number) => (v > 0.5 ? 0.82 + 0.18 * v : 0.22 * v);
  // Its word takes the cloth's colours as the cloth passes, never pale on paper.
  const [lit, dim] = [getComputedStyle(to).color, from ? getComputedStyle(from).color : ''];
  if (from) play(from, 140, (u) => ({ color: 1 - F(u, 0, 140) ** 2 > 0.5 ? lit : dim }));
  if (from) play(to, 200, (u) => ({ color: Q(u, 20, 200) > 0.5 ? lit : dim }));
  for (const pseudoElement of ['::before', '::after']) {
    if (from) play(from, 140, (u) => ({ opacity: 1, transformOrigin: '50% 100%', transform: `scaleY(${raised(1 - F(u, 0, 140) ** 2)})` }), { pseudoElement });
    play(to, 200, (u) => ({ transformOrigin: '50% 100%', transform: `scaleY(${raised(Q(u, 20, 200))})` }), { pseudoElement });
  }
  for (const n of page) play(n, 200, (u) => ({ opacity: Q(u, 20, 200), translate: `0 ${11 * (1 - Q(u, 20, 200))}px` }));
}

/** Where the bow of each coin's flight goes, px to the side. */
const BOWS = [-21, 61, -25, 75, -29];

/**
 * What was just given flies up to its place in the HUD (Astra's coins, 400 ms): five drawings of
 * `from`, one after another. They are only a picture: the amount is the player's already.
 */
export function flyTo(from: HTMLImageElement, to: Element | null): void {
  if (!to || reduced()) return;
  const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
  if (!a.width || !b.width) return;
  BOWS.forEach((bow, i) => {
    const coin = from.cloneNode() as HTMLImageElement;
    coin.className = 'coin-flight';
    coin.alt = '';
    coin.setAttribute('aria-hidden', 'true');
    document.body.append(coin);
    const [start, land] = [26 * i, 240 + 40 * i];
    const [dx, dy] = [b.x + b.width / 2 - a.x - a.width / 2, b.y + b.height / 2 - a.y - a.height / 2];
    Object.assign(coin.style, { left: `${a.x + a.width / 2}px`, top: `${a.y + a.height / 2}px` });
    const gone = play(coin, land, (u) => {
      const k = F(u, start, land);
      const [v, s] = [k * k * (3 - 2 * k), Math.sin(Math.PI * k)];
      return { opacity: u < start ? 0 : 1, transform: `translate(${dx * v + bow * s}px, ${dy * v}px) rotate(${24 * s}deg) scale(${0.92 + 0.133 * v + 0.13 * s})` };
    });
    if (gone) gone.onfinish = gone.oncancel = () => coin.remove();
    else coin.remove();
  });
}
