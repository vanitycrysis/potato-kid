import { Texture, TextureSource } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { kidRig, kidWild, wildPoses, wildStand, type WildData } from '../content/artData';
import { POSE_BYTES, TextureStore, type TextureLoader } from './art';

const rig = kidRig!;
const tex = () => new Texture({ source: new TextureSource({ width: 8, height: 8 }) });

/** A loader whose loads and unloads complete only when the test says so. */
function manualLoader() {
  const log: string[] = [];
  const unloads: (() => void)[] = [];
  let failNext = 0;
  const loader: TextureLoader = {
    load: async (url) => {
      log.push(`load ${url}`);
      if (failNext > 0) {
        failNext--;
        throw new Error('fetch failed');
      }
      return tex();
    },
    unload: (url) =>
      new Promise<void>((resolve) => {
        log.push(`unload-start ${url}`);
        unloads.push(() => {
          log.push(`unload-done ${url}`);
          resolve();
        });
      }),
  };
  return { loader, log, unloads, fail: (n: number) => (failNext = n) };
}

describe('TextureStore (ROSTER-SCALE; Codex review, PR #35)', () => {
  it('a reload waits for the release still unloading the same asset', async () => {
    const m = manualLoader();
    const store = new TextureStore(rig, m.loader, (n) => n);
    await store.ensure('hero');
    store.release('hero');
    const again = store.ensure('hero');
    await Promise.resolve();
    const asset = rig.costumes.hero!.components[0]!.asset;
    // No reload has started while the unload is pending.
    expect(m.log.filter((l) => l === `load ${asset}`)).toHaveLength(1);
    for (const done of m.unloads) done();
    await again;
    const i = m.log.lastIndexOf(`load ${asset}`);
    expect(i).toBeGreaterThan(m.log.indexOf(`unload-done ${asset}`));
    expect(store.ready('hero')).toBe(true);
  });

  it('a failed load is forgotten, so the next attempt retries', async () => {
    const m = manualLoader();
    const store = new TextureStore(rig, m.loader, (n) => n);
    m.fail(1);
    await expect(store.ensure('hero')).rejects.toThrow('fetch failed');
    await Promise.resolve();
    await store.ensure('hero');
    expect(store.ready('hero')).toBe(true);
  });
});

