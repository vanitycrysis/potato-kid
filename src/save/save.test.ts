import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { mapData } from '../content/artData';
import { mapObstacles, mapOptions, mapSites } from '../content/artRules';
import { Game, type PersistedState } from '../sim/game';
import { isFree } from '../sim/space';
import { SaveManager } from './manager';
import { migrations } from './migrations';
import { decode, encode, SAVE_SCHEMA, validateState } from './record';
import { MemoryStorage, type SaveStorage } from './storage';

const bounds = { minX: 0, minY: 0, maxX: 2160, maxY: 3840 };
const options = { bounds, spawnAt: { x: 1080, y: 600 }, now: 1_000_000 };

function newGame(seed = 5): Game {
  return new Game(structuredClone(content), options, seed);
}

/** Storage that records every write and can be told to fail. */
class TestStorage implements SaveStorage {
  readonly data = new Map<string, string>();
  readonly writes: string[] = [];
  failReads = false;
  failWrites: (key: string) => boolean = () => false;
  inFlight = 0;
  maxInFlight = 0;

  async read(key: string): Promise<string | null> {
    if (this.failReads) throw new Error('read failed');
    return this.data.get(key) ?? null;
  }

  async write(key: string, value: string): Promise<void> {
    this.inFlight++;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    await new Promise((r) => setTimeout(r, 1));
    this.inFlight--;
    if (this.failWrites(key)) throw new Error('write failed');
    this.writes.push(key);
    this.data.set(key, value);
  }
}

const revisionOf = (s: SaveStorage & { data: Map<string, string> }, key: string) => decode(s.data.get(key)!)!.revision;


/** A state's kids moved by (dx, dy): where a map change puts them, beside the moved Garden. */
function shifted<T extends { world: { kids: { x: number; y: number }[] } }>(old: T, dx: number, dy: number): T {
  return { ...old, world: { ...old.world, kids: old.world.kids.map((k) => ({ ...k, x: k.x + dx, y: k.y + dy })) } };
}

/** Schema 10's move (D-076): the Garden from (2160, 3500) on map v3 to (1536, 2348) on v4. */
const v4 = <T extends { world: { kids: { x: number; y: number }[] } }>(old: T): T => shifted(old, -624, -1152);

/** What schema 20 adds (D-130): the seven decorations Applebrook had, as the player's own. */
const firstSeven = { decor: { owned: Object.fromEntries(mapData!.decorations.map((d) => [d.definition, 1])), placed: mapData!.decorations.map((d) => ({ id: d.definition, x: d.x, y: d.y })), recent: [] } };

/** What schemas 17 and 19 to 23 add to an older state: no wishes yet, a stream of their own from its cosmetic one, no friendship, the seven decorations, no sky yet, no visitors, and nobody on the step (D-130). */
const unwished = (old: { cosmeticRngState: number }) => ({
  wishRngState: (old.cosmeticRngState ^ 0xc2b2ae35) >>> 0,
  wishes: { open: [], progress: content.balance.wishes.everySeconds, granted: 0, clues: [] },
  friendship: {},
  ...firstSeven,
  sky: null,
  visitorRngState: (old.cosmeticRngState ^ 0x27d4eb2f) >>> 0,
  visitors: { here: null, wait: content.balance.visitors.firstSeconds, round: [], last: null, read: 0 },
  weatherKids: { waiting: [], tried: {}, day: null },
});

/** A pre-schema-8 state's kids where schemas 8 and 10 put them: beside the twice-moved Garden (D-071, D-076). */
const v3 = <T extends { world: { kids: { x: number; y: number }[] } }>(old: T): T => v4(shifted(old, 1080, 2880));

describe('saving and loading', () => {
  it('a new player starts fresh; a saved game loads back exactly', async () => {
    const storage = new MemoryStorage();
    const first = new SaveManager(storage, content);
    expect(await first.load()).toEqual({ state: null, mode: 'normal', olderSaveLoaded: false });
    const game = newGame();
    for (let i = 0; i < 50; i++) game.step([]);
    await first.save(game.persisted());

    const again = await new SaveManager(storage, content).load();
    expect(again.mode).toBe('normal');
    expect(again.state).toEqual(game.persisted());
  });

  it('restoring keeps every random stream: the game continues exactly as if never saved', () => {
    const a = newGame(9);
    for (let i = 0; i < 30; i++) a.step([]);
    const b = new Game(structuredClone(content), options, 1234, a.persisted());
    for (let i = 0; i < 300; i++) {
      a.step([]);
      b.step([]);
    }
    expect(b.persisted()).toEqual(a.persisted());
  });

  it('alternates slots and keeps revisions increasing', async () => {
    const storage = new TestStorage();
    const m = new SaveManager(storage, content);
    await m.load();
    const g = newGame();
    await m.save(g.persisted());
    await m.save(g.persisted());
    await m.save(g.persisted());
    expect(storage.writes).toEqual(['slotA', 'slotB', 'slotA']);
    expect([revisionOf(storage, 'slotB'), revisionOf(storage, 'slotA')]).toEqual([2, 3]);
  });

  it('serializes writes: two saves never overlap', async () => {
    const storage = new TestStorage();
    const m = new SaveManager(storage, content);
    await m.load();
    const g = newGame();
    await Promise.all([m.save(g.persisted()), m.save(g.persisted()), m.save(g.persisted())]);
    expect(storage.maxInFlight).toBe(1);
  });

  it('writes nothing before loading has resolved', async () => {
    const storage = new TestStorage();
    const m = new SaveManager(storage, content);
    await m.save(newGame().persisted());
    expect(storage.writes).toEqual([]);
  });
});

describe('records', () => {
  it('a tampered or torn record fails its checksum', () => {
    const raw = encode(SAVE_SCHEMA, 1, 1, newGame().persisted());
    expect(decode(raw)).not.toBeNull();
    expect(decode(raw.replace('"materials":0', '"materials":9999'))).toBeNull();
    expect(decode(raw.slice(0, raw.length - 20))).toBeNull();
  });
});

