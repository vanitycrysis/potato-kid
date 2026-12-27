import { onTheStep } from './weatherWords';
import { kidRig, trailWords, uiData } from '../content/artData';
import type { Content, KidId } from '../content/types';
import type { MapScene } from '../render/scene';
import type { SettingsStore } from '../save/settings';
import type { GameEvent, OfflineReport, Recap } from '../sim/game';
import { feedbackFor, refusalText, type FeedbackItem } from './feedback';
import { Nameplates } from './nameplates';
import { NewKidPopup } from './newKidPopup';
import { nightFilter } from './newKidShow';
import { formatCount, formatDuration, formatExact, tokens } from './format';
import { Arrivals } from './arrivals';
import { BuildingSheets } from './buildings';
import { FieldSheets } from './fields';
import { Dex } from './dex';
import { HomeOverlay } from './homeOverlay';
import { NameBubble, nameOnHold, type BubbleContent } from './nameBubble';
import { Tutorial } from './tutorial';
import { adoptLegacy, enqueue, noteEvents, relevantNow } from './lessons';
import { LessonNotes } from './lessonNotes';
import { LessonsSheet } from './lessonsSheet';
import { RecipePreview } from './recipePreview';
import type { PlotsSnapshot } from './gardenPlots';
import { KidCard, type CardSnapshot } from './kidCard';
import { KidsOnMap } from './kidsOnMap';
import { PlantingNotes } from './plantingNotes';
import { el, icon, tierLabel, ui } from './dom';
import { NOTEBOOK_KEYS, Notebook } from './notebook';
import { openMilestone } from './milestone';
import { openOfflineSummary, type News } from './offline';
import { skyLine } from './skyLine';
import { portrait } from './portrait';
import { Sheets, type SheetSnapshot } from './sheet';
import { F, play, Q } from './motion';
import { WishBubbles } from './wishBubbles';
import { grantedParts } from './wishCards';
import { DecoratingNote } from './decoratingNote';
import { DecorationsPage } from './decorationsPage';
import { TRAIL_PAGES, TrailPages } from './trailPages';
import { TrailWatch } from './trailWatch';
import { VisitorNote } from './visitorNote';
import { waitingLine } from './visitorWords';
import { keepsakeOf } from '../sim/decor';
import { beat, framedKid, giftIcon, giftName, GIFTS, heartsRow, type KeepsakeRoute } from './friendship';
import { StoryPage, type StorySnapshot } from './storyPage';
import { WishesPage } from './wishesPage';
import './hud.css';
import './book.css';
import './wishes.css';
import './friendship.css';
// Patrick Hand (D-031), chosen by Codex, bundled locally under the SIL OFL (assets/PROVENANCE.md).
import fontUrl from '../../assets/fonts/patrick-hand/PatrickHand-Regular.ttf?url';

/** How long a feedback card stays up (GUI_MVP §9). */
const FEEDBACK_MS = 2500;
/** A granted wish's note has a riddle to read: it stays this long, then until the player goes on (D-130). */
const WISH_NOTE_MS = 8000;
/** A new heart's note (D-130). */
const HEART_NOTE_MS = 3000;

export interface SaveStatus {
  /** "Progress can't be saved right now": unsaved session, or three failed writes. */
  unsaved: boolean;
  /** "We loaded an older save": one-time, until dismissed. */
  recovery: boolean;
  /** A newer app's save: frozen, "Please update the game". */
  readOnly: boolean;
}

/** The play band the GUI must always leave (GUI_MVP §§2, 19.3). */
const PLAY_BAND = 44;

/** A feedback card, queued or on screen; it keeps its remaining time across both. */
interface Card {
  item: FeedbackItem;
  node: HTMLElement;
  remaining: number;
  notBefore: number;
  /** Brings live copy up to date before the card is measured and shown. */
  refresh?: () => void;
  /** Runs once the card is actually visible. */
  mounted?: (() => void) | undefined;
  /** Runs once it has left for good. */
  gone?: () => void;
}

/**
 * The DOM HUD (D-022), built to Codex's GUI-MVP contract (docs/archive/GUI_MVP.md §§3, 9, 10):
 * currencies, population, the spawn timer and instant spawn; the feedback region; and the
 * save banners. Every visual decision is Codex's (D-036); this class implements it.
 */
export class Hud {
  private readonly hud = el('section', 'hud');
  private readonly materials = el('span', 'hud-count');
  private readonly potatokens = el('span', 'hud-count');
  private readonly count = el('span', 'hud-value');
  /** Each stat's name, value and purpose, one tap away (D-077, GUI_MVP §23.2). */
  private readonly bubble: NameBubble;
  /** The stat chips, by bubble key. */
  private readonly stats = new Map<'materials' | 'potatokens' | 'kids', HTMLButtonElement>();
  /** An icon-only control's name, above the tray (§23.2). */
  private readonly tip = el('div', 'name-tip ui-surface ui-toast');
  private readonly top = el('div', 'top-stack');
  private readonly banners = el('div', 'banners');
  private readonly feedback = el('div', 'feedback');
  private readonly shield = el('div', 'readonly-shield');
  private readonly pageHint = el('p', 'page-hint', 'Make this window taller to move kids.');
  private readonly known: Set<KidId>;
  /** Waiting cards, refusals first (GUI_MVP §9). */
  private readonly queue: Card[] = [];
  private showing: Card | null = null;
  private hover = false;
  private save: SaveStatus = { unsaved: false, recovery: false, readOnly: false };
  private recoveryDismissed = false;
  private last = performance.now();
  private readonly sheets: Sheets;
  private readonly buildings: BuildingSheets;
  private readonly dex: Dex;
  private readonly notes: PlantingNotes;
  private readonly kidCard: KidCard;
  private readonly notebook: Notebook;
  private readonly fields: FieldSheets;
  private readonly kidsOnMap: KidsOnMap;
  private readonly storyPage: StoryPage;
  /** What map nicknames kept clear of in the last frame (test hook). */
  nameExclusions: { left: number; top: number; right: number; bottom: number }[] = [];
  /** Map nicknames (D-091); a test hook reads them. */
  private nameplates: Nameplates | null = null;
  /** The bubbles over kids that wish for something (D-130). */
  private readonly bubbles = new WishBubbles();
  private readonly arrivals: Arrivals;
  private readonly decorations: DecorationsPage;
  private readonly decorating: DecoratingNote;
  private readonly visitor: VisitorNote;
  /** The friends' trail: its pages, and what stands over it while it is watched (D-137). */
  private readonly trailPages: TrailPages | null = null;
  private readonly watch: TrailWatch | null = null;
  /** The navigation row: Garden, Dex, Notebook (GUI_MVP §19.1). */
  private readonly trayCells = new Map<'garden' | 'dex' | 'notebook', HTMLButtonElement>();
  /** The offline summary is up; and the sheet it interrupted, to bring back after (§8). */
  private summaryOpen = false;
  private interrupted: (SheetSnapshot & { search: string; plots: PlotsSnapshot | null; card: CardSnapshot | null; story: StorySnapshot | null; farm: ((scrollTop: number) => void) | null; visitor: ReturnType<VisitorNote['snapshot']>; gardenBack: { label: string; run: () => void } | null }) | null = null;

  /** The first-run introduction and its previews (D-086, GUI_MVP §27.1). */
  private readonly tutorial: Tutorial;
  /** The automatic lessons' quiet notes, and their replay sheet (D-086, §27.2-27.3). */
  private readonly lessonNotes: LessonNotes;
  private readonly lessonsSheet: LessonsSheet;
  /** The new-kid popup (D-087, D-088). */
  private readonly popup: NewKidPopup;
  /** A sheet put aside at a return, for its popups and summaries: it comes back after them. */
  private asideForReturn = false;
  /**
   * Saves the game now (set by the app): a popup or summary acknowledged is kept before the
   * next is shown (§27.5).
   */
  persist: () => void = () => {};

