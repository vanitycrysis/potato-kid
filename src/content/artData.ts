import type { WeatherData } from '../render/weatherView';
import type { KidId } from './types';
// Types and loaders for ChatGPT/Codex's authored sidecars (ASSETS.md v2,
// ART_AUDIO_PLAN.md). These are art data: Claude only reads them, never edits them.
// `npm run art:export` validates and copies them from art/data to assets/data.

import { mapFarm, wildWithMotion, withMotion } from './artRules';

export type Vec2 = [number, number];
/** Absolute source-canvas box: [left, top, right, bottom] in pixels. */
export type BoundsPx = [number, number, number, number];

export interface Attachment {
  position: Vec2;
  rotationDeg: number;
  scale: Vec2;
}

export interface BodyFrame {
  asset: string;
  boundsPx: BoundsPx;
  attachments: Record<string, Attachment>;
}

export interface Body {
  boundsPx: BoundsPx;
  /**
   * How far left and up a clip or a glance may move this face on this body: [least x, least y]
   * in px. Only where the face sits so close to the outline that an eye would run into it.
   */
  lookMin?: Record<string, Vec2>;
  frames: Record<string, BodyFrame>;
}

export interface Face {
  sourcePivot: Vec2;
  states: Record<string, string>;
}

export interface CostumeComponent {
  asset: string;
  layer: 'back' | 'front';
  attachTo: string;
  sourcePivot: Vec2;
  fitByBody: Record<string, Vec2>;
}

export interface Costume {
  status: string;
  components: CostumeComponent[];
}

export interface ComponentTransform {
  offsetPx?: Vec2;
  rotationDeg?: number;
  scale?: Vec2;
  /**
   * The point on the part's canvas it turns and scales about (motion v1: a wheel spins about
   * its own middle). Absent: the point it attaches to.
   */
  pivotPx?: Vec2;
}

export interface ClipFrame {
  bodyFrame?: string;
  /** A face state name, or "inherit" to keep the current/blink-driven state. */
  faceState?: string;
  /** `scale` (squash and stretch) is about the ground point, like `rotationDeg` (motion v1). */
  rig?: { offsetPx?: Vec2; rotationDeg?: number; scale?: Vec2; opacity?: number };
  attachmentOffsets?: Record<string, Vec2>;
  componentTransforms?: Record<string, ComponentTransform>;
  /** Zero-based frame of the clip's `effect` shown during this entry. */
  effectFrame?: number;
  /** Motion marks drawn with this entry (D-100): z's, dust, sparks. Shown only when zoomed in. */
  marks?: MarkFrame[];
}

/** One motion mark: an `fx_mark_*` drawing centred at `at` on the kid's canvas. */
export interface MarkFrame {
  asset: string;
  at: Vec2;
  rotationDeg?: number;
  scale?: number;
  opacity?: number;
  /** Behind the kid instead of in front of it. */
  behind?: boolean;
  /**
   * An attachment of the kid's body ('head_top', 'hand_right', 'torso', 'face_centre'): `at` is
   * then an offset from it, so the mark sits right on every body shape. Absent: canvas px.
   */
  anchor?: string;
}

export interface Clip {
  fps: number;
  loop: boolean;
  frames: ClipFrame[];
  layerMask?: string[];
  /** Name of the shared effect (in `effects`) this clip drives through `effectFrame`. */
  effect?: string;
  /** Discovery: only on a recipe's first discovery. */
  firstDiscoveryOnly?: boolean;
  /** Baked by motion v1: a wild kid plays it too, on its own body (its rig transform and face). */
  motion?: boolean;
}

/** A transient event effect (spawn, fusion, discovery): shared by every kid type. */
export interface EventEffect {
  canvas: Vec2;
  sourcePivot: Vec2;
  layer: 'behind_kid' | 'above_kid';
  /** Source-px translation from the kid's ground point, before world/appearance scaling. */
  offsetPx: Vec2;
  frames: { asset: string; opacity: number }[];
}

/** The ground shadow drawn under every kid. */
export interface ShadowEffect {
  asset: string;
  canvas: Vec2;
  sourcePivot: Vec2;
  offsetPx: Vec2;
  /** Opacity multiplier while the kid is held. */
  heldOpacity: number;
}

