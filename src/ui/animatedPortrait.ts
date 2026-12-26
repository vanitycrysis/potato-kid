import { kidWild, wildFrameOf, type Attachment, type ClipFrame, type ComponentTransform, type KidRig, type MarkFrame, type Vec2, type WildBodyFrame, type WildData, type WildFrame } from '../content/artData';
import type { KidId } from '../content/types';
import { assetUrl, trimOf } from '../render/art';
import { heldLook } from '../render/look';
import { frameAt, wildAnchorsOf } from '../render/rigView';

// A kid portrait that can play a clip (the new-kid popup's wave, D-087, GUI_MVP §27.4; every
// animation of a kid on its page, D-129): the same layers and rig transforms as `portrait`,
// re-posed each frame from the rig's clip, as the map's rigView does. A wild kid plays motion v1's
// clips on its own body, and any other clip from its own frames (its greeting bob for the wave).
// No new art, no Pixi: DOM layers whose sources and transforms change.

const OPEN = 'open';
const STAND: ClipFrame = { bodyFrame: 'stand', faceState: 'inherit' };
const WILD_STAND: WildFrame = { durationMs: 0, frame: 'stand', offsetPx: [0, 0], faceState: 'inherit', opacity: 1 };

/** CSS for an attachment (position + clip offset, rotation, scale), as rigView's setAttachment. */
function attachment(a: Attachment | undefined, offset: Vec2 | undefined): string {
  const p = a?.position ?? [0, 0];
  const o = offset ?? [0, 0];
  const s = a?.scale ?? [1, 1];
  return `translate(${p[0] + o[0]}px, ${p[1] + o[1]}px) rotate(${a?.rotationDeg ?? 0}deg) scale(${s[0]}, ${s[1]})`;
}

/** CSS for a clip's component transform, as rigView's setDelta: it turns about its part's pivot, or `pivotPx`. */
function delta(t: ComponentTransform | undefined, pivot: Vec2, fit: Vec2): string {
  const o = t?.offsetPx ?? [0, 0];
  const s = t?.scale ?? [1, 1];
  const [ax, ay] = t?.pivotPx ? [(t.pivotPx[0] - pivot[0]) * fit[0], (t.pivotPx[1] - pivot[1]) * fit[1]] : [0, 0];
  return `translate(${o[0] + ax}px, ${o[1] + ay}px) rotate(${t?.rotationDeg ?? 0}deg) scale(${s[0]}, ${s[1]}) translate(${-ax}px, ${-ay}px)`;
}

/** An image of `asset` inside its authored canvas, at its trim offset, the pivot at the origin. */
function source(asset: string, pivot: [number, number], fit: [number, number] = [1, 1]): { node: HTMLElement; img: HTMLImageElement } {
  const node = document.createElement('div');
  node.className = 'portrait-source';
  node.style.transform = `scale(${fit[0]}, ${fit[1]}) translate(${-pivot[0]}px, ${-pivot[1]}px)`;
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  node.append(img);
  setImage(img, asset);
  return { node, img };
}

function setImage(img: HTMLImageElement, asset: string): void {
  if (img.dataset.asset === asset) return;
  const url = assetUrl(asset);
  if (!url) throw new Error(`Missing art "${asset}" for an animated portrait`);
  img.dataset.asset = asset;
  img.src = url;
  const t = trimOf(asset);
  img.style.left = `${t?.[0] ?? 0}px`;
  img.style.top = `${t?.[1] ?? 0}px`;
  img.style.width = `${t?.[2] ?? 256}px`;
  img.style.height = `${t?.[3] ?? 256}px`;
}

function holder(className = 'portrait-layer'): HTMLElement {
  const h = document.createElement('div');
  h.className = className;
  return h;
}

export class AnimatedPortrait {
  readonly node: HTMLElement;
  private readonly rigEl: HTMLElement;
  private readonly body: HTMLImageElement;
  private readonly face: HTMLImageElement;
  private readonly faceAttach: HTMLElement;
  private readonly parts: { attachTo: string; asset: string; attach: HTMLElement; delta: HTMLElement; pivot: Vec2; fit: Vec2 }[] = [];
  private readonly bodyId: string;
  private readonly faceId: string;
  private readonly wildType: WildData['types'][string] | undefined;
  /** What a wild kid's body frame draws over its face, made on first use. */
  private wildFront: HTMLElement | null = null;
  /** Motion marks (D-100: a sleeper's "z", a note), behind and above the kid, in canvas px. */
  private readonly marks: { behind: HTMLElement; above: HTMLElement; pool: HTMLImageElement[] };
  /** Marks rising past the first height dissolve by the second, canvas px: where the picture's room ends. */
  ceiling: readonly [number, number] | null = null;
  /** The clip playing, how far in and how long (seconds), and whether backwards; or null: standing. */
  private clip: { name: string; time: number; length: number; reverse: boolean } | null = null;
  /** A blink's face state, over a clip that leaves the face to it; undefined: open. */
  private lids: string | undefined;
  /** The frame drawn now: nothing changes in the page until the next one. */
  private drawnFrame: unknown = null;
  private drawnLids: string | undefined;

