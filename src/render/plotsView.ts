import { Container, Sprite } from 'pixi.js';
import type { MapData } from '../content/artData';
import type { Plot } from '../sim/game';
import { ease } from './breeze';
import { Bending, coverOf, reshape, type Cover } from './scenery';
import type { Sheet } from './sheet';

// The plots on the map (D-061, GUI_MVP §15.2), as Applebrook has them (D-125): a tub of raked soil,
// a marker for each kid added, a plant that grows with its seed's progress, and, once ripe, the full
// plant with its checked sign over a steady glow until it is tapped (D-088, §27.6), waiting for room
// or not. Nothing hints at the sprout. Locked plots don't exist on the map.

type PlotPlace = MapData['plots'][number];
type Rect = { left: number; top: number; right: number; bottom: number };

/** Where things stand in a tub, about the plot's ground at scale 1. */
const SOIL = { x: 0, y: -75 };
const SIGN = { x: 98, y: -141 };
const STARS = [
  { part: 'star_gold', x: -100, y: -137, scale: 1 },
  { part: 'star_white', x: -67, y: -186, scale: 0.71 },
] as const;
/** The added kids' markers, in the order they are added. */
const MARKERS = [
  { x: -72, y: -88 },
  { x: 74, y: -90 },
  { x: 0, y: -98 },
  { x: -34, y: -58 },
  { x: 40, y: -58 },
] as const;
const MARKER = 'growing';
const MARKER_SCALE = 0.42;
/** At far zoom a ready sign is drawn at least this many CSS px across (§27.6). */
export const READY_SIGN_MIN_CSS = 41;
/** The drawn sides of the tub, about its ground at scale 1. */
const TUB: Rect = { left: -166, top: -147, right: 166, bottom: 24 };

export type PlotStage = 'empty' | 'filling' | 'growing' | 'ripe';

/** What a plot shows: its stage, the kids marked in it, and how far its seed has grown (0 to 1). */
export function plotShows(plot: Plot, growSeconds: number): { stage: PlotStage; markers: number; grown: number } {
  const seed = plot.seed;
  if (!seed?.sprout) {
    const markers = Math.min(seed?.planted.length ?? 0, MARKERS.length);
    return { stage: markers ? 'filling' : 'empty', markers, grown: 0 };
  }
  const grown = Math.min(1, Math.max(0, seed.grown / growSeconds));
  return { stage: grown >= 1 ? 'ripe' : 'growing', markers: 0, grown };
}

/** A plot's tub in world units: its drawn bounds (GUI_MVP §15.2). */
export function plotRect(p: PlotPlace): Rect {
  return { left: p.x + TUB.left * p.scale, top: p.y + TUB.top * p.scale, right: p.x + TUB.right * p.scale, bottom: p.y + TUB.bottom * p.scale };
}

/** How large a ready plot's sign is drawn at this `zoom` (CSS px per world unit). */
function signScale(paper: Rect, k: number, zoom: number): number {
  return Math.max(k, READY_SIGN_MIN_CSS / ((paper.right - paper.left) * zoom));
}

/** A ready plot's checked sign in world units at this `zoom` (§27.6), `sign` being the part's sides. */
export function readySignRect(sign: Rect, p: PlotPlace, zoom: number): Rect {
  const s = signScale(sign, p.scale, zoom);
  const [x, y] = [p.x + SIGN.x * p.scale, p.y + SIGN.y * p.scale];
  return { left: x + sign.left * s, top: y + sign.top * s, right: x + sign.right * s, bottom: y + sign.bottom * s };
}

/**
 * The unlocked plot a tap at world point `p` hits, or null (§15.2). A ready plot's sign
 * first: drawn over its soil and, at far zoom, past it, it belongs to its own plot (§27.6;
 * Codex review, #115), the one drawn on top winning where signs overlap. Then the drawn
 * tub; only when none is hit, each plot's envelope grown symmetrically to at least `minCss`
 * CSS px per axis at this `zoom` (CSS px per world unit). Grown envelopes may overlap when
 * zoomed out: the nearest plot centre wins, then the lowest index. Locked plots never hit.
 */
