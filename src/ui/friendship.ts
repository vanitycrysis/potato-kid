import { doodleWords, friendWords, kidRig } from '../content/artData';
import type { Content, KidId } from '../content/types';
import { heartsFor } from '../sim/friendship';
import { el, icon } from './dom';
import { A, F, play, Q } from './motion';
import { portrait } from './portrait';

// Friendship on the page (D-130, Astra's design): a kind's hearts and what they opened. The same on
// a kid's page and in the Dex; the note over the garden and the Dex's tiles show the hearts alone.

/** What each heart gives, first to last, as the page names it beforehand. */
export const GIFTS = ['A secret', 'A doodle', 'A story', 'A garden keepsake', 'A golden frame'] as const;
const GIFT_ICONS = ['icon_kids', 'icon_pen', 'icon_story', 'icon_keepsake', 'ui_frame_gold'] as const;

const drawings = import.meta.glob<string>('../../assets/doodles/*.svg', { query: '?raw', import: 'default', eager: true });
/** The strokes of a kind's doodle, in the order they are drawn. */
function strokes(type: KidId): { d: string; width: string }[] {
  const raw = drawings[`../../assets/doodles/doodle_${type}.svg`];
  if (!raw) return [];
  return [...new DOMParser().parseFromString(raw, 'image/svg+xml').querySelectorAll('path')].map((p) => ({ d: p.getAttribute('d') ?? '', width: p.getAttribute('stroke-width') ?? '2.3' }));
}

/** What the gift of heart `n` is, once it is the player's. */
export const giftName = (n: number): string => GIFTS[n - 1]!.replace(/^A /, 'New ');
/** The golden frame, small, with its kid in it: empty at this size it reads as a tick box. */
export function framedKid(type: KidId): HTMLElement {
  return el('span', 'friendship-framed', portrait(kidRig!, type, 28, undefined, undefined, { sleeve: false }), icon('ui_frame_gold', '', ''));
}

export const giftIcon = (n: number): string => GIFT_ICONS[n - 1]!;

/** Hearts in a row, read once: full, the next one filling, and the rest. */
export function heartsRow(content: Content, points: number, px: number, name: string): HTMLElement {
  const all = content.balance.friendship.hearts;
  const full = heartsFor(points, content.balance.friendship);
  const filling = full < all.length && points > (all[full - 1] ?? 0);
  const row = el('span', 'hearts', ...all.map((_, i) => el('span', 'heart', icon(i < full ? 'icon_heart_full' : i === full && filling ? 'icon_heart_part' : 'icon_heart_empty', '', ''))));
  row.style.setProperty('--heart', `${px}px`);
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', `${full} of ${all.length} hearts with ${name}${filling ? ', the next one filling' : ''}`);
  return row;
}

/** The nth heart of a row fills, beats and glints, `after` ms from now (Astra's motion). */
export function beat(row: HTMLElement, n: number, after = 0, glintPx = 22): void {
  const slot = row.children[n - 1];
  const full = slot?.querySelector('img');
  if (!slot || !full) return;
  const under = icon('icon_heart_part', '', 'heart-under');
  const filled = play(full, after + 180, (u) => ({ clipPath: `inset(${55 * (1 - Q(u, after, after + 180))}% 0 0)` }));
  if (!filled) return;
  slot.prepend(under);
  filled.onfinish = filled.oncancel = () => under.remove();
  play(slot, after + 380, (u) => ({ transform: `scale(${1 + 0.23 * A(u, after + 100, after + 380)}) rotate(${-6 * A(u, after + 100, after + 380)}deg)` }));
  const glint = icon('icon_discovery', '', 'heart-glint');
  glint.style.width = `${glintPx}px`;
  slot.append(glint);
  const shine = play(glint, after + 440, (u) => ({ opacity: A(u, after + 100, after + 440), transform: `scale(${0.3 + 0.7 * A(u, after + 100, after + 440)})` }));
  if (shine) shine.onfinish = shine.oncancel = () => glint.remove();
  else glint.remove();
}

/** A kind's doodle on its strip of paper, going down stroke by stroke. */
function doodle(type: KidId): { node: HTMLElement; draw(): void } | null {
  const lines = strokes(type);
  if (!lines.length) return null;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 96 48');
  svg.setAttribute('aria-hidden', 'true');
  const paths = lines.map(({ d, width }) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('stroke-width', width);
    svg.append(p);
    return p;
  });
  const title = doodleWords?.kinds[type]?.title ?? '';
  return {
    node: el('div', 'doodle-paper', svg as unknown as HTMLElement, el('p', '', title)),
    draw: () => {
      const long = paths.map((p) => p.getTotalLength());
      const all = long.reduce((a, b) => a + b, 0);
      let from = 90;
      paths.forEach((p, i) => {
        const [start, end] = [from, from + (610 * long[i]!) / all];
        from = end;
        p.style.strokeDasharray = `${long[i]! + 1}`;
        // Until its turn the stroke is not there: a round cap would leave its first dot.
        const ink = play(p, 700, (u) => ({ strokeDashoffset: (long[i]! + 1) * (1 - F(u, start, end)), opacity: u <= start ? 0 : 1 }));
        const dry = () => (p.style.strokeDasharray = '');
        if (ink) ink.onfinish = ink.oncancel = dry;
        else dry();
      });
    },
  };
}

/**
 * The way from a kind's page to its keepsake among the decorations, and back to that page as it was;
 * null while the player can't place it.
 */
export type KeepsakeRoute = (type: KidId, from: () => { launcher: HTMLElement | null; back: { label: string; run: () => void } }) => { label: string; run: () => void } | null;