  constructor(
    private readonly rig: KidRig,
    readonly type: KidId,
    sizePx: number,
    look: { body: string; face: string; scale?: number },
    private reducedMotion: boolean,
    private readonly wild: WildData | undefined = kidWild,
  ) {
    const [cw, ch] = rig.canvas;
    this.bodyId = rig.bodies[look.body] ? look.body : 'round';
    this.faceId = rig.faces[look.face] ? look.face : 'classic';
    this.wildType = wild?.types[type];
    const canvas = holder('portrait-canvas');
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    this.canvas = canvas;
    // Its saved scale, about the ground point; held to 8 px inside the slot if it would
    // overflow (§27.4), so nothing is cropped.
    const scaler = holder('portrait-layer');
    scaler.style.width = `${cw}px`;
    scaler.style.height = `${ch}px`;
    scaler.style.transformOrigin = `${rig.groundAnchor[0]}px ${rig.groundAnchor[1]}px`;
    this.scale = this.contained(look.scale ?? 1);
    scaler.style.transform = `scale(${this.scale})`;
    // The clip's root transform turns about the ground point, as on the map.
    this.rigEl = holder('portrait-layer portrait-rig');
    this.rigEl.style.width = `${cw}px`;
    this.rigEl.style.height = `${ch}px`;
    this.rigEl.style.transformOrigin = `${rig.groundAnchor[0]}px ${rig.groundAnchor[1]}px`;
    this.marks = { behind: holder('portrait-layer portrait-marks'), above: holder('portrait-layer portrait-marks'), pool: [] };
    scaler.append(this.marks.behind, this.rigEl, this.marks.above);
    canvas.append(scaler);
    const face = rig.faces[this.faceId]!;
    const faceSource = source(face.states[OPEN]!, face.sourcePivot);
    this.face = faceSource.img;
    this.faceAttach = holder();
    this.faceAttach.append(faceSource.node);
    if (this.wildType) {
      const own = this.wildType;
      const body = source(own.frames.stand!.asset, [0, 0]);
      this.body = body.img;
      const bodyLayer = holder();
      bodyLayer.append(body.node);
      this.faceAttach.style.transform = attachment({ position: own.faceAnchorPx, rotationDeg: 0, scale: [own.faceScale, own.faceScale] }, undefined);
      this.rigEl.append(bodyLayer, this.faceAttach);
    } else {
      const costume = rig.costumes[type];
      const part = (c: NonNullable<typeof costume>['components'][number]) => {
        const attach = holder();
        const d = holder();
        const fit = c.fitByBody[this.bodyId] ?? [1, 1];
        d.append(source(c.asset, c.sourcePivot, fit).node);
        attach.append(d);
        this.parts.push({ attachTo: c.attachTo, asset: c.asset, attach, delta: d, pivot: c.sourcePivot, fit });
        return attach;
      };
      const body = source(rig.bodies[this.bodyId]!.frames.stand!.asset, [0, 0]);
      this.body = body.img;
      const bodyLayer = holder();
      bodyLayer.append(body.node);
      // Back → body → face → front, as in the world (rigView).
      for (const c of costume?.components ?? []) if (c.layer === 'back') this.rigEl.append(part(c));
      this.rigEl.append(bodyLayer, this.faceAttach);
      for (const c of costume?.components ?? []) if (c.layer === 'front') this.rigEl.append(part(c));
    }
    const box = document.createElement('div');
    box.className = 'portrait portrait-animated';
    box.setAttribute('aria-hidden', 'true');
    box.append(canvas);
    this.node = box;
    this.resize(sizePx);
    this.pose();
  }

  private readonly canvas: HTMLElement;
  /** The scale drawn: the saved one, contained. */
  readonly scale: number;

  /** A new slot size (a rotation): the same portrait, its clip going on where it was. */
  resize(sizePx: number): void {
    this.node.style.width = `${sizePx}px`;
    this.node.style.height = `${sizePx}px`;
    this.canvas.style.transform = `scale(${sizePx / this.rig.canvas[0]})`;
  }

