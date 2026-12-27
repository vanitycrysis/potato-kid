import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../sim/game';
import { emptyBag } from '../trail/trails';
import { cueFor, SpawnLimiter } from './cues';

const kid = { id: 1, type: 'plain' } as never;
const fused = (firstDiscovery: boolean): GameEvent => ({ type: 'fused', parents: [kid, kid], child: kid, firstDiscovery });

describe('audio cues (ART_AUDIO_PLAN priorities)', () => {
  it('one cue per step: discovery > fusion > upgrade > spawn > place > pick-up', () => {
    expect(cueFor([{ type: 'pickedUp', kidId: 1 }, { type: 'dropped', kidId: 1 }])).toBe('sfx_place');
    expect(cueFor([{ type: 'dropped', kidId: 1 }, { type: 'spawned', kid, source: 'garden' }])).toBe('sfx_spawn');
    expect(cueFor([{ type: 'spawned', kid, source: 'garden' }, { type: 'upgraded', building: 'garden', level: 2 }])).toBe('sfx_upgrade');
    expect(cueFor([{ type: 'upgraded', building: 'garden', level: 2 }, fused(false)])).toBe('sfx_fusion');
    // Discovery replaces fusion for the same event.
    expect(cueFor([fused(true)])).toBe('sfx_discovery');
  });

  it('planting plays its own cue; a sprout arrives with the spawn cue; a plot unlock is an upgrade (GUI_MVP §15.3)', () => {
    expect(cueFor([{ type: 'planted', kid, plot: 0, count: 1 }])).toBe('sfx_plant');
    expect(cueFor([{ type: 'spawned', kid, source: 'sprout' }])).toBe('sfx_spawn');
    expect(cueFor([{ type: 'plotUnlocked', plots: 2 }])).toBe('sfx_upgrade');
    // Planting frees a slot; a Garden kid arriving in the same step doesn't drown it out.
    expect(cueFor([{ type: 'planted', kid, plot: 0, count: 1 }, { type: 'spawned', kid, source: 'garden' }])).toBe('sfx_plant');
  });

  it('on the trail only what is seen there sounds; the bag taken home always does (D-137)', () => {
    const done: GameEvent = { type: 'trail', events: [{ type: 'stopDone', where: 'bramble_lane', team: [], stop: 0, first: true, finds: [] }] };
    const pair: GameEvent = { type: 'trail', events: [{ type: 'pair', who: [0, 1], result: 'steam' }] };
    expect([cueFor([done]), cueFor([done], true), cueFor([pair]), cueFor([pair], true)]).toEqual([null, 'sfx_upgrade', null, 'sfx_fusion']);
    expect(cueFor([fused(true)], true)).toBeNull();
    expect(cueFor([{ type: 'bagTaken', where: 'bramble_lane', bag: emptyBag(), clues: [] }])).toBe('sfx_upgrade');
  });

  it('is silent for offline arrivals, income and refusals', () => {
    expect(cueFor([{ type: 'spawned', kid, source: 'offline' }])).toBeNull();
    expect(cueFor([{ type: 'rejected', command: 'upgrade', reason: 'cost' }])).toBeNull();
    expect(cueFor([])).toBeNull();
  });

  it('spawn cues at most once per 300 ms; other cues always', () => {
    const l = new SpawnLimiter();
    expect(l.allow('sfx_spawn', 0)).toBe(true);
    expect(l.allow('sfx_spawn', 299)).toBe(false);
    expect(l.allow('sfx_fusion', 299)).toBe(true);
    expect(l.allow('sfx_spawn', 300)).toBe(true);
  });
});

describe('feeding and naming cues (GUI_MVP §17.2, §18.2)', () => {
  it('an accepted bite or name is a quiet UI tap, below every world sound; a refusal is silent', () => {
    expect(cueFor([{ type: 'fed', kid, food: 'apple', favourite: false }])).toBe('sfx_ui_tap');
    expect(cueFor([{ type: 'named', kid, name: 'Spud' }])).toBe('sfx_ui_tap');
    expect(cueFor([{ type: 'fed', kid, food: 'apple', favourite: true }, { type: 'dropped', kidId: 1 }])).toBe('sfx_place');
    // The sim's pick-up is silent: the scene's gesture sounds it once a press is a drag.
    expect(cueFor([{ type: 'pickedUp', kidId: 1 }])).toBeNull();
    expect(cueFor([{ type: 'rejected', command: 'feed', reason: 'hated' }])).toBeNull();
  });
});
