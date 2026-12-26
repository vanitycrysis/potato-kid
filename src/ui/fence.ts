import fenceSvg from '../../assets/ui/ui_fence.svg?raw';
import fullSvg from '../../assets/ui/ui_fence_full.svg?raw';
import { kidRig, kidWild } from '../content/artData';
import type { Kid } from '../sim/world';
import { el } from './dom';
import { A, play, Q } from './motion';
import { portrait } from './portrait';

/** The drawing's box, and its middle, in its own units (px at scale 1). */
const WIDTH = 300;
const MIDDLE = [150, 82] as const;
/** The first fence's pickets; an upgrade adds the last three. */
const FIRST_POSTS = 10;
const POSTS = 13;
const UPGRADE_MS = 400;

/** Where the kids stand, by how many there are: their middles, and their size. */
const PLACES: Record<number, { x: number[]; y: number; size: number }> = {
  1: { x: [0], y: 11, size: 76 },
  2: { x: [-36, 36], y: 11, size: 76 },
  3: { x: [-72, 0, 72], y: 11, size: 76 },
  4: { x: [-89, -30, 30, 89], y: 11, size: 76 },
  5: { x: [-98, -49, 0, 49, 98], y: 15, size: 55 },
};

/**
 * Capacity's picture (D-126): some of the player's own kids at a garden fence. A level adds the
 * last pickets and one more kid; the last level's fence has its flower arch.
 */
export class Fence {
  readonly node = el('div', 'fence');
  private readonly art = el('div', 'fence-art');
  private readonly kids: HTMLElement[] = [];
  private readonly cast: Kid[] = [];
  private shown = '';

  constructor(kids: readonly Kid[]) {
    this.node.setAttribute('aria-hidden', 'true');
    this.node.append(this.art);
    // One of each kind, and no rare or special kid: the page is about room, not finds.
    for (const k of kids) {
      if (this.cast.length === 5) break;
      if (!this.cast.some((c) => c.type === k.type) && !kidWild?.types[k.type]) this.cast.push(k);
    }
  }

  set(level: number, max: number): void {
    const full = level >= max;
    const crowd = Math.min(this.cast.length, full ? 5 : level > 1 ? 4 : 3);
    const key = `${full}|${level > 1}|${crowd}`;
    if (key === this.shown) return;
    this.shown = key;
    this.art.innerHTML = full ? fullSvg : fenceSvg;
    this.node.classList.toggle('is-full', full);
    if (level === 1) for (let i = FIRST_POSTS; i < POSTS; i++) this.post(i)?.remove();
    for (const k of this.kids) k.remove();
    this.kids.length = 0;
    const at = PLACES[crowd];
    if (!at) return;
    for (const [i, k] of this.cast.slice(0, crowd).entries()) {
      const p = portrait(kidRig!, k.type, at.size, k.look);
      p.style.left = `${((MIDDLE[0] + at.x[i]! - at.size / 2) / WIDTH) * 100}%`;
      p.style.top = `${MIDDLE[1] + at.y - at.size / 2}px`;
      this.kids.push(p);
      this.node.append(p);
    }
  }

  /** A level bought: the last pickets drop in, the kids make room, and the new one hops in. */
  grow(before: number): void {
    for (let i = FIRST_POSTS; i < POSTS; i++) {
      const d = 40 * (i - FIRST_POSTS);
      const post = this.post(i);
      if (post) play(post, UPGRADE_MS, (u) => ({ transform: `translateY(${-35 * (1 - Q(u, 80 + d, 220 + d))}px)`, opacity: u < 80 + d ? 0 : 1 }));
    }
    const was = PLACES[before]?.x;
    const now = PLACES[this.kids.length]?.x ?? [];
    for (const [i, k] of this.kids.entries()) {
      if (i < before) {
        const from = (was?.[i] ?? now[i]!) - now[i]!;
        play(k, UPGRADE_MS, (u) => ({ transform: `translate(${from * (1 - Q(u, 80, 280))}px, ${-7 * A(u, 80 + 40 * i, 240 + 40 * i)}px)` }));
      } else {
        play(k, UPGRADE_MS, (u) => ({
          transform: `translateY(${-34 * (1 - Q(u, 200, 360)) - 10 * A(u, 200, 360)}px) scale(${0.6 + 0.4 * Q(u, 200, 360)})`,
          opacity: u < 200 ? 0 : 1,
        }));
      }
    }
  }

  get crowd(): number {
    return this.kids.length;
  }

  private post(i: number): SVGGElement | null {
    return this.art.querySelector<SVGGElement>(`#post${i}`);
  }
}
