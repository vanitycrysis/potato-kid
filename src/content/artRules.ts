import { activityEffects } from './artData';
import type { Ambient, LookTable } from '../sim/game';
import type { Obstacle, Site } from '../sim/world';
import type { BoundsPx, DecorationData, EventEffect, FarmData, KidRig, MapData, MapInstance, MotionData, UiData, WildData } from './artData';
import type { KidDef } from './types';

// Pure derivations from ChatGPT/Codex's art data into what the simulation needs.
// No rendering here, so these are unit-tested directly against the shipped sidecars.

/** Source px → world units for a kid of appearance scale 1. */
export function kidScale(rig: KidRig): number {
  return rig.worldCanvasSize / rig.canvas[0];
}

/** A lifetime box grown by the motion margin. A function declaration: artData calls withMotion while this module is still loading. */
function grown(b: BoundsPx, m: MotionData['marginPx']): BoundsPx {
  return [b[0] - m[0], b[1] - m[1], b[2] + m[2], b[3] + m[3]];
}

/**
 * The rig with the motion sidecar laid over it (kid_motion_v1): same-named clips and effects
 * are replaced, each kid type gets its habit, and every body's lifetime box grows by the
 * margin motion needs, so kids in motion still never overlap (D-043).
 */
export function withMotion(rig: KidRig | undefined, m: MotionData | undefined): KidRig | undefined {
  if (!rig || !m) return rig;
  return {
    ...rig,
    bodies: Object.fromEntries(Object.entries(rig.bodies).map(([id, b]) => [id, { ...b, boundsPx: grown(b.boundsPx, m.marginPx) }])),
    clips: { ...rig.clips, ...m.clips },
    effects: { ...rig.effects, ...m.effects },
    reducedMotion: { ...m.reducedMotion, ...rig.reducedMotion },
    scheduler: { ...rig.scheduler, ambientWeights: { ...rig.scheduler.ambientWeights, ...m.ambientWeights } },
    habits: m.habits,
    marginPx: m.marginPx,
    marksMinZoom: m.marksMinZoom,
    meetSeconds: m.meetSeconds,
  };
}

/** Wild kids with their lifetime boxes grown by the same margin. */
export function wildWithMotion(wild: WildData | undefined, m: MotionData | undefined): WildData | undefined {
  if (!wild || !m) return wild;
  return { ...wild, types: Object.fromEntries(Object.entries(wild.types).map(([id, t]) => [id, { ...t, lifetimeBoundsPx: grown(t.lifetimeBoundsPx, m.marginPx) }])) };
}

/** A body's lifetime box (D-043) as world offsets from the ground point. */
export function bodyBox(rig: KidRig, bounds: BoundsPx): { left: number; top: number; right: number; bottom: number } {
  const k = kidScale(rig);
  const [gx, gy] = rig.groundAnchor;
  return { left: (bounds[0] - gx) * k, top: (bounds[1] - gy) * k, right: (bounds[2] - gx) * k, bottom: (bounds[3] - gy) * k };
}

export function lookTable(rig: KidRig, wild?: WildData): LookTable {
  const a = rig.appearance;
  return {
    bodies: Object.entries(a.bodyWeights).map(([id, weight]) => ({ id, weight, box: bodyBox(rig, rig.bodies[id]!.boundsPx) })),
    faces: Object.entries(a.faceWeights).map(([id, weight]) => ({ id, weight })),
    sizes: a.sizes.map((s) => ({ scale: s.scale, weight: s.weight })),
    // A wild kid's box is its type's lifetime bounds, through the same ground anchor and
    // scale as its drawing (kid_wild_v1 renderer.collision).
    ...(wild ? { types: Object.fromEntries(Object.entries(wild.types).map(([id, t]) => [id, wildBox(wild, t.lifetimeBoundsPx)])) } : {}),
  };
}

/** A wild kid's box at scale 1, in world units about its ground point. */
export function wildBox(wild: WildData, bounds: BoundsPx): { left: number; top: number; right: number; bottom: number } {
  const k = wild.worldCanvasSize / wild.canvas[0];
  const [gx, gy] = wild.groundAnchor;
  return { left: (bounds[0] - gx) * k, top: (bounds[1] - gy) * k, right: (bounds[2] - gx) * k, bottom: (bounds[3] - gy) * k };
}

