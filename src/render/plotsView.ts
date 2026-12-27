import { Container, type Sprite } from 'pixi.js';
import type { MapData } from '../content/artData';
import type { Plot } from '../sim/game';
import { LIT } from './washed';
import { breeze, firstMark, GROWTH, HARVEST_SECONDS, MARK_LEAD, MARK_SECONDS, marking, MARKS, twinkle } from './breeze';
import { coverOf, reshape, type Cover } from './scenery';
import { Seedling } from './seedling';
import type { Sheet } from './sheet';

// The plots on the map (D-061, GUI_MVP §15.2), as Applebrook has them (D-125): a tub of raked soil,
// a little sprout for each kid added (D-128), a plant that grows with its seed's progress, and, once ripe, the full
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
/** Where a marker's leaves grow from its stalk. */
const JOINT = -11;
/** The plant's tip in `growing` as it is drawn, for how much of it can hide a face. */
const GROWN_TIP = 84 * 0.69;
/** At far zoom a ready sign is drawn at least this many CSS px across (§27.6). */
export const READY_SIGN_MIN_CSS = 41;
/** The drawn sides of the tub, about its ground at scale 1. */
const TUB: Rect = { left: -166, top: -147, right: 166, bottom: 24 };

export type PlotStage = 'empty' | 'filling' | 'growing' | 'ripe';

