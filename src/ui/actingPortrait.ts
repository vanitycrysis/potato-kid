import type { KidRig, WildData } from '../content/artData';
import type { KidId } from '../content/types';
import { assetUrl } from '../render/art';
import { AnimatedPortrait } from './animatedPortrait';
import { el } from './dom';

// A kid on its own page, doing what it does on the map (owner, D-129): it breathes and blinks, and
// between rests it shows its animations, its own habit (D-099) first. A tap goes straight to the
// next one, round and round. Under reduced motion it stands still, and there is nothing to tap.

/** One thing it does: clips one after the other. `seconds`: how long a looping one goes on. */
type Act = readonly { clip: string; seconds?: number; reverse?: boolean }[];

const ACTS: readonly Act[] = [
  [{ clip: 'wave' }],
  [{ clip: 'look_around' }],
  [{ clip: 'walk', seconds: 2 }],
  // No drawing of standing up exists: sitting down plays backwards, as on the map.
  [{ clip: 'sit_down' }, { clip: 'seated', seconds: 3 }, { clip: 'sit_down', reverse: true }],
  [{ clip: 'sit_down' }, { clip: 'sleep', seconds: 4 }, { clip: 'wake' }],
];
/** Once round of its breathing, between two acts. */
const REST = 'idle';
/** It stands for this long first: the page is still opening. */
const FIRST_SECONDS = 0.6;
/** A slow or paused page doesn't skip through an act. */
const LONGEST_FRAME = 0.1;

/** What a kid does, in order. A type without a habit of its own begins with the wave. */
export function actsOf(rig: KidRig, type: KidId): Act[] {
  const habit = rig.habits?.[type];
  return [...(habit && rig.clips[habit] ? [[{ clip: habit }]] : []), ...ACTS.filter((act) => act.every((s) => rig.clips[s.clip]))];
}

export class ActingPortrait {
  readonly face: AnimatedPortrait;
  private readonly acts: Act[];
  /** The act under way or shown last, and how far into it. */
  private act = -1;
  private step = 0;
  private wait = FIRST_SECONDS;
  private blinkIn: number;
  private blinkTime = -1;
  /** Its drawings, held so that the next pose is there at once. */
  private readonly loaded: HTMLImageElement[] = [];

  constructor(
    private readonly rig: KidRig,
    type: KidId,
    sizePx: number,
    look: { body: string; face: string },
    private readonly still: () => boolean,
    wild: WildData | undefined,
  ) {
    this.acts = actsOf(rig, type);
    this.face = new AnimatedPortrait(rig, type, sizePx, look, false, wild);
    this.face.node.classList.add('is-acting');
    // The page's scrolling edge is just above (book.css, `.kid-top.is-card`).
    this.face.ceiling = [6, -24];
    this.blinkIn = this.blinkDelay();
    if (still()) return;
    for (const asset of this.face.drawings([REST, 'blink', ...this.acts.flat().map((s) => s.clip)])) {
      const img = new Image();
      img.src = assetUrl(asset) ?? '';
      this.loaded.push(img);
    }
  }

  /** The clip playing, or null: standing (tests). */
  get showing(): string | null {
    return this.face.clipName;
  }

  /** Goes straight to its next act. */
  next(): void {
    if (this.still() || !this.acts.length) return;
    this.wait = 0;
    this.act = (this.act + 1) % this.acts.length;
    this.step = 0;
    this.play();
  }

  /** `dt` seconds later. */
  tick(dt: number): void {
    const still = this.still();
    this.face.setReducedMotion(still);
    if (still) return this.face.blink(undefined);
    dt = Math.min(dt, LONGEST_FRAME);
    this.lids(dt);
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.next();
      return;
    }
    this.face.tick(dt);
    if (this.face.playing) return;
    // An act's next clip, then a rest, then the next act.
    const steps = this.acts[this.act];
    if (!steps) return;
    this.step++;
    if (this.step < steps.length) this.play();
    else if (this.step === steps.length) this.face.play(REST);
    else this.next();
  }

  private play(): void {
    const s = this.acts[this.act]![this.step]!;
    this.face.play(s.clip, s);
  }

  /** The rig's blink, now and then: a clip that sets its face is drawn over it. */
  private lids(dt: number): void {
    const blink = this.rig.clips.blink;
    if (!blink) return;
    if (this.blinkTime < 0) {
      if ((this.blinkIn -= dt) > 0) return;
      this.blinkTime = 0;
    } else this.blinkTime += dt;
    const f = blink.frames[Math.floor(this.blinkTime * blink.fps)];
    this.face.blink(f?.faceState);
    if (f) return;
    this.blinkTime = -1;
    this.blinkIn = this.blinkDelay();
  }

  private blinkDelay(): number {
    const [lo, hi] = this.rig.scheduler.blinkDelaySeconds;
    return lo + Math.random() * (hi - lo);
  }
}

/**
 * `pic`, which shows `kid`, as something to tap. It plays while it is in the document; taken out
 * (the card's Feed and Name pages), it waits, for as long as `kept` says that it may come back.
 */
export function onStage(kid: ActingPortrait, pic: HTMLElement, label: string, still: () => boolean, kept: () => boolean): HTMLElement {
  const stage = el('button', 'kid-stage', pic);
  stage.type = 'button';
  stage.setAttribute('aria-label', label);
  stage.addEventListener('click', () => kid.next());
  let last = 0;
  const frame = (now: number) => {
    if (!stage.isConnected) {
      last = 0;
      if (kept()) requestAnimationFrame(frame);
      return;
    }
    stage.disabled = still();
    kid.tick(last ? (now - last) / 1000 : 0);
    last = now;
    // What it does now, for tests.
    const clip = kid.showing ?? '';
    if (stage.dataset.clip !== clip) stage.dataset.clip = clip;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return stage;
}
