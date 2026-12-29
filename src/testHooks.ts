import type { DecorCommand } from './sim/decor';
import type { WishState } from './sim/wishes';
import type { Application } from 'pixi.js';
import type { AudioPlayer } from './audio/player';
import type { MapScene } from './render/scene';
import type { SaveManager, SaveMode } from './save/manager';
import type { Settings, SettingsStore } from './save/settings';
import type { GameState, OfflineReport } from './sim/game';
import type { Guest } from './sim/visitors';
import type { TrailState } from './trail/trails';
import { VISITOR_PLACE } from './content/artRules';
import type { Hud, SaveStatus } from './ui/hud';
import { watchedSleeves } from './ui/portrait';

// `window.__PK__`: what the end-to-end tests and the review captures read and drive the game
// with. A release build has none of it (`npm run build:release`): `__TEST_HOOKS__` is false
// there, so nothing calls this module and the bundler drops it.

declare global {
  interface Window {
    __PK__?: {
      ready: boolean;
      fps: () => number;
      kids: () => {
        id: number;
        type: string;
        x: number;
        y: number;
        box: { left: number; top: number; right: number; bottom: number };
        look: { body: string; face: string; scale: number };
        activity: string;
        held: boolean;
      }[];
      discoveredRecipes: () => string[];
      wallet: () => { materials: number; potatokens: number };
      /** The decorations by place (D-130); null: an empty one. */
      garden: () => ({ id: string; x: number; y: number } | null)[];
      /** What the player holds while decorating, and where. */
      /** The sky over the garden now, and until when (wall-clock ms). */
      sky: () => { sky: string; to: number };
      /** The weather as it is drawn: how much of each sky, how full the puddles are, how lit the windows, the sprites in use, and how high a kid in a puddle is now. */
      weather: () => { amount: Record<string, number>; wetness: number; lit: number; marks: Record<string, number>; puddles: { x: number; y: number }[]; jumping: number } | null;
      hand: () => { id: string; x: number; y: number } | null;
      /** The visitor (D-130): the state, a copy, and where it is drawn. */
      visitor: () => { state: GameState['visitors']; shown: ReturnType<MapScene['visitorOnScreen']> };
      /** Only with `?debug=1`: this guest comes now, in place of any other; null: the arch is empty. */
      debugVisitor?: (who: string | null, patch?: Partial<Guest>) => void;
      /** The friends' trail (D-137): the state, a copy; what is drawn while it is watched; who gathers itself, and who may be tapped. */
      trail: () => { state: TrailState; shown: NonNullable<MapScene['trail']>['shown'] | null; warning: string | null; ready: boolean[] };
      /** Only with `?debug=1`: these pairs' recipes are found ("fire|water"). */
      debugRecipes?: (keys: string[]) => void;
      /** Only with `?debug=1`: the trail stands like this. */
      debugTrail?: (patch: Partial<TrailState>) => void;
      /** Bites stored, by food (D-069). */
      pantry: () => Record<string, number>;
      /** What each bought field shows on the map: its food, crop stamps and kids on pads (D-069). */
      fields: () => { food: string | null; crops: number; kids: { id: number; pad: number }[] }[];
      /** Building levels and the bias target. */
      buildings: () => { levels: Record<string, number>; biasTarget: string | null };
      save: () => { mode: SaveMode; failing: boolean; olderSaveLoaded: boolean };
      /** The last offline catch-up, if any. */
      lastOffline: () => OfflineReport | null;
      screenPointOf: (kidId: number) => { x: number; y: number } | undefined;
      /** The clip a kid is showing and its running effects. */
      presentationOf: (kidId: number) => { clip: string; effects: string[] } | undefined;
      centerOn: (x: number, y: number) => void;
      /** The player's zoom on top of the fitted zoom (D-071). */
      zoom: () => number;
      /** The Garden as Find Garden frames it, world units (GUI_MVP §20.1). */
      gardenFrame: () => { x: number; top: number; bottom: number };
      worldToScreen: (x: number, y: number) => { x: number; y: number };
      /** Only with `?debug=1`: where each robin is with its visit, and whether it is drawn. */
      birds?: () => MapScene['birdsShown'];
      /** Only with `?debug=1`: a kid of the weather waits on the step, as when it came to a full map (D-130). */
      debugOnStep?: (type: string) => void;
      /** Only with `?debug=1`. */
      debugAdd?: (type: string, x: number, y: number, look?: { body?: string; face?: string; scale?: number }) => number;
      /** Holds a kid on `clip` at `t` seconds (review captures); `clip` null lets it go. */
      debugPose?: (kidId: number, clip: string | null, t?: number) => void;
      /** What a kid's view draws now: its clip's offset, scale and rotation, body and face frames, marks. */
      drawnOf?: (kidId: number) => { body: string; face: string; offset: [number, number]; scale: [number, number]; rotation: number; faceAt: [number, number]; parts: number; marks: number; depth: number; underDepth: number | null; poseMissing: boolean } | undefined;
      /** Only the kids are drawn, on plain paper (review captures). */
      debugPlainGround?: () => void;
      /** Fusion parents still on screen, on their way together (D-101). */
      ghosts?: () => number;
      /** Drawings of kids left on the map that belong to no kid there (owner, D-140). */
      strays?: () => number;
      /** Only with `?debug=1`: suspend, then resume as if `awayMs` passed; resolves after the save. */
      debugAway?: (awayMs: number) => Promise<void>;
      /** Only with `?debug=1`: sends a UI command straight to the sim (refusal tests). */
      debugCommand?: (cmd: { type: 'upgrade'; building: 'garden' | 'capacity' | 'bias' | 'compendium' } | { type: 'plant'; kidIds: number[]; plot?: number } | { type: 'startGrowing'; plot: number } | { type: 'harvest'; plot: number } | { type: 'unplant'; plot: number; kidId: number } | { type: 'emptyPlot'; plot: number } | { type: 'unlockPlot' } | { type: 'feed'; kidId: number; food: string } | { type: 'name'; kidId: number; name: string | null } | { type: 'unlockField' } | { type: 'setFieldFood'; field: number; food: string } | { type: 'farm'; field: number; kidIds: number[] } | { type: 'unfarm'; field: number; kidId: number } | { type: 'emptyField'; field: number } | DecorCommand) => void;
      /**
       * Only with `?debug=1`: readies a plot to sprout this kid (rare tests) and, unless `wait`,
       * taps it (D-088), so the kid comes up at the next step.
       */
      debugReadySeed?: (plot: number, type: string, wait?: boolean) => void;
      /**
       * Only with `?debug=1`: calls `fn` with each sim step's event types, after the HUD has
       * answered them and before the next frame draws anything (timing tests).
       */
      debugListenSteps?: (fn: (types: string[]) => void) => void;
      /** Only with `?debug=1`: adds currency (sheet tests and screenshots). */
      debugGive?: (amounts: { materials?: number; potatokens?: number; pantry?: Record<string, number> }) => void;
      /** Only with `?debug=1`: a solid box in world units, so no spot inside it is clear (refusal tests); null removes the last. */
      debugObstacle?: (box: { minX: number; minY: number; maxX: number; maxY: number } | null) => void;
      /** Only with `?debug=1`: holds the sim's steps (frames go on), or lets them run again. */
      debugHoldSteps?: (on: boolean) => void;
      /** The audio runtime's state (tests). */
      audio: () => {
        unlocked: boolean;
        musicPlaying: boolean;
        music: { loop: boolean; seconds: number; sampleRate: number; at: number } | null;
        lastCue: string | null;
        played: string[];
        active: number;
      };
      /** Only with `?debug=1`: the system suspends audio while the game is in front. */
      debugAudioInterrupt?: () => void;
      /** Send home (D-048): the Garden target's state, and kids still waving goodbye. */
      home: () => { state: string };
      /** Forgiving drop (D-051): the kid under the finger while one is held, else null. */
      dropTarget: () => number | null;
      /** The recipe a release would make, and whether the partner mark shows (D-083). */
      recipe: () => { view: import('./render/scene').RecipeView | null; mark: boolean };
      /** Planting (D-061): each plot's state, kids in it, growth and what the map shows. */
      plots: () => { state: 'empty' | 'filling' | 'growing' | 'ready'; kids: number; progress: number; waiting: string | null; shown: string; glow: boolean; signCss: number | null }[];
      /** Rare sleeves and happy suns drawn now (GUI_MVP §16.2, §17.2). */
      /** Rare portrait sleeves the offscreen observer watches now (D-094). */
      watchedSleeves: () => number;
      rares: () => { id: number; sleeve: boolean; sleeveAlpha: number; sleeveScale: number; sleeveRotation: number; happy: boolean; sun?: { x: number; y: number } }[];
      /** What a map nickname may not cover now (§27.7): screen boxes of ready signs and the partner mark. */
      nameExclusions: () => { left: number; top: number; right: number; bottom: number }[];
      /** Map nicknames shown now (D-091, §27.7): kid id, text and screen box. */
      nameplates: () => { id: number; text: string; left: number; top: number; width: number; height: number }[];
      /** Wishes (D-130): the state, a copy, and the bubbles over the map now. */
      wishes: () => { state: WishState; bubbles: { id: number; icon: string; rect: { left: number; top: number; right: number; bottom: number } }[] };
      /** Only with `?debug=1`: these wishes, and these clues, instead of what there is. */
      debugWishes?: (patch: Partial<WishState>) => void;
      /** Only with `?debug=1`: how close these kinds are, in points (D-130). */
      debugFriends?: (points: Record<string, number>) => void;
      /** Only with `?debug=1`: Android's Back, as the native button calls it (returns whether the UI took it). */
      debugBack?: () => boolean;
      /** The new-kid popup up now (D-087), and how many arrivals wait, the one up included. */
      arrival: () => { source: string; type: string; isNew: boolean; sentence: string; body: string; layout: string; sprite: number; scale: number; savedScale: number; clipTime: number | null; waiting: number } | null;
      layers: () => string[];
      /** The map (D-125): things faded over a kid behind them, how open the cottage's door is, kids coming out, and the size the first of them has in the door. */
      map: () => { faded: number; door: number; arriving: number; inDoor: number | null; onStep: { type: string; k: number } | null };
      /** Which drawing of the boiling outlines shows (D-108), or null while they are still. */
      boil: () => number | null;
      /** The stored player settings (GUI_MVP §11). */
      settings: () => Settings;
      /** Only with `?debug=1`: costume types currently loaded (ROSTER-SCALE). */
      debugLoadedCostumes?: () => string[];
      /** Only with `?debug=1`: the decorations whose pictures are loaded. */
      debugLoadedDecorations?: () => string[];
      /** Only with `?debug=1`: the kid types the feedback cards treat as already known. */
      debugKnown?: () => string[];
      /** This save's introduction and lessons (§27.3), a copy. */
      lessons: () => unknown;
      /** The lesson note up now, if any. */
      lessonShown: () => string | null;
      /** Only with `?debug=1`: changes the introduction and lessons record. */
      debugLessons?: (patch: Record<string, unknown>) => void;
      /** Only with `?debug=1`: marks a kind as found already, so its next fusion is a new recipe's card, not a popup. */
      debugKnow?: (type: string) => void;
      /** Only with `?debug=1`: shows a milestone reached with the kids found so far. */
      debugMilestone?: (potatokens: number) => void;
      /** Only with `?debug=1`: queues a new-kid popup with this look. */
      debugMeet?: (type: string, look: { body: string; face: string; scale?: number }, more?: { source?: 'garden' | 'plot' | 'fusion'; isNew?: boolean; potatokens?: number }) => void;
      /** Only with `?debug=1`: lays the popup up out again as `mode`, as a rotation would. */
      debugArrivalLayout?: (mode: 'portrait' | 'compact' | 'fallback', sprite: number) => void;
      /** Only with `?debug=1`: shows a save banner state until replaced (screenshots and tests). */
      debugSaveStatus?: (status: { unsaved: boolean; recovery: boolean; readOnly: boolean }) => void;
    };
  }
}

