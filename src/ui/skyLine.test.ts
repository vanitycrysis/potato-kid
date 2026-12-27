import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { type Sky, Weather } from '../sim/weather';
import { skyLine } from './skyLine';

const HOUR = 3_600_000;
const w = new Weather({ seed: 5, offset: 0 }, content.balance.weather);
/** The first moment of a `sky` that ends in a clear stretch. */
const find = (sky: Sky) => {
  for (let t = Date.UTC(2026, 11, 27); ; t = w.at(t).to) if (w.at(t).sky === sky && w.at(w.at(t).to).sky === 'clear') return { ...w.at(t) };
};
const none = { plots: 0, fields: 0 };

describe('the weather in the return summary (D-130)', () => {
  it('says what the sky is doing now', () => {
    expect(skyLine(w, find('rain').from + HOUR, 60, none)).toBe('It’s raining in Applebrook.');
    expect(skyLine(w, find('stars').from + HOUR, 60, none)).toBe('Shooting stars over the garden.');
  });

  it('or what it did meanwhile: for what was growing first, and only if it did', () => {
    const rain = find('rain');
    const after = rain.to + HOUR / 2;
    expect(skyLine(w, after, 7200, none)).toBe('The rain has stopped.');
    expect(skyLine(w, after, 7200, { plots: 1, fields: 2 })).toBe('Rain helped the plot along.');
    expect(skyLine(w, after, 7200, { plots: 0, fields: 2 })).toBe('Rain helped the fields grow.');
    // Mist does nothing for a field.
    expect(skyLine(w, find('mist').to + HOUR / 2, 7200, { plots: 0, fields: 2 })).toBe('The mist has lifted.');
  });

  it('says nothing of weather the player saw out, and of the stars only the next morning', () => {
    const rain = find('rain');
    expect(skyLine(w, rain.to + HOUR / 2, 60, none)).toBeNull();
    const stars = find('stars');
    expect(skyLine(w, stars.to + HOUR / 2, 9 * 3600, none)).toBe('Stars crossed the garden last night.');
    expect(skyLine(new Weather(null, content.balance.weather), stars.to, 9 * 3600, none)).toBeNull();
  });
});
