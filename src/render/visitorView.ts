import { Container, type Sprite } from 'pixi.js';
import type { VisitorArt } from '../content/artData';
import type { Cover } from './scenery';
import type { Sheet } from './sheet';

// The visitor at the flower arch (D-130), after Astra's motion study
// (`mockups-4/surprises/motion.md`, "Pip's walk"): it comes down the path from the wood, waits under
// the arch, and goes back the way it came.

/** One px of Astra's study, in world units. */
const PX = 2.62;
/** How each gets about: seconds for one step or hop, and for the whole way. */
const GAIT: Record<string, { by: 'step' | 'hop' | 'glide'; each: number; way: number }> = {
  pip: { by: 'step', each: 0.3, way: 3.6 },
  dell: { by: 'step', each: 0.4, way: 4 },
  moss: { by: 'hop', each: 0.46, way: 3.68 },
  dot: { by: 'hop', each: 0.46, way: 3.68 },
  folio: { by: 'glide', each: 1, way: 6 },
};
const USUAL = { by: 'glide', each: 1, way: 5 } as const;
/** Down the path, to where it stands. */
const PATH: readonly [number, number][] = [[1218, 965], [1360, 1195], [1366, 1334]];
/** Seconds it takes to get going and to stop; to appear among the trees and to go there. */
const RAMP = 0.3;
const FADE = 0.35;
/** On the ground between two hops. */
const CROUCH = 0.16;
/** A small sniff now and then while it waits. */
const SNIFF = { every: 9, takes: 0.65 };

export const VISITOR = 'visitor';

/** How far along the way it is, 0 to 1, `age` seconds after it set off: gently off, steady, gently to a stop. */
export function along(age: number, way: number): number {
  const t = Math.min(way, Math.max(0, age));
  // The speed rises and falls as half a cosine: together the two ramps cost one ramp's distance.
  const eased = (u: number) => (RAMP * (u - Math.sin(Math.PI * u) / Math.PI)) / 2;
  const whole = way - RAMP;
  if (t < RAMP) return eased(t / RAMP) / whole;
  if (t <= way - RAMP) return (t - RAMP / 2) / whole;
  return 1 - eased((way - t) / RAMP) / whole;
}

/** What it looks like while it gets about: which drawing, how high, and how far it leans. */
export function gait(who: string, age: number): { pose: 'rest' | 'step_a' | 'step_b'; lift: number; lean: number } {
  const { by, each } = GAIT[who] ?? USUAL;
  if (by === 'glide') return { pose: 'rest', lift: 0, lean: 0 };
  const n = Math.floor(age / each);
  const u = age / each - n;
  if (by === 'hop') {
    const up = (u * each - CROUCH) / (each - CROUCH);
    return up <= 0 ? { pose: 'step_a', lift: 0, lean: 0 } : { pose: 'step_b', lift: 5 * PX * 4 * up * (1 - up), lean: 0 };
  }
  const side = n % 2 ? 1 : -1;
  const pose = u < 0.25 ? 'rest' : side < 0 ? 'step_a' : 'step_b';
  return { pose, lift: 1.8 * PX * Math.sin(Math.PI * u), lean: side * 2 * Math.sin(Math.PI * u) };
}

/** A smooth way through the points, as evenly spaced ones. */
export function wayThrough(points: readonly (readonly [number, number])[]): { x: number; y: number }[] {
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))]!;
  const fine: { x: number; y: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < 24; s++) {
      const u = s / 24;
      const mix = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
      fine.push({ x: mix(0), y: mix(1) });
    }
  }
  fine.push({ x: at(points.length - 1)[0], y: at(points.length - 1)[1] });
  const far = [0];
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1]! + Math.hypot(fine[i]!.x - fine[i - 1]!.x, fine[i]!.y - fine[i - 1]!.y));
  const total = far[far.length - 1]!;
  const out: { x: number; y: number }[] = [];
  for (let n = 0, i = 0; n <= 60; n++) {
    const want = (total * n) / 60;
    while (i < far.length - 2 && far[i + 1]! < want) i++;
    const u = Math.min(1, (want - far[i]!) / (far[i + 1]! - far[i]!));
    out.push({ x: fine[i]!.x + (fine[i + 1]!.x - fine[i]!.x) * u, y: fine[i]!.y + (fine[i + 1]!.y - fine[i]!.y) * u });
  }
  return out;
}

interface Here {
  who: string;
  /** Where it stands, or will once it is there. */
  at: { x: number; y: number };
  art: VisitorArt;
  way: { x: number; y: number }[];
  root: Container;
  poses: Map<string, Sprite>;
  shadow: Sprite;
  cover: Cover;
  phase: 'coming' | 'waiting' | 'going';
  age: number;
}

export class VisitorView {
  private now: Here | null = null;

  constructor(
    private readonly sheet: Sheet,
    private readonly art: Record<string, VisitorArt>,
    /** With the kids, sorted by where its feet are. */
    private readonly layer: Container,
    /** On the ground, under every kid. */
    private readonly under: Container,
    private readonly covers: { addCover: (c: Cover) => void; removeCover: (c: Cover) => void },
  ) {}