/** Ambient rest timings from the rig's scheduler and its clips' real lengths. */
export function ambientFrom(rig: KidRig, chance: number): Ambient {
  const len = (n: string) => {
    const c = rig.clips[n];
    return c ? c.frames.length / c.fps : 0;
  };
  const w = rig.scheduler.ambientWeights;
  const down = len('sit_down');
  return {
    weights: { look: w.look_around ?? 0, wave: w.wave ?? 0, sit: w.sit_down ?? 0, sleep: w.sleep ?? 0, habit: w.habit ?? 0 },
    habitSeconds: Object.fromEntries(Object.entries(rig.habits ?? {}).map(([type, clip]) => [type, len(clip)])),
    chance,
    stationaryDelay: rig.scheduler.stationaryDelaySeconds,
    lookSeconds: len('look_around'),
    waveSeconds: len('wave'),
    sitSeconds: (hold) => down + hold + down,
    sleepSeconds: (hold) => down + hold + len('wake'),
    seatedHold: rig.scheduler.seatedHoldSeconds,
    sleepHold: rig.scheduler.sleepHoldSeconds,
  };
}

/**
 * Scenery exclusions (map v2): the instance's silhouette box transformed around its
 * pivot, inflated by the kid–scenery gap, plus its ground-reserve circle + gap.
 */
export function obstaclesFrom(map: MapData): Obstacle[] {
  const gap = map.exclusions.kidSceneryGapWorld;
  return map.instances.map((i) => {
    const r = worldBox(i);
    return {
      box: { minX: r.minX - gap, minY: r.minY - gap, maxX: r.maxX + gap, maxY: r.maxY + gap },
      circle: { x: i.worldGround[0], y: i.worldGround[1], r: i.exclusionRadiusWorld + gap },
    };
  });
}

/**
 * The map with Codex's farm relocations applied (GUI_MVP §22.1): scenery that stood on the
 * four field sites moves to free lawn, once, whether or not a field is bought.
 */
export function withFarmRelocations(map: MapData, farm: FarmData | undefined): MapData {
  if (!farm) return map;
  const moved = new Map(farm.sceneryRelocations.map((r) => [r.instanceId, r]));
  return {
    ...map,
    instances: map.instances.map((i) => {
      const r = moved.get(i.id);
      return r && i.worldGround[0] === r.from[0] && i.worldGround[1] === r.from[1] ? { ...i, worldGround: r.to } : i;
    }),
  };
}

/**
 * Each food field's bay, in field order (GUI_MVP §22.1): its reserve about its ground, plus the
 * map's kid-to-scenery gap. A bought field is scenery: kids don't wander, spawn or land in it.
 */
export function fieldBaysFrom(farm: FarmData, map: MapData): Obstacle[] {
  const gap = map.exclusions.kidSceneryGapWorld;
  return farm.fields.map((f) => {
    const [x, y] = f.worldGround;
    const [l, t, r, b] = f.reserveRelative;
    return { box: { minX: x + l - gap, minY: y + t - gap, maxX: x + r + gap, maxY: y + b + gap }, circle: { x, y, r: 0 } };
  });
}

