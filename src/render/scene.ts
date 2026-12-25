import { Application, Container, FederatedPointerEvent, Graphics, Rectangle } from 'pixi.js';
import type { FarmData, KidRig, MapData, PlantingArt, WildData } from '../content/artData';
import type { Content, KidId } from '../content/types';
import { Game, type Ambient, type Command, type GameEvent, type LookTable, type OfflineReport, type PersistedState } from '../sim/game';
import { STEP, type Box, type Kid, type Obstacle, type Site } from '../sim/world';
import type { DecorationData } from '../content/artData';
import { DecorationsView } from './decorationsView';
import { dropSlot } from '../sim/visits';
import { DrawnPositions, rectAt, setPoint, touching } from '../sim/space';
import type { TextureStore } from './art';
import { buildMap } from './mapView';
import { BoilFilter, boilVariant } from './boil';
import { kidUnder } from './dropTarget';
import { plotAt, PlotsView, readySignRect } from './plotsView';
import { fieldAt, FieldsView } from './fieldsView';
import { RareLayer, type RareKid } from './rareView';
import { HomeTarget, type HomeSpec, type HomeState } from './homeTarget';
import { clipLength } from './presentation';
import { KidRigView } from './rigView';

/** Width of world shown across a portrait screen; height follows the screen's aspect (D-040). */
const VIEW_WIDTH = 1080;
/** On short/landscape screens, at least this much world height stays visible. */
const VIEW_MIN_HEIGHT = 1920;
/** Compact screens are at most this tall, CSS px (GUI_MVP §§3, 20.1). */
const COMPACT_HEIGHT = 520;
/** The fitted zoom's floor on compact landscape screens: 65 CSS px per 180 world units (§20.1). */
const LANDSCAPE_FIT_FLOOR = 65 / 180;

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
  obstacles: Obstacle[];
  /** Each food field's bay, in field order: scenery once bought (GUI_MVP §22.1). */
  fieldBays?: Obstacle[];
  /** Decorations kids use (D-090): where they are, and how they are drawn. */
  sites?: Site[];
  decorations?: DecorationData | undefined;
  /** Codex's food fields (farm_v1): how bought fields are drawn (GUI_MVP §22.1). */
  farm?: FarmData | undefined;
  reducedMotion: boolean;
  /** Whether the kids' outlines boil (D-108); reduced motion always stills them. */
  boil: boolean;
  /** The Garden's drop target (GUI_MVP §15.1, from Send home's §13): Codex's tokens and its ink. */
  home?: {
    target: HomeSpec;
    tether: { strokePx: number; dashPx: [number, number]; stopBeforeKidBoxPx: number };
    ink: string;
  } | undefined;
  /** Planting (D-061, GUI_MVP §15): Codex's plot art and its placement. */
  planting?: PlantingArt | undefined;
}

/** What the Send home overlay draws this frame, in screen (CSS px) coordinates. */
export interface HomeView {
  state: HomeState;
  target: { left: number; top: number; right: number; bottom: number };
  /** The raw pointer, while over the target. */
  point: { x: number; y: number } | null;
  /** The held kid's drawn silhouette box, while one is held. */
  held: { left: number; top: number; right: number; bottom: number } | null;
  /** The plot a release would add to (0-based) and the kids already in it (GUI_MVP §15.1). */
  plot: { index: number; count: number } | null;
  /** No plot takes kids: filled plots wait to be started (`full`), or all are growing. */
  busy: 'full' | 'growing' | null;
  /**
   * A food field under the finger instead of the Garden (D-069, GUI_MVP §22.4): which one,
   * its food and kids, and what a release would do: farm (`ok`, or `favourite`), or not.
   */
  field?: { index: number; food: string | null; foodName: string; count: number; limit: number; kind: 'ok' | 'favourite' | 'noFood' | 'hated' | 'full'; kidName: string };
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

/** How far above the finger a held kid floats, so the finger doesn't hide it (world units; y grows downward, so it is subtracted). */
const HOLD_LIFT = 70;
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
/**
 * Pinch-zoom range (D-071), as a factor on the fitted zoom (1080 units across a portrait
 * screen). Farthest: twice as much map each way, kids at about half size; nearest: twice.
 */
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2;
/** Mouse-wheel zoom per wheel pixel (desktop and tests). */
const WHEEL_ZOOM = 0.0015;
/** CSS px a wheel line counts for. */
const WHEEL_LINE_PX = 16;
/** Pan inertia decay rate per second (higher stops sooner). */
const PAN_FRICTION = 6;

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
      this.pan = undefined;
      this.pinch = undefined;
      this.panVelocity = { x: 0, y: 0 };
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
  /** Every kid, working or on the map: what the line boil redraws (D-108), in one pass. */
  private readonly drawnKids = new Container({ label: 'drawnKids' });
  private readonly boil: BoilFilter | null;
  /** Rare marks and sleeves, beneath every kid (GUI_MVP §16.1-16.2). */
  private readonly rareLayer: RareLayer;
  private readonly views = new Map<number, KidRigView>();
  /** Kids whose costume is still loading, each with the token of the load that will draw it. */
  private readonly pendingViews = new Map<number, object>();
  /**
   * The parents of a fusion, for the moment they stay on screen (D-101, rig `meetSeconds`):
   * gone from the sim, their views slide together into the puff and are then destroyed.
   */
  private readonly ghosts: { type: KidId; view: KidRigView; from: { x: number; y: number }; to: { x: number; y: number }; t: number; waited: number; cue: { childDrawn: boolean } }[] = [];
  /** Loaded costume types with no kid on the map, and since when (wall ms). */
  private readonly absentSince = new Map<KidId, number>();
  /** Types kept loaded however long they are absent: the Garden spawns them all the time. */
  private readonly resident: Set<KidId>;
  /** The plot and count the Garden target pointed at last frame; a change restarts the dwell. */
  private lastPlotKey = '';
  /** The held kid is over the target while every plot is busy: the map still holds still. */
  private overBusyHome = false;
  /** The plots on the map, if the art has them. */
  private readonly plotsView: PlotsView | null;
  private readonly fieldsView: FieldsView | null;
  private readonly decorationsView: DecorationsView | null;
  /** Test-only (`?debug=1`): no sim steps while set, so a frame shows what waits to be applied. */
  debugHoldSteps = false;
  /** Each bought field's drop target (§22.4): the Garden's dwell rules, on Codex's drag rect. */
  private fieldTargets: HomeTarget[] = [];
  /** What each field's dwell was started for (its food and places): a change starts it over (§22.4). */
  private readonly fieldDwellKeys = new Map<number, string>();

