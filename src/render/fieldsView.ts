import { Container, type Sprite, type Texture } from 'pixi.js';
import type { FarmData, FarmField, KidRig, WildData } from '../content/artData';
import type { Field } from '../sim/game';
import { defaultBox, type Box, type Kid, type Look } from '../sim/world';
import { cropKick, FARM_CRUMBS, FARM_SECONDS, farmCrumb } from './breeze';
import { KidRigView } from './rigView';
import { Bending, coverOf, reshape, type Cover } from './scenery';
import type { Sheet } from './sheet';

// The food fields on the map (D-069, GUI_MVP §22.1), as Applebrook has them (D-125): a bought
// field's bed on the ground, and among the kids its two rows of crops, once it has a food, and its
// kids on their pads, working. Crops are young until somebody tends them. Locked fields don't
// exist on the map. Workers are drawn by the same rig as every kid, pressing the earth down about the
// plants (D-128), which nod after each press; their pads stay put while others come and go.

type Rect = { left: number; top: number; right: number; bottom: number };

/** A field's bed in world units: as drawn (§22.1). */
export function fieldRect(f: FarmField): Rect {
  const [x, y] = f.worldGround;
  const [l, t, r, b] = f.bed;
  return { left: x + l, top: y + t, right: x + r, bottom: y + b };
}

/** A field's drop target for assigning by drag, in world units (§22.4). */
export function fieldDragRect(f: FarmField): Rect {
  const [x, y] = f.worldGround;
  const [l, t, r, b] = f.dragRelative;
  return { left: x + l, top: y + t, right: x + r, bottom: y + b };
}

/**
 * The bought field a tap at world point `p` hits, or null (§22.2): the bed first; only when
 * none is hit, each bed grown to at least `minCss` CSS px per axis at `zoom` (CSS px per world
 * unit), nearest centre winning, then the lower index.
 */
