import { el, ui } from './dom';
import { A, F, play, Q } from './motion';

// A new kid's note as Astra drew it (D-126; art/field-notes/seconda.py, `arrival`): what is
// around the kid, and how it all comes in (its motion-ui.md). Decoration only: nothing here
// takes a tap or is read out. Places are px on a 412 px wide drawing.

/** An ordinary kid's photo; a Special on its sunburst; a Rare in its orbit, at night. */
export type Kind = 'new' | 'special' | 'rare';

/** Each drawing's top edge on Astra's 892 px high page: places below are given on that page. */
const TOP: Record<Kind, number> = { new: 182, special: 95, rare: 85 };

type Piece = [art: string, x: number, y: number, scale: number];

/** Sparks and flowers strewn about the kid. */
const STREWN: Record<Kind, Piece[]> = {
  new: [
    ['ui_spark_yellow', 74, 315, 1],
    ['ui_spark_yellow', 334, 399, 1.05],
    ['ui_spark_white', 346, 365, 0.55],
  ],
  special: [
    ['ui_petal_white', 310, 154, 0.94],
    ['ui_petal_yellow', 346, 183, 0.58],
    ['ui_spark_yellow', 42, 298, 0.83],
    ['ui_spark_yellow', 367, 303, 0.88],
    ['ui_spark_yellow', 213, 155, 1.12],
  ],
  rare: [
    ['ui_spark_yellow', 44, 172, 0.84],
    ['ui_spark_white', 136, 119, 0.66],
    ['ui_spark_yellow', 307, 161, 1.05],
    ['ui_spark_white', 373, 252, 0.78],
    ['ui_spark_white', 20, 377, 1],
    ['ui_spark_yellow', 382, 415, 0.72],
    ['ui_spark_yellow', 22, 708, 0.7],
    ['ui_spark_white', 387, 689, 0.7],
    ['ui_spark_yellow', 24, 755, 0.85],
    ['ui_spark_yellow', 389, 355, 0.85],
    ['ui_spark_white', 95, 204, 0.7],
    ['ui_spark_white', 278, 190, 0.64],
  ],
};

/** Fireflies in the dark garden around a Rare, in its first 1.6 s rising to their places. */
const FLIES = [
  [28, 119],
  [122, 182],
  [332, 127],
  [382, 216],
  [49, 330],
  [364, 397],
  [28, 544],
  [382, 519],
  [33, 729],
  [394, 748],
  [118, 856],
  [312, 868],
] as const;
/** Star seeds that rise from the garden for a Rare. */
const LIGHTS = [
  [23, 650],
  [18, 804],
  [393, 792],
  [389, 624],
  [18, 313],
  [389, 305],
  [16, 488],
  [394, 488],
] as const;

function piece([art, x, y, scale]: Piece, top: number, cls: string): HTMLElement {
  const img = el('img', cls);
  img.src = ui(art);
  img.alt = '';
  img.draggable = false;
  img.style.left = `${x}px`;
  img.style.top = `${y - top}px`;
  img.style.transform = `translate(-50%, -50%) scale(${scale})`;
  return img;
}

/** What is drawn behind the kid (paper, rays, sparks) and before it (branches). */
export function trimmings(kind: Kind): { behind: HTMLElement; before: HTMLElement } {
  const top = TOP[kind];
  const behind = el('div', 'arrival-behind', el('div', 'arrival-paper'));
  const before = el('div', 'arrival-before');
  for (const n of [behind, before]) n.setAttribute('aria-hidden', 'true');
  if (kind === 'new') behind.append(el('div', 'arrival-photo'), el('div', 'arrival-tape'));
  else {
    if (kind === 'special') behind.append(el('div', 'arrival-disc'));
    else {
      FLIES.forEach(([x, y], i) => {
        const fly = el('div', `arrival-fly${i % 3 ? ' is-large' : ''}${i % 2 ? ' is-odd' : ''}`);
        fly.style.left = `${x}px`;
        fly.style.top = `${y - top}px`;
        behind.append(fly);
      });
      LIGHTS.forEach(([x, y], i) => behind.append(piece([i % 2 ? 'ui_petal_yellow' : 'ui_petal_white', x, y, 0.65], top, 'arrival-light')));
      behind.append(el('div', 'arrival-orbit'));
    }
    behind.append(el('div', 'arrival-rays'));
    before.append(el('div', 'arrival-branch'), el('div', 'arrival-branch is-right'));
  }
  const strewn = el('div', 'arrival-strewn', ...STREWN[kind].map((p) => piece(p, top, 'arrival-spark')));
  behind.append(strewn);
  return { behind, before };
}

