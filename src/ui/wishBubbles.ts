import type { Want, Wish } from '../sim/wishes';
import { el, icon, ui } from './dom';
import { F, play, Q } from './motion';
import type { Candidate, Rect } from './nameplates';

// Wishes on the map (D-130): a small thought bubble over each kid that has one, in a DOM layer over
// the world and under the HUD, like the nicknames. The same size at every zoom. It is a picture: a
// tap on it is a tap on its kid (`at`).

/** The bubble, CSS px (Astra's `wish_bubble` at 38 × 45), and its place over the kid; `target`: what a tap on it hits. */
export const BUBBLE = { width: 38, height: 45, gap: 2, clear: 2, finger: 44, target: 44 } as const;
/** How far over its place it may stand, CSS px, when that is taken. */
const LIFTS = [0, 12, 24] as const;
/** One that was in the way shows again only after this long clear, so it never flickers. */
const REVEAL_MS = 200;

/** The picture in a wish's bubble. */
export function wishIcon(want: Want): string {
  if (want.kind === 'food') return `icon_food_${want.food}`;
  if (want.kind === 'seat') return `icon_${want.site}`;
  if (want.kind === 'trail') return 'icon_trail_wish';
  return want.kind === 'friend' ? 'icon_friend' : 'icon_name';
}

const meets = (a: Rect, b: Rect, by = 0): boolean => a.left < b.right + by && b.left < a.right + by && a.top < b.bottom + by && b.top < a.bottom + by;

/**
 * Where each bubble stands this frame: over the middle of its kid, or a little higher, wherever it
 * covers no kid, no other bubble and nothing in `exclusions`, inside `band` and clear of the
 * finger; at the height it had (`lifts`) while that is still free. One with no such place is left
 * out: its kid's page and the Notebook have the wish too. The frontmost kid chooses first.
 */
export function layoutBubbles(kids: readonly Candidate[], wishing: ReadonlySet<number>, band: Rect, exclusions: readonly Rect[], finger: { x: number; y: number } | null, lifts: ReadonlyMap<number, number> = new Map()): Map<number, Rect & { lift: number }> {
  const out = new Map<number, Rect & { lift: number }>();
  const half = BUBBLE.finger / 2;
  const blocks = [...exclusions, ...(finger ? [{ left: finger.x - half, top: finger.y - half, right: finger.x + half, bottom: finger.y + half }] : [])];
  // A held kid is on its way somewhere: its wish waits.
  const order = kids.filter((k) => wishing.has(k.id) && !k.held).sort((a, b) => b.feet.y - a.feet.y || a.id - b.id);
  for (const k of order) {
    const had = lifts.get(k.id);
    for (const lift of had === undefined ? LIFTS : [had, ...LIFTS]) {
      const left = k.feet.x - BUBBLE.width / 2;
      const bottom = k.box.top - BUBBLE.gap - lift;
      const r = { left, right: left + BUBBLE.width, top: bottom - BUBBLE.height, bottom, lift };
      if (r.left < band.left || r.right > band.right || r.top < band.top || r.bottom > band.bottom) continue;
      if (kids.some((o) => o.id !== k.id && meets(r, o.box))) continue;
      if (blocks.some((b) => meets(r, b, BUBBLE.clear)) || [...out.values()].some((b) => meets(r, b, BUBBLE.clear))) continue;
      out.set(k.id, r);
      break;
    }
  }
  return out;
}

/** The bubbles' layer: one element a wish, reused across frames. */
export class WishBubbles {
  readonly root = el('div', 'wish-bubbles');
  private readonly shown = new Map<number, { node: HTMLElement; key: string; rect: Rect & { lift: number } }>();
  private readonly blocked = new Map<number, number>();
  /** Kids whose heart rises at the next frame. */
  private readonly rising = new Set<number>();

  constructor() {
    this.root.setAttribute('aria-hidden', 'true');
  }

