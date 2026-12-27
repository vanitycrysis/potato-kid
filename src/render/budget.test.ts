import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { kidRig, kidWild, trimData, wildAssets, wildPoses, wildStand } from '../content/artData';
import { POSE_BYTES } from './art';
import { BIRD_BYTES } from './birdsView';

// ROSTER-SCALE texture budget (D-137: decoded textures under 72 MiB, D-046: ~500 types).
// Sizes come from the exported PNGs' own headers, so this measures what the game loads.

const MiB = 1024 * 1024;
const BUDGET = 72 * MiB;

function pngs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? pngs(join(dir, e.name)) : e.name.endsWith('.png') ? [join(dir, e.name)] : [],
  );
}

/** Width and height from the PNG IHDR chunk. */
function size(file: string): [number, number] {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

const files = [...pngs('assets/sprites'), ...pngs('assets/maps'), ...pngs('assets/trail')];
/** The map's sheet and the decorations' pictures have their smaller copies too (`art.ts`): a third more. */
const bytes = new Map(files.map((f) => [f.slice(f.replace(/\\/g, '/').lastIndexOf('/') + 1, -4), (([w, h]) => w * h * 4)(size(f)) * (/applebrook_parts|decor_/.test(f) ? 4 / 3 : 1)]));
const rig = kidRig!;
const wild = kidWild!.types;
const total = (assets: string[]) => [...new Set(assets)].reduce((s, a) => s + (bytes.get(a) ?? 0), 0);
/** What a type loads when it first appears, as TextureStore does: a wild kid's stand, else its costume. */
const costumeBytes = (type: string) => total(wild[type] ? wildStand(wild[type].frames) : (rig.costumes[type]?.components ?? []).map((c) => c.asset));
// Loaded with their type or, a costume a wild body replaced, never: not part of what is always there.
const costumeAssets = new Set([...Object.values(rig.costumes).flatMap((c) => c.components.map((x) => x.asset)), ...Object.values(wild).flatMap((t) => wildAssets(t.frames))]);
const types = content.kids.map((k) => k.id);

describe('texture budget (ROSTER-SCALE)', () => {
  it('cropped exports match trim.json exactly', () => {
    for (const [name, [, , w, h]] of Object.entries(trimData ?? {})) {
      const file = files.find((f) => f.replace(/\\/g, '/').endsWith(`/${name}.png`));
      expect(file, name).toBeDefined();
      expect(size(file!), name).toEqual([w, h]);
    }
  });

  it('shared art, the worst-case costumes on a full map with full fields, every decoration that may stand, the robins and the poses’ store fit in 72 MiB, with the trail’s sheet while it is watched', () => {
    // One trail's own drawings at a time, with those of them all (D-139).
    const lanes = [...bytes].filter(([n]) => n.startsWith('trail_') && n !== 'trail_all').map(([, b]) => b);
    const shared = [...bytes].filter(([n]) => !costumeAssets.has(n) && !n.startsWith('decor_') && !(n.startsWith('trail_') && n !== 'trail_all')).reduce((s, [, b]) => s + b, 0) + Math.max(...lanes);
    const b = content.balance;
    const maxCapacity = b.spawn.capacity + b.economy.capacityPerLevel * (b.buildings.capacity.maxLevel - 1);
    // Every kid a different type, and the heaviest types at that: the most a full map can need.
    // Kids in the fields make room on it for others (Codex review, #162); the Garden's kinds stay
    // loaded whether or not one is there; the wild kids' extra frames share one capped store.
    // The friends on the trail are four more kinds (D-137).
    const residents = 4 + maxCapacity + b.farming.maxFields * b.farming.kidsPerField;
    const garden = Object.keys(b.spawnWeights);
    const heaviest = types.filter((t) => !garden.includes(t)).map(costumeBytes).sort((x, y) => y - x).slice(0, residents);
    const worst = [...garden.map(costumeBytes), ...heaviest].reduce((s, x) => s + x, 0);
    // As many decorations as may stand in the garden, each another one, one in the hand, and the few being pictured.
    const decor = [...bytes].filter(([n]) => n.startsWith('decor_')).map(([, b]) => b).sort((x, y) => y - x);
    const standing = decor.slice(0, b.decorations.mostPlaced + 1 + 6).reduce((s, x) => s + x, 0);
    const all = shared + worst + standing + POSE_BYTES + BIRD_BYTES;
    console.info(`shared ${(shared / MiB).toFixed(2)} MiB + ${residents} heaviest costumes and the Garden's ${(worst / MiB).toFixed(2)} MiB + decorations ${(standing / MiB).toFixed(2)} MiB + poses ${(POSE_BYTES / MiB).toFixed(2)} MiB + robins ${(BIRD_BYTES / MiB).toFixed(2)} MiB = ${(all / MiB).toFixed(2)} MiB`);
    expect(all).toBeLessThan(BUDGET);
  });

  it('any two kids’ extra frames fit in their store together', () => {
    const poses = Object.values(wild).map((t) => total(wildPoses(t.frames))).sort((x, y) => y - x);
    expect(poses[0]! + poses[1]!).toBeLessThan(POSE_BYTES);
  });

  it('the average costume leaves room for the full ~500 roster to be loaded lazily', () => {
    // Not all at once: this just checks a costume stays small enough that the per-type
    // loading above, not the roster size, is what bounds memory.
    const mean = types.reduce((s, t) => s + costumeBytes(t), 0) / types.length;
    expect(mean).toBeLessThan(0.25 * MiB);
  });
});
