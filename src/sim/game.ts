import { checkName } from './names';
import { pairKey } from '../content/validate';
import { BUILDING_IDS, type BuildingId, type Content, type KidId } from '../content/types';
import { createRng, type Rng } from './rng';
import { clearSpotFor, wanderOffline } from './offlineWander';
import { blockedByScenery, findFreeSpot, gaps, isFree, kidRect, separate, touching } from './space';
import {
  addKid,
  clampToBounds,
  createWorld,
  defaultBox,
  DEFAULT_LOOK,
  STEP,
  stepWander,
  type Activity,
  type Bounds,
  type Box,
  type Kid,
  type Look,
  type Obstacle,
  type Site,
  type World,
} from './world';
import { findKid, type SimContext, takeGround, wearOffAway } from './context';
import { Farming } from './farming';
import { feed } from './feeding';
import { Planting } from './planting';
import { Puddles } from './puddles';
import { noWeatherKids, STEP_LOOK, WeatherKids, type WeatherKidState } from './weatherKids';
import { Weather, type Crop, type SkyState } from './weather';
import { Decor, type DecorOptions, type DecorState, type Misfit } from './decor';
import { Friendship, type FriendshipState } from './friendship';
import { type Bag, noTrail, type TrailEvent, Trails, type TrailState } from '../trail/trails';
import { noVisitors, Visitors, type VisitorOptions, type VisitorState } from './visitors';
import { noWishes, Wishes, type Clue, type Wish, type WishState } from './wishes';
import { approachOf, docked, dropSlot, maybeVisit, seatAt, seatClear, slotOf, slotTaken, stepVisits, visiting, visitOf, type Visit } from './visits';

/** Player input, applied at the start of the next sim step. */
export type Command =
  | { type: 'pickUp'; kidId: number }
  /**
   * `touching`: kids whose *drawn* boxes touched the drop when it was released. Those pairs
   * count as in contact for this drop, so what the player saw touch can fuse even if
   * interpolation put the partner a little away from its sim box (Codex review, PR #14).
   * `target`: the kid under the finger at release (D-051). The pair is tried first,
   * touching or not; a non-recipe pair just lands as usual (D-039).
   */
  | { type: 'drop'; kidId: number; x: number; y: number; touching?: number[]; target?: number; pointer?: { x: number; y: number } }
  /**
   * A drag ends with no drop. `safe`: put down clear of recipe partners, with a newborn's
   * grace, so it can't fuse on the way back (a release over a field that didn't take it, §22.4).
   */
  | { type: 'cancelDrag'; kidId: number; x: number; y: number; safe?: boolean }
  /** Buy the next level of a building with Materials (instant, plan §2). */
  | { type: 'upgrade'; building: BuildingId }
  /** Which spawn-pool type the bias building favours (null: none). */
  | { type: 'setBias'; kidType: KidId | null }
  /** Spawn a Garden kid now for Potatokens (D-019). */
  | { type: 'instantSpawn' }
  /** Compendium: spawn an already-discovered type, paid in Materials or Potatokens. */
  | { type: 'respawn'; kidType: KidId; pay: 'materials' | 'potatokens' }
  /**
   * Plant kids (D-061, replacing Send home): they leave the map into `plot` (the picker), or,
   * by drag, into the plot still filling, else the lowest empty one. All or none: a kid gone,
   * or more than the plot's free spaces, refuses the lot (GUI_MVP §15.3). They stay in the Dex.
   */
  | { type: 'plant'; kidIds: number[]; plot?: number }
  /** Start a plot growing (D-061): it needs `minKids` kids; never automatic. */
  | { type: 'startGrowing'; plot: number }
  /** The player taps a ready plot (D-088): its kid comes up at the Garden, even on a full map (D-084). */
  | { type: 'harvest'; plot: number }
  /** Take one kid back out of a plot still filling (D-074): it comes back to the map as it went in. */
  | { type: 'unplant'; plot: number; kidId: number }
  /**
   * Empty a plot (D-074): every kid in it comes back to the map, all or none. A growing plot
   * is cancelled and its growing time lost; a ready one can't be emptied.
   */
  | { type: 'emptyPlot'; plot: number }
  /** Unlock the next plot with Materials (GUI_MVP §15.4). */
  | { type: 'unlockPlot' }
  /**
   * Feed a kid one bite from the pantry (D-056, D-069): happy for a while. A hated food is
   * refused and nothing is used. A farming kid can be fed too.
   */
  | { type: 'feed'; kidId: number; food: string }
  /** Buy the next food field with Materials (D-069). Kids standing in its bay move aside. */
  | { type: 'unlockField' }
  /**
   * Choose a field's food (D-069, GUI_MVP §22.3). Changing it loses the field's progress
   * toward its next bite; kids who hate the new food go back to the map, all or none.
   */
  /**
   * `from`, `kidIds`: the food and roster the player reviewed; a field that has changed since
   * refuses (`changed`, GUI_MVP §22.3).
   */
  | { type: 'setFieldFood'; field: number; food: string; from?: string | null; kidIds?: number[] }
  /** Kids on the map start farming a field (D-069): all or none. */
  /** `food`: the food the player saw; a field growing another refuses (`changed`, GUI_MVP §22.4). */
  | { type: 'farm'; field: number; kidIds: number[]; food?: string }
  /** One farming kid back to the map (D-069). */
  | { type: 'unfarm'; field: number; kidId: number }
  /** Every farming kid in a field back to the map, all or none (D-069). */
  /** `kidIds`: the roster the player reviewed; any other refuses (`changed`, GUI_MVP §22.5). */
  | { type: 'emptyField'; field: number; kidIds?: number[] }
  /** Name a kid for Materials (D-057), or clear its name (`null`), which is free. */
  | { type: 'name'; kidId: number; name: string | null }
  /**
   * Put a decoration where there is room (D-130): one the player has, or a new one, bought only if
   * it stands. Move one that stands at place `site`, or put it away.
   */
  | { type: 'placeDecoration'; id: string; x: number; y: number; buy?: true }
  | { type: 'moveDecoration'; site: number; x: number; y: number }
  | { type: 'storeDecoration'; site: number }
  /** The player has one in the hand: its kids hop off, and nobody sits down there. null: let go. */
  | { type: 'holdDecoration'; site: number | null }
  /** Take the last of these back; what was bought is paid back. */
  | { type: 'undoDecoration' }
  /** To the visitor at the arch: see what it asks, make the trade or hand over the letter's wish, or send it on. */
  | { type: 'visitor'; who: string; act: 'ask' | 'deal' | 'pass' }
  /** The trail (D-131): who walks, from the back to the front, and what two of them make together. */
  /** `where`: another trail, once the stop they are at is done with (D-139). */
  | { type: 'trail'; act: 'walk'; team: KidId[]; pair: KidId | null; where?: string }
  /** A friend's trick, now; a nap cut short; the bag home. */
  | { type: 'trail'; act: 'trick'; friend: number }
  | { type: 'trail'; act: 'take'; where?: string }
  /** `stay`: they don't go over to another trail after all. */
  | { type: 'trail'; act: 'again' | 'stay' };

/** Why a purchase or setting was refused; the UI explains it, and nothing changes. */
export type RejectReason =
  | 'cost'
  | 'maxLevel'
  | 'full'
  | 'noRoom'
  | 'locked'
  | 'undiscovered'
  | 'notSpawnable'
  | 'gone'
  | 'plotsBusy'
  | 'plotFull'
  | 'tooFewKids'
  /** There is only one of this kid (D-139): no plot takes it. */
  | 'onlyOne'
  /** The plot's sprout is ready: it can't be cancelled (D-074). */
  | 'ready'
  /** The plot's sprout is still growing: there is nothing to bring up yet (D-088). */
  | 'notReady'
  /** The kid won't eat that food (D-056). Nothing is spent. */
  | 'hated'
  /** Not a food, or not an allowed name (GUI_MVP §18.2). */
  | 'invalid'
  /** The kid already has that name, or has none to clear. */
  | 'unchanged'
  /** The pantry has no bite of that food (D-069). */
  | 'noFood'
  /** The field has no food chosen yet (D-069). */
  | 'noCrop'
  /** The field has no free place for that many kids (D-069). */
  | 'fieldFull'
  /** The field's food or roster changed since the player reviewed it (D-069, GUI_MVP §22.4-22.5). */
  | 'changed'
  /** As many decorations as the garden holds stand in it (D-130). */
  | 'gardenFull';

export type SpawnSource = 'garden' | 'weather' | 'instant' | 'compendium' | 'offline' | 'sprout' | 'trail';

/** Who a card's action was for: a kid on the map, or one farming (D-069). */
export type KidRef = Pick<Kid, 'id' | 'type'> & { name?: string };

/**
 * A food field (D-069): its food, the kids working it (kept as they went in, like planted
 * kids: they come back with their id, name and what is left of their happiness), and its
 * progress toward the next bite, a fraction of one.
 */
export interface Field {
  food: string | null;
  workers: Omit<PlantedKid, 'happy'>[];
  progress: number;
}

/** What a started seed sprouts (D-061): decided at Start growing, so saves never change it. */
export interface Sprout {
  type: KidId;
}

/** A kid as it was planted (GUI_MVP §15.4: the plot detail still shows it). */
export interface PlantedKid {
  /** The kid's id on the map; it keeps it if it comes back (D-074). */
  id: number;
  type: KidId;
  look: Look;
  /** Its name, which comes back with it (D-074) and ends when the seed sprouts (D-057). */
  name?: string;
  /** Happy when added (D-056): it counts one tier higher in the odds, for good (GUI_MVP §15.3). */
  happy?: boolean;
  /** Happiness it still has: it keeps counting down in the plot, and comes back with the kid (D-074). */
  happiness?: { left: number; favourite: boolean };
}