const px = (y: number) => `0 ${y}px`;

/** The entrance, once: every part settles where the style sheet has it. Skipped under reduced motion. */
export function enter(kind: Kind, dialog: HTMLElement, scrim: HTMLElement | null): void {
  const each = (cls: string, ms: number, at: (u: number, i: number) => Keyframe) => dialog.querySelectorAll<HTMLElement>(cls).forEach((n, i) => play(n, ms, (u) => at(u, i)));
  const fade = (cls: string, a: number, b: number) => each(cls, b, (u) => ({ opacity: Q(u, a, b) }));
  /** Not there at all until `a`. */
  const appear = (cls: string, a: number) => each(cls, a + 1, (u) => ({ opacity: u < a ? 0 : 1 }));
  if (kind === 'new') {
    if (scrim) play(scrim, 280, (u) => ({ opacity: Q(u, 0, 280) }));
    play(dialog, 280, (u) => ({ translate: px(772 * (1 - Q(u, 0, 280))), rotate: `${6 * (1 - Q(u, 0, 280))}deg` }));
    each('.arrival-tape', 400, (u) => ({ translate: px(-54 * (1 - Q(u, 240, 400))), rotate: `${22 * (1 - Q(u, 240, 400))}deg`, opacity: F(u, 235, 245) }));
    each('.arrival-sprite', 400, (u) => ({ scale: Q(u, 120, 400), translate: px(46 * (1 - Q(u, 120, 400)) - 18 * A(u, 120, 400)) }));
    appear('.arrival-category', 400);
    appear('.arrival-sentence', 400);
    each('.arrival-status', 680, (u) => ({ scale: 1.85 - 0.85 * Q(u, 440, 600) - 0.08 * A(u, 560, 680), opacity: u < 440 ? 0 : 1 }));
    each('.arrival-strewn', 780, (u) => ({ opacity: Q(u, 560, 700), scale: 0.72 + 0.28 * Q(u, 560, 780) }));
    each('.arrival-award', 840, (u) => ({ opacity: Q(u, 660, 840), translate: px(12 * (1 - Q(u, 660, 840))) }));
    fade('.arrival-continue', 800, 960);
    return;
  }
  if (kind === 'special') {
    if (scrim) play(scrim, 320, (u) => ({ opacity: Q(u, 0, 320) }));
    play(dialog, 320, (u) => ({ translate: px(818 * (1 - Q(u, 0, 320))), rotate: `${-7 * (1 - Q(u, 0, 320))}deg` }));
    each('.arrival-rays', 1200, (u) => ({ rotate: `${-44 * (1 - Q(u, 100, 1200))}deg` }));
    each('.arrival-sprite', 640, (u) => ({ scale: Q(u, 200, 640) + 0.085 * A(u, 200, 640), translate: px(88 * (1 - Q(u, 200, 640)) - 65 * A(u, 200, 640)) }));
    each('.arrival-before', 800, (u) => ({ scale: Q(u, 440, 800), translate: px(62 * (1 - Q(u, 440, 800))) }));
    each('.arrival-category', 800, (u) => ({ scale: Q(u, 560, 800) + 0.035 * A(u, 560, 800), rotate: `${-12 * (1 - Q(u, 560, 800))}deg` }));
    each('.arrival-strewn', 1000, (u) => ({ scale: Q(u, 560, 1000) + 0.04 * A(u, 560, 1000) }));
    appear('.arrival-sentence', 640);
    each('.arrival-status', 1080, (u) => ({ scale: 1.42 - 0.42 * Q(u, 840, 1040) - 0.06 * A(u, 960, 1080), opacity: u < 840 ? 0 : 1 }));
    each('.arrival-award', 1040, (u) => ({ opacity: Q(u, 860, 1040), translate: px(12 * (1 - Q(u, 860, 1040))) }));
    fade('.arrival-continue', 1040, 1240);
    return;
  }
  each('.arrival-fly', 1590, (u, i) => {
    const h = F(u, 40 * i, 40 * i + 1150);
    return { opacity: Q(u, 0, 600), translate: `${6 * Math.sin(2 * Math.PI * h)}px ${18 * (1 - h)}px` };
  });
  each('.arrival-light', 1000, (u, i) => ({ opacity: Q(u, 40 * i, 40 * i + 400), translate: px(130 * (1 - Q(u, 40 * i, 40 * i + 400)) - 24 * A(u, 40 * i, 40 * i + 400)) }));
  each('.arrival-spark', 1500, (u, i) => {
    const d = 240 + 52 * i;
    const k = Q(u, d, d + 650);
    return { opacity: k, translate: `${(i % 2 ? 56 : -56) * A(u, d, d + 650)}px ${500 * (1 - k)}px` };
  });
  each('.arrival-orbit', 1920, (u) => ({ scale: Q(u, 240, 880), rotate: `${70 * (1 - F(u, 0, 1920))}deg` }));
  each('.arrival-rays', 1920, (u) => ({ scale: Q(u, 240, 880), rotate: `${-105 * (1 - F(u, 0, 1920))}deg` }));
  each('.arrival-sprite', 1120, (u) => ({ scale: Q(u, 400, 1120) + 0.07 * A(u, 400, 1120), rotate: `${24 * A(u, 400, 1120)}deg`, translate: px(290 * (1 - Q(u, 400, 1120)) - 54 * A(u, 400, 1120)) }));
  for (const cls of ['.arrival-paper', '.arrival-continue']) each(cls, 1120, (u) => ({ translate: px(800 * (1 - Q(u, 800, 1120))), opacity: u < 800 ? 0 : 1 }));
  fade('.arrival-close', 1000, 1120);
  each('.arrival-before', 1280, (u) => ({ scale: Q(u, 920, 1280) }));
  each('.arrival-category', 1260, (u) => ({ scale: Q(u, 960, 1260) + 0.036 * A(u, 960, 1260) }));
  appear('.arrival-sentence', 1120);
  each('.arrival-status', 1480, (u) => ({ scale: 1.75 - 0.75 * Q(u, 1200, 1400) - 0.08 * A(u, 1320, 1480), opacity: u < 1200 ? 0 : 1 }));
  each('.arrival-award', 1620, (u) => ({ scale: Q(u, 1360, 1620) + 0.09 * A(u, 1360, 1620) }));
  each('.arrival-continue .action-label', 1800, (u) => ({ opacity: Q(u, 1560, 1800) }));
}