describe('failure paths (plan §4)', () => {
  it('unreadable storage is never treated as empty: play unsaved, write nothing', async () => {
    const storage = new TestStorage();
    storage.data.set('slotA', 'precious');
    storage.failReads = true;
    const m = new SaveManager(storage, content);
    expect(await m.load()).toEqual({ state: null, mode: 'unsaved', olderSaveLoaded: false });
    await m.save(newGame().persisted());
    expect(storage.writes).toEqual([]);
    expect(storage.data.get('slotA')).toBe('precious');
  });

  it('one corrupt slot: loads the other, archives the corrupt bytes, then may reuse that slot', async () => {
    const storage = new TestStorage();
    const g = newGame();
    storage.data.set('slotA', encode(SAVE_SCHEMA, 7, 1, g.persisted()));
    storage.data.set('slotB', 'garbage{');
    const m = new SaveManager(storage, content);
    const r = await m.load();
    expect(r.state).toEqual(g.persisted());
    expect(r.olderSaveLoaded).toBe(true);
    const archived = [...storage.data].filter(([k]) => k.startsWith('archive/B-'));
    expect(archived.map(([, v]) => v)).toEqual(['garbage{']);
    await m.save(g.persisted());
    expect(storage.writes.at(-1)).toBe('slotB'); // archived, so writable; A (in play) untouched
    expect(revisionOf(storage, 'slotA')).toBe(7);
  });

  it('both slots corrupt: both archived, a fresh game, saving works', async () => {
    const storage = new TestStorage();
    storage.data.set('slotA', '{"schema":1}');
    storage.data.set('slotB', 'xx');
    const m = new SaveManager(storage, content);
    expect(await m.load()).toEqual({ state: null, mode: 'normal', olderSaveLoaded: false });
    expect([...storage.data.keys()].filter((k) => k.startsWith('archive/'))).toHaveLength(2);
  });

  it('a failed archive keeps the slot protected; with the other slot in play, nothing is written', async () => {
    const storage = new TestStorage();
    const g = newGame();
    storage.data.set('slotA', encode(SAVE_SCHEMA, 3, 1, g.persisted()));
    storage.data.set('slotB', 'corrupt');
    storage.failWrites = (key) => key.startsWith('archive/');
    const m = new SaveManager(storage, content);
    const r = await m.load();
    expect(r.mode).toBe('unsaved');
    await m.save(g.persisted());
    expect(storage.writes).toEqual([]);
    expect(storage.data.get('slotB')).toBe('corrupt');
  });

  it('an archive that reads back different bytes does not free the slot', async () => {
    const storage = new TestStorage();
    const g = newGame();
    storage.data.set('slotA', encode(SAVE_SCHEMA, 3, 1, g.persisted()));
    storage.data.set('slotB', 'corrupt');
    // The archive write "succeeds", but the stored copy is not the original.
    const read = storage.read.bind(storage);
    storage.read = async (key) => (key.startsWith('archive/') ? 'mangled' : read(key));
    const m = new SaveManager(storage, content);
    expect((await m.load()).mode).toBe('unsaved');
    await m.save(g.persisted());
    expect(storage.data.get('slotB')).toBe('corrupt');
  });

  it('a save from a newer app: read-only, never written', async () => {
    const storage = new TestStorage();
    const g = newGame();
    storage.data.set('slotA', encode(SAVE_SCHEMA, 4, 1, g.persisted()));
    storage.data.set('slotB', encode(99, 5, 2, g.persisted()));
    const m = new SaveManager(storage, content);
    const r = await m.load();
    expect(r.mode).toBe('readOnly');
    await m.save(g.persisted());
    expect(storage.writes).toEqual([]);
  });

  it('a newer app’s save is read-only even if its envelope or checksum differs', async () => {
    const storage = new TestStorage();
    storage.data.set('slotA', JSON.stringify({ schema: 99, revision: 5, savedAt: 1, state: {}, checksum: 'a-new-scheme' }));
    const m = new SaveManager(storage, content);
    expect((await m.load()).mode).toBe('readOnly');
    await m.save(newGame().persisted());
    expect(storage.writes).toEqual([]);
  });

  it('a state that parses but cannot be played is protected, not loaded', async () => {
    const storage = new TestStorage();
    const g = newGame();
    const bad = g.persisted();
    bad.world.nextKidId = 1; // every kid id is now >= nextKidId
    storage.data.set('slotA', encode(SAVE_SCHEMA, 2, 1, bad));
    const m = new SaveManager(storage, content);
    const r = await m.load();
    expect(validateState(bad, content)).not.toEqual([]);
    expect(r.state).toBeNull();
    expect(r.mode).toBe('unsaved');
    await m.save(g.persisted());
    // Its bytes are archived and never overwritten; no slot is written this session.
    expect(storage.data.get('slotA')).toBe(encode(SAVE_SCHEMA, 2, 1, bad));
    expect(storage.writes).toHaveLength(1);
    expect(storage.writes[0]).toMatch(/^archive\/A-r2-/);
  });

  it('a failed write is retried at the next trigger; three in a row raise the banner', async () => {
    const storage = new TestStorage();
    let fail = true;
    storage.failWrites = (key) => key.startsWith('slot') && fail;
    const m = new SaveManager(storage, content);
    await m.load();
    const g = newGame();
    await m.save(g.persisted());
    await m.save(g.persisted());
    expect(m.failing).toBe(false);
    await m.save(g.persisted());
    expect(m.failing).toBe(true);
    fail = false;
    await m.save(g.persisted());
    expect(m.failing).toBe(false);
    // The successful write carries a revision above every failed attempt: none repeat.
    expect(revisionOf(storage, 'slotA')).toBe(4);
  });
});

describe('Codex review, PR #30', () => {
  it('protects an unusable slot even when the other slot loads fine', async () => {
    const storage = new TestStorage();
    const g = newGame();
    const bad = g.persisted();
    bad.world.nextKidId = 1;
    const rawB = encode(SAVE_SCHEMA, 9, 1, bad);
    storage.data.set('slotA', encode(SAVE_SCHEMA, 10, 1, g.persisted()));
    storage.data.set('slotB', rawB);
    const m = new SaveManager(storage, content);
    const r = await m.load();
    expect(r.state).toEqual(g.persisted());
    expect(r.olderSaveLoaded).toBe(false); // the unusable one was the older save
    // B's bytes are archived (and verified) before anything may write to B.
    const archive = storage.writes.findIndex((k) => k.startsWith('archive/B-r9-'));
    expect(archive).toBe(0);
    await m.save(g.persisted());
    expect(storage.writes.indexOf('slotB')).toBeGreaterThan(archive);
    expect([...storage.data.values()]).toContain(rawB);
  });

  it('…and if that archive fails, B is never written', async () => {
    const storage = new TestStorage();
    const g = newGame();
    const bad = g.persisted();
    bad.world.nextKidId = 1;
    const rawB = encode(SAVE_SCHEMA, 9, 1, bad);
    storage.data.set('slotA', encode(SAVE_SCHEMA, 10, 1, g.persisted()));
    storage.data.set('slotB', rawB);
    storage.failWrites = (key) => key.startsWith('archive/');
    const m = new SaveManager(storage, content);
    expect((await m.load()).mode).toBe('unsaved');
    await m.save(g.persisted());
    expect(storage.data.get('slotB')).toBe(rawB);
  });

  it('every resting activity needs its timers', () => {
    const g = newGame();
    const state = g.persisted();
    const kid = state.world.kids[0]!;
    const check = (activity: unknown) => {
      (kid as { activity: unknown }).activity = activity;
      return validateState(state, content).filter((p) => p.includes('activity'));
    };
    expect(check({ kind: 'walk' })).toEqual([]);
    expect(check({ kind: 'pause', left: 1 })).toEqual([]);
    expect(check({ kind: 'pause' })).not.toEqual([]);
    expect(check({ kind: 'wave', left: Number.NaN })).not.toEqual([]);
    expect(check({ kind: 'sit', left: 3 })).not.toEqual([]);
    expect(check({ kind: 'sleep', left: 3, total: 9 })).toEqual([]);
  });

  it('a body or face the current art lacks maps to a valid one on restore; scale must be positive', () => {
    const g = newGame();
    const state = g.persisted();
    state.world.kids[0]!.look = { body: 'retired_body', face: 'retired_face', scale: 1 };
    expect(validateState(state, content)).toEqual([]);
    const restored = new Game(structuredClone(content), options, 1, state);
    const look = restored.state.world.kids[0]!.look;
    expect([look.body, look.face]).toEqual(['default', 'default']);
    state.world.kids[0]!.look = { body: 'default', face: 'default', scale: 0 };
    expect(validateState(state, content)).not.toEqual([]);
  });

  it('a farming kid’s retired body or face maps to a valid one on restore too (Codex review, #90)', () => {
    const g = newGame();
    const state = g.persisted();
    const id = state.world.nextKidId++;
    state.fields = [{ food: 'apple', workers: [{ id, type: 'plain', look: { body: 'retired_body', face: 'retired_face', scale: 1 } }], progress: 0 }];
    expect(validateState(state, content)).toEqual([]);
    const restored = new Game(structuredClone(content), options, 1, state);
    const look = restored.state.fields[0]!.workers[0]!.look;
    expect(look).toEqual({ body: 'default', face: 'default', scale: 1 });
  });
});