/** What a plot shows: its stage, the kids marked in it, and how far its seed has grown (0 to 1). */
export function plotShows(plot: Plot, growSeconds: number): { stage: PlotStage; markers: number; grown: number } {
  const seed = plot.seed;
  if (!seed?.sprout) {
    const markers = Math.min(seed?.planted.length ?? 0, MARKS.length);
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

/** One kid's marker: a sprout in its little pile of earth. */
interface Mark {
  root: Container;
  sprout: Container;
  stalk: Container;
  leaves: Container;
  pair: Sprite[];
  heap: Sprite;
}

/** How grown a plot's plant is to show: its leaves open over the seed's whole time, its flower once it is ripe. */
const target = (now: { stage: PlotStage; grown: number }): number => (now.stage === 'ripe' ? GROWTH.ripe : GROWTH.up + (GROWTH.leaves - GROWTH.up) * now.grown);

interface PlotNode {
  /** The ripe glow, under the kids. */
  glow: Sprite;
  /** The tub and what grows in it, among the kids. */
  root: Container;
  /** All that is in the tub. */
  inside: Container;
  shadow: Container;
  /** The raked soil and the markers in it, until its seed grows. */
  bed: Container;
  marks: Mark[];
  /** How many are in it, and seconds since the last one began to go in. */
  marked: number;
  since: number;
  /** The darker earth about the root. */
  patch: Sprite;
  plant: Seedling | null;
  /** How far the plant shows as grown (`GROWTH`): it catches up with its seed in its own time. */
  grown: number;
  sign: Sprite;
  stars: Sprite[];
  glints: Sprite[];
  /** What was harvested, going. */
  gone: { all: Container; left: number } | null;
  stage: PlotStage | null;
  key: string;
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

  /** One frame of `dt` seconds: `t` seconds of wind (null: still, everything at once), `zoom` CSS px per world unit. */
  update(plots: readonly Plot[], growSeconds: number, zoom: number, t: number | null, dt = 0): void {
    plots.forEach((plot, i) => {
      const place = this.places[i];
      if (!place) return;
      const now = plotShows(plot, growSeconds);
      const node = (this.nodes[i] ??= this.create(place));
      this.change(node, now, t === null);
      node.key = `${now.stage}:${now.markers}`;
      node.sign.scale.set(signScale(this.signSides, place.scale, zoom) / place.scale);
      node.since += dt;
      this.grow(node, now, place, t, dt);
      this.showMarks(node, place, t);
      this.shape(node, place, now.stage);
      if (node.gone) {
        node.gone.left -= dt;
        const left = Math.max(0, node.gone.left / HARVEST_SECONDS);
        node.gone.all.alpha = left * left * (3 - 2 * left);
        if (left <= 0) {
          node.gone.all.destroy({ children: true });
          node.gone = null;
        }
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

  /** What changed since the last frame. A plot seen for the first time is simply as it is; so is every one while `still`. */
  private change(node: PlotNode, now: ReturnType<typeof plotShows>, still: boolean): void {
    const first = node.stage === null;
    const before = node.stage;
    node.stage = now.stage;
    const planted = now.stage === 'growing' || now.stage === 'ripe';
    if (planted) {
      if (!node.plant) {
        node.plant = new Seedling(this.sheet);
        node.plant.root.position.set(SOIL.x, SOIL.y);
        node.inside.addChildAt(node.plant.root, node.inside.getChildIndex(node.patch) + 1);
        node.grown = 0;
      }
      if (first || still || (before === 'growing' && now.stage === 'growing' && now.grown === 0)) node.grown = target(now);
      return;
    }
    if (node.plant) {
      // Harvested: what stood there goes. Cancelled: the same, and its kids are back on the map.
      if (!still) {
        node.gone?.all.destroy({ children: true });
        const all = new Container();
        const rest = [node.patch, node.plant.root, ...node.glints, ...node.stars, node.sign].filter((c) => c.visible && c.alpha > 0);
        for (const c of [node.patch, ...node.glints, ...node.stars, node.sign]) if (!rest.includes(c)) c.destroy();
        all.addChild(...rest);
        node.inside.addChild(all);
        node.gone = { all, left: HARVEST_SECONDS };
        this.furnish(node);
      } else node.plant.root.destroy({ children: true });
      node.plant = null;
      node.grown = 0;
    }
    // Reduced motion, turned on while one was going in: it is in (Codex review, #168).
    if (still) node.since = MARK_SECONDS;
    if (now.markers === node.marked) return;
    // One more goes in, the others stay; fewer, or several at once, are simply there.
    node.since = !first && !still && now.markers === node.marked + 1 ? -MARK_LEAD : MARK_SECONDS;
    node.marked = now.markers;
  }

  /** The plant, the earth about it and what stands by it when it is ripe. */
  private grow(node: PlotNode, now: ReturnType<typeof plotShows>, place: PlotPlace, t: number | null, dt: number): void {
    const planted = node.plant !== null;
    if (planted) {
      const to = target(now);
      node.grown = t === null ? to : Math.min(to, node.grown + dt);
    }
    const g = node.plant?.show(node.grown, t, place.x + 0.37 * place.y);
    node.bed.alpha = g ? 1 - g.soil : 1;
    node.bed.visible = node.bed.alpha > 0;
    node.patch.visible = !!g && g.patch > 0;
    node.patch.scale.set(g?.patch ?? 0);
    node.patch.alpha = g?.soil ?? 0;
    const ripe = now.stage === 'ripe' && g ? g : null;
    node.glow.visible = ripe !== null && ripe.glow > 0;
    node.glow.alpha = ripe?.glow ?? 0;
    node.sign.visible = ripe !== null && ripe.sign > 0;
    node.sign.alpha = ripe?.sign ?? 0;
    node.stars.forEach((s, i) => {
      s.visible = ripe !== null && ripe.stars[i]! > 0;
      s.alpha = ripe?.stars[i] ?? 0;
    });
    node.glints.forEach((s, i) => {
      s.visible = ripe !== null && t !== null && ripe.stars[i]! > 0;
      if (!s.visible) return;
      const at = twinkle(i, t! + place.x * 0.01);
      s.position.set(at.x, at.y);
      s.scale.set(at.size * ripe!.stars[i]!);
    });
  }

  private showMarks(node: PlotNode, place: PlotPlace, t: number | null): void {
    if (!node.bed.visible) return;
    // While its seed starts to grow the markers go with the raked soil, as many as there were.
    while (node.marks.length < node.marked) node.marks.push(this.mark(node, node.marks.length));
    node.marks.forEach((m, i) => {
      m.root.visible = i < node.marked;
      if (!m.root.visible) return;
      const p = marking(i, i === node.marked - 1 ? node.since : MARK_SECONDS);
      const at = MARKS[i]!;
      m.root.position.set(at.x, at.y + (i === 0 ? firstMark(node.marked, node.since) : 0));
      m.root.zIndex = m.root.y;
      m.root.scale.set(p.size);
      m.sprout.position.y = p.y;
      m.sprout.rotation = p.angle;
      m.sprout.scale.set(1, p.near);
      m.stalk.scale.y = p.height;
      m.leaves.scale.x = p.leafWidth;
      m.leaves.rotation = t === null ? 0 : 0.09 * breeze(t - 0.2, place.x + 0.37 * place.y + at.x);
      m.pair.forEach((s, j) => (s.rotation = p.leaves[j]!));
      m.heap.position.y = p.sink;
      m.heap.scale.set(p.heap);
      m.heap.visible = p.heap > 0;
    });
  }

  private mark(node: PlotNode, i: number): Mark {
    const root = new Container({ label: `mark${i}` });
    const sprout = new Container();
    const stalk = new Container();
    const leaves = new Container();
    const pair = [this.sheet.sprite('mark_leaf_1'), this.sheet.sprite('mark_leaf_2')];
    const heap = this.sheet.sprite('mark_heap');
    leaves.position.set(0, JOINT);
    leaves.addChild(...pair);
    stalk.addChild(this.sheet.sprite('mark_stalk'), leaves);
    sprout.addChild(stalk);
    root.addChild(sprout, heap);
    node.bed.addChild(root);
    return { root, sprout, stalk, leaves, pair, heap };
  }

  /** What of a plot can hide a kid now: its plant as grown as it is, and a ripe one's sign, as large as it is drawn. */
  private shape(node: PlotNode, place: PlotPlace, stage: PlotStage): void {
    // One that was harvested or called off still stands there while it fades (Codex review, #168).
    if (node.gone) return;
    const full = node.plant && stage === 'ripe' && node.grown > GROWTH.leaves;
    // By its height: of the full plant, or of the shoot with its first two leaves.
    const k = node.plant ? place.scale * (full ? node.plant.root.scale.x : Math.min(1, node.plant.height / GROWN_TIP)) : 0;
    const sign = node.sign.visible ? node.sign.scale.x * place.scale : 0;
    if (Math.abs(k - node.covered) < 0.02 && (k > 0) === node.covered > 0 && Math.abs(sign - node.signed) < 0.02) return;
    node.covered = k;
    node.signed = sign;
    const at = (x: number, y: number, s: number) => [s, 0, 0, s, x * place.scale, y * place.scale] as [number, number, number, number, number, number];
    const parts = k ? [{ name: full ? 'ripe' : 'growing', at: at(SOIL.x, SOIL.y, k) }] : [];
    if (sign) parts.push({ name: 'ripe_sign', at: at(SIGN.x, SIGN.y, sign) });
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
    const bed = new Container({ sortableChildren: true });
    const raked = this.sheet.sprite('plot_raked');
    raked.zIndex = -1000;
    bed.addChild(raked);
    const inside = new Container();
    inside.addChild(bed);
    root.addChild(this.sheet.sprite('plot'), inside);
    this.kidLayer.addChild(root);
    const cover = coverOf(this.sheet, [inside], p.x, p.y, []);
    this.addCover(cover);
    const node = { glow, shadow, root, inside, bed, marks: [], marked: 0, since: MARK_SECONDS, plant: null, grown: 0, gone: null, stage: null, key: '', cover, covered: 0, signed: 0 } as unknown as PlotNode;
    this.furnish(node);
    return node;
  }

  /** What appears once a seed grows, not there yet: the dark earth, the sign and its stars. */
  private furnish(node: PlotNode): void {
    const put = (part: string, { x, y, scale }: { x: number; y: number; scale: number }) => {
      const s = this.sheet.sprite(part);
      s.position.set(x, y);
      s.scale.set(scale);
      s.visible = false;
      node.inside.addChild(s);
      return s;
    };
    node.patch = put('plot_foot', { ...SOIL, scale: 0 });
    // It opens about its own middle.
    node.patch.anchor.set(0.5);
    node.glints = [0, 1].map(() => put('star_gold', { x: 0, y: 0, scale: 0 }));
    node.stars = STARS.map((s) => put(s.part, s));
    node.sign = put('ripe_sign', { ...SIGN, scale: 1 });
    // They shine, and the sign says something: both keep their colours in any weather.
    for (const s of [...node.glints, ...node.stars, node.sign]) s.label = LIT;
  }

  /** Test hook: what each plot shows now. */
  shown(): string[] {
    return this.nodes.map((n) => n.key);
  }

  /** Test hook: each plot's glow (whether it has one) and its sign's width in CSS px. */
  ready(zoom: number): { glow: boolean; signCss: number | null }[] {
    const s = this.signSides;
    return this.nodes.map((n) => ({ glow: n.glow.visible, signCss: n.sign.visible ? (s.right - s.left) * n.sign.scale.x * n.root.scale.x * zoom : null }));
  }
}