  /**
   * `s`, or less if the lifetime box scaled by it about the ground point would come within
   * 8 source-canvas px of the edge (at 256 px, 8 CSS px).
   */
  private contained(s: number): number {
    const [cw, ch] = this.rig.canvas;
    const [gx, gy] = this.rig.groundAnchor;
    const b = this.wildType?.lifetimeBoundsPx ?? this.rig.bodies[this.bodyId]!.boundsPx;
    const [l, t, r, bt] = b;
    const room = 8;
    const fit = Math.min(
      l < gx ? (gx - room) / (gx - l) : Infinity,
      r > gx ? (cw - room - gx) / (r - gx) : Infinity,
      t < gy ? (gy - room) / (gy - t) : Infinity,
      bt > gy ? (ch - room - gy) / (bt - gy) : Infinity,
    );
    return Math.max(0.1, Math.min(s, Math.max(1, fit)));
  }

  /** Plays clip `name` from its start, for `seconds` or once through, then stands; reduced motion stays still. */
  play(name: string, { seconds, reverse = false }: { seconds?: number; reverse?: boolean } = {}): void {
    if (this.reducedMotion) return;
    this.clip = { name, time: 0, length: seconds ?? this.duration(name), reverse };
    this.pose();
  }

  /** Closes its eyes to `state` of its face (a blink), or opens them. Where a clip sets the face, that shows. */
  blink(state: string | undefined): void {
    this.lids = state;
    this.pose();
  }

