import { Container, Matrix, Sprite, Texture } from 'pixi.js';
import { wildFrameOf, type Attachment, type Clip, type ClipFrame, type ComponentTransform, type KidRig, type MarkFrame, type Vec2, type WildBodyFrame, type WildData, type WildFrame } from '../content/artData';
import type { Activity, Box, Kid } from '../sim/world';
import { ClipPicker, EffectTracks, type EffectFrame, type OneShot } from './presentation';
import { BOIL } from './boil';
import { farming, leanWithin, type Weight } from './breeze';
import { InkSprite } from './ink';
import { heldLook } from './look';

const DEG = Math.PI / 180;
const OPEN = 'open';
/** Shared defaults, so a frame without a value allocates nothing. Never written to. */
const ZERO: Vec2 = [0, 0];
const ONE: Vec2 = [1, 1];
const NO_RIG: NonNullable<ClipFrame['rig']> = {};
const NO_OFFSETS: NonNullable<ClipFrame['attachmentOffsets']> = {};
const NO_TRANSFORMS: NonNullable<ClipFrame['componentTransforms']> = {};
const NO_MARKS: MarkFrame[] = [];
/** How far a greeting kid's face shifts toward the kid it greets, in source px. */
const GLANCE_PX = 4;
/** A wild kid's frame when its clip has none of its own: the stand, still (kid_wild_v1 fallbackTiming). */
const WILD_STAND: WildFrame = { durationMs: 0, frame: 'stand', offsetPx: [0, 0], faceState: 'inherit', opacity: 1 };
/** What a farming kid stands in, its face free to blink. */
const STAND: ClipFrame = { bodyFrame: 'stand' };
/** About how high a kid's top is, in source px. */
const TOP_PX = 155;
const BENT = new Matrix();
/** What the clip picker is told a seated kid does: it draws the slot's clip itself. */
const SEATED: Activity = { kind: 'pause', left: 1 };

/** What of the map's sorted layer is a kid: no weather colours it. */
export const KID = 'kid';

/**
 * Draws one kid from ChatGPT/Codex's rig (kid_rig_v2.json), following the spec's
 * transform order exactly with nested containers:
 *
 *   root (world ground point) → scale (appearance × worldCanvasSize/256)
 *     → shadow and effects behind the kid
 *     → rig (clip offset/rotation/scale/opacity about the ground) → canvas (−groundAnchor)
 *       → back components, body, face, front components
 *     → marks and effects above the kid (marks in canvas coordinates, outside the rig
 *       transform: a z does not squash with the kid)
 *   under (marks behind the kid, at the same place and scale): the first thing in the root, until
 *     the scene gives it a depth of its own on the map (`marksDepth`)
 *   component: attachment (position+offset, rotation, scale) → delta (clip component
 *   transform) → sprite (anchor = sourcePivot, scale = fitByBody)
 *
 * No motion is invented here (D-041): every pose and wiggle comes from authored clips
 * (Codex's frame-swaps, or Claude's motion v1 baked at 12 fps), and which clip plays is
 * decided by `ClipPicker` from the rig's scheduler priority. The one layered touch is a
 * greeting's glance toward the kid it greets.
 */
export class KidRigView {
  readonly root = new Container({ label: KID });
  /** The marks behind the kid, which rise past it onto whoever stands behind. */
  readonly under = new Container({ label: KID });
  private readonly scaled = new Container();
  /** How its weight bends all of it (`bear`), about its ground. */
  private readonly bent = new Container();
  private readonly rigC = new Container();
  private readonly canvas = new Container();
  private readonly body = new InkSprite();
  private readonly faceAttach = new Container();
  private readonly face = new InkSprite();
  /** What a wild kid's body frame draws over its face (`WildBodyFrame.front`), made on first use. */
  private wildFront: InkSprite | null = null;
  /** The clip asks for a body frame that isn't loaded: the stand shows instead. */
  private poseMissing = false;
  private readonly parts: { attachTo: string; asset: string; attach: Container; delta: Container; sprite: InkSprite; pivot: Vec2; fit: Vec2 }[] = [];
  private readonly shadow: Sprite;
  private readonly fxBehind = new Container();
  private readonly fxAbove = new Container();
  private readonly fxSprites = new Map<string, Sprite>();
  /** Motion marks (D-100), pooled: behind and above the kid, in canvas coordinates. */
  private readonly marksBehind = new Container();
  private readonly marksAbove = new Container();
  private readonly markPool: Sprite[] = [];
  private marksUsed = 0;
  /** Where this frame's body puts each attachment, for marks anchored to one. */
  private anchors: Record<string, Vec2> = {};
  private readonly look: Vec2 = [0, 0];
  /** Whether marks are drawn: the scene turns them off when zoomed out (rig.marksMinZoom). */
  marksShown = true;
  private readonly picker: ClipPicker;
  private readonly effects: EffectTracks;
  private blinkIn: number;
  private blinkTime = -1;
  /**
   * A wild kid (kid_wild_v1, D-072/D-073): its own stand body with the shared face at its
   * anchor, and the sidecar's bob clips; no costume, and no shared body's frames.
   */
  private readonly wildType: WildData['types'][string] | undefined;
  /** A wild kid has no attachments: marks anchor to points of its lifetime box and its face. */
  private wildAnchors: Record<string, Vec2> = {};