describe("Codex's round-3 trace (plan §4)", () => {
  // Schema 2 build. A holds revision 20 whose 1→2 migration fails; B holds revision 19, which migrates.
  const migrations = {
    1: (s: unknown) => {
      if ((s as PersistedState).materials === 666) throw new Error('cannot migrate');
      return s;
    },
  };

  function setup(failArchive: boolean) {
    const storage = new TestStorage();
    const g = newGame();
    const a = { ...g.persisted(), materials: 666 };
    const rawA = encode(1, 20, 1, a);
    storage.data.set('slotA', rawA);
    storage.data.set('slotB', encode(1, 19, 1, g.persisted()));
    if (failArchive) storage.failWrites = (key) => key.startsWith('archive/');
    return { storage, g, rawA };
  }

  it('initial save, periodic save, restart: A stays recoverable and revisions never repeat', async () => {
    const { storage, g, rawA } = setup(false);
    const m = new SaveManager(storage, content, { schema: 2, migrations });
    const r = await m.load();
    expect(r.olderSaveLoaded).toBe(true);
    expect(r.state!.materials).toBe(g.persisted().materials);
    // A's bytes were archived (verified) before anything could target A.
    const archive = [...storage.data].find(([k]) => k.startsWith('archive/A-r20-'));
    expect(archive?.[1]).toBe(rawA);
    expect(storage.writes.indexOf(archive![0])).toBe(0);

    await m.save(g.persisted()); // initial save after load
    await m.save(g.persisted()); // periodic save
    expect(storage.writes.slice(1)).toEqual(['slotA', 'slotB']);
    expect([revisionOf(storage, 'slotA'), revisionOf(storage, 'slotB')]).toEqual([21, 22]);

    const restarted = await new SaveManager(storage, content, { schema: 2, migrations }).load();
    expect(restarted.state).toEqual(g.persisted());
    expect(archive![1]).toBe(rawA);
  });

  it('if A cannot be archived, nothing ever targets A', async () => {
    const { storage, g, rawA } = setup(true);
    const m = new SaveManager(storage, content, { schema: 2, migrations });
    const r = await m.load();
    expect(r.mode).toBe('unsaved');
    await m.save(g.persisted());
    await m.save(g.persisted());
    expect(storage.data.get('slotA')).toBe(rawA);
    expect(storage.writes.filter((k) => k.startsWith('slot'))).toEqual([]);
  });
});

describe('schema 2: the tutorial counter (D-052)', () => {
  /** A schema-1 state: today's state without the fields schemas 2 and 3 added. */
  function schema1(): Omit<PersistedState, 'gardenSpawns' | 'plots'> {
    const rest: Partial<PersistedState> = newGame().persisted();
    delete rest.gardenSpawns;
    delete rest.plots;
    return rest as Omit<PersistedState, 'gardenSpawns' | 'plots'>;
  }

  it('a new game starts at the beginning of the tutorial', () => {
    expect(newGame().persisted().gardenSpawns).toBe(0);
  });

  it('a schema-1 save loads past the tutorial: it was played on the old fast schedule', async () => {
    expect(SAVE_SCHEMA).toBeGreaterThanOrEqual(2);
    const storage = new TestStorage();
    const old = schema1();
    storage.data.set('slotA', encode(1, 4, 1, old as PersistedState));
    const r = await new SaveManager(storage, content).load();
    expect(r.state).toMatchObject({ ...v3(old), ...unwished(old), gardenSpawns: content.balance.spawn.tutorialSpawns, lessons: null });
    // It plays on the slow schedule at once.
    const game = new Game(structuredClone(content), options, 5, r.state!);
    expect(game.interval).toBe(content.balance.spawn.intervalSeconds * content.balance.economy.gardenIntervalFactor ** (game.state.buildings.garden - 1));
  });

  it('a schema-2 save must carry a whole, non-negative count', () => {
    const state = newGame().persisted() as unknown as Record<string, unknown>;
    for (const bad of [undefined, -1, 1.5, Number.NaN, '3']) {
      expect(validateState({ ...state, gardenSpawns: bad }, content)).toContain('gardenSpawns is invalid');
    }
    expect(validateState({ ...state, gardenSpawns: 7 }, content)).toEqual([]);
  });
});

describe('schema 3: plots (D-061)', () => {
  it('a schema-2 save loads with its first plots, empty', async () => {
    expect(SAVE_SCHEMA).toBeGreaterThanOrEqual(3);
    const storage = new TestStorage();
    const old: Partial<PersistedState> = newGame().persisted();
    delete old.plots;
    storage.data.set('slotA', encode(2, 4, 1, old as PersistedState));
    const r = await new SaveManager(storage, content).load();
    // Schema 4 added the variants found, and schema 7 retired them (D-072).
    expect(r.state).toEqual({ ...v3(old as PersistedState), ...unwished(old as PersistedState), plots: Array.from({ length: content.balance.planting.startPlots }, () => ({ seed: null })), lessons: null });
  });

  it('a schema-3 save must carry valid plots (D-061)', () => {
    const fresh = newGame().persisted();
    // Planted kids carry ids no live kid has (D-074), below nextKidId.
    const state = { ...fresh, world: { ...fresh.world, nextKidId: 10_000 } } as unknown as Record<string, unknown>;
    const plan = content.balance.planting;
    let id = 5_000;
    const kid = (type: string, extra: Record<string, unknown> = {}) => ({ id: id++, type, look: { body: 'default', face: 'default', scale: 1 }, ...extra });
    const three = [kid('plain'), kid('fire'), kid('water')];
    const bad: unknown[] = [
      undefined,
      [],
      Array.from({ length: plan.maxPlots + 1 }, () => ({ seed: null })),
      [{}],
      [{ seed: { planted: [], sprout: null, grown: 0 } }],
      [{ seed: { planted: ['plain'], sprout: null, grown: 0 } }], // a bare type, not a snapshot
      [{ seed: { planted: [kid('nobody')], sprout: null, grown: 0 } }],
      [{ seed: { planted: [{ id: id++, type: 'plain' }], sprout: null, grown: 0 } }], // no look
      [{ seed: { planted: [kid('plain', { variant: 'rainbow' })], sprout: null, grown: 0 } }], // variants are retired (D-072)
      [{ seed: { planted: Array.from({ length: plan.maxKids + 1 }, () => kid('plain')), sprout: null, grown: 0 } }],
      [{ seed: { planted: three, sprout: null, grown: 5 } }], // grew before it started
      [{ seed: { planted: [kid('plain')], sprout: { type: 'plain' }, grown: 0 } }], // started with too few
      [{ seed: { planted: three, sprout: { type: 'nobody' }, grown: 0 } }],
      [{ seed: { planted: three, sprout: { type: 'plain', variant: 'rainbow' }, grown: 0 } }],
      [{ seed: { planted: three, sprout: { type: 'plain' }, grown: plan.growSeconds + 1 } }],
      [{ seed: { planted: three, sprout: { type: 'plain' }, grown: Number.NaN } }],
    ];
    for (const plots of bad) expect(validateState({ ...state, plots }, content), JSON.stringify(plots)).not.toEqual([]);
    const good = [
      { seed: null },
      { seed: { planted: [kid('plain')], sprout: null, grown: 0 } },
      { seed: { planted: three, sprout: { type: 'hero' }, grown: plan.growSeconds } },
    ];
    expect(validateState({ ...state, plots: good }, content)).toEqual([]);
  });

  it('a game with planted and growing plots saves and loads back exactly (D-061)', async () => {
    const g = newGame();
    const kids = g.state.world.kids.slice(0, 3);
    g.step([{ type: 'plant', kidIds: kids.map((k) => k.id) }], 0);
    g.step([{ type: 'startGrowing', plot: 0 }], 0);
    g.step([], 7);
    expect(g.state.plots[0]!.seed!.sprout).not.toBeNull();
    const storage = new TestStorage();
    const m = new SaveManager(storage, content);
    await m.load(); // a manager saves only after it has loaded
    await m.save(g.persisted());
    const r = await new SaveManager(storage, content).load();
    expect(r.state).toEqual(g.persisted());
  });

});