describe('TextureStore releases (Codex review, PR #35 round 2)', () => {
  /** A loader whose loads complete only when released by the test. */
  function gatedLoader(failing: Set<string> = new Set()) {
    const gates: { url: string; open: () => void }[] = [];
    const unloaded: string[] = [];
    const loader: TextureLoader = {
      load: (url) =>
        new Promise<Texture>((resolve, reject) => {
          gates.push({ url, open: () => (failing.has(url) ? reject(new Error('fetch failed')) : resolve(tex())) });
        }),
      unload: async (url) => {
        unloaded.push(url);
      },
    };
    return { loader, gates, unloaded };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('a load that lands after its type was released never repopulates the map', async () => {
    const g = gatedLoader();
    const store = new TextureStore(rig, g.loader, (n) => n);
    const pending = store.ensure('hero');
    await flush();
    store.release('hero');
    for (const gate of g.gates) gate.open();
    await pending;
    await flush();
    expect(store.ready('hero')).toBe(false);
    for (const c of rig.costumes.hero!.components) expect(store.map.has(c.asset)).toBe(false);
    expect(g.unloaded).toEqual(expect.arrayContaining(rig.costumes.hero!.components.map((c) => c.asset)));
  });

  it('a partly failed load still owns what it loaded, so release frees it', async () => {
    const parts = rig.costumes.hero!.components.map((c) => c.asset);
    expect(parts.length).toBeGreaterThan(1);
    const g = gatedLoader(new Set([parts[1]!]));
    const store = new TextureStore(rig, g.loader, (n) => n);
    const pending = store.ensure('hero');
    await flush();
    for (const gate of g.gates) gate.open();
    await expect(pending).rejects.toThrow('fetch failed');
    await flush();
    expect(store.map.has(parts[0]!)).toBe(true);
    expect(store.loadedTypes).toContain('hero');
    store.release('hero');
    expect(store.map.has(parts[0]!)).toBe(false);
    await flush(); // unloads run through the asset's work queue
    expect(g.unloaded).toContain(parts[0]);
  });
});

describe('TextureStore with Pixi-style deduplication (Codex review, PR #35 round 3)', () => {
  it('a reload never shares a source with a released, still-loading generation', async () => {
    // Like Pixi Assets: one load per URL is shared until unloaded; unload destroys it.
    const cache = new Map<string, Promise<Texture>>();
    const gates: (() => void)[] = [];
    const loader: TextureLoader = {
      load: (url) => {
        let p = cache.get(url);
        if (!p) {
          p = new Promise<Texture>((resolve) => gates.push(() => resolve(tex())));
          cache.set(url, p);
        }
        return p;
      },
      unload: async (url) => {
        const p = cache.get(url);
        cache.delete(url);
        if (p) (await p).destroy(true);
      },
    };
    const flush = () => new Promise((r) => setTimeout(r, 0));
    const store = new TextureStore(rig, loader, (n) => n);
    const first = store.ensure('hero');
    await flush();
    store.release('hero'); // last kid consumed while the costume still loads
    const second = store.ensure('hero'); // a respawn asks again before the first load lands
    await flush();
    while (gates.length) {
      gates.shift()!();
      await flush();
    }
    await first.catch(() => {});
    await second;
    await flush();
    expect(store.ready('hero')).toBe(true);
    for (const c of rig.costumes.hero!.components) expect(store.map.get(c.asset)!.source.destroyed).toBe(false);
  });
});

describe('a wild kid’s extra body frames (D-123; Codex review, #162)', () => {
  // Four kids whose poses take 1.25 MiB each (none is in trim.json, so each counts as 256 × 256): two fit.
  const stand = (id: string) => ({ asset: `${id}_stand`, boundsPx: [0, 0, 1, 1] as [number, number, number, number] });
  const wild = {
    ...kidWild!,
    types: Object.fromEntries(['a', 'b', 'c', 'd'].map((id) => [id, { ...kidWild!.types.blimp!, frames: { stand: stand(id), ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`p${n}`, { asset: `${id}_${n}`, boundsPx: [0, 0, 1, 1] }])) } }])),
  } as unknown as WildData;
  const none = new Set<string>();
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const setup = async () => {
    const m = manualLoader();
    const store = new TextureStore(rig, m.loader, (n) => n, wild);
    await Promise.all(['a', 'b', 'c', 'd'].map((t) => store.ensure(t)));
    return { m, store, has: (t: string) => store.map.has(`${t}_1`) && store.map.has(`${t}_5`) };
  };

  it('are not part of what a kid needs to be drawn', async () => {
    const { store, has } = await setup();
    expect(store.ready('a')).toBe(true);
    expect(has('a')).toBe(false);
    store.wantPoses('a', none);
    await settle();
    expect(has('a')).toBe(true);
    expect(store.loadedTypes.sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('stay within their store: the ones wanted longest ago make room', async () => {
    const { store, has } = await setup();
    expect(2 * 5 * 256 * 1024).toBeLessThan(POSE_BYTES);
    expect(3 * 5 * 256 * 1024).toBeGreaterThan(POSE_BYTES);
    store.wantPoses('a', none);
    store.wantPoses('b', none);
    store.wantPoses('a', none); // again: b is the older one now
    store.wantPoses('c', none);
    await settle();
    expect([has('a'), has('b'), has('c')]).toEqual([true, false, true]);
    expect(store.map.has('b_stand')).toBe(true);
  });

  it('are never taken from a kid that is showing them', async () => {
    const { store, has } = await setup();
    store.wantPoses('a', none);
    store.wantPoses('b', none);
    store.wantPoses('c', new Set(['a']));
    await settle();
    expect([has('a'), has('b'), has('c')]).toEqual([true, false, true]);
    // No room at all: nothing is freed for nothing.
    store.wantPoses('d', new Set(['a', 'c']));
    await settle();
    expect([has('a'), has('c'), has('d')]).toEqual([true, true, false]);
  });

  it('go with the kid, come back after an unload, and are tried again after a failure', async () => {
    const { m, store, has } = await setup();
    store.wantPoses('a', none);
    await settle();
    store.release('a');
    expect(store.posedTypes).toEqual([]);
    expect([...store.map.keys()].some((k) => k.startsWith('a_'))).toBe(false);
    store.wantPoses('a', none);
    await settle();
    expect(has('a')).toBe(false); // still unloading
    for (const done of m.unloads) done();
    await settle();
    await settle();
    expect(has('a')).toBe(true);
    m.fail(1);
    store.wantPoses('b', none);
    await settle();
    expect(has('b')).toBe(false);
    store.wantPoses('b', none);
    await settle();
    expect(has('b')).toBe(true);
  });

  it('of the shipped kids: a stand each, and only the habit’s frames apart', () => {
    for (const [id, t] of Object.entries(kidWild!.types)) {
      expect(wildStand(t.frames), id).toEqual([t.frames.stand!.asset]);
      expect(wildPoses(t.frames), id).not.toContain(t.frames.stand!.asset);
    }
  });
});