export interface ReducedMotionEntry {
  bodyFrame?: string;
  faceState?: string;
  /** Keep the kid's current pose (effect-only clips such as discovery). */
  kidPose?: 'preserve';
  /** Fade a newborn in over this long instead of playing its clip. */
  opacityTransitionMs?: number;
}

export interface KidRig {
  canvas: Vec2;
  groundAnchor: Vec2;
  worldCanvasSize: number;
  layerOrder: string[];
  appearance: {
    bodyWeights: Record<string, number>;
    faceWeights: Record<string, number>;
    sizes: { scale: number; weight: number }[];
  };
  bodies: Record<string, Body>;
  faces: Record<string, Face>;
  costumes: Record<string, Costume>;
  clips: Record<string, Clip>;
  effects: { shadow: ShadowEffect } & Record<string, EventEffect | ShadowEffect>;
  reducedMotion: Record<string, ReducedMotionEntry>;
  scheduler: {
    blinkDelaySeconds: Vec2;
    stationaryDelaySeconds: Vec2;
    ambientWeights: Record<string, number>;
    seatedHoldSeconds: Vec2;
    sleepHoldSeconds: Vec2;
    /** Highest first: which presentation wins when several apply (e.g. pick-up over spawn). */
    priority: string[];
  };
  /** Each kid's own habit clip, by type (D-099, motion v1). */
  habits?: Record<string, string>;
  /** The margin motion added to every lifetime box, [left, top, right, bottom] source px. */
  marginPx?: [number, number, number, number];
  /** Motion marks show at this camera zoom or closer (D-100). */
  marksMinZoom?: number;
  /** Seconds a fusion's parents stay on screen, coming together (D-101); 0 or absent: they vanish at once. */
  meetSeconds?: number;
}

/** Where a drawing goes: [a, b, c, d, x, y], as in SVG's `matrix()`. */
export type Placed = [number, number, number, number, number, number];
/** A drawing on the ground: which part, where, its colour (null: as drawn) and its opacity. */
export type GroundMark = [number, Placed, string | null, number];
/** [left, top, right, bottom], about a ground point unless it says otherwise. */
export type Sides = [number, number, number, number];

/** Something standing on the map, sorted with the kids by its ground y. */
export interface MapThing {
  kind: string;
  x: number;
  y: number;
  /** What of it is solid, about its ground. */
  solid: Sides[];
  /** Its drawings, back to front: the part, and its matrix about the ground. */
  parts: [number, Placed][];
  /** It grows behind a field's bed: under every kid, and under the bed once there is one. */
  low?: true;
}

/** How kids use a decoration (D-090): its solid ground, its drop target, and its seats. */
export interface MapSeats {
  name: string;
  solid: Sides;
  drop: Sides;
  clip: string;
  seats: Vec2[];
  /** How far below its seat, seen on the map, a kid starts from. */
  up: number;
  /** How far above a seated kid's ground the water comes, where it stands in some. */
  water?: number;
}

/**
 * Applebrook (D-125), compiled from Astra's drawing code by `art/applebrook/compile.py` and
 * `npm run map:build`: its drawings share one sheet (`atlas`), and this says where each one goes.
 */
export interface MapData {
  world: Vec2;
  garden: { x: number; y: number; scale: number };
  fields: { x: number; y: number; scale: number }[];
  plots: { x: number; y: number; scale: number }[];
  decorations: { definition: string; x: number; y: number; scale: number }[];
  /** The middle of the brook, top to bottom, and how far the brook's strip reaches either side. */
  water: Vec2[];
  brookHalf: number;
  shadows: [Placed, number][];
  /** The shadows of what comes or changes while playing, about its own ground point. */
  under: Record<string, [Placed, number][]>;
  flat: GroundMark[];
  /** How many of `flat`, from the first, lie under the brook. */
  sunk: number;
  /** What lies on the water: glints that come and go, and lilies that bob. */
  glints: GroundMark[];
  lilies: GroundMark[];
  objects: MapThing[];
  names: string[];
  /** Each part's place on the sheet [x, y, w, h], its corner about its own origin, and sheet px per unit. */
  /** `alone`: the decorations with a picture of their own (`decor_<id>.png`), framed in it alike. */
  atlas: { size: Vec2; frames: Record<string, [number, number, number, number, number, number, number]>; alone?: Record<string, [number, number, number, number, number, number, number]> };
  /** What each standing part covers: cells of `cell` units from its top left, so many to a row, a bit each. */
  shapes: { cell: number; of: Record<string, [number, string]> };
  play: {
    outlet: Vec2;
    camera: Vec2;
    cottage: Sides;
    /** The ground a field takes, and a plot, about their own ground at scale 1. */
    bay: Sides;
    /** A field's ground with the room its four farming kids need, in world units about its own. */
    farm: Sides;
    tub: Sides;
    seats: Record<string, MapSeats>;
    /** Closed ground, in world units: the wood's edge, the brook, and pockets with no way out. */
    edges: Sides[];
    closed: Sides[];
  };
}