describe('schema 7: rare variants retired (D-072)', () => {
  /** A schema-6 state: today's, plus the variant fields D-072 retired. */
  function schema6(): { old: PersistedState & Record<string, unknown>; mini: number; comet: number } {
    const g = newGame();
    const old = g.persisted() as PersistedState & Record<string, unknown>;
    const [mini, comet] = old.world.kids as (PersistedState['world']['kids'][number] & { variant?: string })[];
    mini!.variant = 'mini';
    comet!.variant = 'comet';
    old.discoveredVariants = { [mini!.type]: ['mini'], [comet!.type]: ['comet'] };
    const look = { body: 'default', face: 'default', scale: 1 };
    const next = old.world.nextKidId;
    old.world.nextKidId += 5;
    old.plots = [
      { seed: { planted: [{ id: next, type: 'fire', look: { ...look, scale: 0.72 }, variant: 'mini' }, { id: next + 1, type: 'fire', look, variant: 'prism' }], sprout: null, grown: 0 } },
      { seed: { planted: [0, 1, 2].map((i) => ({ id: next + 2 + i, type: 'plain', look })), sprout: { type: 'hero', variant: 'rainbow' }, grown: 3 } },
    ] as unknown as PersistedState['plots'];
    return { old, mini: mini!.look.scale, comet: comet!.look.scale };
  }

  it('a schema-6 save loads with every variant kid ordinary, a Mini back at its normal size, and no variants found', async () => {
    expect(SAVE_SCHEMA).toBeGreaterThanOrEqual(7);
    const { old, mini, comet } = schema6();
    const storage = new TestStorage();
    storage.data.set('slotA', encode(6, 4, 1, old));
    const r = await new SaveManager(storage, content).load();
    const state = r.state! as PersistedState & Record<string, unknown>;
    expect(state).not.toHaveProperty('discoveredVariants');
    expect(state.world.kids.every((k) => !('variant' in k))).toBe(true);
    expect(state.world.kids[0]!.look.scale).toBeCloseTo(mini / 0.72, 12);
    expect(state.world.kids[1]!.look.scale).toBe(comet);
    expect(state.plots[0]!.seed!.planted).toEqual([
      { id: old.world.nextKidId - 5, type: 'fire', look: { body: 'default', face: 'default', scale: 1 } },
      { id: old.world.nextKidId - 4, type: 'fire', look: { body: 'default', face: 'default', scale: 1 } },
    ]);
    // A seed decided as a variant sprouts its type, ordinary.
    expect(state.plots[1]!.seed!.sprout).toEqual({ type: 'hero' });
    // What the Dex knows of the types themselves stays.
    expect(state.discoveredKids).toEqual(old.discoveredKids);
  });

  it('a schema-7 save keeps its kids where they were beside the Garden, which moved with map v3 (D-071)', async () => {
    expect(SAVE_SCHEMA).toBeGreaterThanOrEqual(8);
    const g = newGame();
    const old = g.persisted();
    old.plots[0]!.seed = { planted: [{ id: old.world.nextKidId, type: 'fire', look: { body: 'default', face: 'default', scale: 1 } }], sprout: null, grown: 0 };
    old.world.nextKidId++;
    const storage = new TestStorage();
    storage.data.set('slotA', encode(7, 4, 1, old));
    const r = await new SaveManager(storage, content).load();
    // The Garden went from (1080, 620) to (2160, 3500), then to (1536, 2348) with map v4 (D-076).
    expect(r.state!.world.kids.map((k) => [k.id, k.x, k.y])).toEqual(old.world.kids.map((k) => [k.id, k.x + 1080 - 624, k.y + 2880 - 1152]));
    // Planted kids have no position; everything else is as it was.
    expect(r.state!.plots).toEqual(old.plots);
    expect({ ...r.state!, world: null, fields: null, pantry: null }).toEqual({ ...old, ...unwished(old), world: null, fields: null, pantry: null, lessons: null });
  });

  it('a schema-8 save loads with no fields and an empty pantry, all else as it was (D-069)', async () => {
    expect(SAVE_SCHEMA).toBeGreaterThanOrEqual(9);
    const old: Partial<PersistedState> = newGame().persisted();
    delete old.fields;
    delete old.pantry;
    const storage = new TestStorage();
    storage.data.set('slotA', encode(8, 4, 1, old as PersistedState));
    const r = await new SaveManager(storage, content).load();
    expect(r.state).toEqual({ ...v4(old as PersistedState), ...unwished(old as PersistedState), fields: [], pantry: {}, lessons: null });
  });

  it('a schema-9 save keeps its kids beside the Garden, which moved with map v4 (D-076); fields and plots as they were', async () => {
    expect(SAVE_SCHEMA).toBeGreaterThanOrEqual(11);
    const g = newGame();
    g.state.materials = 1e6;
    g.step([{ type: 'unlockField' }, { type: 'setFieldFood', field: 0, food: content.balance.feeding.foods[0]!.id }], 0);
    const old = g.persisted();
    const storage = new TestStorage();
    storage.data.set('slotA', encode(9, 4, 1, old));
    const r = await new SaveManager(storage, content).load();
    expect(r.state!.world.kids.map((k) => [k.id, k.x, k.y])).toEqual(old.world.kids.map((k) => [k.id, k.x - 624, k.y - 1152]));
    expect(r.state).toEqual({ ...v4(old), ...unwished(old), lessons: null });
  });

  it('loading puts a kid the smaller map left outside (D-076) back inside, on a free spot', () => {
    const v4Bounds = { minX: 0, minY: 0, maxX: 3072, maxY: 5376 };
    const saved = newGame().persisted();
    // Where a kid far out on the v3 map lands after schema 10's move: past the v4 world's corner.
    const outside = saved.world.kids[0]!;
    outside.x = 3700;
    outside.y = 6100;
    const g = new Game(structuredClone(content), { ...options, bounds: v4Bounds }, 5, saved);
    for (const k of g.state.world.kids) {
      const r = { minX: k.x + k.box.left, maxX: k.x + k.box.right, minY: k.y + k.box.top, maxY: k.y + k.box.bottom };
      expect(r.minX >= 0 && r.minY >= 0 && r.maxX <= 3072 && r.maxY <= 5376, `kid ${k.id} at ${k.x}, ${k.y}`).toBe(true);
    }
    const moved = g.state.world.kids.find((k) => k.id === outside.id)!;
    // The nearest place inside, by the corner it was beyond.
    expect(moved.x).toBeGreaterThan(2500);
    expect(moved.y).toBeGreaterThan(4800);
  });

  it('a schema-3 Mini comes through every step at its normal size', async () => {
    const g = newGame();
    const old = g.persisted() as PersistedState & Record<string, unknown>;
    const kid = old.world.kids[0]! as PersistedState['world']['kids'][number] & { variant?: string };
    kid.variant = 'mini';
    const scale = kid.look.scale;
    const storage = new TestStorage();
    storage.data.set('slotA', encode(3, 4, 1, old));
    const r = await new SaveManager(storage, content).load();
    expect(r.state!.world.kids[0]!.look.scale).toBeCloseTo(scale, 12);
    expect(r.state!.world.kids[0]).not.toHaveProperty('variant');
  });

  it('a schema-7 save may not carry variants, on a kid, a planted kid, a sprout, or as found', () => {
    const state = newGame().persisted() as unknown as { world: { kids: Record<string, unknown>[] } } & Record<string, unknown>;
    expect(validateState(state, content)).toEqual([]);
    const kid = state.world.kids[0]!;
    expect(validateState({ ...state, world: { ...state.world, kids: [{ ...kid, variant: 'rainbow' }, ...state.world.kids.slice(1)] } }, content)).toContain(`kid ${String(kid.id)} variant is retired`);
    expect(validateState({ ...state, discoveredVariants: {} }, content)).toContain('discoveredVariants is retired');
  });
});