/** One arrival to show in the new-kid popup (D-087, D-088): kept until acknowledged. */
export interface PendingArrival {
  source: 'garden' | 'plot' | 'fusion';
  type: KidId;
  /** Its saved look; `scale` (absent in an older save: 1) is drawn too (§27.4). */
  look: { body: string; face: string; scale?: number };
  /** Its kind was not in the Dex before this birth. */
  isNew: boolean;
  /** Potatokens the sim awarded with it. */
  potatokens: number;
  /** Which of the source's lines, chosen once (§27.5). */
  line: number;
  /** The kid, while it may still be on the map (the popup waits until it is drawn). */
  kidId?: number;
}

/** One return summary not yet shown (§27.5): the report's totals, kept until dismissed. */
export interface Recap {
  seconds: number;
  materials: number;
  potatokens: number;
  /** Garden arrivals while away. */
  arrived: number;
  /** Kinds first found among them, each shown in its own popup first. */
  newKinds: number;
  plotsWaiting: number;
  food: Record<string, number>;
}

/** The twelve affordability lessons (D-086, GUI_MVP §27.2), and wishes (D-130). */
export type LessonId = 'planting' | 'potatokens' | 'garden' | 'capacity' | 'naming' | 'bias' | 'fields' | 'feeding' | 'plot-space' | 'field-space' | 'compendium' | 'returns' | 'wishes';

/**
 * The introduction and lessons of this save (D-086, GUI_MVP §27.3, `lessonVersion` 2): kept with
 * the game, so one save's unlocks never touch another's. The sim never reads it.
 */
export interface Lessons {
  version: 2;
  intro: 'notStarted' | 'inProgress' | 'skipped' | 'completed';
  /** The introduction's page to show next, 1 to 3. */
  introPage: number;
  /** Lessons seen for good, in the order they were. */
  seen: LessonId[];
  /** Lessons waiting to be shown, oldest first. */
  pending: LessonId[];
  /** The player's first fusion discovery opened the lessons (§27.3); it never closes. */
  firstFusion: boolean;
}

/** What the player has yet to see, oldest first. */
export interface Presentation {
  arrivals: PendingArrival[];
  recaps: Recap[];
}

/** A plot's seed (D-061): the kids planted in it, then, once started, its sprout. */
export interface Seed {
  /** The kids planted, in order: `minKids` to `maxKids` before it can start. */
  planted: PlantedKid[];
  /** Null while the plot is still filling; set when the player starts it growing. */
  sprout: Sprout | null;
  /** A lucky seed went in as it started (D-131). */
  lucky?: true;
  /** Seconds grown since it started, online and offline; ready at `balance.planting.growSeconds`. */
  grown: number;
}

/** One unlocked plot: empty, or growing a seed. */
export interface Plot {
  seed: Seed | null;
}

/**
 * Why a ready plot hasn't sprouted when tapped (GUI_MVP §15.3): no spot by the Garden is clear. A full map
 * no longer holds a sprout back (D-084).
 */
export type PlotWaiting = 'noRoom';

/** What offline catch-up credited (plan §3); the return screen shows it. */
export interface OfflineReport {
  /** Seconds credited: all the wall time since `accountedUntil` (no cap, D-080). */
  seconds: number;
  materials: number;
  /** Potatokens from Dex milestones that offline spawns reached. */
  potatokens: number;
  spawned: Kid[];
  /** Potatokens each arrival brought (a Dex milestone it reached), by kid id; included in `potatokens`. */
  awards: Record<number, number>;
  /** Plots ready on return but waiting for room. */
  plotsWaiting: number;
  /** Bites the fields grew while away, by food (D-069). */
  food: Record<string, number>;
}

type PurchaseCommand = Extract<Command, { type: 'upgrade' | 'setBias' | 'instantSpawn' | 'respawn' | 'unlockPlot' }>;

/** What happened during a step; rendering and audio react only to these. */
export type GameEvent =
  /** `plot`: the plot a sprout came up from (0-based). */
  | { type: 'spawned'; kid: Kid; source: SpawnSource; plot?: number }
  | { type: 'fused'; parents: [Kid, Kid]; child: Kid; firstDiscovery: boolean }
  | { type: 'pickedUp'; kidId: number }
  | { type: 'dropped'; kidId: number }
  /** A kid was planted in `plot` (0-based); `count`: the kids in it now. */
  | { type: 'planted'; kid: Kid; plot: number; count: number }
  /** A kid came back out of `plot` to the map (D-074); `count`: the kids left in it. */
  | { type: 'unplanted'; kid: Kid; plot: number; count: number }
  /** A bite accepted (D-056): the kid is happy from now, replacing any earlier happiness. */
  | { type: 'fed'; kid: KidRef; food: string; favourite: boolean }
  /** A name given, or cleared (`null`) (D-057). */
  | { type: 'named'; kid: KidRef; name: string | null }
  /** The player put a kid on a decoration's slot (D-090). */
  | { type: 'visited'; kid: KidRef; site: number; slot: string }
  /** A plot started growing; its sprout is decided (not revealed until it comes up). */
  | { type: 'growing'; plot: number }
  | { type: 'plotUnlocked'; plots: number }
  /** A field bought (D-069); `fields`: how many there are now. */
  | { type: 'fieldUnlocked'; fields: number }
  /** A field's food chosen or changed (D-069). */
  | { type: 'fieldFood'; field: number; food: string }
  /** A kid started farming `field`; `count`: the kids in it now. */
  | { type: 'farming'; kid: Kid; field: number; count: number }
  /** A farming kid came back to the map; `count`: the kids left in the field. */
  | { type: 'unfarmed'; kid: Kid; field: number; count: number }
  /** Whole bites a field added to the pantry (D-069). */
  | { type: 'harvested'; field: number; food: string; bites: number }
  | { type: 'upgraded'; building: BuildingId; level: number }
  | { type: 'biasSet'; kidType: KidId | null }
  | { type: 'rejected'; command: Command['type']; reason: RejectReason }
  /** A kid has a wish (D-130). */
  | { type: 'wished'; wish: Wish }
  /** Its wish came true: the clue it gave, as it is now, or the Potatokens instead. */
  | { type: 'wishGranted'; wish: Wish; kid: KidRef; clue: Clue | null; potatokens: number }
  /** A kind of kid gained its nth heart (D-130), by what was done for this kid of it. */
  | { type: 'heart'; kid: KidRef; heart: number }
  /** Decorations (D-130): `site` is the place in the garden. */
  | { type: 'decorationPlaced'; id: string; site: number; paid: number }
  | { type: 'decorationMoved' | 'decorationStored' | 'decorationUndone'; id: string; site: number }
  /** Potatokens earned (spends are implied by the command that caused them). */
  /** Somebody came to the flower arch (D-130); did what it came for, or was sent on; and went. */
  | { type: 'visitorCame' | 'visitorLeft'; who: string }
  /** What happened on the trail in this step. */
  | { type: 'trail'; events: TrailEvent[] }
  /** The bag came home, with these clues. */
  | { type: 'bagTaken'; where: string; bag: Bag; clues: Clue[] }
  | { type: 'visitorDone'; who: string; passed: boolean; gift: string | null; clue: Clue | null }
  | { type: 'earned'; potatokens: number; reason: 'discovery' | 'milestone' | 'wish' };

/**
 * Everything a save needs (plan §4). The world's bounds and scenery come from the map
 * data, not the save, so a save survives map changes.
 */
export type PersistedState = Omit<GameState, 'world'> & { world: Pick<World, 'kids' | 'nextKidId'> };

export interface GameState {
  world: World;
  rngState: number;
  /** Separate stream for appearance and ambient choices, so cosmetics never shift gameplay rolls. */
  cosmeticRngState: number;
  /** Separate stream for which type the Garden spawns next, independent of wandering and cosmetics. */
  spawnRngState: number;
  /** Separate stream for wishes and clues (D-130). */
  wishRngState: number;
  /** Separate stream for who visits, and when (D-130). */
  visitorRngState: number;
  /** Seconds accumulated toward the next spawn, in [0, interval]. Persisted (plan §3). */
  spawnProgress: number;
  /** Garden spawns so far, online and offline: the first few make the tutorial (D-052). */
  gardenSpawns: number;
  /** Unlocked plots, in order (D-054). */
  plots: Plot[];
  /** Bought food fields, in order (D-069). */
  fields: Field[];
  /** What the garden's weather is worked out from (D-130); null for a garden without any. */
  sky: SkyState | null;
  /** Whole bites of each food, from the fields (D-069). */
  pantry: Record<string, number>;
  /** Open wishes, and the clues they gave (D-130). */
  wishes: WishState;
  /** How close the player and each kind of kid are (D-130). */
  friendship: FriendshipState;
  /** The decorations the player has, and where they stand (D-130). */
  decor: DecorState;
  /** Who is at the flower arch, and when somebody comes next (D-130). */
  visitors: VisitorState;
  /** The friends out on the trail, and their bag (D-131). */
  trail: TrailState;
  /** The kids of the weather (D-130): who waits on the step, and how long each has kept the player waiting. */
  weatherKids: WeatherKidState;
  /**
   * What the player has yet to see (D-087, GUI_MVP §27.5): saved in the same write as the
   * births and the catch-up it shows, so neither can be saved without the other. The sim
   * never reads it; the HUD adds and acknowledges.
   */
  presentation: Presentation;
  /**
   * The introduction and lessons (§27.3). Null in a save from before them, until the HUD adopts
   * it from the old first-run tutorial's record and the save's own evidence.
   */
  lessons: Lessons | null;
  /** Kid types the player has seen born from a recipe or the Garden. */
  discoveredKids: KidId[];
  /** Recipe pair keys (`pairKey`) the player has triggered. */
  discoveredRecipes: string[];
  /** Soft currency, earned passively by every kid on the map (D-020). Fractional. */
  materials: number;
  /** Hard currency: whole numbers only (D-019). */
  potatokens: number;
  buildings: Record<BuildingId, number>;
  /** The spawn-pool type the bias building favours. */
  biasTarget: KidId | null;
  /** How many Dex milestones have paid out, in balance order. */
  milestonesPaid: number;
  /**
   * Wall-clock ms up to which spawns and income are credited: the single accounting
   * boundary for online and offline time (plan §3). A high-water mark: it never moves back.
   */
  accountedUntil: number;
}

