// Types and loaders for ChatGPT/Codex's authored sidecars (ASSETS.md v2,
// ART_AUDIO_PLAN.md). These are art data: Claude only reads them, never edits them.
// `npm run art:export` validates and copies them from art/data to assets/data.

import { wildWithMotion, withFarmRelocations, withMotion } from './artRules';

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

export interface MapInstance {
  id: string;
  asset: string;
  worldGround: Vec2;
  sourcePivot: Vec2;
  scale: number;
  rotationDeg: number;
  exclusionRadiusWorld: number;
  drawOrder: number;
  boundsPx: BoundsPx;
}

/** One of Codex's decorations kids can use (D-090, `decorations_v1.json`), about its ground. */
export interface DecorationDef {
  name: string;
  capacity: number;
  footprintRelative: [number, number, number, number];
  collision: { solidRectsRelative: [number, number, number, number][]; ordinaryKidClearance: number; silhouetteBoxRelative: [number, number, number, number] };
  layers: { asset: string; sourcePivot: Vec2; scale: number; rotationDeg: number; drawOrder: number }[];
  slots: { id: string; groundRelative: Vec2; approachGroundRelative: Vec2; dockPathRelative: Vec2[]; drawOrder: number; clip: string }[];
  dropTargetRelative: [number, number, number, number];
}

export interface DecorationData {
  definitions: Record<string, DecorationDef>;
}

/** Where map v5 puts the decorations, and the scenery they replace or clear (D-090). */
export interface MapActivities {
  sceneryOverrideIds: string[];
  instances: { id: string; definition: string; worldGround: Vec2 }[];
}

export interface MapData {
  activityDecorations?: MapActivities;
  worldSize: Vec2;
  tileSize: number;
  groundCells: { col: number; row: number; asset: string }[];
  pathGridOrigin: Vec2;
  pathCells: { col: number; row: number; asset: string; rotationDeg: number }[];
  instances: MapInstance[];
  exclusions: { kidSceneryGapWorld: number };
  camera: { initialCentre: Vec2 };
  garden: { worldGround: Vec2; spawnOutlet: Vec2 };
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
 * still frames for the shared rig and for wild kids, and the effects that go with them. Its
 * merge contract: add by key, keep every existing key.
 */
interface ActivityData {
  bodies: Record<string, { frames: Record<string, unknown> }>;
  clips: Record<string, { frames: { rig?: { offsetPx?: Vec2 | string } }[] }>;
  reducedMotion: Record<string, unknown>;
  effects: Record<string, { asset: string; canvas: Vec2; sourcePivot: Vec2; offsetPx: Vec2; drawLayer: string; onFrames: number[]; opacity: number }>;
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

/** The activity effects (kid_activity_v1): a farming stamp, a splash, on certain clip frames. */
export const activityEffects = kidActivity?.effects ?? {};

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
// The map at half its area (D-076), with its fields (farm_v2) and, from v5, its decorations
// (D-090): the scenery they replace or clear is left out, never drawn twice (Codex's overlay).
const v5 = pick<MapData>('map_garden_v5.json');
const rawMap = v5
  ? { ...v5, instances: v5.instances.filter((i) => !(v5.activityDecorations?.sceneryOverrideIds ?? []).includes(i.id)) }
  : pick<MapData>('map_garden_v4.json');
export const decorationData = pick<DecorationData>('decorations_v1.json');

/** One of Codex's four field sites (farm_v2, GUI_MVP §22.1): the bed, its pads, crops and target. */
export interface FarmField {
  worldGround: Vec2;
  sourcePivot: Vec2;
  scale: number;
  /** The bay the field takes, about its ground: scenery once bought. */
  reserveRelative: [number, number, number, number];
  /** Working kids' feet, about the ground: rear left, rear right, front left, front right. */
  workerFeetRelative: Vec2[];
  /** Which pad each newcomer takes, in order (indexes into `workerFeetRelative`). */
  workerAdmissionPadOrder: number[];
  /** Where the two crop stamps stand, about the ground. */
  cropGroundsRelative: Vec2[];
  /** The drop target for assigning by drag, about the ground (§22.4). */
  dragRelative: [number, number, number, number];
}

/** Codex's food fields (farm_v2): the sites, the scenery they push aside, and how they're drawn. */
export interface FarmData {
  fields: FarmField[];
  sceneryRelocations: { instanceId: string; from: Vec2; to: Vec2 }[];
  findFieldsCentre: Vec2;
  render: {
    fieldAsset: string;
    cropAssets: Record<string, string>;
    cropSourcePivot: Vec2;
    cropScale: number;
  };
}
export const farmData = pick<FarmData>('farm_v2.json');

/** The map as the game has it: Codex's farm relocations applied (GUI_MVP §22.1). */
export const mapData = rawMap && withFarmRelocations(rawMap, farmData);
export const uiData = pick<UiData>('ui_v2.json');

/** Codex's planting tokens (GUI_MVP §15, `gate4_v2.json` → planting). */
export interface PlantingArt {
  gardenId: string;
  plotOffsetsWorld: [number, number][];
  plotCanvasScale: number;
  sourcePivot: [number, number];
  /** The soil and stage art's bounds in source px [left, top, right, bottom] (§15.2). */
  composedSourceBounds: [number, number, number, number];
  /** Soil, always drawn. */
  empty: string;
  /** Growing stages by progress, then the ready sign (`from: 1`). */
  stages: { from: number; to?: number; asset: string }[];
  waitingAsset: string;
  fillingAsset: string;
  filledSlotAsset: string;
  filledSlotSourceCentre: [number, number];
  fillingSlotCentresSource: [number, number][];
}
export const gate4Data = pick<{ planting?: PlantingArt; [key: string]: unknown }>('gate4_v2.json');
/** Generated by art:export (ROSTER-SCALE): cropped exports, [x, y, w, h, canvasW, canvasH]. */
export const trimData = pick<Record<string, [number, number, number, number, number, number]>>('trim.json');