  constructor(
    private readonly kid: Kid,
    private readonly rig: KidRig,
    private readonly textures: Map<string, Texture>,
    private readonly reducedMotion: boolean,
    private readonly wild?: WildData,
  ) {
    const k = (kid.look.scale * rig.worldCanvasSize) / rig.canvas[0];
    this.scaled.scale.set(k);
    this.canvas.position.set(-rig.groundAnchor[0], -rig.groundAnchor[1]);
    this.wildType = wild?.types[kid.type];
    if (this.wildType) {
      this.wildAnchors = wildAnchorsOf(this.wildType, rig.marginPx);
    }
    // A wild body replaces every shared body and costume layer: no legacy prop over it.
    const costume = this.wildType ? undefined : rig.costumes[kid.type];
    const face = rig.faces[kid.look.face]!;
    this.face.setAnchor(face.sourcePivot[0] / rig.canvas[0], face.sourcePivot[1] / rig.canvas[1]);
    this.faceAttach.addChild(this.face);
    if (this.wildType) {
      this.faceAttach.position.set(this.wildType.faceAnchorPx[0], this.wildType.faceAnchorPx[1]);
      this.faceAttach.scale.set(this.wildType.faceScale);
    }

    const makePart = (c: NonNullable<typeof costume>['components'][number]) => {
      const sprite = new InkSprite(this.tex(c.asset));
      sprite.setAnchor(c.sourcePivot[0] / rig.canvas[0], c.sourcePivot[1] / rig.canvas[1]);
      const fit = c.fitByBody[kid.look.body] ?? [1, 1];
      sprite.scale.set(fit[0], fit[1]);
      const delta = new Container();
      const attach = new Container();
      delta.addChild(sprite);
      attach.addChild(delta);
      this.parts.push({ attachTo: c.attachTo, asset: c.asset, attach, delta, sprite, pivot: c.sourcePivot, fit: [fit[0], fit[1]] });
      return attach;
    };
    // Layer order back → body → face → front; within a layer, the authored array order.
    for (const c of costume?.components ?? []) if (c.layer === 'back') this.canvas.addChild(makePart(c));
    this.canvas.addChild(this.body, this.faceAttach);
    for (const c of costume?.components ?? []) if (c.layer === 'front') this.canvas.addChild(makePart(c));

    const sh = rig.effects.shadow;
    this.shadow = new Sprite(this.tex(sh.asset));
    this.shadow.anchor.set(sh.sourcePivot[0] / sh.canvas[0], sh.sourcePivot[1] / sh.canvas[1]);
    this.shadow.position.set(sh.offsetPx[0], sh.offsetPx[1]);

    this.rigC.addChild(this.canvas);
    // Shadow and effects are decoration: only the kid itself is a press target, so a big
    // effect canvas never turns empty ground into a pick-up (Codex review, PR #24).
    this.shadow.eventMode = 'none';
    this.fxBehind.eventMode = 'none';
    this.fxAbove.eventMode = 'none';
    this.under.eventMode = 'none';
    this.under.scale.set(k);
    this.marksAbove.eventMode = 'none';
    for (const c of [this.marksBehind, this.marksAbove]) c.position.set(-rig.groundAnchor[0], -rig.groundAnchor[1]);
    this.under.addChild(this.marksBehind);
    this.bent.addChild(this.rigC);
    this.scaled.addChild(this.shadow, this.fxBehind, this.bent, this.marksAbove, this.fxAbove);
    this.root.addChild(this.under, this.scaled);
    this.picker = new ClipPicker(rig, rig.habits?.[kid.type]);
    this.effects = new EffectTracks(rig);
    this.blinkIn = this.blinkDelay();
  }

