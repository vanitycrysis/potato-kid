import type { DecorCommand } from '../sim/decor';
import { type Application, Container, type FederatedPointerEvent, Graphics, Rectangle, RenderTexture } from 'pixi.js';
import type { FarmData, KidRig, MapData, VisitorArt, WildData } from '../content/artData';
import { VISITOR_PLACE, type MapOptions } from '../content/artRules';
import type { Content, KidId } from '../content/types';
import { Game, type Ambient, type Command, type GameEvent, type LookTable, type OfflineReport, type PersistedState } from '../sim/game';
import { STEP, type Box, type Kid } from '../sim/world';
import { DecorationsView } from './decorationsView';
import { dropSlot } from '../sim/visits';
import { DrawnPositions, gaps, intersects, kidRect, rectAt, setPoint, touching } from '../sim/space';
import type { TextureStore } from './art';
import { ease } from './breeze';
import { COTTAGE_FRONT, MapView } from './mapView';
import type { Hidden } from './scenery';
import { boilVariant } from './boil';
import { Night } from './night';
import type { Sky } from '../sim/weather';
import { blow } from './breeze';
import { roomAbove } from './weatherMarks';
import { type WeatherData, WeatherView } from './weatherView';
import { kidUnder } from './dropTarget';
import { birdPlaces, BirdsView } from './birdsView';
import { Decorating } from './decorating';
import { plotAt, PlotsView, readySignRect } from './plotsView';
import { fieldAt, FieldsView } from './fieldsView';
import { RareLayer, type RareKid } from './rareView';
import { DropTargets, type HomeView, HOLD_LIFT } from './dropTargets';
import type { HomeState } from './homeTarget';
import { MapCamera } from './mapCamera';
import { clipLength } from './presentation';
import { marksDepth } from './marksDepth';
import { KID, KidRigView } from './rigView';
import { STEP_LOOK } from '../sim/weatherKids';
import { StepView } from './stepView';
import { TrailView, type TrailArt } from './trailView';
import { VISITOR, VisitorView } from './visitorView';
import { setWash, washAll } from './washed';

/** Everything the scene needs from ChatGPT/Codex's art (D-036: the engine draws none itself). */
export interface SceneArt {
  rig: KidRig;
  /** Wild kids, the rares and specials (kid_wild_v1, D-072/D-073): drawn from their own bodies. */
  wild?: WildData | undefined;
  map: MapData;
  /** Shared art resident; costumes per type, on demand (ROSTER-SCALE). */
  textures: TextureStore;
  looks: LookTable;
  ambient: Ambient;
  /** What of the map the sim needs (`mapOptions`): its size, scenery, grounds and decorations. */
  place: MapOptions;
  /** Codex's food fields (farm_v1): how bought fields are drawn (GUI_MVP §22.1). */
  farm?: FarmData | undefined;
  reducedMotion: boolean;
  /** Whether the kids' outlines boil (D-108); reduced motion always stills them. */
  boil: boolean;
  /** The garden's weather (D-130): the player's own time of day, in ms from UTC, or one sky for good. None: always clear. */
  sky?: number | Sky | undefined;
  /** How the weather looks. */
  weather?: WeatherData | undefined;
  /** Who calls at the flower arch (D-130): with them, somebody does. */
  visitors?: Record<string, VisitorArt> | undefined;
  /** The trail's own drawings and words (D-137). */
  trail?: Pick<TrailArt, 'parts' | 'places' | 'words'> | undefined;
  /** How long a kid is held over a plot or a field before a release counts, ms (GUI_MVP §15.1). */
  holdMs?: number | undefined;
}

/** A screen box, CSS px. */
type ScreenBox = { left: number; top: number; right: number; bottom: number };

/**
 * The recipe a release would make (D-083, GUI_MVP §25): the held kid over a partner. Only
 * a pair a recipe joins has one; the HUD shows it beside the finger.
 */
export interface RecipeView {
  /** The held kid, then its partner: their types and saved looks. */
  parents: [{ type: KidId; look: Kid['look'] }, { type: KidId; look: Kid['look'] }];
  result: KidId;
  /** Whether the player has found the result: if not, it is shown dark, unnamed (§25.2). */
  found: boolean;
  /** The pointer, the held kid's drawn box and the partner's, on screen (CSS px). */
  pointer: { x: number; y: number };
  held: ScreenBox;
  target: ScreenBox;
}

/** The partner mark (§25.1): CSS px, so divided by the zoom; paper under ink. */
const MARK = { offset: 4, corner: 8, paper: 5, ink: 2, entryMs: 80, paperColour: 0xfff1d5, inkColour: 0x1a1a1a };

/** A costume no kid has needed for this long is released (ROSTER-SCALE). */
const RELEASE_AFTER_MS = 15_000;
/** Dragging a kid within this many CSS px of a screen edge scrolls the map that way. */
const EDGE_ZONE = 56;
/** Edge auto-scroll speed at the very edge, world units per second. */
const EDGE_SPEED = 1100;
/** A tap on the map (GUI_MVP §15.2): at most this long, and this far, in CSS px. */
const TAP_MS = 220;
const TAP_SLOP = 8;
/** The least a small kid's pickup target spans each way, in CSS px (GUI_MVP §16.1). */
const TAP_TARGET = 44;
/** Mouse-wheel zoom per wheel pixel (desktop and tests). */
const WHEEL_ZOOM = 0.0015;
/** CSS px a wheel line counts for. */
const WHEEL_LINE_PX = 16;
interface Prev {
  x: number;
  y: number;
}

interface Drag {
  kidId: number;
  pointerId: number;
  startX: number;
  startY: number;
  /** Where the finger wants the kid (lifted pointer position, world units). */
  x: number;
  y: number;
  /** Where the kid is drawn: the nearest free spot to (x, y), so it never overlaps (D-039). */
  spot: { x: number; y: number };
  /** No free spot is visible right now: edge scrolling pauses so the last spot stays on screen. */
  noRoom?: boolean;
  /** The kid under the finger this frame (D-051): releasing tries the pair. */
  target?: number | undefined;
  /** A second finger came down during this drag: no field arms for the rest of it (§22.4). */
  interrupted?: boolean;
}

/**
 * Owns the Pixi stage for the map. Runs the fixed-step game, turns pointer
 * input into commands, and interpolates kid positions between steps.
 */
/**
 * How much of the way to the child's spot a fusion's parents travel before the puff takes them:
 * near enough to touch, not so near that one covers the other's face (Codex art review, PR #128).
 */
const GHOST_REACH = 0.4;
/** Seconds a fusion's parents stand waiting for a child whose costume is still loading. */
const GHOST_WAIT = 1;
/** An arriving kid: seconds the door takes first, seconds of walking, and how far off it may be going. */
const ARRIVE_WAIT = 0.74;
const ARRIVE_WALK = 1.25;
const ARRIVE_REACH = 700;
const WALKING: Kid['activity'] = { kind: 'walk' };

/**
 * Draws one speck nobody sees. Pixi makes the shader for larger graphics at their first use, which
 * was the first kid in the water: a frame of 50 ms on a slow phone. Now it is made while loading.
 */
function warmGraphics(app: Application): void {
  const speck = new Graphics().rect(0, 0, 1, 1).fill('#ffffff');
  speck.context.batchMode = 'no-batch';
  const target = RenderTexture.create({ width: 1, height: 1 });
  app.renderer.render({ container: speck, target });
  speck.destroy();
  target.destroy(true);
}

export class MapScene {
  readonly game: Game;
  private paused = false;

  /**
   * While a GUI sheet is open, world input (pick-up, pan, edge scroll) is paused; the
   * simulation and income keep running (GUI_MVP §2). Pausing also ends any pan and its
   * inertia (Codex review, PR #39).
   */
  get inputPaused(): boolean {
    return this.paused;
  }