/** Weighted appearance options, derived from the rig (art data) with boxes in world units. */
export interface LookTable {
  bodies: { id: string; weight: number; box: Box }[];
  faces: { id: string; weight: number }[];
  sizes: { scale: number; weight: number }[];
  /** Wild kids' boxes at scale 1 (D-072, D-073): their own bodies, whatever their saved body id. */
  types?: Record<string, Box>;
}

/** How long rest activities last; derived from the rig's scheduler and clip lengths. */
export interface Ambient {
  weights: { look: number; wave: number; sit: number; sleep: number; habit?: number };
  /** How long each kid type's own habit lasts (D-099); a type without one never picks it. */
  habitSeconds?: Record<string, number>;
  /** Chance a rest is an ambient activity rather than a plain pause. */
  chance: number;
  /** The rig's stationary wait before an ambient pose may start (scheduler.stationaryDelaySeconds). */
  stationaryDelay: [number, number];
  lookSeconds: number;
  waveSeconds: number;
  /** sit-down transition + hold + stand-up transition. */
  sitSeconds: (hold: number) => number;
  sleepSeconds: (hold: number) => number;
  seatedHold: [number, number];
  sleepHold: [number, number];
}

export interface GameOptions {
  bounds: Bounds;
  /** Where kids appear: the Garden's spawn outlet. */
  spawnAt: { x: number; y: number };
  obstacles?: Obstacle[];
  looks?: LookTable;
  ambient?: Ambient;
  /** Wall-clock ms at creation: a new save is accounted up to now. */
  now?: number;
  /**
   * Each food field's bay, in field order (Codex's farm_v2): a bought field is scenery, so
   * nothing wanders, spawns or lands in it (GUI_MVP §22.1).
   */
  fieldBays?: Obstacle[];
  /** Each planting plot's ground, in plot order: scenery once the plot is unlocked (D-125). */
  plotGrounds?: Obstacle[];
  /** Decorations kids use (D-090); their obstacles come with `obstacles`, marked by site. */
  sites?: Site[];
  /** Decorations the player may move and buy (D-130): with it, `sites` follow the state. */
  decor?: DecorOptions;
  /** Ms from UTC to the player's own time of day: with it, the garden has weather (D-130). */
  skyOffset?: number;
  /** Where water stands on the paths in the rain: kids jump in it. */
  puddles?: readonly { x: number; y: number }[];
  /** Where visitors stand (D-130): with it, they come. */
  visitors?: VisitorOptions;
}

export { plantsHappy } from './planting';

/** How many of each decoration are in a list. */
function count(list: readonly { id: string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { id } of list) out[id] = (out[id] ?? 0) + 1;
  return out;
}

export class Game {
  readonly state: GameState;
  private readonly rng: Rng;
  private readonly cosmetic: Rng;
  private readonly spawnRng: Rng;
  private readonly wishRng: Rng;
  private readonly visitorRng: Rng;
  private readonly recipes: Map<string, KidId>;
  private readonly spawnTable: { id: KidId; weight: number }[];
  private readonly tiers: Map<KidId, number>;
  private readonly specials: ReadonlySet<KidId>;
  private readonly rares: ReadonlySet<KidId>;
  private readonly looks: LookTable;
  private readonly spawnAt: { x: number; y: number };
  private readonly ambient: Ambient | undefined;
  readonly sites: Site[];
  private readonly decor: Decor | null;
  private readonly plotGrounds: readonly Obstacle[];
  /** Visits of kids held now, to put back if the press ends as a tap (D-090). */
  private readonly lifted = new Map<number, { visit: Visit; x: number; y: number }>();
  /** A due Garden spawn found no free spot near the outlet (shown as "Waiting for room"). */
  private blocked = false;
  /** What planting, farming and feeding work with: this game's state and the few things they ask of it. */
  private readonly ctx: SimContext;
  private readonly planting: Planting;
  private readonly farming: Farming;
  private readonly wishes: Wishes;
  private readonly friendship: Friendship;
  private readonly visitors: Visitors | null;
  /** Null for content without a trail. */
  readonly trails: Trails | null;
  private readonly weatherKids: WeatherKids;
  /** The sky over the garden, by the clock it is credited to (`accountedUntil`). */
  readonly weather: Weather;
  private readonly puddles: Puddles;

  constructor(
    private readonly content: Content,
    options: GameOptions,
    seed: number,
    /** A loaded save (already validated): restores it instead of starting a new map. */
    saved?: PersistedState,
  ) {
    this.rng = createRng(seed);
    this.cosmetic = createRng((seed ^ 0x9e3779b9) >>> 0);
    this.spawnRng = createRng((seed ^ 0x85ebca6b) >>> 0);
    this.wishRng = createRng((seed ^ 0xc2b2ae35) >>> 0);
    this.visitorRng = createRng((seed ^ 0x27d4eb2f) >>> 0);
    this.recipes = new Map(content.recipes.map((r) => [pairKey(r.a, r.b), r.result]));
    this.spawnTable = Object.entries(content.balance.spawnWeights).map(([id, weight]) => ({ id, weight }));
    this.tiers = new Map(content.kids.map((k) => [k.id, k.tier]));
    this.specials = new Set(content.kids.filter((k) => k.special).map((k) => k.id));
    this.rares = new Set(content.kids.filter((k) => k.rare).map((k) => k.id));
    this.spawnAt = options.spawnAt;
    this.ambient = options.ambient;
    this.sites = [...(options.sites ?? [])];
    this.plotGrounds = options.plotGrounds ?? [];
    this.looks = options.looks ?? {
      bodies: [{ id: DEFAULT_LOOK.body, weight: 1, box: defaultBox(content.balance.body.radius) }],
      faces: [{ id: DEFAULT_LOOK.face, weight: 1 }],
      sizes: [{ scale: 1, weight: 1 }],
    };
    this.state = {
      // Its own list: a bought field's bay joins this game's scenery only (Codex review, #90).
      world: createWorld(options.bounds, [...(options.obstacles ?? [])]),
      rngState: this.rng.state,
      cosmeticRngState: this.cosmetic.state,
      spawnRngState: this.spawnRng.state,
      wishRngState: this.wishRng.state,
      visitorRngState: this.visitorRng.state,
      spawnProgress: 0,
      gardenSpawns: 0,
      plots: Array.from({ length: content.balance.planting.startPlots }, () => ({ seed: null })),
      fields: [],
      sky: null,
      pantry: {},
      wishes: noWishes(content.balance.wishes.everySeconds),
      friendship: {},
      decor: { owned: count(options.decor?.start ?? []), placed: (options.decor?.start ?? []).map((p) => ({ ...p })), recent: [] },
      visitors: noVisitors(content.balance.visitors.firstSeconds),
      trail: noTrail(),
      weatherKids: noWeatherKids(),
      presentation: { arrivals: [], recaps: [] },
      lessons: { version: 2, intro: 'notStarted', introPage: 1, seen: [], pending: [], firstFusion: false },
      discoveredKids: [],
      discoveredRecipes: [],
      materials: content.balance.economy.startingMaterials,
      potatokens: content.balance.economy.startingPotatokens,
      buildings: Object.fromEntries(BUILDING_IDS.map((b) => [b, content.balance.buildings[b].startLevel])) as Record<BuildingId, number>,
      biasTarget: null,
      milestonesPaid: 0,
      accountedUntil: options.now ?? 0,
    };
    this.ctx = {
      content,
      state: this.state,
      rng: this.rng,
      spawnRng: this.spawnRng,
      capacity: () => this.capacity,
      isRecipe: (a, b) => this.recipes.has(pairKey(a.type, b.type)),
      lookWithBox: (look, type) => this.lookWithBox(look, type),
      spotAtOutlet: (box) => this.freeSpot(box, this.spawnAt.x, this.spawnAt.y),
      newbornFits: (type) => this.freeSpot(this.typed(type, this.peekLook()).box, this.spawnAt.x, this.spawnAt.y) !== null,
      sproutAtOutlet: (type, events) => this.spawnAtOutlet(() => type, 'sprout', events, type),
      rollSpawnType: () => this.rollSpawnType(),
    };
    this.planting = new Planting(this.ctx);
    this.farming = new Farming(this.ctx, options.fieldBays ?? []);
    this.wishes = new Wishes(this.ctx, this.sites, this.wishRng, (n, events) => this.earn(n, 'wish', events));
    this.friendship = new Friendship(this.ctx);
    this.decor = options.decor ? new Decor(this.ctx, options.decor, this.sites, this.spawnAt) : null;
    this.visitors = options.visitors
      ? new Visitors(this.ctx, options.visitors, this.sites, this.visitorRng, {
          income: () => this.income,
          hasClue: () => this.wishes.hasClue,
          giveClue: () => this.wishes.letter(),
          give: (id) => this.decor?.give(id),
        })
      : null;
    this.trails = content.trail
      ? new Trails(this.ctx, content.trail, {
          giveClue: () => this.wishes.letter(),
          give: (id) => this.decor?.give(id),
          bring: (type, events) => this.state.world.kids.length < this.capacity && this.spawnAtOutlet(() => type, 'trail', events, type) !== null,
          closer: (type, events) => {
            this.friendship.walked({ id: this.state.world.kids.find((k) => k.type === type)?.id ?? -1, type }, events);
            this.decor?.keepsake(type);
          },
          walkedAway: (team) => {
            for (const kid of this.wishes.walkedAway(team)) {
              this.friendship.wished(kid, []);
              this.decor?.keepsake(kid.type);
            }
          },
        })
      : null;
    this.state.world.obstacles.push(...this.plotGrounds.slice(0, saved ? saved.plots.length : this.state.plots.length));
    if (saved) {
      // Bought fields are scenery before kids are placed: one standing in a bay moves (§22.1).
      for (let i = 0; i < saved.fields.length; i++) this.farming.addBay(i);
      this.restore(saved);
    }
    // The garden's own sky begins once and stays: also in a save from before there was any.
    if (options.skyOffset !== undefined) this.state.sky ??= { seed, offset: options.skyOffset };
    this.weather = new Weather(this.state.sky, content.balance.weather);
    this.weatherKids = new WeatherKids(
      this.ctx,
      this.weather,
      () => this.state.world.kids.length < this.capacity,
      (type, source, events, waited) => this.spawnAtOutlet(() => type, source, events, type, waited ? STEP_LOOK : undefined),
    );
    this.puddles = new Puddles(options.puddles ?? []);
    if (saved) return;
    for (let i = 0; i < content.balance.spawn.startingKids; i++) {
      // Starting kids appear around the spawn outlet, each on a free spot (D-039).
      const look = this.rollLook();
      const p = this.freeSpot(look.box, this.spawnAt.x + (this.rng.next() - 0.5) * 600, this.spawnAt.y + this.rng.next() * 400);
      if (!p) continue;
      // Starting kids seed the Dex directly: a new save hasn't earned any milestone yet.
      const type = this.add(this.rollSpawnType(), p, 0, look).type;
      if (!this.state.discoveredKids.includes(type)) this.state.discoveredKids.push(type);
    }
    this.state.milestonesPaid = this.milestonesReached();
    this.syncRngState();
  }