  /** Field `i`'s food and free places now, as its dwell sees them. */
  private fieldDwellKey(i: number): string {
    const f = this.game.state.fields[i];
    return f ? `${f.food}|${f.workers.length}` : '';
  }
  private readonly prev = new Map<number, Prev>();
  private readonly worldWidth: number;
  private readonly worldHeight: number;
  private readonly pending: Command[] = [];
  private drag: Drag | undefined;
  /** Last screen position of the dragging pointer, so edge scroll can keep the kid under it. */
  private dragScreen = { x: 0, y: 0 };
  /** Camera: world point at the screen's top-left, and world → CSS px scale. */
  private cam = { x: 0, y: 0, zoom: 1 };
  /**
   * Screen space covered by DOM overlays (HUD on top, tray at the bottom), in CSS px. The
   * camera may scroll this far past the world edges so nothing stays hidden underneath
   * (Codex review, PR #15).
   */
  private insets = { top: 0, bottom: 0 };
  /** Screen size the camera was last laid out for, to keep the view centre across resizes. */
  private laidOut = { width: 0, height: 0 };
  private pan: { pointerId: number; lastX: number; lastY: number; vx: number; vy: number; lastT: number } | undefined;
  /**
   * Two fingers on the map (D-071): where each is now, how far apart they started, the zoom
   * then, and the world point under their midpoint then, which stays under it.
   */
  private pinch: { points: Map<number, { x: number; y: number }>; startDist: number; startFactor: number; anchor: { x: number; y: number } } | undefined;
  /** The fitted zoom for this screen (`layout`), and the player's zoom on top of it. */
  private fitZoom = 1;
  private zoomFactor = 1;
  private panVelocity = { x: 0, y: 0 };
  /**
   * A ground press that may still be a tap on a plot (GUI_MVP §15.2): at most 220 ms and
   * 8 CSS px, with no camera move and no second pointer. Until it moves 8 px the map holds.
   */
  private tap: { pointerId: number; x: number; y: number; t: number; view: string } | null = null;
  private readonly plotTapListeners = new Set<(plot: number) => void>();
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
  /** The Garden's ground point, which the plots sit around. */
  private readonly gardenGround: { x: number; y: number };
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
  /** Send home (D-048): the Garden target, its tether layer, and kids on their way out. */
  private readonly home: HomeTarget | null;
  private readonly homeLayer = new Graphics();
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
  /** The view last frame, to tell when the map moved under the finger. */
  private lastView = '';
  /**
   * Whether the overlay can place the target's label (GUI_MVP §13.1); without room for it
   * the target is not offered. Set by the GUI.
   */
  homeFits: (target: HomeView['target'], held: HomeView['held']) => boolean = () => true;

