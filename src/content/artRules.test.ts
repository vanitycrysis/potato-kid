import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { content } from './index';
import { kidRig, kidWild, mapData, uiData, wishWords } from './artData';
import { createWorld } from '../sim/world';
import { intersects, isFree, type Rect, rectAt, standsIn, standsInAny } from '../sim/space';
import { foundOn } from '../ui/catalogue';
import { fieldGrounds, lookTable, bodyBox, mapFarm, mapObstacles, mapOptions, plotGrounds, rigCoverage, uiPaletteCoverage } from './artRules';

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
    for (const d of map.decorations) expect(map.names).toContain(d.definition);
    for (const f of Object.values(map.atlas.frames)) expect(f[0]! + f[2]! <= map.atlas.size[0]! && f[1]! + f[3]! <= map.atlas.size[1]!).toBe(true);
  });

  it('leaves the way out of the Garden open, and the way to every seat', () => {
    const { spawnAt, sites } = mapOptions(map);
    expect(isFree(world, box, spawnAt.x, spawnAt.y)).toBe(true);
    for (const s of sites) for (const q of s.slots) expect(isFree(world, box, q.approach.x, q.approach.y), `${s.id} ${q.id}`).toBe(true);
  });

  it('has nothing on the way from a seat\'s approach to the seat but the decoration itself (Codex review, #165)', () => {
    mapOptions(map).sites.forEach((s, site) => {
      const others = world.obstacles.filter((o) => o.site !== site);
      for (const q of s.slots) {
        for (let i = 1; i < q.path.length; i++) {
          const [a, b] = [q.path[i - 1]!, q.path[i]!];
          const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
          for (let n = 0; n <= steps; n++) {
            const [x, y] = [a.x + ((b.x - a.x) * n) / steps, a.y + ((b.y - a.y) * n) / steps];
            expect(others.filter((o) => standsIn(o, x, y)), `${s.id} ${q.id} at ${x}, ${y}`).toEqual([]);
          }
        }
      }
    });
  });

  it('has a wish\'s words and picture for every decoration a kid can sit on, and a name of its own for each', () => {
    const { seats } = map.play;
    const names = Object.values(seats).map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    const icons = readdirSync('assets/ui');
    for (const [id, s] of Object.entries(seats)) {
      if (!s.seats.length) continue;
      expect(wishWords!.lines.seat[id]?.length, id).toBeGreaterThan(0);
      expect(icons, id).toContain(`icon_${id}.svg`);
    }
  });

  it('has a picture for every decoration, and offers everything that has a price', () => {
    const { seats } = map.play;
    for (const id of Object.keys(seats)) {
      // On the map's sheet, or in a file of its own.
      if (!map.atlas.alone?.[id]) expect(Object.keys(map.atlas.frames), id).toContain(id);
      else expect(existsSync(`assets/maps/decor/decor_${id}.png`), id).toBe(true);
      // Its silhouette: what tells the map that it covers a face (D-045).
      expect(Object.keys(map.shapes.of), id).toContain(id);
    }
    for (const id of Object.keys(content.balance.decorations.shop)) expect(Object.keys(seats), id).toContain(id);
  });

  it('sells what is drawn at a price, but for gifts and what the garden starts with', () => {
    const { shop } = content.balance.decorations;
    const gifts = new Set([...Object.values(content.balance.visitors.guests).map((g) => g.gift), ...foundOn(content.trail).keys()]);
    for (const d of map.decorations) expect(shop[d.definition], d.definition).toBeUndefined();
    for (const id of Object.keys(map.play.seats)) if (!map.decorations.some((d) => d.definition === id) && !id.startsWith('keepsake_') && !gifts.has(id)) expect(shop[id], id).toBeGreaterThan(0);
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

describe('farming kids have their own room (D-039, D-125)', () => {
  const table = lookTable(kidRig!, kidWild);
  const largest = Math.max(...table.sizes.map((q) => q.scale));
  const boxes = [...table.bodies.map((b) => b.box), ...Object.values(table.types ?? {})].map((b) => ({ left: b.left * largest, top: b.top * largest, right: b.right * largest, bottom: b.bottom * largest }));
  const box = { left: Math.min(...boxes.map((b) => b.left)), top: Math.min(...boxes.map((b) => b.top)), right: Math.max(...boxes.map((b) => b.right)), bottom: Math.max(...boxes.map((b) => b.bottom)) };
  const farm = mapFarm(mapData!);

  it('four of the largest kids in one field never overlap', () => {
    for (const f of farm.fields) {
      const kids: Rect[] = f.workerFeetRelative.map(([x, y]) => rectAt(box, x, y));
      for (const [i, a] of kids.entries()) for (const b of kids.slice(i + 1)) expect(intersects(a, b)).toBe(false);
    }
  });

  it('no kid can stand where it would overlap one of them', () => {
    const grounds = fieldGrounds(mapData!);
    for (const f of farm.fields) {
      const [gx, gy] = f.worldGround;
      const kids = f.workerFeetRelative.map(([x, y]) => rectAt(box, gx + x, gy + y));
      for (let y = gy - 640; y <= gy + 400; y += 8) {
        for (let x = gx - 480; x <= gx + 480; x += 8) {
          if (standsInAny(grounds, x, y)) continue;
          expect(kids.some((k) => intersects(k, rectAt(box, x, y))), `(${x - gx}, ${y - gy})`).toBe(false);
        }
      }
    }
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
    for (const kid of content.kids) for (const key of Object.keys(kid)) expect(['id', 'name', 'tier', 'special', 'rare', 'found']).toContain(key);
  });
});