/** World AABB of an instance's boundsPx (1 source px = 1 world unit × scale), rotation included. */
export function worldBox(i: MapInstance): { minX: number; minY: number; maxX: number; maxY: number } {
  const [l, t, r, b] = i.boundsPx;
  const [px, py] = i.sourcePivot;
  const a = (i.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [cx, cy] of [
    [l, t],
    [r, t],
    [l, b],
    [r, b],
  ] as const) {
    const dx = (cx - px) * i.scale;
    const dy = (cy - py) * i.scale;
    xs.push(i.worldGround[0] + dx * cos - dy * sin);
    ys.push(i.worldGround[1] + dx * sin + dy * cos);
  }
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

/**
 * Art coverage (D-036): every roster type must resolve through delivered art. Missing
 * art is an error, never a reason for the engine to draw something itself.
 */
export function rigCoverage(rig: KidRig, kids: KidDef[], delivered: Set<string>, wild?: WildData): string[] {
  const problems: string[] = [];
  const need = (what: string, asset: string | undefined) => {
    if (!asset) problems.push(`${what}: no asset`);
    else if (!delivered.has(asset)) problems.push(`${what}: "${asset}" was not exported`);
  };
  for (const kid of kids) {
    // A wild kid (D-072, D-073) is its own body: its stand frame instead of a costume.
    const own = wild?.types[kid.id];
    if (own) {
      if (!own.frames.stand) problems.push(`wild kid "${kid.id}" has no "stand" frame`);
      for (const [name, f] of Object.entries(own.frames)) {
        need(`wild kid "${kid.id}" frame "${name}"`, f.asset);
        if (f.front !== undefined) need(`wild kid "${kid.id}" frame "${name}" front`, f.front);
      }
      continue;
    }
    // Specials and rares must be drawn wild: no legacy costume stands in (kid_wild_v1 selection).
    if (kid.special || kid.rare) {
      problems.push(`${kid.special ? 'special' : 'rare'} kid "${kid.id}" has no entry in kid_wild_v1.json`);
      continue;
    }
    const costume = rig.costumes[kid.id];
    if (!costume) {
      problems.push(`kid type "${kid.id}" has no costume entry in kid_rig_v2.json`);
      continue;
    }
    for (const c of costume.components) need(`costume "${kid.id}"`, c.asset);
  }
  for (const id of Object.keys(rig.appearance.bodyWeights)) {
    const body = rig.bodies[id];
    if (!body) {
      problems.push(`appearance body "${id}" has no body entry`);
      continue;
    }
    if (!body.frames.stand) problems.push(`body "${id}" has no "stand" frame`);
    for (const [name, f] of Object.entries(body.frames)) need(`body "${id}" frame "${name}"`, f.asset);
  }
  for (const id of Object.keys(rig.appearance.faceWeights)) {
    const face = rig.faces[id];
    if (!face) {
      problems.push(`appearance face "${id}" has no face entry`);
      continue;
    }
    if (!face.states.open) problems.push(`face "${id}" has no "open" state`);
    for (const [s, asset] of Object.entries(face.states)) need(`face "${id}" state "${s}"`, asset);
  }
  // Motion marks and event effects (kid_motion_v1, and the rig's own): every frame's art.
  for (const [name, clip] of Object.entries(rig.clips)) {
    for (const f of clip.frames) for (const m of f.marks ?? []) need(`clip "${name}" mark`, m.asset);
  }
  for (const [name, fx] of Object.entries(rig.effects)) {
    if (name !== 'shadow') for (const f of (fx as EventEffect).frames ?? []) need(`effect "${name}"`, f.asset);
  }
  // The activity extension's effects (kid_activity_v1: the farming stamp, the splash).
  for (const [name, fx] of Object.entries(activityEffects)) need(`activity effect "${name}"`, fx.asset);
  return problems;
}

/** Palette tokens the engine and `hud.css` read from ui_v2.json (typography is checked too). */
export const UI_PALETTE_KEYS = ['world', 'ink', 'sage', 'sceneryInk', 'disabled'] as const;

/**
 * GUI token coverage (D-036): every colour and the type on screen come from Codex's
 * ui_v2.json. A missing token is an error; the engine has no colours or fonts of its own.
 */
export function uiPaletteCoverage(ui: UiData | undefined): string[] {
  if (!ui) return ['ui_v2.json is missing'];
  const problems = UI_PALETTE_KEYS.filter((k) => typeof ui.palette?.[k] !== 'string').map((k) => `ui_v2.json palette has no "${k}"`);
  const type = ui.typography as { family?: unknown; fallback?: unknown } | undefined;
  if (typeof type?.family !== 'string' || typeof type.fallback !== 'string') problems.push('ui_v2.json typography needs "family" and "fallback"');
  return problems;
}

/** The map's decorations kids can use (D-090), in world coordinates, in the map's order. */
export function decorationSites(map: MapData, data: DecorationData | undefined): Site[] {
  if (!data) return [];
  return (map.activityDecorations?.instances ?? []).flatMap((i) => {
    const d = data.definitions[i.definition];
    if (!d) return [];
    const [x, y] = i.worldGround;
    const at = ([dx, dy]: readonly number[]) => ({ x: x + dx!, y: y + dy! });
    const [l, t, r, b] = d.dropTargetRelative;
    return [
      {
        id: i.id,
        name: d.name,
        drop: { minX: x + l, minY: y + t, maxX: x + r, maxY: y + b },
        slots: d.slots.map((s) => ({ id: s.id, ...at(s.groundRelative), approach: at(s.approachGroundRelative), path: s.dockPathRelative.map(at), clip: s.clip })),
      },
    ];
  });
}

/**
 * What ordinary walkers keep clear of at each decoration (D-090): its solid rects and silhouette
 * box, each with its clearance. `site` marks them, so a reserved visitor may cross its own.
 */
export function decorationObstacles(map: MapData, data: DecorationData | undefined): Obstacle[] {
  if (!data) return [];
  return (map.activityDecorations?.instances ?? []).flatMap((i, site) => {
    const d = data.definitions[i.definition];
    if (!d) return [];
    const [x, y] = i.worldGround;
    const gap = d.collision.ordinaryKidClearance;
    return [...d.collision.solidRectsRelative, d.collision.silhouetteBoxRelative].map(([l, t, r, b]) => ({
      box: { minX: x + l - gap, minY: y + t - gap, maxX: x + r + gap, maxY: y + b + gap },
      circle: { x, y, r: 0 },
      site,
    }));
  });
}