/** The dark over the garden lifts. */
export function lift(scrim: HTMLElement): void {
  const gone = play(scrim, 200, (u) => ({ opacity: 1 - Q(u, 0, 200) }), { fill: 'both' });
  if (gone) gone.onfinish = gone.oncancel = () => scrim.remove();
  else scrim.remove();
}

/** The note goes: a picture of itself, out of reach, that fades. */
export function leave(dialog: HTMLElement): void {
  for (const a of ['role', 'aria-modal', 'aria-labelledby', 'aria-describedby']) dialog.removeAttribute(a);
  dialog.classList.add('is-leaving');
  dialog.setAttribute('aria-hidden', 'true');
  dialog.inert = true;
  const gone = play(dialog, 140, (u) => ({ opacity: 1 - Q(u, 0, 140) }), { fill: 'both' });
  if (gone) gone.onfinish = gone.oncancel = () => dialog.remove();
  else dialog.remove();
}

/** The night's ink for the page's own parts (night.ts has the garden's), `dark` of the way there. */
export function nightFilter(dark: number): string {
  const k = 0.82 * dark;
  const ink = [0.76, -0.21, -0.23, 0, 0, -0.28, 0.88, -0.22, 0, 0, -0.03, 0.12, 0.63, 0, 0.105, 0, 0, 0, 1, 0];
  const values = ink.map((v, i) => (i % 6 === 0 ? 1 - k + k * v : k * v));
  let node = document.querySelector('#night-ink feColorMatrix');
  if (!node) {
    const holder = el('div', 'night-ink-holder');
    holder.setAttribute('aria-hidden', 'true');
    holder.innerHTML = '<svg width="0" height="0"><filter id="night-ink" color-interpolation-filters="sRGB"><feColorMatrix type="matrix"/></filter></svg>';
    document.body.append(holder);
    node = holder.querySelector('feColorMatrix')!;
  }
  node.setAttribute('values', values.map((v) => v.toFixed(4)).join(' '));
  return 'url(#night-ink)';
}