  constructor(
    private readonly scene: MapScene,
    private readonly content: Content,
    private readonly settings: SettingsStore,
    /**
     * Offer the introduction on a first run, and show lessons: off in tests unless asked for
     * (`?tutorial=1`, `?lessons=1`).
     */
    private readonly options: { tutorialAuto: boolean; arrivals: boolean; lessons: boolean; pageTurn?: boolean } = { tutorialAuto: true, arrivals: true, lessons: true },
  ) {
    this.applyTokens();
    // A save from before lessons adopts them now, from the old tutorial's record and its own
    // evidence (§27.3); a read-only one is never written, so it gets none.
    const state = scene.game.state;
    if (state.lessons === null) state.lessons = adoptLegacy(scene.game, content.balance, settings.value.guidedTutorial.status);
    this.known = new Set(scene.game.state.discoveredKids);

    // Three stat chips (D-077, §23.1): a glyph and a count each; one tap opens its name bubble.
    this.bubble = new NameBubble(
      () => ({
        left: this.top.getBoundingClientRect().left,
        right: this.top.getBoundingClientRect().right,
        below: this.hud.getBoundingClientRect().bottom,
        bottom: (document.querySelector(this.decorating.on ? '.decorating-note' : '.tray')?.getBoundingClientRect().top ?? window.innerHeight) - 8,
      }),
      (key, trigger, content) => this.statHelp(key, trigger, content),
      this.tip,
    );
    this.hud.append(
      this.stat('materials', 'hud-materials', 'icon_materials', this.materials),
      this.stat('potatokens', 'hud-potatokens', 'icon_potatokens', this.potatokens),
      this.stat('kids', 'hud-population', 'icon_kids', this.count),
    );
    this.tip.hidden = true;
    this.tip.setAttribute('aria-hidden', 'true');
    this.hud.setAttribute('aria-label', 'Garden status');
    this.feedback.setAttribute('role', 'status');
    this.feedback.addEventListener('pointerenter', () => (this.hover = true));
    this.feedback.addEventListener('pointerleave', () => (this.hover = false));
    // Page mode orders banner, hint, HUD (GUI_MVP §3.1); the hint is hidden otherwise.
    // Banners have their own layer above any sheet (z 80) and are never made inert; the
    // top stack sits below them (GUI_MVP §§2, 10; Codex review, PR #39).
    this.top.append(this.pageHint, this.hud, this.feedback);

    const tray = el(
      'nav',
      'tray ui-surface ui-tray',
      this.trayCell('garden', 'Garden', 'icon_r3_garden', (b) => this.buildings.open('garden', b)),
      this.trayCell('dex', 'Potato-Dex', 'icon_r3_dex', (b) => this.dex.open(b)),
      this.trayCell('notebook', 'Notebook', 'icon_r3_notebook', (b) => this.notebook.open(b)),
    );
    tray.setAttribute('aria-label', 'Main');
    // The arrivals waiting live in the game state, saved with the births they show (§27.5).
    this.popup = new NewKidPopup(
      content,
      () => scene.game.state.presentation.arrivals,
      () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      // Save banners stay usable above it (§27.3).
      () => [this.top, tray, this.decorating.root, this.decorating.undo, this.watch?.root, this.feedback, document.getElementById('app')].filter((e): e is HTMLElement => !!e),
      (paused) => (scene.inputPaused = paused),
      () => this.trayCells.get('garden') ?? null,
      () => this.persist(),
      (dark) => this.nightfall(dark),
    );
    this.tutorial = new Tutorial(
      scene,
      () => scene.game.state.lessons!,
      () => [this.top, tray, this.decorating.root, this.decorating.undo, this.watch?.root, document.getElementById('app')].filter((e): e is HTMLElement => !!e),
      () => this.trayCells.get('garden') ?? null,
      matchMedia('(prefers-reduced-motion: reduce)').matches,
      () => this.sheets.isOpen,
      () => this.persist(),
    );
    const dex = this.trayCells.get('dex')!;
    document.body.append(this.shield, this.banners, this.top, tray, this.tip);
    this.decorating = new DecoratingNote({
      scene,
      content,
      picture: (id, size) => this.decorations.picture(id, size),
      top: () => this.top.getBoundingClientRect().bottom,
      browse: () => {
        this.decorating.end();
        this.notebook.openRow('decorations', this.trayCells.get('notebook')!, 0);
      },
      changed: () => measure(),
    });
    document.body.insertBefore(this.decorating.over, this.shield);
    document.body.append(this.decorating.undo, this.decorating.root);
    this.lessonNotes = new LessonNotes(() => scene.game.state.lessons, tray, () => this.top.getBoundingClientRect().bottom, () => this.trayCells.get('garden') ?? null, () => this.persist());
    this.sheets = new Sheets(
      scene,
      () => [this.top, tray, this.decorating.root, this.decorating.undo, this.watch?.root, document.getElementById('app')].filter((e): e is HTMLElement => !!e),
      () => (this.banners.childElementCount ? this.banners.getBoundingClientRect().height + 8 : 0),
      matchMedia('(prefers-reduced-motion: reduce)').matches,
      options.pageTurn ?? true,
    );
    this.notes = new PlantingNotes(settings);
    this.arrivals = new Arrivals(scene, content, () => this.save.readOnly);
    // Food fields and the pantry (D-069, GUI_MVP §22).
    this.fields = new FieldSheets(scene, content, this.sheets, () => this.save.readOnly, (launcher, back) => this.buildings.openFields(launcher, back ?? null), (kidId, launcher, back, ordinal) => this.kidCard.open(kidId, launcher, back, undefined, ordinal), () => this.buildings.fieldsBack);
    this.buildings = new BuildingSheets(scene, content, this.sheets, this.notes, this.arrivals, (launcher) => this.fields.section(launcher));
    this.lessonsSheet = new LessonsSheet(this.sheets, () => scene.game.state.lessons, (launcher) => this.tutorial.replay(launcher));
    this.notebook = new Notebook(scene, this.sheets, this.buildings, settings, () => this.save.readOnly, () => this.openLessons(), (launcher) =>
      this.fields.openPantry(launcher, {
        label: 'Back to Notebook',
        run: () => {
          this.sheets.asPage();
          this.notebook.open(launcher, 'pantry');
        },
      }),
      (launcher, scrollTop) => wishes.open(launcher, scrollTop),
      (launcher, scrollTop) => this.decorations.open(launcher, scrollTop),
      scene.trail && trailWords ? () => this.trailPages! : undefined,
      () => this.decorations.prepare(),
    );
    const wishes = new WishesPage(scene, content, this.sheets, (kidId, launcher, back) => this.kidCard.open(kidId, launcher, back), (launcher, scrollTop) => this.notebook.openRow('wishes', launcher, undefined, { scrollTop }));
    // The page of decorations, and the note that takes the tray's place while they are arranged (D-130).
    const toMap = (go: () => void) => {
      this.sheets.close(false, true);
      go();
    };
    this.decorations = new DecorationsPage(scene, content, this.sheets, {
      place: (id, buy) => toMap(() => this.decorating.place(id, buy)),
      find: (site) => toMap(() => this.decorating.find(site)),
      arrange: () => toMap(() => this.decorating.begin()),
      readOnly: () => this.save.readOnly,
    });
    if (scene.trail && trailWords) {
      const cell = () => this.trayCells.get('notebook') ?? null;
      const lane = (launcher: HTMLElement | null) => this.notebook.openRow('trails', launcher, 0);
      const pages = new TrailPages({
        scene,
        content,
        words: trailWords,
        sheets: this.sheets,
        readOnly: () => this.save.readOnly,
        picture: (id, size) => this.decorations.picture(id, size),
        watch: () => toMap(() => this.watch!.begin()),
        reopen: lane,
        openClues: (launcher) => {
          this.watch!.end();
          this.notebook.openRow('wishes', launcher, 0);
        },
      });
      this.trailPages = pages;
      const out = (then: () => void) => () => {
        this.watch!.end();
        then();
      };
      this.watch = new TrailWatch({ scene, sheets: this.sheets, words: trailWords, pages, leave: out(() => pages.place(cell())), change: out(() => pages.choose(cell())), readOnly: () => this.save.readOnly, changed: () => measure() });
      document.body.insertBefore(this.watch.root, this.shield);
    }
    const keepsake: KeepsakeRoute = (type, from) => {
      const id = keepsakeOf(type);
      const { decor } = scene.game.state;
      if (!decor.owned[id]) return null;
      return {
        label: decor.placed.some((d) => d?.id === id) ? 'Find in garden' : 'Place in garden',
        run: () => {
          const { launcher, back } = from();
          this.sheets.asPage(back);
          this.decorations.open(launcher, undefined, id);
        },
      };
    };
    // Whoever calls at the flower arch: the name over it, and the note a tap opens (D-130).
    this.visitor = new VisitorNote({
      scene,
      content,
      sheets: this.sheets,
      picture: (id, size) => this.decorations.picture(id, size),
      readOnly: () => this.save.readOnly,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      changed: () => measure(),
      openDecorations: (id) => this.giftPage(id),
      openWishes: () => this.notebook.openRow('wishes', this.trayCells.get('notebook') ?? null, 0),
      chooseKid: (ids) => this.kidsOnMap.open(this.trayCells.get('dex') ?? null, { ids, why: 'Who would like a bite?' }),
    });
    scene.listenVisitorTap(() => this.visitor.open());
    scene.listenStepTap(() => this.buildings.openArrivals(this.trayCells.get('garden') ?? null));
    scene.visitorNameAt = (x, y) => this.visitor.plateAt(x, y);
    this.dex = new Dex(scene, content, this.sheets, this.buildings, (kidId, launcher, back, ordinal) => this.kidCard.open(kidId, launcher, back, undefined, ordinal), () => this.save.readOnly, (launcher, back) => this.kidsOnMap.open(launcher, { back }), (type, launcher, back) => this.storyPage.open(type, launcher, back), keepsake);
    this.storyPage = new StoryPage(content, this.sheets);
    // A tap on a kid opens its card (GUI_MVP §18.1). Closed, focus goes to the Dex control
    // (world kids are no focus targets); a read-only save can still browse it.
    this.kidCard = new KidCard(scene, content, this.sheets, this.buildings, this.notes, () => this.save.readOnly, (field, launcher) => this.fields.openField(field, launcher, { gardenBack: null }), {
      openPantry: (launcher, back) => this.fields.openPantry(launcher, back),
      openFields: (launcher, back) => this.buildings.openFields(launcher, back),
    }, (launcher) => this.notebook.openRow('wishes', launcher, 0), {
      openStory: (type, launcher, back) => this.storyPage.open(type, launcher, back),
      keepsake,
      openDex: (type, launcher) => this.dex.open(launcher, type),
    });
    scene.listenKidTap((kidId) => this.kidCard.open(kidId, dex));
    // Every kid on the map, and a tap's candidates (GUI_MVP §§19.2, 20.1).
    this.kidsOnMap = new KidsOnMap(scene, content, this.sheets, (kidId, launcher, back, ordinal) => this.kidCard.open(kidId, launcher, back, undefined, ordinal));
    scene.listenKidChoice((ids) => this.kidsOnMap.open(dex, { ids }));
    // A tap on a plot opens the Garden on it (GUI_MVP §15.2); a read-only save changes nothing.
    const gardenCell = this.trayCells.get('garden')!;
    // A tap on a bought field opens its page (GUI_MVP §22.2).
    // From the map: a new visit, with no way back to an earlier one's Pantry (Codex review, #90).
    scene.listenFieldTap((field) => this.fields.openField(field, gardenCell, { gardenBack: null }));
    scene.listenWorkerTap((kidId) => this.kidCard.open(kidId, dex));
    // A ready plot's tap brings its kid up instead (D-088): the plot glows until then.
    // One harvest a plot until its answer arrives: a second quick tap is not a second request
    // (§27.6; Codex review, #115).
    const harvesting = new Set<number>();
    scene.listenSteps((events) => {
      for (const e of events) {
        if (e.type === 'spawned' && e.source === 'sprout' && e.plot !== undefined) harvesting.delete(e.plot);
        else if (e.type === 'rejected' && e.command === 'harvest') harvesting.clear();
      }
    });
    scene.listenPlotTap((plot) => {
      if (this.save.readOnly) return;
      const p = scene.game.state.plots[plot];
      if (p && scene.game.plotReady(p)) {
        if (harvesting.has(plot)) return;
        harvesting.add(plot);
        scene.command({ type: 'harvest', plot });
      } else this.buildings.openPlot(plot, gardenCell);
    });
    // Send home (D-048): the target's label stays in the world area between HUD and tray.
    const home = new HomeOverlay(() => {
      const top = this.top.getBoundingClientRect();
      return {
        left: top.left,
        right: top.right,
        top: top.bottom + 8,
        bottom: tray.getBoundingClientRect().top - 8,
      };
    });
    scene.targets.fits = (t, h) => home.fits(t, h);
    scene.listenHome((v) => home.render(v));
    // The recipe window beside the finger while a held kid is over a partner (D-083, §25).
    const recipe = new RecipePreview(
      content,
      () => {
        const top = this.top.getBoundingClientRect();
        const nav = tray.getBoundingClientRect();
        const hud = this.hud.getBoundingClientRect();
        return {
          band: { left: top.left, right: top.right, top: top.bottom + 8, bottom: nav.top - 8 },
          hud: { left: hud.left, right: hud.right, top: hud.top, bottom: hud.bottom },
          tray: { left: nav.left, right: nav.right, top: nav.top, bottom: nav.bottom },
        };
      },
      { hud: this.hud, tray },
    );
    scene.listenRecipe((v) => recipe.render(v));
    // Nicknames under named kids on the map (D-091, §27.7), while the setting is on: over the
    // world, under every control.
    const names = new Nameplates();
    document.body.insertBefore(names.root, this.shield);
    document.body.insertBefore(this.bubbles.root, this.shield);
    document.body.insertBefore(this.visitor.plate, this.shield);
    scene.bubbleAt = (x, y, near) => this.bubbles.at(x, y, near);
    let showNames = settings.value.showNicknames;
    settings.onChange(() => {
      showNames = settings.value.showNicknames;
      if (!showNames) names.clear();
    });
    scene.listenFrame(() => {
      const wished = scene.game.state.wishes.open;
      const guest = scene.visitorOnScreen();
      if (!guest) this.visitor.follow([], { left: 0, top: 0, right: 0, bottom: 0 }, []);
      if (!showNames && !wished.length && !this.bubbles.busy && !guest) return;
      const n = scene.namedOnScreen();
      const now = performance.now();
      // Nor any drop target or recipe window on screen (Codex review round 4, #114).
      const taken = [...n.exclusions, ...home.visibleRects(), ...recipe.visibleRects()];
      // The visitor and its name first: bubbles and names stay off both (D-130).
      if (guest) {
        const plate = this.visitor.follow(n.kids, n.band, taken);
        taken.push(guest, ...(plate ? [plate] : []));
      }
      // Wishes take their places first (D-130); a name goes round them like the rest.
      this.bubbles.update(wished, n.kids, n.band, taken, n.finger, now);
      if (!showNames) return;
      this.nameExclusions = [...taken, ...this.bubbles.visible().map((b) => b.rect)];
      names.update(n.kids, n.band, this.nameExclusions, n.finger, now);
    });
    this.nameplates = names;

    // The camera must bring any kid out from under the GUI: banners, HUD and feedback at
    // the top; the navigation at the bottom (GUI_MVP §§2, 19.1; Codex review, PR #15).
    const measure = () => {
      // The top stack starts below any banner (+ 8 px).
      const banner = this.banners.childElementCount ? this.banners.getBoundingClientRect().height + 8 : 0;
      this.top.style.marginTop = `${banner}px`;
      // The tutorial's card keeps clear of it too.
      document.documentElement.style.setProperty('--ui-banner', `${banner}px`);
      this.layout();
      // Page mode changes what scrolls an open sheet.
      this.sheets.place();
      scene.setInsets(this.top.getBoundingClientRect().bottom, window.innerHeight - (this.sheets.noteTop ?? (this.decorating.on ? this.decorating.root : tray).getBoundingClientRect().top));
      document.documentElement.style.setProperty('--decorating', `${window.innerHeight - this.decorating.root.getBoundingClientRect().top}px`);
      // The tutorial's spotlight is measured on the new layout.
      this.tutorial.relayout();
      // And the new-kid popup, whose layout depends on the room a banner leaves (§27.4).
      this.popup.relayout();
    };
    new ResizeObserver(measure).observe(document.body);
    new ResizeObserver(measure).observe(this.top);
    // A count growing (a long amount) can outgrow its chip without the row changing size.
    for (const c of [this.materials, this.potatokens, this.count]) new ResizeObserver(measure).observe(c);
    // The navigation is sized by its content: a font that loads, or text that wraps, can change
    // it with no other resize (Codex review round 4, PR #87).
    new ResizeObserver(measure).observe(tray);
    new ResizeObserver(measure).observe(this.decorating.root);
    // A banner appearing or changing size moves the HUD down and re-places an open sheet.
    new ResizeObserver(() => {
      measure();
      this.sheets.place();
    }).observe(this.banners);
    // In page mode the body sizes to its content, so a taller window doesn't resize it:
    // the viewport itself must trigger re-selection too (GUI_MVP §3.1).
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    measure();
    scene.listenSteps((events) => this.onStep(events));
    // Lessons (§27.3): each step's mechanics used are seen, and what is newly relevant joins the
    // queue. Evaluated now for a loaded save too.
    scene.listenSteps((events) => this.evaluateLessons(events));
    this.evaluateLessons([]);
    // A newborn's card waits until the kid is actually drawn (its costume may still be
    // loading), then for its discovery effect (Codex review, PR #35).
    scene.listenShown((kidId) => this.kidShown(kidId, performance.now()));
    // Offline catch-up can discover types; the summary reports them, so no card later
    // should call them new (Codex review, PR #33).
    scene.listenResume((report) => {
      // Each kind first found while away meets the player first, one popup each, in the
      // report's order (D-087, §27.5); known arrivals are only counted in the summary.
      const fresh = new Set<KidId>();
      for (const k of report.spawned) {
        if (!this.options.arrivals || this.known.has(k.type) || fresh.has(k.type)) continue;
        fresh.add(k.type);
        this.popup.add({ source: 'garden', type: k.type, look: { body: k.look.body, face: k.look.face, scale: k.look.scale }, isNew: true, potatokens: report.awards[k.id] ?? 0, kidId: k.id });
      }
      for (const t of scene.game.state.discoveredKids) this.known.add(t);
      this.offlineSummary(report, fresh.size);
    });
    // With no summary after the popups, a sheet put aside for them comes back.
    this.popup.onDrained(() => this.returnDone());
    const tick = (now: number) => {
      this.render(now);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Kid types the feedback treats as already discovered (tests). */
  /** Test hook: the map nicknames shown now (D-091). */
  get nameplatesShown(): { id: number; text: string; rect: DOMRect }[] {
    return this.nameplates?.shown() ?? [];
  }

  /** Test hook: the wish bubbles up now (D-130). */
  get bubblesShown(): ReturnType<WishBubbles['visible']> {
    return this.bubbles.visible();
  }

  /** Test hook: the lesson note up now, if any (§27.3). */
  get lessonShown(): string | null {
    return this.lessonNotes.current;
  }

  /** Test hook: the new-kid popup up now, if any (D-087). */
  get arrivalShown(): { source: string; type: string; isNew: boolean; sentence: string; body: string; layout: string; sprite: number; scale: number; savedScale: number; clipTime: number | null; waiting: number } | null {
    const s = this.popup.shown;
    return s && { ...s, waiting: this.popup.waiting };
  }

  /** Debug: queues an arrival as given (tests of how the popup draws it). */
  /** Debug: lays the popup up out again as `mode` (a rotation, timed in the page). */
  debugArrivalLayout(mode: 'portrait' | 'compact' | 'fallback', sprite: number): void {
    this.popup.relayout({ mode, sprite });
  }

  debugMeet(m: { source: 'garden' | 'plot' | 'fusion'; type: KidId; look: { body: string; face: string; scale?: number }; isNew: boolean; potatokens: number }): void {
    this.popup.add(m);
  }

  /** Test hook: a milestone reached with the kids found so far. */
  debugMilestone(potatokens: number): void {
    this.onStep([{ type: 'earned', potatokens, reason: 'milestone' }]);
  }

  /** Debug: treat `type` as found already (tests of the new-recipe card). */
  debugKnow(type: KidId): void {
    this.known.add(type);
  }

  get knownKids(): string[] {
    return [...this.known];
  }

  /** Save banners and read-only state (GUI_MVP §10), from the save coordinator. */
  setSaveStatus(status: SaveStatus): void {
    const changed = status.unsaved !== this.save.unsaved || status.recovery !== this.save.recovery || status.readOnly !== this.save.readOnly;
    this.save = status;
    if (!changed) return;
    // A banner shifts the HUD and the camera's limits: settle a held kid first, so it
    // isn't displaced mid-gesture (GUI_MVP §2; Codex review, PR #33).
    this.scene.cancelDrag();
    this.renderBanners();
    this.layout();
  }

  // --- tokens and controls --------------------------------------------------

  /** Colours and type from ui_v2.json, and the pictures the style sheets lay on the book (D-126). */
  private applyTokens(): void {
    const s = document.documentElement.style;
    for (const [k, v] of Object.entries(uiData?.palette ?? {})) s.setProperty(`--ui-${k}`, v);
    const surfaces: [string, string][] = [
      ['ring', 'ui_book_ring'],
      ['grain', 'ui_book_grain'],
      ['flower', 'ui_book_flower'],
      ['tape', 'ui_book_tape'],
      ['new-stamp', 'ui_new_stamp'],
      ['new-card', 'ui_new_card'],
      ['ribbon-special', 'ui_ribbon_special'],
      ['ribbon-rare', 'ui_ribbon_rare'],
      ['branch', 'ui_branch'],
      ['rays-special', 'ui_rays_special'],
      ['rays-rare', 'ui_rays_rare'],
      ['receipt', 'ui_receipt'],
      ['next', 'icon_next'],
      ['tick', 'icon_check'],
      ['back', 'icon_back'],
      ['plot-empty', 'ui_plot_empty'],
      ['plot-filling', 'ui_plot_filling'],
      ['plot-growing', 'ui_plot_growing'],
      ['plot-ready', 'ui_plot_ready'],
      ['fence', 'ui_fence'],
      ['fence-full', 'ui_fence_full'],
    ];
    for (const [k, name] of surfaces) s.setProperty(`--ui-${k}`, `url("${ui(name)}")`);
    // The font loads under the family name Codex's token gives, from the bundled file;
    // until it is ready (or if it fails), the token's fallback stack shows.
    const type = uiData?.typography as { family: string; fallback: string } | undefined;
    if (type) {
      s.setProperty('--ui-font', `"${type.family}", ${type.fallback}`);
      // As a style, not a FontFace: the page that turns is printed with the styles there are (D-126).
      document.head.append(el('style', '', `@font-face { font-family: "${type.family}"; src: url("${fontUrl}"); font-display: swap; }`));
      document.fonts.load(`16px "${type.family}"`).catch(() => {});
    }
  }

  /**
   * A navigation control (D-077, §23.1): a 28 px icon, named by its label (shown only in the
   * scroll-window and page layouts) and, on hover, focus or a hold, by a name above the tray.
   */
  private trayCell(key: 'garden' | 'dex' | 'notebook', label: string, glyph: string, open: (b: HTMLButtonElement) => void): HTMLButtonElement {
    const b = el('button', 'tray-cell', icon(glyph, '', 'ui-icon'), el('span', 'tray-label', label));
    b.type = 'button';
    b.dataset.nav = key;
    b.setAttribute('aria-label', label);
    this.trayCells.set(key, b);
    b.addEventListener('click', () => open(b));
    nameOnHold(b, label, this.tip, (r) => {
      // 8 px above the tray, centred on the control, inside the screen.
      const w = this.tip.offsetWidth;
      this.tip.style.left = `${Math.max(8, Math.min(window.innerWidth - 8 - w, (r.left + r.right) / 2 - w / 2))}px`;
      this.tip.style.top = `${b.closest('.tray')!.getBoundingClientRect().top - 8 - this.tip.offsetHeight}px`;
    });
    return b;
  }

  /** A stat chip (§23.1): a button that opens its name bubble, changing nothing else. */
  private stat(key: 'materials' | 'potatokens' | 'kids', className: string, glyph: string, count: HTMLElement): HTMLButtonElement {
    const b = el('button', `hud-stat ui-surface ${className}`, icon(glyph, '', 'ui-icon-24'), count);
    b.type = 'button';
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => this.bubble.toggle(key, b, this.statContent(key)));
    this.stats.set(key, b);
    return b;
  }

  /** The stat whose help sheet is open (or was, before the offline summary interrupted it). */
  private helpKey: 'materials' | 'potatokens' | 'kids' = 'materials';

  /**
   * A stat's name as an ordinary help sheet, when its bubble can't fit (§23.2). Its value and
   * lines stay current, quietly, as the game runs (Codex review, #105).
   */
  private statHelp(key: string, trigger: HTMLElement | null, content: BubbleContent, scrollTop = 0): void {
    const stat = key as 'materials' | 'potatokens' | 'kids';
    this.helpKey = stat;
    const lines = el('div', 'stat-help-lines');
    let shown = '';
    const render = () => {
      const now = this.statContent(stat);
      sheet.setSubtitle(now.value);
      const text = now.lines.join('|');
      if (text === shown) return;
      shown = text;
      lines.replaceChildren(...now.lines.map((l) => el('p', 'sheet-body-text', l)));
    };
    const sheet = this.sheets.open({ key: 'stathelp', title: content.title, requestedHeight: 480, update: () => render() }, trigger);
    sheet.body.append(lines);
    render();
    sheet.scrollTo(scrollTop);
  }

  /** A stat's bubble (§23.2): Codex's exact title, value and explanation. */
  private statContent(key: 'materials' | 'potatokens' | 'kids'): BubbleContent {
    const g = this.scene.game;
    const s = g.state;
    if (key === 'materials') return { title: 'Materials', glyph: 'icon_materials', value: `${formatExact(s.materials)} Materials`, lines: ['Kids on the map earn these. Spend them on buildings, plots, fields, names or Compendium returns.'] };
    if (key === 'potatokens') return { title: 'Potatokens', glyph: 'icon_potatokens', value: `${formatExact(s.potatokens)} Potatokens`, lines: ['Spend these on instant Garden spawns or Compendium returns. Each action shows its cost before you spend.'] };
    const onMap = s.world.kids.length;
    return {
      title: 'Kids on map',
      glyph: 'icon_kids',
      value: `${onMap} / ${g.capacity} on the map`,
      lines: ['Plot kids and farming kids are counted in their own pages. Capacity upgrades add map space.', ...(onMap >= g.capacity ? ['The map is full. Make room for another kid.'] : [])],
    };
  }

  /**
   * After a step, a load, or a while (§27.3): mechanics used are seen, the first fusion
   * discovery opens the gate, and lessons now relevant join the queue. Materials grow with no
   * event, so the frame loop evaluates too, a few times a second.
   */
  private evaluateLessons(events: GameEvent[]): void {
    const l = this.scene.game.state.lessons;
    if (!l) return;
    noteEvents(l, events);
    enqueue(l, relevantNow(this.scene.game, this.content.balance));
    this.lessonsAt = performance.now();
  }
  private lessonsAt = 0;

  /**
   * `Tutorial & lessons` (§27.3), from Settings or the Icon guide: a page of that sheet, with
   * its way back.
   */
  private openLessons(): void {
    const from = this.sheets.openKey === 'iconguide' ? 'iconguide' : 'settings';
    const open = this.sheets.snapshot();
    const scrollTop = open?.scrollTop ?? 0;
    // The Replay button goes with its sheet: closing comes back to what opened that sheet (the
    // Notebook control), still on the page (Codex review, #120).
    const launcher = (open?.launcher?.isConnected ? open.launcher : null) ?? this.trayCells.get('notebook') ?? null;
    this.lessonsBack = {
      label: from === 'iconguide' ? 'Back to Icon guide' : 'Back to Settings',
      run: () => this.notebook.openRow(from, launcher, undefined, { scrollTop }),
    };
    this.lessonsSheet.open(launcher, this.lessonsBack);
  }
  /** `Tutorial & lessons`' way back, kept for when a return summary brings the sheet back. */
  private lessonsBack: { label: string; run: () => void } | null = null;

  /**
   * Android Back: the new-kid popup first, then the introduction, a lesson note holding focus,
   * a name bubble, else an open sheet (returns whether it did).
   */
  back(): boolean {
    if (this.popup.back()) return true;
    if (this.tutorial.back()) return true;
    if (this.lessonNotes.back()) return true;
    if (this.bubble.openKey !== null) {
      this.bubble.hide(true);
      return true;
    }
    if (!this.sheets.isOpen && this.decorating.back()) return true;
    if (!this.sheets.isOpen && this.watch?.back()) return true;
    if (this.visitor.stepBack()) return true;
    return this.sheets.back();
  }

  /**
   * A return (GUI_MVP §8, §27.5): its summary joins the saved queue, oldest first, and waits
   * for the new kinds' popups; a sheet that was open steps aside and comes back, where it was,
   * after all of them. A short absence (a quick app switch) gets no summary, though its new
   * kinds still meet the player; the rewards are credited all the same (D-049).
   */
  private offlineSummary(report: OfflineReport, newKinds = 0): void {
    if (this.save.readOnly) return;
    const recap = report.seconds >= this.content.balance.economy.offlineSummaryMinSeconds;
    if (recap) {
      this.scene.game.state.presentation.recaps.push({
        seconds: report.seconds,
        materials: report.materials,
        potatokens: report.potatokens,
        arrived: report.spawned.length,
        newKinds,
        plotsWaiting: report.plotsWaiting,
        food: { ...report.food },
      });
    }
    if (!recap && newKinds === 0) return;
    // The return comes first: an open tutorial steps aside until it is over (§24.1).
    this.tutorial.stepAside();
    if (this.asideForReturn || this.summaryOpen) return;
    const open = this.sheets.snapshot();
    this.interrupted = open && { ...open, search: this.buildings.searchText, plots: this.buildings.plotsSnapshot, card: this.kidCard.snapshot(), story: this.storyPage.snapshot(), farm: this.fields.snapshot(), visitor: this.visitor.snapshot(), gardenBack: this.buildings.fieldsBack };
    // Gone at once: it comes back after the return, and must not still be fading out then.
    if (this.sheets.isOpen) this.sheets.close(false, true);
    this.asideForReturn = true;
  }

  /** The oldest summary waiting; dismissed, it leaves the queue. */
  private openSummary(recap: Recap): void {
    this.summaryOpen = true;
    openOfflineSummary(
      this.sheets,
      recap,
      this.content.balance.feeding.foods,
      (replaced) => {
        const queue = this.scene.game.state.presentation.recaps;
        if (queue[0] === recap) queue.shift();
        this.persist();
        this.summaryOpen = false;
        // Replaced by a sheet it handed back (a kid card, the Garden): that sheet is in front.
        if (replaced) this.asideForReturn = false;
        else this.returnDone();
      },
      recap.newKinds,
      this.news(recap),
    );
  }

  /** One line of news for a return: who waits at the arch, else who is on the step, else what the weather did. */
  private news(recap: Recap): News | null {
    const { here } = this.scene.game.state.visitors;
    if (here?.left === null && this.scene.visitorSpot()) {
      const go = () => {
        // To the arch, not back to the sheet the return put aside.
        this.interrupted = null;
        this.sheets.close();
        this.scene.findVisitor();
      };
      return { line: waitingLine(this.visitor.nameOf(here.who), this.scene.game.weather.at(this.scene.game.state.accountedUntil).sky), find: { picture: this.scene.visitorPicture(here.who, 40, 36), go } };
    }
    const waiting = this.scene.game.state.weatherKids.waiting[0];
    if (waiting !== undefined) {
      const go = () => {
        this.interrupted = null;
        this.sheets.close();
        this.scene.findStep();
      };
      return { line: onTheStep(this.content.kids.find((k) => k.id === waiting)!.name), find: { picture: portrait(kidRig!, waiting, 40), go } };
    }
    const line = this.skyLine(recap);
    return line === null ? null : { line };
  }

  /** The weather's line for a return: what grew then is what grows now, or is ready. */
  private skyLine(recap: Recap): string | null {
    const { state, weather } = this.scene.game;
    const plots = state.plots.filter((p) => p.seed?.sprout).length;
    const fields = state.fields.filter((f) => f.food !== null && f.workers.length > 0).length;
    return skyLine(weather, state.accountedUntil, recap.seconds, { plots, fields });
  }

  /** Every popup and summary of a return seen: the sheet it put aside comes back. */
  private returnDone(): void {
    if (!this.asideForReturn || this.popup.waiting > 0 || this.summaryOpen || this.scene.game.state.presentation.recaps.length > 0) return;
    this.asideForReturn = false;
    this.restoreInterrupted();
  }

  /** Brings back the sheet the return put aside, where it was. */
  private restoreInterrupted(): void {
    {
      const back = this.interrupted;
      this.interrupted = null;
      if (!back) return;
      // A farming page comes back as it was, with its way back (Codex review, #90).
      if (back.farm) back.farm(back.scrollTop);
      else if (back.visitor) this.visitor.restore(back.visitor);
      else if (back.key === 'dex') this.dex.open(back.launcher);
      else if (back.key === 'kid' && back.card) this.kidCard.restore(back.card, back.launcher, back.scrollTop);
      else if (back.key === 'story' && back.story) this.storyPage.open(back.story.type, back.launcher, back.story.back, back.scrollTop);
      else if (back.key === 'notebook') this.notebook.open(back.launcher, undefined, back.scrollTop);
      else if (KidsOnMap.isList(back.key)) this.kidsOnMap.reopen(back.scrollTop);
      // A field's pages come back as the Garden's Fields (D-069).
      else if (back.key === 'field' || back.key === 'field-food' || back.key === 'field-pick') this.buildings.openFields(back.launcher);
      // Every Notebook tool comes back as a page of it, with its way back (Codex review, PR #87).
      else if (TRAIL_PAGES.has(back.key)) this.notebook.openRow('trails', back.launcher, 0);
      else if (Notebook.isTool(back.key)) this.notebook.openRow(back.key, back.launcher, undefined, { scrollTop: back.scrollTop, search: back.search, plots: back.plots });
      // A stat's help sheet comes back on the same stat (Codex review, #105).
      else if (back.key === 'lessons') this.lessonsSheet.reopen(back.launcher, this.lessonsBack, back.scrollTop);
      else if (back.key === 'stathelp') this.statHelp(this.helpKey, back.launcher, this.statContent(this.helpKey), back.scrollTop);
      // With the way back its Fields were opened with, if any (the Pantry, feeding).
      else if (back.key === 'garden') this.buildings.reopenGarden(back.launcher, { scrollTop: back.scrollTop, search: back.search, plots: back.plots }, back.gardenBack);
    }
  }

  /**
   * The natural layout first: one 60 px stat strip and one 60 px navigation row, each
   * growing into stacked lines if its content doesn't fit (GUI_MVP §19.1). If that leaves
   * less than the 44 px play band (a banner, large text, a short window), both become 60 px
   * scroll windows; if even that doesn't leave it, the world is hidden and everything flows
   * as one page until the window grows (§19.3). The natural layout is always tried first.
   */
  private layout(): void {
    const root = document.documentElement;
    const tray = document.querySelector<HTMLElement>('.tray');
    // Staying in the scroll windows keeps their offsets; entering them starts at 0.
    const wasWindow = root.dataset.hudFit === 'window';
    const scroll = wasWindow ? [this.hud.scrollTop, tray?.scrollTop ?? 0] : [0, 0];
    // Measuring the natural layout briefly shortens the page, which would clamp a page-mode
    // scroll to the top: it is put back if the page stays (Codex review, PR #41 follow-up).
    const page = document.scrollingElement ?? root;
    const pageScroll = root.dataset.hudFit === 'page' ? page.scrollTop : null;
    const h = window.visualViewport?.height ?? window.innerHeight;
    root.dataset.compact = h <= 520 ? 'true' : 'false';
    root.dataset.hudFit = 'usual';
    for (const e of [this.hud, tray]) if (e) e.style.height = '';
    // Read-only hides the HUD and freezes the world, and the trail hides it too: nothing to fit.
    if (this.save.readOnly || this.watch?.on) return;
    const band = () => (tray?.getBoundingClientRect().top ?? h) - 8 - (this.hud.getBoundingClientRect().bottom + 8);
    // Too narrow for the 156 px tray or for three 44 px chips: the labelled scroll windows,
    // whatever the height (§23.1; Codex review, #105).
    const safe = this.top.getBoundingClientRect().width;
    // A count wider than its chip, even with the glyph stacked above it, doesn't fit either
    // (enlarged text, a long amount; Codex review, #105).
    // Measured by its words: centred in the chip, they spill out at both sides alike.
    const words = document.createRange();
    const overflows = [...this.stats.values()].some((c) => {
      words.selectNodeContents(c.lastElementChild ?? c);
      return c.scrollWidth > c.clientWidth + 1 || words.getBoundingClientRect().width > c.clientWidth - 4;
    });
    const narrow = safe < 156 || (safe - 16) / 3 < 44 || overflows;
    if (!narrow && band() >= PLAY_BAND) return;
    root.dataset.hudFit = 'window';
    // Each window is 60 px, or taller to show its tallest item whole (enlarged text), plus
    // its 16 px of border (§19.3; Codex review, PR #87).
    for (const e of [this.hud, tray]) {
      if (!e) continue;
      const tallest = Math.max(0, ...[...e.children].map((c) => (c as HTMLElement).offsetHeight));
      if (tallest + 16 > 60) e.style.height = `${Math.ceil(tallest) + 16}px`;
    }
    this.hud.scrollTop = scroll[0]!;
    if (tray) tray.scrollTop = scroll[1]!;
    if (band() >= PLAY_BAND) return;
    // No room even for the windows and the band: held input is settled first (§19.3).
    this.scene.cancelDrag();
    root.dataset.hudFit = 'page';
    for (const e of [this.hud, tray]) if (e) e.style.height = '';
    if (pageScroll !== null) page.scrollTop = pageScroll;
  }

  /** An unsaved or recovery banner is up (read-only hides the HUD instead). */
  private persistentBanner(): boolean {
    return !this.save.readOnly && this.banners.childElementCount > 0;
  }

  // --- per-frame rendering --------------------------------------------------------

  private render(now: number): void {
    const dt = Math.min(250, now - this.last);
    this.last = now;
    const g = this.scene.game;
    const s = g.state;
    this.materials.textContent = formatCount(s.materials);
    this.stats.get('materials')!.setAttribute('aria-label', `Materials: ${formatExact(s.materials)}. About Materials`);
    this.potatokens.textContent = formatCount(s.potatokens);
    this.stats.get('potatokens')!.setAttribute('aria-label', `Potatokens: ${formatExact(s.potatokens)}. About Potatokens`);
    const onMap = s.world.kids.length;
    this.count.textContent = `${onMap}/${g.capacity}`;
    // The kids glyph stays at full capacity: the bubble says the map is full (§23.1).
    this.stats.get('kids')!.setAttribute('aria-label', `Kids on map: ${onMap} of ${g.capacity}. About map space`);
    const open = this.bubble.openKey as 'materials' | 'potatokens' | 'kids' | null;
    // A sheet opening closes the bubble (§23.2); an open one keeps its amounts current.
    if (open !== null && this.sheets.openKey !== null) this.bubble.hide(false);
    else if (open !== null) this.bubble.update(open, this.statContent(open));

    this.feedback.style.visibility = this.bubble.openKey !== null ? 'hidden' : '';
    // The new-kid popup first (§27.3): once nothing else holds the screen (no sheet, gesture,
    // name bubble, tutorial card or unanswered recovery warning) and its kid is drawn.
    // An unanswered recovery notice comes first, but only while it is on screen: the unsaved
    // warning hides it, and the player can't answer what they can't see (Codex review round 5, #117).
    // Out on the trail nothing of the garden's comes up: it waits until the player is back (D-137).
    const away = this.watch?.on ?? false;
    const urgent = this.save.recovery && !this.recoveryDismissed && !this.save.unsaved;
    // An arrival found while the tutorial is up comes first: it steps aside, keeping its step,
    // and comes back after (§27.3). One previewed over a sheet waits with the sheet.
    if (this.popup.waiting > 0 && this.tutorial.isOpen && !this.sheets.isOpen) this.tutorial.stepAside();
    this.popup.tick(
      now,
      !away && !this.sheets.isOpen && !this.summaryOpen && !this.scene.busy && this.bubble.openKey === null && !this.tutorial.isOpen && !this.save.readOnly && !urgent,
      (m) => m.kidId === undefined || this.scene.viewState(m.kidId) !== 'pending',
    );
    // Then the return summaries waiting, oldest first, each once its popups are seen (§27.5).
    const recaps = this.scene.game.state.presentation.recaps;
    if (recaps.length && !away && !this.summaryOpen && this.popup.waiting === 0 && !this.sheets.isOpen && !this.scene.busy && !this.save.readOnly && !urgent) this.openSummary(recaps[0]!);
    if (!away) this.tickFeedback(now, dt);
    // The first-run offer, and a tutorial put aside, wait for every popup and return summary,
    // an unanswered recovery banner, a sheet or a name bubble to be out of the way; a read-only
    // save gets none (§24.1, §27.3).
    const returning = this.summaryOpen || this.popup.waiting > 0 || recaps.length > 0;
    if (!returning && !away && this.sheets.openKey === null && this.bubble.openKey === null && !urgent && !this.scene.busy) this.tutorial.maybeOffer(this.options.tutorialAuto && !this.save.readOnly);
    // One put aside for the return comes back once it is over (over any sheet it brought back).
    if (this.tutorial.waiting && !returning) this.tutorial.comeBack();
    // Last, a lesson (§27.3): only with the introduction behind the player and nothing ahead of
    // it (a sheet, gesture, bubble, popup, summary, award card, the introduction, an urgent
    // banner); a read-only save shows none.
    const quiet = !returning && !away && !this.sheets.isOpen && !this.scene.busy && this.bubble.openKey === null && !this.tutorial.isOpen && !this.tutorial.waiting && !urgent && !this.save.readOnly && !this.showing && this.queue.length === 0;
    if (now - this.lessonsAt >= 250 && !this.save.readOnly) this.evaluateLessons([]);
    this.lessonNotes.tick(now, this.options.lessons && this.tutorial.settled && quiet && !this.decorating.on);
    this.sheets.tick();
    this.decorating.tick(now);
    this.watch?.tick(now);
    const sheet = this.sheets.openKey;
    const selected = sheet === null ? null : NOTEBOOK_KEYS.has(sheet) ? 'notebook' : sheet === 'dex' || sheet === 'kid' ? 'dex' : sheet === 'garden' ? 'garden' : null;
    for (const [key, cell] of this.trayCells) cell.classList.toggle('is-selected', selected === key);
  }

  /** Night over the garden, and the HUD with it, while a Rare is met (D-126). */
  private nightfall(dark: number): void {
    this.scene.night.set(dark);
    this.top.style.filter = dark > 0 ? nightFilter(dark) : '';
    document.documentElement.classList.toggle('is-night', dark > 0);
  }

  // --- feedback ---------------------------------------------------------------------

  private onStep(events: GameEvent[]): void {
    for (const e of events) if (e.type === 'wishGranted') this.bubbles.grant(e.wish.kidId);
    // A sheet shows its own command's refusal inline; the world never repeats it (GUI_MVP §9).
    const inSheet = new Set([...this.buildings.onStep(events), ...this.kidCard.onStep(events), ...this.arrivals.onStep(events), ...this.fields.onStep(events), ...this.decorating.onStep(events), ...this.visitor.onStep(events), ...(this.watch?.onStep(events) ?? [])]);
    this.trailPages?.onStep(events);
    const outside = events.filter((e) => !inSheet.has(e));
    if (!this.sheets.isOpen) for (const e of outside) if (e.type === 'heart') this.bubbles.heart(e.kid.id);
    const items = feedbackFor(
      outside,
      this.known,
      this.scene.game.state.discoveredKids.length,
    );
    const now = performance.now();
    for (const item of items) {
      // A new kind, or a kid a plot brought up: the big popup (D-087, D-088).
      if (item.kind === 'meet') {
        if (!this.options.arrivals) continue;
        this.popup.add({ source: item.source, type: item.type, look: item.look, isNew: item.isNew, potatokens: item.potatokens, kidId: item.kidId });
        continue;
      }
      const notBefore = this.readyAt(item, now);
      // The command implies the currency, except a respawn (whose sheet keeps its own context).
      const currency = item.kind === 'refusal' ? ({ instantSpawn: 'potatokens', upgrade: 'materials' } as const)[item.command as 'instantSpawn' | 'upgrade'] : undefined;
      const text = item.kind === 'refusal' ? refusalText(item.reason, item.command, currency) : undefined;
      const card: Card =
        item.kind === 'planted' ? this.sentHomeCard(item) : item.kind === 'wish' ? this.wishNote(item) : item.kind === 'heart' ? this.heartNote(item) : { item, node: this.card(item, text), remaining: FEEDBACK_MS, notBefore };
      // Refusals are never dropped: they wait like any card, but ahead of rewards.
      const firstReward = this.queue.findIndex((c) => c.item.kind !== 'refusal');
      // A wish come true goes before other good news: it belongs to what the player just did (D-130).
      if ((item.kind === 'refusal' || item.kind === 'wish') && firstReward >= 0) this.queue.splice(firstReward, 0, card);
      else this.queue.push(card);
    }
  }

  /**
   * When a card may show: a newborn's card once the kid is drawn (and, for a discovery,
   * after its effect); Infinity while its costume is still loading.
   */
  private readyAt(item: FeedbackItem, now: number): number {
    if (item.kind !== 'discovery') return now;
    const state = item.kidId === undefined ? 'shown' : this.scene.viewState(item.kidId);
    return state === 'pending' ? Infinity : now + this.scene.discoveryToastDelayMs;
  }

  private kidShown(kidId: number, now: number): void {
    for (const c of this.queue) {
      if (c.item.kind === 'discovery' && c.item.kidId === kidId) c.notBefore = this.readyAt(c.item, now);
    }
  }

  /**
   * Feedback scheduling (GUI_MVP §§2, 9): one card at a time; nothing moves while a kid is
   * held; a card is shown only while a 44 px play band remains above the tray and Dex
   * button, and a visible card that stops fitting (a banner, a resize) goes back to the
   * queue with its remaining time. A refusal pre-empts a reward, which then resumes.
   */
  private tickFeedback(now: number, dt: number): void {
    // Geometry first, even mid-drag: a card that stops fitting (resize, banner) leaves at
    // once, which only ever frees space under a held kid (Codex review, PR #33).
    if (this.showing && this.bandBelow(this.top.getBoundingClientRect().bottom) < 44) this.unshow();
    if (this.scene.dragging || this.save.readOnly) return;
    // While a sheet is open, a visible card keeps its time and nothing new is shown, so no
    // card plays out unseen behind the modal (GUI_MVP §9; Codex review, PR #39).
    if (this.sheets.isOpen) return;
    // Likewise while a name bubble or the tutorial is open: feedback waits, out of sight
    // (GUI_MVP §§23.2, 24.1).
    if (this.bubble.openKey !== null || this.tutorial.isOpen) return;
    // And while the new-kid popup holds the screen (§27.3: it comes first).
    if (this.popup.isOpen || this.popup.waiting > 0) return;
    const refusal = this.queue.findIndex((c) => c.item.kind === 'refusal');
    if (this.showing && this.showing.item.kind !== 'refusal' && refusal >= 0 && this.fits(this.queue[refusal]!.node)) {
      const r = this.queue.splice(refusal, 1)[0]!;
      this.unshow(); // the reward resumes after the refusal
      this.queue.unshift(r);
    }
    if (this.showing) {
      if (!this.hover && !this.feedback.contains(document.activeElement)) this.showing.remaining -= dt;
      if (this.showing.remaining > 0) return;
      // Read or not, a wish's note stays until another card waits or the player goes on (D-130).
      if (this.showing.item.kind === 'wish' && !this.queue.length) return;
      this.showing.node.remove();
      this.showing.gone?.();
      this.showing = null;
    }
    // A card still waiting for its kid never holds up the ones behind it; one whose kid
    // was consumed before it appeared is shown anyway (the discovery did happen).
    for (const c of this.queue) {
      if (c.notBefore === Infinity && 'kidId' in c.item && c.item.kidId !== undefined && this.scene.viewState(c.item.kidId) === 'gone') c.notBefore = now;
    }
    const at = this.queue.findIndex((c) => c.notBefore <= now);
    const next = this.queue[at];
    // A milestone is a note of its own over the garden (D-126), once its turn comes.
    if (next?.item.kind === 'milestone' && this.options.arrivals) {
      this.queue.splice(at, 1);
      openMilestone(this.sheets, kidRig!, this.scene.game.state.discoveredKids, next.item.kids, next.item.potatokens);
      return;
    }
    next?.refresh?.();
    if (!next || !this.fits(next.node)) return;
    this.queue.splice(at, 1);
    this.showing = next;
    this.feedback.append(next.node);
    next.mounted?.();
    next.mounted = undefined;
  }

  /**
   * Takes the visible card off screen and back into the queue, time kept: first in line,
   * but a reward stays behind any waiting refusal (GUI_MVP §9; Codex review, PR #33).
   */
  private unshow(): void {
    if (!this.showing) return;
    this.showing.node.remove();
    const at = this.showing.item.kind === 'refusal' ? 0 : this.queue.findIndex((c) => c.item.kind !== 'refusal');
    this.queue.splice(at < 0 ? this.queue.length : at, 0, this.showing);
    this.showing = null;
  }

  /** Free height between `top` and the highest bottom control (tray or Dex button). */
  private bandBelow(top: number): number {
    return (document.querySelector('.tray')?.getBoundingClientRect().top ?? window.innerHeight) - top;
  }

  /** Whether `node` can be shown and still leave the 44 px play band; measured off-screen. */
  private fits(node: HTMLElement): boolean {
    const probe = el('div', 'feedback feedback-probe');
    probe.style.width = `${this.feedback.clientWidth || this.top.clientWidth}px`;
    probe.append(node);
    document.body.append(probe);
    const height = node.getBoundingClientRect().height;
    node.remove();
    probe.remove();
    return this.bandBelow(this.hud.getBoundingClientRect().bottom + 8 + height) >= 44;
  }

  private name(type: KidId): string {
    return this.content.kids.find((k) => k.id === type)?.name ?? type;
  }

  private tier(type: KidId): HTMLElement {
    const def = this.content.kids.find((k) => k.id === type) ?? { tier: 1 };
    return tierLabel(def);
  }

  /** The book open at a gift that is put away. */
  private giftPage(id: string): void {
    this.decorations.open(this.trayCells.get('notebook') ?? null, undefined, id);
  }

  private coinLine(text: string): HTMLElement {
    return el('span', 'card-line', icon('icon_potatokens', '', 'ui-icon-18'), text);
  }

  /** One feedback card, per GUI_MVP §9. */
  private card(item: Exclude<FeedbackItem, { kind: 'meet' | 'wish' | 'heart' }>, text?: string): HTMLElement {
    switch (item.kind) {
      case 'discovery': {
        // A new recipe for a kind already found (a new kind is a popup, D-087).
        const heading = 'New recipe found';
        const lines: Node[] = [el('span', 'card-heading', heading), el('span', 'card-name', this.name(item.childType)), this.tier(item.childType)];
        if (item.potatokens > 0) lines.push(this.coinLine(`+${tokens(item.potatokens)}`));
        if (item.milestone > 0) lines.push(el('span', 'card-line', `Dex milestone · +${tokens(item.milestone)}`));
        // The whole card opens this kid in the Potato-Dex (GUI_MVP §9).
        const card = el('button', 'toast toast-reward toast-button', portrait(kidRig!, item.childType, 56), el('div', 'card-text', ...lines));
        card.type = 'button';
        // The card is the launcher: closing the Dex returns focus to it (Codex review, PR #43).
        card.addEventListener('click', () => this.dex.open(card, item.childType));
        return card;
      }
      case 'gift': {
        const name = this.scene.decorShapes[item.gift]?.name ?? item.gift;
        const card = el('button', 'toast toast-reward toast-button', this.decorations.picture(item.gift, [54, 48]), el('div', 'card-text', el('span', 'card-name', name), el('span', 'card-line', `From ${this.visitor.nameOf(item.who)} · Put away`)));
        card.type = 'button';
        card.addEventListener('click', () => {
          card.remove();
          if (this.showing?.node === card) this.showing = null;
          this.giftPage(item.gift);
        });
        return card;
      }
      case 'milestone':
        return el(
          'div',
          'toast toast-reward',
          icon('icon_potatokens', '', 'ui-icon-28'),
          el(
            'div',
            'card-text',
            el('span', 'card-heading', 'Dex milestone'),
            el('span', 'card-name', `+${tokens(item.potatokens)} earned`),
            el('span', 'card-line', `${item.kids} kids discovered`),
          ),
        );
      case 'recipeReward':
        return el('div', 'toast toast-reward', icon('icon_potatokens', '', 'ui-icon-28'), el('span', 'card-heading', `Recipe found · +${tokens(item.potatokens)}`));
      case 'arrival':
        return el('div', 'toast toast-short', icon('icon_spawn', '', 'ui-icon-28'), el('span', 'card-heading', item.count === 1 ? 'Kid arrived at the Garden.' : `${item.count} kids arrived at the Garden.`));
      case 'refusal':
        return el('div', 'toast toast-short', icon('icon_warning', '', 'ui-icon-28'), el('span', 'card-heading', text ?? refusalText(item.reason, item.command)));
      case 'planted':
        return el('div', 'toast', el('span', 'card-heading', this.notes.heading(this.name(item.kidType), item.plot, item.added)));
      case 'growing':
        return el(
          'div',
          'toast toast-short',
          icon('icon_garden', '', 'ui-icon-28'),
          el(
            'div',
            'card-text',
            el('span', 'card-heading', `Plot ${item.plot + 1} is growing.`),
            el('span', 'card-line', `One kid sprouts in ${formatDuration(this.scene.game.growSeconds)}.`),
          ),
        );
      case 'fed': {
        // Its card had closed before the bite was accepted: the result is still said (§17.2).
        const f = this.content.balance.feeding;
        const who = item.name ?? this.name(item.kidType);
        const food = f.foods.find((x) => x.id === item.food)?.name ?? item.food;
        const lines = item.favourite
          ? [`${food} is ${who}’s favourite!`, `Happy for ${formatDuration(f.favouriteSeconds)}.`]
          : [`${who} enjoyed ${food}.`, `Happy for ${formatDuration(f.happySeconds)}.`];
        return el('div', 'toast toast-short', icon('icon_happy', '', 'ui-icon-28'), el('div', 'card-text', el('span', 'card-heading', lines[0]!), el('span', 'card-line', lines[1]!)));
      }
      case 'farming': {
        // Sent by drag: no sheet said it (GUI_MVP §22.4).
        const food = this.scene.game.state.fields[item.field]?.food;
        const foodName = food ? (this.content.balance.feeding.foods.find((x) => x.id === food)?.name ?? food) : '';
        return el(
          'div',
          'toast toast-short',
          icon('icon_fields', '', 'ui-icon-28'),
          el(
            'div',
            'card-text',
            el('span', 'card-heading', `${item.name ?? this.name(item.kidType)} is farming ${foodName} in Field ${item.field + 1}.`),
            el('span', 'card-line', 'No Materials while farming. Take back from this field.'),
          ),
        );
      }
      case 'fieldUnlocked':
        return el('div', 'toast toast-short', icon('icon_fields', '', 'ui-icon-28'), el('span', 'card-heading', `Field ${item.field + 1} unlocked. Choose a food to grow.`));
      case 'fieldFood': {
        const foodName = this.content.balance.feeding.foods.find((x) => x.id === item.food)?.name ?? item.food;
        return el('div', 'toast toast-short', icon('icon_fields', '', 'ui-icon-28'), el('span', 'card-heading', `Field ${item.field + 1} now grows ${foodName}.`));
      }
      case 'unfarmed':
        return el(
          'div',
          'toast toast-short',
          icon('icon_fields', '', 'ui-icon-28'),
          el('span', 'card-heading', item.count === 1 ? `${item.name ?? this.name(item.kidType)} is back by the Garden.` : `${item.count} kids are back by the Garden.`),
        );
      case 'named':
        return el(
          'div',
          'toast toast-short',
          icon('icon_check', '', 'ui-icon-28'),
          el('span', 'card-heading', item.name ? `Named ${item.name}.` : `Called ${this.name(item.kidType)} again.`),
        );
    }
  }

  /**
   * "{name} added to Plot {n}." (GUI_MVP §15.6). The first one in this profile explains
   * planting, stays 6 s and can be closed; only once it is visible is it marked as shown.
   */
  private sentHomeCard(item: Extract<FeedbackItem, { kind: 'planted' }>): Card {
    const first = this.notes.claimFirst();
    const lines = (first ? this.notes.firstLines() : [this.notes.later(item.count)]).map((t) => el('span', 'card-line', t));
    const text = el('div', 'card-text', el('span', 'card-heading', this.notes.heading(this.name(item.kidType), item.plot, item.added)), ...lines);
    const node = el('div', 'toast toast-reward toast-home', icon('icon_garden', '', 'ui-icon-28'), text);
    // Shown as soon as the queue allows: a planted kid leaves the map at once, no farewell.
    const card: Card = { item, node, remaining: this.notes.visibleMs(first), notBefore: 0 };
    if (first) {
      const close = el('button', 'ui-button card-close', icon('icon_close', '', 'ui-icon-24'));
      close.type = 'button';
      close.setAttribute('aria-label', 'Dismiss');
      close.addEventListener('click', () => {
        if (this.showing === card) card.remaining = 0;
      });
      node.append(close);
      card.mounted = () => this.notes.markShown();
    }
    return card;
  }

  /**
   * A wish come true, as a loose note under the HUD (D-130, Astra's design): the thanks and the
   * clue. It comes up after its bubble has popped, and gives time to read a riddle.
   */
  private wishNote(item: Extract<FeedbackItem, { kind: 'wish' }>): Card {
    const card: Card = { item, node: el('div', 'toast wish-note'), remaining: WISH_NOTE_MS, notBefore: 0 };
    // At once, also as a sheet opens over it, when the queue stands still.
    const leave = () => {
      if (this.showing !== card) return;
      card.node.remove();
      card.gone?.();
      this.showing = null;
    };
    const close = el('button', 'ui-button card-close', icon('icon_close', '', 'ui-icon-24'));
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss');
    close.addEventListener('click', leave);
    card.node.append(
      close,
      ...grantedParts(this.content, item.granted, this.scene.game.state.wishes.granted, () => {
        leave();
        this.notebook.openRow('wishes', this.trayCells.get('notebook') ?? null, 0);
      }),
    );
    // The heart it filled, on the same note: never two notes for one deed (Astra's design).
    const filled = item.heart ? this.heartLine(item.granted.kid.type, item.heart) : null;
    if (filled) card.node.append(filled.node);
    // Once it has had its time, going on with the garden puts it away.
    const goOn = (e: PointerEvent) => {
      if (card.remaining <= 0 && !card.node.contains(e.target as Node)) leave();
    };
    card.mounted = () => {
      document.addEventListener('pointerdown', goOn, true);
      filled?.beat(500);
      play(card.node, 440, (u) => {
        const [up, settle] = [Q(u, 140, 350), Q(u, 350, 440)];
        return { opacity: F(u, 140, 350), transform: `translateY(${16 - 18 * up + 2 * settle}px) rotate(${-2 + 2.5 * up - 0.5 * settle}deg) scale(${0.94 + 0.06 * up})` };
      });
    };
    card.gone = () => document.removeEventListener('pointerdown', goOn, true);
    return card;
  }

  /** A kind's hearts and the gift of the newest, for a note. */
  private heartLine(type: KidId, heart: number): { node: HTMLElement; beat(after: number): void } {
    const row = heartsRow(this.content, this.scene.game.state.friendship[type]?.points ?? 0, 26, this.name(type));
    const node = el('div', 'heart-line', heart === GIFTS.length ? framedKid(type) : icon(giftIcon(heart), '', 'heart-gift'), el('span', 'heart-words', el('strong', '', this.name(type)), el('span', '', giftName(heart))), row);
    return { node, beat: (after) => beat(row, heart, after, 16) };
  }

  /** A heart filled out in the garden: a short note, and a tap opens what it gave (D-130, Astra's design). */
  private heartNote(item: Extract<FeedbackItem, { kind: 'heart' }>): Card {
    const line = this.heartLine(item.kidType, item.heart);
    const node = el('button', 'toast toast-button heart-note', line.node);
    node.type = 'button';
    node.addEventListener('click', () => {
      // Gone at once: under an open page the queue stands still, and it would still be there after.
      node.remove();
      if (this.showing === card) this.showing = null;
      this.dex.open(this.trayCells.get('dex') ?? null, item.kidType);
    });
    const card: Card = {
      item,
      node,
      remaining: HEART_NOTE_MS,
      notBefore: 0,
      mounted: () => {
        play(node, 270, (u) => ({ opacity: F(u, 0, 270), transform: `translateY(${-12 * (1 - Q(u, 0, 270))}px)` }));
        line.beat(270);
      },
    };
    return card;
  }

  // --- save banners (GUI_MVP §10) -----------------------------------------------------

  private renderBanners(): void {
    // Read-only: the Garden and the Dex are visibly unavailable, with the reason announced
    // (GUI_MVP §10; Codex review, PR #39). The Notebook stays, for Settings and Map view; its
    // building rows are unavailable in the same way.
    for (const key of ['garden', 'dex'] as const) {
      const cell = this.trayCells.get(key)!;
      cell.disabled = this.save.readOnly;
      if (this.save.readOnly) cell.setAttribute('aria-label', `${cell.textContent}: Update the game to continue.`);
      else cell.removeAttribute('aria-label');
    }
    this.banners.replaceChildren();
    document.documentElement.dataset.readonly = String(this.save.readOnly);
    this.shield.replaceChildren();
    if (this.save.readOnly) {
      this.banners.append(this.banner('problem', 'icon_warning', 'Please update the game.', 'Your save needs a newer version.'));
      this.shield.append(
        el(
          'div',
          'readonly-notice ui-surface',
          icon('icon_lock', '', 'ui-icon-28'),
          el('span', 'notice-title', 'Your save is kept safe.'),
          el('span', 'notice-body', 'Close and update the game to continue.'),
        ),
      );
      return;
    }
    if (this.save.unsaved) {
      this.banners.append(this.banner('problem', 'icon_warning', 'Progress can’t be saved right now.', 'You can keep playing in this session.'));
      return; // the recovery notice waits behind the warning
    }
    if (this.save.recovery && !this.recoveryDismissed) {
      const b = this.banner('recovery', 'icon_check', 'We loaded an older save.', 'Your newer one is kept safe.');
      const close = el('button', 'ui-button banner-close', icon('icon_close', '', 'ui-icon-24'));
      close.type = 'button';
      close.setAttribute('aria-label', 'Dismiss save recovery notice');
      close.addEventListener('click', () => {
        this.recoveryDismissed = true;
        this.renderBanners();
        this.layout();
      });
      b.append(close);
      this.banners.append(b);
    }
  }

  private banner(kind: 'problem' | 'recovery', iconName: string, title: string, body: string): HTMLElement {
    const b = el('div', `banner banner-${kind}`, icon(iconName, '', 'ui-icon-28'), el('div', 'banner-text', el('span', 'banner-title', title), el('span', 'banner-body', body)));
    b.setAttribute('role', kind === 'problem' ? 'alert' : 'status');
    return b;
  }
}