  set inputPaused(on: boolean) {
    this.paused = on;
    if (on) {
      this.cam.release();
      this.decorating.cancel();
      // No recipe preview under a sheet, from this moment (§25.1).
      this.updateRecipe();
    }
  }
  private readonly listeners = new Set<(e: GameEvent) => void>();
  private readonly stepListeners = new Set<(events: GameEvent[]) => void>();
  private readonly resumeListeners = new Set<(report: OfflineReport) => void>();
  private readonly shownListeners = new Set<(kidId: number) => void>();
  private readonly camera = new Container();
  private readonly kidLayer = new Container({ sortableChildren: true });
  /** Night over the garden while a Rare is met (D-126): the popup says how dark. */
  readonly night: Night;
  /** The weather on the map (D-130). */
  private readonly weather: WeatherView | null;
  /** When this sky began, and whether it follows rain. */
  private readonly visitor: VisitorView | null;
  /** The friends out on the trail, watched in the garden's place (D-137); null without its drawings. */
  readonly trail: TrailView | null;
  /** The kid of the weather waiting in the cottage's door while the map is full (D-130). */
  private readonly step: StepView;
  /** Somebody came or went while the player was here. */
  private visitorSeen = false;
  private skySince: number | null = null;
  private afterRain = false;
  /** When the sky was last drawn, by the game's clock. */
  private skySeen = 0;
  /** Reduced motion now: no wind, no water, no line boil. */
  private still: boolean;
  private readonly mapView: MapView;
  /**
   * Kids on their way out of the cottage: how long, and the doorway they still show through. Only
   * the picture walks: in the game the kid is already where it is going.
   */
  private readonly arriving = new Map<number, { t: number; door: Graphics; k: number }>();
  /** Rare marks and sleeves, beneath every kid (GUI_MVP §16.1-16.2). */
  private readonly rareLayer: RareLayer;
  private readonly views = new Map<number, KidRigView>();
  /** Where every drawn kid but the held one stands, for what fades over them; reused. */
  private readonly behind: Hidden[] = [];
  /** The kids' places this frame, for `placeMarks`; reused. */
  private readonly standing: Container[] = [];
  /** Kids whose costume is still loading, each with the token of the load that will draw it. */
  private readonly pendingViews = new Map<number, object>();
  /** Whose costume is on its way for the cottage's step. */
  private stepLoading: KidId | null = null;
  /**
   * The parents of a fusion, for the moment they stay on screen (D-101, rig `meetSeconds`):
   * gone from the sim, their views slide together into the puff and are then destroyed.
   */
  private readonly ghosts: { type: KidId; view: KidRigView; from: { x: number; y: number }; to: { x: number; y: number }; t: number; waited: number; cue: { childDrawn: boolean } }[] = [];
  /** Loaded costume types with no kid on the map, and since when (wall ms). */
  private readonly absentSince = new Map<KidId, number>();
  /** Types kept loaded however long they are absent: the Garden spawns them all the time. */
  private readonly resident: Set<KidId>;
  private readonly plotsView: PlotsView;
  private readonly birdsView: BirdsView;
  /** The player arranging the garden (D-130). */
  readonly decorating: Decorating;
  private readonly fieldsView: FieldsView | null;
  private readonly decorationsView: DecorationsView;
  /** The decorations' pictures for the book being drawn, one after another in six rows. */
  private readonly picturing: Promise<void>[] = [];
  /** Test-only (`?debug=1`): no sim steps while set, so a frame shows what waits to be applied. */
  debugHoldSteps = false;
  private readonly prev = new Map<number, Prev>();
  private readonly worldWidth: number;
  private readonly worldHeight: number;
  private readonly pending: Command[] = [];
  private drag: Drag | undefined;
  /** Last screen position of the dragging pointer, so edge scroll can keep the kid under it. */
  private dragScreen = { x: 0, y: 0 };
  private readonly cam: MapCamera;
  /**
   * A ground press that may still be a tap on a plot (GUI_MVP §15.2): at most 220 ms and
   * 8 CSS px, with no camera move and no second pointer. Until it moves 8 px the map holds.
   */
  private tap: { pointerId: number; x: number; y: number; t: number; view: string; wishing: number | null } | null = null;
  private readonly plotTapListeners = new Set<(plot: number) => void>();
  private readonly visitorTapListeners = new Set<() => void>();
  private readonly stepTapListeners = new Set<() => void>();
  private readonly fieldTapListeners = new Set<(field: number) => void>();
  private readonly workerTapListeners = new Set<(kidId: number) => void>();
  /**
   * A kid press that may still be a tap, which opens its card (GUI_MVP §18.1): the same
   * 220 ms and 8 CSS px. The kid lifts as for a drag; a tap puts it back untouched.
   */
  private kidTap: { pointerId: number; kidId: number; x: number; y: number; t: number; view: string; candidates?: number[] } | null = null;
  private readonly kidTapListeners = new Set<(kidId: number) => void>();
  /** A tap that reached several kids' pickup targets and no kid's body (§20.1). */
  private readonly kidChoiceListeners = new Set<(kidIds: number[]) => void>();
  /** How a kid press resolved: a drag (from the moment it is one) or a tap (Codex review). */
  private readonly gestureListeners = new Set<(kind: 'drag' | 'tap') => void>();
  /**
   * Kids released by the player whose drop/cancel the sim hasn't applied yet,
   * with where to keep drawing them meanwhile. Without this a released kid would
   * snap back to its pickup point for a frame, then slide (Codex review, PR #5).
   */
  private readonly placing = new Map<number, { x: number; y: number }>();
  private acc = 0;
  private readonly positions = new DrawnPositions();
  /**
   * Where each kid was drawn last frame, for render-time separation of held/placed previews.
   * Its points move with their kids: copy one to keep it.
   */
  private readonly drawn = this.positions.at;
  /** This frame's marked kids (rare, special, happy): the entries are reused, frame after frame. */
  private readonly marked: RareKid[] = [];
  private readonly markedPool: RareKid[] = [];
  /** Costumes in use now (`releaseUnused`). */
  private readonly present = new Set<KidId>();
  /** Types with a kid in the middle of its habit, this frame and the last: they need their extra body frames. */
  private posing = new Set<KidId>();
  private posingBefore = new Set<KidId>();
  /** Where a held kid can be let go besides the map: the Garden and the bought fields. */
  readonly targets: DropTargets;
  private readonly homeListeners = new Set<(v: HomeView) => void>();
  private readonly frameListeners = new Set<() => void>();
  private readonly recipeListeners = new Set<(v: RecipeView | null) => void>();
  /** The partner mark, drawn just below the held kid (§25.1). */
  private readonly partnerMark = new Graphics();
  /** When the mark appeared (foreground ms), for its 80 ms entry; null while none shows. */
  private markSince: number | null = null;
  /** The recipe shown this frame (tests). */
  private recipeNow: RecipeView | null = null;
  /** Foreground time (ms): it only advances while frames run, never while hidden. */
  private clock = 0;
  constructor(
    private readonly app: Application,
    content: Content,
    seed: number,
    private readonly art: SceneArt,
    /** A loaded save (plan §4) to continue instead of starting a new map. */
    saved?: PersistedState,
  ) {
    const [w, h] = art.map.world;
    this.worldWidth = w;
    this.worldHeight = h;
    this.cam = new MapCamera(this.camera, () => app.screen, { width: w, height: h });
    this.game = new Game(
      content,
      {
        ...art.place,
        looks: art.looks,
        ambient: art.ambient,
        // A new game is accounted up to now (plan §3), never from the epoch.
        now: Date.now(),
        ...(typeof art.sky === 'number' ? { skyOffset: art.sky } : {}),
        puddles: art.weather?.puddles.map(([x, y]) => ({ x, y })) ?? [],
        ...(art.visitors ? { visitors: VISITOR_PLACE } : {}),
      },
      seed,
      saved,
    );
    if (typeof art.sky === 'string') this.game.weather.pin(art.sky);
    this.resident = new Set(Object.keys(content.balance.spawnWeights));
    this.targets = new DropTargets({
      game: this.game,
      camera: this.camera,
      cam: this.cam,
      screen: () => app.screen,
      plots: art.map.plots,
      plotKids: content.balance.planting.maxKids,
      farm: art.farm,
      lift: HOLD_LIFT,
      dwellMs: art.holdMs ?? 400,
      held: () => (this.drag ? { kidId: this.drag.kidId, spot: this.drag.spot, finger: this.dragScreen, interrupted: !!this.drag.interrupted } : null),
      inputPaused: () => this.inputPaused,
    });
    // The map, and what stands on it among the kids (D-125). Nothing of it takes a press.
    this.mapView = new MapView(art.map, art.textures.map, this.kidLayer);
    const { sheet } = this.mapView;
    this.plotsView = new PlotsView(art.map.plots, sheet, this.kidLayer, this.mapView.ground.under, (c) => this.mapView.scenery.addCover(c));
    // Bought fields, their crops and their working kids (D-069). A costume still loading is
    // asked for; the kid is drawn once it's ready.
    this.fieldsView = art.farm
      ? new FieldsView(art.farm, sheet, this.kidLayer, art.rig, art.textures.map, art.reducedMotion, (type) => {
          if (art.textures.ready(type)) return true;
          void art.textures.ensure(type).catch(() => {});
          return false;
        }, (look, type) => this.game.boxOf(look, type), art.wild, (c) => this.mapView.scenery.addCover(c))
      : null;
    this.decorationsView = new DecorationsView(sheet, this.kidLayer, this.mapView.ground.under, this.mapView.scenery, art.textures);
    this.decorating = new Decorating({
      game: this.game,
      shapes: art.map.play.seats,
      camera: this.camera,
      cam: this.cam,
      screen: () => app.screen,
      world: art.map.world,
      view: this.decorationsView,
      ground: this.mapView.ground.under,
      send: (c) => this.pending.push(c),
      still: () => this.still,
    });
    this.stepListeners.add((events) => this.decorating.heard(events));
    this.birdsView = new BirdsView(
      birdPlaces(art.map),
      () => sheet.sprite('shade'),
      this.kidLayer,
      this.mapView.ground.under,
      (c) => this.mapView.scenery.addCover(c),
      this.mapView.scenery.at(birdPlaces(art.map).house.x, birdPlaces(art.map).house.y),
    );
    this.rareLayer = new RareLayer(art.textures.map, art.reducedMotion, art.rig);
    // The preference can change while the game is open: the rare layer follows it at once.
    const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.still = art.reducedMotion;
    motion?.addEventListener('change', (e) => {
      this.still = e.matches;
      this.rareLayer.reducedMotion = e.matches;
    });
    this.step = new StepView(
      this.kidLayer,
      this.mapView.cottage,
      art.map.garden,
      (kid) => {
        if (art.textures.ready(kid.type)) return new KidRigView(kid, art.rig, art.textures.map, art.reducedMotion, art.wild);
        // Asked for each frame until it is there: one load for each that waits.
        if (this.stepLoading !== kid.type) {
          this.stepLoading = kid.type;
          this.loadCostume(
            kid.type,
            () => this.stepLoading === kid.type && this.game.state.weatherKids.waiting[0] === kid.type,
            () => (this.stepLoading = null),
          );
        }
        return null;
      },
      (type) => this.game.boxOf(STEP_LOOK, type),
    );
    this.visitor = art.visitors ? new VisitorView(sheet, art.visitors, this.kidLayer, this.mapView.ground.under, this.mapView.scenery) : null;
    this.stepListeners.add((events) => {
      if (events.some((e) => e.type === 'visitorCame' || e.type === 'visitorLeft')) this.visitorSeen = true;
    });
    const { water, brookHalf, glints } = art.map;
    this.weather = art.weather
      ? new WeatherView(art.weather, sheet, {
          sites: glints.map(([, m]) => ({ x: m[4], y: m[5] })),
          has: (x, y) => water.some(([wx, wy]) => Math.abs(wy - y) < 40 && Math.hypot(wx - x, wy - y) < 0.7 * brookHalf),
        })
      : null;
    this.camera.addChild(this.mapView.ground.root, this.mapView.low, ...(this.fieldsView ? [this.fieldsView.root] : []), ...(this.weather ? [this.weather.root] : []), this.plotsView.glow, this.rareLayer.root, this.kidLayer, ...(this.weather ? [this.weather.above] : []));
    this.rareLayer.root.label = 'rareMarks';
    this.kidLayer.label = 'kids';
    // Above every kid but the held one (zIndex 1e6, rigView), and takes no input (§25.1).
    this.partnerMark.zIndex = 1e6 - 1;
    this.partnerMark.eventMode = 'none';
    this.partnerMark.label = 'partner';
    this.kidLayer.addChild(this.partnerMark);
    app.stage.addChild(this.camera);
    this.trail =
      this.game.trails && art.trail
        ? new TrailView(this.game.trails, { ...art.trail, sheet, map: art.map, rig: art.rig, ...(art.wild ? { wild: art.wild } : {}), textures: art.textures, reducedMotion: art.reducedMotion }, () => app.screen)
        : null;
    this.stepListeners.add((events) => {
      for (const e of events) if (e.type === 'trail') this.trail?.onEvents(e.events);
    });
    this.night = new Night(app.stage, this.camera, () => this.mapView.lamps());
    if (this.trail) app.stage.addChild(this.trail.root);
    warmGraphics(app);
    for (const kid of this.game.state.world.kids) this.addView(kid);

    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    // A press on empty ground pans the map; a press on a kid picks it up (the kid
    // handler stops propagation, so this only sees ground presses).
    app.stage.on('pointerdown', (e) => this.startPan(e));
    app.stage.on('globalpointermove', (e) => this.onPointerMove(e));
    app.stage.on('pointerup', (e) => this.endPointer(e, 'drop'));
    app.stage.on('pointerupoutside', (e) => this.endPointer(e, 'drop'));
    app.stage.on('pointercancel', (e) => this.endPointer(e, 'cancelDrag'));
    // Pixi doesn't forward a native pointercancel (e.g. the OS taking over a touch) to the
    // stage, which would leave the kid held forever (Codex review, PR #5).
    app.canvas.addEventListener('pointercancel', (e) => {
      if (this.drag && e.pointerId === this.drag.pointerId) this.cancelActiveDrag();
      if (this.decorating.holds(e.pointerId)) this.decorating.cancel();
      if (this.cam.isPanning(e.pointerId)) this.cam.dropPan();
      if (this.cam.isPinching(e.pointerId)) this.cam.dropPinch();
    });
    // A click listener makes the map a tap target in its own right. Otherwise a touch's
    // fat-finger adjustment moves a tap on a kid just under the HUD onto the nearest stat chip
    // (owner bug, kids at the top of the screen). Pixi handles the press itself.
    app.canvas.addEventListener('click', () => {});
    // A mouse wheel zooms about the pointer (desktop and tests; D-071).
    app.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.inputPaused || this.drag || this.decorating.dragging || this.cam.isPinching()) return;
        const r = app.canvas.getBoundingClientRect();
        // Lines and pages to CSS px, or a line-counting wheel (Firefox's) barely zooms (Codex review, PR #83).
        const dy = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? r.height : 1);
        this.cam.zoomAt(e.clientX - r.left, e.clientY - r.top, this.cam.factor * Math.exp(-dy * WHEEL_ZOOM));
      },
      { passive: false },
    );

    this.layout();
    this.centerOn(art.map.play.camera[0], art.map.play.camera[1]);
    app.renderer.on('resize', () => this.layout());
    app.ticker.add((t) => this.frame(t.deltaMS / 1000));
  }

  /** Calls `fn` with every sim event, after the scene has handled it. */
  listen(fn: (e: GameEvent) => void): void {
    this.listeners.add(fn);
  }

  /**
   * Calls `fn` when a kid press resolves: 'drag' once it can no longer be a tap (moved 8 px,
   * held 220 ms, a second finger or a view change), 'tap' when it opens the card. Sounds
   * follow this, not the sim's pick-up, so a tap never sounds like a pick-up.
   */
  listenGesture(fn: (kind: 'drag' | 'tap') => void): void {
    this.gestureListeners.add(fn);
  }

  /** A kid press that can no longer be a tap is a drag, from now. */
  private promoteToDrag(): void {
    if (!this.kidTap) return;
    this.kidTap = null;
    for (const fn of this.gestureListeners) fn('drag');
  }

  /**
   * The kid whose wish bubble is at a point on the screen (D-130), set by the HUD that draws them:
   * a tap there is a tap on that kid. `near`: within the bubble's 44 px target, not only on it.
   */
  bubbleAt: (x: number, y: number, near: boolean) => number | null = () => null;

  /** Calls `fn` when a kid on the map is tapped (GUI_MVP §18.1): its id. */
  /** Calls `fn` with the kids a tap could mean, nearest first, when it reached more than one (§20.1). */
  listenKidChoice(fn: (kidIds: number[]) => void): void {
    this.kidChoiceListeners.add(fn);
  }

  listenKidTap(fn: (kidId: number) => void): void {
    this.kidTapListeners.add(fn);
  }

  /** Calls `fn` when the visitor on the map is tapped (D-130). */
  listenVisitorTap(fn: () => void): void {
    this.visitorTapListeners.add(fn);
  }

  /** Calls `fn` when the kid waiting in the cottage's door is tapped (D-130). */
  listenStepTap(fn: () => void): void {
    this.stepTapListeners.add(fn);
  }

  /** Whether a press at (sx, sy) is on the kid in the door: at least 44 px each way. */
  private onStep(sx: number, sy: number): boolean {
    const s = this.step.shown;
    if (!s) return false;
    const z = this.cam.zoom;
    const reach = Math.max(TAP_TARGET / 2, s.half * z);
    return Math.hypot(sx - (s.x - this.cam.x) * z, sy - (s.y - this.cam.y) * z) <= reach;
  }

  /** Brings the cottage's door into the middle of the play band. */
  findStep(): void {
    const { x, y } = this.art.map.garden;
    this.showAt(x, y - 60);
  }

  /** The visitor as it is drawn now, in screen px, or null: its feet, its sides, and whether it stands and waits. */
  visitorOnScreen(): { who: string; x: number; y: number; left: number; top: number; right: number; bottom: number; ready: boolean } | null {
    const v = this.visitor?.shown;
    if (!v) return null;
    const z = this.cam.zoom;
    const [x, y] = [(v.x - this.cam.x) * z, (v.y - this.cam.y) * z];
    const [l, t, r, b] = v.box;
    return { who: v.who, x, y, left: x + l * z, top: y + t * z, right: x + r * z, bottom: y + b * z, ready: v.ready };
  }

  /** What to look at to see the visitor, world units; null: nobody is here. */
  visitorSpot(): { x: number; y: number } | null {
    const { here } = this.game.state.visitors;
    const at = here && VISITOR_PLACE.spots[here.spot];
    return at ? { x: at.x, y: at.y - 60 } : null;
  }

  /** Brings the visitor into the middle of the play band, or as near as the map goes. */
  findVisitor(): void {
    const at = this.visitorSpot();
    if (at) this.showAt(at.x, at.y);
  }

  /** The screen between what covers its top and its bottom, CSS px. */
  get playBand(): { top: number; bottom: number } {
    return { top: this.cam.insets.top, bottom: this.app.screen.height - this.cam.insets.bottom };
  }

  /** A picture of a visitor that fits `width` by `height` CSS px (D-130). */
  visitorPicture(who: string, width: number, height: number): HTMLCanvasElement {
    const name = `visitor_${who}_rest`;
    if (!this.mapView.sheet.has(name)) return document.createElement('canvas');
    const s = this.mapView.sheet.sprite(name);
    const b = s.getLocalBounds();
    const k = Math.min(width / b.width, height / b.height);
    const cut = this.app.renderer.extract.canvas({ target: s, frame: new Rectangle(b.x, b.y, b.width, b.height), resolution: k * Math.min(3, window.devicePixelRatio || 1) }) as HTMLCanvasElement;
    s.destroy();
    cut.style.width = `${b.width * k}px`;
    cut.style.height = `${b.height * k}px`;
    return cut;
  }

  /** Whether a point on the screen is on the visitor's name, by whoever draws it (the HUD). */
  visitorNameAt: (x: number, y: number) => boolean = () => false;

  /** Whether a press at (sx, sy) is on the visitor: at least 44 px each way, unless not `grown`. */
  private onVisitor(sx: number, sy: number, grown = true): boolean {
    const v = this.visitorOnScreen();
    if (!v?.ready) return false;
    if (this.visitorNameAt(sx, sy)) return true;
    const [cx, cy] = [(v.left + v.right) / 2, (v.top + v.bottom) / 2];
    const least = grown ? TAP_TARGET : 0;
    return Math.abs(sx - cx) <= Math.max(least, v.right - v.left) / 2 && Math.abs(sy - cy) <= Math.max(least, v.bottom - v.top) / 2;
  }

  /** Whether the visitor's drawing covers this kid at (sx, sy): the press is the visitor's (Codex review). */
  private underVisitor(kidId: number, sx: number, sy: number): boolean {
    const v = this.visitorOnScreen();
    const here = this.game.state.visitors.here;
    const kid = this.game.state.world.kids.find((k) => k.id === kidId);
    if (!v?.ready || !here || !kid || !VISITOR_PLACE.spots[here.spot] || kid.y >= VISITOR_PLACE.spots[here.spot]!.y) return false;
    const [rx, ry] = [(v.right - v.left) / 2, (v.bottom - v.top) / 2];
    return ((sx - v.left - rx) / rx) ** 2 + ((sy - v.top - ry) / ry) ** 2 < 1;
  }

  /** Calls `fn` when a plot on the map is tapped (GUI_MVP §15.2): its 0-based index. */
  /** Calls `fn` with the bought field a tap landed on (D-069, GUI_MVP §22.2). */
  listenFieldTap(fn: (field: number) => void): void {
    this.fieldTapListeners.add(fn);
  }

  /** A tap on a kid farming in a field: its card (GUI_MVP §22.2, §22.6). */
  listenWorkerTap(fn: (kidId: number) => void): void {
    this.workerTapListeners.add(fn);
  }

  listenPlotTap(fn: (plot: number) => void): void {
    this.plotTapListeners.add(fn);
  }

  /** Calls `fn` every frame with what the Send home overlay should show (D-048). */
  listenHome(fn: (v: HomeView) => void): void {
    this.homeListeners.add(fn);
  }

  /** Every frame: the recipe a release would make, or null (D-083, GUI_MVP §25). */
  listenRecipe(fn: (v: RecipeView | null) => void): void {
    this.recipeListeners.add(fn);
  }

  /** The recipe shown now, and whether the partner mark is drawn: it has a loop to show (tests). */
  get recipeShown(): { view: RecipeView | null; mark: boolean } {
    return { view: this.recipeNow, mark: this.partnerMark.getLocalBounds().width > 0 };
  }

  /** The state of the plot or field under a held kid (tests). */
  get homeState(): HomeState {
    return this.targets.state;
  }

  /** A gesture is under way on the map: a kid held, a pan or a pinch (§27.4: nothing interrupts it). */
  get busy(): boolean {
    return !!this.drag || this.decorating.dragging || this.cam.gesture;
  }

  /** Calls `fn` after each drawn frame: screen overlays that follow kids (map nicknames, D-091). */
  listenFrame(fn: () => void): void {
    this.frameListeners.add(fn);
  }

  /**
   * Every kid drawn now, in screen CSS px (D-091, §27.7): where each one's feet are drawn
   * (lifted while held), its lifetime box there and its nickname (empty without one); the
   * visible map band between the HUD and the tray; what a name must never cover (the partner
   * mark); and the finger, while a kid is held. Farming kids stand on their pads.
   */
  namedOnScreen(): {
    kids: { id: number; name: string; feet: { x: number; y: number }; box: { left: number; top: number; right: number; bottom: number }; held: boolean }[];
    band: { left: number; top: number; right: number; bottom: number };
    exclusions: { left: number; top: number; right: number; bottom: number }[];
    finger: { x: number; y: number } | null;
  } {
    const out: ReturnType<MapScene['namedOnScreen']>['kids'] = [];
    const add = (id: number, name: string | undefined, at: { x: number; y: number }, box: { left: number; top: number; right: number; bottom: number }, held: boolean) => {
      const feet = this.camera.toGlobal(at);
      const a = this.camera.toGlobal({ x: at.x + box.left, y: at.y + box.top });
      const b = this.camera.toGlobal({ x: at.x + box.right, y: at.y + box.bottom });
      out.push({ id, name: name ?? '', feet: { x: feet.x, y: feet.y }, box: { left: a.x, top: a.y, right: b.x, bottom: b.y }, held });
    };
    for (const k of this.game.state.world.kids) {
      const view = this.views.get(k.id);
      if (view) add(k.id, k.name, view.root.position, k.box, this.drag?.kidId === k.id);
    }
    for (const f of this.game.state.fields) {
      for (const w of f.workers) {
        const at = this.fieldsView?.feetOf(w.id);
        if (at) add(w.id, w.name, at, this.game.boxOf(w.look, w.type), false);
      }
    }
    const { width, height } = this.app.screen;
    const exclusions: { left: number; top: number; right: number; bottom: number }[] = [];
    // Every ready plot's checked sign (§27.6), as drawn at this zoom (Codex review round 2, #114).
    this.game.state.plots.forEach((plot, i) => {
      if (!this.game.plotReady(plot)) return;
      const r = readySignRect(this.plotsView.signSides, this.art.map.plots[i]!, this.cam.zoom);
      const a = this.camera.toGlobal({ x: r.left, y: r.top });
      const b = this.camera.toGlobal({ x: r.right, y: r.bottom });
      exclusions.push({ left: a.x, top: a.y, right: b.x, bottom: b.y });
    });
    // The partner mark while a held kid is over a partner (D-083): its whole outline.
    if (this.partnerMark.getLocalBounds().width > 0) {
      const r = this.partnerMark.getBounds();
      exclusions.push({ left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height });
    }
    return { kids: out, band: { left: 0, top: this.cam.insets.top, right: width, bottom: height - this.cam.insets.bottom }, exclusions, finger: this.drag ? { ...this.dragScreen } : null };
  }

  /** Calls `fn` once per sim step with all of that step's events (GUI feedback batches them). */
  listenSteps(fn: (events: GameEvent[]) => void): void {
    this.stepListeners.add(fn);
  }

  /** A kid is being held: GUI feedback waits rather than covering the drag (GUI_MVP §2). */
  get dragging(): boolean {
    return this.drag !== undefined || this.decorating.dragging;
  }

  /** Calls `fn` after every offline catch-up (cold load or resume), with its report. */
  listenResume(fn: (report: OfflineReport) => void): void {
    this.resumeListeners.add(fn);
  }

  /**
   * Calls `fn` when a kid's view appears: at once, or after its costume loads (ROSTER-SCALE).
   * Feedback about a newborn waits for this, not for the sim event (Codex review, PR #35).
   */
  listenShown(fn: (kidId: number) => void): void {
    this.shownListeners.add(fn);
  }

  /** Test hook: what each plot shows on the map, as asset names. */
  get plotsShown(): string[] {
    return this.plotsView.shown();
  }

  /** Test hook: each plot's ripe glow and its ready sign's width in CSS px (§27.6). */
  get plotsReady(): { glow: boolean; signCss: number | null }[] {
    return this.plotsView.ready(this.cam.zoom);
  }

  /** Whether a kid is drawn now, or still exists waiting for its costume. */
  viewState(kidId: number): 'shown' | 'pending' | 'gone' {
    if (this.views.has(kidId)) return 'shown';
    return this.pendingViews.has(kidId) && this.game.state.world.kids.some((k) => k.id === kidId) ? 'pending' : 'gone';
  }

  /** Settles any held kid now (a cancelled touch), e.g. before the GUI layout shifts. */
  cancelDrag(): void {
    if (!this.drag) return;
    this.cancelActiveDrag();
    this.stepOnce(0);
  }

  /** The garden goes on unseen: births, fusions and arrivals there are not acted out later (Codex review, #179). */
  private get away(): boolean {
    return this.trail?.on ?? false;
  }

  /** Shows the trail in the garden's place, or the garden again. */
  watchTrail(on: boolean): void {
    if (!this.trail || on === this.trail.on) return;
    this.cancelDrag();
    if (on) {
      this.trail.open();
      // What was still coming to an end in the garden has ended when the player is back.
      for (const id of [...this.arriving.keys()]) this.arrived(id);
      for (const g of this.ghosts.splice(0)) g.view.destroy();
    } else this.trail.close();
    for (const c of this.app.stage.children) if (c !== this.trail.root) c.renderable = !on;
  }

  /** Queues a UI command (purchase, upgrade, bias) for the next sim step. */
  command(
    cmd: Extract<
      Command,
      { type: 'upgrade' | 'setBias' | 'instantSpawn' | 'respawn' | 'plant' | 'startGrowing' | 'harvest' | 'unplant' | 'emptyPlot' | 'unlockPlot' | 'feed' | 'name' | 'unlockField' | 'setFieldFood' | 'farm' | 'unfarm' | 'emptyField' | 'visitor' | 'trail' | DecorCommand['type'] }
    >,
  ): void {
    this.pending.push(cmd);
  }

  /**
   * The app is going away (lifecycle coordinator, plan §3): run whole pending sim steps,
   * discard the sub-step remainder, cancel any drag (leaving mid-drag is a cancelled
   * touch, plan §2) and stop ticking. Suspended time is credited only by `resume`.
   */
  suspend(): void {
    while (this.acc >= STEP) this.stepOnce();
    this.acc = 0;
    if (this.drag) this.cancelActiveDrag();
    this.decorating.cancel();
    // Apply the cancel now, with no time passing, so the save never holds a kid mid-air.
    if (this.pending.length) this.stepOnce(0);
    // Fingers on the map are dropped too: their pointerup may never arrive (Codex review, PRs #11, #83).
    this.cam.release();
    // Hidden: any dwell starts over (§15.1).
    this.targets.reset();
    this.app.ticker.stop();
  }

  /** Back from a suspension at wall-clock `now`: offline catch-up once, then tick again. */
  resume(now: number): OfflineReport {
    const report = this.game.reconcile(now);
    // Nobody is still on the way out of the cottage: they are where the game has them (Codex review, #165).
    for (const id of [...this.arriving.keys()]) this.arrived(id);
    // Kids wandered while away (D-053): they are found where they are, never seen sliding
    // there from where they were left.
    for (const k of this.game.state.world.kids) setPoint(this.prev, k.id, k.x, k.y);
    // Garden arrivals and sprouts alike need a view (Codex review, PR #72).
    for (const kid of report.spawned) this.addView(kid);
    this.app.ticker.start();
    for (const fn of this.resumeListeners) fn(report);
    return report;
  }

  /**
   * Releases costumes no kid has needed for a while (ROSTER-SCALE), except the Garden's
   * spawn pool, which comes back constantly. Absence is timed so a fusion that consumes the
   * last kid of a type and a respawn moments later don't thrash the loader.
   */
  private releaseUnused(now: number): void {
    // Kids on the map, kids farming (D-069) and a fusion's parents still on screen all need
    // their costumes: the app can sleep mid-fusion and wake past the limit (Codex review, PR #128).
    const present = this.present;
    present.clear();
    const posing = this.posingBefore;
    this.posingBefore = this.posing;
    this.posing = posing;
    posing.clear();
    for (const k of this.game.state.world.kids) {
      present.add(k.type);
      if (k.activity.kind === 'habit' || this.posed.has(k.id)) posing.add(k.type);
    }
    // As a habit begins: the frames may have gone to make room for others'.
    for (const type of posing) if (!this.posingBefore.has(type)) this.art.textures.wantPoses(type, posing);
    for (const f of this.game.state.fields) for (const w of f.workers) present.add(w.type);
    for (const g of this.ghosts) present.add(g.type);
    const inDoor = this.game.state.weatherKids.waiting[0];
    if (inDoor !== undefined) present.add(inDoor);
    for (const type of this.trail?.kinds ?? []) present.add(type);
    for (const type of this.art.textures.loadedTypes) {
      if (present.has(type) || this.resident.has(type)) {
        this.absentSince.delete(type);
        continue;
      }
      const since = this.absentSince.get(type);
      if (since === undefined) this.absentSince.set(type, now);
      else if (now - since >= RELEASE_AFTER_MS) {
        this.absentSince.delete(type);
        this.art.textures.release(type);
      }
    }
  }

  /** Where Find fields centres the view (Codex's farm_v2, GUI_MVP §22.2). */
  get farmCentre(): [number, number] | undefined {
    return this.art.farm?.findFieldsCentre;
  }

  /** Where "Find this field" centres the view: its bed and kids (§22.2). */
  fieldSite(i: number): { x: number; y: number } | undefined {
    const f = this.art.farm?.fields[i];
    return f && { x: f.worldGround[0], y: f.worldGround[1] - 118 };
  }

  /** Test hook: what each bought field shows (D-069). */
  get fieldsShown(): ReturnType<FieldsView['shown']> {
    return this.fieldsView?.shown() ?? [];
  }

  /** Test hook: decorations whose pictures are loaded now. */
  get loadedDecorations(): string[] {
    return this.art.textures.loadedDecorations;
  }

  /** Test hook: costume types currently loaded. */
  get loadedCostumes(): KidId[] {
    return this.art.textures.loadedTypes;
  }

  /** Test hook: world → screen (CSS px) for a kid's ground point. */
  screenPointOf(kidId: number): { x: number; y: number } | undefined {
    const view = this.views.get(kidId);
    // A farming kid: where it stands on its pad.
    const at = view ? view.root.position : this.fieldsView?.feetOf(kidId);
    if (!at) return undefined;
    const p = this.camera.toGlobal(at);
    return { x: p.x, y: p.y };
  }

  /** Debug/test hook (only exposed with `?debug=1`): place a kid at a world point. */
  debugAdd(type: string, x: number, y: number, look?: { body?: string; face?: string; scale?: number }): number {
    const kid = this.game.debugAddKid(type, x, y, look);
    this.addView(kid);
    return kid.id;
  }

  /** Debug hook (`?debug=1`): kids held on a clip frame for review captures (kid id → pose). */
  private readonly posed = new Map<number, { clip: string; t: number }>();

  /** Debug/test hook: hold kid `kidId` on `clip` at `t` seconds; `clip` null lets it go. */
  debugPose(kidId: number, clip: string | null, t = 0): void {
    if (clip === null) this.posed.delete(kidId);
    else this.posed.set(kidId, { clip, t });
  }

  /** Test hook: what a kid's view is drawing now (its clip's transform, body and face frames, marks). */
  drawnOf(kidId: number): KidRigView['drawn'] | undefined {
    return this.views.get(kidId)?.drawn;
  }

  /** Test hook: the clip a kid is showing and its running effects. */
  presentationOf(kidId: number): { clip: string; effects: string[] } | undefined {
    return this.views.get(kidId)?.presenting;
  }

  /**
   * How long after a first discovery its toast appears: when the discovery effect ends
   * (rig: discovery onComplete → toast). Immediately under reduced motion.
   */
  get discoveryToastDelayMs(): number {
    return this.art.reducedMotion ? 0 : (this.meetSeconds + clipLength(this.art.rig, 'discovery')) * 1000;
  }

  /** How long a fusion's parents stay on screen before the child shows (D-101); 0 under reduced motion. */
  private get meetSeconds(): number {
    return this.art.reducedMotion ? 0 : (this.art.rig.meetSeconds ?? 0);
  }

  /** Test hook: the fusion parents still on screen, on their way together. */
  get ghostCount(): number {
    return this.ghosts.length;
  }

  /** Debug hook (`?debug=1`): only the kids are drawn, on plain paper, so nothing covers one in a review capture. */
  debugPlainGround(): void {
    this.app.renderer.background.color = '#f4efe2';
    for (const c of this.app.stage.children) if (c !== this.camera) c.renderable = false;
    for (const c of this.camera.children) if (c !== this.kidLayer) c.renderable = false;
    for (const c of this.kidLayer.children) if (c.label !== KID) c.renderable = false;
  }

  /** Test hook: how many kids are drawn on the map that no longer are, or are drawn twice. */
  get strayCount(): number {
    const own = new Set<unknown>(this.ghosts.flatMap((g) => [g.view.root, g.view.under]));
    for (const k of this.game.state.world.kids) {
      const view = this.views.get(k.id);
      if (view) own.add(view.root).add(view.under);
    }
    for (const c of this.fieldsView?.kidsDrawn ?? []) own.add(c);
    if (this.step.kidDrawn) own.add(this.step.kidDrawn);
    return this.kidLayer.children.filter((c) => c.label === KID && !own.has(c)).length;
  }

  /** Test hook: world → screen for an arbitrary world point. */
  worldToScreen(x: number, y: number): { x: number; y: number } {
    const p = this.camera.toGlobal({ x, y });
    return { x: p.x, y: p.y };
  }

  /** Tells the camera how much of the screen the GUI overlays cover. */
  setInsets(top: number, bottom: number): void {
    this.cam.setInsets(top, bottom);
  }

  /** A picture of a decoration that fits `width` by `height` CSS px (D-130). */
  decorPicture(id: string, width: number, height: number): { canvas: HTMLCanvasElement; drawn: Promise<void> } {
    const b = this.decorationsView.boundsOf(id);
    const [w, h] = [b.right - b.left, b.bottom - b.top];
    const k = Math.min(width / w, height / h);
    const resolution = k * Math.min(3, window.devicePixelRatio || 1);
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [Math.ceil((w + 4) * resolution), Math.ceil((h + 4) * resolution)];
    canvas.style.width = `${w * k}px`;
    canvas.style.height = `${h * k}px`;
    const frame = new Rectangle(b.left - 2, b.top - 2, w + 4, h + 4);
    const draw = () =>
      this.decorationsView.whole(id, (all) => {
        const cut = this.app.renderer.extract.canvas({ target: all, frame, resolution }) as HTMLCanvasElement;
        canvas.getContext('2d')!.drawImage(cut, 0, 0, canvas.width, canvas.height);
      });
    // A few at a time: a page of them has every picture loaded only briefly.
    const turn = this.picturing.length < 6 ? Promise.resolve() : this.picturing[this.picturing.length - 6]!;
    const drawn = turn.then(draw);
    const over = drawn.catch(() => {});
    this.picturing.push(over);
    void over.then(() => this.picturing.splice(this.picturing.indexOf(over), 1));
    return { canvas, drawn };
  }

  /** The decorations of this map, by id: their names and seats. */
  get decorShapes(): MapData['play']['seats'] {
    return this.art.map.play.seats;
  }

  /** Brings what stands at (x, y) to the middle of what the player sees. */
  showAt(x: number, y: number): void {
    this.cam.zoomAround({ x, y }, this.cam.factor);
  }

  /** Moves the camera so world (x, y) is at the centre of the screen (clamped to the world). */
  centerOn(x: number, y: number): void {
    this.cam.centerOn(x, y);
  }

  /** The screen changed size. */
  private layout(): void {
    this.app.stage.hitArea = this.app.screen;
    this.cam.layout();
  }

  // --- Panning -------------------------------------------------------------

  private startPan(e: FederatedPointerEvent): void {
    if (this.startPinch(e)) return;
    if (this.decorating.on) {
      this.startArranging(e);
      return;
    }
    // A second pointer is never a tap.
    if (this.cam.panning) this.tap = null;
    if (this.drag) this.promoteToDrag();
    if (this.drag || this.cam.panning || this.inputPaused) return;
    // A press near a kid drawn smaller than 44 CSS px picks it up: its target is at least that
    // each way (§16.1, first for Minis; now for any kid, as at far zoom, D-071). Its own body,
    // any other kid's and real soil all come first: they took the press already.
    // Several can hold the press: a drag takes the nearest; a tap asks which (§20.1).
    // On a wish's bubble it is that kid's tap, whoever stands near (D-130; Codex review, #172).
    const { x, y } = e.global;
    const bubble = this.bubbleAt(x, y, false);
    // A visitor's own picture and name come before a kid's grown target too (Codex review, #176).
    const small = bubble === null && !this.onVisitor(x, y, false) ? this.smallKidsAt(this.toWorld(e)) : [];
    if (small.length) {
      // Kids farming near the press join a tap's choice; only an on-map kid is dragged (§22.2).
      const working = this.fieldsView?.workersNear(e.global, TAP_TARGET) ?? [];
      this.startDrag(small[0]!, e, [...small, ...working]);
      return;
    }
    // A press that stops a moving map is no tap: the camera was moving (§15.2).
    this.tap = !this.cam.coasting ? { pointerId: e.pointerId, x, y, t: performance.now(), view: this.cam.key(), wishing: bubble ?? this.bubbleAt(x, y, true) } : null;
    this.cam.startPan(e.pointerId, e.global, performance.now());
  }

  /**
   * The small kids whose pickup targets hold world point `p`, nearest centre first, then the
   * lower id (GUI_MVP §§16.1, 20.1): a kid drawn under 44 CSS px either way has its box grown
   * to at least that, about its centre. Never over real soil. Only for picking up: drops and
   * fusions use the drawn box.
   */
  private smallKidsAt(p: { x: number; y: number }): number[] {
    if (this.plotAt(p, 0) !== null) return [];
    // A bought field's own bed (and its farming kids) comes before any pickup halo (§20.1).
    if (this.art.farm && fieldAt(this.art.farm, this.game.state.fields.length, p, this.cam.zoom, 0) !== null) return [];
    const min = TAP_TARGET / this.cam.zoom;
    const hits: { id: number; d: number }[] = [];
    for (const k of this.game.state.world.kids) {
      if (!this.views.has(k.id)) continue;
      if (k.box.right - k.box.left >= min && k.box.bottom - k.box.top >= min) continue;
      const at = this.drawn.get(k.id) ?? k;
      const cx = at.x + (k.box.left + k.box.right) / 2;
      const cy = at.y + (k.box.top + k.box.bottom) / 2;
      const hw = Math.max(k.box.right - k.box.left, min) / 2;
      const hh = Math.max(k.box.bottom - k.box.top, min) / 2;
      if (Math.abs(p.x - cx) > hw || Math.abs(p.y - cy) > hh) continue;
      hits.push({ id: k.id, d: Math.hypot(p.x - cx, p.y - cy) });
    }
    return hits.sort((a, b) => a.d - b.d || a.id - b.id).map((h) => h.id);
  }

  /** The unlocked plot at world point `p`, its target at least `min` CSS px each way. */
  private plotAt(p: { x: number; y: number }, min: number): number | null {
    return plotAt(this.art.map.plots, this.plotsView.signSides, this.game.state.plots.length, p, this.cam.zoom, min, (i) => this.game.plotReady(this.game.state.plots[i]!));
  }

  // --- Pinch-zoom (D-071) ---------------------------------------------------

  /** The player's zoom on top of the fitted zoom, in [ZOOM_MIN, ZOOM_MAX]. */
  get zoom(): number {
    return this.cam.factor;
  }

  /** The world point at the centre of the play band, between the HUD and the navigation (§19.1). */
  bandCentre(): { x: number; y: number } {
    return this.cam.bandCentre();
  }

  /** Zooms to `factor` (clamped) with world point `at` at the play band's centre (Map view, §20.1). */
  zoomAround(at: { x: number; y: number }, factor: number): void {
    this.cam.zoomAround(at, factor);
  }

  /** The Garden as Find Garden frames it: its building's drawn top down to its outlet (§20.1). */
  get gardenFrame(): { x: number; top: number; bottom: number } {
    return { x: this.art.map.garden.x, top: this.mapView.cottage.top, bottom: this.art.map.play.outlet[1] };
  }

  /**
   * Find Garden (§20.1), at the current zoom: the Garden's frame centred in the play band if
   * it fits, else the building first (Codex review, PR #87).
   */
  findGarden(): void {
    const { x, top, bottom } = this.gardenFrame;
    const band = this.cam.bandHeight;
    this.zoomAround({ x, y: bottom - top <= band ? (top + bottom) / 2 : top + band / 2 }, this.cam.factor);
  }

  /** Zooms to `factor` (clamped), keeping the world point under screen (sx, sy) where it is. */
  zoomAt(sx: number, sy: number, factor: number): void {
    this.cam.zoomAt(sx, sy, factor);
  }

  /**
   * A second finger starts a pinch (D-071) when the first is panning, or pressing a kid that
   * is still only a press (within the tap window): that kid goes back untouched, never a tap
   * or a drag. A kid already being dragged keeps its drag; a third finger is ignored.
   * Returns whether `e` was taken.
   */
  private startPinch(e: FederatedPointerEvent): boolean {
    if (this.inputPaused) return false;
    // A second finger during a drag resets every dwell, for good this gesture: a release over a
    // plot or a field then keeps the kid (§22.4; Codex review, #90).
    if (this.drag && e.pointerId !== this.drag.pointerId) {
      this.drag.interrupted = true;
      this.targets.reset();
    }
    if (this.cam.isPinching()) return true;
    // A press past its tap window is a drag even if no frame has promoted it yet (Codex review, PR #83).
    this.promoteExpiredTap();
    let first: { id: number; x: number; y: number } | undefined;
    const pan = this.cam.panning;
    if (pan && e.pointerId !== pan.pointerId) first = { id: pan.pointerId, x: pan.x, y: pan.y };
    else if (this.drag && this.kidTap && e.pointerId !== this.drag.pointerId) {
      first = { id: this.drag.pointerId, x: this.dragScreen.x, y: this.dragScreen.y };
      this.cancelActiveDrag();
    } else if (this.decorating.pressing && e.pointerId !== this.decorating.pressing.id) {
      first = this.decorating.pressing;
      this.decorating.cancel();
    }
    if (!first) return false;
    this.tap = null;
    this.cam.startPinch(first, { id: e.pointerId, x: e.global.x, y: e.global.y });
    return true;
  }

  private movePan(e: FederatedPointerEvent): void {
    // Within 8 px a press may still be a tap: the map holds still. Crossing it pans.
    if (this.tap && Math.hypot(e.global.x - this.tap.x, e.global.y - this.tap.y) <= TAP_SLOP) {
      this.cam.holdPan(e.global, performance.now());
      return;
    }
    this.tap = null;
    this.cam.movePan(e.global, performance.now());
  }

  /**
   * A kid's view, now if its costume is loaded, else as soon as it is (ROSTER-SCALE).
   * `onDrawn` runs once, with the view, when it exists: start its spawn or effects there.
   */
  private addView(kid: Kid, onDrawn?: (view: KidRigView) => void): void {
    if (this.art.textures.ready(kid.type)) {
      const view = this.createView(kid);
      onDrawn?.(view);
      return;
    }
    const pending = {};
    this.pendingViews.set(kid.id, pending);
    this.loadCostume(
      kid.type,
      () => this.pendingViews.get(kid.id) === pending, // not consumed while loading
      () => {
        this.pendingViews.delete(kid.id);
        const live = this.game.state.world.kids.find((k) => k.id === kid.id);
        if (!live) return;
        const view = this.createView(live);
        onDrawn?.(view);
      },
    );
  }

  /**
   * Loads a kind's costume. A failed load is retried with backoff while it is still `wanted`, so a
   * transient fetch failure never leaves a kid invisible for good (Codex review, PR #35).
   */
  private loadCostume(type: KidId, wanted: () => boolean, done: () => void): void {
    const attempt = (delay: number) => {
      this.art.textures.ensure(type).then(
        () => {
          if (wanted()) done();
        },
        () => {
          if (wanted()) window.setTimeout(() => attempt(Math.min(delay * 2, 30_000)), delay);
        },
      );
    };
    attempt(1000);
  }

  private createView(kid: Kid): KidRigView {
    const view = new KidRigView(kid, this.art.rig, this.art.textures.map, this.art.reducedMotion, this.art.wild);
    // Ahead of its first habit, so it starts with them.
    this.art.textures.wantPoses(kid.type, this.posing);
    view.root.eventMode = 'static';
    view.root.cursor = 'grab';
    view.root.on('pointerdown', (e) => {
      e.stopPropagation(); // a kid press is a pickup, never a pan
      // A second finger, on a kid or not, pinches instead (D-071).
      if (this.decorating.on) return this.startPan(e);
      if (this.startPinch(e)) return;
      if (!this.drag && this.underVisitor(kid.id, e.global.x, e.global.y)) return this.startPan(e);
      // Nor part of a tap: a finger on a kid cancels a plot tap in progress (Codex review, PR #72),
      // and a second finger cancels a kid tap.
      this.tap = null;
      if (this.drag) this.promoteToDrag();
      this.startDrag(kid.id, e);
    });
    // Where it stands, until its first frame places it: `screenPointOf` may be asked before that.
    view.root.position.set(kid.x, kid.y);
    this.views.set(kid.id, view);
    setPoint(this.prev, kid.id, kid.x, kid.y);
    view.under.visible = false;
    this.kidLayer.addChild(view.under, view.root);
    for (const fn of this.shownListeners) fn(kid.id);
    return view;
  }

  private removeView(kidId: number): void {
    this.arrived(kidId);
    this.pendingViews.delete(kidId);
    this.drawn.delete(kidId);
    this.views.get(kidId)?.destroy();
    this.views.delete(kidId);
    this.prev.delete(kidId);
  }

  /**
   * A fusion's parent leaves the sim but stays on screen for `meetSeconds` (D-101): its view
   * becomes a ghost that slides from where it was drawn toward the child's spot. A ghost is
   * decoration: it takes no press, and nothing else knows it. It sets off once `cue` says the
   * child is drawn, or after GHOST_WAIT.
   */
  private ghostView({ id: kidId, type }: Pick<Kid, 'id' | 'type'>, to: { x: number; y: number }, cue: { childDrawn: boolean }): void {
    const view = this.views.get(kidId);
    if (!view || this.meetSeconds <= 0) {
      this.removeView(kidId);
      return;
    }
    this.arrived(kidId);
    const from = this.drawn.get(kidId) ?? { x: view.root.position.x, y: view.root.position.y };
    this.pendingViews.delete(kidId);
    this.drawn.delete(kidId);
    this.views.delete(kidId);
    this.prev.delete(kidId);
    view.root.eventMode = 'none';
    view.under.visible = false;
    this.ghosts.push({ type, view, from: { x: from.x, y: from.y }, to, t: 0, waited: 0, cue });
    view.updateGhost(from.x, from.y, 0);
  }

  /** A kid comes out of the cottage: the door opens, and it walks to where it is in the game. */
  private arrive(view: KidRigView, kid: Kid): void {
    // Its spot must lie before the door for a walk out to make sense (a full lawn can push it far),
    // with nobody on the way: kids never overlap (D-039), so then it just appears there.
    const { x, y } = this.art.map.garden;
    if (this.still || kid.y < y + 60 || Math.hypot(kid.x - x, kid.y - y) > ARRIVE_REACH || !this.wayOutFree(kid)) {
      view.play('spawn');
      return;
    }
    // As much of it as is drawn, hat and arms too, has to come through the door. Measured before
    // the doorway masks it: a mask counts in its bounds.
    // Its first frame is drawn before that: until then its parts aren't in their places.
    view.update(kid.x, kid.y, kid.activity, false, 0);
    const b = view.root.getLocalBounds();
    const k = this.mapView.cottage.fit({ left: b.minX, right: b.maxX, top: b.minY });
    const door = new Graphics();
    door.eventMode = 'none';
    this.mapView.cottage.doorway(door);
    this.kidLayer.addChild(door);
    view.root.mask = door;
    this.arriving.set(kid.id, { t: 0, door, k });
  }

  /** Where a kid on its way out to `to` is, `u` (0 to 1) of the way through its walk. */
  private wayOut(to: { x: number; y: number }, u: number): { x: number; y: number } {
    // It sets off softly and slows as it gets there; the first of it is straight out of the door.
    const k = ease(u);
    const { x, y } = this.art.map.garden;
    return { x: x + (to.x - x) * k * k, y: y - 14 + (to.y - y + 14) * k };
  }

  /** Whether no kid stands on a newborn's way out, nor can wander onto it meanwhile. */
  private wayOutFree(kid: Kid): boolean {
    const room = this.game.wanderSpeed * (ARRIVE_WAIT + ARRIVE_WALK);
    const others = this.game.state.world.kids.filter((k) => k.id !== kid.id && !k.held);
    for (let i = 0; i <= 12; i++) {
      const at = this.wayOut(kid, i / 12);
      if (others.some((k) => {
        const { dx, dy } = gaps(rectAt(kid.box, at.x, at.y), kidRect(k));
        return dx < room && dy < room;
      })) return false;
    }
    return true;
  }

  /** Whether another kid (one the player just put down) is where an arriving one is drawn. */
  private metOnTheWay(kid: Kid, at: { x: number; y: number }, drawn: ReadonlyMap<number, { x: number; y: number }>): boolean {
    const mine = rectAt(kid.box, at.x, at.y);
    return this.game.state.world.kids.some((k) => {
      if (k.id === kid.id || k.id === this.drag?.kidId || this.arriving.has(k.id)) return false;
      const p = drawn.get(k.id) ?? k;
      return intersects(mine, rectAt(k.box, p.x, p.y));
    });
  }

  /** How far up kid `k`, drawn at `at`, may jump: no kid's drawing ever comes into another's (D-039; Codex review, #175). */
  private roomAbove(k: Kid, at: { x: number; y: number }, drawn: ReadonlyMap<number, { x: number; y: number }>): number {
    const others = this.game.state.world.kids.filter((o) => o.id !== k.id && o.id !== this.drag?.kidId);
    return roomAbove(rectAt(k.box, at.x, at.y), others.map((o) => { const p = drawn.get(o.id) ?? o; return rectAt(o.box, p.x, p.y); }));
  }

  /** The kid is out, or was picked up on its way. */
  private arrived(kidId: number): void {
    const a = this.arriving.get(kidId);
    if (!a) return;
    this.arriving.delete(kidId);
    const view = this.views.get(kidId);
    if (view) {
      view.root.mask = null;
      view.root.tint = 0xffffff;
    }
    a.door.destroy();
  }

  /** Where an arriving kid is drawn on its way to `to`. */
  private walkOut(a: { t: number; door: Graphics; k: number }, to: { x: number; y: number }, view: KidRigView, dt: number): void {
    a.t += dt;
    const { y } = this.art.map.garden;
    const u = Math.min(1, Math.max(0, (a.t - ARRIVE_WAIT) / ARRIVE_WALK));
    const at = this.wayOut(to, u);
    this.mapView.cottage.openFor(at.y < y + 70 ? 0.25 : 0);
    // Its feet are over the sill, and it is no wider than the door: nothing more to hide.
    if (at.y > y - 6 && view.root.mask) {
      view.root.mask = null;
      // No longer a mask, it would be drawn as the white shape it is.
      a.door.visible = false;
    }
    view.update(at.x, at.y, WALKING, false, dt);
    // It stands behind the door until that is open, then steps out over the sill, a little nearer.
    const out = ease((a.t - ARRIVE_WAIT) / 0.34);
    // Small in the doorway, it comes up to its size as it steps nearer.
    view.carry({ x: 0, y: 0, k: a.k + (1 - a.k) * ease((at.y - y + 6) / 62), lean: 0, squash: 0, shift: 0 });
    view.root.zIndex = out > 0 ? Math.max(at.y, y + COTTAGE_FRONT + 1) : y + COTTAGE_FRONT / 2;
    // Out of the warm dark of the house.
    const lit = ease((a.t - ARRIVE_WAIT / 2) / 0.89);
    const part = (dark: number) => Math.round(dark + (255 - dark) * lit);
    view.root.tint = (part(184) << 16) | (part(145) << 8) | part(117);
  }

  /** Puts the marks behind each kid (a sleeper's z's) under the kids they rise past. */
  private placeMarks(): void {
    const standing = this.standing;
    standing.length = 0;
    for (const view of this.views.values()) standing.push(view.root);
    for (const view of this.views.values()) {
      view.under.visible = view.marksUnder;
      if (!view.under.visible) continue;
      view.under.position.copyFrom(view.root.position);
      // A z ends about 1.2 kid boxes above the feet, at any size of kid.
      view.under.zIndex = marksDepth(view.root, standing, view.under.scale.y * this.art.rig.canvas[1] * 1.25);
    }
  }

  /** Moves the fusion ghosts together and ends the ones whose moment is over. */
  private updateGhosts(dt: number): void {
    const total = this.meetSeconds;
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i]!;
      if (total > 0 && !g.cue.childDrawn && g.t === 0 && g.waited < GHOST_WAIT) {
        g.waited += dt;
        continue;
      }
      g.t += dt;
      if (total <= 0 || g.t >= total) {
        g.view.destroy();
        this.ghosts.splice(i, 1);
        continue;
      }
      // Slow off the mark, fast into the puff; they stop short of each other.
      const k = (g.t / total) ** 2 * GHOST_REACH;
      g.view.updateGhost(g.from.x + (g.to.x - g.from.x) * k, g.from.y + (g.to.y - g.from.y) * k, g.t);
    }
  }

  // --- Input -------------------------------------------------------------

  private toWorld(e: FederatedPointerEvent): { x: number; y: number } {
    // Uses the camera transform of the last rendered frame: what you see is what you hit.
    const p = this.camera.toLocal(e.global);
    return { x: p.x, y: p.y };
  }

  /**
   * Arranging the garden (D-130): a press takes hold of the decoration in the hand, or it pans, and
   * a tap picks one out. Kids are left alone: the bench they sit on is what is meant.
   */
  private startArranging(e: FederatedPointerEvent): void {
    // A second finger lets go of what the first one drags.
    if (this.decorating.dragging) return this.decorating.cancel();
    this.tap = null;
    if (this.cam.panning || this.inputPaused) return;
    if (this.decorating.press(e.pointerId, e.global)) return this.cam.stopCoasting();
    if (!this.cam.coasting) this.tap = { pointerId: e.pointerId, x: e.global.x, y: e.global.y, t: performance.now(), view: this.cam.key(), wishing: null };
    this.cam.startPan(e.pointerId, e.global, performance.now());
  }

  private startDrag(kidId: number, e: FederatedPointerEvent, candidates?: number[]): void {
    if (this.drag || this.cam.panning || this.inputPaused) return; // one gesture at a time; none under a sheet
    this.cam.stopCoasting();
    this.dragScreen = { x: e.global.x, y: e.global.y };
    const kid = this.game.state.world.kids.find((k) => k.id === kidId);
    if (!kid) return;
    const w = this.toWorld(e);
    // If this kid was just dropped and the sim hasn't applied it yet, that landing
    // spot is where it really is: cancelling must return it there (Codex review, PR #5).
    const start = this.placing.get(kidId) ?? { x: kid.x, y: kid.y };
    this.placing.delete(kidId);
    this.arrived(kidId);
    const pressed = this.views.get(kidId);
    if (pressed) pressed.root.tint = 0xffffff;
    this.drag = { kidId, pointerId: e.pointerId, startX: start.x, startY: start.y, x: w.x, y: w.y - HOLD_LIFT, spot: start };
    // A new gesture starts with no dwell (§13.1), on the Garden or any field (Codex review, #90).
    this.targets.reset();
    this.pending.push({ type: 'pickUp', kidId });
    this.views.get(kidId)?.pickedUp();
    this.kidTap = { pointerId: e.pointerId, kidId, x: e.global.x, y: e.global.y, t: performance.now(), view: this.cam.key(), ...(candidates && candidates.length > 1 ? { candidates } : {}) };
  }

  private onPointerMove(e: FederatedPointerEvent): void {
    if (this.paused) return;
    if (this.cam.isPinching(e.pointerId)) {
      this.cam.movePinch(e.pointerId, e.global);
      return;
    }
    if (this.cam.isPanning(e.pointerId)) {
      this.movePan(e);
      return;
    }
    if (this.decorating.holds(e.pointerId)) return this.decorating.move(e.global);
    if (!this.drag || e.pointerId !== this.drag.pointerId) return;
    if (this.kidTap && Math.hypot(e.global.x - this.kidTap.x, e.global.y - this.kidTap.y) > TAP_SLOP) this.promoteToDrag();
    this.dragScreen = { x: e.global.x, y: e.global.y };
    const w = this.toWorld(e);
    this.targets.move(w);
    this.drag.x = w.x;
    this.drag.y = w.y - HOLD_LIFT;
  }

  private endPointer(e: FederatedPointerEvent, kind: 'drop' | 'cancelDrag'): void {
    if (this.cam.isPinching(e.pointerId)) {
      this.cam.endPinch(e.pointerId, !this.inputPaused, performance.now());
      return;
    }
    if (this.cam.isPanning(e.pointerId)) {
      const tap = this.tap;
      this.tap = null;
      if (kind === 'drop' && tap && !this.inputPaused && performance.now() - tap.t <= TAP_MS && Math.hypot(e.global.x - tap.x, e.global.y - tap.y) <= TAP_SLOP && this.cam.key() === tap.view) {
        this.cam.dropPan();
        if (this.decorating.on) {
          const site = this.decorating.at(e.global);
          if (site !== null) this.decorating.select(site);
          return;
        }
        if (tap.wishing !== null) {
          for (const fn of this.kidTapListeners) fn(tap.wishing);
          return;
        }
        if (this.onVisitor(e.global.x, e.global.y)) {
          for (const fn of this.visitorTapListeners) fn();
          return;
        }
        if (this.onStep(e.global.x, e.global.y)) {
          for (const fn of this.stepTapListeners) fn();
          return;
        }
        // A farming kid first: an actual kid's hit comes before its field's (§20.1, §22.2).
        const worker = this.fieldsView?.workerAt(e.global) ?? null;
        if (worker !== null) {
          for (const fn of this.workerTapListeners) fn(worker);
          return;
        }
        // Rechecked at release, where the finger is now (§15.2).
        const at = this.toWorld(e);
        const plot = this.plotAt(at, 44);
        if (plot !== null) {
          for (const fn of this.plotTapListeners) fn(plot);
          return;
        }
        // Else a bought field (D-069, GUI_MVP §22.2): its own bed; then a farming kid's 44 px
        // target (one opens its card, several ask which); then the field's own 44 px target.
        const farm = this.art.farm;
        const bought = this.game.state.fields.length;
        const bed = farm ? fieldAt(farm, bought, at, this.cam.zoom, 0) : null;
        if (bed !== null) {
          for (const fn of this.fieldTapListeners) fn(bed);
          return;
        }
        const working = this.fieldsView?.workersNear(e.global, TAP_TARGET) ?? [];
        if (working.length === 1) for (const fn of this.workerTapListeners) fn(working[0]!);
        else if (working.length > 1) for (const fn of this.kidChoiceListeners) fn(working);
        if (working.length) return;
        const field = farm ? fieldAt(farm, bought, at, this.cam.zoom) : null;
        if (field !== null) for (const fn of this.fieldTapListeners) fn(field);
        return;
      }
      this.cam.endPan(kind === 'drop', performance.now());
      return;
    }
    if (this.decorating.holds(e.pointerId)) return this.decorating.release(kind === 'cancelDrag');
    this.endDrag(e, kind);
  }

  private endDrag(e: FederatedPointerEvent, kind: 'drop' | 'cancelDrag'): void {
    if (!this.drag || e.pointerId !== this.drag.pointerId) return;
    const tap = this.kidTap;
    this.kidTap = null;
    if (kind === 'cancelDrag') {
      this.cancelActiveDrag();
      return;
    }
    // A tap on a kid: put it back untouched, and open its card (GUI_MVP §18.1). The view must
    // be as it was at the press: a camera or viewport change makes it something else.
    if (tap && performance.now() - tap.t <= TAP_MS && Math.hypot(e.global.x - tap.x, e.global.y - tap.y) <= TAP_SLOP && this.cam.key() === tap.view) {
      this.cancelActiveDrag();
      for (const fn of this.gestureListeners) fn('tap');
      if (tap.candidates) for (const fn of this.kidChoiceListeners) fn(tap.candidates);
      else for (const fn of this.kidTapListeners) fn(tap.kidId);
      return;
    }
    // Not a tap after all: a drag that never sounded gets its pick-up now, then its drop.
    if (tap) for (const fn of this.gestureListeners) fn('drag');
    const w = this.toWorld(e);
    // Released over a plot or a field: planted, farming, or kept on the map, put down clear
    // of partners, never fusing (§§13.1, 22.4). Exactly one command is ever sent.
    const release = this.targets.release(w, this.clock);
    if (release?.to === 'map') {
      this.cancelActiveDrag(true);
      return;
    }
    if (release) {
      const { kidId, spot } = this.drag;
      this.pending.push(release.to === 'plot' ? { type: 'plant', kidIds: [kidId], plot: release.plot } : { type: 'farm', field: release.field, kidIds: [kidId], ...(release.food ? { food: release.food } : {}) });
      this.placing.set(kidId, spot);
      this.views.get(kidId)?.dropped();
      this.endHeld();
      return;
    }
    // Released over a decoration with a free slot (D-090): into the slot nearest the finger.
    // A full one is just ground: the kid lands beside it as anywhere else.
    const seat = dropSlot(this.game.state.world, this.game.sites, w, this.drag.kidId);
    if (seat) {
      const { kidId } = this.drag;
      this.finishDrag({ type: 'drop', kidId, x: seat.slot.x, y: seat.slot.y, pointer: { x: w.x, y: w.y } });
      return;
    }
    this.drag.x = w.x;
    this.drag.y = w.y - HOLD_LIFT;
    this.resolveHeld();
    // Put down at the nearest free place to where it floated (D-083, GUI_MVP §25.3), moving
    // nobody. Kids it touches there (their drawn boxes) travel with the command, so a seen
    // touch can fuse, and so does the kid under the finger at release (D-051).
    const target = this.dropTargetAt(w);
    const { kidId } = this.drag;
    // Inside the visible band, so a kid let go near an edge never lands behind the HUD or the
    // tray (Codex review, #103).
    const held = this.game.state.world.kids.find((k) => k.id === kidId);
    const visible = held ? this.game.landingSpot(kidId, this.drag.spot.x, this.drag.spot.y, this.drawn, this.visibleLimit(held)) : null;
    // No free place in sight: onto a partner it fuses all the same (the kid goes); any other
    // release goes back where it came from, safely, rather than out of sight (Codex review, #103).
    const fuses = target !== undefined && this.game.dropResult(kidId, target) !== null;
    if (!visible && !fuses) {
      this.cancelActiveDrag(true);
      return;
    }
    const spot = visible ?? this.drag.spot;
    const kid = held;
    const slack = this.game.touchSlack;
    // In the sim's order: it tries the pairs as they come.
    const seen = kid
      ? this.game.state.world.kids.filter((other) => {
          const at = this.drawn.get(other.id);
          return other.id !== kidId && !!at && touching(rectAt(kid.box, spot.x, spot.y), rectAt(other.box, at.x, at.y), slack);
        })
      : [];
    this.finishDrag({ type: 'drop', kidId, x: spot.x, y: spot.y, touching: seen.map((k) => k.id), ...(target === undefined ? {} : { target }) });
  }

  /**
   * The kid under the finger at world point `p` (D-051). None over a plot or a field, where the
   * drop goes in instead (§15.1). Only kids that are drawn: one still waiting
   * for its costume is invisible, so it can't be a target (Codex review, PR #66).
   */
  private dropTargetAt(p: { x: number; y: number }): number | undefined {
    if (!this.drag) return undefined;
    if (this.targets.covers(p)) return undefined;
    const boxes = new Map(this.game.state.world.kids.filter((k) => this.views.has(k.id)).map((k) => [k.id, k.box]));
    return kidUnder(p, this.drawn, boxes, this.drag.kidId);
  }

  /** The kid a release would try the held kid with right now (D-051), for the highlight and tests. */
  get dropTarget(): number | null {
    return this.drag?.target ?? null;
  }

  /**
   * The held kid is let go (drop, cancel, consumed, suspended): its recipe preview and mark
   * clear at once, not a frame later, before any sheet opens or the ticker stops (§25.1;
   * Codex review, #103).
   */
  private endHeld(): void {
    this.drag = undefined;
    this.updateRecipe();
  }

  /**
   * The partner mark and the recipe view (D-083, GUI_MVP §25): only while the held kid is
   * over a kid a recipe joins it with, rechecked every frame against the current kids.
   */
  private updateRecipe(): void {
    const g = this.partnerMark;
    g.clear();
    const view = this.recipeView();
    this.recipeNow = view;
    if (!view || !this.drag || this.drag.target === undefined) {
      this.markSince = null;
    } else {
      // A new mark fades in over 80 ms; a change of partner keeps the opacity (§25.1).
      this.markSince ??= this.clock;
      const target = this.game.state.world.kids.find((k) => k.id === this.drag!.target)!;
      const at = this.drawn.get(target.id) ?? target;
      const z = this.cam.zoom;
      const o = MARK.offset / z;
      const [x0, y0, x1, y1] = [at.x + target.box.left - o, at.y + target.box.top - o, at.x + target.box.right + o, at.y + target.box.bottom + o];
      const r = Math.min(MARK.corner / z, (x1 - x0) / 4, (y1 - y0) / 4);
      const mid = (x0 + x1) / 2;
      // A loose hand-drawn loop: the top bows 1 px up, the bottom 1 px down.
      const loop = () =>
        g
          .moveTo(x0 + r, y0)
          .quadraticCurveTo(mid, y0 - 2 / z, x1 - r, y0)
          .arcTo(x1, y0, x1, y0 + r, r)
          .lineTo(x1, y1 - r)
          .arcTo(x1, y1, x1 - r, y1, r)
          .quadraticCurveTo(mid, y1 + 2 / z, x0 + r, y1)
          .arcTo(x0, y1, x0, y1 - r, r)
          .lineTo(x0, y0 + r)
          .arcTo(x0, y0, x0 + r, y0, r)
          .closePath();
      loop().stroke({ width: MARK.paper / z, color: MARK.paperColour, cap: 'round', join: 'round' });
      loop().stroke({ width: MARK.ink / z, color: MARK.inkColour, cap: 'round', join: 'round' });
      g.alpha = this.art.reducedMotion ? 1 : Math.min(1, (this.clock - this.markSince) / MARK.entryMs);
    }
    for (const fn of this.recipeListeners) fn(view);
  }

  /** What a release would make now, if the held kid is over a partner (§25.1). */
  private recipeView(): RecipeView | null {
    if (!this.drag || this.drag.target === undefined || this.inputPaused) return null;
    const kids = this.game.state.world.kids;
    const held = kids.find((k) => k.id === this.drag!.kidId);
    const partner = kids.find((k) => k.id === this.drag!.target);
    if (!held || !partner) return null;
    const result = this.game.dropResult(held.id, partner.id);
    if (result === null) return null;
    const box = (x: number, y: number, b: Kid['box']): ScreenBox => {
      const a = this.camera.toGlobal({ x: x + b.left, y: y + b.top });
      const c = this.camera.toGlobal({ x: x + b.right, y: y + b.bottom });
      return { left: a.x, top: a.y, right: c.x, bottom: c.y };
    };
    const at = this.drawn.get(partner.id) ?? partner;
    return {
      parents: [
        { type: held.type, look: held.look },
        { type: partner.type, look: partner.look },
      ],
      result,
      found: this.game.state.discoveredKids.includes(result),
      pointer: { x: this.dragScreen.x, y: this.dragScreen.y },
      held: box(this.drag.spot.x, this.drag.spot.y, held.box),
      target: box(at.x, at.y, partner.box),
    };
  }

  /**
   * Where a kid's ground point may be for its whole silhouette to show between the HUD and the
   * tray, in world units. If the band is shorter than the kid, its top stays just below the HUD
   * rather than an impossible limit being ignored (Codex review, PR #15).
   */
  private visibleLimit(kid: Kid): { minX: number; minY: number; maxX: number; maxY: number } {
    const z = this.cam.zoom;
    const { width, height } = this.app.screen;
    const limit = {
      minX: this.cam.x - kid.box.left,
      maxX: this.cam.x + width / z - kid.box.right,
      minY: this.cam.y + this.cam.insets.top / z - kid.box.top,
      maxY: this.cam.y + (height - this.cam.insets.bottom) / z - kid.box.bottom,
    };
    if (limit.minY > limit.maxY) limit.maxY = limit.minY;
    if (limit.minX > limit.maxX) limit.maxX = limit.minX;
    return limit;
  }

  /** Keeps the held kid inside the visible play area, where the finger holds it (D-083). */
  private resolveHeld(): void {
    if (!this.drag) return;
    // Keep the held kid's whole silhouette inside the visible play area (between HUD and
    // tray), so it can't disappear behind the GUI while the finger is near an edge.
    // The free-spot search is limited to that area too: otherwise scenery (e.g. the Garden)
    // can push the nearest free spot up behind the HUD (Codex review, PR #15).
    const kid = this.game.state.world.kids.find((k) => k.id === this.drag!.kidId);
    const limit = kid && this.visibleLimit(kid);
    if (limit) {
      this.drag.x = Math.min(limit.maxX, Math.max(limit.minX, this.drag.x));
      this.drag.y = Math.min(limit.maxY, Math.max(limit.minY, this.drag.y));
    }
    // The held kid floats over the other kids and scenery (D-083, GUI_MVP §25.1): drawn where
    // the finger holds it, never pushed to a free spot while held, and pushing nobody. The
    // release finds the nearest free place (endDrag).
    this.drag.noRoom = false;
    this.drag.spot = { x: this.drag.x, y: this.drag.y };
  }

  /** The held kid's silhouette box on screen (CSS px), from where the finger wants it. */
  private heldScreenBox(): { top: number; bottom: number } | undefined {
    if (!this.drag) return undefined;
    const kid = this.game.state.world.kids.find((k) => k.id === this.drag!.kidId);
    if (!kid) return undefined;
    const z = this.cam.zoom;
    const wantY = this.camera.toLocal(this.dragScreen).y - HOLD_LIFT;
    return { top: (wantY + kid.box.top - this.cam.y) * z, bottom: (wantY + kid.box.bottom - this.cam.y) * z };
  }

  /** `safe`: the kid is put down clear of recipe partners, with a newborn's grace (§22.4). */
  private cancelActiveDrag(safe = false): void {
    // A cancelled press resolves as nothing: never a tap, never a later drag (Codex review).
    this.kidTap = null;
    this.targets.reset();
    if (!this.drag) return;
    const { kidId, startX, startY } = this.drag;
    this.finishDrag({ type: 'cancelDrag', kidId, x: startX, y: startY, ...(safe ? { safe } : {}) });
  }

  private finishDrag(cmd: Extract<Command, { type: 'drop' | 'cancelDrag' }>): void {
    if (!this.drag) return;
    this.pending.push(cmd);
    // Draw the kid exactly where the sim will put it until the command is applied
    // (Codex review, PR #5): the same free-spot answer, so it never jumps or overlaps.
    // Into a decoration's slot (D-090), exactly there: the slot is inside the decoration. A
    // sitter's cancelled drag goes back to its seat, if still free (Codex review round 4, #121).
    const seat = cmd.type === 'drop' && cmd.pointer !== undefined;
    const back = cmd.type === 'cancelDrag' ? this.game.restoredSeat(cmd.kidId) : null;
    const spot = back ?? (seat ? null : this.game.landingSpot(cmd.kidId, cmd.x, cmd.y, this.drawn)) ?? { x: cmd.x, y: cmd.y };
    this.placing.set(this.drag.kidId, spot);
    this.views.get(this.drag.kidId)?.dropped();
    this.endHeld();
  }

  // --- Frame loop --------------------------------------------------------

  /** A kid press held past 220 ms, or under a view that changed, is a drag (§18.1). */
  private promoteExpiredTap(): void {
    if (this.kidTap && (performance.now() - this.kidTap.t > TAP_MS || this.cam.key() !== this.kidTap.view)) this.promoteToDrag();
  }

  /** Draws the decorations where they stand now (D-130); the robins mind them too. */
  private followGarden(): void {
    const { decor, world } = this.game.state;
    if (!this.decorationsView.follow(decor.placed)) return;
    this.birdsView.settle(
      decor.placed.find((p) => p?.id === 'bird_bath') ?? null,
      world.obstacles.filter((o) => o.site !== undefined).map((o) => o.box),
    );
  }

  private frame(dt: number): void {
    this.clock += dt * 1000;
    this.promoteExpiredTap();
    this.updateCamera(dt);
    this.releaseUnused(performance.now());
    // Clamp long frames (tab switch) so the sim never spirals. Long absences are
    // offline catch-up's job (M3), not the frame loop's.
    this.acc += Math.min(dt, 0.25);
    while (this.acc >= STEP && !this.debugHoldSteps) {
      this.stepOnce();
      this.acc -= STEP;
    }
    if (this.debugHoldSteps) this.acc = 0;
    // Out on the trail with the friends: the garden goes on, unseen (D-137).
    if (this.trail?.on) {
      this.trail.update(dt, this.acc);
      for (const fn of this.frameListeners) fn();
      return;
    }
    const alpha = this.acc / STEP;
    // This frame's drawn positions first (interpolated, overlap-free), then the held kid
    // resolves against exactly those (Codex review, PR #14), then everything is drawn.
    const kids = this.game.state.world.kids;
    // The game's scenery, bought fields' bays included.
    this.followGarden();
    this.decorating.frame(dt);
    const drawn = this.positions.resolve(kids, this.prev, alpha, this.placing, this.game.state.world.obstacles);
    if (this.drag) {
      this.resolveHeld();
      this.drag.target = this.dropTargetAt(this.camera.toLocal(this.dragScreen));
    }
    this.updateRecipe();
    // The wind and the water (null: reduced motion holds them still), and the outlines' redraw.
    const wind = this.still ? null : this.clock / 1000;
    const boil = this.art.boil && !this.still ? boilVariant(this.clock) : null;
    this.plotsView.update(this.game.state.plots, this.game.growSeconds, this.cam.zoom, wind, dt);
    this.fieldsView?.update(this.game.state.fields, dt, wind, boil);
    this.decorationsView.update(wind, dt, (site) => {
      const rider = kids.find((k) => k.activity.kind === 'visit' && k.activity.site === site && k.activity.phase === 'stay' && this.drag?.kidId !== k.id);
      if (!rider) return null;
      const others = kids
        .filter((k) => k !== rider)
        .map((k) => {
          const inHand = this.drag?.kidId === k.id ? this.drag.spot : null;
          const at = inHand ?? drawn.get(k.id) ?? k;
          return { x: at.x, y: at.y, box: k.box, held: inHand !== null };
        });
      return { rider, others };
    });
    const home = this.targets.update(this.clock);
    for (const fn of this.homeListeners) fn(home);
    // Motion marks only when the player is zoomed in enough to read them (D-100).
    const marks = this.cam.factor >= (this.art.rig.marksMinZoom ?? 0);
    for (const k of kids) {
      const view = this.views.get(k.id);
      if (!view) continue;
      view.marksShown = marks;
      view.boil(boil);
      const pose = this.posed.get(k.id);
      if (pose) {
        const at = drawn.get(k.id) ?? k;
        view.updatePosed(at.x, at.y, pose.clip, pose.t);
        continue;
      }
      if (this.drag?.kidId === k.id) {
        view.update(this.drag.spot.x, this.drag.spot.y, k.activity, true, dt);
        continue;
      }
      // In a decoration's slot (D-090): its clip, between the decoration's back and front.
      const v = k.activity.kind === 'visit' && k.activity.phase === 'stay' ? k.activity : null;
      const site = v ? this.game.sites[v.site] : undefined;
      const order = site && v ? site.slots.findIndex((s) => s.id === v.slot) : -1;
      if (v && site && order >= 0) {
        const slot = site.slots[order]!;
        const water = this.art.map.play.seats[site.id]!.water;
        const wet = water === undefined ? null : this.decorationsView.bathe(v.site, order, k.id, k.x, k.y, water, view.root, wind);
        // Its hands are on the water while it hits it: the clip's second frame.
        view.updateVisiting(k.x, k.y, slot.clip, this.decorationsView.slotDepth(v.site, order), performance.now(), dt, wet ? (wet.hit > 0.31 ? 0.15 : 0) : undefined);
        const ride = wet ? { x: 0, y: wet.bob, k: 1, lean: 0, squash: 0, shift: 0 } : this.decorationsView.ride(v.site);
        if (ride) view.carry(ride);
        continue;
      }
      // Only the dragged kid is drawn held: one just let go is released from that moment,
      // even before the sim applies its drop (Codex review, PR #24).
      const at = drawn.get(k.id) ?? k;
      const arriving = this.arriving.get(k.id);
      if (arriving) {
        this.walkOut(arriving, at, view, dt);
        // Someone was put down on its way: it is at its place at once, as with no way out.
        const met = this.metOnTheWay(k, view.root.position, drawn);
        if (met || arriving.t >= ARRIVE_WAIT + ARRIVE_WALK) this.arrived(k.id);
        if (!met) {
          // A tap, a drop and a halo find it where it is seen, not where it is going (Codex review, #165).
          drawn.set(k.id, { x: view.root.x, y: view.root.y });
          continue;
        }
        view.play('spawn');
      }
      view.update(at.x, at.y, k.activity, false, dt);
      // Leaning with the gusts, and jumping in a puddle it stands in (D-130).
      const standing = k.activity.kind === 'pause' || k.activity.kind === 'look';
      const m = wind !== null && (standing || k.activity.kind === 'walk') ? this.weather?.move(k.id, at.x, at.y, 0.36 * (k.box.right - k.box.left), standing, () => this.roomAbove(k, at, drawn), wind) : null;
      if (m) view.weather(m.lean, m.squash, m.lift);
      // Sitting down, getting up, or just let go over a seat: on the decoration, not behind it.
      const seat = this.seatOf(k, at);
      if (seat !== null) view.root.zIndex = Math.max(view.root.zIndex, seat);
    }
    this.decorationsView.settle();
    this.placeMarks();
    this.updateMap(wind, dt);
    // Rares follow where their kid is drawn, held or not.
    this.marked.length = 0;
    for (const k of kids) {
      const special = this.game.isSpecial(k.type);
      const rare = this.game.isRare(k.type);
      if (!rare && !special && !k.happy) continue;
      if (!this.views.has(k.id)) continue;
      const at = this.drag?.kidId === k.id ? this.drag.spot : (drawn.get(k.id) ?? k);
      // On its way out of the cottage, or on the swing, its marks go where it is drawn.
      const moved = this.arriving.has(k.id) || k.activity.kind === 'visit' ? this.views.get(k.id)!.root : null;
      this.mark(k.id, rare, special, moved?.position ?? at, k.box, k.look.scale, !!k.happy, moved?.rotation, moved?.scale.x);
    }
    // Farming kids keep their marks where they stand: the happy sun, a rare's sparkle (§22.6;
    // Codex review, #90).
    for (const f of this.game.state.fields) {
      for (const w of f.workers) {
        const special = this.game.isSpecial(w.type);
        const rare = this.game.isRare(w.type);
        if (!rare && !special && !w.happiness) continue;
        const at = this.fieldsView?.feetOf(w.id);
        if (!at) continue;
        this.mark(w.id, rare, special, at, this.game.boxOf(w.look, w.type), w.look.scale, !!w.happiness);
      }
    }
    this.rareLayer.update(this.marked, this.cam.zoom, this.clock, this.isAlive);
    this.updateGhosts(dt);
    for (const fn of this.frameListeners) fn();
  }

  /** How deep the seat is that kid `k`, drawn at `at`, is getting onto or off, or null. */
  private seatOf(k: Kid, at: { x: number; y: number }): number | null {
    const { sites } = this.game;
    const depth = (site: number, order: number) => (order < 0 ? null : this.decorationsView.slotDepth(site, order));
    const v = k.activity;
    if (v.kind === 'visit' && v.phase !== 'approach') return depth(v.site, sites[v.site]?.slots.findIndex((s) => s.id === v.slot) ?? -1);
    if (!this.placing.has(k.id)) return null;
    for (const [i, s] of sites.entries()) {
      const order = s.slots.findIndex((q) => q.x === at.x && q.y === at.y);
      if (order >= 0) return depth(i, order);
    }
    return null;
  }

  /** The map's own frame: the wind, the water, the cottage, and what fades over a kid behind it. */
  private updateMap(wind: number | null, dt: number): void {
    const { width, height } = this.app.screen;
    const z = this.cam.zoom;
    const view = { left: this.cam.x, top: this.cam.y, right: this.cam.x + width / z, bottom: this.cam.y + height / z };
    const behind = this.behind;
    behind.length = 0;
    // A kid in the doorway isn't behind the cottage: nothing fades for it.
    const add = (x: number, y: number, face: { x: number; y: number }, site: number | null) => behind.push({ x, y, faceX: x + face.x, faceY: y + face.y, site });
    for (const k of this.game.state.world.kids) {
      const v = this.views.get(k.id);
      // One just let go is behind nothing until the sim has put it down: maybe on this very bench (owner, D-129).
      if (!v || this.drag?.kidId === k.id || this.placing.has(k.id) || this.arriving.has(k.id)) continue;
      // Nor is one that sits down on it or gets up from it.
      const seat = k.activity.kind === 'visit' && k.activity.phase !== 'approach' ? k.activity.site : null;
      add(v.root.x, v.root.y, v.faceAt, seat);
    }
    for (const f of this.game.state.fields) {
      for (const w of f.workers) {
        const at = this.fieldsView?.feetOf(w.id);
        const face = this.fieldsView?.faceOf(w.id);
        if (at && face) add(at.x, at.y, face, null);
      }
    }
    // The robins keep clear of every kid, one in the hand too.
    this.birdsView.update(dt, view, z * this.app.renderer.resolution, this.around(behind), wind === null);
    this.mapView.update(wind, dt, this.game.state.buildings.garden, view, behind);
    // The lit door goes out for a kid coming through it, too (D-045; Codex review, #166).
    for (const id of this.arriving.keys()) {
      const v = this.views.get(id);
      if (v) add(v.root.x, Math.max(v.root.y, this.mapView.cottage.cover.y), v.faceAt, null);
    }
    this.step.update(this.game.state.weatherKids.waiting[0] ?? null, this.arriving.size === 0, dt);
    const inDoor = this.step.shown;
    // It is drawn before the wall and its lights, so they stay lit behind it.
    if (inDoor) add(inDoor.x, this.mapView.cottage.cover.y + COTTAGE_FRONT + 1, inDoor.face, null);
    const { here } = this.game.state.visitors;
    this.visitor?.update(here && { who: here.who, ...VISITOR_PLACE.spots[here.spot]! }, wind, dt, this.visitorSeen);
    this.visitorSeen = false;
    this.updateWeather(wind, dt, view);
    this.night.update(width, height, dt, behind);
  }

  /** The sky over the garden as it is now: on the ground, on what stands there, in the wind and the windows. */
  private updateWeather(wind: number | null, dt: number, view: { left: number; top: number; right: number; bottom: number }): void {
    if (!this.weather) return;
    const now = this.game.state.accountedUntil;
    const { sky, from } = this.game.weather.at(now);
    // Back after a while: no puddle is still drying from before.
    if (now - this.skySeen > 5000) this.weather.reopen();
    this.skySeen = now;
    if (from !== this.skySince) {
      this.skySince = from;
      const before = Number.isFinite(from) ? this.game.weather.at(from - 1).sky : 'clear';
      this.afterRain = before === 'rain' || before === 'rainbow';
    }
    const rained = this.afterRain ? (now - from) / 1000 : Infinity;
    // Everybody that is drawn, wherever: one in the hand or being put down too, and a visitor.
    const all: { x: number; y: number }[] = this.around(this.behind);
    for (const id of [this.drag?.kidId, ...this.placing.keys()]) {
      const v = id === undefined ? undefined : this.views.get(id);
      if (v) all.push(v.root);
    }
    const guest = this.visitor?.shown;
    if (guest) all.push(guest);
    this.weather.update(sky, rained, wind, dt, view, this.night.level, all);
    blow(1 + 0.25 * this.weather.shown.breeze);
    this.mapView.fair = this.weather.fair;
    this.mapView.shine(this.weather.lit * (1 - this.night.level), dt, this.behind);
    // A kid and a visitor keep their own colours, and so does a light; the rest is washed like the ground.
    const { colour, alpha } = this.weather.washing;
    setWash(this.app.renderer, colour, alpha);
    for (const c of this.kidLayer.children) if (c.label !== KID && c.label !== VISITOR && c !== this.partnerMark) washAll(c);
  }

  /** Test hook: the weather as it is drawn. */
  get weatherShown(): { amount: Record<string, number>; wetness: number; lit: number; marks: Record<string, number>; puddles: { x: number; y: number }[]; jumping: number } | null {
    const w = this.weather;
    return w && { amount: { ...w.shown }, wetness: w.wetness, lit: w.lit, marks: w.inUse, puddles: w.puddleSpots.map(({ x, y }) => ({ x, y })), jumping: w.jumping };
  }

  /** Where a robin finds somebody: every kid as it is drawn, walking out of the cottage or in the hand too. */
  private around(kids: readonly Hidden[]): { x: number; y: number }[] {
    const all: { x: number; y: number }[] = [...kids];
    for (const id of this.arriving.keys()) {
      const v = this.views.get(id);
      if (v) all.push(v.root);
    }
    if (this.drag) all.push(this.drag.spot);
    return all;
  }

  /** Test hook: what the map's robins do. */
  get birdsShown(): ReturnType<BirdsView['shown']> {
    return this.birdsView.shown();
  }

  /** Adds a kid to this frame's `marked`. */
  private mark(id: number, rare: boolean, special: boolean, at: { x: number; y: number }, box: Box, scale: number, happy: boolean, lean = 0, grown = 1): void {
    const i = this.marked.length;
    const m = (this.markedPool[i] ??= { id, rare, special, x: 0, y: 0, box, scale, happy, lean, grown });
    m.id = id;
    m.rare = rare;
    m.special = special;
    m.x = at.x;
    m.y = at.y;
    m.box = box;
    m.scale = scale;
    m.happy = happy;
    m.lean = lean;
    m.grown = grown;
    this.marked.push(m);
  }

  /** Whether kid `id` is on the map or farming. */
  private readonly isAlive = (id: number): boolean =>
    this.game.state.world.kids.some((k) => k.id === id) || this.game.state.fields.some((f) => f.workers.some((w) => w.id === id));

  /** Test hook: the world's layers, bottom first, by label (unlabelled ones as ''). */
  get layerNames(): string[] {
    return this.camera.children.map((c) => c.label ?? '');
  }

  /** Test hook: which drawing of the boiling outlines shows, or null while they are still. */
  get boilShown(): number | null {
    return this.art.boil && !this.still ? boilVariant(this.clock) : null;
  }

  /** Test hook: how many things are faded over a kid now, how open the cottage's door is, and how large a kid in it is drawn. */
  get mapShown(): { faded: number; door: number; arriving: number; inDoor: number | null; onStep: { type: KidId; k: number } | null } {
    return { faded: this.mapView.scenery.faded, door: this.mapView.cottage.doorOpen, arriving: this.arriving.size, inDoor: this.arriving.values().next().value?.k ?? null, onStep: this.step.shown && { type: this.step.shown.type, k: this.step.shown.k } };
  }

  /** Test hook: the rares drawn now. */
  get raresShown(): ReturnType<RareLayer['shown']> {
    return this.rareLayer.shown();
  }

  /** One fixed sim step with the queued commands (dt 0 applies commands without time passing). */
  private stepOnce(dt: number = STEP): void {
    for (const k of this.game.state.world.kids) setPoint(this.prev, k.id, k.x, k.y);
    const events = this.game.step(this.pending.splice(0), dt);
    // Placed kids interpolate from where they were put down, so a kid that had to
    // slide off an occupied spot (D-039) visibly slides instead of teleporting.
    for (const [id, at] of this.placing) setPoint(this.prev, id, at.x, at.y);
    this.placing.clear();
    for (const e of events) this.handle(e);
    if (events.length) for (const fn of this.stepListeners) fn(events);
  }

  /** Pan inertia, and edge auto-scroll while a kid is held near a screen edge. */
  private updateCamera(dt: number): void {
    const step = Math.min(dt, 0.1);
    if (this.drag) {
      const { width, height } = this.app.screen;
      // Edge zones sit at the edges of the *visible* play area, inside the HUD and tray, and
      // shrink on short screens so a neutral middle always remains (Codex review, PR #15).
      // Horizontally they follow the finger; vertically they follow the held kid's own
      // silhouette (it floats above the finger), so it never hides behind the HUD.
      const zone = (span: number) => Math.max(8, Math.min(EDGE_ZONE, span / 4));
      const ramp = (into: number, z: number) => Math.min(1, Math.max(0, 1 - into / z));
      const zx = zone(width);
      const ex = -ramp(this.dragScreen.x, zx) + ramp(width - this.dragScreen.x, zx);
      const top = this.cam.insets.top;
      const bottom = height - this.cam.insets.bottom;
      const held = this.heldScreenBox();
      // The zones share what's left after the kid's own height, so a neutral band survives
      // even on short landscape screens.
      const zy = zone(bottom - top - (held ? held.bottom - held.top : 0));
      const ey = held ? -ramp(held.top - top, zy) + ramp(bottom - held.bottom, zy) : 0;
      // Over a target the map holds still, armed or not (GUI_MVP §§13.1, 15.1, 22.4).
      const overTarget = this.targets.holdsMap(this.camera.toLocal(this.dragScreen));
      // A press that may still be a tap on the kid (§18.1) never moves the map.
      const maybeTap = this.kidTap !== null && performance.now() - this.kidTap.t <= TAP_MS;
      if ((ex || ey) && !this.drag.noRoom && !overTarget && !maybeTap) {
        this.cam.moveBy(ex * EDGE_SPEED * step, ey * EDGE_SPEED * step);
        // The map moved under a still finger: keep the held kid under it.
        const w = this.camera.toLocal(this.dragScreen);
        this.drag.x = w.x;
        this.drag.y = w.y - HOLD_LIFT;
      }
      return;
    }
    this.cam.coast(step);
  }

  private handle(e: GameEvent): void {
    switch (e.type) {
      case 'spawned':
        this.addView(e.kid, (v) => void (this.away || (e.source === 'sprout' ? v.play('spawn') : this.arrive(v, e.kid))));
        // A rare or special newborn's burst, once it is on the map (GUI_MVP §15.5).
        if (!this.away && e.source === 'sprout' && (this.game.isRare(e.kid.type) || this.game.isSpecial(e.kid.type))) this.rareLayer.born(e.kid.id);
        break;
      case 'planted': {
        // Gone from the sim and the map at once (GUI_MVP §15.5: no ghost or wave); its plot
        // shows the new stamp.
        if (this.drag?.kidId === e.kid.id) this.endHeld();
        this.removeView(e.kid.id);
        break;
      }
      case 'unplanted':
        // Back from a plot by the Garden (D-074), as a sprout comes up; no burst.
        this.addView(e.kid, (v) => void (this.away || v.play('spawn')));
        break;
      case 'farming':
        // Off the map, into its field, at once (GUI_MVP §22.1): the field draws it from now.
        if (this.drag?.kidId === e.kid.id) this.endHeld();
        this.placing.delete(e.kid.id);
        this.removeView(e.kid.id);
        break;
      case 'unfarmed':
        // Back from a field by the Garden: the same kid, no birth or reveal (§22.5).
        this.addView(e.kid);
        break;
      case 'fused': {
        // The sim consumes the parents at once. On screen they stay a moment (D-101, motion v1):
        // they hop together into the puff, and the child, born where the sim resolved it,
        // stretches up out of it. Under reduced motion, or with a rig that has no such
        // moment, the parents vanish and the child is simply born (rig: fusion onStart).
        // The puff and the child share the parents' timeline, so the parents wait for the
        // child's costume when it is still loading (Codex review, PR #128).
        const meet = this.meetSeconds;
        const cue = { childDrawn: false };
        for (const p of e.parents) {
          if (this.drag?.kidId === p.id) this.endHeld();
          // Unseen, they are gone at once: left drawn, they stood there stuck for good (owner, D-140).
          if (this.away) this.removeView(p.id);
          else this.ghostView(p, { x: e.child.x, y: e.child.y }, cue);
        }
        this.addView(e.child, (child) => {
          cue.childDrawn = true;
          if (this.away) return;
          child.play(meet > 0 && this.art.rig.clips.fusion_child ? 'fusion_child' : 'spawn');
          child.startEffect('fusion');
          if (e.firstDiscovery) child.startEffect('discovery', meet);
        });
        break;
      }
      default:
        break;
    }
    for (const fn of this.listeners) fn(e);
  }
}
