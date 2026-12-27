import type { Content, KidId } from '../content/types';
import type { Sky } from '../sim/weather';

// What the player reads about the kids of the weather (D-130; the words are Astra's).

const COMES_OUT: Record<Sky, string> = {
  clear: 'Comes out in clear weather.',
  breeze: 'Comes out when the grass bends in a breeze.',
  rain: 'Comes out in the rain.',
  mist: 'Comes out when the mist rolls in.',
  rainbow: 'Comes out under a rainbow after rain.',
  stars: 'Comes out on nights with shooting stars.',
};

/** When a kind of the weather comes, for its page; null for any other kid. */
export function comesOut(content: Content, type: KidId): string | null {
  const sky = content.balance.weatherKids.kinds[type];
  return sky ? COMES_OUT[sky] : null;
}

/** For "Welcome back": who has waited longest on the step. */
export const onTheStep = (name: string): string => `${name} is on the step.`;