describe('schema 5: names and happiness (D-056, D-057)', () => {
  it('a schema-4 save loads as it was', async () => {
    expect(SAVE_SCHEMA).toBeGreaterThanOrEqual(5);
    const old = newGame().persisted();
    const storage = new TestStorage();
    storage.data.set('slotA', encode(4, 4, 1, old));
    const r = await new SaveManager(storage, content).load();
    expect(r.state).toEqual({ ...v3(old), ...unwished(old), lessons: null });
  });

  it('a kid may carry a normalized, allowed name and some happiness; a planted kid whether it was happy', () => {
    const state = newGame().persisted() as unknown as { world: { kids: Record<string, unknown>[] }; plots: unknown[] };
    const kid = state.world.kids[0]!;
    const check = (patch: Record<string, unknown>) => {
      const s = structuredClone(state);
      Object.assign(s.world.kids[0]!, patch);
      return validateState(s, content);
    };
    expect(check({ name: 'Sir Spud', happy: { left: 60, favourite: true } })).toEqual([]);
    // A save checks a name's shape, and only a generous length cap: how a platform counts
    // clusters must never make a good save unreadable (Codex review, FEED-NAME).
    const cap = content.balance.naming.maxLength * 8;
    for (const bad of [{ name: '' }, { name: ' Spud' }, { name: 'Spud🥔' }, { name: 'aㅤb' }, { name: 'x'.repeat(cap + 1) }, { name: 7 }]) expect(check(bad), JSON.stringify(bad)).toContain(`kid ${String(kid.id)} name is invalid`);
    expect(check({ name: 'ൎന'.repeat(13) })).toEqual([]);
    const most = content.balance.feeding.favouriteSeconds;
    for (const bad of [{ left: 0, favourite: true }, { left: most + 1, favourite: false }, { left: 60 }, { left: Number.NaN, favourite: true }]) {
      expect(check({ happy: bad }), JSON.stringify(bad)).toContain(`kid ${String(kid.id)} happy is invalid`);
    }
    const look = { body: 'default', face: 'default', scale: 1 };
    const world = state.world as unknown as { nextKidId: number };
    const id = world.nextKidId++;
    const plots = (happy: unknown) => [{ seed: { planted: [{ id, type: 'plain', look, happy }], sprout: null, grown: 0 } }];
    expect(validateState({ ...state, plots: plots(true) }, content)).toEqual([]);
    expect(validateState({ ...state, plots: plots('yes') }, content)).not.toEqual([]);
  });
});

describe('schema 6: planted kids keep their ids (D-074)', () => {
  it('a schema-5 save gives its planted kids new ids, past every id in use', async () => {
    const g = newGame();
    const old = g.persisted() as PersistedState & Record<string, unknown>;
    const look = { body: 'default', face: 'default', scale: 1 };
    const next = old.world.nextKidId;
    const plain = { type: 'plain', look };
    old.plots = [{ seed: { planted: [plain, { ...plain, happy: true }], sprout: null, grown: 0 } }, { seed: { planted: [plain, plain, plain], sprout: { type: 'fire', variant: null }, grown: 3 } }] as unknown as PersistedState['plots'];
    const storage = new TestStorage();
    storage.data.set('slotA', encode(5, 4, 1, old));
    const r = await new SaveManager(storage, content).load();
    expect(r.state!.plots.flatMap((p) => p.seed?.planted.map((k) => k.id) ?? [])).toEqual([next, next + 1, next + 2, next + 3, next + 4]);
    expect(r.state!.world.nextKidId).toBe(next + 5);
    expect(r.state!.plots[0]!.seed!.planted[1]).toEqual({ id: next + 1, type: 'plain', look, happy: true });
  });

  it('a planted kid needs an id no live or planted kid has, and may carry a name and happiness', () => {
    const fresh = newGame().persisted();
    const live = fresh.world.kids[0]!.id;
    const state = { ...fresh, world: { ...fresh.world, nextKidId: 10_000 } };
    const look = { body: 'default', face: 'default', scale: 1 };
    const plot = (...planted: Record<string, unknown>[]) => [{ seed: { planted: planted.map((k) => ({ type: 'plain', look, ...k })), sprout: null, grown: 0 } }];
    const ok = (plots: unknown) => validateState({ ...state, plots }, content);
    expect(ok(plot({ id: 500 }, { id: 501, name: 'Sir Spud', happy: true, happiness: { left: 60, favourite: false } }))).toEqual([]);
    for (const bad of [
      plot({}), // no id
      plot({ id: -1 }),
      plot({ id: 1.5 }),
      plot({ id: 10_000 }), // not below nextKidId
      plot({ id: live }), // a live kid's
      plot({ id: 500 }, { id: 500 }), // twice
      plot({ id: 500, name: ' Spud' }),
      plot({ id: 500, happy: true, happiness: { left: 0, favourite: true } }),
      plot({ id: 500, happy: true, happiness: { left: content.balance.feeding.favouriteSeconds + 1, favourite: true } }),
      plot({ id: 500, happiness: { left: 60, favourite: true } }), // happiness without having been happy when added
    ]) {
      expect(ok(bad), JSON.stringify(bad)).not.toEqual([]);
    }
    // Two plots can't share an id either.
    expect(ok([...plot({ id: 500 }), ...plot({ id: 500 })])).not.toEqual([]);
  });
});

describe('what the player has yet to see (schema 11, D-087, GUI_MVP §27.5)', () => {
  const T = 1_700_000_000_000;
  const fresh = () => new Game(content, { bounds: { minX: 0, minY: 0, maxX: 2000, maxY: 2000 }, spawnAt: { x: 1000, y: 300 }, now: T }, 1).persisted();

  it('a schema-10 save gets an empty queue: no popups for its history', () => {
    const { presentation: _, ...old } = fresh();
    void _;
    expect(migrations(content)[10]!(old)).toMatchObject({ presentation: { arrivals: [], recaps: [] } });
  });

  it('a queue is saved with the game, and a malformed one is refused', () => {
    const state = fresh();
    state.presentation.arrivals.push({ source: 'plot', type: 'fire', look: { body: 'round', face: 'classic' }, isNew: false, potatokens: 0, line: 3 });
    state.presentation.recaps.push({ seconds: 600, materials: 12.5, potatokens: 0, arrived: 2, newKinds: 1, plotsWaiting: 0, food: {} });
    expect(validateState(state, content)).toEqual([]);
    for (const bad of [
      { arrivals: [{ source: 'moon', type: 'fire', look: { body: 'round', face: 'classic' }, isNew: false, potatokens: 0, line: 0 }], recaps: [] },
      { arrivals: [{ source: 'plot', type: 'nobody', look: { body: 'round', face: 'classic' }, isNew: false, potatokens: 0, line: 0 }], recaps: [] },
      { arrivals: [], recaps: [{ seconds: 'long' }] },
      // A line past its source's ten, and a bad scale (Codex review round 3, #117).
      { arrivals: [{ source: 'plot', type: 'fire', look: { body: 'round', face: 'classic' }, isNew: false, potatokens: 0, line: 10 }], recaps: [] },
      { arrivals: [{ source: 'plot', type: 'fire', look: { body: 'round', face: 'classic', scale: -1 }, isNew: false, potatokens: 0, line: 0 }], recaps: [] },
      undefined,
    ]) {
      expect(validateState({ ...state, presentation: bad } as unknown as PersistedState, content)).toContain('presentation is invalid');
    }
  });
});

