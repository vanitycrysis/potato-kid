import type { KidRig } from '../content/artData';
import type { KidId } from '../content/types';
import { el, icon } from './dom';
import { formatExact } from './format';
import { A, flyTo, play, Q } from './motion';
import { portrait } from './portrait';
import type { Sheets } from './sheet';

/** The most kids a milestone's note shows: two rows of its stickers. */
const STICKERS = 10;

/**
 * A Dex milestone reached by meeting kids (D-126): the last of them, each ticked off, and what it
 * paid. The Potatokens are the player's already; closing it changes nothing.
 */
export function openMilestone(sheets: Sheets, rig: KidRig, met: readonly KidId[], kids: number, potatokens: number): void {
  const coin = icon('icon_potatokens', '', 'milestone-coin');
  const s = sheets.open({ key: 'milestone', title: 'Dex milestone', look: 'panel', requestedHeight: 620, onClose: () => flyTo(coin, document.querySelector('.hud-potatokens img')) }, null);
  s.setSubtitle(`${formatExact(kids)} kids discovered`);
  const stickers = met.slice(0, kids).slice(-STICKERS).map((type) => el('div', 'milestone-kid', portrait(rig, type, 56), icon('icon_check', '', 'milestone-tick')));
  const wall = el('div', 'milestone-kids', ...stickers);
  // The number above says it; the pictures are for the eye.
  wall.setAttribute('aria-hidden', 'true');
  const award = el('div', 'milestone-award', coin, el('span', '', `+${formatExact(potatokens)} ${potatokens === 1 ? 'Potatoken' : 'Potatokens'}`));
  s.body.append(wall, award);
  // Stuck on one after another, then what they were worth.
  stickers.forEach((n, i) => {
    const d = 160 + 56 * i;
    play(n, d + 200, (u) => ({ opacity: u < d ? 0 : 1, scale: 1.45 - 0.45 * Q(u, d, d + 160) - 0.06 * A(u, d + 80, d + 200), rotate: `${12 * (1 - Q(u, d, d + 160))}deg` }));
  });
  play(award, 1100, (u) => ({ scale: Q(u, 840, 1100) + 0.12 * A(u, 840, 1100) }));
  const done = el('button', 'ui-button ui-primary sheet-action', el('span', 'action-label', 'Continue'));
  done.type = 'button';
  done.addEventListener('click', () => sheets.close());
  s.footer.append(done);
}