  /** A one-shot event clip (spawn on birth); it also starts the clip's effect, if any. */
  play(name: OneShot): void {
    this.picker.play(name);
    this.startEffect(name);
  }

  /** The player picked this kid up / let go of it (see ClipPicker.pickUp). */
  pickedUp(): void {
    this.picker.pickUp();
  }

  dropped(): void {
    this.picker.drop();
  }

  /**
   * An effect-only clip on this kid (fusion, discovery). Reduced motion shows no effects
   * (rig reducedMotion: effect "none").
   */
  startEffect(clipName: string, delay = 0): void {
    if (!this.reducedMotion) this.effects.start(clipName, delay);
  }

  /** What is playing, for tests: the clip name and running effects. */
  get presenting(): { clip: string; effects: string[] } {
    return { clip: this.lastClip, effects: this.effects.active };
  }

  private lastClip = '';

  /** Whether any mark behind the kid shows this frame. */
  get marksUnder(): boolean {
    for (let i = 0; i < this.marksUsed; i++) if (this.markPool[i]!.parent === this.marksBehind) return true;
    return false;
  }

  /** What is drawn now, for tests: body and face assets, the clip's offset, the face's place, costume parts, and how deep the kid and the marks behind it are. */
  get drawn(): { body: string; face: string; faceShown: boolean; overFace: string | null; poseMissing: boolean; offset: [number, number]; scale: [number, number]; rotation: number; faceAt: [number, number]; parts: number; marks: number; depth: number; underDepth: number | null } {
    const name = (t: Texture) => [...this.textures].find(([, v]) => v === t)?.[0] ?? '';
    return {
      body: name(this.body.texture),
      face: name(this.face.texture),
      faceShown: this.faceAttach.visible,
      overFace: this.wildFront?.visible ? name(this.wildFront.texture) : null,
      poseMissing: this.poseMissing,
      offset: [this.rigC.position.x, this.rigC.position.y],
      scale: [this.rigC.scale.x, this.rigC.scale.y],
      rotation: this.rigC.rotation / DEG,
      faceAt: [this.faceAttach.position.x, this.faceAttach.position.y],
      parts: this.parts.length,
      marks: this.markPool.filter((s) => s.visible).length,
      depth: this.root.zIndex,
      underDepth: this.marksUnder && this.under.visible ? this.under.zIndex : null,
    };
  }

  /** Position comes from the sim (already interpolated or resolved); `dt` is real seconds. */
  update(x: number, y: number, activity: Activity, held: boolean, dt: number): void {
    this.place(x, y, held ? 1e6 : y);

    const { clip, name, time, reverse } = this.picker.advance(activity, held, dt);
    this.lastClip = name;
    const canBlink = !held && (name === 'walk' || name === 'idle' || name === 'look_around' || name === 'seated' || name === 'habit' || name === 'wave');
    // A greeting glances at the kid it greets (D-101): the face shifts that way.
    const glance = name === 'wave' && activity.kind === 'wave' && activity.toward && !this.reducedMotion ? activity.toward * GLANCE_PX : 0;
    if (this.wildType && !clip?.motion) {
      // The shared scheduler picks the clip and keeps its time; the wild sidecar only draws it.
      const fade = this.reducedMotion && name === 'spawn' ? this.spawnFade(time) : undefined;
      this.applyWild(this.wildFrame(name, time), canBlink ? this.blink(dt) : undefined, fade);
      this.drawMarks(undefined);
      this.shadow.alpha = held ? this.rig.effects.shadow.heldOpacity : 1;
      this.drawEffects(dt);
      return;
    }
    let frame = this.reducedMotion || !clip ? this.staticFrame(name) : frameAt(clip, time, reverse);
    if (this.reducedMotion && name === 'spawn') {
      // Reduced motion: a newborn fades in briefly instead of playing its clip.
      frame = { ...frame, rig: { opacity: this.spawnFade(time) } };
    }

    // Blink: a face-only secondary clip, only where the rig allows it to run concurrently.
    this.apply(frame, canBlink ? this.blink(dt) : undefined, glance);
    // Under reduced motion `frame` is the clip's still frame, which carries no marks.
    this.drawMarks(this.poseMissing ? undefined : frame.marks);
    this.shadow.alpha = held ? this.rig.effects.shadow.heldOpacity : 1;
    this.drawEffects(dt);
  }