describe('schema 15: Accordion Kid leaves the game (D-123)', () => {
  const look = { body: 'round', face: 'wide', scale: 1.1 };
  const others = content.kids.filter((k) => k.special).map((k) => k.id);
  /** A game as schema 14 knew it, with Accordion Kids everywhere one can be. */
  const before = (seed = 1) => {
    const g = newGame();
    const s = g.persisted() as PersistedState & { world: { kids: Record<string, unknown>[] } };
    s.spawnRngState = seed;
    const id = s.world.nextKidId;
    s.world.nextKidId = id + 10;
    const box = structuredClone(s.world.kids[0]!.box);
    const onMap = { x: 600, y: 600, heading: 1, grace: 0, held: false, box, look, type: 'accordion' };
    s.world.kids.push(
      { ...onMap, id, name: 'Squeezy', happy: { left: 60, favourite: true }, activity: { kind: 'habit', left: 2 } } as never,
      { ...onMap, id: id + 1, x: 1400, activity: { kind: 'sit', left: 5, total: 9 } } as never,
    );
    const kept = { look, type: 'accordion' };
    const plain = { look, type: 'plain' };
    s.plots = [
      { seed: { planted: [{ ...kept, id: id + 2, name: 'Wheezy', happy: true, happiness: { left: 30, favourite: false } }], sprout: null, grown: 0 } },
      { seed: { planted: [3, 4, 5].map((n) => ({ ...plain, id: id + n })), sprout: { type: 'accordion' }, grown: 7 } },
    ];
    s.fields = [{ food: 'corn', progress: 0.5, workers: [{ ...kept, id: id + 6, name: 'Reedy' }, { ...plain, id: id + 7 }] }];
    s.discoveredKids = ['plain', 'accordion', 'fire'];
    s.milestonesPaid = 13;
    s.potatokens = 7;
    const arrival = { source: 'plot' as const, type: 'accordion', look, isNew: true, potatokens: 2, line: 1 };
    s.presentation.arrivals = [{ ...arrival, kidId: id + 1 }, arrival] as never;
    return { s: s as PersistedState, id };
  };
  const load = async (state: PersistedState) => {
    const storage = new TestStorage();
    storage.data.set('slotA', encode(14, 4, 1, state));
    return (await new SaveManager(storage, content).load()).state!;
  };

  it('every Accordion Kid becomes another special and stays the same kid otherwise', async () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { s: old, id } = before(seed);
      const now = await load(old);
      expect(now, `seed ${seed}`).not.toBeNull();
      expect(JSON.stringify(now)).not.toContain('accordion');
      const [a, b] = now.world.kids.slice(-2);
      expect(others).toContain(a!.type);
      expect(others).toContain(b!.type);
      const was = old.world.kids.slice(-2);
      // The habit it was in belonged to its old type: it walks on. Nothing else changes.
      expect(a).toEqual({ ...was[0], type: a!.type, activity: { kind: 'walk' } });
      expect(b).toEqual({ ...was[1], type: b!.type });
      const planted = now.plots[0]!.seed!.planted[0]!;
      expect(planted).toEqual({ ...old.plots[0]!.seed!.planted[0], type: planted.type });
      expect(others).toContain(planted.type);
      const sprout = now.plots[1]!.seed!.sprout!.type;
      expect(others).toContain(sprout);
      expect(now.plots[1]!.seed!.grown).toBe(7);
      const farmer = now.fields[0]!.workers[0]!;
      expect(farmer).toEqual({ ...old.fields[0]!.workers[0], type: farmer.type });
      expect(content.personality[farmer.type]!.hatedFood).not.toBe('corn');
      // The Dex: Accordion out, the kids that took its place in; a sprout stays a surprise.
      const owned = new Set([a!.type, b!.type, planted.type, farmer.type]);
      expect(new Set(now.discoveredKids)).toEqual(new Set(['plain', 'fire', ...owned]));
      expect(now.discoveredKids).toHaveLength(2 + owned.size);
      // The popup still to come shows the kid it became.
      const [first, second] = now.presentation.arrivals;
      expect(first).toMatchObject({ kidId: id + 1, type: b!.type, isNew: true, potatokens: 2 });
      expect(owned).toContain(second!.type);
      expect(now).toMatchObject({ milestonesPaid: 13, potatokens: 7, spawnRngState: seed, materials: old.materials });
    }
  });

  it('gives the same save the same kids, and different saves different ones', async () => {
    const types = async (seed: number) => (await load(before(seed).s)).world.kids.at(-2)!.type;
    expect(await types(5)).toBe(await types(5));
    expect(new Set(await Promise.all(Array.from({ length: 60 }, (_, i) => types(i * 7919)))).size).toBeGreaterThan(10);
  });

  it('a popup for a kind already in the Dex is not new', async () => {
    const { s } = before();
    s.discoveredKids = ['accordion', 'plain', ...others];
    const now = await load(s);
    expect(now.presentation.arrivals.map((a) => a.isNew)).toEqual([false, false]);
    expect(now.discoveredKids).toEqual(['plain', ...others]);
  });

  it('a full old Dex is a full new one, and its last milestone is not paid twice', async () => {
    const { s } = before();
    s.discoveredKids = [...content.kids.map((k) => k.id), 'accordion'];
    s.milestonesPaid = content.balance.economy.dexMilestones.length;
    const now = await load(s);
    expect(now.discoveredKids).toHaveLength(content.kids.length);
    const g = new Game(content, options, 1, now);
    expect(g.step([]).some((e) => e.type === 'earned')).toBe(false);
  });

  it('a Dex that lacked only another kid keeps its place; one that lacked only Accordion is complete', async () => {
    const all = content.kids.map((k) => k.id);
    const last = content.balance.economy.dexMilestones.at(-1)!;
    const paid = content.balance.economy.dexMilestones.length - 1;
    // Nobody owns one: nothing takes its place.
    const plain = { ...newGame().persisted(), milestonesPaid: paid, potatokens: 0 };
    const short = await load({ ...plain, discoveredKids: ['accordion', ...all.slice(1)] });
    expect(short.discoveredKids).toEqual(all.slice(1));
    expect(new Game(content, options, 1, short).step([]).some((e) => e.type === 'earned')).toBe(false);
    const done = await load({ ...plain, discoveredKids: all });
    expect(new Game(content, options, 1, done).step([])).toContainEqual({ type: 'earned', potatokens: last.potatokens, reason: 'milestone' });
  });

  it('is gone from the content: never sprouted, not in the Dex, 106 kids to find', () => {
    expect(content.kids.some((k) => k.id === 'accordion')).toBe(false);
    expect(content.kids).toHaveLength(106);
    expect(content.balance.economy.dexMilestones.at(-1)!.kids).toBe(106);
  });
});

