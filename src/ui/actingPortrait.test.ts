import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { mapRig } from '../content/artData';
import { actsOf } from './actingPortrait';

describe('what a kid does on its page (owner, D-129)', () => {
  it('its own habit first, then what every kid does; each clip exists and ends', () => {
    for (const { id } of content.kids) {
      const acts = actsOf(mapRig!, id);
      expect(acts[0]).toEqual([{ clip: mapRig!.habits![id] }]);
      expect(acts.slice(1).map((a) => a.at(-1)!.clip)).toEqual(['wave', 'look_around', 'walk', 'sit_down', 'wake']);
      for (const s of acts.flat()) {
        const clip = mapRig!.clips[s.clip];
        expect(clip, `${id} ${s.clip}`).toBeDefined();
        // One that loops says for how long, in whole rounds, so that it ends where it began.
        if (!clip!.loop) continue;
        const rounds = (s.seconds! * clip!.fps) / clip!.frames.length;
        expect(rounds, `${id} ${s.clip}`).toBeCloseTo(Math.round(rounds), 6);
      }
    }
  });

  it('a type without a habit begins with the wave', () => {
    expect(actsOf({ ...mapRig!, habits: {} }, 'plain')[0]).toEqual([{ clip: 'wave' }]);
  });
});