  /**
   * Debug and review captures: holds the kid on clip `clipName` at `t` seconds, marks and all.
   * A wild kid shows a motion clip on its own body; any other clip it has no drawing for. With `dt`,
   * the seconds since the last, it blinks as it does (the trail's friends, D-137).
   */
  updatePosed(x: number, y: number, clipName: string, t: number, dt?: number): void {
    this.place(x, y, y);
    this.lastClip = clipName;
    const clip = this.rig.clips[clipName];
    if (!clip || (this.wildType && !clip.motion)) return;
    const frame = frameAt(clip, t, false);
    this.apply(frame, dt === undefined ? undefined : this.blink(dt), 0);
    this.drawMarks(this.poseMissing ? undefined : frame.marks);
    // With what the event plays over it: a fusion's child comes up out of the puff.
    this.showEffects(this.effects.at(clipName === 'fusion_child' ? 'fusion' : clipName, t));
    this.shadow.alpha = 1;
  }

  /**
   * A parent of a fusion on its way into the puff (D-101, motion v1 `fusion_parent`): no longer
   * in the sim, it plays the clip once from `t` seconds while the scene slides it to its partner.
   */
  updateGhost(x: number, y: number, t: number): void {
    this.place(x, y, y);
    this.lastClip = 'fusion_parent';
    const clip = this.rig.clips.fusion_parent;
    if (clip) this.apply(frameAt(clip, t, false), undefined, 0);
    this.drawMarks(undefined);
    this.shadow.alpha = Math.max(0, this.rigC.alpha);
  }

  /**
   * A kid farming (D-089, D-128): on its pad, both feet on the ground, it leans over to its right and
   * presses the earth down, then to its left, `t` seconds into its round (`farming`, breeze.ts). A
   * wild kid does the same on its own body. It blinks as usual. `t` null (reduced motion): it stands.
   * It leans no further than `room` to either side of its feet, where the next kid's room begins.
   */
  updateFarming(x: number, y: number, t: number | null, dt: number, room = Infinity): void {
    this.place(x, y, y);
    this.lastClip = 'farming';
    this.shadow.alpha = 1;
    if (this.wildType) this.applyWild(WILD_STAND, this.blink(dt));
    else this.apply(STAND, this.blink(dt));
    this.drawMarks(undefined);
    if (t === null) return;
    if (this.leans?.room !== room) this.leans = { room, much: leanWithin(this.corners(), room / this.scaled.scale.x, TOP_PX) };
    const w = farming(t);
    this.bear({ lean: w.lean * this.leans.much, squash: w.squash, shift: w.shift * this.leans.much });
  }

  /** How much of its lean it has room for, worked out once. */
  private leans: { room: number; much: number } | null = null;