describe('schema 16: Applebrook (D-125)', () => {
  const sites = mapSites(mapData!);
  const load = async (state: unknown) => {
    const storage = new TestStorage();
    storage.data.set('slotA', encode(15, 4, 1, state as PersistedState));
    return (await new SaveManager(storage, content).load()).state!;
  };
  const visit = (site: number, slot: string, phase: string, leg: number) => ({ kind: 'visit', site, slot, phase, left: 20, leg });

  it('kids stay where they were beside the Garden; one sitting sits on the same decoration, where it is now', async () => {
    const old = newGame().persisted();
    const base = old.world.kids[0]!;
    const activities = [visit(0, 'left', 'stay', 2), visit(3, 'left', 'stay', 2), visit(3, 'right', 'stay', 2), visit(4, 'right', 'approach', 0), visit(5, 'left', 'leave', 1), { kind: 'sit', left: 5, total: 9 }];
    old.world.kids = activities.map((activity, i) => ({ ...structuredClone(base), id: i + 1, x: 700 + i * 200, y: 3000, activity })) as never;
    old.world.nextKidId = 10;
    const now = await load(old);
    expect(validateState(now, content)).toEqual([]);
    const seat = (site: number, slot: string) => sites[site]!.slots.find((s) => s.id === slot)!;
    const [a, b, ...rest] = now.world.kids;
    expect([a!.x, a!.y, a!.activity]).toEqual([seat(0, 'left').x, seat(0, 'left').y, { ...visit(0, 'left', 'stay', 1) }]);
    expect([b!.x, b!.y, b!.activity]).toEqual([seat(3, 'left').x, seat(3, 'left').y, { ...visit(3, 'left', 'stay', 1) }]);
    // No longer a place, on its way, or leaving: it walks on from where it is.
    expect(rest.slice(0, 3).map((k) => [k.x, k.y, k.activity])).toEqual([2, 3, 4].map((i) => [700 + i * 200, 3000, { kind: 'walk' }]));
    expect(rest[3]).toEqual(old.world.kids[5]);
  });

  it('knows every seat of the shipped map as it is', async () => {
    const old = newGame().persisted();
    const base = old.world.kids[0]!;
    // The swing came with this map: no older save has a kid on it.
    const seats = sites.slice(0, 6).flatMap((s, site) => s.slots.map((q) => ({ site, q })));
    old.world.kids = seats.map(({ site, q }, i) => ({ ...structuredClone(base), id: i + 1, x: 100, y: 100, activity: visit(site, q.id, 'stay', 2) })) as never;
    old.world.nextKidId = 20;
    const now = await load(old);
    expect(now.world.kids.map((k) => [k.x, k.y])).toEqual(seats.map(({ q }) => [q.x, q.y]));
  });

  it('a kid left where a tree now stands is moved to free ground beside it', async () => {
    const old = newGame().persisted();
    const tree = mapObstacles(mapData!).find((o) => o.site === undefined && o.box.minX > 900 && o.box.maxX < 2200 && o.box.minY > 2600)!;
    old.world.kids = [{ ...old.world.kids[0]!, x: (tree.box.minX + tree.box.maxX) / 2, y: (tree.box.minY + tree.box.maxY) / 2, activity: { kind: 'walk' } }];
    const g = new Game(structuredClone(content), { ...options, ...mapOptions(mapData!) }, 5, await load(old));
    const k = g.state.world.kids[0]!;
    expect(isFree(g.state.world, k.box, k.x, k.y, k.id)).toBe(true);
    expect(Math.hypot(k.x - old.world.kids[0]!.x, k.y - old.world.kids[0]!.y)).toBeLessThan(400);
  });
});

describe('schema 17: wishes and clues (D-130)', () => {
  it('a schema-16 save loads with none, all else as it was; the first comes as soon as it plays, if a recipe was found', async () => {
    for (const found of [[], ['fire|water']]) {
      const g = newGame();
      g.state.discoveredRecipes = found;
      const old = g.persisted() as Partial<PersistedState>;
      delete old.wishes;
      delete old.wishRngState;
      delete old.friendship;
      const storage = new TestStorage();
      storage.data.set('slotA', encode(16, 4, 1, old as PersistedState));
      const state = (await new SaveManager(storage, content).load()).state!;
      expect(validateState(state, content)).toEqual([]);
      expect(state).toEqual({ ...old, ...unwished(old as PersistedState) });
      const withWishes = structuredClone(content);
      withWishes.balance.wishes.maxOpen = 3;
      const played = new Game(withWishes, options, 5, state);
      played.step([], 0.1);
      // A wish needs a kid with something to wish for: this map has no decorations.
      played.state.materials = 1000;
      played.step([], 0.1);
      expect(played.state.wishes.open.length > 0).toBe(found.length > 0);
    }
  });
});

describe('schema 18: the lesson about wishes (D-130)', () => {
  it('a schema-17 save loads as it was, and the new lesson is saved like the others', async () => {
    const { friendship: _, visitors, visitorRngState: __, weatherKids, ...old } = newGame().persisted();
    void [_, __];
    const storage = new TestStorage();
    storage.data.set('slotA', encode(17, 4, 1, old as PersistedState));
    const state = (await new SaveManager(storage, content).load()).state!;
    expect(state).toEqual({ ...old, friendship: {}, ...firstSeven, visitors, weatherKids, visitorRngState: (old.cosmeticRngState ^ 0x27d4eb2f) >>> 0 });
    state.lessons = { version: 2, intro: 'completed', introPage: 3, seen: ['garden'], pending: ['wishes'], firstFusion: true };
    expect(validateState(state, content)).toEqual([]);
  });
});

describe('schema 19: friendship (D-130)', () => {
  it('is saved with the game, and a malformed one is refused', () => {
    const state = newGame().persisted();
    state.friendship = { plain: { points: 7, rest: { food: 12.5 } } };
    expect(validateState(state, content)).toEqual([]);
    for (const bad of [undefined, [], { nobody: { points: 1, rest: {} } }, { plain: { points: 1.5, rest: {} } }, { plain: { points: 1 } }, { plain: { points: 1, rest: { food: -1 } } }, { plain: { points: 1, rest: { hug: 1 } } }]) {
      expect(validateState({ ...state, friendship: bad } as unknown as PersistedState, content)).toContain('friendship is invalid');
    }
  });
});

describe('schema 20: decorations (D-130)', () => {
  it('an older save has the seven it had, where they stood, and its kids keep their seats', async () => {
    const g = new Game(structuredClone(content), { ...options, ...mapOptions(mapData!) }, 5);
    const { decor, ...old } = g.persisted();
    expect(decor).toEqual(firstSeven.decor);
    const seats = mapSites(mapData!).flatMap((s, site) => s.slots.map((q) => ({ site, q })));
    const base = old.world.kids[0]!;
    old.world.kids = seats.map(({ site, q }, i) => ({ ...structuredClone(base), id: i + 1, x: q.x, y: q.y, activity: { kind: 'visit', site, slot: q.id, phase: 'stay', left: 9, leg: 1 } }));
    old.world.nextKidId = 20;
    const storage = new TestStorage();
    storage.data.set('slotA', encode(19, 4, 1, old as PersistedState));
    const state = (await new SaveManager(storage, content).load()).state!;
    expect(state.decor).toEqual(firstSeven.decor);
    const now = new Game(structuredClone(content), { ...options, ...mapOptions(mapData!) }, 5, state);
    expect(now.sites).toEqual(mapSites(mapData!));
    expect(now.state.world.kids.map((k) => [k.x, k.y])).toEqual(seats.map(({ q }) => [q.x, q.y]));
  });

  it('refuses a malformed garden', () => {
    const state = newGame().persisted();
    const at = { id: 'bench', x: 1, y: 2 };
    expect(validateState({ ...state, decor: { owned: { bench: 1 }, placed: [null, at], recent: ['bench'] } }, content)).toEqual([]);
    const recent: string[] = [];
    for (const bad of [undefined, null, [], { owned: {}, placed: [at], recent }, { owned: { bench: 1 }, placed: [at, at], recent }, { owned: { bench: 1.5 }, placed: [], recent }, { owned: { bench: 1 }, placed: [{ id: 'bench', x: 1 }], recent }, { owned: [], placed: [], recent }, { owned: { bench: 1 }, recent }, { owned: {}, placed: [] }, { owned: {}, placed: [], recent: [3] }]) {
      expect(validateState({ ...state, decor: bad } as unknown as PersistedState, content), JSON.stringify(bad)).toContain('decor is invalid');
    }
  });
});

describe('schema 21: the weather (D-130)', () => {
  it('an older save has no sky until the game opens, and a malformed one is refused', async () => {
    const { sky, ...old } = newGame().persisted();
    expect(sky).toBeNull();
    const storage = new TestStorage();
    storage.data.set('slotA', encode(20, 4, 1, old as PersistedState));
    const state = (await new SaveManager(storage, content).load()).state!;
    expect(state.sky).toBeNull();
    expect(validateState({ ...state, sky: { seed: 4_294_967_295, offset: -18_000_000 } }, content)).toEqual([]);
    for (const bad of [undefined, 3, {}, { seed: 1 }, { seed: -1, offset: 0 }, { seed: 1, offset: null }]) {
      expect(validateState({ ...state, sky: bad } as unknown as PersistedState, content), JSON.stringify(bad)).toContain('sky is invalid');
    }
  });
});