/** What the hooks reach of the running app. */
export interface TestHookDeps {
  app: Application;
  scene: MapScene;
  hud: Hud;
  settings: SettingsStore;
  saves: SaveManager;
  /** Whether loading fell back to an older save. */
  olderSaveLoaded: boolean;
  /** The audio runtime; null in read-only mode. */
  audio: () => AudioPlayer | null;
  /** `?debug=1`: the hooks that change the game too. */
  debug: boolean;
  lastOffline: () => OfflineReport | null;
  setLastOffline: (report: OfflineReport) => void;
  /** Shows a save banner state until replaced. */
  forceStatus: (status: SaveStatus) => void;
  save: () => Promise<void>;
}

export function installTestHooks(deps: TestHookDeps): void {
  const { app, scene, hud, settings, saves } = deps;
  window.__PK__ = {
    lastOffline: deps.lastOffline,
    ready: true,
    fps: () => app.ticker.FPS,
    kids: () =>
      scene.game.state.world.kids.map((k) => ({
        id: k.id,
        type: k.type,
        x: k.x,
        y: k.y,
        box: { ...k.box },
        look: { ...k.look },
        activity: k.activity.kind,
        held: k.held,
      })),
    discoveredRecipes: () => [...scene.game.state.discoveredRecipes],
    garden: () => scene.game.state.decor.placed.map((d) => d && { ...d }),
    weather: () => scene.weatherShown,
    sky: () => { const { sky, to } = scene.game.weather.at(scene.game.state.accountedUntil); return { sky, to }; },
    hand: () => { const h = scene.decorating.hand; return h && { id: h.id, x: h.x, y: h.y }; },
    visitor: () => ({ state: structuredClone(scene.game.state.visitors), shown: scene.visitorOnScreen() }),
    trail: () => { const { trails } = scene.game; return { state: structuredClone(scene.game.state.trail), shown: scene.trail?.shown ?? null, warning: trails?.battle?.warning?.act.do ?? null, ready: scene.game.state.trail.team.map((_, i) => trails?.battle?.ready(i) ?? false) }; },
    wallet: () => ({ materials: scene.game.state.materials, potatokens: scene.game.state.potatokens }),
    pantry: () => ({ ...scene.game.state.pantry }),
    fields: () => scene.fieldsShown,
    buildings: () => ({ levels: { ...scene.game.state.buildings }, biasTarget: scene.game.state.biasTarget }),
    save: () => ({ mode: saves.mode, failing: saves.failing, olderSaveLoaded: deps.olderSaveLoaded }),
    settings: () => settings.value,
    audio: () => deps.audio()?.state ?? { unlocked: false, musicPlaying: false, music: null, lastCue: null, played: [], active: 0 },
    home: () => ({ state: scene.homeState }),
    dropTarget: () => scene.dropTarget,
    recipe: () => scene.recipeShown,
    rares: () => scene.raresShown,
    watchedSleeves: () => watchedSleeves(),
    nameExclusions: () => hud.nameExclusions,
    nameplates: () => hud.nameplatesShown.map((n) => ({ id: n.id, text: n.text, left: n.rect.left, top: n.rect.top, width: n.rect.width, height: n.rect.height })),
    arrival: () => hud.arrivalShown,
    wishes: () => ({ state: structuredClone(scene.game.state.wishes), bubbles: hud.bubblesShown }),
    lessons: () => structuredClone(scene.game.state.lessons),
    lessonShown: () => hud.lessonShown,
    layers: () => scene.layerNames,
    map: () => scene.mapShown,
    boil: () => scene.boilShown,
    plots: () =>
      scene.game.state.plots.map((p, i) => {
        const seed = p.seed;
        const progress = seed?.sprout ? seed.grown / scene.game.growSeconds : 0;
        const state = !seed ? 'empty' : !seed.sprout ? 'filling' : progress >= 1 ? 'ready' : 'growing';
        const ready = scene.plotsReady[i];
        return { state, kids: seed?.planted.length ?? 0, progress, waiting: scene.game.plotWaiting(i), shown: scene.plotsShown[i] ?? '', glow: ready?.glow ?? false, signCss: ready?.signCss ?? null };
      }),
    screenPointOf: (id) => scene.screenPointOf(id),
    presentationOf: (id) => scene.presentationOf(id),
    worldToScreen: (x, y) => scene.worldToScreen(x, y),
    centerOn: (x, y) => scene.centerOn(x, y),
    zoom: () => scene.zoom,
    gardenFrame: () => scene.gardenFrame,
    ...(deps.debug
      ? {
          debugOnStep: (t: string) => void scene.game.state.weatherKids.waiting.push(t),
          debugAdd: (t: string, x: number, y: number, look?: { body?: string; face?: string; scale?: number }) => scene.debugAdd(t, x, y, look),
          debugPose: (kidId: number, clip: string | null, t?: number) => scene.debugPose(kidId, clip, t),
          birds: () => scene.birdsShown,
          drawnOf: (kidId: number) => scene.drawnOf(kidId),
          debugPlainGround: () => scene.debugPlainGround(),
          ghosts: () => scene.ghostCount,
          strays: () => scene.strayCount,
          debugAway: async (awayMs: number) => {
            scene.suspend();
            deps.setLastOffline(scene.resume(scene.game.state.accountedUntil + awayMs));
            await deps.save();
          },
          debugSaveStatus: (status: SaveStatus) => deps.forceStatus(status),
          debugKnown: () => hud.knownKids,
          debugWishes: (patch: Partial<WishState>) => void Object.assign(scene.game.state.wishes, patch),
          debugFriends: (points: Record<string, number>) => {
            for (const [type, n] of Object.entries(points)) scene.game.state.friendship[type] = { points: n, rest: {} };
          },
          debugVisitor: (who: string | null, patch: Partial<Guest> = {}) => {
            const { visitors, world } = scene.game.state;
            const [l, t, r, b] = VISITOR_PLACE.solid;
            const at = VISITOR_PLACE.spots[patch.spot ?? 0]!;
            world.obstacles.splice(0, world.obstacles.length, ...world.obstacles.filter((o) => o.what !== 'visitor'));
            visitors.here = who ? { who, asked: false, price: 0, spot: 0, lines: 0, left: null, ...patch } : null;
            if (who) world.obstacles.push({ box: { minX: at.x + l, minY: at.y + t, maxX: at.x + r, maxY: at.y + b }, what: 'visitor' });
          },
          debugRecipes: (keys: string[]) => void scene.game.state.discoveredRecipes.push(...keys.filter((k) => !scene.game.state.discoveredRecipes.includes(k))),
          debugTrail: (patch: Partial<TrailState>) => {
            const { trails, state } = scene.game;
            Object.assign(state.trail, patch);
            if (trails) trails.battle = null;
            trails?.settle();
          },
          debugBack: () => hud.back(),
          debugArrivalLayout: (mode: 'portrait' | 'compact' | 'fallback', sprite: number) => hud.debugArrivalLayout(mode, sprite),
          debugMeet: (type: string, look: { body: string; face: string; scale?: number }, more: { source?: 'garden' | 'plot' | 'fusion'; isNew?: boolean; potatokens?: number } = {}) => hud.debugMeet({ source: 'garden', type, look, isNew: true, potatokens: 0, ...more }),
          debugLessons: (patch: Record<string, unknown>) => void Object.assign(scene.game.state.lessons!, patch),
          debugMilestone: (potatokens: number) => hud.debugMilestone(potatokens),
          debugKnow: (type: string) => {
            if (!scene.game.state.discoveredKids.includes(type)) scene.game.state.discoveredKids.push(type);
            hud.debugKnow(type);
          },
          debugReadySeed: (plot: number, type: string, wait = false) => {
            scene.game.debugReadySeed(plot, { type });
            if (!wait) scene.command({ type: 'harvest', plot });
          },
          debugListenSteps: (fn: (types: string[]) => void) => scene.listenSteps((events) => fn(events.map((e) => e.type))),
          debugAudioInterrupt: () => deps.audio()?.debugInterrupt(),
          debugLoadedCostumes: () => scene.loadedCostumes,
          debugLoadedDecorations: () => scene.loadedDecorations,
          debugHoldSteps: (on: boolean) => void (scene.debugHoldSteps = on),
          debugObstacle: (box: { minX: number; minY: number; maxX: number; maxY: number } | null) => {
            if (box) scene.game.state.world.obstacles.push({ box });
            else scene.game.state.world.obstacles.pop();
          },
          debugGive: (amounts: { materials?: number; potatokens?: number; pantry?: Record<string, number> }) => {
            scene.game.state.materials += amounts.materials ?? 0;
            scene.game.state.potatokens += amounts.potatokens ?? 0;
            for (const [food, n] of Object.entries(amounts.pantry ?? {})) scene.game.state.pantry[food] = (scene.game.state.pantry[food] ?? 0) + n;
          },
          debugCommand: (cmd: { type: 'upgrade'; building: 'garden' | 'capacity' | 'bias' | 'compendium' } | { type: 'plant'; kidIds: number[]; plot?: number } | { type: 'startGrowing'; plot: number } | { type: 'harvest'; plot: number } | { type: 'unplant'; plot: number; kidId: number } | { type: 'emptyPlot'; plot: number } | { type: 'unlockPlot' } | { type: 'feed'; kidId: number; food: string } | { type: 'name'; kidId: number; name: string | null } | { type: 'unlockField' } | { type: 'setFieldFood'; field: number; food: string } | { type: 'farm'; field: number; kidIds: number[] } | { type: 'unfarm'; field: number; kidId: number } | { type: 'emptyField'; field: number } | DecorCommand) => scene.command(cmd),
        }
      : {}),
  };
}
