import type { Clip, EventEffect, KidRig } from '../content/artData';
import type { Activity } from '../sim/world';

// Which authored clip and effect frames a kid shows, from sim state plus presentation
// events (pick-up, drop, birth). Pure and Pixi-free so the rules are unit-tested; the
// rig view only draws what this decides. Every clip, timing and priority is Codex's
// or Claude's art data (D-041, D-096); nothing here invents motion.

/**
 * Event clips that play once over whatever the kid is doing. `fusion_child` is the birth of a
 * fusion's child (motion v1, D-101): unseen while its parents meet, then up out of the puff.
 */
export type OneShot = 'pick_up' | 'drop' | 'spawn' | 'fusion_child';

export interface ClipPick {
  name: string;
  clip: Clip | undefined;
  /** Seconds into the clip. */
  time: number;
  /** Play backwards (stand-up uses the sit-down drawing reversed). */
  reverse: boolean;
}

export interface EffectFrame {
  effect: string;
  def: EventEffect;
  asset: string;
  opacity: number;
}

const NO_EFFECTS: readonly EffectFrame[] = [];

export function clipLength(rig: KidRig, name: string): number {
  const c = rig.clips[name];
  return c ? c.frames.length / c.fps : 0;
}

export class ClipPicker {
  /** `fresh`: started since the last frame, so it shows its first entry before time advances. */
  private oneShot: { name: OneShot; t: number; fresh: boolean } | undefined;
  private heldT = 0;
  /**
   * Let go since the last pick-up. The sim keeps the kid held until its next 10 Hz step
   * applies the drop; presentation shows it released at once, so the drop clip's first
   * entry is never skipped while hidden (Codex review, PR #24).
   */
  private released = false;
  private activityKind = '';
  private activityT = 0;
  /** What `advance` returned last, reused for the next: read it before advancing again. */
  private readonly pick: ClipPick = { name: '', clip: undefined, time: 0, reverse: false };

  /**
   * `habit`: this kid's own habit clip (D-099), if the rig has one for its type. `wild`: it has
   * its own body, whose crown is higher over the ground than a seated kid's, so its sleeping
   * z's need a shorter way up: the shared one takes them over the face of the kid behind it.
   */
  constructor(
    private readonly rig: KidRig,
    private readonly habit?: string,
    private readonly wild = false,
  ) {}

  /** Plays a one-shot unless something of higher priority (scheduler.priority) is playing. */
  play(name: OneShot): void {
    if (this.oneShot && this.rank(this.oneShot.name) < this.rank(name)) return;
    this.oneShot = { name, t: 0, fresh: true };
  }

  /**
   * The player picked this kid up. Driven by the gesture, not by sampling `held`, so a
   * press and release between two frames still plays both clips (Codex review, PR #24).
   * Pick-up interrupts any pose by the next presentation frame (scheduler note).
   */
  pickUp(): void {
    this.heldT = 0;
    this.released = false;
    this.oneShot = { name: 'pick_up', t: 0, fresh: true };
  }

  /** The player let go (drop or cancel): ends a pick-up even mid-clip, then plays the drop. */
  drop(): void {
    this.released = true;
    if (this.oneShot?.name === 'pick_up') this.oneShot = undefined;
    this.play('drop');
  }

  /** The clip to show this frame. `dt` is real seconds since the last call. */
  advance(activity: Activity, simHeld: boolean, dt: number): ClipPick {
    const held = simHeld && !this.released;
    if (this.oneShot) {
      if (this.oneShot.fresh) this.oneShot.fresh = false;
      else this.oneShot.t += dt;
      if (this.oneShot.t >= clipLength(this.rig, this.oneShot.name)) this.oneShot = undefined;
    }

    if (activity.kind !== this.activityKind) {
      this.activityKind = activity.kind;
      this.activityT = 0;
    } else {
      this.activityT += dt;
    }

    const clips = this.rig.clips;
    if (this.oneShot && (!held || this.oneShot.name === 'pick_up')) {
      const { name, t } = this.oneShot;
      return this.show(name, clips[name], t, false);
    }
    if (held) {
      // Its clock runs only while it shows, so the dangle starts from rest when the pick-up
      // ends, not partway through a swing (Codex art review, PR #128).
      const time = this.heldT;
      this.heldT += dt;
      return { name: 'held', clip: clips.held, time, reverse: false };
    }
    return this.activityClip(activity);
  }