export function plotAt(places: readonly PlotPlace[], sign: Rect, unlocked: number, p: { x: number; y: number }, zoom: number, minCss = 44, ready: (i: number) => boolean = () => false): number | null {
  const rects = places.slice(0, unlocked).map(plotRect);
  const inside = (r: Rect) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  const signs = places.slice(0, unlocked).flatMap((q, i) => (ready(i) && inside(readySignRect(sign, q, zoom)) ? [{ i, y: q.y }] : []));
  // The lower on the map is the one drawn on top.
  if (signs.length) return signs.reduce((a, b) => (b.y > a.y ? b : a)).i;
  const hit = rects.findIndex(inside);
  if (hit >= 0) return hit;
  const min = minCss / zoom;
  let best: number | null = null;
  let bestD = Infinity;
  rects.forEach((r, i) => {
    const cx = (r.left + r.right) / 2;
    const cy = (r.top + r.bottom) / 2;
    const hw = Math.max(r.right - r.left, min) / 2;
    const hh = Math.max(r.bottom - r.top, min) / 2;
    if (!inside({ left: cx - hw, top: cy - hh, right: cx + hw, bottom: cy + hh })) return;
    const d = Math.hypot(p.x - cx, p.y - cy);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

interface PlotNode {
  /** The ripe glow, under the kids. */
  glow: Sprite;
  /** The tub and what grows in it, among the kids. */
  root: Container;
  /** What is in the tub now. */
  inside: Container;
  key: string;
  shadow: Container;
  bends: Bending[];
  plant: Container | null;
  sign: Sprite | null;
  stars: Sprite[];
  /** What stands up out of the tub, which can reach the face of a kid behind it. */
  cover: Cover;
  covered: number;
  signed: number;
}

export class PlotsView {
  /** The ripe plots' glow, on the ground. */
  readonly glow = new Container({ label: 'plotGlow', eventMode: 'none' });
  private readonly nodes: PlotNode[] = [];

  constructor(
    private readonly places: readonly PlotPlace[],
    private readonly sheet: Sheet,
    private readonly kidLayer: Container,
    /** Where shadows lie: on the ground, under every kid. */
    private readonly ground: Container,
    private readonly addCover: (c: Cover) => void = () => {},
  ) {}

  /** One frame: `t` seconds of wind (null: still), `zoom` CSS px per world unit. */
  update(plots: readonly Plot[], growSeconds: number, zoom: number, t: number | null): void {
    plots.forEach((plot, i) => {
      const place = this.places[i];
      if (!place) return;
      const now = plotShows(plot, growSeconds);
      const node = (this.nodes[i] ??= this.create(place));
      const key = `${now.stage}:${now.markers}`;
      if (node.key !== key) this.fill(node, now, place);
      node.key = key;
      // From a shoot to the full plant, a little slower at the end.
      if (node.plant && now.stage === 'growing') node.plant.scale.set(0.5 + 0.62 * ease(now.grown * 0.9 + 0.05));
      if (node.sign) node.sign.scale.set(signScale(this.signSides, place.scale, zoom) / place.scale);
      this.shape(node, place, now.stage);
      if (t !== null) {
        for (const b of node.bends) b.update(t);
        node.stars.forEach((s, n) => {
          const wink = 0.5 + 0.5 * Math.sin(t * 2.1 + n * 2.4 + i);
          s.alpha = 0.35 + 0.65 * wink;
          s.scale.set(STARS[n]!.scale * (0.86 + 0.18 * wink));
        });
      }
    });
    // Plots never go away, but keep the view in step if a save had fewer.
    while (this.nodes.length > plots.length) {
      const gone = this.nodes.pop()!;
      gone.glow.destroy();
      gone.shadow.destroy({ children: true });
      gone.root.destroy({ children: true });
    }
  }

  /** What of a plot can hide a kid now: its plant as grown as it is, and a ripe one's sign, as large as it is drawn. */
  private shape(node: PlotNode, place: PlotPlace, stage: PlotStage): void {
    const k = node.plant ? node.plant.scale.x * place.scale : 0;
    const sign = node.sign ? node.sign.scale.x * place.scale : 0;
    if (Math.abs(k - node.covered) < 0.02 && (k > 0) === node.covered > 0 && Math.abs(sign - node.signed) < 0.02) return;
    node.covered = k;
    node.signed = sign;
    const at = (x: number, y: number, s: number) => [s, 0, 0, s, x * place.scale, y * place.scale] as [number, number, number, number, number, number];
    const parts = k ? [{ name: stage === 'ripe' ? 'ripe' : 'growing', at: at(SOIL.x, SOIL.y, k) }] : [];
    if (stage === 'ripe') parts.push({ name: 'ripe_sign', at: at(SIGN.x, SIGN.y, sign) });
    reshape(node.cover, this.sheet, parts);
  }

  /** The sign's drawn sides about its place, for taps. */
  get signSides(): Rect {
    return this.sheet.bounds('ripe_sign');
  }

  private create(p: PlotPlace): PlotNode {
    const glow = this.sheet.sprite('ripe_glow');
    glow.position.set(p.x, p.y);
    glow.scale.set(p.scale);
    glow.visible = false;
    const shadow = this.sheet.shadow('plot');
    shadow.position.set(p.x, p.y);
    shadow.scale.set(p.scale);
    this.ground.addChild(shadow);
    this.glow.addChild(glow);
    const root = new Container({ eventMode: 'none', zIndex: p.y });
    root.position.set(p.x, p.y);
    root.scale.set(p.scale);
    const inside = new Container();
    root.addChild(this.sheet.sprite('plot'), inside);
    this.kidLayer.addChild(root);
    const cover = coverOf(this.sheet, [inside], p.x, p.y, []);
    this.addCover(cover);
    return { glow, shadow, root, inside, key: '', bends: [], plant: null, sign: null, stars: [], cover, covered: 0, signed: 0 };
  }

  private fill(node: PlotNode, now: ReturnType<typeof plotShows>, place: PlotPlace): void {
    for (const c of node.inside.removeChildren()) c.destroy({ children: true });
    node.bends = [];
    node.plant = null;
    node.sign = null;
    node.stars = [];
    node.glow.visible = now.stage === 'ripe';
    node.covered = -1;
    const grow = (part: string, x: number, y: number, scale: number) => {
      const b = new Bending(this.sheet, [{ name: part, at: [1, 0, 0, 1, 0, 0], plant: 'sprout' }], place.x + x, place.y + y);
      b.mesh.position.set(x, y);
      b.mesh.scale.set(scale);
      node.bends.push(b);
      node.inside.addChild(b.mesh);
      return b.mesh;
    };
    for (const m of MARKERS.slice(0, now.markers)) grow(MARKER, m.x, m.y, MARKER_SCALE);
    if (now.stage !== 'growing' && now.stage !== 'ripe') return;
    node.inside.addChild(this.sheet.sprite('plot_foot'));
    node.plant = grow(now.stage === 'ripe' ? 'ripe' : 'growing', SOIL.x, SOIL.y, 1);
    if (now.stage !== 'ripe') return;
    node.sign = this.sheet.sprite('ripe_sign');
    node.sign.position.set(SIGN.x, SIGN.y);
    node.stars = STARS.map((s) => {
      const star = this.sheet.sprite(s.part);
      star.position.set(s.x, s.y);
      star.scale.set(s.scale);
      return star;
    });
    node.inside.addChild(...node.stars, node.sign);
  }

  /** Test hook: what each plot shows now. */
  shown(): string[] {
    return this.nodes.map((n) => n.key);
  }

  /** Test hook: each plot's glow (whether it has one) and its sign's width in CSS px. */
  ready(zoom: number): { glow: boolean; signCss: number | null }[] {
    const s = this.signSides;
    return this.nodes.map((n) => ({ glow: n.glow.visible, signCss: n.sign ? (s.right - s.left) * n.sign.scale.x * n.root.scale.x * zoom : null }));
  }
}