  constructor(
    private readonly app: Application,
    content: Content,
    seed: number,
    private readonly art: SceneArt,
    /** A loaded save (plan §4) to continue instead of starting a new map. */
    saved?: PersistedState,
  ) {
    const [w, h] = art.map.worldSize;
    this.worldWidth = w;
    this.worldHeight = h;
    const [sx, sy] = art.map.garden.spawnOutlet;
    this.game = new Game(
      content,
      {
        bounds: { minX: 0, minY: 0, maxX: w, maxY: h },
        spawnAt: { x: sx, y: sy },
        obstacles: art.obstacles,
        fieldBays: art.fieldBays ?? [],
        sites: art.sites ?? [],
        looks: art.looks,
        ambient: art.ambient,
        // A new game is accounted up to now (plan §3), never from the epoch.
        now: Date.now(),
      },
      seed,
      saved,
    );
    this.resident = new Set(Object.keys(content.balance.spawnWeights));
    const [gx, gy] = art.map.garden.worldGround;
    this.gardenGround = { x: gx, y: gy };
    this.home = art.home ? new HomeTarget({ x: gx, y: gy }, art.home.target) : null;
    // The tether is drawn beneath kids (GUI_MVP §13.1) and takes no input.
    this.homeLayer.eventMode = 'none';
    // Plots sit on the ground after the Garden and below kids (GUI_MVP §15.2); no input.
    this.plotsView = art.planting ? new PlotsView(art.planting, { x: gx, y: gy }, art.textures.map) : null;
    if (this.plotsView) this.plotsView.root.eventMode = 'none';
    // Bought fields, their crops and their working kids (D-069). A costume still loading is
    // asked for; the kid is drawn once it's ready.
    this.fieldsView = art.farm
      ? new FieldsView(art.farm, art.rig, art.textures.map, art.reducedMotion, (type) => {
          if (art.textures.ready(type)) return true;
          void art.textures.ensure(type).catch(() => {});
          return false;
        }, (look, type) => this.game.boxOf(look, type), art.wild)
      : null;
    if (this.fieldsView) {
      this.fieldsView.root.eventMode = 'none';
      this.fieldsView.workers.eventMode = 'none';
    }
    // Decorations kids use (D-090): back layers under the kids, fronts sorted with them.
    this.decorationsView = art.decorations ? new DecorationsView(art.map, art.decorations, art.textures.map, this.kidLayer) : null;
    this.rareLayer = new RareLayer(art.textures.map, art.reducedMotion, art.rig);
    // The preference can change while the game is open: the rare layer follows it at once.
    const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.boil = art.boil ? new BoilFilter(art.rig.worldCanvasSize / art.rig.canvas[0]) : null;
    const still = (reduced: boolean) => {
      this.rareLayer.reducedMotion = reduced;
      if (this.boil) this.drawnKids.filters = reduced ? [] : [this.boil];
    };
    still(art.reducedMotion);
    motion?.addEventListener('change', (e) => still(e.matches));
    // A fixed area (cut to the screen when drawn), so Pixi doesn't measure every kid each frame.
    this.drawnKids.filterArea = new Rectangle(-this.worldWidth, -this.worldHeight, 3 * this.worldWidth, 3 * this.worldHeight);
    this.camera.addChild(
      buildMap(art.map, art.textures.map),
      ...(this.plotsView ? [this.plotsView.root] : []),
      ...(this.fieldsView ? [this.fieldsView.root] : []),
      ...(this.decorationsView ? [this.decorationsView.back] : []),
      this.homeLayer,
      this.rareLayer.root,
      this.drawnKids,
    );
    // Farming kids cover the marks behind them, as kids on the map do (§16; Codex review, #90).
    this.drawnKids.addChild(...(this.fieldsView ? [this.fieldsView.workers] : []), this.kidLayer);
    this.rareLayer.root.label = 'rareMarks';
    this.kidLayer.label = 'kids';
    // Above every kid but the held one (zIndex 1e6, rigView), and takes no input (§25.1).
    this.partnerMark.zIndex = 1e6 - 1;
    this.partnerMark.eventMode = 'none';
    this.partnerMark.label = 'partner';
    this.kidLayer.addChild(this.partnerMark);
    app.stage.addChild(this.camera);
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
      if (this.pan && e.pointerId === this.pan.pointerId) this.pan = undefined;
      if (this.pinch?.points.has(e.pointerId)) this.pinch = undefined;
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
        if (this.inputPaused || this.drag || this.pinch) return;
        const r = app.canvas.getBoundingClientRect();
        // Lines and pages to CSS px, or a line-counting wheel (Firefox's) barely zooms (Codex review, PR #83).
        const dy = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? r.height : 1);
        this.zoomAt(e.clientX - r.left, e.clientY - r.top, this.zoomFactor * Math.exp(-dy * WHEEL_ZOOM));
      },
      { passive: false },
    );

    this.layout();
    this.centerOn(art.map.camera.initialCentre[0], art.map.camera.initialCentre[1]);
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

  /** Calls `fn` when a kid on the map is tapped (GUI_MVP §18.1): its id. */
  /** Calls `fn` with the kids a tap could mean, nearest first, when it reached more than one (§20.1). */
  listenKidChoice(fn: (kidIds: number[]) => void): void {
    this.kidChoiceListeners.add(fn);
  }

  listenKidTap(fn: (kidId: number) => void): void {
    this.kidTapListeners.add(fn);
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

  /** The Send home target's state (tests). */
  get homeState(): HomeState {
    return this.home?.state ?? 'hidden';
  }

  /** A gesture is under way on the map: a kid held, a pan or a pinch (§27.4: nothing interrupts it). */
  get busy(): boolean {
    return !!(this.drag || this.pan || this.pinch);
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
    if (this.plotsView) {
      this.game.state.plots.forEach((plot, i) => {
        if (!this.game.plotReady(plot)) return;
        const r = readySignRect(this.art.planting!, this.gardenGround, i, this.cam.zoom);
        if (!r) return;
        const a = this.camera.toGlobal({ x: r.left, y: r.top });
        const b = this.camera.toGlobal({ x: r.right, y: r.bottom });
        exclusions.push({ left: a.x, top: a.y, right: b.x, bottom: b.y });
      });
    }
    // The partner mark while a held kid is over a partner (D-083): its whole outline.
    if (this.partnerMark.getLocalBounds().width > 0) {
      const r = this.partnerMark.getBounds();
      exclusions.push({ left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height });
    }
    return { kids: out, band: { left: 0, top: this.insets.top, right: width, bottom: height - this.insets.bottom }, exclusions, finger: this.drag ? { ...this.dragScreen } : null };
  }

  /** Calls `fn` once per sim step with all of that step's events (GUI feedback batches them). */
  listenSteps(fn: (events: GameEvent[]) => void): void {
    this.stepListeners.add(fn);
  }

  /** A kid is being held: GUI feedback waits rather than covering the drag (GUI_MVP §2). */
  get dragging(): boolean {
    return this.drag !== undefined;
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
  get plotsShown(): string[][] {
    return this.plotsView?.shown() ?? [];
  }

  /** Test hook: each plot's ripe glow and its ready sign's width in CSS px (§27.6). */
  get plotsReady(): { glow: boolean; signCss: number | null }[] {
    return this.plotsView?.ready(this.cam.zoom) ?? [];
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

  /** Queues a UI command (purchase, upgrade, bias) for the next sim step. */
  command(
    cmd: Extract<
      Command,
      { type: 'upgrade' | 'setBias' | 'instantSpawn' | 'respawn' | 'plant' | 'startGrowing' | 'harvest' | 'unplant' | 'emptyPlot' | 'unlockPlot' | 'feed' | 'name' | 'unlockField' | 'setFieldFood' | 'farm' | 'unfarm' | 'emptyField' }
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
    // Apply the cancel now, with no time passing, so the save never holds a kid mid-air.
    if (this.pending.length) this.stepOnce(0);
    // Panning is dropped too: its pointerup may never arrive (Codex review, PR #11).
    this.pan = undefined;
    // So is a pinch, for the same reason, or it would swallow every press after (Codex review, PR #83).
    this.pinch = undefined;
    // Hidden: any dwell starts over (§15.1).
    this.home?.reset();
    this.panVelocity = { x: 0, y: 0 };
    this.app.ticker.stop();
  }

  /** Back from a suspension at wall-clock `now`: offline catch-up once, then tick again. */
  resume(now: number): OfflineReport {
    const report = this.game.reconcile(now);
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
    for (const k of this.game.state.world.kids) present.add(k.type);
    for (const f of this.game.state.fields) for (const w of f.workers) present.add(w.type);
    for (const g of this.ghosts) present.add(g.type);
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

  /** Where "Find this field" centres the view: its soil and kids (ground y − 208, §22.2). */
  fieldSite(i: number): { x: number; y: number } | undefined {
    const f = this.art.farm?.fields[i];
    return f && { x: f.worldGround[0], y: f.worldGround[1] - 208 };
  }

  /** Test hook: what each bought field shows (D-069). */
  get fieldsShown(): ReturnType<FieldsView['shown']> {
    return this.fieldsView?.shown() ?? [];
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

  /** Test hook: world → screen for an arbitrary world point. */
  worldToScreen(x: number, y: number): { x: number; y: number } {
    const p = this.camera.toGlobal({ x, y });
    return { x: p.x, y: p.y };
  }

  /** Tells the camera how much of the screen the GUI overlays cover. */
  setInsets(top: number, bottom: number): void {
    this.insets = { top: Math.max(0, top), bottom: Math.max(0, bottom) };
    this.applyCamera();
  }

  /** Moves the camera so world (x, y) is at the centre of the screen (clamped to the world). */
  centerOn(x: number, y: number): void {
    const { width, height } = this.app.screen;
    this.cam.x = x - width / this.cam.zoom / 2;
    this.cam.y = y - height / this.cam.zoom / 2;
    this.applyCamera();
  }

  /**
   * Zoom shows 1080 world units across a portrait screen; short or landscape screens
   * zoom out so at least 1920 units of height stay visible.
   */
  private layout(): void {
    const { width, height } = this.app.screen;
    // The centre must come from the *previous* viewport: app.screen already has the new size
    // (Codex review, PR #11). The first layout has no previous viewport, so centre is moot.
    const centre = {
      x: this.cam.x + this.laidOut.width / this.cam.zoom / 2,
      y: this.cam.y + this.laidOut.height / this.cam.zoom / 2,
    };
    this.laidOut = { width, height };
    this.fitZoom = Math.min(width / VIEW_WIDTH, height / VIEW_MIN_HEIGHT);
    // A compact landscape screen would draw kids too small to read: the fitted zoom keeps a
    // 180-unit kid canvas at 65 CSS px (about 55 px of kid) at 1× (GUI_MVP §20.1).
    if (width > height && height <= COMPACT_HEIGHT) this.fitZoom = Math.max(this.fitZoom, LANDSCAPE_FIT_FLOOR);
    this.cam.zoom = this.fitZoom * this.zoomFactor;
    this.app.stage.hitArea = this.app.screen;
    this.centerOn(centre.x, centre.y);
  }

  /** Keeps the view inside the world (centred if the world is smaller than the view). */
  private applyCamera(): void {
    const { width, height } = this.app.screen;
    const z = this.cam.zoom;
    const vw = width / z;
    const vh = height / z;
    const W = this.worldWidth;
    const H = this.worldHeight;
    this.cam.x = vw >= W ? (W - vw) / 2 : Math.min(W - vw, Math.max(0, this.cam.x));
    // Vertically, the usable view is between the overlays: let the world's top edge reach
    // the HUD's bottom and its bottom edge reach the tray's top.
    const top = this.insets.top / z;
    const bottom = this.insets.bottom / z;
    const minY = -top;
    const maxY = H - vh + bottom;
    this.cam.y = maxY <= minY ? (minY + maxY) / 2 : Math.min(maxY, Math.max(minY, this.cam.y));
    this.camera.scale.set(z);
    this.camera.position.set(-this.cam.x * z, -this.cam.y * z);
  }

  // --- Panning -------------------------------------------------------------

  private startPan(e: FederatedPointerEvent): void {
    if (this.startPinch(e)) return;
    // A second pointer is never a tap.
    if (this.pan) this.tap = null;
    if (this.drag) this.promoteToDrag();
    if (this.drag || this.pan || this.inputPaused) return;
    // A press near a kid drawn smaller than 44 CSS px picks it up: its target is at least that
    // each way (§16.1, first for Minis; now for any kid, as at far zoom, D-071). Its own body,
    // any other kid's and real soil all come first: they took the press already.
    // Several can hold the press: a drag takes the nearest; a tap asks which (§20.1).
    const small = this.smallKidsAt(this.toWorld(e));
    if (small.length) {
      // Kids farming near the press join a tap's choice; only an on-map kid is dragged (§22.2).
      const working = this.fieldsView?.workersNear(e.global, TAP_TARGET) ?? [];
      this.startDrag(small[0]!, e, [...small, ...working]);
      return;
    }
    // A press that stops a moving map is no tap: the camera was moving (§15.2).
    const still = Math.hypot(this.panVelocity.x, this.panVelocity.y) < 5;
    this.tap = still ? { pointerId: e.pointerId, x: e.global.x, y: e.global.y, t: performance.now(), view: this.viewKey() } : null;
    this.panVelocity = { x: 0, y: 0 };
    this.pan = { pointerId: e.pointerId, lastX: e.global.x, lastY: e.global.y, vx: 0, vy: 0, lastT: performance.now() };
  }

  /**
   * The small kids whose pickup targets hold world point `p`, nearest centre first, then the
   * lower id (GUI_MVP §§16.1, 20.1): a kid drawn under 44 CSS px either way has its box grown
   * to at least that, about its centre. Never over real soil. Only for picking up: drops and
   * fusions use the drawn box.
   */
  private smallKidsAt(p: { x: number; y: number }): number[] {
    if (this.plotsView && plotAt(this.art.planting!, this.gardenGround, this.game.state.plots.length, p, this.cam.zoom, 0, (i) => this.game.plotReady(this.game.state.plots[i]!)) !== null) return [];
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

  // --- Pinch-zoom (D-071) ---------------------------------------------------

  /** The player's zoom on top of the fitted zoom, in [ZOOM_MIN, ZOOM_MAX]. */
  get zoom(): number {
    return this.zoomFactor;
  }

  /** The world point at the centre of the play band, between the HUD and the navigation (§19.1). */
  bandCentre(): { x: number; y: number } {
    const { width, height } = this.app.screen;
    const sy = this.insets.top + (height - this.insets.top - this.insets.bottom) / 2;
    return { x: this.cam.x + width / 2 / this.cam.zoom, y: this.cam.y + sy / this.cam.zoom };
  }

  /** Zooms to `factor` (clamped) with world point `at` at the play band's centre (Map view, §20.1). */
  zoomAround(at: { x: number; y: number }, factor: number): void {
    const { width, height } = this.app.screen;
    this.zoomFactor = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, factor));
    this.cam.zoom = this.fitZoom * this.zoomFactor;
    const sy = this.insets.top + (height - this.insets.top - this.insets.bottom) / 2;
    this.cam.x = at.x - width / 2 / this.cam.zoom;
    this.cam.y = at.y - sy / this.cam.zoom;
    this.applyCamera();
  }

  /** The Garden as Find Garden frames it: its building's drawn top down to its outlet (§20.1). */
  get gardenFrame(): { x: number; top: number; bottom: number } {
    const g = this.art.map.garden;
    const building = this.art.map.instances.find((i) => i.asset === 'building_garden');
    const [gx, gy] = g.worldGround;
    return { x: gx, top: building ? gy + (building.boundsPx[1] - building.sourcePivot[1]) * building.scale : gy, bottom: g.spawnOutlet[1] };
  }

  /**
   * Find Garden (§20.1), at the current zoom: the Garden's frame centred in the play band if
   * it fits, else the building first (Codex review, PR #87).
   */
  findGarden(): void {
    const { x, top, bottom } = this.gardenFrame;
    const band = (this.app.screen.height - this.insets.top - this.insets.bottom) / this.cam.zoom;
    this.zoomAround({ x, y: bottom - top <= band ? (top + bottom) / 2 : top + band / 2 }, this.zoomFactor);
  }

  /** Zooms to `factor` (clamped), keeping the world point under screen (sx, sy) where it is. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const anchor = { x: this.cam.x + sx / this.cam.zoom, y: this.cam.y + sy / this.cam.zoom };
    this.zoomFactor = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, factor));
    this.cam.zoom = this.fitZoom * this.zoomFactor;
    this.cam.x = anchor.x - sx / this.cam.zoom;
    this.cam.y = anchor.y - sy / this.cam.zoom;
    this.applyCamera();
  }

  /**
   * A second finger starts a pinch (D-071) when the first is panning, or pressing a kid that
   * is still only a press (within the tap window): that kid goes back untouched, never a tap
   * or a drag. A kid already being dragged keeps its drag; a third finger is ignored.
   * Returns whether `e` was taken.
   */
  private startPinch(e: FederatedPointerEvent): boolean {
    if (this.inputPaused) return false;
    // A second finger during a drag resets any field's dwell, for good this gesture: a release
    // then keeps the kid (§22.4; Codex review, #90).
    if (this.drag && e.pointerId !== this.drag.pointerId) {
      this.drag.interrupted = true;
      for (const t of this.fieldTargets) t.reset();
    }
    if (this.pinch) return true;
    // A press past its tap window is a drag even if no frame has promoted it yet (Codex review, PR #83).
    this.promoteExpiredTap();
    let first: { id: number; x: number; y: number } | undefined;
    if (this.pan && e.pointerId !== this.pan.pointerId) first = { id: this.pan.pointerId, x: this.pan.lastX, y: this.pan.lastY };
    else if (this.drag && this.kidTap && e.pointerId !== this.drag.pointerId) {
      first = { id: this.drag.pointerId, x: this.dragScreen.x, y: this.dragScreen.y };
      this.cancelActiveDrag();
    }
    if (!first) return false;
    this.tap = null;
    this.pan = undefined;
    this.panVelocity = { x: 0, y: 0 };
    const points = new Map([
      [first.id, { x: first.x, y: first.y }],
      [e.pointerId, { x: e.global.x, y: e.global.y }],
    ]);
    const mid = { x: (first.x + e.global.x) / 2, y: (first.y + e.global.y) / 2 };
    this.pinch = {
      points,
      startDist: Math.max(1, Math.hypot(e.global.x - first.x, e.global.y - first.y)),
      startFactor: this.zoomFactor,
      anchor: { x: this.cam.x + mid.x / this.cam.zoom, y: this.cam.y + mid.y / this.cam.zoom },
    };
    return true;
  }

  /** Spread or pinch zooms; both fingers moving together pan. The anchor stays under the midpoint. */
  private movePinch(e: FederatedPointerEvent): void {
    const pinch = this.pinch!;
    pinch.points.set(e.pointerId, { x: e.global.x, y: e.global.y });
    const [a, b] = [...pinch.points.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    this.zoomFactor = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, (pinch.startFactor * dist) / pinch.startDist));
    this.cam.zoom = this.fitZoom * this.zoomFactor;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.cam.x = pinch.anchor.x - mid.x / this.cam.zoom;
    this.cam.y = pinch.anchor.y - mid.y / this.cam.zoom;
    this.applyCamera();
  }

  /** One finger lifts: the other pans on from where it is, with no fling and never a tap. */
  private endPinch(pointerId: number): void {
    const pinch = this.pinch!;
    this.pinch = undefined;
    pinch.points.delete(pointerId);
    const [rest] = [...pinch.points];
    if (!rest || this.inputPaused) return;
    const [id, at] = rest;
    this.pan = { pointerId: id, lastX: at.x, lastY: at.y, vx: 0, vy: 0, lastT: performance.now() };
  }

  private movePan(e: FederatedPointerEvent): void {
    const pan = this.pan!;
    // Within 8 px a press may still be a tap: the map holds still. Crossing it pans.
    if (this.tap) {
      if (Math.hypot(e.global.x - this.tap.x, e.global.y - this.tap.y) <= TAP_SLOP) {
        pan.lastX = e.global.x;
        pan.lastY = e.global.y;
        pan.lastT = performance.now();
        return;
      }
      this.tap = null;
    }
    const dx = e.global.x - pan.lastX;
    const dy = e.global.y - pan.lastY;
    const now = performance.now();
    const dt = Math.max(1, now - pan.lastT) / 1000;
    // Smoothed finger velocity in world units per second, for the release fling.
    pan.vx = pan.vx * 0.6 + (-dx / this.cam.zoom / dt) * 0.4;
    pan.vy = pan.vy * 0.6 + (-dy / this.cam.zoom / dt) * 0.4;
    pan.lastX = e.global.x;
    pan.lastY = e.global.y;
    pan.lastT = now;
    this.cam.x -= dx / this.cam.zoom;
    this.cam.y -= dy / this.cam.zoom;
    this.applyCamera();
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
    // A failed load is retried with backoff while the kid still needs a view, so a
    // transient fetch failure never leaves it invisible for good (Codex review, PR #35).
    const attempt = (delay: number) => {
      this.art.textures.ensure(kid.type).then(
        () => {
          if (this.pendingViews.get(kid.id) !== pending) return; // consumed while loading
          this.pendingViews.delete(kid.id);
          const live = this.game.state.world.kids.find((k) => k.id === kid.id);
          if (!live) return;
          const view = this.createView(live);
          onDrawn?.(view);
        },
        () => {
          if (this.pendingViews.get(kid.id) !== pending) return;
          window.setTimeout(() => attempt(Math.min(delay * 2, 30_000)), delay);
        },
      );
    };
    attempt(1000);
  }

  private createView(kid: Kid): KidRigView {
    const view = new KidRigView(kid, this.art.rig, this.art.textures.map, this.art.reducedMotion, this.art.wild);
    view.root.eventMode = 'static';
    view.root.cursor = 'grab';
    view.root.on('pointerdown', (e) => {
      e.stopPropagation(); // a kid press is a pickup, never a pan
      // A second finger, on a kid or not, pinches instead (D-071).
      if (this.startPinch(e)) return;
      // Nor part of a tap: a finger on a kid cancels a plot tap in progress (Codex review, PR #72),
      // and a second finger cancels a kid tap.
      this.tap = null;
      if (this.drag) this.promoteToDrag();
      this.startDrag(kid.id, e);
    });
    this.views.set(kid.id, view);
    setPoint(this.prev, kid.id, kid.x, kid.y);
    this.kidLayer.addChild(view.root);
    for (const fn of this.shownListeners) fn(kid.id);
    return view;
  }

  private removeView(kidId: number): void {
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
    const from = this.drawn.get(kidId) ?? { x: view.root.position.x, y: view.root.position.y };
    this.pendingViews.delete(kidId);
    this.drawn.delete(kidId);
    this.views.delete(kidId);
    this.prev.delete(kidId);
    view.root.eventMode = 'none';
    this.ghosts.push({ type, view, from: { x: from.x, y: from.y }, to, t: 0, waited: 0, cue });
    view.updateGhost(from.x, from.y, 0);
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

  private startDrag(kidId: number, e: FederatedPointerEvent, candidates?: number[]): void {
    if (this.drag || this.pan || this.inputPaused) return; // one gesture at a time; none under a sheet
    this.panVelocity = { x: 0, y: 0 };
    this.dragScreen = { x: e.global.x, y: e.global.y };
    const kid = this.game.state.world.kids.find((k) => k.id === kidId);
    if (!kid) return;
    const w = this.toWorld(e);
    // If this kid was just dropped and the sim hasn't applied it yet, that landing
    // spot is where it really is: cancelling must return it there (Codex review, PR #5).
    const start = this.placing.get(kidId) ?? { x: kid.x, y: kid.y };
    this.placing.delete(kidId);
    this.drag = { kidId, pointerId: e.pointerId, startX: start.x, startY: start.y, x: w.x, y: w.y - HOLD_LIFT, spot: start };
    // A new gesture starts with no dwell (§13.1), on the Garden or any field (Codex review, #90).
    this.home?.reset();
    for (const t of this.fieldTargets) t.reset();
    this.pending.push({ type: 'pickUp', kidId });
    this.views.get(kidId)?.pickedUp();
    this.kidTap = { pointerId: e.pointerId, kidId, x: e.global.x, y: e.global.y, t: performance.now(), view: this.viewKey(), ...(candidates && candidates.length > 1 ? { candidates } : {}) };
  }

  private onPointerMove(e: FederatedPointerEvent): void {
    if (this.paused) return;
    if (this.pinch?.points.has(e.pointerId)) {
      this.movePinch(e);
      return;
    }
    if (this.pan && e.pointerId === this.pan.pointerId) {
      this.movePan(e);
      return;
    }
    if (!this.drag || e.pointerId !== this.drag.pointerId) return;
    if (this.kidTap && Math.hypot(e.global.x - this.kidTap.x, e.global.y - this.kidTap.y) > TAP_SLOP) this.promoteToDrag();
    this.dragScreen = { x: e.global.x, y: e.global.y };
    const w = this.toWorld(e);
    this.home?.move(w);
    for (const t of this.fieldTargets) t.move(w);
    this.drag.x = w.x;
    this.drag.y = w.y - HOLD_LIFT;
  }

  private endPointer(e: FederatedPointerEvent, kind: 'drop' | 'cancelDrag'): void {
    if (this.pinch?.points.has(e.pointerId)) {
      this.endPinch(e.pointerId);
      return;
    }
    if (this.pan && e.pointerId === this.pan.pointerId) {
      const tap = this.tap;
      this.tap = null;
      if (kind === 'drop' && tap && !this.inputPaused && performance.now() - tap.t <= TAP_MS && Math.hypot(e.global.x - tap.x, e.global.y - tap.y) <= TAP_SLOP && this.viewKey() === tap.view) {
        this.pan = undefined;
        // A farming kid first: an actual kid's hit comes before its field's (§20.1, §22.2).
        const worker = this.fieldsView?.workerAt(e.global) ?? null;
        if (worker !== null) {
          for (const fn of this.workerTapListeners) fn(worker);
          return;
        }
        // Rechecked at release, where the finger is now (§15.2).
        const at = this.toWorld(e);
        const plot = this.plotsView ? plotAt(this.art.planting!, this.gardenGround, this.game.state.plots.length, at, this.cam.zoom, 44, (i) => this.game.plotReady(this.game.state.plots[i]!)) : null;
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
      // Fling with the finger's recent velocity, decayed by however long it then rested,
      // so a pause before lifting doesn't fling (Codex review, PR #11). Cancels never fling.
      const rested = (performance.now() - this.pan.lastT) / 1000;
      const keep = kind === 'drop' && rested < 0.1 ? Math.exp(-PAN_FRICTION * 4 * rested) : 0;
      this.panVelocity = { x: this.pan.vx * keep, y: this.pan.vy * keep };
      this.pan = undefined;
      return;
    }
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
    if (tap && performance.now() - tap.t <= TAP_MS && Math.hypot(e.global.x - tap.x, e.global.y - tap.y) <= TAP_SLOP && this.viewKey() === tap.view) {
      this.cancelActiveDrag();
      for (const fn of this.gestureListeners) fn('tap');
      if (tap.candidates) for (const fn of this.kidChoiceListeners) fn(tap.candidates);
      else for (const fn of this.kidTapListeners) fn(tap.kidId);
      return;
    }
    // Not a tap after all: a drag that never sounded gets its pick-up now, then its drop.
    if (tap) for (const fn of this.gestureListeners) fn('drag');
    const w = this.toWorld(e);
    // A view change since the last frame (camera, viewport, insets) also restarts the dwell,
    // checked here too: no frame may have run in between (Codex review, PR #50).
    if (this.viewKey() !== this.lastView) {
      this.home?.restartDwell();
      for (const t of this.fieldTargets) t.restartDwell();
    }
    // Released over a field (§22.4): farming if it armed and the field takes this kid; any
    // other release there keeps the kid on the map, safely, never fusing.
    const fieldIndex = this.fieldTargets.findIndex((t) => t.contains(w));
    if (fieldIndex >= 0) {
      const info = this.fieldInfo(fieldIndex);
      const target = this.fieldTargets[fieldIndex]!;
      // Armed for the field as it is now: a change since the last frame disarms it (§22.4).
      if (this.fieldDwellKeys.get(fieldIndex) !== this.fieldDwellKey(fieldIndex)) target.restartDwell();
      if (info && (info.kind === 'ok' || info.kind === 'favourite') && target.releases(this.clock, this.fieldEligible(fieldIndex), w)) {
        const { kidId, spot } = this.drag;
        this.pending.push({ type: 'farm', field: fieldIndex, kidIds: [kidId], ...(info.food ? { food: info.food } : {}) });
        this.placing.set(kidId, spot);
        this.views.get(kidId)?.dropped();
        this.endHeld();
        target.reset();
        return;
      }
      // Kept on the map: put down clear of partners, never fusing (§22.4).
      this.cancelActiveDrag(true);
      return;
    }
    // Released over the armed target, rechecked now: the kid goes home instead of landing
    // (GUI_MVP §13.1). Exactly one of the two commands is ever sent.
    // Released over the armed target, or over the target while every plot is busy: the
    // plant is sent, and the sim refuses the busy one (the kid is put down clear, §15.1).
    const busyRelease = !!this.home && this.homeEligible() && this.home.contains(w) && this.plantTarget().busy !== null;
    if (this.home && (busyRelease || this.home.releases(this.clock, this.homeEligible(), w))) {
      const { kidId, spot } = this.drag;
      this.pending.push({ type: 'plant', kidIds: [kidId] });
      this.placing.set(kidId, spot);
      this.views.get(kidId)?.dropped();
      this.endHeld();
      this.home.reset();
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
   * The kid under the finger at world point `p` (D-051). None over a usable Garden target,
   * where the drop goes home instead (§13.1). Only kids that are drawn: one still waiting
   * for its costume is invisible, so it can't be a target (Codex review, PR #66).
   */
  private dropTargetAt(p: { x: number; y: number }): number | undefined {
    if (!this.drag) return undefined;
    if (this.home && this.homeEligible() && this.home.contains(p)) return undefined;
    if (this.fieldTargets.some((t) => t.contains(p))) return undefined;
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
      minY: this.cam.y + this.insets.top / z - kid.box.top,
      maxY: this.cam.y + (height - this.insets.bottom) / z - kid.box.bottom,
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
    this.home?.reset();
    for (const t of this.fieldTargets) t.reset();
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

  // --- Send home (D-048, GUI_MVP §13) ---------------------------------------

  /** The target's projection on screen (CSS px). */
  private homeScreenRect(): HomeView['target'] {
    const r = this.home!.rect;
    const a = this.camera.toGlobal({ x: r.minX, y: r.minY });
    const b = this.camera.toGlobal({ x: r.maxX, y: r.maxY });
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  }

  /** The held kid's drawn silhouette box on screen. */
  private heldScreenRect(): HomeView['held'] {
    if (!this.drag) return null;
    const kid = this.game.state.world.kids.find((k) => k.id === this.drag!.kidId);
    if (!kid) return null;
    const a = this.camera.toGlobal({ x: this.drag.spot.x + kid.box.left, y: this.drag.spot.y + kid.box.top });
    const b = this.camera.toGlobal({ x: this.drag.spot.x + kid.box.right, y: this.drag.spot.y + kid.box.bottom });
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  }

  /**
   * The target is offered only while a kid is held, input isn't paused, the whole target is
   * inside the unobscured world view at a usable size, and its label has room (§13.1).
   */
  private homeEligible(): boolean {
    if (!this.home || !this.drag || this.inputPaused) return false;
    const r = this.homeScreenRect();
    const { width, height } = this.app.screen;
    const min = this.art.home!.target.minimumProjectedSidePx;
    const onScreen = r.left >= 0 && r.right <= width && r.top >= this.insets.top && r.bottom <= height - this.insets.bottom;
    return onScreen && r.right - r.left >= min && r.bottom - r.top >= min && this.homeFits(r, this.heldScreenRect());
  }

  /** Everything about the view that moves the target on screen. */
  private viewKey(): string {
    const { width, height } = this.app.screen;
    return `${this.cam.x},${this.cam.y},${this.cam.zoom},${width},${height},${this.insets.top},${this.insets.bottom}`;
  }

  /** What a release of the held kid over field `i` would do (§22.4), or null. */
  private fieldInfo(i: number): NonNullable<HomeView['field']> | null {
    const field = this.game.state.fields[i];
    const kid = this.drag && this.game.state.world.kids.find((k) => k.id === this.drag!.kidId);
    if (!field || !kid) return null;
    const limit = this.game.kidsPerField;
    const likes = this.game.likes(kid.type);
    const kind = field.food === null ? 'noFood' : likes?.hatedFood === field.food ? 'hated' : field.workers.length >= limit ? 'full' : likes?.favouriteFood === field.food ? 'favourite' : 'ok';
    return { index: i, food: field.food, foodName: field.food ? this.game.foodName(field.food) : '', count: field.workers.length, limit, kind, kidName: kid.name ?? this.game.kidName(kid.type) };
  }

  /** Field `i`'s target in screen CSS px. */
  private fieldScreenRect(i: number): HomeView['target'] {
    const r = this.fieldTargets[i]!.rect;
    const a = this.worldToScreen(r.minX, r.minY);
    const b = this.worldToScreen(r.maxX, r.maxY);
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  }

  /** A field's target counts while a kid is held and it shows whole and at least 44 px (§22.4). */
  private fieldEligible(i: number): boolean {
    if (!this.drag || this.drag.interrupted || this.inputPaused) return false;
    const r = this.fieldScreenRect(i);
    const { width, height } = this.app.screen;
    const onScreen = r.left >= 0 && r.top >= this.insets.top && r.right <= width && r.bottom <= height - this.insets.bottom;
    // Its label needs room too; without it, assigning is done from Garden → Fields (§22.4).
    return onScreen && r.right - r.left >= 44 && r.bottom - r.top >= 44 && this.homeFits(r, this.heldScreenRect());
  }

  private updateHome(): void {
    // Bought fields' targets follow the fields (D-069).
    const site = this.art.farm?.fields;
    const dwell = this.art.home?.target.dwellMs ?? 400;
    while (site && this.fieldTargets.length < this.game.state.fields.length) {
      const f = site[this.fieldTargets.length];
      if (!f) break;
      this.fieldTargets.push(new HomeTarget({ x: f.worldGround[0], y: f.worldGround[1] }, { rectRelativeWorld: f.dragRelative, dwellMs: dwell, minimumProjectedSidePx: 44 }));
    }
    // The view this frame, against the last: a moved camera restarts any dwell. Recorded here,
    // before any early return, so a field's dwell sees each frame's change only once.
    const viewNow = this.viewKey();
    const viewMoved = viewNow !== this.lastView;
    const fieldPoint = this.drag ? this.camera.toLocal(this.dragScreen) : null;
    const overField = fieldPoint ? this.fieldTargets.findIndex((t) => t.contains(fieldPoint)) : -1;
    if (overField >= 0 && fieldPoint) {
      const info = this.fieldInfo(overField)!;
      const able = info.kind === 'ok' || info.kind === 'favourite';
      const eligible = this.fieldEligible(overField);
      // A field that won't take the kid never arms: no dwell, no ready (§22.4). A new food or a
      // place taken or freed starts the hold over (Codex review, #90).
      const dwellKey = this.fieldDwellKey(overField);
      if (this.fieldDwellKeys.get(overField) !== dwellKey) {
        this.fieldTargets[overField]!.restartDwell();
        this.fieldDwellKeys.set(overField, dwellKey);
      }
      this.lastView = viewNow;
      const state = this.fieldTargets[overField]!.update(this.clock, eligible, able ? fieldPoint : null, viewMoved);
      this.fieldTargets.forEach((t, i) => i !== overField && t.reset());
      const p = this.worldToScreen(fieldPoint.x, fieldPoint.y);
      const v: HomeView = { state, target: this.fieldScreenRect(overField), point: p, held: this.heldScreenRect(), plot: null, busy: null, field: info };
      for (const fn of this.homeListeners) fn(v);
      return;
    }
    // Not over a field: the Garden's target when it's usable, else the nearest field's on
    // screen, in its entry state, so the player sees where to hold (§22.4).
    if (this.drag && fieldPoint && !(this.home && this.homeEligible())) {
      let near = -1;
      let best = Infinity;
      this.fieldTargets.forEach((t, i) => {
        if (!this.fieldEligible(i)) return;
        const d = Math.hypot((t.rect.minX + t.rect.maxX) / 2 - fieldPoint.x, (t.rect.minY + t.rect.maxY) / 2 - fieldPoint.y);
        if (d < best) {
          best = d;
          near = i;
        }
      });
      if (near >= 0) {
        this.lastView = viewNow;
        this.fieldTargets.forEach((t, i) => (i === near ? t.update(this.clock, true, null, false) : t.reset()));
        const v: HomeView = { state: 'shown', target: this.fieldScreenRect(near), point: null, held: this.heldScreenRect(), plot: null, busy: null, field: this.fieldInfo(near)! };
        for (const fn of this.homeListeners) fn(v);
        return;
      }
    }
    for (const t of this.fieldTargets) t.reset();
    if (!this.home) return;
    const view = this.viewKey();
    const moved = view !== this.lastView;
    this.lastView = view;
    const point = this.drag ? this.camera.toLocal(this.dragScreen) : null;
    const { plot, busy } = this.plantTarget();
    // A different plot or count under a still finger starts the dwell over (GUI_MVP §15.1).
    const plotKey = plot ? `${plot.index}:${plot.count}` : '';
    if (plotKey !== this.lastPlotKey) this.home.restartDwell();
    this.lastPlotKey = plotKey;
    // With every plot busy the target never arms; a release over it is refused (§15.1).
    const state = this.home.update(this.clock, this.homeEligible(), point && !busy ? { x: point.x, y: point.y } : null, moved);
    const over = state === 'waiting' || state === 'ready';
    this.overBusyHome = !!busy && !!point && state !== 'hidden' && this.home.contains(point);
    this.drawTether(over);
    const v: HomeView = {
      state,
      target: this.homeScreenRect(),
      point: over ? { x: this.dragScreen.x, y: this.dragScreen.y } : null,
      held: state === 'hidden' ? null : this.heldScreenRect(),
      plot,
      busy,
    };
    for (const fn of this.homeListeners) fn(v);
  }

  /** Where a drop on the Garden goes now: a plot and its count, or why none takes kids. */
  private plantTarget(): Pick<HomeView, 'plot' | 'busy'> {
    const index = this.game.plotForDrop();
    if (index !== null) return { plot: { index, count: this.game.state.plots[index]?.seed?.planted.length ?? 0 }, busy: null };
    return { plot: null, busy: this.game.state.plots.some((p) => p.seed && !p.seed.sprout) ? 'full' : 'growing' };
  }

  /**
   * A static dashed line from the target's centre to the nearest point of the held kid's
   * box, stopping short of it (§13.1). Screen-constant widths, so divided by the zoom.
   */
  private drawTether(show: boolean): void {
    const g = this.homeLayer;
    g.clear();
    if (!show || !this.drag || !this.home) return;
    const kid = this.game.state.world.kids.find((k) => k.id === this.drag!.kidId);
    if (!kid) return;
    const t = this.art.home!.tether;
    const z = this.cam.zoom;
    const r = this.home.rect;
    const cx = (r.minX + r.maxX) / 2;
    const cy = (r.minY + r.maxY) / 2;
    const s = this.drag.spot;
    const nx = Math.min(Math.max(cx, s.x + kid.box.left), s.x + kid.box.right);
    const ny = Math.min(Math.max(cy, s.y + kid.box.top), s.y + kid.box.bottom);
    const len = Math.hypot(nx - cx, ny - cy) - t.stopBeforeKidBoxPx / z;
    if (len <= 0) return;
    const ux = (nx - cx) / Math.hypot(nx - cx, ny - cy);
    const uy = (ny - cy) / Math.hypot(nx - cx, ny - cy);
    const [dash, gap] = [t.dashPx[0] / z, t.dashPx[1] / z];
    for (let d = 0; d < len; d += dash + gap) {
      const e = Math.min(len, d + dash);
      g.moveTo(cx + ux * d, cy + uy * d).lineTo(cx + ux * e, cy + uy * e);
    }
    g.stroke({ width: t.strokePx / z, color: this.art.home!.ink });
  }

  // --- Frame loop --------------------------------------------------------

  /** A kid press held past 220 ms, or under a view that changed, is a drag (§18.1). */
  private promoteExpiredTap(): void {
    if (this.kidTap && (performance.now() - this.kidTap.t > TAP_MS || this.viewKey() !== this.kidTap.view)) this.promoteToDrag();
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
    const alpha = this.acc / STEP;
    // This frame's drawn positions first (interpolated, overlap-free), then the held kid
    // resolves against exactly those (Codex review, PR #14), then everything is drawn.
    const kids = this.game.state.world.kids;
    // The game's scenery, bought fields' bays included.
    const drawn = this.positions.resolve(kids, this.prev, alpha, this.placing, this.game.state.world.obstacles);
    if (this.drag) {
      this.resolveHeld();
      this.drag.target = this.dropTargetAt(this.camera.toLocal(this.dragScreen));
    }
    this.updateRecipe();
    this.plotsView?.update(this.game.state.plots, this.game.growSeconds, this.cam.zoom);
    this.fieldsView?.update(this.game.state.fields, dt);
    this.updateHome();
    this.decorationsView?.hideSplashes();
    // Motion marks only when the player is zoomed in enough to read them (D-100).
    const marks = this.zoomFactor >= (this.art.rig.marksMinZoom ?? 0);
    for (const k of kids) {
      const view = this.views.get(k.id);
      if (!view) continue;
      view.marksShown = marks;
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
      if (v && site && order >= 0 && this.decorationsView) {
        const slot = site.slots[order]!;
        const frame = view.updateVisiting(k.x, k.y, slot.clip, this.decorationsView.slotDepth(v.site, order), performance.now(), dt);
        this.decorationsView.splash(v.site, slot.id, k.x, k.y, view.sourceScale, DecorationsView.splashFrames(slot.clip).includes(frame));
        continue;
      }
      // Only the dragged kid is drawn held: one just let go is released from that moment,
      // even before the sim applies its drop (Codex review, PR #24).
      const at = drawn.get(k.id) ?? k;
      view.update(at.x, at.y, k.activity, false, dt);
    }
    this.boil?.update(this.camera.position.x, this.camera.position.y, this.camera.scale.x, this.clock);
    // Rares follow where their kid is drawn, held or not.
    this.marked.length = 0;
    for (const k of kids) {
      const special = this.game.isSpecial(k.type);
      const rare = this.game.isRare(k.type);
      if (!rare && !special && !k.happy) continue;
      if (!this.views.has(k.id)) continue;
      const at = this.drag?.kidId === k.id ? this.drag.spot : (drawn.get(k.id) ?? k);
      this.mark(k.id, rare, special, at, k.box, k.look.scale, !!k.happy);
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

  /** Adds a kid to this frame's `marked`. */
  private mark(id: number, rare: boolean, special: boolean, at: { x: number; y: number }, box: Box, scale: number, happy: boolean): void {
    const i = this.marked.length;
    const m = (this.markedPool[i] ??= { id, rare, special, x: 0, y: 0, box, scale, happy });
    m.id = id;
    m.rare = rare;
    m.special = special;
    m.x = at.x;
    m.y = at.y;
    m.box = box;
    m.scale = scale;
    m.happy = happy;
    this.marked.push(m);
  }

  /** Whether kid `id` is on the map or farming. */
  private readonly isAlive = (id: number): boolean =>
    this.game.state.world.kids.some((k) => k.id === id) || this.game.state.fields.some((f) => f.workers.some((w) => w.id === id));

  /** Test hook: the world's layers, bottom first, by label (unlabelled ones as ''). */
  get layerNames(): string[] {
    return this.camera.children.flatMap((c) => (c === this.drawnKids ? c.children : [c])).map((c) => c.label ?? '');
  }

  /** Test hook: which drawing of the boiling outlines shows, or null while they are still. */
  get boilShown(): number | null {
    return this.boil && this.drawnKids.filters?.length ? boilVariant(this.clock) : null;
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
      const top = this.insets.top;
      const bottom = height - this.insets.bottom;
      const held = this.heldScreenBox();
      // The zones share what's left after the kid's own height, so a neutral band survives
      // even on short landscape screens.
      const zy = zone(bottom - top - (held ? held.bottom - held.top : 0));
      const ey = held ? -ramp(held.top - top, zy) + ramp(bottom - held.bottom, zy) : 0;
      // Over the planting target, the map holds still, armed or busy (GUI_MVP §13.1, §15.1).
      const overHome = this.home?.state === 'waiting' || this.home?.state === 'ready' || this.overBusyHome;
      // Inside a usable field's target too, armed or not (§22.4).
      const point = this.camera.toLocal(this.dragScreen);
      const overField = this.fieldTargets.some((t, i) => t.contains(point) && this.fieldEligible(i));
      // A press that may still be a tap on the kid (§18.1) never moves the map.
      const maybeTap = this.kidTap !== null && performance.now() - this.kidTap.t <= TAP_MS;
      if ((ex || ey) && !this.drag.noRoom && !overHome && !overField && !maybeTap) {
        this.cam.x += ex * EDGE_SPEED * step;
        this.cam.y += ey * EDGE_SPEED * step;
        this.applyCamera();
        // The map moved under a still finger: keep the held kid under it.
        const w = this.camera.toLocal(this.dragScreen);
        this.drag.x = w.x;
        this.drag.y = w.y - HOLD_LIFT;
      }
      return;
    }
    if (!this.pan && (this.panVelocity.x || this.panVelocity.y)) {
      this.cam.x += this.panVelocity.x * step;
      this.cam.y += this.panVelocity.y * step;
      this.applyCamera();
      const decay = Math.exp(-PAN_FRICTION * step);
      this.panVelocity.x *= decay;
      this.panVelocity.y *= decay;
      if (Math.hypot(this.panVelocity.x, this.panVelocity.y) < 5) this.panVelocity = { x: 0, y: 0 };
    }
  }

  private handle(e: GameEvent): void {
    switch (e.type) {
      case 'spawned':
        this.addView(e.kid, (v) => v.play('spawn'));
        // A rare or special newborn's burst, once it is on the map (GUI_MVP §15.5).
        if (e.source === 'sprout' && (this.game.isRare(e.kid.type) || this.game.isSpecial(e.kid.type))) this.rareLayer.born(e.kid.id);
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
        this.addView(e.kid, (v) => v.play('spawn'));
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
          this.ghostView(p, { x: e.child.x, y: e.child.y }, cue);
        }
        this.addView(e.child, (child) => {
          cue.childDrawn = true;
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
