import { describe, expect, it } from 'vitest';
import { kidRig, type EventEffect } from '../content/artData';
import type { Activity } from '../sim/world';
import { ClipPicker, EffectTracks, clipLength } from './presentation';

// Against Codex's shipped rig, so these also check that the art data drives the rules.
const rig = kidRig!;
const walk: Activity = { kind: 'walk' };
const FRAME = 1 / 60;

/** Runs `seconds` of frames and returns the clip name shown on each. */
function run(p: ClipPicker, seconds: number, held = false, activity: Activity = walk): string[] {
  const names: string[] = [];
  for (let t = 0; t < seconds; t += FRAME) names.push(p.advance(activity, held, FRAME).name);
  return names;
}

describe('which clip a kid shows (scheduler.priority)', () => {
  it('a newborn plays spawn from its first entry, then returns to its activity', () => {
    const p = new ClipPicker(rig);
    p.play('spawn');
    const first = p.advance(walk, false, FRAME);
    expect(first).toMatchObject({ name: 'spawn', time: 0 });
    const names = run(p, clipLength(rig, 'spawn') + 0.1);
    expect(names.at(-1)).toBe('walk');
  });

  it('picking up interrupts a spawn at once, holds, and releasing plays the drop', () => {
    const p = new ClipPicker(rig);
    p.play('spawn');
    p.advance(walk, false, FRAME);
    p.pickUp();
    expect(p.advance(walk, true, FRAME).name).toBe('pick_up');
    const heldNames = run(p, clipLength(rig, 'pick_up') + 0.2, true);
    expect(heldNames.at(-1)).toBe('held');
    p.drop();
    expect(p.advance(walk, false, FRAME).name).toBe('drop');
    expect(run(p, clipLength(rig, 'drop') + 0.1).at(-1)).toBe('walk');
  });

  it('a quick tap (release before the pick-up ends) still plays the drop', () => {
    const p = new ClipPicker(rig);
    p.pickUp();
    p.advance(walk, true, FRAME);
    p.drop();
    expect(p.advance(walk, false, FRAME).name).toBe('drop');
  });

  it('a wild kid sleeps with its own marks, and an ordinary kid with the shared ones', () => {
    const own = { ...rig.clips.sleep! };
    const both = { ...rig, clips: { ...rig.clips, sleep_wild: own } };
    const asleep: Activity = { kind: 'sleep', left: 20, total: 30 };
    expect(new ClipPicker(both, undefined, true).advance(asleep, false, FRAME)).toMatchObject({ name: 'sleep', clip: own });
    expect(new ClipPicker(both).advance(asleep, false, FRAME).clip).toBe(rig.clips.sleep);
    // A rig without that clip: the shared one.
    const shared: typeof rig.clips = { ...both.clips };
    delete shared.sleep_wild;
    expect(new ClipPicker({ ...rig, clips: shared }, undefined, true).advance(asleep, false, FRAME).clip).toBe(rig.clips.sleep);
  });

  it('a press and release between two frames still plays the drop (Codex review, PR #24)', () => {
    // The sim can apply both commands before the next frame, so the view never sees held.
    const p = new ClipPicker(rig);
    p.advance(walk, false, FRAME);
    p.pickUp();
    p.drop();
    expect(p.advance(walk, false, FRAME).name).toBe('drop');
  });

  it('the dangle begins from its first frame when the pick-up ends (Codex art review, PR #128)', () => {
    const p = new ClipPicker(rig);
    p.pickUp();
    let pick = p.advance(walk, true, FRAME);
    while (pick.name === 'pick_up') pick = p.advance(walk, true, FRAME);
    expect(pick.name).toBe('held');
    expect(pick.time).toBeCloseTo(0, 6);
    expect(p.advance(walk, true, FRAME).time).toBeCloseTo(FRAME, 6);
  });

  it('a drop shows from its first entry even while the sim still reports held (Codex review, PR #24)', () => {
    const p = new ClipPicker(rig);
    p.pickUp();
    run(p, 0.5, true);
    p.drop();
    // Until the next 10 Hz step applies the drop, the sim still says held.
    expect(p.advance(walk, true, FRAME)).toMatchObject({ name: 'drop', time: 0 });
    expect(p.advance(walk, true, 0.05)).toMatchObject({ name: 'drop', time: 0.05 });
  });

  it('a lower-priority one-shot cannot replace a higher one', () => {
    const p = new ClipPicker(rig);
    p.pickUp();
    p.drop(); // drop playing
    p.play('spawn');
    expect(p.playing).toBe('drop');
  });

  it('wave is an ambient activity with its own clip', () => {
    const p = new ClipPicker(rig);
    expect(p.advance({ kind: 'wave', left: 0.5 }, false, FRAME).name).toBe('wave');
  });
});

describe('event effects', () => {
  it('run their clip frames at the clip fps, then end', () => {
    const fx = new EffectTracks(rig);
    fx.start('fusion');
    const assets: string[] = [];
    for (let t = 0; t < clipLength(rig, 'fusion') + 0.1; t += FRAME) for (const f of fx.advance(FRAME)) assets.push(f.asset);
    expect([...new Set(assets)]).toEqual(rig.clips.fusion!.frames.map((f) => (rig.effects.fusion as EventEffect).frames[f.effectFrame!]!.asset));
    expect(fx.active).toEqual([]);
  });

  it('discovery draws above the kid and fusion behind it', () => {
    const fx = new EffectTracks(rig);
    fx.start('fusion');
    fx.start('discovery');
    const layers = Object.fromEntries(fx.advance(FRAME).map((f) => [f.effect, f.def.layer]));
    expect(layers).toEqual({ fusion: 'behind_kid', discovery: 'above_kid' });
  });

  it('ignores clips without an effect', () => {
    const fx = new EffectTracks(rig);
    fx.start('walk');
    expect(fx.active).toEqual([]);
  });
});
