import { kidRig } from '../content/artData';
import type { KidId } from '../content/types';
import { el } from './dom';
import { portrait } from './portrait';

/** Who waits on the cottage's step while the map is full (D-130), in the order they come in; hidden with nobody there. */
export function stepWaiting(name: (type: KidId) => string): { node: HTMLElement; update(waiting: readonly KidId[]): void } {
  const pictures = el('div', 'step-pictures');
  pictures.setAttribute('aria-hidden', 'true');
  const names = el('p', 'step-names');
  const node = el('section', 'step-waiting ui-surface', pictures, el('div', 'step-words', el('h3', 'step-title', 'Waiting on the step'), names, el('p', 'sheet-helper', 'There’s room when a place opens.')));
  node.hidden = true;
  let shown = '';
  return {
    node,
    update(waiting) {
      const key = waiting.join('|');
      if (key === shown) return;
      shown = key;
      node.hidden = !waiting.length;
      names.textContent = waiting.map(name).join(', ');
      pictures.replaceChildren(...waiting.slice(0, 1).map((t) => portrait(kidRig!, t, 72)));
    },
  };
}
