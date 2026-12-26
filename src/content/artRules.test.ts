import { describe, expect, it } from 'vitest';
import { content } from './index';
import { kidRig, kidWild, mapData, uiData } from './artData';
import { createWorld } from '../sim/world';
import { isFree } from '../sim/space';
import { fieldGrounds, lookTable, bodyBox, mapObstacles, mapOptions, plotGrounds, rigCoverage, uiPaletteCoverage } from './artRules';

// Names of every exported runtime PNG, as the game loads them.
const exported = new Set(
  Object.keys(import.meta.glob('../../assets/{sprites,maps}/**/*.png')).map((p) => p.slice(p.lastIndexOf('/') + 1, -4)),
);

describe('shipped art (D-036 coverage)', () => {
  it('has the rig and map sidecars', () => {
    expect(kidRig).toBeDefined();
    expect(mapData).toBeDefined();
  });

  it('covers every roster type, body and face with exported art', () => {
    expect(rigCoverage(kidRig!, content.kids, exported, kidWild)).toEqual([]);
  });

  it('reports a roster type with no costume, and an asset that was never exported', () => {
    const rig = structuredClone(kidRig!);
    delete rig.costumes.fire;
    rig.faces.classic!.states.open = 'kid_face_missing';
    const problems = rigCoverage(rig, content.kids, exported);
    expect(problems).toContain('kid type "fire" has no costume entry in kid_rig_v2.json');
    expect(problems).toContain('face "classic" state "open": "kid_face_missing" was not exported');
  });
});

describe('derived tables', () => {
  it('turns boundsPx into world box offsets around the ground anchor (D-043)', () => {
    const rig = kidRig!;
    const b = bodyBox(rig, [16, 12, 240, 236]);
    const k = 180 / 256;
    expect(b.left).toBeCloseTo((16 - 128) * k, 9);
    expect(b.top).toBeCloseTo((12 - 224) * k, 9);
    expect(b.right).toBeCloseTo((240 - 128) * k, 9);
    expect(b.bottom).toBeCloseTo((236 - 224) * k, 9);
  });

  it('builds a look table with every appearance body, face and size', () => {
    const t = lookTable(kidRig!);
    expect(t.bodies.map((b) => b.id).sort()).toEqual(Object.keys(kidRig!.appearance.bodyWeights).sort());
    expect(t.faces).toHaveLength(Object.keys(kidRig!.appearance.faceWeights).length);
    expect(t.sizes.map((s) => s.scale)).toEqual(kidRig!.appearance.sizes.map((s) => s.scale));
  });
});

describe('Applebrook as kids walk it (D-125)', () => {
  const map = mapData!;
  /** Every drawing's size, big kids and small, on the map with everything bought. */
  const box = { left: -98, top: -176, right: 98, bottom: 12 };
  const world = createWorld(mapOptions(map).bounds);
  world.obstacles = [...mapObstacles(map), ...fieldGrounds(map), ...plotGrounds(map)];

  it('has its plots, fields, decorations and everything drawn from the one sheet', () => {
    expect(map.plots.length).toBeGreaterThanOrEqual(content.balance.planting.maxPlots);
    expect(map.fields.length).toBeGreaterThanOrEqual(content.balance.farming.maxFields);
    for (const d of map.decorations) for (const part of [d.definition, map.play.seats[d.definition]!.front]) if (part) expect(map.names).toContain(part);
    for (const f of Object.values(map.atlas.frames)) expect(f[0]! + f[2]! <= map.atlas.size[0]! && f[1]! + f[3]! <= map.atlas.size[1]!).toBe(true);
  });

  it('leaves the way out of the Garden open, and the way to every seat', () => {
    const { spawnAt, sites } = mapOptions(map);
    expect(isFree(world, box, spawnAt.x, spawnAt.y)).toBe(true);
    for (const s of sites) for (const q of s.slots) expect(isFree(world, box, q.approach.x, q.approach.y), `${s.id} ${q.id}`).toBe(true);
  });

  it('is one place: a kid can walk from the Garden to every seat', () => {
    const { bounds, spawnAt, sites } = mapOptions(map);
    const step = 32;
    const seen = new Set<string>();
    const queue: [number, number][] = [[Math.round(spawnAt.x / step), Math.round(spawnAt.y / step)]];
    while (queue.length) {
      const [i, j] = queue.pop()!;
      const key = `${i},${j}`;
      if (seen.has(key) || i * step > bounds.maxX || j * step > bounds.maxY || i < 0 || j < 0 || !isFree(world, box, i * step, j * step)) continue;
      seen.add(key);
      queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    const near = (x: number, y: number) => [0, 1].some((a) => [0, 1].some((b) => seen.has(`${Math.floor(x / step) + a},${Math.floor(y / step) + b}`)));
    for (const s of sites) for (const q of s.slots) expect(near(q.approach.x, q.approach.y), `${s.id} ${q.id}`).toBe(true);
  });
});

describe('GUI colours come only from ui_v2.json (D-036)', () => {
  it('the shipped palette covers every token the engine reads', () => {
    expect(uiPaletteCoverage(uiData)).toEqual([]);
  });

  it('reports a missing token or file instead of falling back to an engine colour', () => {
    const palette = { ...uiData!.palette };
    delete palette.world;
    expect(uiPaletteCoverage({ ...uiData!, palette })).toEqual(['ui_v2.json palette has no "world"']);
    expect(uiPaletteCoverage(undefined)).toEqual(['ui_v2.json is missing']);
  });

  it('content data carries no colours of its own', () => {
    // Its id, name and tier, and whether it's a special or a rare (D-063, D-072): nothing to draw with.
    for (const kid of content.kids) for (const key of Object.keys(kid)) expect(['id', 'name', 'tier', 'special', 'rare']).toContain(key);
  });
});