  /** A deep copy of the state to save: no live references into the running game. */
  persisted(): PersistedState {
    this.syncRngState();
    const { world, ...rest } = this.state;
    return structuredClone({ ...rest, world: { kids: world.kids, nextKidId: world.nextKidId } });
  }

  private restore(saved: PersistedState): void {
    const copy = structuredClone(saved);
    Object.assign(this.state, copy, { world: { ...this.state.world, kids: copy.world.kids, nextKidId: copy.world.nextKidId } });
    // The garden as the player left it, before its kids are placed.
    this.decor?.settle();
    this.visitors?.settle();
    this.trails?.settle();
    for (const kid of this.state.world.kids) {
      // Nobody is mid-drag in a loaded game, and the box always follows the current art.
      kid.held = false;
      // Appearance is cosmetic: a body or face the current art doesn't have (e.g. retired
      // in a later version) maps to the first one rather than failing to draw (Codex review, PR #30).
      const { box, ...look } = this.lookWithBox(kid.look, kid.type);
      kid.look = look;
      kid.box = box;
    }
    // Farming kids are drawn too: the same fallback for a body or face the art no longer has
    // (Codex review, #90).
    for (const worker of this.state.fields.flatMap((f) => f.workers)) {
      const { body, face, scale } = this.lookWithBox(worker.look, worker.type);
      worker.look = { body, face, scale };
    }
    // A save from another map (schemas 8 and 10 moved kids with the Garden, D-071, D-076), or a box
    // grown with new art, may leave a kid in scenery or another kid: it moves to the nearest
    // free spot clear of recipe partners, so loading never fuses it.
    for (const kid of this.state.world.kids) {
      // A visit to a decoration this map doesn't have (another map) ends (D-090).
      const v = visitOf(kid);
      if (v && !slotOf(this.sites, v)) kid.activity = { kind: 'walk' };
      if (docked(kid) || isFree(this.state.world, kid.box, kid.x, kid.y, kid.id)) continue;
      const spot = clearSpotFor(this.state.world, kid, this.content.balance.body.touchSlack, this.ctx.isRecipe);
      if (spot) [kid.x, kid.y] = [spot.x, spot.y];
    }
    this.rng.setState(copy.rngState);
    this.cosmetic.setState(copy.cosmeticRngState);
    this.spawnRng.setState(copy.spawnRngState);
    this.wishRng.setState(copy.wishRngState);
    this.visitorRng.setState(copy.visitorRngState);
    this.wishes.settle();
  }

  /** Whether decoration `id` may stand there, or why not (D-130): the drag asks as it goes. */
  decorMisfit(id: string, x: number, y: number, site: number | null = null): Misfit | null {
    return this.decor?.misfit(id, { x, y }, site) ?? null;
  }

  /** Whether the garden's last change can be taken back. */
  get decorUndoable(): boolean {
    return this.decor?.undoable ?? false;
  }

  /** How many of a decoration are put away. */
  decorStored(id: string): number {
    return this.decor?.stored(id) ?? 0;
  }

  /**
   * Garden spawn interval, seconds: the tutorial's for its first spawns (D-052), then
   * `base · factor^(level−1)` (plan §3).
   */
  get interval(): number {
    const sp = this.content.balance.spawn;
    if (this.state.gardenSpawns < sp.tutorialSpawns) return sp.tutorialIntervalSeconds;
    return this.gardenInterval(this.state.buildings.garden);
  }

  /** The Garden's schedule at `level`, after the tutorial: what an upgrade buys. */
  gardenInterval(level: number): number {
    return this.content.balance.spawn.intervalSeconds * this.content.balance.economy.gardenIntervalFactor ** (level - 1);
  }

  /** Whether a visitor's letter has a clue to bring now (D-130). */
  get canGiveClue(): boolean {
    return this.wishes.hasClue;
  }

  /** Map capacity: `base + perLevel·(level−1)` (plan §3). */
  get capacity(): number {
    const e = this.content.balance.economy;
    return this.content.balance.spawn.capacity + e.capacityPerLevel * (this.state.buildings.capacity - 1);
  }

  /** Materials per second from every kid on the map: the sum of `base · 2^(tier−1)` (D-020). */
  get income(): number {
    let sum = 0;
    for (const k of this.state.world.kids) sum += this.incomeOfKid(k);
    return sum;
  }

  /** What one kid earns per second: its type's rate (a rare's through its tier, D-072), more if happy (D-056). */
  incomeOfKid(kid: Pick<Kid, 'type' | 'happy'>): number {
    return this.baseIncomeOfKid(kid) * this.happyMultiplier(kid);
  }

  /** What a kid earns when not happy: its type's rate. */
  private baseIncomeOfKid(kid: Pick<Kid, 'type'>): number {
    return this.incomeOf(kid.type);
  }

  /** How many times as much a kid earns while happy (D-056): 1 when it isn't. */
  happyMultiplier(kid: Pick<Kid, 'happy'>): number {
    if (!kid.happy || kid.happy.left <= 0) return 1;
    const f = this.content.balance.feeding;
    if (kid.happy.small) return this.content.balance.decorations.happyMultiplier;
    return kid.happy.favourite ? f.favouriteMultiplier : f.happyMultiplier;
  }

  /**
   * What releasing kid `heldId` onto kid `targetId` would make now (D-083's drag preview), or
   * null: only a recipe pair the fusion step would take, so neither may be in its newborn
   * grace (resolveFusions; Codex review, #103).
   */
  dropResult(heldId: number, targetId: number): KidId | null {
    const kids = this.state.world.kids;
    const a = kids.find((k) => k.id === heldId);
    const b = kids.find((k) => k.id === targetId);
    // A kid on a visit never fuses (D-090): no preview promises it (Codex review round 2, #121).
    if (!a || !b || a.grace > 0 || b.grace > 0 || visiting(b)) return null;
    return this.recipes.get(pairKey(a.type, b.type)) ?? null;
  }

  incomeOf(type: KidId): number {
    return this.content.balance.economy.materialsPerSecond * 2 ** ((this.tiers.get(type) ?? 1) - 1);
  }

  /** Materials to upgrade a building from its current level, or null at max level. */
  upgradeCost(building: BuildingId): number | null {
    const b = this.content.balance.buildings[building];
    const level = this.state.buildings[building];
    if (level >= b.maxLevel) return null;
    return Math.ceil(b.costBase * b.costGrowth ** level);
  }

  /** Compendium respawn price for a type, in each currency. */
  respawnCost(type: KidId): { materials: number; potatokens: number } {
    const e = this.content.balance.economy;
    const tier = this.tiers.get(type) ?? 1;
    return { materials: Math.ceil(e.respawnMaterials * 2 ** (tier - 1)), potatokens: e.respawnPotatokensPerTier * tier };
  }

  /**
   * A due Garden spawn is waiting because no spot near the Garden is free, though the map
   * isn't full (GUI_MVP §3: "Waiting for room" only after a real failed placement).
   */
  get waitingForRoom(): boolean {
    return this.blocked;
  }

  /** Spawn-pool weights with the bias building applied. */
  get spawnWeights(): { id: KidId; weight: number }[] {
    const s = this.state;
    const factor = 1 + this.content.balance.economy.biasWeightPerLevel * s.buildings.bias;
    return this.spawnTable.map((e) => (e.id === s.biasTarget ? { id: e.id, weight: e.weight * factor } : e));
  }

  get touchSlack(): number {
    return this.content.balance.body.touchSlack;
  }

  /**
   * Where a held kid would land if dropped near (x, y): the nearest spot where its box
   * touches nothing (D-039, D-043). The scene draws the held kid there, so a lifted kid
   * never overlaps anyone either; it can still sit right against a recipe partner.
   */
  landingSpot(
    kidId: number,
    x: number,
    y: number,
    drawn?: Map<number, { x: number; y: number }>,
    limit?: Bounds,
  ): { x: number; y: number } | null {
    const world = this.state.world;
    const kid = world.kids.find((k) => k.id === kidId);
    if (!kid) return null;
    if (!drawn || drawn.size === 0) return findFreeSpot(world, kid.box, x, y, kid.id, limit);
    // Free against both where neighbours ARE (the sim, so the drop won't be re-resolved)
    // and where they're DRAWN this frame (interpolated), so the preview never overlaps
    // a neighbour on screen either (render-time separation; Codex review, PR #14).
    const ghosts = world.kids.flatMap((k) => {
      const d = drawn.get(k.id);
      return d && (d.x !== k.x || d.y !== k.y) ? [{ ...k, x: d.x, y: d.y }] : [];
    });
    return findFreeSpot({ ...world, kids: [...world.kids, ...ghosts] }, kid.box, x, y, kid.id, limit);
  }