export function fieldAt(farm: FarmData, bought: number, p: { x: number; y: number }, zoom: number, minCss = 44): number | null {
  const rects = farm.fields.slice(0, bought).map(fieldRect);
  const inside = (r: Rect) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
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

/**
 * Pads for a field's kids (§22.1): a kid keeps its pad while it farms; a newcomer takes the
 * first free pad in Codex's admission order (front left, front right, rear left, rear right).
 */
export function assignPads(previous: ReadonlyMap<number, number>, workerIds: readonly number[], order: readonly number[]): Map<number, number> {
  const pads = new Map<number, number>();
  for (const id of workerIds) {
    const pad = previous.get(id);
    if (pad !== undefined) pads.set(id, pad);
  }
  const taken = new Set(pads.values());
  for (const id of workerIds) {
    if (pads.has(id)) continue;
    const pad = order.find((p) => !taken.has(p));
    if (pad === undefined) continue;
    pads.set(id, pad);
    taken.add(pad);
  }
  return pads;
}

/** How large each crop is drawn, by its place in the rows: the near row larger, its middle smaller. */
const CROP_SCALE = [0.96, 0.96 * 0.92, 0.96, 1.05, 1.05 * 0.92, 1.05];
/** Astra's study drew the crumbs this much larger than the map does. */
const CRUMB_SPACE = 0.9;
/** How near a plant is to feel a kid press the earth. */
const PRESS_REACH = 190;
/** The foods that grow as plants, full or young; the others stand still when full. */
const BENDS = new Set(['berries', 'carrot', 'corn']);
/** Corn is tall: the near row would hide the far one, and the far one the smallest kids' mouths. */
const CORN = 0.82;

interface FieldNode {
  bed: Sprite;
  crops: Container[];
  /** What of each crop can reach a worker's face, by its place in the rows. */
  covers: Cover[];
  bends: { bend: Bending; x: number; y: number }[];
  /** The crumbs of earth each worker sends up. */
  crumbs: Map<number, Sprite[]>;
  /** What is planted now: the food, and whether it is still young. */
  planted: string;
  food: string | null;
  pads: Map<number, number>;
  views: Map<number, KidRigView>;
}

/** How far a kid at work may reach to either side of its feet: half way to the next pad, less a hair. */
function roomOf(site: FarmField): number {
  const xs = [...new Set(site.workerFeetRelative.map((p) => p[0]))].sort((a, b) => a - b);
  return Math.min(...xs.slice(1).map((x, i) => x - xs[i]!)) / 2 - 1;
}

export class FieldsView {
  /** The beds, on the ground. */
  readonly root = new Container({ label: 'fieldBeds', eventMode: 'none' });
  private readonly nodes: FieldNode[] = [];
  private clock = 0;

  constructor(
    private readonly farm: FarmData,
    private readonly sheet: Sheet,
    /** The sorted layer kids are in: crops and working kids go there. */
    private readonly kidLayer: Container,
    private readonly rig: KidRig,
    private readonly textures: Map<string, Texture>,
    private readonly reducedMotion: boolean,
    /** Whether a kid type's costume is loaded (and asks for it if not). */
    private readonly ready: (type: string) => boolean,
    /** A kid's box in the current art, by look and type: a farming kid's hit area (its body, not its shadow). */
    private readonly boxOf: (look: Look, type: string) => Box = () => defaultBox(60),
    /** Wild kids' own bodies (kid_wild_v1). */
    private readonly wild?: WildData,
    private readonly addCover: (c: Cover) => void = () => {},
  ) {}

  /** Farming kid `id`'s box on screen (global coordinates), from its look's box at its feet, as far as it leans. */
  private screenBox(id: number, view: KidRigView): { minX: number; minY: number; maxX: number; maxY: number } {
    const w = this.looks.get(id);
    const b = view.bentBox(this.boxOf(w?.look ?? { body: '', face: '', scale: 1 }, w?.type ?? ''));
    const a = this.kidLayer.toGlobal({ x: view.root.x + b.left, y: view.root.y + b.top });
    const c = this.kidLayer.toGlobal({ x: view.root.x + b.right, y: view.root.y + b.bottom });
    return { minX: Math.min(a.x, c.x), minY: Math.min(a.y, c.y), maxX: Math.max(a.x, c.x), maxY: Math.max(a.y, c.y) };
  }

  /** Each farming kid's look and type, for its hit box. */
  private readonly looks = new Map<number, { look: Look; type: string }>();

  /** One frame: `t` seconds of wind, or null to hold the crops still. */
  update(fields: readonly Field[], dt: number, t: number | null, boil: number | null): void {
    this.clock += dt * 1000;
    fields.forEach((field, i) => {
      const site = this.farm.fields[i];
      if (!site) return;
      const node = this.nodes[i] ?? this.create(i, site);
      node.food = field.food;
      const planted = field.food ? `${field.food}${field.workers.length ? '' : ':young'}` : '';
      if (node.planted !== planted) this.plant(node, site, planted);
      // Kids on their pads; a kid whose costume is still loading is drawn once it is ready.
      const ids = field.workers.map((w) => w.id);
      node.pads = assignPads(node.pads, ids, site.workerAdmissionPadOrder);
      for (const [id, view] of node.views) {
        if (ids.includes(id)) continue;
        view.destroy();
        node.views.delete(id);
        for (const s of node.crumbs.get(id) ?? []) s.destroy();
        node.crumbs.delete(id);
      }
      for (const w of field.workers) {
        this.looks.set(w.id, { look: w.look, type: w.type });
        const pad = node.pads.get(w.id);
        if (pad === undefined) continue;
        let view = node.views.get(w.id);
        if (!view) {
          if (!this.ready(w.type)) continue;
          const kid = { ...w, x: 0, y: 0, heading: 0, activity: { kind: 'pause', left: 1e9 }, grace: 0, held: false, box: defaultBox(60) } as Kid;
          view = new KidRigView(kid, this.rig, this.textures, this.reducedMotion, this.wild);
          view.root.eventMode = 'none';
          node.views.set(w.id, view);
          this.kidLayer.addChild(view.root);
        }
        const [fx, fy] = site.workerFeetRelative[pad]!;
        const [x, y] = [site.worldGround[0] + fx, site.worldGround[1] + fy];
        const at = t === null ? null : this.round(w.id);
        view.updateFarming(x, y, at, dt, roomOf(site));
        view.boil(boil);
        if (at !== null) this.throwCrumbs(node, w.id, x, y, at);
        // Reduced motion, turned on while they were in the air (Codex review, #168).
        else for (const c of node.crumbs.get(w.id) ?? []) c.visible = false;
      }
      if (t !== null) for (const c of node.bends) c.bend.update(t, this.pressedBy(node, c));
    });
  }

  /** Test hook: what the kids at work are drawn in. */
  get kidsDrawn(): Container[] {
    return this.nodes.flatMap((n) => [...n.views.values()].map((v) => v.root));
  }

  private create(i: number, site: FarmField): FieldNode {
    const bed = this.sheet.sprite('field');
    bed.position.set(site.worldGround[0], site.worldGround[1]);
    bed.scale.set(site.scale);
    const shadow = this.sheet.shadow('field');
    shadow.position.set(...site.worldGround);
    shadow.scale.set(site.scale);
    // Beds lie flat, so a neighbour's shadow may not fall on one: all shadows first.
    this.root.addChildAt(shadow, 0);
    this.root.addChild(bed);
    const node: FieldNode = { bed, crops: [], covers: [], bends: [], crumbs: new Map(), planted: '', food: null, pads: new Map(), views: new Map() };
    this.nodes[i] = node;
    return node;
  }

  /** Where kid `id` is in its round, each in its own time, so a field's kids never press together. */
  private round(id: number): number {
    return (this.clock / 1000 + (id * 1.301) % FARM_SECONDS) % FARM_SECONDS;
  }

  private throwCrumbs(node: FieldNode, id: number, x: number, y: number, t: number): void {
    let all = node.crumbs.get(id);
    if (!all) {
      all = Array.from({ length: FARM_CRUMBS }, () => this.sheet.sprite('crumb'));
      node.crumbs.set(id, all);
      this.kidLayer.addChild(...all);
    }
    all.forEach((s, i) => {
      const c = farmCrumb(i, t);
      s.visible = c !== null;
      if (!c) return;
      s.position.set(x + c.x * CRUMB_SPACE, y + c.y * CRUMB_SPACE);
      s.scale.set(c.size * CRUMB_SPACE);
      s.zIndex = y + 0.1;
    });
  }

  /** How a plant swings after the kid beside it has pressed the earth, by height, or undefined if nobody is near. */
  private pressedBy(node: FieldNode, plant: { x: number; y: number }): ((u: number) => number) | undefined {
    let near: { id: number; right: boolean } | null = null;
    let nearest = PRESS_REACH;
    for (const [id, view] of node.views) {
      const d = Math.hypot(plant.x - view.root.x, (plant.y - view.root.y) * 1.5);
      if (d < nearest) [nearest, near] = [d, { id, right: plant.x > view.root.x }];
    }
    if (!near) return undefined;
    const { id, right } = near;
    return (u) => cropKick(this.round(id), right, u);
  }

  /** Plants `planted` (a food, `:young` or not) in the field's two rows. */
  private plant(node: FieldNode, site: FarmField, planted: string): void {
    node.planted = planted;
    for (const c of node.crops) c.destroy({ children: true });
    node.crops = [];
    node.bends = [];
    for (const c of node.covers) {
      c.nodes = [];
      c.shapes = [];
    }
    const [food, young] = planted.split(':');
    if (!food) return;
    const part = `crop_${food}${young ? '_young' : ''}`;
    site.cropGroundsRelative.forEach(([dx, dy], i) => {
      const [x, y] = [site.worldGround[0] + dx, site.worldGround[1] + dy];
      const k = CROP_SCALE[i]! * site.scale * (food === 'corn' ? CORN : 1);
      const root = new Container({ eventMode: 'none', zIndex: y });
      root.position.set(x, y);
      root.scale.set(k);
      root.addChild(this.sheet.sprite('crop_foot'));
      if (this.sheet.has(part)) {
        // A bowl or a slice of bread doesn't bend: only what is still leaves does.
        const b = new Bending(this.sheet, [{ name: part, at: [1, 0, 0, 1, 0, 0], ...(young || BENDS.has(food) ? { plant: 'crop', stiff: 0.12 } : {}) }], x, y);
        b.mesh.position.set(0, 3);
        root.addChild(b.mesh);
        if (young || BENDS.has(food)) node.bends.push({ bend: b, x, y });
      }
      this.kidLayer.addChild(root);
      node.crops.push(root);
      const cover = (node.covers[i] ??= this.newCover(x, y));
      cover.nodes = [root];
      if (this.sheet.has(part)) reshape(cover, this.sheet, [{ name: part, at: [k, 0, 0, k, 0, 3 * k] }]);
    });
  }

  /**
   * The farming kid drawn under global point `p`, the frontmost (lowest feet) first, or null:
   * an actual working kid's tap opens its card (GUI_MVP §22.2).
   */
  workerAt(p: { x: number; y: number }): number | null {
    let hit: { id: number; front: number } | null = null;
    for (const n of this.nodes) {
      for (const [id, view] of n.views) {
        const b = this.screenBox(id, view);
        if (p.x < b.minX || p.x > b.maxX || p.y < b.minY || p.y > b.maxY) continue;
        const front = view.root.y;
        if (!hit || front > hit.front || (front === hit.front && id < hit.id)) hit = { id, front };
      }
    }
    return hit?.id ?? null;
  }

  /**
   * Farming kids whose tap targets hold global point `p`: each drawn box grown to at least
   * `minPx` per axis about its centre, nearest centre first, then the lower id (§20.1, §22.2).
   * Only for taps: a farming kid is never dragged.
   */
  workersNear(p: { x: number; y: number }, minPx: number): number[] {
    const hits: { id: number; d: number }[] = [];
    for (const n of this.nodes) {
      for (const [id, view] of n.views) {
        const b = this.screenBox(id, view);
        const cx = (b.minX + b.maxX) / 2;
        const cy = (b.minY + b.maxY) / 2;
        const hw = Math.max(b.maxX - b.minX, minPx) / 2;
        const hh = Math.max(b.maxY - b.minY, minPx) / 2;
        if (Math.abs(p.x - cx) > hw || Math.abs(p.y - cy) > hh) continue;
        hits.push({ id, d: Math.hypot(p.x - cx, p.y - cy) });
      }
    }
    return hits.sort((a, b) => a.d - b.d || a.id - b.id).map((h) => h.id);
  }

  private newCover(x: number, y: number): Cover {
    const c = coverOf(this.sheet, [], x, y, []);
    this.addCover(c);
    return c;
  }

  /** The middle of farming kid `id`'s face about its feet, as it is drawn now, or undefined. */
  faceOf(id: number): { x: number; y: number } | undefined {
    for (const n of this.nodes) {
      const view = n.views.get(id);
      if (view) return view.faceAt;
    }
    return undefined;
  }

  /** A farming kid's feet in world units, or undefined (test hook). */
  feetOf(id: number): { x: number; y: number } | undefined {
    for (const n of this.nodes) {
      const view = n.views.get(id);
      if (view) return { x: view.root.x, y: view.root.y };
    }
    return undefined;
  }

  /** Test hook: what each bought field shows. */
  shown(): { food: string | null; crops: number; kids: { id: number; pad: number }[] }[] {
    return this.nodes.map((n) => ({ food: n.food, crops: n.crops.length, kids: [...n.views.keys()].map((id) => ({ id, pad: n.pads.get(id)! })) }));
  }
}