  /** Who is on the map now, and where; `ready`: it stands where it waits. */
  get shown(): { who: string; x: number; y: number; box: VisitorArt['box']; ready: boolean } | null {
    const n = this.now;
    return n && { who: n.who, x: n.root.x, y: n.root.y, box: n.art.box, ready: n.phase === 'waiting' };
  }

  /**
   * One frame. `guest`: who is there by the game, and where it stands. `t`: seconds, or null to hold
   * still (reduced motion). `seen`: the player was here as it came or went, and sees it walk.
   */
  update(guest: { who: string; x: number; y: number } | null, t: number | null, dt: number, seen: boolean): void {
    const n = this.now;
    // It went and came again while nobody looked: perhaps to another spot (Codex review).
    const elsewhere = !!n && !!guest && (guest.x !== n.at.x || guest.y !== n.at.y);
    if (n && n.phase !== 'going' && (guest?.who !== n.who || elsewhere)) {
      if (!seen || t === null || guest) this.clear();
      else [n.phase, n.age] = ['going', 0];
    } else if (n?.phase === 'going' && guest) this.clear();
    if (guest && !this.now && this.art[guest.who]) this.enter(guest, seen && t !== null);
    this.move(t, dt);
  }

  private enter(guest: { who: string; x: number; y: number }, walks: boolean): void {
    const art = this.art[guest.who]!;
    const root = new Container({ label: VISITOR, eventMode: 'none' });
    const poses = new Map<string, Sprite>();
    for (const pose of ['rest', 'step_a', 'step_b']) {
      const name = `visitor_${guest.who}_${pose}`;
      if (!this.sheet.has(name)) continue;
      const s = this.sheet.sprite(name);
      poses.set(pose, s);
      root.addChild(s);
    }
    const shadow = this.sheet.sprite('shade');
    shadow.scale.set(art.shadow[2] / 32, art.shadow[3] / 32);
    const [left, top, right, bottom] = art.box;
    const [cx, cy, rx, ry] = [(left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2];
    const cover: Cover = { nodes: [root], x: guest.x, y: guest.y, sides: { left, top, right, bottom }, shapes: [(x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1.1] };
    this.under.addChild(shadow);
    this.layer.addChild(root);
    this.covers.addCover(cover);
    this.now = { who: guest.who, at: { x: guest.x, y: guest.y }, art, way: wayThrough([...PATH, [guest.x, guest.y]]), root, poses, shadow, cover, phase: walks ? 'coming' : 'waiting', age: 0 };
  }

  private move(t: number | null, dt: number): void {
    const n = this.now;
    if (!n) return;
    const { way: seconds } = GAIT[n.who] ?? USUAL;
    if (n.phase !== 'waiting') n.age += dt;
    // Reduced motion switched on under way: it is there, or gone.
    if (n.phase !== 'waiting' && (n.age >= seconds || t === null)) {
      if (n.phase === 'going') return this.clear();
      n.phase = 'waiting';
    }
    const walking = n.phase !== 'waiting';
    const u = along(n.age, seconds);
    const f = 60 * (n.phase === 'coming' ? u : n.phase === 'going' ? 1 - u : 1);
    const i = Math.min(59, Math.floor(f));
    const [a, b] = [n.way[i]!, n.way[i + 1]!];
    const [x, y] = [a.x + (b.x - a.x) * (f - i), a.y + (b.y - a.y) * (f - i)];
    const g = walking ? gait(n.who, n.age) : { pose: 'rest' as const, lift: 0, lean: 0 };
    const turned = n.phase === 'going' ? -1 : 1;
    const into = t === null || walking ? -1 : (t % SNIFF.every) / SNIFF.takes;
    const sniff = into >= 0 && into < 1 ? Math.sin(Math.PI * into) : 0;
    n.root.position.set(x, y);
    n.root.zIndex = y;
    for (const [pose, s] of n.poses) {
      s.visible = pose === (n.poses.has(g.pose) ? g.pose : 'rest');
      s.y = -g.lift;
      s.rotation = (g.lean * Math.PI) / 180;
      s.scale.set(turned, 1 + 0.03 * sniff);
    }
    const seen = !walking ? 1 : Math.min(1, (n.phase === 'coming' ? n.age : seconds - n.age) / FADE);
    // The layer's own fading over a kid behind it works on `alpha`: coming and going is on the drawings.
    for (const s of n.poses.values()) s.alpha = Math.max(0, seen);
    n.shadow.position.set(x + turned * n.art.shadow[0], y + n.art.shadow[1]);
    n.shadow.alpha = Math.max(0, seen);
    n.cover.x = x;
    n.cover.y = y;
  }

  private clear(): void {
    if (!this.now) return;
    this.covers.removeCover(this.now.cover);
    this.now.root.destroy({ children: true });
    this.now.shadow.destroy();
    this.now = null;
  }
}