  /** The corners of all its drawings as it stands, about its feet, in source px: the ink is inside them. */
  private corners(): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (const drawing of [this.body, this.wildFront, ...this.parts.map((p) => p.sprite)]) {
      if (!drawing?.visible) continue;
      const b = drawing.geometry.bounds;
      // A potato is round at the top: its corners are cut.
      const [cx, cy] = drawing === this.body && !this.wildType ? [0.2 * (b.maxX - b.minX), 0.3 * (b.maxY - b.minY)] : [0, 0];
      for (const [x, y] of [[b.minX, b.minY + cy], [b.minX + cx, b.minY], [b.maxX - cx, b.minY], [b.maxX, b.minY + cy], [b.minX, b.maxY], [b.maxX, b.maxY]] as const) {
        const at = { x, y };
        for (let c: Container | null = drawing; c && c !== this.bent; c = c.parent) {
          c.updateLocalTransform();
          c.localTransform.apply(at, at);
        }
        out.push(at);
      }
    }
    return out;
  }

  /**
   * A kid in a decoration's slot (D-090, Codex's kid_activity_v1): fixed there, it plays the
   * slot's clip (`decoration_sitting`, `decoration_splash`) in a loop phased by its id, sorting
   * at `depth` between the decoration's back and front. A wild kid uses its own bob. Reduced
   * motion: the clip's still frame. `at`: seconds into the clip, when something else keeps its time.
   */
  updateVisiting(x: number, y: number, clipName: string, depth: number, ms: number, dt: number, at?: number): void {
    this.place(x, y, depth);
    this.shadow.alpha = 1;
    // A one-shot under way (the drop that seated it) and any effect (a discovery) play out
    // in their own time, not frozen until it leaves (Codex review round 3, #121).
    this.picker.advance(SEATED, false, dt);
    this.drawEffects(dt);
    this.lastClip = clipName;
    const clip = this.rig.clips[clipName];
    const period = clip ? clip.frames.length / clip.fps : 0;
    const t = at ?? (period > 0 ? (((ms / 1000 + ((this.kid.id * 1301) % 1500) / 1000) % period) + period) % period : 0);
    if (this.wildType) {
      this.applyWild(this.wildFrame(clipName, t), this.blink(dt));
      return;
    }
    const frame = this.reducedMotion || !clip ? this.staticFrame(clipName) : frameAt(clip, t, false);
    this.apply(frame, this.blink(dt));
    this.drawMarks(undefined);
  }

  /** Its ground point and depth; upright and its own size until a swing says otherwise. */
  private place(x: number, y: number, depth: number): void {
    this.root.position.set(x, y);
    this.root.zIndex = depth;
    this.root.scale.set(1);
    this.bent.setFromMatrix(Matrix.IDENTITY);
  }

  /**
   * Bends the whole kid, costume and all, as its weight goes (Astra's `upper`, motion-a.mjs): its
   * feet stay on the ground, its top leans over, and it gives in height and a little in width.
   */
  private bear({ lean, squash, shift }: Weight): void {
    const over = Math.sin(lean);
    this.bent.setFromMatrix(BENT.set(1 + 0.32 * squash, 0.35 * over, -over - shift / TOP_PX, 1 - squash, 0, 0));
  }

  /** `box` about its feet with room for how its weight bends it now: what is drawn of it is inside (Codex review, #168). */
  bentBox(box: Box): Box {
    this.bent.updateLocalTransform();
    const { a, b, c, d, ty } = this.bent.localTransform;
    const out = { ...box };
    for (const x of [box.left, box.right]) {
      for (const y of [box.top, box.bottom]) {
        out.left = Math.min(out.left, a * x + c * y);
        out.right = Math.max(out.right, a * x + c * y);
        out.top = Math.min(out.top, b * x + d * y + ty);
        out.bottom = Math.max(out.bottom, b * x + d * y + ty);
      }
    }
    return out;
  }

  /** Carries it along with what it sits on (the swing), after its frame has placed it. */
  carry(m: { x: number; y: number; k: number } & Weight): void {
    this.root.position.set(this.root.x + m.x, this.root.y + m.y);
    this.root.scale.set(m.k);
    this.bear(m);
  }

  /** In the weather (D-130): it leans with a gust, or leaves the ground for a jump, `lift` world units up. Its shadow stays. */
  weather(lean: number, squash = 0, lift = 0): void {
    this.bear({ lean, squash, shift: 0 });
    this.bent.y -= lift / this.scaled.scale.y;
  }

  /** Shows redraw `n` of its outlines (line boil, D-108), each kid in its own turn; null: as drawn. */
  boil(n: number | null): void {
    const v = n === null ? -1 : (n + this.kid.id) % BOIL.variants;
    this.body.redraw(v);
    this.face.redraw(v);
    this.wildFront?.redraw(v);
    for (const p of this.parts) p.sprite.redraw(v);
  }

  /** The middle of its face as it is drawn now, about its ground, in world units. */
  get faceAt(): { x: number; y: number } {
    // Through all that carries it: a pose turns, lifts and stretches the drawing about its ground,
    // and its weight bends it (Codex review, #165).
    const at = { x: this.faceAttach.x, y: this.faceAttach.y };
    for (const c of [this.canvas, this.rigC, this.bent, this.scaled, this.root]) {
      c.updateLocalTransform();
      c.localTransform.apply(at, at);
    }
    return { x: at.x - this.root.x, y: at.y - this.root.y };
  }

  /** Source px to world units for this kid (its rig scale and its look's). */
  get sourceScale(): number {
    return this.scaled.scale.x;
  }

  /** The blink scheduler's face state now, or undefined (open). */
  private blink(dt: number): string | undefined {
    if (this.reducedMotion) return undefined;
    if (this.blinkTime >= 0) {
      this.blinkTime += dt;
      const blink = this.rig.clips.blink;
      const f = blink && this.blinkTime < blink.frames.length / blink.fps ? frameAt(blink, this.blinkTime, false) : undefined;
      if (f) return f.faceState;
      this.blinkTime = -1;
    } else if ((this.blinkIn -= dt) <= 0) {
      this.blinkTime = 0;
      this.blinkIn = this.blinkDelay();
    }
    return undefined;
  }

  destroy(): void {
    this.under.destroy({ children: true });
    this.root.destroy({ children: true });
  }

  // --- internals ---------------------------------------------------------

  /** Reduced motion: a newborn fades in over the rig's transition instead of playing its clip. */
  private spawnFade(time: number): number {
    const ms = this.rig.reducedMotion.spawn?.opacityTransitionMs ?? 0;
    return ms > 0 ? Math.min(1, (time * 1000) / ms) : 1;
  }

  /**
   * A wild kid's frame for clip `name` at `time` seconds: its own clip's frame by duration,
   * else the stand (an alias borrows only the frame; the clip's timing is the scheduler's).
   * Reduced motion: the sidecar's still frame.
   */
  private wildFrame(name: string, time: number): WildFrame {
    const w = this.wild!;
    if (this.reducedMotion) {
      const m = w.reducedMotion[name] ?? w.reducedMotion.idle;
      return m ? { durationMs: 0, frame: m.frame, offsetPx: m.offsetPx, faceState: m.faceState, opacity: m.opacity } : WILD_STAND;
    }
    // A fallback clip borrows its alias's frames (looping as the alias does).
    const own = w.clips[name];
    const c = own?.frames ? own : own?.fallback ? w.clips[own.fallback] : undefined;
    const frames = c?.frames;
    if (!c || !frames || frames.length === 0) return WILD_STAND;
    const total = frames.reduce((a, f) => a + f.durationMs, 0);
    let t = time * 1000;
    t = total <= 0 ? 0 : c.loop ? ((t % total) + total) % total : Math.min(Math.max(0, t), total);
    for (const f of frames) {
      if (t < f.durationMs) return f;
      t -= f.durationMs;
    }
    return frames[frames.length - 1]!;
  }

  /** Draws a wild frame: its body, the clip's offset for body and face together, the face's state. */
  private applyWild(f: WildFrame, blinkFace: string | undefined, opacity?: number): void {
    const t = this.wildType!;
    this.drawWildBody(wildFrameOf(t.frames, f.frame));
    this.rigC.position.set(f.offsetPx[0], f.offsetPx[1]);
    this.rigC.rotation = 0;
    this.rigC.scale.set(1, 1);
    this.rigC.alpha = opacity ?? f.opacity;
    const explicit = f.faceState && f.faceState !== 'inherit' ? f.faceState : undefined;
    const faceState = explicit ?? blinkFace ?? OPEN;
    const face = this.rig.faces[this.kid.look.face]!;
    this.face.show(this.tex(face.states[faceState] ?? face.states[OPEN]!));
  }

  private staticFrame(name: string): ClipFrame {
    const m = this.rig.reducedMotion[name] ?? this.rig.reducedMotion.idle ?? { bodyFrame: 'stand', faceState: OPEN };
    return { ...(m.bodyFrame ? { bodyFrame: m.bodyFrame } : {}), ...(m.faceState ? { faceState: m.faceState } : {}) };
  }

  private apply(frame: ClipFrame, blinkFace: string | undefined, glance = 0): void {
    const own = this.wildType ? wildFrameOf(this.wildType.frames, frame.bodyFrame) : null;
    // The extra frames come and go with the texture store's room for them. Without this one the kid
    // simply stands: its turns, shifts and marks are the folded drawing's, and would tip the whole
    // kid out of its box (Codex review, #162).
    this.poseMissing = own !== null && !this.hasDrawings(own);
    if (this.poseMissing) frame = frame.faceState ? { faceState: frame.faceState } : {};
    const rig = frame.rig ?? NO_RIG;
    const off = rig.offsetPx ?? ZERO;
    this.rigC.position.set(off[0], off[1]);
    this.rigC.rotation = (rig.rotationDeg ?? 0) * DEG;
    const sc = rig.scale ?? ONE;
    this.rigC.scale.set(sc[0], sc[1]);
    // Clip opacity fades the kid's own layers only; effect opacity is independent (effects spec).
    this.rigC.alpha = rig.opacity ?? 1;

    const offsets = frame.attachmentOffsets ?? NO_OFFSETS;
    // Explicit states (sleep, wake) override the blink scheduler; "inherit" lets it blink.
    const explicit = frame.faceState && frame.faceState !== 'inherit' ? frame.faceState : undefined;
    const faceState = explicit ?? blinkFace ?? OPEN;
    const face = this.rig.faces[this.kid.look.face]!;
    this.face.show(this.tex(face.states[faceState] ?? face.states[OPEN]!));
    const look = offsets.face_centre ?? ZERO;
    if (this.wildType && own) {
      // A wild kid plays a motion clip on its own body: the rig transform, the face's state and its
      // glance (scaled as its face is). A body frame shows only if this kid has one of that name;
      // attachments and costume parts don't apply.
      this.drawWildBody(this.poseMissing ? this.wildType.frames.stand! : own);
      this.anchors = this.wildAnchors;
      const k = this.wildType.faceScale;
      this.faceAttach.position.set(this.wildType.faceAnchorPx[0] + (look[0] + glance) * k, this.wildType.faceAnchorPx[1] + look[1] * k);
      return;
    }
    const body = this.rig.bodies[this.kid.look.body]!;
    const bf = body.frames[frame.bodyFrame ?? 'stand'] ?? body.frames.stand!;
    this.body.show(this.tex(bf.asset));
    for (const name in bf.attachments) this.anchors[name] = bf.attachments[name]!.position;
    setAttachment(this.faceAttach, bf.attachments.face_centre, heldLook(look, glance, body.lookMin?.[this.kid.look.face], this.look));

    const deltas = frame.componentTransforms ?? NO_TRANSFORMS;
    for (const p of this.parts) {
      setAttachment(p.attach, bf.attachments[p.attachTo], offsets[p.attachTo]);
      setDelta(p.delta, deltas[p.asset], p.pivot, p.fit);
    }
  }

  private hasDrawings(f: WildBodyFrame): boolean {
    return this.textures.has(f.asset) && (f.front === undefined || this.textures.has(f.front));
  }

  /** A wild kid's drawing for this frame: its body, whether its face shows, and what covers the face. */
  private drawWildBody(f: WildBodyFrame): void {
    this.body.show(this.tex(f.asset));
    this.faceAttach.visible = f.face !== false;
    if (f.front) {
      if (!this.wildFront) this.canvas.addChild((this.wildFront = new InkSprite()));
      this.wildFront.show(this.tex(f.front));
    } else if (this.wildFront) this.wildFront.show(Texture.EMPTY); // never a freed one
    if (this.wildFront) this.wildFront.visible = f.front !== undefined;
  }

  /** Shows this frame's motion marks (D-100), or none; hidden while the scene has them off. */
  private drawMarks(marks: MarkFrame[] | undefined): void {
    const list = this.marksShown && marks ? marks : NO_MARKS;
    for (let i = 0; i < list.length; i++) {
      const m = list[i]!;
      let s = this.markPool[i];
      if (!s) {
        s = new Sprite();
        s.anchor.set(0.5);
        this.markPool[i] = s;
      }
      const parent = m.behind ? this.marksBehind : this.marksAbove;
      if (s.parent !== parent) parent.addChild(s);
      s.texture = this.tex(m.asset);
      const from: Vec2 = (m.anchor ? this.anchors[m.anchor] : undefined) ?? ZERO;
      s.position.set(from[0] + m.at[0], from[1] + m.at[1]);
      s.rotation = (m.rotationDeg ?? 0) * DEG;
      s.scale.set(m.scale ?? 1);
      s.alpha = m.opacity ?? 1;
      s.visible = true;
    }
    for (let i = list.length; i < this.marksUsed; i++) this.markPool[i]!.visible = false;
    this.marksUsed = list.length;
  }

  private drawEffects(dt: number): void {
    this.showEffects(this.effects.advance(dt));
  }

  private showEffects(frames: readonly EffectFrame[]): void {
    if (frames.length === 0 && this.fxSprites.size === 0) return;
    const live = new Set<string>();
    for (const f of frames) {
      live.add(f.effect);
      let sprite = this.fxSprites.get(f.effect);
      if (!sprite) {
        sprite = new Sprite();
        const { canvas, sourcePivot, offsetPx, layer } = f.def;
        sprite.anchor.set(sourcePivot[0] / canvas[0], sourcePivot[1] / canvas[1]);
        sprite.position.set(offsetPx[0], offsetPx[1]);
        (layer === 'above_kid' ? this.fxAbove : this.fxBehind).addChild(sprite);
        this.fxSprites.set(f.effect, sprite);
      }
      sprite.texture = this.tex(f.asset);
      sprite.alpha = f.opacity;
    }
    for (const [name, sprite] of this.fxSprites) {
      if (live.has(name)) continue;
      sprite.destroy();
      this.fxSprites.delete(name);
    }
  }

  private tex(asset: string): Texture {
    const t = this.textures.get(asset);
    if (!t) throw new Error(`Missing art "${asset}" (rig coverage should have caught this at boot)`);
    return t;
  }

  private blinkDelay(): number {
    const [lo, hi] = this.rig.scheduler.blinkDelaySeconds;
    // Cosmetic only and never saved, so a per-kid pseudo-random phase is enough here.
    const r = ((this.kid.id * 9301 + 49297) % 233280) / 233280;
    return lo + r * (hi - lo);
  }
}