  update(wishes: readonly Wish[], kids: readonly Candidate[], band: Rect, exclusions: readonly Rect[], finger: { x: number; y: number } | null, now: number): void {
    this.rise(kids, band, exclusions);
    if (!wishes.length && !this.shown.size) return;
    const placed = layoutBubbles(kids, new Set(wishes.map((w) => w.kidId)), band, exclusions, finger, new Map([...this.shown].map(([id, b]) => [id, b.rect.lift])));
    for (const [id, b] of this.shown) {
      if (placed.has(id) && wishes.some((w) => w.kidId === id)) continue;
      b.node.remove();
      this.shown.delete(id);
    }
    for (const id of this.blocked.keys()) if (!wishes.some((w) => w.kidId === id)) this.blocked.delete(id);
    for (const w of wishes) {
      const r = placed.get(w.kidId);
      if (!r) {
        this.blocked.set(w.kidId, now);
        continue;
      }
      const since = this.blocked.get(w.kidId);
      if (since !== undefined && now - since < REVEAL_MS) continue;
      this.blocked.delete(w.kidId);
      let b = this.shown.get(w.kidId);
      const key = wishIcon(w.want);
      if (!b || b.key !== key) {
        b?.node.remove();
        const cloud = el('img', 'wish-bubble-cloud');
        cloud.src = ui('wish_bubble');
        cloud.alt = '';
        const node = el('div', 'wish-bubble', el('div', 'wish-bubble-float', cloud, icon(key, '', 'wish-bubble-icon')));
        this.root.append(node);
        b = { node, key, rect: r };
        this.shown.set(w.kidId, b);
      }
      b.rect = r;
      b.node.style.transform = `translate(${Math.round(r.left)}px, ${Math.round(r.top)}px)`;
    }
  }

  /** The kid whose bubble is at a point on the screen; `near`: within its 44 px target. */
  at(x: number, y: number, near: boolean): number | null {
    const [dx, dy] = near ? [(BUBBLE.target - BUBBLE.width) / 2, (BUBBLE.target - BUBBLE.height) / 2] : [0, 0];
    for (const [id, { rect: r }] of this.shown) if (x >= r.left - dx && x <= r.right + dx && y >= r.top - dy && y <= r.bottom + dy) return id;
    return null;
  }

  /** A wish comes true: its bubble pops and a glint rises from it (Astra's motion, D-130). */
  grant(kidId: number): void {
    const b = this.shown.get(kidId);
    if (!b) return;
    this.shown.delete(kidId);
    const pop = play(b.node.firstElementChild!, 160, (u) => {
      const k = F(u, 58, 160);
      return { transform: `scale(${u < 58 ? 1 + 0.1 * F(u, 0, 58) : 1.1 - 0.7 * k * k})`, opacity: 1 - k * k };
    }, { fill: 'both' });
    if (!pop) return b.node.remove();
    const glint = icon('icon_discovery', '', 'wish-glint');
    b.node.append(glint);
    const rise = play(glint, 420, (u) => ({ transform: `translateY(${5 - 18 * Q(u, 80, 420)}px) scale(${0.45 + 0.69 * Q(u, 80, 420)})`, opacity: u < 199 ? F(u, 80, 199) : 1 - F(u, 199, 420) }), { fill: 'both' });
    if (rise) rise.onfinish = rise.oncancel = () => b.node.remove();
    else b.node.remove();
  }

  /** Whether a frame has anything to do here without an open wish. */
  get busy(): boolean {
    return this.shown.size > 0 || this.rising.size > 0;
  }

  /** A heart of its kind filled (D-130): one rises over the kid, where there is room for it. */
  heart(kidId: number): void {
    this.rising.add(kidId);
  }

  private rise(kids: readonly Candidate[], band: Rect, exclusions: readonly Rect[]): void {
    if (!this.rising.size) return;
    const taken = [...exclusions, ...[...this.shown.values()].map((b) => b.rect)];
    for (const id of this.rising) {
      const k = kids.find((o) => o.id === id);
      if (!k || k.held) continue;
      // All of its way: from 13 px under its rest to 21 px over it, the spark at its side.
      const bottom = k.box.top - 4;
      const r = { left: k.feet.x - 24, right: k.feet.x + 34, top: bottom - 36 - 27, bottom };
      if (r.left < band.left || r.right > band.right || r.top < band.top || r.bottom > band.bottom) continue;
      if (kids.some((o) => o.id !== id && meets(r, o.box)) || taken.some((b) => meets(r, b))) continue;
      const node = el('div', 'heart-rise', icon('icon_heart_full', '', ''), icon('icon_discovery', '', 'heart-rise-spark'));
      node.style.left = `${Math.round(k.feet.x - 18)}px`;
      node.style.top = `${Math.round(bottom - 36)}px`;
      this.root.append(node);
      const gone = play(node, 780, (u) => {
        const [up, settle, off] = [Q(u, 0, 211), Q(u, 211, 530), F(u, 530, 780)];
        return { opacity: Math.min(F(u, 0, 150), 1 - off), transform: `translateY(${13 - 10 * up - 3 * settle - 21 * off}px) scale(${0.6 + 0.52 * up - 0.12 * settle - 0.18 * off})` };
      });
      if (gone) gone.onfinish = gone.oncancel = () => node.remove();
      else node.remove();
    }
    this.rising.clear();
  }

  /** Test hook: the bubbles up now. */
  visible(): { id: number; icon: string; rect: Rect }[] {
    return [...this.shown].map(([id, b]) => ({ id, icon: b.key, rect: { ...b.rect } }));
  }
}