export interface UiData {
  palette?: Record<string, string>;
  [key: string]: unknown;
}

const data = import.meta.glob('../../assets/data/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

function pick<T>(name: string): T | undefined {
  const hit = Object.entries(data).find(([path]) => path.endsWith(`/${name}`));
  return hit?.[1] as T | undefined;
}

/**
 * Codex's activity extension (kid_activity_v1.json, D-089/D-090): more body frames, clips and
 * still frames for the shared rig and for wild kids. Its
 * merge contract: add by key, keep every existing key.
 */
interface ActivityData {
  bodies: Record<string, { frames: Record<string, unknown> }>;
  clips: Record<string, { frames: { rig?: { offsetPx?: Vec2 | string } }[] }>;
  reducedMotion: Record<string, unknown>;
  wild: { clips: Record<string, unknown>; reducedMotion: Record<string, unknown> };
}
const kidActivity = pick<ActivityData>('kid_activity_v1.json');

/** "x y" (as some of the extension writes it) or [x, y]: a vector. */
function vec(v: Vec2 | string | undefined): Vec2 {
  if (typeof v === 'string') {
    const [x, y] = v.trim().split(/\s+/).map(Number);
    return [x ?? 0, y ?? 0];
  }
  return v ?? [0, 0];
}

function withActivity(rig: KidRig | undefined, a: ActivityData | undefined): KidRig | undefined {
  if (!rig || !a) return rig;
  const bodies = Object.fromEntries(Object.entries(rig.bodies).map(([id, b]) => [id, { ...b, frames: { ...(a.bodies[id]?.frames ?? {}), ...b.frames } }])) as KidRig['bodies'];
  const clips = Object.fromEntries(
    Object.entries(a.clips).map(([name, c]) => [name, { ...c, frames: c.frames.map((f) => (f.rig ? { ...f, rig: { ...f.rig, offsetPx: vec(f.rig.offsetPx) } } : f)) }]),
  ) as unknown as KidRig['clips'];
  return { ...rig, bodies, clips: { ...clips, ...rig.clips }, reducedMotion: { ...(a.reducedMotion as KidRig['reducedMotion']), ...rig.reducedMotion } };
}

export const kidRig = withActivity(pick<KidRig>('kid_rig_v2.json'), kidActivity);

/**
 * Claude's motion (kid_motion_v1.json, D-099..D-101; baked by `npm run motion:build` from
 * art/motion): the clips the map plays, at 12 frames a second with squash and stretch, each
 * kid's habit, the fusion's puff, and the margin motion needs around a kid's lifetime box.
 */
export interface MotionData {
  /** Source px added to every lifetime box: [left, top, right, bottom]. */
  marginPx: [number, number, number, number];
  marksMinZoom: number;
  meetSeconds: number;
  ambientWeights: Record<string, number>;
  effects: Record<string, EventEffect>;
  clips: Record<string, Clip>;
  habits: Record<string, string>;
  reducedMotion: Record<string, ReducedMotionEntry>;
}
export const kidMotion = pick<MotionData>('kid_motion_v1.json');

/**
 * The rig the map and the sim use. The DOM portraits (Dex, cards, the new-kid popup) keep
 * `kidRig`: they play Codex's frame-swap clips, which need no scale or marks.
 */
export const mapRig = withMotion(kidRig, kidMotion);

/** One wild clip frame (kid_wild_v1, D-072/D-073): the stand body, bobbed; the face's state. */
export interface WildFrame {
  durationMs: number;
  frame: string;
  offsetPx: Vec2;
  faceState: string;
  opacity: number;
}

/**
 * One drawing of a wild kid. Every wild kid has `stand`; a habit may name others (D-123: Paper
 * Town folds itself up). The face always sits at the type's anchor, unscaled: a frame can only
 * cover it with `front`, drawn over it, or leave it out.
 */
export interface WildBodyFrame {
  asset: string;
  boundsPx: BoundsPx;
  /** Drawn over the face, on the same canvas. */
  front?: string;
  /** False when no face shows in this frame. */
  face?: boolean;
}

/** The body frame a wild kid shows for a clip frame: its own of that name, or its stand. */
export function wildFrameOf(frames: Record<string, WildBodyFrame>, name: string | undefined): WildBodyFrame {
  return (name !== undefined && Object.hasOwn(frames, name) ? frames[name] : undefined) ?? frames.stand!;
}

/** Every drawing a wild kid's frames use. */
export function wildAssets(frames: Record<string, WildBodyFrame>): string[] {
  return Object.values(frames).flatMap(drawingsOf);
}

const drawingsOf = (f: WildBodyFrame) => (f.front ? [f.asset, f.front] : [f.asset]);

/** What a wild kid is always drawn with, its stand, and what only its habit's own frames need. */
export function wildStand(frames: Record<string, WildBodyFrame>): string[] {
  return frames.stand ? drawingsOf(frames.stand) : [];
}
export function wildPoses(frames: Record<string, WildBodyFrame>): string[] {
  const stand = new Set(wildStand(frames));
  return [...new Set(wildAssets(frames))].filter((a) => !stand.has(a));
}

/**
 * Codex's wild kids (kid_wild_v1.json): the ten rares and twenty specials keep only the
 * shared face (D-072, D-073). Each draws one stand body of its own, the face at its anchor,
 * and simple bob clips; its collision box comes from its own lifetime bounds.
 */
export interface WildData {
  canvas: Vec2;
  groundAnchor: Vec2;
  worldCanvasSize: number;
  /**
   * Per clip name: its frames, or a `fallback` clip whose frames it borrows (only the frames:
   * its timing stays the scheduler's, `fallbackTiming`). A clip not listed shows the stand.
   */
  clips: Record<string, { loop: boolean; frames?: WildFrame[]; fallback?: string }>;
  /** Per clip name: the still frame under reduced motion. */
  reducedMotion: Record<string, { frame: string; offsetPx: Vec2; faceState: string; opacity: number }>;
  /** A rare's profile line (§16.2). */
  rareProfiles: Record<string, string>;
  types: Record<
    string,
    {
      name: string;
      collection: 'rare' | 'special';
      frames: Record<string, WildBodyFrame>;
      faceAnchorPx: Vec2;
      faceScale: number;
      /** The box every clip stays inside, in source px: collision, at the saved scale. */
      lifetimeBoundsPx: BoundsPx;
    }
  >;
}
const rawWild = pick<WildData>('kid_wild_v1.json');
/** Wild kids with the activity extension's clips (their own bobs for farming and decorations). */
export const kidWild: WildData | undefined = rawWild && {
  ...rawWild,
  clips: { ...(kidActivity?.wild.clips as WildData['clips']), ...rawWild.clips },
  reducedMotion: { ...(kidActivity?.wild.reducedMotion as WildData['reducedMotion']), ...rawWild.reducedMotion },
};
/** Wild kids as the map and the sim use them: their lifetime boxes grown by the motion margin. */
export const mapWild = wildWithMotion(kidWild, kidMotion);
/** The map (D-125). */
export const mapData = pick<MapData>('applebrook_v1.json');

/** One of the four food fields (GUI_MVP §22.1), about its ground: its bed, pads, crops and target. */
export interface FarmField {
  worldGround: Vec2;
  scale: number;
  /** The bed as drawn: what a tap on the field hits. */
  bed: Sides;
  /** Working kids' feet: rear left, rear right, front left, front right. */
  workerFeetRelative: Vec2[];
  /** Which pad each newcomer takes, in order (indexes into `workerFeetRelative`). */
  workerAdmissionPadOrder: number[];
  /** Where the crops stand. */
  cropGroundsRelative: Vec2[];
  /** The drop target for assigning by drag (§22.4). */
  dragRelative: Sides;
}

export interface FarmData {
  fields: FarmField[];
  findFieldsCentre: Vec2;
}

/** The food fields, as the map places them. */
export const farmData = mapData && mapFarm(mapData);
export const uiData = pick<UiData>('ui_v2.json');

/** What wishing kids say, and a riddle for each recipe by its result (D-130). */
export interface WishWords {
  lines: { food: string[]; seat: Record<string, string[]>; friend: string[]; name: string[]; trail: string[] };
  granted: string[];
  clues: Record<string, string>;
}
export const wishWords = pick<WishWords>('wishes_v1.json');
/** Who calls at the flower arch (D-130): how each stands, and its words. */
export interface VisitorArt {
  name: string;
  /** "the hedgehog". */
  kind: string;
  /** Middle, half width and half depth, about its feet. */
  shadow: [number, number, number, number];
  /** The drawing's sides about its feet: left, top, right, bottom. */
  box: [number, number, number, number];
  /** What sort of business it has. */
  business: 'trade' | 'favour' | 'news';
  gift: string | null;
  lines: Record<'arrival' | 'asking' | 'thanks' | 'leaving', [string, string]>;
}
export const visitorsData = pick<{ faces: 'left' | 'right'; visitors: Record<string, VisitorArt> }>('visitors_v1.json');

/** How the weather looks (D-130). */
export const weatherData = pick<WeatherData>('weather_v1.json');

/** What each kind's friendship gives in words (D-130). A keepsake's `idea` is for its artist, never shown. */
export interface FriendWords {
  kinds: Record<KidId, { line: string; story: string; keepsake: { name: string; idea: string } }>;
}
export const friendWords = pick<FriendWords>('friendship_v1.json');
/** What each kind wrote under its doodle. */
export const doodleWords = pick<{ kinds: Record<KidId, { title: string }> }>('doodles_v1.json');

/** The trail (D-137): its words, and its own sheet of drawings, which `map:build` packs. */
export interface TrailWords {
  name: string;
  friends: Record<KidId, { trick: string; line: string }>;
  /** Each trail's own (D-139). */
  places?: Record<string, { name: string; about: string; twist: string | null }>;
  /** `tells`: where it does two different things; `advice`: what helps against this one, where the shared lines don't fit. */
  foes: Record<string, { name: string; about: string; trick: string; tell: string; tellBack?: string; hint: string; tells?: Partial<Record<ActWord, string>>; advice?: Partial<Record<ActWord, Record<KidId, string>>> }>;
  pairs: Record<'all' | 'big' | 'shield' | 'heal', string>;
  captions: Record<string, string>;
  /** What helps while something gathers itself, by the friend who has it; and against a shell. */
  advice: Record<ActWord, Record<KidId, string>> & { shut: string };
}
type ActWord = 'jump' | 'pour' | 'throw' | 'bounce';
export const trailWords = pick<TrailWords>('trail_v1.json');
/** A trail's name. */
export const placeName = (trail: string): string => trailWords?.places?.[trail]?.name ?? trailWords?.name ?? '';
/** Its drawings: `all` for every trail (marks and tricks), and each trail's own, with a sheet each. */
export const trailSheets = pick<Record<string, MapData['atlas']>>('trail_parts_v1.json');
/** A checked cloth over the ground, drawn by the game (render/cloth.ts); its squares widen from `far` to `near`. */
export interface TrailCloth {
  /** The lines across, from the back edge to the front one, and the x that stays the middle. */
  rows: number[];
  middle: number;
  far: number;
  near: number;
  /** No coloured stripe, one, and where two cross. */
  checks: [string, string, string];
  seam: { soft: string; line: string };
  hem: { band: string; ink: string; threads: string };
  /** A hot square, from its middle outward. */
  hot: [at: string, colour: string][];
}
/** A trail's scenery (D-139): drawings in layers from the back to the front, which repeat after `round` units. */
export interface TrailPlace {
  round: number;
  sky: [at: string, colour: string][];
  ground: string;
  /** What everybody there stands on and floats along with. */
  stand?: string;
  /** Who stands on something of its own there, in the size it is drawn with itself. */
  own?: Record<string, string>;
  /** Where the friends stand here, from the back to the front, if not where they always do. */
  file?: [x: number, y: number][];
  /** It lies under the last layer. */
  cloth?: TrailCloth;
  layers: {
    speed: number;
    bands: { y: number; colour: string; uneven: number }[];
    things: { part: string; x: number; y: number; scale: number; turn: number; spin?: number }[];
  }[];
}
export const trailPlaces = pick<{ places: Record<string, TrailPlace> }>('trail_places_v1.json')?.places ?? {};

/** Generated by art:export (ROSTER-SCALE): cropped exports, [x, y, w, h, canvasW, canvasH]. */
export const trimData = pick<Record<string, [number, number, number, number, number, number]>>('trim.json');