  /** Advances one fixed step. */
  step(commands: Command[], dt: number = STEP): GameEvent[] {
    const events: GameEvent[] = [];
    // A save may already be past a milestone added since: with a full Dex, no discovery is left to pay it.
    this.payMilestones(events);
    const { seen, targeted } = this.applyCommands(commands, events);
    const world = this.state.world;
    // A drop resolves its contacts first: a partner walking away mustn't escape the touch
    // the player saw at release (Codex review, PR #14).
    if (commands.some((c) => c.type !== 'pickUp')) this.resolveFusions(events, seen, targeted);
    for (const kid of world.kids) kid.grace = Math.max(0, kid.grace - dt);
    // Income for the step, from the kids present after commands (plan §3).
    this.state.materials += this.income * dt;
    // Happiness wears off (D-056), after this step's income.
    for (const kid of world.kids) {
      if (!kid.happy) continue;
      kid.happy.left -= dt;
      if (kid.happy.left <= 0) delete kid.happy;
    }
    wearOffAway(this.state, dt);
    const now = this.state.accountedUntil;
    const grown = (crop: Crop) => dt + this.weather.extra(now, now + dt * 1000, crop);
    this.farming.advance(grown('fields'), events);
    // Visits first (D-090): walking to, sitting at and leaving decorations.
    stepVisits(world, this.sites, this.content.balance.wander.speed, this.content.balance.decorations, dt, this.rng, (kid, x, y) => blockedByScenery(world, x, y), (kid) => this.cheer(kid));
    const { sky } = this.weather.at(now);
    this.puddles.step(world, sky === 'rain' || sky === 'rainbow', dt);
    stepWander(
      world,
      this.rng,
      this.content.balance.wander,
      dt,
      (kid, phase) => (phase === 'stop' && maybeVisit(world, this.sites, kid, this.content.balance.decorations, this.rng)) || this.rest(phase, kid),
      (kid, x, y) => blockedByScenery(world, x, y),
    );
    // Touching recipe pairs fuse first, so a kid dropped against its partner fuses.
    this.resolveFusions(events);
    separate(world);
    // Started seeds grow; a ready one waits for the player's tap (D-088).
    this.planting.advance(grown('plots'));
    // Whoever waits on the step first, then the weather's, then the Garden's own: in the order they
    // come in while away, so the last free spot goes to the same kid either way.
    this.weatherKids.letIn('weather', events);
    const moment = this.weatherKids.next(now, now + dt * 1000);
    if (moment) this.weatherKids.call(moment, 'weather', events);
    this.advanceSpawn(dt, events);
    this.trails?.step(dt, events);
    // Last: what this step did may have granted a wish (D-130).
    this.wishes.step(dt, events);
    // After the wishes: one granted counts toward its kind's hearts.
    this.friendship.step(dt, events);
    for (const e of [...events]) if (e.type === 'heart') this.decor?.keepsake(e.kid.type);
    // A visitor's favour may have been done in this step, too.
    this.visitors?.step(dt, events);
    // This step's time is now credited (plan §3): online time is never credited again offline.
    this.state.accountedUntil += dt * 1000;
    this.syncRngState();
    return events;
  }

  /**
   * Offline catch-up (plan §3, D-018), for time the app was suspended. Deliberately
   * simpler than online play: no wandering and no fusions. Garden spawns fill free slots
   * on the interval schedule, and every kid earns from the moment it exists. Credits
   * all the time after `accountedUntil`, however long (D-080: no cap), then advances it to
   * `now`; every step below is closed-form or bounded by capacity and plots, so a long
   * absence costs no more than a short one. A clock that
   * reads earlier than `accountedUntil` credits nothing and moves nothing back.
   */
  reconcile(now: number): OfflineReport {
    const s = this.state;
    const away = Math.max(0, (now - s.accountedUntil) / 1000);
    const since = s.accountedUntil;
    s.accountedUntil = Math.max(s.accountedUntil, now);
    // What grows also has the weather it had while the player was away (D-130).
    const grown = (crop: Crop) => away + this.weather.extra(since, s.accountedUntil, crop);
    // A visit the absence outlasts ends (D-090): its kid is back at its slot's approach, or the
    // nearest free spot, walking. A kid seated for longer than that (a reload) stays.
    if (away > 0) this.endVisits(away);

    const events: GameEvent[] = [];
    const spawned: Kid[] = [];
    const awards: Record<number, number> = {};
    /** Offline arrivals, seconds into the absence. */
    const arrived = new Map<number, number>();
    // Each kid earns its base rate for the whole absence, and its happy extra only until the
    // happiness wears off (D-056), which it does offline too.
    let materials = 0;
    /** What each earns a second: its base from when it came, and more until its happiness wore off. */
    const earning: { base: number; from: number; more: number; until: number }[] = [];
    for (const kid of s.world.kids) {
      const base = this.baseIncomeOfKid(kid);
      earning.push({ base, from: 0, more: base * (this.happyMultiplier(kid) - 1), until: kid.happy?.left ?? 0 });
      materials += base * away + base * (this.happyMultiplier(kid) - 1) * Math.min(away, kid.happy?.left ?? 0);
      if (kid.happy) {
        kid.happy.left -= away;
        if (kid.happy.left <= 0) delete kid.happy;
      }
    }
    wearOffAway(this.state, away);
    // Fields keep growing while away, for the credited time (D-069).
    const food: Record<string, number> = {};
    for (const e of this.farming.advance(grown('fields'), [])) if (e.type === 'harvested') food[e.food] = (food[e.food] ?? 0) + e.bites;
    const admit = (kid: Kid, at: number) => {
      kid.grace = 0; // it has been around for a while
      spawned.push(kid);
      arrived.set(kid.id, at);
      earning.push({ base: this.incomeOfKid(kid), from: at, more: 0, until: 0 });
      materials += this.incomeOfKid(kid) * Math.max(0, away - at);
    };
    // Started seeds keep growing (D-061); a ripe one waits for the player's tap (D-088).
    this.planting.advance(grown('plots'));
    // First spawn when the current interval completes; a banked spawn (progress at the
    // interval) is due at once. The interval is read per spawn: the tutorial can end
    // partway through (D-052). Nothing leaves the map offline, so once it's full the Garden
    // stops; once no spot near the outlet is free, nothing more arrives either.
    let t = Math.max(0, this.interval - s.spawnProgress);
    let last: number | undefined;
    // Up to each arrival in turn, so a visitor finds the garden as it was when it came: who had been
    // met, and what the garden earned (Codex review). One due together with a kid comes after it.
    let seen = 0;
    const earned = (at: number) => earning.reduce((sum, e) => sum + (e.from <= at ? e.base : 0) + (at < e.until ? e.more : 0), 0);
    const visitorsUntil = (at: number) => {
      const from = seen;
      if (at <= from) return;
      seen = at;
      // The friends' trail in step with them: who may follow it home is who was known by then (Codex review, #182).
      this.trails?.advance(at - from);
      this.visitors?.advance(at - from, [], (x) => earned(from + x));
    };
    // The weather's kids came in between, each in its own spell (D-130).
    let from = since;
    const weatherUntil = (at: number) => {
      const to = Math.min(s.accountedUntil, since + at * 1000);
      for (let m; (m = this.weatherKids.next(from, to)); from = m.at) {
        const came = (m.at - since) / 1000;
        visitorsUntil(came - 1e-3);
        const kid = this.weatherKids.call(m, 'offline', events);
        if (kid) admit(kid, came);
      }
      from = Math.max(from, to);
    };
    for (const kid of this.weatherKids.letIn('offline', events)) admit(kid, 0);
    // Tolerance absorbs float drift, as in advanceSpawn.
    while (t <= away + 1e-6) {
      weatherUntil(t);
      if (s.world.kids.length >= this.capacity) break;
      visitorsUntil(t - 1e-3);
      const kid = this.spawnAtOutlet(() => this.rollSpawnType(), 'offline', events);
      if (!kid) break;
      s.gardenSpawns++;
      admit(kid, t);
      last = t;
      t += this.interval;
    }
    weatherUntil(away);
    // What each arrival earned (a Dex milestone, D-087): its popup says so.
    let newest: Kid | null = null;
    for (const e of events) {
      if (e.type === 'spawned') newest = e.kid;
      else if (e.type === 'earned' && newest) awards[newest.id] = (awards[newest.id] ?? 0) + e.potatokens;
    }
    // Phase rule (plan §3): after a spawn, progress restarts from the last one; otherwise
    // it keeps accumulating, holding at the interval (one banked spawn) when full.
    s.spawnProgress = Math.min(this.interval, last === undefined ? s.spawnProgress + away : Math.max(0, away - last));
    s.materials += materials;
    // The world lived on (D-053): every kid wandered for its time away, offline spawns
    // from where they arrived, and no recipe pair is left touching (no fusions offline).
    if (away > 0) {
      for (const kid of s.world.kids) kid.grace = Math.max(0, kid.grace - away);
      wanderOffline(
        s.world,
        this.content.balance.wander,
        this.content.balance.body.touchSlack,
        this.rng,
        (kid) => away - (arrived.get(kid.id) ?? 0),
        this.ctx.isRecipe,
      );
    }
    // Wishes come while away too, from the kids here now (D-130).
    this.wishes.advance(away, []);
    this.friendship.advance(away);
    visitorsUntil(away);
    this.syncRngState();
    let potatokens = 0;
    for (const e of events) if (e.type === 'earned') potatokens += e.potatokens;
    const plotsWaiting = s.plots.filter((p) => this.plotReady(p)).length;
    return { seconds: away, materials, potatokens, spawned, awards, plotsWaiting, food };
  }

