import type { VisitorOptions } from '../sim/visitors';
import { siteAt } from '../sim/decor';
import type { Ambient, GameOptions, LookTable } from '../sim/game';
import type { Obstacle, Site } from '../sim/world';
import type { BoundsPx, EventEffect, FarmData, FarmField, KidRig, MapData, MotionData, Sides, UiData, WildData } from './artData';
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

const boxOf = ([l, t, r, b]: Sides, x = 0, y = 0, k = 1): Obstacle => ({ box: { minX: x + l * k, minY: y + t * k, maxX: x + r * k, maxY: y + b * k } });

/**
 * What a kid can't stand in on the map (D-125): everything's own footprint, the cottage, the brook
 * and the wood's edge, the pockets with no way out, and the decorations. Bought plots and fields
 * add theirs (`plotGrounds`, `fieldGrounds`).
 */
export function mapObstacles(map: MapData): Obstacle[] {
  return [
    ...map.objects.flatMap((o) => o.solid.map((s) => boxOf(s, o.x, o.y))),
    { ...boxOf(map.play.cottage, map.garden.x, map.garden.y), what: 'door' as const },
    // The first three are the wood round the garden, the rest the brook.
    ...map.play.edges.map((s, i) => ({ ...boxOf(s), what: i < 3 ? ('edge' as const) : ('water' as const) })),
    ...map.play.closed.map((s) => boxOf(s)),
    ...siteObstacles(map),
  ];
}

/** The decorations' own ground; `site` marks whose it is, so a visitor may cross it (D-090). */
export function siteObstacles(map: Pick<MapData, 'decorations' | 'play'>): Obstacle[] {
  return map.decorations.map((d, site) => ({ ...boxOf(map.play.seats[d.definition]!.solid, d.x, d.y), site }));
}

/** What the sim needs of a map: its size, where kids come out, its scenery, grounds and decorations. */
export function mapOptions(map: MapData): MapOptions {
  return {
    bounds: { minX: 0, minY: 0, maxX: map.world[0], maxY: map.world[1] },
    spawnAt: { x: map.play.outlet[0], y: map.play.outlet[1] },
    obstacles: mapObstacles(map),
    fieldBays: fieldGrounds(map),
    plotGrounds: plotGrounds(map),
    sites: mapSites(map),
    decor: {
      shapes: map.play.seats,
      start: map.decorations.map((d) => ({ id: d.definition, x: d.x, y: d.y })),
      reserved: [
        ...fieldGrounds(map).map((o) => ({ ...o, what: 'field' as const })),
        ...plotGrounds(map).map((o) => ({ ...o, what: 'plot' as const })),
        { what: 'door' as const, box: { minX: map.play.outlet[0] - 130, minY: map.play.outlet[1] - 100, maxX: map.play.outlet[0] + 130, maxY: map.play.outlet[1] + 130 } },
      ],
    },
  };
}
export type MapOptions = Required<Pick<GameOptions, 'bounds' | 'spawnAt' | 'obstacles' | 'fieldBays' | 'plotGrounds' | 'sites' | 'decor'>>;

/** Where a visitor stands (D-130): under the flower arch, or near it where the player has put something. */
export const VISITOR_PLACE: VisitorOptions = {
  spots: [{ x: 1360, y: 1690 }, { x: 1360, y: 1775 }, { x: 1220, y: 1775 }, { x: 1500, y: 1775 }, { x: 1360, y: 1620 }],
  solid: [-58, -26, 58, 6],
};

/** Each planting plot's ground, in plot order: scenery once the plot is unlocked. */
export function plotGrounds(map: MapData): Obstacle[] {
  return map.plots.map((p) => boxOf(map.play.tub, p.x, p.y, p.scale));
}

/**
 * Each food field's ground, in field order (GUI_MVP §22.1): scenery once the field is bought. It
 * reaches past the bed, so no kid passing by overlaps one that farms there (D-039).
 */
export function fieldGrounds(map: MapData): Obstacle[] {
  return map.fields.map((f) => boxOf(map.play.farm, f.x, f.y));
}

/** The map's decorations kids can use (D-090), in world coordinates; a save counts them in this order. */
export function mapSites(map: Pick<MapData, 'decorations' | 'play'>): Site[] {
  return map.decorations.map((d) => siteAt(d.definition, map.play.seats[d.definition]!, d));
}

/**
 * The food fields as they are used (GUI_MVP §22): two rows of three crops, as Astra planted them
 * (`harvestRows`), and four pads among them, the front two taken first. A function declaration:
 * artData calls it while this module is still loading.
 */
export function mapFarm(map: MapData): FarmData {
  const [l, t, r, b] = map.play.bay;
  const fields = map.fields.map((f): FarmField => {
    const k = f.scale;
    return {
      worldGround: [f.x, f.y],
      scale: k,
      bed: [l * k, t * k, r * k, b],
      workerFeetRelative: [[-98, -210], [98, -210], [-98, -20], [98, -20]],
      workerAdmissionPadOrder: [2, 3, 0, 1],
      cropGroundsRelative: [[-113, -186], [0, -186], [111, -186], [-130, -88], [-2, -88], [127, -88]].map(([x, y]) => [x! * k, y! * k]),
      dragRelative: [l * k, t * k, r * k, b],
    };
  });
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  return { fields, findFieldsCentre: [mid(map.fields.map((f) => f.x)), mid(map.fields.map((f) => f.y - 118))] };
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
  return problems;
}

/** Palette tokens the engine and `hud.css` read from ui_v2.json (typography is checked too). */
// prettier-ignore
export const UI_PALETTE_KEYS = [
  'world', 'ink', 'muted', 'disabled', 'sceneryInk', 'paper', 'pageTop', 'page', 'pageFoot', 'white', 'chipFoot', 'sage', 'tintYellow', 'tintPink',
  'tintBlue', 'green', 'greenLight', 'greenDark', 'stitch', 'buttonStitch', 'red', 'danger', 'yellow', 'line', 'cardEdge', 'cardShade', 'panelStitch',
  'pageEdge', 'stack1', 'stack2', 'second', 'small', 'secondBase', 'off', 'offBase', 'rail', 'railEdge', 'corner', 'unknown', 'photo', 'photoShade',
  'sun', 'orbit', 'firefly', 'fireflySmall', 'bookmark2', 'bookmark3', 'bookmarkShelf', 'scrim',
] as const;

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