  /** Name of the one-shot playing now, if any (for tests and debugging). */
  get playing(): OneShot | undefined {
    return this.oneShot?.name;
  }

  private show(name: string, clip: Clip | undefined, time: number, reverse: boolean): ClipPick {
    const p = this.pick;
    p.name = name;
    p.clip = clip;
    p.time = time;
    p.reverse = reverse;
    return p;
  }

  private activityClip(a: Activity): ClipPick {
    const clips = this.rig.clips;
    const t = this.activityT;
    switch (a.kind) {
      case 'walk':
        return this.show('walk', clips.walk, t, false);
      case 'pause':
        return this.show('idle', clips.idle, t, false);
      case 'look':
        return this.show('look_around', clips.look_around, t, false);
      case 'wave':
        return this.show('wave', clips.wave, t, false);
      // Its own habit (D-099); a kid without one just stands.
      case 'habit': {
        const clip = this.habit ? clips[this.habit] : undefined;
        return clip ? { name: 'habit', clip, time: t, reverse: false } : { name: 'idle', clip: clips.idle, time: t, reverse: false };
      }
      // On its way to, into or out of a decoration it walks; in its slot the scene draws it (D-090).
      case 'visit':
        return this.show('walk', clips.walk, t, false);
      case 'sit': {
        const down = clipLength(this.rig, 'sit_down');
        const elapsed = a.total - a.left;
        if (elapsed < down) return this.show('sit_down', clips.sit_down, elapsed, false);
        // No stand-up drawing exists: the authored sit-down plays backwards (spec fallback).
        if (a.left < down) return this.show('sit_down', clips.sit_down, down - a.left, true);
        return this.show('seated', clips.seated, elapsed - down, false);
      }
      case 'sleep': {
        const down = clipLength(this.rig, 'sit_down');
        const wake = clipLength(this.rig, 'wake');
        const elapsed = a.total - a.left;
        if (elapsed < down) return this.show('sit_down', clips.sit_down, elapsed, false);
        if (a.left < wake) return this.show('wake', clips.wake, wake - a.left, false);
        return this.show('sleep', (this.wild ? clips.sleep_wild : undefined) ?? clips.sleep, elapsed - down, false);
      }
    }
  }

  private rank(name: string): number {
    // A fusion's child is born like any other.
    const i = this.rig.scheduler.priority.indexOf(name === 'fusion_child' ? 'spawn' : name);
    return i < 0 ? Infinity : i;
  }
}

/**
 * Transient effects on one kid (spawn puff, fusion, discovery spark). Each runs its
 * clip's `effectFrame` entries at the clip's fps, independently of the kid's own clip,
 * and ends with it. Starting an effect that is already running restarts it.
 */
export class EffectTracks {
  private readonly tracks = new Map<string, number>();

  constructor(private readonly rig: KidRig) {}

  /** Ends every running effect. */
  clear(): void {
    this.tracks.clear();
  }

  /**
   * Starts the effect driven by `clipName` (e.g. "fusion"); a clip without one is ignored.
   * `delay`: seconds before its first frame shows.
   */
  start(clipName: string, delay = 0): void {
    if (this.rig.clips[clipName]?.effect) this.tracks.set(clipName, -Math.max(0, delay));
  }

  /** Advances by `dt` seconds and returns the frames to draw now. */
  advance(dt: number): readonly EffectFrame[] {
    if (this.tracks.size === 0) return NO_EFFECTS;
    const out: EffectFrame[] = [];
    for (const [name, t] of this.tracks) {
      const clip = this.rig.clips[name]!;
      const i = Math.floor(t * clip.fps);
      if (i >= clip.frames.length) {
        this.tracks.delete(name);
        continue;
      }
      this.tracks.set(name, t + dt);
      if (t < 0) continue; // still waiting to start
      const def = this.rig.effects[clip.effect!] as EventEffect | undefined;
      const ef = clip.frames[i]!.effectFrame;
      const frame = ef === undefined ? undefined : def?.frames[ef];
      if (def && frame) out.push({ effect: clip.effect!, def, asset: frame.asset, opacity: frame.opacity });
    }
    return out;
  }

  /** The frame an effect clip shows `t` seconds in, for a kid held on a pose (review captures). */
  at(clipName: string, t: number): readonly EffectFrame[] {
    const still = new EffectTracks(this.rig);
    still.start(clipName);
    still.advance(t);
    return still.advance(0);
  }

  get active(): string[] {
    return [...this.tracks.keys()];
  }
}