export interface Friendship {
  readonly node: HTMLElement;
  update(): void;
}

/**
 * The Friendship section: hearts, how they fill, what they opened and the name of the next gift. It
 * follows the kind's points while it is open; a heart that fills meanwhile beats.
 */
export function friendshipSection(o: { content: Content; type: KidId; name: string; points: () => number; openStory: () => void; seeInDex: (() => void) | null; keepsake: () => { label: string; run: () => void } | null }): Friendship {
  const words = friendWords?.kinds[o.type];
  const node = el('section', 'friendship');
  const heading = el('button', 'friendship-heading', 'Friendship', icon('icon_next', '', 'friendship-more'));
  heading.type = 'button';
  const slot = el('span', 'friendship-hearts');
  const help = el(
    'div',
    'friendship-help',
    // Of a kid found on a trail there is only one, who stays (D-139).
    ...(o.content.kids.find((k) => k.id === o.type)?.found ? [] : [el('p', '', `Every ${o.name} shares these hearts. You keep them after planting or fusing.`)]),
    el('p', '', 'Grant a wish for the biggest boost. Food, a seat or a name helps too, each once an hour. Favourite food helps most of those.'),
    ...(o.content.trail?.friends[o.type] ? [el('p', '', 'Walking the trail together helps too.')] : []),
  );
  const gifts = el('div', 'friendship-gifts');
  const next = el('p', 'friendship-next');
  node.append(el('div', 'friendship-top', el('h3', '', heading), slot), help, gifts, next);
  let helpOpen = false;
  const showHelp = () => {
    help.hidden = !helpOpen;
    heading.setAttribute('aria-expanded', String(helpOpen));
  };
  heading.addEventListener('click', () => {
    helpOpen = !helpOpen;
    showHelp();
  });
  const button = (label: string, art: string, className: string, run: () => void) => {
    const b = el('button', `ui-button friendship-gift ${className}`, icon(art, '', ''), el('span', '', label));
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  };
  let key = '';
  let had = -1;
  /** The doodle's strip is open: it stays so when a heart fills. */
  let unfolded = false;
  return {
    node,
    update: () => {
      const points = o.points();
      const hearts = heartsFor(points, o.content.balance.friendship);
      if (key === String(points)) return;
      key = String(points);
      slot.replaceChildren(heartsRow(o.content, points, 29, o.name));
      if (hearts === had) return;
      const rose = had >= 0 && hearts > had;
      if (had < 0) {
        helpOpen = hearts === 0;
        showHelp();
      }
      const fresh = (n: number) => rose && n > had && n <= hearts;
      const parts: HTMLElement[] = [];
      if (hearts >= 1 && words) parts.push(el('p', 'friendship-secret', `“${words.line}”`));
      const buttons: HTMLElement[] = [];
      const paper = hearts >= 2 ? doodle(o.type) : null;
      if (paper) {
        paper.node.hidden = !unfolded;
        const b = button(fresh(2) ? 'New doodle' : 'My doodle', 'icon_pen', `friendship-doodle${fresh(2) ? ' is-new' : ''}`, () => {
          unfolded = !unfolded;
          paper.node.hidden = !unfolded;
          b.setAttribute('aria-expanded', String(unfolded));
          if (!unfolded) return;
          paper.draw();
          paper.node.scrollIntoView({ block: 'nearest' });
        });
        b.setAttribute('aria-expanded', String(unfolded));
        buttons.push(b);
      }
      if (hearts >= 3 && words) buttons.push(button(fresh(3) ? 'New story' : 'My story', 'icon_story', `friendship-story${fresh(3) ? ' is-new' : ''}`, o.openStory));
      if (buttons.length) parts.push(el('div', 'friendship-actions', ...buttons));
      if (paper) parts.push(paper.node);
      if (hearts >= 4 && words) {
        const row = el('p', 'friendship-kept', icon('icon_keepsake', '', ''), el('span', '', el('strong', '', words.keepsake.name), ' · Garden keepsake'));
        // Once it is drawn, it can stand in the garden.
        const go = o.keepsake();
        if (go) {
          const b = el('button', 'ui-button ui-link friendship-see', go.label);
          b.type = 'button';
          b.addEventListener('click', go.run);
          row.append(b);
        }
        parts.push(row);
      }
      if (hearts >= 5) {
        const row = el('p', 'friendship-kept', framedKid(o.type), el('span', '', o.seeInDex ? 'Golden frame' : 'Golden frame · In the Dex'));
        if (o.seeInDex) {
          const see = el('button', 'ui-button ui-link friendship-see', 'See in Dex');
          see.type = 'button';
          see.addEventListener('click', o.seeInDex);
          row.append(see);
        }
        parts.push(row);
      }
      // What had the focus is made anew: the heading takes it.
      const lost = gifts.contains(document.activeElement);
      gifts.replaceChildren(...parts);
      if (lost) heading.focus({ preventScroll: true });
      next.hidden = hearts >= GIFTS.length;
      next.textContent = next.hidden ? '' : `At ${hearts + 1} ${hearts ? 'hearts' : 'heart'} · ${GIFTS[hearts]}`;
      if (rose) {
        const row = slot.firstElementChild as HTMLElement;
        for (let n = had + 1; n <= hearts; n++) beat(row, n, 160 * (n - had - 1));
        for (const b of gifts.querySelectorAll('.is-new')) play(b, 420, (u) => ({ transform: `translateY(${3 * (1 - Q(u, 180, 420))}px)`, opacity: F(u, 120, 240) }));
      }
      had = hearts;
    },
  };
}