  /**
   * Applies player commands; returns pairs the player saw touching at a drop, and pairs
   * dropped onto each other (D-051).
   */
  private applyCommands(commands: Command[], events: GameEvent[]): { seen: [number, number][]; targeted: [number, number][] } {
    const { world } = this.state;
    const seen: [number, number][] = [];
    const targeted: [number, number][] = [];
    for (const c of commands) {
      if (c.type === 'upgrade' || c.type === 'setBias' || c.type === 'instantSpawn' || c.type === 'respawn' || c.type === 'unlockPlot') {
        this.applyPurchase(c, events);
        continue;
      }
      if (c.type === 'feed') {
        feed(this.ctx, c, events);
        continue;
      }
      if (c.type === 'name') {
        this.name(c, events);
        continue;
      }
      if (c.type === 'startGrowing') {
        this.planting.start(c.plot, events);
        continue;
      }
      if (c.type === 'plant') {
        this.planting.plant(c, events);
        continue;
      }
      if (c.type === 'harvest') {
        this.planting.harvest(c.plot, events);
        continue;
      }
      if (c.type === 'unplant' || c.type === 'emptyPlot') {
        this.planting.unplant(c, events);
        continue;
      }
      if (c.type === 'unlockField') {
        this.farming.unlock(events);
        continue;
      }
      if (c.type === 'setFieldFood') {
        this.farming.setFood(c, events);
        continue;
      }
      if (c.type === 'farm') {
        this.farming.farm(c, events);
        continue;
      }
      if (c.type === 'unfarm' || c.type === 'emptyField') {
        this.farming.unfarm(c, events);
        continue;
      }
      if (c.type === 'placeDecoration' || c.type === 'moveDecoration' || c.type === 'storeDecoration' || c.type === 'holdDecoration' || c.type === 'undoDecoration') {
        const site = this.decor?.apply(c, events) ?? null;
        // A kid in the hand has no seat to go back to there any more.
        for (const [id, l] of this.lifted) if (l.visit.site === site) this.lifted.delete(id);
        continue;
      }
      if (c.type === 'visitor') {
        this.visitors?.apply(c, events);
        continue;
      }
      if (c.type === 'trail') {
        this.trails?.apply(c, events);
        continue;
      }
      const kid = world.kids.find((k) => k.id === c.kidId);
      if (!kid) {
        // Consumed before the command arrived: a drag just ends.
        continue;
      }
      if (c.type === 'pickUp') {
        kid.held = true;
        // Its visit is remembered: a press that ends as a tap, or a drag let go nowhere, puts it
        // back (Codex review, #121). The slot is free meanwhile.
        const v = visitOf(kid);
        if (v) this.lifted.set(kid.id, { visit: { ...v }, x: kid.x, y: kid.y });
        else this.lifted.delete(kid.id);
        kid.activity = { kind: 'walk' };
        events.push({ type: 'pickedUp', kidId: kid.id });
        continue;
      }
      // Dropped on a decoration with a free slot (D-090): it takes the slot nearest the finger.
      const seat = c.type === 'drop' && c.pointer ? dropSlot(world, this.sites, c.pointer, kid.id) : null;
      if (seat) {
        kid.held = false;
        seatAt(kid, seat.site, seat.slot, this.content.balance.decorations, this.rng);
        this.cheer(kid);
        events.push({ type: 'dropped', kidId: kid.id });
        events.push({ type: 'visited', kid: { id: kid.id, type: kid.type }, site: seat.site, slot: seat.slot.id });
        continue;
      }
      // Land on the nearest free spot to the requested point: the same answer the scene
      // previewed with landingSpot, so the kid never jumps and never overlaps (D-039).
      kid.held = false;
      const p = findFreeSpot(world, kid.box, c.x, c.y, kid.id) ?? clampToBounds(world.bounds, kid.x, kid.y);
      kid.x = p.x;
      kid.y = p.y;
      // Cancelled (a tap on a sitter, a drag let go nowhere): back in its slot, if still free.
      const lifted = this.lifted.get(kid.id);
      const back = c.type === 'cancelDrag' ? this.restoredSeat(kid.id) : null;
      this.lifted.delete(kid.id);
      if (lifted && back) {
        kid.activity = lifted.visit;
        [kid.x, kid.y] = [lifted.x, lifted.y];
        continue;
      }
      if (c.type === 'cancelDrag' && c.safe) {
        const spot = clearSpotFor(world, kid, this.content.balance.body.touchSlack, this.ctx.isRecipe);
        if (spot) [kid.x, kid.y] = [spot.x, spot.y];
        kid.grace = Math.max(kid.grace, this.content.balance.spawn.newbornGraceSeconds);
      }
      if (c.type === 'drop') {
        events.push({ type: 'dropped', kidId: kid.id });
        for (const other of c.touching ?? []) if (other !== kid.id) seen.push([kid.id, other]);
        if (c.target !== undefined && c.target !== kid.id) targeted.push([kid.id, c.target]);
      }
    }
    return { seen, targeted };
  }

  private applyPurchase(c: PurchaseCommand, events: GameEvent[]): void {
    const s = this.state;
    const reject = (reason: RejectReason) => {
      events.push({ type: 'rejected', command: c.type, reason });
    };
    switch (c.type) {
      case 'upgrade': {
        const cost = this.upgradeCost(c.building);
        if (cost === null) return reject('maxLevel');
        if (s.materials < cost) return reject('cost');
        s.materials -= cost;
        s.buildings[c.building]++;
        // A faster Garden keeps at most one banked spawn (plan §3): clamp before the step's
        // spawn consumes it, or the leftover would bank a second one (Codex review, PR #27).
        s.spawnProgress = Math.min(s.spawnProgress, this.interval);
        events.push({ type: 'upgraded', building: c.building, level: s.buildings[c.building] });
        return;
      }
      case 'setBias':
        // The engine guards this too, not only the UI (GUI_MVP §5).
        if (s.buildings.bias < 1) return reject('locked');
        if (c.kidType !== null && !this.spawnTable.some((e) => e.id === c.kidType)) return reject('notSpawnable');
        s.biasTarget = c.kidType;
        events.push({ type: 'biasSet', kidType: c.kidType });
        return;
      case 'instantSpawn': {
        const price = this.content.balance.economy.instantSpawnPotatokens;
        if (s.potatokens < price) return reject('cost');
        if (this.state.world.kids.length >= this.capacity) return reject('full');
        // The Garden's timer is untouched: an instant spawn is extra, not a skip.
        if (!this.spawnAtOutlet(() => this.rollSpawnType(), 'instant', events)) return reject('noRoom');
        s.potatokens -= price;
        return;
      }
      case 'unlockPlot': {
        const cost = this.plotUnlockCost;
        if (cost === null) return reject('maxLevel');
        if (s.materials < cost) return reject('cost');
        // The plot takes its ground, as a field does (D-125): its kids move off it first.
        const ground = this.plotGrounds[s.plots.length];
        if (ground && !takeGround(this.ctx, ground)) return reject('noRoom');
        s.materials -= cost;
        s.plots.push({ seed: null });
        events.push({ type: 'plotUnlocked', plots: s.plots.length });
        return;
      }
      case 'respawn': {
        if (s.buildings.compendium < 1) return reject('locked');
        // Specials and rares come only from planting (owner, 2026-10-04; D-072).
        const def = this.content.kids.find((k) => k.id === c.kidType);
        if (def?.special || def?.rare) return reject('notSpawnable');
        if (!s.discoveredKids.includes(c.kidType)) return reject('undiscovered');
        const cost = this.respawnCost(c.kidType);
        const price = c.pay === 'materials' ? cost.materials : cost.potatokens;
        if ((c.pay === 'materials' ? s.materials : s.potatokens) < price) return reject('cost');
        if (this.state.world.kids.length >= this.capacity) return reject('full');
        if (!this.spawnAtOutlet(() => c.kidType, 'compendium', events)) return reject('noRoom');
        if (c.pay === 'materials') s.materials -= price;
        else s.potatokens -= price;
        return;
      }
    }
  }

  /** A newborn at the Garden outlet, if a spot is free; the type is drawn only then. */
  private spawnAtOutlet(type: () => KidId, source: SpawnSource, events: GameEvent[], known?: KidId, as?: Partial<Look>): Kid | null {
    // A type known already (a sprout) finds room for its own box: a wild kid's is its own.
    const look = known ? this.typed(known, this.forceLook(this.peekLook(), as)) : this.peekLook();
    const p = this.freeSpot(look.box, this.spawnAt.x, this.spawnAt.y);
    if (!p) return null;
    this.rollLook(); // commit the peeked roll
    const t = type();
    const kid = this.add(t, p, this.content.balance.spawn.newbornGraceSeconds, this.typed(t, look));
    events.push({ type: 'spawned', kid, source });
    this.discover(kid.type, events);
    return kid;
  }