  /** The motion preference changed: turned on, it stands still at once (§27.4). */
  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    if (on && this.clip) {
      this.clip = null;
      this.pose();
    }
  }

  /** How far into its clip it is (seconds), or null: standing. */
  get clipTime(): number | null {
    return this.clip?.time ?? null;
  }

  /** The clip playing, or null: standing. */
  get clipName(): string | null {
    return this.clip?.name ?? null;
  }

  /** Whether a clip is still playing. */
  get playing(): boolean {
    return this.clip !== null;
  }

  /** Advances the clip by `dt` seconds. */
  tick(dt: number): void {
    if (!this.clip) return;
    this.clip.time += dt;
    if (this.clip.time >= this.clip.length) this.clip = null;
    this.pose();
  }

  /** Test hook: the body art shown now. */
  get bodyAsset(): string {
    return this.body.dataset.asset ?? '';
  }

  /** One time through clip `name`, in seconds. */
  duration(name: string): number {
    if (this.wildType && !this.rig.clips[name]?.motion) {
      const own = this.wild?.clips[name];
      const c = own?.frames ? own : own?.fallback ? this.wild?.clips[own.fallback] : undefined;
      return (c?.frames ?? []).reduce((a, f) => a + f.durationMs, 0) / 1000;
    }
    const clip = this.rig.clips[name];
    return clip ? clip.frames.length / clip.fps : 0;
  }

  /** Every drawing that clips `names` show, for loading them ahead. */
  drawings(names: readonly string[]): string[] {
    const out = new Set<string>();
    const face = this.rig.faces[this.faceId]!;
    for (const name of names) {
      for (const f of this.rig.clips[name]?.frames ?? []) {
        if (this.wildType) {
          const own = wildFrameOf(this.wildType.frames, f.bodyFrame);
          out.add(own.asset);
          if (own.front) out.add(own.front);
        } else {
          const { frames } = this.rig.bodies[this.bodyId]!;
          out.add((frames[f.bodyFrame ?? 'stand'] ?? frames.stand!).asset);
        }
        const state = f.faceState && f.faceState !== 'inherit' ? face.states[f.faceState] : undefined;
        if (state) out.add(state);
        for (const m of f.marks ?? []) out.add(m.asset);
      }
    }
    return [...out];
  }

  private pose(): void {
    const clip = this.clip ? this.rig.clips[this.clip.name] : undefined;
    if (this.wildType && !clip?.motion) return this.poseWild();
    const frame: ClipFrame = clip && this.clip ? frameAt(clip, this.clip.time, this.clip.reverse) : STAND;
    if (this.drawnFrame === frame && this.drawnLids === this.lids) return;
    this.drawnFrame = frame;
    this.drawnLids = this.lids;
    const r = frame.rig ?? {};
    const off = r.offsetPx ?? [0, 0];
    const sc = r.scale ?? [1, 1];
    this.rigEl.style.transform = `translate(${off[0]}px, ${off[1]}px) rotate(${r.rotationDeg ?? 0}deg) scale(${sc[0]}, ${sc[1]})`;
    this.rigEl.style.opacity = String(r.opacity ?? 1);
    this.showFace(frame.faceState);
    const offsets = frame.attachmentOffsets ?? {};
    const look = offsets.face_centre ?? [0, 0];
    if (this.wildType) {
      // Its own body turns and squashes, and its face glances; costume parts don't apply.
      const own = this.wildType;
      this.showWildBody(wildFrameOf(own.frames, frame.bodyFrame));
      const k = own.faceScale;
      this.faceAttach.style.transform = attachment({ position: own.faceAnchorPx, rotationDeg: 0, scale: [k, k] }, [look[0] * k, look[1] * k]);
      this.showMarks(frame.marks, this.wildAnchors(own));
      return;
    }
    const body = this.rig.bodies[this.bodyId]!;
    const bf = body.frames[frame.bodyFrame ?? 'stand'] ?? body.frames.stand!;
    setImage(this.body, bf.asset);
    this.faceAttach.style.transform = attachment(bf.attachments.face_centre, heldLook(look, 0, body.lookMin?.[this.faceId], [0, 0]));
    const deltas = frame.componentTransforms ?? {};
    for (const p of this.parts) {
      p.attach.style.transform = attachment(bf.attachments[p.attachTo], offsets[p.attachTo]);
      p.delta.style.transform = delta(deltas[p.asset], p.pivot, p.fit);
    }
    this.showMarks(frame.marks, (name) => bf.attachments[name]?.position);
  }

  /** The face a frame asks for, or a blink's, or open. */
  private showFace(wanted: string | undefined): void {
    const face = this.rig.faces[this.faceId]!;
    const state = wanted && wanted !== 'inherit' ? wanted : (this.lids ?? OPEN);
    setImage(this.face, face.states[state] ?? face.states[OPEN]!);
  }

  /** A wild kid's drawing for a frame: its body, whether its face shows, and what covers the face (rigView's drawWildBody). */
  private showWildBody(f: WildBodyFrame): void {
    setImage(this.body, f.asset);
    this.faceAttach.style.visibility = f.face === false ? 'hidden' : '';
    if (f.front) {
      if (!this.wildFront) {
        this.wildFront = holder();
        this.wildFront.append(source(f.front, [0, 0]).node);
        this.rigEl.append(this.wildFront);
      }
      setImage(this.wildFront.querySelector('img')!, f.front);
    }
    if (this.wildFront) this.wildFront.style.visibility = f.front ? '' : 'hidden';
  }

  /** Where marks go on a wild kid, which has no attachments: points of its own box, less the motion margin, and its face. */
  private wildAnchors(own: NonNullable<AnimatedPortrait['wildType']>): (name: string) => Vec2 | undefined {
    const at = wildAnchorsOf(own, this.rig.marginPx);
    return (name) => at[name];
  }

  private showMarks(marks: readonly MarkFrame[] | undefined, anchor: (name: string) => Vec2 | undefined): void {
    const { behind, above, pool } = this.marks;
    marks?.forEach((m, i) => {
      let img = pool[i];
      if (!img) {
        img = document.createElement('img');
        img.alt = '';
        img.draggable = false;
        pool.push(img);
      }
      const to = m.behind ? behind : above;
      if (img.parentElement !== to) to.append(img);
      if (img.dataset.asset !== m.asset) {
        img.dataset.asset = m.asset;
        img.src = assetUrl(m.asset) ?? '';
      }
      const from = (m.anchor ? anchor(m.anchor) : undefined) ?? [0, 0];
      const y = from[1] + m.at[1];
      const [full, gone] = this.ceiling ?? [-Infinity, -Infinity];
      const left = y >= full ? 1 : Math.max(0, (y - gone) / (full - gone));
      img.style.transform = `translate(${from[0] + m.at[0]}px, ${y}px) translate(-50%, -50%) rotate(${m.rotationDeg ?? 0}deg) scale(${m.scale ?? 1})`;
      img.style.opacity = String((m.opacity ?? 1) * left);
      img.hidden = false;
    });
    for (let i = marks?.length ?? 0; i < pool.length; i++) pool[i]!.hidden = true;
  }

  private poseWild(): void {
    const t = this.wildType!;
    let f: WildFrame = WILD_STAND;
    if (this.clip) {
      const own = this.wild?.clips[this.clip.name];
      const c = own?.frames ? own : own?.fallback ? this.wild?.clips[own.fallback] : undefined;
      let ms = this.clip.time * 1000;
      for (const x of c?.frames ?? []) {
        if (ms < x.durationMs) {
          f = x;
          break;
        }
        ms -= x.durationMs;
      }
    }
    if (this.drawnFrame === f && this.drawnLids === this.lids) return;
    this.drawnFrame = f;
    this.drawnLids = this.lids;
    this.showWildBody(wildFrameOf(t.frames, f.frame));
    this.faceAttach.style.transform = attachment({ position: t.faceAnchorPx, rotationDeg: 0, scale: [t.faceScale, t.faceScale] }, undefined);
    this.showMarks(undefined, () => undefined);
    this.rigEl.style.transform = `translate(${f.offsetPx[0]}px, ${f.offsetPx[1]}px)`;
    this.rigEl.style.opacity = String(f.opacity);
    this.showFace(f.faceState);
  }
}
