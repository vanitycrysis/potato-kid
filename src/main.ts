import { Application } from 'pixi.js';
import { content } from './content';
import { farmData, mapData, mapRig, mapWild, trailPlaces, trailSheets, trailWords, uiData, visitorsData, weatherData } from './content/artData';
import { ambientFrom, lookTable, mapOptions, rigCoverage, uiPaletteCoverage } from './content/artRules';
import type { Content } from './content/types';
import { handleBack } from './platform/back';
import { Lifecycle } from './platform/lifecycle';
import { decorKey, exportedNames, TextureStore } from './render/art';
import { installWash } from './render/washed';
import { MapScene } from './render/scene';
import { SaveManager } from './save/manager';
import { SettingsStore, type Settings } from './save/settings';
import { PreferencesStorage } from './save/storage';
import type { GameEvent, OfflineReport } from './sim/game';
import { SKIES } from './sim/weather';
import { AudioPlayer } from './audio/player';
import { Hud, type SaveStatus } from './ui/hud';
import { installTestHooks } from './testHooks';

/** How often a running game saves (plan §4). */
const SAVE_EVERY_MS = 10_000;

// Before any asynchronous boot work: Back must work while loading and on a boot error.
const back = handleBack();

async function boot(): Promise<void> {
  // D-036: the engine never draws art of its own. If ChatGPT/Codex's art doesn't cover
  // the roster, stop with a clear message instead of inventing placeholders.
  // The map and the sim use the rig with Claude's motion laid over it (kid_motion_v1).
  const kidRig = mapRig;
  const kidWild = mapWild;
  if (!kidRig || !mapData) throw new Error('Art data missing: run `npm run art:export` (kid_rig_v2.json, applebrook_v1.json).');
  const coverage = [...rigCoverage(kidRig, content.kids, exportedNames, kidWild), ...uiPaletteCoverage(uiData)];
  if (coverage.length) throw new Error(`Art coverage incomplete:\n${coverage.join('\n')}`);

  const app = new Application();
  // Everything on the map takes the sky's wash as it is drawn (D-133).
  installWash();
  await app.init({
    preference: 'webgl',
    resizeTo: window,
    background: uiData!.palette!.world!,
    antialias: false,
    resolution: Math.min(window.devicePixelRatio, 2),
    autoDensity: true,
  });
  document.getElementById('app')!.appendChild(app.canvas);

  // The test parameters (`debug`, `calm`, `seed` and the rest) do nothing in a release build.
  const params = new URLSearchParams(__TEST_HOOKS__ ? location.search : '');
  const seed = Number(params.get('seed') ?? Date.now() % 2 ** 32);
  // Test-only `?debug=1&rare=a,b`: these types count as rare kids (D-072), everywhere, so the
  // rare sleeve and marks can be tested before the rare kids' art and content exist.
  if (params.get('debug') === '1') for (const id of params.get('rare')?.split(',') ?? []) {
    const k = content.kids.find((x) => x.id === id);
    if (k) k.rare = true;
  }
  // Test-only `?calm=1`: no starting kids and no wandering, so e2e drags are deterministic
  // even on CI's slow software renderer.
  const gameContent = params.get('calm') === '1' ? calmed(content) : content;
  // The line boil (D-108) is off in tests and captures unless asked for (`boil=1`): it would make
  // every picture different, and it costs CI's software renderer a screen-sized pass a frame.
  const boil = params.has('boil') ? params.get('boil') === '1' : params.get('debug') !== '1' && params.get('calm') !== '1';

  // The weather (D-130) as well: a test asks for one sky (`sky=rain`), or for the garden's own (`sky=own`).
  const asked = params.get('sky');
  const plain = params.get('debug') === '1' || params.get('calm') === '1';
  const sky = SKIES.find((s) => s === asked) ?? (plain && asked !== 'own' ? undefined : -new Date().getTimezoneOffset() * 60_000);

  // Load before building the world (plan §4): nothing is written until this resolves.
  const storage = new PreferencesStorage();
  const saves = new SaveManager(storage, content);
  // Settings live beside the save, not in it; defaults are Codex's (GUI_MVP §11).
  const tokenDefaults = (uiData?.mvp as { settings?: { defaults?: Omit<Settings, 'plantV2Explained' | 'guidedTutorial'> } } | undefined)?.settings?.defaults;
  const defaults: Settings = { ...(tokenDefaults ?? { audio: true, music: 70, sfx: 80 }), plantV2Explained: false, guidedTutorial: { version: 1, status: 'notStarted', nextStep: 1 }, showNicknames: true };
  const settings = new SettingsStore(storage, defaults);
  const [loaded] = await Promise.all([saves.load(), settings.load()]);
  // A newer app's save: nothing is written, settings included (GUI_MVP §10).
  settings.persist = saves.mode !== 'readOnly';
  // Shared art, plus the costumes the map will show first: the Garden's spawn pool and
  // every type in the save (ROSTER-SCALE). Others load when a kid of that type appears.
  const textures = new TextureStore(kidRig, undefined, undefined, kidWild);
  const firstTypes = new Set([...Object.keys(gameContent.balance.spawnWeights), ...(loaded.state?.world.kids.map((k) => k.type) ?? [])]);
  // And the decorations that stand in the garden; a new one's are on the map's sheet.
  const { alone = {} } = mapData.atlas;
  const standing = loaded.state?.decor.placed.map((p) => p?.id ?? '') ?? [];
  const firstDecor = [...new Set(standing)].filter((id) => id in alone).map(decorKey);
  await Promise.all([textures.loadShared(), ...[...firstTypes, ...firstDecor].map((t) => textures.ensure(t))]);
  const scene = new MapScene(
    app,
    gameContent,
    Number.isFinite(seed) ? seed : 1,
    {
      rig: kidRig,
      wild: kidWild,
      map: mapData,
      textures,
      looks: lookTable(kidRig, kidWild),
      ambient: ambientFrom(kidRig, gameContent.balance.wander.ambientChance),
      // Test-only `?open=1`: no scenery in kids' way, for tests about crowds and distances.
      place: params.get('open') === '1' ? { ...mapOptions(mapData), obstacles: [] } : mapOptions(mapData),
      farm: farmData,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      boil,
      sky,
      weather: weatherData ?? undefined,
      // Nobody calls in a test that doesn't ask (`visitors=1`).
      visitors: !plain || params.get('visitors') === '1' ? visitorsData?.visitors : undefined,
      trail: trailSheets && trailWords ? { parts: trailSheets, places: trailPlaces, words: trailWords } : undefined,
      holdMs: (uiData?.mvp as { sendHome?: { target: { dwellMs: number } } } | undefined)?.sendHome?.target.dwellMs,
    },
    loaded.state ?? undefined,
  );
  // The first-run tutorial (D-078) waits in tests (`debug`, `calm`) unless asked for.
  const testing = params.get('debug') === '1' || params.get('calm') === '1';
  // In tests the tutorial and the new-kid popups stay out of the way unless a test asks for them.
  const hud = new Hud(scene, content, settings, {
    tutorialAuto: !testing || params.get('tutorial') === '1',
    arrivals: !testing || params.get('arrivals') === '1',
    lessons: !testing || params.get('lessons') === '1',
    // A turning page is a second one on the screen for a moment, which a test would find.
    pageTurn: !testing || params.get('turn') === '1',
  });
  // Codex's cues and music (ART_AUDIO_PLAN): one cue per sim step, volumes from Settings.
  // Not in read-only mode: the game is frozen there and has no lifecycle to pause it
  // (Codex review, PR #53).
  let audio: AudioPlayer | null = null;
  back.closeSheet = () => hud.back();
  // A debug override stays until replaced, so later saves don't clear it under a test.
  let forcedStatus: SaveStatus | null = null;
  const saveStatus = () =>
    hud.setSaveStatus(
      forcedStatus ?? { unsaved: saves.mode === 'unsaved' || saves.failing, recovery: loaded.olderSaveLoaded, readOnly: saves.mode === 'readOnly' },
    );
  saveStatus();

  // Reconcile the time since the save once, then save once (plan §4 steps 6-7). The HUD
  // shows the return summary for each report (GUI_MVP §8).
  let lastOffline: OfflineReport | null = null;
  const save = () => saves.save(scene.game.persisted()).then(saveStatus);
  const exposeHooks = () => {
    if (!__TEST_HOOKS__) return;
    installTestHooks({
      app,
      scene,
      hud,
      settings,
      saves,
      olderSaveLoaded: loaded.olderSaveLoaded,
      audio: () => audio,
      debug: params.get('debug') === '1',
      lastOffline: () => lastOffline,
      setLastOffline: (report) => void (lastOffline = report),
      forceStatus: (status) => {
        forcedStatus = status;
        hud.setSaveStatus(status);
      },
      save,
    });
  };
  if (saves.mode === 'readOnly') {
    // A newer app's save (GUI_MVP §10): freeze play and accounting; nothing is written or
    // credited until a version that can read it loads it.
    scene.suspend();
    exposeHooks();
    return;
  }
  audio = new AudioPlayer(settings);
  const player = audio;
  scene.listenSteps((events) => player.onStep(events, scene.trail?.on));
  scene.listenGesture((kind) => player.gesture(kind));
  if (loaded.state) lastOffline = scene.resume(Date.now());
  void save();
  const lifecycle = new Lifecycle({
    suspend: () => {
      scene.suspend();
      player.suspend();
      void save();
    },
    resume: (now) => {
      lastOffline = scene.resume(now);
      player.resume();
      void save();
    },
  });
  lifecycle.attach();
  window.setInterval(() => {
    if (lifecycle.state === 'active') void save();
  }, SAVE_EVERY_MS);
  // Also after every fusion, purchase and upgrade (plan §4), once the step's listeners have run:
  // the HUD's, registered first, queue the popups those births bring, saved with them (§27.5).
  hud.persist = () => void save();
  const saveAfter = (e: GameEvent) =>
    e.type === 'fused' || e.type === 'planted' || e.type === 'growing' || e.type === 'unplanted' || e.type === 'plotUnlocked' || e.type === 'upgraded' || e.type === 'biasSet' || e.type === 'fed' || e.type === 'named' || e.type === 'wishGranted' || e.type === 'visitorDone' || e.type === 'bagTaken' || (e.type === 'trail' && e.events.some((x) => x.type === 'stopDone' && x.first)) || e.type === 'heart' || e.type === 'decorationPlaced' || e.type === 'decorationMoved' || e.type === 'decorationStored' || e.type === 'decorationUndone' || (e.type === 'spawned' && e.source !== 'garden') ||
    // Fields (D-069): bought, a food chosen, kids sent or taken back (Codex review, #90).
    e.type === 'fieldUnlocked' || e.type === 'fieldFood' || e.type === 'farming' || e.type === 'unfarmed';
  scene.listenSteps((events) => {
    if (events.some(saveAfter)) void save();
  });

  exposeHooks();
}

function calmed(c: Content): Content {
  const copy = structuredClone(c);
  copy.balance.spawn.startingKids = 0;
  copy.balance.wander = { ...copy.balance.wander, speed: 0, idleChancePerSecond: 0 };
  return copy;
}

boot().catch((e: unknown) => {
  // Make a boot failure visible on the device, not just in a console nobody sees.
  const pre = document.createElement('pre');
  pre.className = 'boot-error';
  pre.textContent = e instanceof Error ? e.message : String(e);
  document.body.appendChild(pre);
  throw e;
});