  /**
   * Contact → fusion (D-043): boxes touching (gap ≤ touchSlack on one axis, intervals
   * overlapping on the other). Candidates sort by (gap, lower id, higher id); a kid
   * consumed earlier in this step is skipped, so no kid can fuse twice.
   */
  private resolveFusions(events: GameEvent[], seen: [number, number][] = [], targeted: [number, number][] = []): void {
    const { world } = this.state;
    const slack = this.content.balance.body.touchSlack;
    // Kids on a visit never fuse (D-090).
    const eligible = world.kids.filter((k) => !k.held && k.grace === 0 && !visiting(k));
    const candidates: { d: number; a: Kid; b: Kid; result: KidId }[] = [];
    // Cell size covers the largest box plus slack, so only neighbouring cells can touch.
    const cell = Math.max(1, ...eligible.map((k) => Math.max(k.box.right - k.box.left, k.box.bottom - k.box.top))) + slack;
    const cells = new Map<string, Kid[]>();
    const cellOf = (k: Kid) => [Math.floor(k.x / cell), Math.floor(k.y / cell)] as const;
    for (const k of eligible) {
      const [cx, cy] = cellOf(k);
      const key = `${cx},${cy}`;
      const list = cells.get(key);
      if (list) list.push(k);
      else cells.set(key, [k]);
    }
    for (const a of eligible) {
      const [cx, cy] = cellOf(a);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const b of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
            if (b.id <= a.id) continue; // each pair once
            const ra = kidRect(a);
            const rb = kidRect(b);
            if (!touching(ra, rb, slack)) continue;
            const result = this.recipes.get(pairKey(a.type, b.type));
            if (!result) continue;
            const g = gaps(ra, rb);
            candidates.push({ d: Math.max(g.dx, g.dy), a, b, result });
          }
        }
      }
    }
    // Contacts the player saw at a drop count even if the sim gap is wider than the slack.
    for (const [x, y] of seen) {
      const a = eligible.find((k) => k.id === Math.min(x, y));
      const b = eligible.find((k) => k.id === Math.max(x, y));
      if (!a || !b || candidates.some((c) => c.a === a && c.b === b)) continue;
      const result = this.recipes.get(pairKey(a.type, b.type));
      if (result) candidates.push({ d: 0, a, b, result });
    }
    // A drop onto a kid tries that pair ahead of every contact, touching or not: the player
    // chose it (D-051). Kids in newborn grace stay out, as for contact.
    for (const [x, y] of targeted) {
      const a = eligible.find((k) => k.id === Math.min(x, y));
      const b = eligible.find((k) => k.id === Math.max(x, y));
      if (!a || !b) continue;
      const result = this.recipes.get(pairKey(a.type, b.type));
      if (!result) continue;
      const known = candidates.find((c) => c.a === a && c.b === b);
      if (known) known.d = -1;
      else candidates.push({ d: -1, a, b, result });
    }
    candidates.sort((p, q) => p.d - q.d || p.a.id - q.a.id || p.b.id - q.b.id);

    const consumed = new Set<number>();
    for (const c of candidates) {
      if (consumed.has(c.a.id) || consumed.has(c.b.id)) continue;
      consumed.add(c.a.id);
      consumed.add(c.b.id);
      world.kids = world.kids.filter((k) => k.id !== c.a.id && k.id !== c.b.id);
      const look = this.rollLook();
      // Resolved against the remaining kids after both parents left.
      const at = this.freeSpot(look.box, (c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2) ?? { x: c.a.x, y: c.a.y };
      const child = this.add(c.result, at, this.content.balance.spawn.newbornGraceSeconds, look);
      const key = pairKey(c.a.type, c.b.type);
      const firstDiscovery = !this.state.discoveredRecipes.includes(key);
      events.push({ type: 'fused', parents: [c.a, c.b], child, firstDiscovery });
      if (firstDiscovery) {
        this.state.discoveredRecipes.push(key);
        this.earn(this.content.balance.economy.discoveryPotatokens, 'discovery', events);
      }
      this.discover(child.type, events);
    }
  }

  // --- planting and farming, which have their own modules ---------------------------------

  /** A started seed that has grown its full time: its kid comes up when the plot is tapped (D-088). */
  plotReady(plot: Plot): boolean {
    return this.planting.ready(plot);
  }

  /** Why plot `i` is ready but its last tap brought nothing up; null if it isn't waiting. */
  plotWaiting(i: number): PlotWaiting | null {
    return this.planting.waiting(i);
  }

  /** The plot a dragged kid goes into: the one still filling with room, else the lowest empty; null if none. */
  plotForDrop(): number | null {
    return this.planting.plotForDrop();
  }

  /** Materials to unlock the next plot, or null when every plot is unlocked. */
  get plotUnlockCost(): number | null {
    return this.planting.unlockCost;
  }

  /** The chances a seed of these kids sprouts a special (D-063) and a rare (D-062). */
  oddsFor(planted: readonly (KidId | Pick<PlantedKid, 'type' | 'happy'>)[], lucky?: boolean): { special: number; rare: number } {
    return this.planting.oddsFor(planted, lucky);
  }

  /** The next field's price (D-069), or null at the most fields. */
  get fieldUnlockCost(): number | null {
    return this.farming.unlockCost;
  }

  /** Kids a field takes (D-069). */
  get kidsPerField(): number {
    return this.content.balance.farming.kidsPerField;
  }

  /** How many bites a second one kid of `type` grows of `food` now: faster on its favourite (D-069) and in good weather (D-133). */
  farmRate(type: KidId, food: string): number {
    return this.farming.rateOf(type, food) * (1 + this.weather.bonus(this.state.accountedUntil, 'fields'));
  }

  /** How many bites a second a field grows now: each kid's rate, faster on its favourite (D-069) and in good weather (D-133). */
  fieldRate(i: number): number {
    return this.farming.fieldRate(i) * (1 + this.weather.bonus(this.state.accountedUntil, 'fields'));
  }

  /** Seconds to a field's next bite, through whatever weather comes. */
  nextBite(i: number): number {
    return this.weather.wait(this.state.accountedUntil, (1 - (this.state.fields[i]?.progress ?? 0)) / this.farming.fieldRate(i), 'fields');
  }

  /** Seconds until a plot has grown this many more, through whatever weather comes. */
  growWait(seconds: number): number {
    return this.weather.wait(this.state.accountedUntil, seconds, 'plots');
  }

  /** A type's favourite and hated foods (D-058). */
  likes(type: KidId): { favouriteFood: string; hatedFood: string } | undefined {
    return this.content.personality[type];
  }

  /** A food's name. */
  foodName(id: string): string {
    return this.content.balance.feeding.foods.find((f) => f.id === id)?.name ?? id;
  }

  /** A type's name. */
  kidName(type: KidId): string {
    return this.content.kids.find((k) => k.id === type)?.name ?? type;
  }

  /**
   * Kid n among a type's copies on the map and farming, by id: how a farming kid is numbered
   * on its card and in its field (GUI_MVP §22.2, §22.6).
   */
  ownedOrdinal(type: KidId, id: number): number {
    const ids = [...this.state.world.kids, ...this.state.fields.flatMap((f) => f.workers)].filter((k) => k.type === type && k.id <= id);
    return ids.length || 1;
  }

  /** How fast kids wander, in world units a second. */
  get wanderSpeed(): number {
    return this.content.balance.wander.speed;
  }

  /** A kid's box in the current art, by its look and type (a farming kid's, for its marks and hits). */
  boxOf(look: Look, type?: KidId): Box {
    return this.lookWithBox(look, type).box;
  }

  /**
   * A look with its box from the current art; a body or face it doesn't have maps to the
   * first. A wild type's box is its own (D-072, D-073), whatever the body id.
   */
  private lookWithBox(look: Look, type?: KidId): Look & { box: Box } {
    const body = this.looks.bodies.find((b) => b.id === look.body) ?? this.looks.bodies[0]!;
    const face = this.looks.faces.some((f) => f.id === look.face) ? look.face : this.looks.faces[0]!.id;
    const k = look.scale;
    const b = (type !== undefined ? this.looks.types?.[type] : undefined) ?? body.box;
    return { body: body.id, face, scale: k, box: { left: b.left * k, top: b.top * k, right: b.right * k, bottom: b.bottom * k } };
  }

  /**
   * A newborn's `look` for `type`: a wild type's own box, and the Classic face (new wild births
   * use Classic, kid_wild_v1 renderer.appearance; Codex review, #93). Others unchanged. Saved
   * kids keep their faces: they never come through here.
   */
  private typed(type: KidId, look: Look & { box: Box }, face?: string): Look & { box: Box } {
    const own = this.looks.types?.[type];
    if (!own) return look;
    const k = look.scale;
    const classic = this.looks.faces.some((f) => f.id === 'classic') ? 'classic' : look.face;
    return { ...look, face: face ?? classic, box: { left: own.left * k, top: own.top * k, right: own.right * k, bottom: own.bottom * k } };
  }

  /**
   * A name (D-057): normalized and checked (GUI_MVP §18.2), then charged; the same name is
   * refused, never charged. `null` clears a name for free.
   */
  private name(c: Extract<Command, { type: 'name' }>, events: GameEvent[]): void {
    const reject = (reason: RejectReason): void => {
      events.push({ type: 'rejected', command: 'name', reason });
    };
    // On the map or farming: a farming kid keeps its card (GUI_MVP §22.6).
    const found = findKid(this.state, c.kidId);
    if (!found) return reject('gone');
    const kid = 'live' in found ? found.live : found.worker;
    if (c.name === null) {
      if (kid.name === undefined) return reject('unchanged');
      delete kid.name;
      events.push({ type: 'named', kid, name: null });
      return;
    }
    const n = this.content.balance.naming;
    const check = checkName(c.name, n.maxLength);
    if (!check.ok) return reject('invalid');
    if (check.name === kid.name) return reject('unchanged');
    if (this.state.materials < n.price) return reject('cost');
    this.state.materials -= n.price;
    kid.name = check.name;
    events.push({ type: 'named', kid, name: check.name });
  }

  /** A planting-only special type (D-063). */
  isSpecial(type: KidId): boolean {
    return this.specials.has(type);
  }

  /** One of the planting-only rare types (D-072). */
  isRare(type: KidId): boolean {
    return this.rares.has(type);
  }

  /** Seconds a seed takes to grow. */
  get growSeconds(): number {
    return this.content.balance.planting.growSeconds;
  }

  /**
   * Spawn timer (plan §3): progress accumulates; at the interval a kid spawns if there is
   * room. When the map is full, or no free spot exists, progress holds at the interval:
   * one spawn is banked and fires as soon as there is room.
   */
  private advanceSpawn(dt: number, events: GameEvent[]): void {
    const s = this.state;
    const raw = s.spawnProgress + dt;
    // Tolerance absorbs float drift from summing 0.1 s steps (120 × 0.1 ≠ 12 exactly).
    if (raw < this.interval - 1e-6 || this.state.world.kids.length >= this.capacity) {
      s.spawnProgress = Math.min(this.interval, raw);
      this.blocked = false;
      return;
    }
    // The interval this spawn completed, before the count moves past the tutorial.
    const interval = this.interval;
    if (!this.spawnAtOutlet(() => this.rollSpawnType(), 'garden', events)) {
      s.spawnProgress = Math.min(interval, raw);
      this.blocked = true;
      return;
    }
    s.gardenSpawns++;
    this.blocked = false;
    // Keep the overshoot so spawn timing doesn't drift with the step size.
    s.spawnProgress = Math.max(0, Math.min(this.interval, raw - interval));
  }

  /** Debug/test only: place a kid directly, bypassing the Garden and capacity; optionally fix its look. */
  /** Debug only: a plot ready to sprout `sprout` at the next step (three Potato Kids in it). */
  debugReadySeed(plot: number, sprout: Sprout): void {
    const p = this.state.plots[plot];
    if (!p) return;
    const world = this.state.world;
    p.seed = { planted: Array.from({ length: this.content.balance.planting.minKids }, () => ({ id: world.nextKidId++, type: 'plain', look: { ...DEFAULT_LOOK } })), sprout, grown: this.growSeconds };
  }

  debugAddKid(type: KidId, x: number, y: number, force?: Partial<Look>): Kid {
    const look = this.typed(type, this.forceLook(this.rollLook(), force), force?.face);
    const p = this.freeSpot(look.box, x, y) ?? clampToBounds(this.state.world.bounds, x, y);
    const kid = this.add(type, p, 0, look);
    this.discover(type);
    this.syncRngState();
    return kid;
  }

  private add(type: KidId, p: { x: number; y: number }, grace: number, look: Look & { box: Box }): Kid {
    const { box, ...rest } = look;
    return addKid(this.state.world, type, p.x, p.y, this.rng, grace, box, rest);
  }

  private freeSpot(box: Box, x: number, y: number, ignore?: number): { x: number; y: number } | null {
    return findFreeSpot(this.state.world, box, x, y, ignore);
  }

  /** Rolls body, face and size from the cosmetic stream (persisted via cosmeticRngState). */
  private rollLook(): Look & { box: Box } {
    const t = this.looks;
    const body = weighted(this.cosmetic, t.bodies);
    const face = weighted(this.cosmetic, t.faces);
    const size = weighted(this.cosmetic, t.sizes);
    const s = size.scale;
    const b = body.box;
    return { body: body.id, face: face.id, scale: s, box: { left: b.left * s, top: b.top * s, right: b.right * s, bottom: b.bottom * s } };
  }

  private forceLook(look: Look & { box: Box }, force?: Partial<Look>): Look & { box: Box } {
    if (!force) return look;
    const body = this.looks.bodies.find((b) => b.id === (force.body ?? look.body)) ?? this.looks.bodies[0]!;
    const face = force.face ?? look.face;
    const s = force.scale ?? look.scale;
    const b = body.box;
    return { body: body.id, face, scale: s, box: { left: b.left * s, top: b.top * s, right: b.right * s, bottom: b.bottom * s } };
  }

  /** The next look, without consuming it (spawn checks room first). */
  private peekLook(): Look & { box: Box } {
    const saved = this.cosmetic.state;
    const look = this.rollLook();
    this.cosmetic.setState(saved);
    return look;
  }

  /**
   * After `away` seconds (D-090): a seated kid whose stay is longer keeps its place, the time
   * spent; every other visit ends, its kid set down at its approach or the nearest free spot.
   */
  private endVisits(away: number): void {
    const world = this.state.world;
    for (const kid of world.kids) {
      const v = visitOf(kid);
      if (!v) continue;
      if (v.phase === 'stay' && v.left > away) {
        v.left -= away;
        continue;
      }
      kid.activity = { kind: 'walk' };
      // Still on its way: it just stops where it is, and wanders from there (Codex review round
      // 2, #121). Inside the decoration: out at its approach, or the nearest free spot.
      if (v.phase === 'approach') continue;
      const at = approachOf(this.sites, { ...kid, activity: v });
      const p = at && isFree(world, kid.box, at.x, at.y, kid.id) ? at : findFreeSpot(world, kid.box, at?.x ?? kid.x, at?.y ?? kid.y, kid.id);
      if (p) [kid.x, kid.y] = [p.x, p.y];
    }
  }

  /**
   * Where a cancelled drag of kid `id` puts it back in its seat (D-090): the slot it was lifted
   * from, if that is still free; else null (it lands as any kid). The scene draws it there.
   */
  restoredSeat(id: number): { x: number; y: number } | null {
    const l = this.lifted.get(id);
    const kid = this.state.world.kids.find((k) => k.id === id);
    if (!l || !kid || !slotOf(this.sites, l.visit) || slotTaken(this.state.world, l.visit.site, l.visit.slot, id)) return null;
    // Nobody now stands where it sat (Codex review round 7, #121): else it lands as any kid.
    if (!seatClear(this.state.world, kid, l)) return null;
    return { x: l.x, y: l.y };
  }

  /**
   * A kid took its place on a decoration (D-090): a small happiness, unless a food's (always
   * stronger) is still on; another visit refreshes it.
   */
  private cheer(kid: Kid): void {
    if (kid.happy && !kid.happy.small) return;
    kid.happy = { left: this.content.balance.decorations.happySeconds, favourite: false, small: true };
  }

  /**
   * What a kid does when it stops walking: a plain pause, or the rig's stationary wait
   * (Codex review, PR #14) after which an ambient pose begins. Cosmetic stream.
   */
  private rest(phase: 'stop' | 'stationary', kid?: Kid): Activity {
    const w = this.content.balance.wander;
    const a = this.ambient;
    const r = this.cosmetic;
    if (phase === 'stop') {
      if (!a || r.next() >= a.chance) {
        const [lo, hi] = w.idleSeconds;
        return { kind: 'pause', left: lo + r.next() * (hi - lo) };
      }
      const [lo, hi] = a.stationaryDelay;
      return { kind: 'pause', left: lo + r.next() * (hi - lo), thenAmbient: true };
    }
    if (!a) return { kind: 'walk' };
    // Its own habit (D-099), if its type has one. A kid resting close by makes a greeting three
    // times as likely, and is greeted back (D-101: kids notice each other).
    const habit = kid ? (a.habitSeconds?.[kid.type] ?? 0) : 0;
    const friend = kid ? this.restingNear(kid) : undefined;
    const pick = weighted(r, [
      { id: 'look' as const, weight: a.weights.look },
      { id: 'wave' as const, weight: a.weights.wave * (friend ? 3 : 1) },
      { id: 'sit' as const, weight: a.weights.sit },
      { id: 'sleep' as const, weight: a.weights.sleep },
      { id: 'habit' as const, weight: habit > 0 ? (a.weights.habit ?? 0) : 0 },
    ]).id;
    // A habit with no weight can only come up as the list's last-resort pick: look about instead.
    if (pick === 'look' || (pick === 'habit' && habit <= 0)) return { kind: 'look', left: a.lookSeconds };
    if (pick === 'habit') return { kind: 'habit', left: habit };
    if (pick === 'wave') {
      if (!kid || !friend) return { kind: 'wave', left: a.waveSeconds };
      // Both wave for the same time: a friend later in this step's order still has this step
      // taken off its rest, so it starts one step longer.
      const kids = this.state.world.kids;
      const later = kids.indexOf(friend) > kids.indexOf(kid);
      friend.activity = { kind: 'wave', left: a.waveSeconds + (later ? STEP : 0), toward: kid.x < friend.x ? -1 : 1 };
      return { kind: 'wave', left: a.waveSeconds, toward: friend.x < kid.x ? -1 : 1 };
    }
    const range = pick === 'sit' ? a.seatedHold : a.sleepHold;
    const hold = range[0] + r.next() * (range[1] - range[0]);
    const total = pick === 'sit' ? a.sitSeconds(hold) : a.sleepSeconds(hold);
    return { kind: pick, left: total, total };
  }

  /**
   * The nearest kid standing still within two kid-widths of `kid`, to be greeted: one that is
   * only pausing or looking about, not held, sitting, asleep or busy with a decoration.
   */
  private restingNear(kid: Kid): Kid | undefined {
    const reach = 2 * (kid.box.right - kid.box.left);
    let best: Kid | undefined;
    let bestD = reach;
    for (const k of this.state.world.kids) {
      if (k === kid || k.held || (k.activity.kind !== 'pause' && k.activity.kind !== 'look')) continue;
      const d = Math.hypot(k.x - kid.x, k.y - kid.y);
      if (d < bestD) [best, bestD] = [k, d];
    }
    return best;
  }

  private rollSpawnType(): KidId {
    return weighted(this.spawnRng, this.spawnWeights).id;
  }

  /** Records a type in the Dex; crossing a Dex milestone pays Potatokens. */
  private discover(type: KidId, events?: GameEvent[]): void {
    if (this.state.discoveredKids.includes(type)) return;
    this.state.discoveredKids.push(type);
    this.payMilestones(events);
  }

  /** Pays every Dex milestone reached and not yet paid. */
  private payMilestones(events?: GameEvent[]): void {
    const milestones = this.content.balance.economy.dexMilestones;
    for (;;) {
      const next = milestones[this.state.milestonesPaid];
      if (!next || this.state.discoveredKids.length < next.kids) return;
      this.state.milestonesPaid++;
      this.earn(next.potatokens, 'milestone', events);
    }
  }

  private milestonesReached(): number {
    const n = this.state.discoveredKids.length;
    return this.content.balance.economy.dexMilestones.filter((m) => n >= m.kids).length;
  }

  private earn(potatokens: number, reason: 'discovery' | 'milestone' | 'wish', events?: GameEvent[]): void {
    if (potatokens <= 0) return;
    this.state.potatokens += potatokens;
    events?.push({ type: 'earned', potatokens, reason });
  }

  private syncRngState(): void {
    this.state.rngState = this.rng.state;
    this.state.cosmeticRngState = this.cosmetic.state;
    this.state.spawnRngState = this.spawnRng.state;
    this.state.wishRngState = this.wishRng.state;
    this.state.visitorRngState = this.visitorRng.state;
  }
}

function weighted<T extends { weight: number }>(rng: Rng, items: T[]): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let roll = rng.next() * total;
  for (const i of items) {
    roll -= i.weight;
    if (roll < 0) return i;
  }
  return items[items.length - 1]!;
}