describe('schema 22: visitors (D-130)', () => {
  it('an older save has none yet, and a malformed one is refused', async () => {
    const { visitors, visitorRngState, ...old } = newGame().persisted();
    expect(visitors.here).toBeNull();
    expect(visitorRngState).toBeGreaterThanOrEqual(0);
    const storage = new TestStorage();
    storage.data.set('slotA', encode(21, 4, 1, old as PersistedState));
    const state = (await new SaveManager(storage, content).load()).state!;
    expect(state.visitors).toEqual({ here: null, wait: content.balance.visitors.firstSeconds, round: [], last: null, read: 0 });
    const here = { who: 'pip', asked: false, price: 2, spot: 0, lines: 3, left: null };
    expect(validateState({ ...state, visitors: { ...state.visitors, here } }, content)).toEqual([]);
    for (const bad of [undefined, null, { ...state.visitors, wait: -1 }, { ...state.visitors, round: 'pip' }, { ...state.visitors, here: { ...here, left: 'soon' } }, { ...state.visitors, here: { ...here, price: -2 } }, { ...state.visitors, read: 0.5 }]) {
      expect(validateState({ ...state, visitors: bad } as unknown as PersistedState, content), JSON.stringify(bad)).toContain('visitors is invalid');
    }
  });
});

describe('schema 23: the kids of the weather (D-130)', () => {
  it('an older save has nobody on the step yet, and a malformed one is refused', async () => {
    const { weatherKids, ...old } = newGame().persisted();
    expect(weatherKids).toEqual({ waiting: [], tried: {}, day: null });
    const storage = new TestStorage();
    storage.data.set('slotA', encode(22, 4, 1, old as PersistedState));
    const state = (await new SaveManager(storage, content).load()).state!;
    expect(state.weatherKids).toEqual(weatherKids);
    const some = { waiting: ['quilt', 'raincoat'], tried: { dandelion: 2 }, day: 20_814 };
    expect(validateState({ ...state, weatherKids: some }, content)).toEqual([]);
    for (const bad of [undefined, null, { ...some, waiting: ['quilt', 'quilt'] }, { ...some, waiting: ['nobody'] }, { ...some, tried: { dandelion: -1 } }, { ...some, day: 0.5 }]) {
      expect(validateState({ ...state, weatherKids: bad } as unknown as PersistedState, content), JSON.stringify(bad)).toContain('weatherKids is invalid');
    }
  });
});

describe('schema 25: kids who follow the friends home (D-138)', () => {
  it('a bag from before has none in it and keeps the rest; a malformed one is refused', async () => {
    const now = newGame().persisted();
    const { walked, bag, ...trail } = now.trail;
    const { kids, ...older } = bag;
    expect([walked, kids]).toEqual([0, []]);
    const old = { ...now, trail: { ...trail, done: 7, again: 300, bag: { ...older, materials: 5, food: { apple: 2 } } } };
    const storage = new TestStorage();
    storage.data.set('slotA', encode(24, 4, 1, old as unknown as PersistedState));
    const state = (await new SaveManager(storage, content).load()).state!;
    expect(state.trail).toEqual({ ...old.trail, walked: 0, bag: { ...old.trail.bag, kids: [] } });
    for (const bad of [{ walked: -1 }, { walked: undefined }, { bag: older }, { bag: { ...bag, kids: ['nobody'] } }])
      expect(validateState({ ...state, trail: { ...state.trail, ...bad } } as unknown as PersistedState, content), JSON.stringify(bad)).toContain('trail is invalid');
  });
});

describe('schema 26: several trails (D-139)', () => {
  it('who walked goes on where they were, on Bramble Lane; malformed ones are refused', async () => {
    const now = newGame().persisted();
    const { where, rest, next, bag, ...trail } = now.trail;
    const { specials, ...older } = bag;
    expect([where, rest, next, specials]).toEqual(['bramble_lane', {}, null, []]);
    const old = { ...now, trail: { ...trail, team: ['fire', 'water', 'plain', 'stone'], done: 7, stop: 3, again: 300, walked: 12, seeds: 1, bag: { ...older, kids: ['fire'], materials: 5 } } };
    const storage = new TestStorage();
    storage.data.set('slotA', encode(25, 4, 1, old as unknown as PersistedState));
    const state = (await new SaveManager(storage, content).load()).state!;
    expect(state.trail).toEqual({ ...old.trail, where: 'bramble_lane', rest: {}, next: null, bag: { ...old.trail.bag, specials: [] } });
    const four = ['fire', 'water', 'plain', 'stone'];
    const kept = { done: 2, stop: 1, tries: 1, again: 0, lucky: 0, bag };
    expect(validateState({ ...state, trail: { ...state.trail, rest: { lily_steps: kept }, next: { where: 'lily_steps', team: four, pair: null } } }, content)).toEqual([]);
    for (const bad of [{ where: undefined }, { rest: null }, { rest: { bramble_lane: kept } }, { rest: { lily_steps: { ...kept, tries: -1 } } }, { rest: { lily_steps: { ...kept, bag: older } } }, { next: undefined }, { next: { where: 'lily_steps', team: ['fire'], pair: null } }, { next: { where: 1, team: four, pair: null } }, { bag: { ...bag, specials: ['nobody'] } }])
      expect(validateState({ ...state, trail: { ...state.trail, ...bad } } as unknown as PersistedState, content), JSON.stringify(bad)).toContain('trail is invalid');
  });
});

describe('schemas 27 and 28: Lily Pad Kid and Toast Kid (D-139)', () => {
  it.each([['lily_pad', 26], ['toast', 27]])('a save of before %s is the same after; one that has met them is not for an older build', async (kid, before) => {
    const now = newGame().persisted();
    const storage = new TestStorage();
    storage.data.set('slotA', encode(before, 4, 1, now));
    expect((await new SaveManager(storage, content).load()).state).toEqual(now);
    storage.data.set('slotA', encode(SAVE_SCHEMA, 5, 1, { ...now, trail: { ...now.trail, bag: { ...now.trail.bag, specials: [kid] } } }));
    const older = await new SaveManager(storage, content, { schema: before }).load();
    expect(older.mode).toBe('readOnly');
  });
});

describe('the introduction and lessons (schema 12, D-086, GUI_MVP §27.3)', () => {
  const fresh = () => new Game(content, { bounds: { minX: 0, minY: 0, maxX: 2000, maxY: 2000 }, spawnAt: { x: 1000, y: 300 } }, 1).persisted();

  it('a new game starts with no introduction seen, nothing queued and the gate closed', () => {
    expect(fresh().lessons).toEqual({ version: 2, intro: 'notStarted', introPage: 1, seen: [], pending: [], firstFusion: false });
  });

  it('a schema-11 save waits to be adopted (null), and validates', () => {
    const { lessons: _, ...old } = fresh();
    void _;
    const migrated = migrations(content)[11]!(old) as PersistedState;
    expect(migrated.lessons).toBe(null);
    expect(validateState(migrated, content)).toEqual([]);
  });

  it('lessons are saved with the game, and malformed ones are refused', () => {
    const state = fresh();
    state.lessons = { version: 2, intro: 'completed', introPage: 3, seen: ['garden'], pending: ['naming', 'planting'], firstFusion: true };
    expect(validateState(state, content)).toEqual([]);
    for (const bad of [
      { ...state.lessons, version: 1 },
      { ...state.lessons, intro: 'done' },
      { ...state.lessons, introPage: 4 },
      { ...state.lessons, seen: ['tea'] },
      { ...state.lessons, pending: ['naming', 'naming'] },
      { ...state.lessons, firstFusion: 'yes' },
      undefined,
    ]) {
      expect(validateState({ ...state, lessons: bad } as unknown as PersistedState, content)).toContain('lessons is invalid');
    }
  });
});
