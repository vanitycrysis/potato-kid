import type { Sky, Weather } from '../sim/weather';

// The one line about the weather in "Welcome back" (D-130; the words are Astra's): what the sky is
// doing now, or what it did while the player was away. True or not there at all, and never a warning.

const NOW: Record<Exclude<Sky, 'clear'>, string> = {
  breeze: 'The grass is bending.',
  rain: 'It’s raining in Applebrook.',
  mist: 'Mist lies over the brook.',
  rainbow: 'A rainbow over Applebrook.',
  stars: 'Shooting stars over the garden.',
};
const PAST: Record<Exclude<Sky, 'clear' | 'stars'>, string> = {
  breeze: 'The wind has dropped.',
  rain: 'The rain has stopped.',
  mist: 'The mist has lifted.',
  rainbow: 'The sky cleared after the rainbow.',
};
const HOUR = 3_600_000;

/** `growing`: how many plots and fields had something growing. */
export function skyLine(weather: Weather, now: number, awaySeconds: number, growing: { plots: number; fields: number }): string | null {
  const here = weather.at(now);
  if (here.sky !== 'clear') return NOW[here.sky];
  const before = Number.isFinite(here.from) ? weather.at(here.from - 1) : here;
  if (before.sky === 'clear' || before.to <= now - awaySeconds * 1000) return null;
  // What it did for the garden comes before what it looked like.
  const crops = (['plots', 'fields'] as const).filter((c) => growing[c] > 0 && weather.bonus(before.from, c) > 0);
  const crop = crops[0];
  if (crop && (before.sky === 'rain' || before.sky === 'breeze' || before.sky === 'mist')) {
    const who = { rain: 'Rain', breeze: 'The breeze', mist: 'Mist' }[before.sky];
    const one = growing[crop] === 1;
    return crop === 'plots' ? `${who} helped the ${one ? 'plot' : 'plots'} along.` : `${who} helped the ${one ? 'field' : 'fields'} grow.`;
  }
  if (before.sky !== 'stars') return PAST[before.sky];
  const hour = weather.hour(now);
  return now - before.to < 12 * HOUR && hour < 12 ? 'Stars crossed the garden last night.' : null;
}