/** A wild kid's points for marks: of the drawing's own box, the lifetime box less the margin motion added to it, and of its face. */
export function wildAnchorsOf(own: WildData['types'][string], margin: KidRig['marginPx']): Record<string, Vec2> {
  const m = margin ?? [0, 0, 0, 0];
  const [l, t, r, b] = [own.lifetimeBoundsPx[0] + m[0], own.lifetimeBoundsPx[1] + m[1], own.lifetimeBoundsPx[2] - m[2], own.lifetimeBoundsPx[3] - m[3]];
  const cx = (l + r) / 2;
  return { head_top: [cx, t + 14], torso: [cx, (t + b) / 2 + 20], hand_right: [r - 16, (t + b) / 2 + 20], face_centre: own.faceAnchorPx };
}

/** A clip's frame at 	ime seconds (looping or held at its end), as the map plays it. */
export function frameAt(clip: Clip, time: number, reverse: boolean): ClipFrame {
  const n = clip.frames.length;
  let i = Math.floor(time * clip.fps);
  i = clip.loop ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i));
  if (reverse) i = n - 1 - i;
  return clip.frames[i]!;
}

function setAttachment(c: Container, a: Attachment | undefined, offset: Vec2 | undefined): void {
  const p = a?.position ?? ZERO;
  const o = offset ?? ZERO;
  c.position.set(p[0] + o[0], p[1] + o[1]);
  c.rotation = (a?.rotationDeg ?? 0) * DEG; // clockwise degrees in data, radians here
  const s = a?.scale ?? ONE;
  c.scale.set(s[0], s[1]);
}

/**
 * A part's clip transform. It turns and scales about the point the part attaches to, or about
 * `pivotPx` on the part's canvas: in the delta's space that is its offset from the part's own
 * pivot, scaled by the part's fit for this body.
 */
function setDelta(c: Container, t: ComponentTransform | undefined, sourcePivot: Vec2, fit: Vec2): void {
  const o = t?.offsetPx ?? ZERO;
  const about: Vec2 = t?.pivotPx ? [(t.pivotPx[0] - sourcePivot[0]) * fit[0], (t.pivotPx[1] - sourcePivot[1]) * fit[1]] : ZERO;
  c.pivot.set(about[0], about[1]);
  c.position.set(o[0] + about[0], o[1] + about[1]);
  c.rotation = (t?.rotationDeg ?? 0) * DEG;
  const s = t?.scale ?? ONE;
  c.scale.set(s[0], s[1]);
}
