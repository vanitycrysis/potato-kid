import { kidRig, kidWild, mapRig, mapWild, placeName } from '../content/artData';
import type { Content, FoodDef, KidId } from '../content/types';
import type { MapScene } from '../render/scene';
import type { Field, GameEvent, RejectReason } from '../sim/game';
import { checkName, graphemes, normalizeName } from '../sim/names';
import type { Kid } from '../sim/world';
import { ActingPortrait, onStage } from './actingPortrait';
import type { BuildingSheets } from './buildings';
import { el, icon, tierLabel } from './dom';
import { grantedParts, myWish, type Granted } from './wishCards';
import { refusalText } from './feedback';
import { friendshipSection, giftName, type KeepsakeRoute } from './friendship';
import { formatDuration, formatExact, formatRate, formatTimeLeft } from './format';
import type { PlantingNotes } from './plantingNotes';
import { chosenPlotRefusal, kindMark, plotRoute } from './plotRoute';
import { besideFacts, portrait, withSleeve } from './portrait';
import type { OpenSheet, Sheets } from './sheet';

// The kid card (D-056, D-057, D-058; docs/archive/GUI_MVP.md §17-18, Codex's design): one live
// kid's sheet, opened by tapping it. The card shows who it is (its look, tier, income, rare
// profile, happiness and personality) and holds three actions: Feed and Name in its footer,
// each a page of the same sheet, and planting (§15.6). Nothing is optimistic: every change
// is a command, shown once the sim answers. If the kid leaves the map, the card stays as it
// last was, read-only, and says so (§18.3).

const STATUS_MS = 2500;
/** The kid's picture on its card and on its Name page, CSS px. */
const CARD_PX = 164;
const NAME_PX = 140;

type View = 'card' | 'feed' | 'name';
/** A kid farming in a field. */
type Worker = Field['workers'][number];
type Action = { type: 'feed'; food: string } | { type: 'name'; name: string | null } | { type: 'plant'; plot: number };
/** A sent action and the kid it was for: its result is matched to that kid, card open or not. */
type Pending = Action & { kidId: number };

/** Where a card was, for coming back after an interruption (the return summary, GUI_MVP §8). */
export interface CardSnapshot {
  kidId: number;
  view: View;
  draft: string | null;
  back: { label: string; go: () => void } | null;
  /** The kid as the card last knew it, so a card whose kid has left comes back too (§18.3). */
  seen: Seen;
  /** The planting route: open or not, and the plot chosen in it. */
  planting: { open: boolean; plot: number | null };
  /** Its number as the card showed it. */
  ordinal: number;
  /** Where the card itself was scrolled, under a page open over it. */
  cardScroll: number;
}

/** What the card last knew of its kid: kept when the kid leaves (§18.3). */
interface Seen {
  type: KidId;
  name: string | undefined;
  look: Kid['look'];
}


/**
 * A type's Personality blocks (GUI_MVP §18.1): its description, then Likes and Hates (each
 * food's icon and name before the prose) and Hobbies. The same on a kid's card and in the
 * Dex's type detail.
 */
export function personalityBlocks(content: Content, type: KidId): HTMLElement[] {
  const p = content.personality[type];
  const food = (id: string | undefined, prose: string | undefined) => {
    const f = id ? content.balance.feeding.foods.find((x) => x.id === id) : undefined;
    return el('p', 'sheet-body-text kid-card-food', ...(f ? [el('strong', '', f.name), ' · '] : []), prose ?? '');
  };
  const taste = (label: string, id: string | undefined, prose: string | undefined, bad = false) =>
    el('div', 'kid-card-taste', ...(id ? [icon(`icon_food_${id}`, '', 'kid-card-taste-icon')] : []), el('h4', `kid-card-trait${bad ? ' is-short' : ''}`, label), food(id, prose));
  return [
    el('h3', 'sheet-section kid-card-heading', 'Personality'),
    el('p', 'sheet-body-text', p?.description ?? 'Personality is being written.'),
    taste('Likes', p?.favouriteFood, p?.likes),
    taste('Hates', p?.hatedFood, p?.hates, true),
    el('h4', 'kid-card-trait', 'Hobbies'),
    el('p', 'sheet-body-text', p?.hobbies ?? ''),
  ];
}

export class KidCard {
  private sheet: OpenSheet | null = null;
  private kidId = 0;
  private seen: Seen | null = null;
  private view: View = 'card';
  private pending: Pending | null = null;
  private status: { lines: string[]; warn: boolean; until: number } | null = null;
  /** The Name page's draft: kept while the sheet is open (Back keeps it, close discards). */
  private draft: string | null = null;
  private current: { update(): void } | null = null;
  /** What opened the card: focus goes back there, through any sheet it hands over to. */
  private launcher: HTMLElement | null = null;
  /** The open card's planting route: its stage, and a way to reopen it there. */
  private plantingState: { get(): { open: boolean; plot: number | null }; open(plot: number | null): void } | null = null;
  /** Opened from the Dex: the way back to that kid's type detail (GUI_MVP §18.1). */
  private backTo: { label: string; go: () => void } | null = null;
  /** This kid's wish, come true while its card is open (D-130): shown until the card closes. */
  private granted: { e: Granted; nth: number } | null = null;
  private readonly tierOf: Map<KidId, number>;

  constructor(
    private readonly scene: MapScene,
    private readonly content: Content,
    private readonly sheets: Sheets,
    private readonly buildings: BuildingSheets,
    private readonly notes: PlantingNotes,
    private readonly readOnly: () => boolean,
    /** Opens a field's page (View field on a farming kid's card, §22.6). */
    private readonly openField: (field: number, launcher: HTMLElement | null) => void,
    /** The Pantry and Garden → Fields, each with a way back to this card's feeding page (§22.6). */
    private readonly foodRoutes: {
      openPantry: (launcher: HTMLElement | null, back: { label: string; run: () => void }) => void;
      openFields: (launcher: HTMLElement | null, back: { label: string; run: () => void }) => void;
    },
    /** Wishes and clues (D-130). */
    private readonly openWishes: (launcher: HTMLElement | null) => void,
    /** A kind's story, with the way back to this card; and the kind in the Dex, for its golden frame (D-130). */
    private readonly friendRoutes: {
      openStory: (type: KidId, launcher: HTMLElement | null, back: { label: string; run: () => void }) => void;
      keepsake: KeepsakeRoute;
      openDex: (type: KidId, launcher: HTMLElement | null) => void;
    },
  ) {
    this.tierOf = new Map(content.kids.map((k) => [k.id, k.tier]));
  }

  private get game() {
    return this.scene.game;
  }

  /** The kid on the map, or undefined (farming, or gone). */
  private kid(): Kid | undefined {
    return this.game.state.world.kids.find((k) => k.id === this.kidId);
  }

  /**
   * Where the kid is now: on the map, or farming in a field (it keeps its card, GUI_MVP §22.6);
   * undefined once it has left (fused, planted).
   */
  private where(id = this.kidId): { kid: Kid; field: null } | { kid: Worker; field: number } | undefined {
    const kid = this.game.state.world.kids.find((k) => k.id === id);
    if (kid) return { kid, field: null };
    const field = this.game.state.fields.findIndex((f) => f.workers.some((w) => w.id === id));
    return field >= 0 ? { kid: this.game.state.fields[field]!.workers.find((w) => w.id === id)!, field } : undefined;
  }

  private typeName(type: KidId): string {
    return this.content.kids.find((k) => k.id === type)?.name ?? type;
  }

  /** The kid's own name, or its full type name (§18.1). */
  private displayName(): string {
    const s = this.seen!;
    return s.name ?? this.typeName(s.type);
  }

  /** Kid n among live copies of its type, by id (§13.4's rule). */
  /** Its number, fixed when the card opened: copies leaving never renumber it (Codex review). */
  private kidOrdinal = 1;

  private ordinal(): number {
    return this.kidOrdinal;
  }

  /** Kid n among live copies of its type, by id (§13.4's rule), now. */
  private ordinalNow(kidId: number, type: KidId): number {
    const at = this.where(kidId);
    if (at && at.field !== null) return this.game.ownedOrdinal(type, kidId);
    return this.game.state.world.kids.filter((k) => k.type === type && k.id <= kidId).length || 1;
  }

  private food(id: string): FoodDef | undefined {
    return this.content.balance.feeding.foods.find((f) => f.id === id);
  }

  /** Where the open card is: its kid, page, Name draft and way back. */
  snapshot(): CardSnapshot | null {
    if (!this.sheet) return null;
    return {
      kidId: this.kidId,
      view: this.view,
      draft: this.draft,
      back: this.backTo,
      seen: { ...this.seen!, look: { ...this.seen!.look } },
      planting: this.plantingState?.get() ?? { open: false, plot: null },
      ordinal: this.kidOrdinal,
      cardScroll: this.view === 'card' ? (this.sheets.snapshot()?.scrollTop ?? 0) : (this.kept?.scroll ?? 0),
    };
  }

  /** Back where a snapshot was (its kid still on the map): the same page, draft and scroll. */
  restore(s: CardSnapshot, launcher: HTMLElement | null, scrollTop: number): void {
    this.open(s.kidId, launcher, s.back ?? undefined, s.seen, s.ordinal);
    if (!this.sheet) return;
    this.draft = s.draft;
    // The card's planting route as it was, the card scrolled where it was (kept as the page
    // opens over it, for Back), then the page that was open over it.
    if (s.planting.open) this.plantingState?.open(s.planting.plot);
    if (s.view !== 'card') {
      this.sheet.scrollTo(s.cardScroll);
      this.show(s.view);
    }
    this.sheet.scrollTo(scrollTop);
  }

  /** The open card's kid id, or null. */
  get showing(): number | null {
    return this.sheet ? this.kidId : null;
  }

  /**
   * Opens a kid's card. `seen`: what an interrupted card last showed; with it, a kid that has
   * since left still gets its card back, read-only (§18.3).
   */
  open(kidId: number, launcher: HTMLElement | null, back?: { label: string; go: () => void }, seen?: Seen, ordinal?: number): void {
    const kid = this.where(kidId)?.kid;
    if (!kid && !seen) return;
    this.kidId = kidId;
    this.launcher = launcher;
    this.backTo = back ?? null;
    this.seen = kid ? { type: kid.type, name: kid.name, look: { ...kid.look } } : seen!;
    this.kidOrdinal = ordinal ?? this.ordinalNow(kidId, this.seen.type);
    this.view = 'card';
    this.kept = null;
    // An action still waiting for its result stays waiting: it answers here, or in the world.
    this.status = null;
    this.granted = null;
    this.draft = null;
    this.sheet = this.sheets.open(
      {
        key: 'kid',
        title: this.displayName(),
        requestedHeight: 794,
        update: () => this.update(),
        onEscape: () => {
          if (this.view === 'card') return false;
          this.show('card');
          return true;
        },
        onClose: () => {
          this.sheet = null;
          this.current = null;
          this.draft = null;
        },
      },
      launcher,
    );
    this.show('card');
  }

  /**
   * The card as it was while Feed or Name is open: its nodes, scroll and planting steps,
   * put back on return rather than rebuilt (GUI_MVP §17.2; Codex review, FEED-NAME).
   */
  private kept: { body: Node[]; footer: Node[]; current: { update(): void }; scroll: number } | null = null;

  private show(view: View): void {
    const from = this.view;
    const s = this.sheet!;
    // A refusal holds until the player moves on: another page is moving on (§9).
    if (this.status?.warn) this.status = null;
    if (from === 'card' && view !== 'card' && this.current) {
      this.kept = { body: [...s.body.childNodes], footer: [...s.footer.childNodes], current: this.current, scroll: this.sheets.snapshot()?.scrollTop ?? 0 };
    }
    this.view = view;
    // From the Dex the card leads back to "{type}" (§18.1); a page of the card leads back to the card.
    const to = this.backTo;
    s.setBack(view !== 'card' ? { label: 'Back', run: () => this.show('card') } : to && { label: to.label, run: () => to.go() });
    s.setSubtitle('');
    const kept = view === 'card' ? this.kept : null;
    if (view === 'card') this.kept = null;
    if (kept) {
      s.body.replaceChildren(...kept.body);
      s.footer.replaceChildren(...kept.footer);
      this.current = kept.current;
      this.current.update();
      s.scrollTo(kept.scroll);
      s.footer.querySelector<HTMLElement>(`[data-action="${from}"]`)?.focus({ preventScroll: true });
      return;
    }
    s.footer.replaceChildren();
    this.current = view === 'card' ? this.card() : view === 'feed' ? this.feedPage() : this.namePage();
    this.current.update();
    s.scrollTo(0);
    // Back from a page returns focus to its own action (§18.2).
    if (view === 'card' && from !== 'card') s.footer.querySelector<HTMLElement>(`[data-action="${from}"]`)?.focus();
    else s.body.closest('.sheet')?.querySelector<HTMLElement>('.sheet-title')?.focus();
  }

  private update(): void {
    const kid = this.where()?.kid;
    // Still here: keep what the card shows current (a name, a look). Gone: keep the last.
    if (kid && this.seen) this.seen = { type: kid.type, name: kid.name, look: { ...kid.look } };
    if (this.status && this.status.until < performance.now()) this.status = null;
    this.current?.update();
  }

  /**
   * A step's events: completes this card's pending command. Returns the events it answered,
   * so the world shows no second card or refusal for them.
   */
  onStep(events: GameEvent[]): GameEvent[] {
    const answered = [...this.commandAnswers(events), ...this.newHearts(events)];
    // Its own wish come true is said here, on the card, where the wish was (D-130).
    const granted = this.sheet && events.find((e): e is Granted => e.type === 'wishGranted' && e.kid.id === this.kidId);
    if (!granted) return answered;
    this.granted = { e: granted, nth: this.game.state.wishes.granted };
    if (this.view !== 'card') this.show('card');
    this.current?.update();
    this.sheet!.scrollTo(0);
    return [...answered, granted];
  }

  /** Hearts of this card's kind (D-130): its page shows them fill, and any other page of the card says so. */
  private newHearts(events: GameEvent[]): GameEvent[] {
    const hearts = this.sheet ? events.filter((e) => e.type === 'heart' && e.kid.type === this.seen!.type) : [];
    const last = hearts[hearts.length - 1];
    if (last?.type !== 'heart') return [];
    const line = `Heart ${last.heart} with ${this.typeName(last.kid.type)}! ${giftName(last.heart)}.`;
    if (this.status && !this.status.warn) this.status = { ...this.status, lines: [...this.status.lines, line], until: this.status.until + STATUS_MS };
    else if (!this.status) this.say([line], false);
    return hearts;
  }

  private commandAnswers(events: GameEvent[]): GameEvent[] {
    const p = this.pending;
    if (!p) return [];
    const handled: GameEvent[] = [];
    // Its card closed (or shows another kid) before the result came: the world says it, so
    // a payment is never left unconfirmed (GUI_MVP §17.2; Codex review).
    const here = !!this.sheet && this.kidId === p.kidId;
    if (!here) {
      for (const e of events) {
        const mine = (e.type === 'fed' || e.type === 'named' || e.type === 'planted') && e.kid.id === p.kidId;
        if (mine || (e.type === 'rejected' && e.command === p.type)) this.pending = null;
      }
      return [];
    }
    const name = this.displayName();
    for (const e of events) {
      if (p.type === 'feed' && e.type === 'fed' && e.kid.id === this.kidId) {
        this.pending = null;
        handled.push(e);
        const f = this.content.balance.feeding;
        const foodName = this.food(e.food)?.name ?? e.food;
        this.say(
          e.favourite
            ? [`${foodName} is ${name}’s favourite!`, `Happy for ${formatDuration(f.favouriteSeconds)}. 1 bite used from the pantry.`]
            : [`${name} enjoyed ${foodName}.`, `Happy for ${formatDuration(f.happySeconds)}. 1 bite used from the pantry.`],
          false,
        );
      } else if (p.type === 'name' && e.type === 'named' && e.kid.id === this.kidId) {
        this.pending = null;
        handled.push(e);
        this.draft = null;
        if (this.seen) this.seen.name = e.name ?? undefined;
        this.say([e.name ? `Named ${e.name}.` : `Called ${this.typeName(this.seen!.type)} again.`], false);
        this.show('card');
        this.sheet!.setTitle(this.displayName());
        this.sheet!.body.closest('.sheet')?.querySelector<HTMLElement>('.sheet-title')?.focus();
      } else if (p.type === 'plant' && e.type === 'planted' && e.kid.id === this.kidId) {
        this.pending = null;
        handled.push(e);
        // The card gives way to the plot's detail, which explains (§15.6, §18.3).
        const first = this.notes.claimFirst();
        const lines = [this.notes.heading(name, e.plot), ...(first ? this.notes.firstLines() : [this.notes.later(e.count)])];
        if (first) this.notes.markShown();
        // Handed over with the card's own launcher, so closing the Garden returns focus there.
        this.buildings.openPlotDetail(e.plot, this.launcher, lines);
      } else if (e.type === 'rejected' && e.command === p.type) {
        this.pending = null;
        handled.push(e);
        this.refused(p, e.reason);
      }
    }
    return handled;
  }

  private refused(p: Pending, reason: RejectReason): void {
    const name = this.displayName();
    if (reason === 'gone') return this.say(['This kid has already left the map.'], true);
    if (p.type === 'feed' && reason === 'hated') return this.say([`${name} won’t eat ${this.food(p.food)?.name ?? p.food}. No food was used.`], true);
    if (p.type === 'feed' && reason === 'noFood') return this.say([`There are no ${this.food(p.food)?.name ?? p.food} bites left. Grow more in a field.`], true);
    if (p.type === 'name' && reason === 'invalid') return this.say(['Use letters, numbers, spaces, apostrophes or hyphens.'], true);
    // An add was for one plot: say what changed there, not about every plot (§15.3).
    if (p.type === 'plant' && (reason === 'plotsBusy' || reason === 'plotFull')) return this.say([chosenPlotRefusal(reason)], true);
    this.say([refusalText(reason, p.type, 'materials')], true);
  }

  /** A success shows 2.5 s; a refusal holds until the player acts, moves on or closes (§9). */
  private say(lines: string[], warn: boolean): void {
    this.status = { lines, warn, until: warn ? Infinity : performance.now() + STATUS_MS };
  }

  private send(p: Action): void {
    if (this.pending || this.readOnly()) return;
    this.pending = { ...p, kidId: this.kidId };
    this.status = null;
    if (p.type === 'feed') this.scene.command({ type: 'feed', kidId: this.kidId, food: p.food });
    else if (p.type === 'name') this.scene.command({ type: 'name', kidId: this.kidId, name: p.name });
    else this.scene.command({ type: 'plant', kidIds: [this.kidId], plot: p.plot });
  }

  // --- shared pieces --------------------------------------------------------------------

  /** The one status region (§9): a result, or why not; announced once. */
  private statusBox(): { node: HTMLElement; update(): void } {
    const node = el('div', 'plot-note kid-status');
    node.setAttribute('role', 'status');
    // Focus can land here when what it was on goes away (a stale kid's name input).
    node.tabIndex = -1;
    node.hidden = true;
    let shown = '';
    return {
      node,
      update: () => {
        const gone = !this.where();
        // A kid that left says so for good; a read-only save says why nothing can change
        // (§10, §18.2); a result shows its 2.5 s.
        const s = gone ? { lines: ['This kid has already left the map.'], warn: true } : this.readOnly() ? { lines: ['Update the game to continue.'], warn: true } : this.status;
        const key = s ? `${s.warn}|${s.lines.join('\n')}` : '';
        if (key === shown) return;
        shown = key;
        node.hidden = !s;
        node.classList.toggle('is-warning', !!s?.warn);
        if (!s) return void node.replaceChildren();
        node.replaceChildren(
          icon(s.warn ? 'icon_warning' : 'icon_check', '', 'ui-icon-24'),
          el('div', 'card-text', ...s.lines.map((l, i) => el('span', i === 0 ? 'card-heading' : 'card-line', l))),
        );
        node.scrollIntoView({ block: 'nearest' });
      },
    };
  }

  private button(label: string, className: string, onClick: () => void): HTMLButtonElement {
    const b = el('button', `ui-button ${className}`, label);
    b.type = 'button';
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') !== 'true') onClick();
    });
    return b;
  }

  private setEnabled(b: HTMLButtonElement, on: boolean): void {
    b.setAttribute('aria-disabled', String(!on));
    b.classList.toggle('is-disabled', !on);
  }

  // --- the card -------------------------------------------------------------------------

  private card(): { update(): void } {
    const s = this.sheet!;
    const seen = this.seen!;
    const type = seen.type;
    const def = this.content.kids.find((k) => k.id === type);
    // Special (D-063) or rare (D-072): planting-only kinds, marked alike.
    const kind = kindMark(def);
    const status = this.statusBox();
    // It does here what it does on the map, and a tap shows the next thing (owner, D-129). A rare
    // kid's portrait moves in its sleeve (D-094).
    const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const acting = new ActingPortrait(mapRig!, type, CARD_PX, { body: seen.look.body, face: seen.look.face }, still, mapWild);
    const face = acting.face.node;
    const shown = def?.rare ? besideFacts(withSleeve(kidRig!, face, CARD_PX, this.game.boxOf({ ...seen.look, scale: 1 }, type))) : face;
    const pic = el('div', 'kid-top-picture', onStage(acting, shown, `${this.displayName()}: show another animation`, still, () => this.sheet === s));
    // A tier with no badge art is plain text; no invented glyph (§18.1). Special and Rare by name (D-082).
    const tier = tierLabel(def ?? { tier: 1 });
    const where = el('p', 'sheet-body-text kid-card-where');
    const income = el('p', 'sheet-body-text kid-card-income');

    // Happiness (§17.2): how long, and what it does.
    const happy = el('div', 'kid-card-happy');
    happy.setAttribute('aria-live', 'off');

    const personality = [
      // A rare's profile (GUI_MVP §16.3): labelled, its own flavour, then what it is.
      ...(def?.rare
        ? [
            el('h4', 'kid-card-trait kid-card-profile-label', 'Rare · From planting'),
            el('p', 'sheet-body-text kid-card-profile', kidWild?.rareProfiles[type] ?? ''),
            el('p', 'sheet-helper', 'Planting only. Cannot be bought.'),
            el('p', 'sheet-helper', 'No fusion recipes.'),
          ]
        : def?.found
          ? [el('p', 'sheet-helper', `Found only at ${placeName(def.found)}. There is only one, and it stays in the garden.`)]
          : kind
          ? [el('p', 'sheet-helper', `Found only through planting. No fusion recipes. ${kind} kids cannot be bought.`)]
          : []),
      ...personalityBlocks(this.content, type),
    ];

    // What it wishes for, or its thanks (D-130).
    const wish = el('section', 'wish-card');
    wish.setAttribute('aria-live', 'polite');
    wish.hidden = true;

    // Its kind's hearts and what they gave (D-130).
    const friendship = friendshipSection({
      content: this.content,
      type,
      name: this.typeName(type),
      points: () => this.game.state.friendship[type]?.points ?? 0,
      openStory: () => {
        const snap = this.snapshot();
        const scroll = this.sheets.snapshot()?.scrollTop ?? 0;
        const launcher = this.launcher;
        this.friendRoutes.openStory(type, launcher, { label: this.displayName(), run: () => snap && this.restore(snap, launcher, scroll) });
      },
      seeInDex: () => this.friendRoutes.openDex(type, this.launcher),
      keepsake: () => {
        const snap = this.snapshot();
        const launcher = this.launcher;
        return this.friendRoutes.keepsake(type, () => {
          const scroll = this.sheets.snapshot()?.scrollTop ?? 0;
          return { launcher, back: { label: this.displayName(), run: () => snap && this.restore(snap, launcher, scroll) } };
        });
      },
    });

    // Planting (§15.6): what it does, then Choose a plot, in this sheet.
    let route: ReturnType<typeof plotRoute> | null = null;
    /** Opens the plot route; `plot`: a plot chosen before an interruption, chosen again. */
    const openRoute = (plot: number | null) => {
      if (this.readOnly() || !this.kid() || route) return;
      route = plotRoute({
        scene: this.scene,
        content: this.content,
        kidId: this.kidId,
        type,
        displayName: () => this.displayName(),
        ordinal: this.ordinal(),
        readOnly: () => this.readOnly() || !this.kid(),
        busy: () => this.pending !== null,
        onAdd: (plot) => this.send({ type: 'plant', plot }),
        onKeep: () => {
          route?.node.remove();
          route = null;
          planting.hidden = true;
          pick.focus();
        },
        onStale: () => this.say(['This kid has already left the map.'], true),
      });
      planting.append(route.node);
      planting.hidden = false;
      route.refresh();
      planting.scrollIntoView({ block: 'nearest' });
      if (plot !== null) route.choose(plot);
      else route.title.focus();
    };
    const pick = this.button('Choose a plot', 'ui-link', () => openRoute(null));
    // For a snapshot, and to come back to: whether the route is open, and the plot chosen.
    this.plantingState = {
      get: () => ({ open: route !== null, plot: route?.chosen() ?? null }),
      open: openRoute,
    };
    const planting = el(
      'section',
      'kid-card-planting',
      el('h3', 'sheet-section kid-card-heading', 'Planting'),
      el('p', 'sheet-body-text', 'This kid leaves the map. You can take it out before growing, or cancel the whole growing plot.'),
    );
    planting.hidden = true;
    // Farming (§22.6): its rate and favourite, under its income; View field in place of
    // Choose a plot (taking it back is done there).
    const farmLines = el('div', 'kid-card-farming-lines');
    const viewField = this.button('View field', 'ui-link kid-card-view-field', () => {
      const at = this.where();
      if (at && at.field !== null) this.openField(at.field, this.launcher);
    });

    s.body.replaceChildren(status.node, el('div', 'kid-top is-card', pic, el('div', 'kid-top-facts', tier, where, income, farmLines, happy)), wish, el('hr', 'page-rule'), friendship.node, el('hr', 'page-rule'), ...personality, planting);
    const feed = this.button('', 'ui-primary sheet-action kid-card-action', () => this.show('feed'));
    const taste = this.content.personality[type]?.favouriteFood;
    feed.append(...(taste ? [icon(`icon_food_${taste}`, '', 'ui-icon-32')] : []), el('span', 'action-label', 'Feed'));
    feed.dataset.action = 'feed';
    const name = this.button('Name', 'ui-link kid-card-action', () => this.show('name'));
    name.dataset.action = 'name';
    s.footer.replaceChildren(el('div', 'kid-card-links', pick, viewField, name), feed);

    let happyKey = '';
    let wishKey = '';
    return {
      update: () => {
        const at = this.where();
        const open = this.game.state.wishes.open.find((w) => w.kidId === this.kidId);
        const wished = this.granted ? 'granted' : open ? JSON.stringify(open) : '';
        if (wished !== wishKey) {
          wishKey = wished;
          wish.hidden = !wished;
          wish.classList.toggle('is-granted', !!this.granted);
          wish.replaceChildren(...(this.granted ? grantedParts(this.content, this.granted.e, this.granted.nth, () => this.openWishes(this.launcher)) : open ? myWish(this.content, open) : []));
        }
        friendship.update();
        const kid = at?.field === null ? at.kid : undefined;
        // Farming now: its field and food, kept while it farms (§22.6).
        const farm = at && at.field !== null ? { field: at.field, food: this.game.state.fields[at.field]!.food } : null;
        const gone = !at;
        s.setTitle(this.displayName());
        const foodName = farm?.food ? (this.food(farm.food)?.name ?? farm.food) : '';
        const place = farm ? `Farming ${foodName} · Field ${farm.field + 1} · Kid\u00a0${this.ordinal()}` : `${this.seen!.name ? this.typeName(type) : 'On your map'} · Kid\u00a0${this.ordinal()}`;
        if (where.textContent !== place) where.textContent = place;
        status.update();
        if (at) {
          const t = farm ? '0 Materials while farming.' : `Earns ${formatRate(this.game.incomeOfKid(kid!) * 3600)} Materials\u00a0/\u00a0h`;
          if (income.textContent !== t) income.textContent = t;
        }
        // Its rate, and whether this food is its favourite (§22.6).
        const favourite = !!farm?.food && this.content.personality[type]?.favouriteFood === farm.food;
        const perHour = farm?.food ? Math.round(this.game.farmRate(type, farm.food) * 36_000) / 10 : 0;
        const rate = `${perHour % 1 === 0 ? perHour : perHour.toFixed(1)} ${perHour === 1 ? 'bite' : 'bites'} per hour`;
        const farmKey = farm ? `${favourite}|${foodName}|${rate}` : '';
        if (farmLines.dataset.key !== farmKey) {
          farmLines.dataset.key = farmKey;
          farmLines.replaceChildren(...(farm?.food ? [el('p', 'sheet-body-text', favourite ? `Favourite · Farms ${foodName} faster · ${rate}.` : `Farms ${foodName} · ${rate}.`)] : []));
        }
        farmLines.hidden = !farm;
        // Happy for how long, at 1 Hz, and what it does now. A farming kid's still counts down;
        // its income boost waits for the map (§22.6).
        const h = at ? (at.field === null ? at.kid.happy : at.kid.happiness) : undefined;
        const tierNow = this.tierOf.get(type) ?? 1;
        const key = h ? `${Math.ceil(h.left)}|${h.favourite}|${!!farm}` : 'none';
        if (key !== happyKey) {
          happyKey = key;
          happy.replaceChildren(
            ...(h
              ? [
                  el('p', 'sheet-body-text kid-card-happy-line', icon('icon_happy', '', 'ui-icon-24'), `Happy · ${formatTimeLeft(h.left)}`),
                  el(
                    'p',
                    'sheet-helper',
                    farm
                      ? 'Happy income applies after this kid returns to the map. Farming still earns no Materials.'
                      : 'small' in h && h.small
                        ? `Income ×${this.game.happyMultiplier(kid!)} · From a decoration: no planting bonus.`
                        : `Income ×${this.game.happyMultiplier(kid!)} · Counts as Tier ${tierNow + 1} when added to a plot; odds stay capped.`,
                  ),
                ]
              : [el('p', 'sheet-helper', 'Not happy right now.')]),
          );
        }
        // Planting is for a kid on the map; a farming kid has View field instead.
        pick.hidden = !!farm || !!def?.found;
        viewField.hidden = !farm;
        if (farm && route) {
          route.node.remove();
          route = null;
          planting.hidden = true;
        }
        for (const b of [feed, name]) this.setEnabled(b, !gone && !this.readOnly());
        this.setEnabled(pick, !!kid && !this.readOnly() && !route);
        route?.refresh();
      },
    };
  }

  // --- feeding (§17.2) -------------------------------------------------------------------

  private feedPage(): { update(): void } {
    const s = this.sheet!;
    const type = this.seen!.type;
    const f = this.content.balance.feeding;
    const p = this.content.personality[type];
    const status = this.statusBox();
    const replaces = el('p', 'sheet-helper', 'Replaces the current happy effect; time does not add up.');
    // Leaving for the Pantry or the Fields keeps the way back here: this kid, this page, its
    // scroll (§22.6), as the return summary does.
    const backToFeeding = () => {
      const snap = this.snapshot();
      const scroll = this.sheets.snapshot()?.scrollTop ?? 0;
      const launcher = this.launcher;
      return { label: 'Back to feeding', run: () => snap && this.restore(snap, launcher, scroll) };
    };
    const openPantry = this.button('Open pantry', 'ui-link feed-open-pantry', () => this.foodRoutes.openPantry(this.launcher, backToFeeding()));
    const viewFields = this.button('View fields', 'plot-action-full feed-view-fields', () => this.foodRoutes.openFields(this.launcher, backToFeeding()));
    // Food comes from the pantry (D-069, GUI_MVP §22.6): each row says how much is stored.
    const empty = el('p', 'sheet-helper feed-empty', 'Your pantry is empty. Choose a food in a field and assign a kid to grow it.');
    const stockText = (n: number) => `${formatExact(n)} ${n === 1 ? 'bite' : 'bites'} stored`;
    const rows: { food: FoodDef; button: HTMLButtonElement; price: HTMLElement; label: HTMLElement; short: HTMLElement; stock: HTMLElement; favourite: boolean }[] = [];
    const row = (food: FoodDef, relation: string | null, favourite: boolean) => {
      const label = el('span', 'action-label', 'Feed');
      const price = el('span', 'feed-price', 'Uses 1 bite');
      const button = el('button', 'ui-button feed-button', label, price);
      button.type = 'button';
      button.dataset.cue = 'success';
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-disabled') === 'true') return;
        this.send({ type: 'feed', food: food.id });
      });
      const short = el('p', 'sheet-helper feed-short');
      short.hidden = true;
      const stock = el('span', 'feed-stock');
      const text = el(
        'div',
        'feed-text',
        el('span', 'feed-name', food.name),
        stock,
        ...(relation ? [el('span', 'feed-relation', ...(favourite ? [icon('icon_check', '', 'ui-icon-20')] : []), relation)] : []),
      );
      const node = el('div', `feed-row${favourite ? ' is-favourite' : ''}`, icon(`icon_food_${food.id}`, '', 'feed-icon'), text, button, short);
      rows.push({ food, button, price, label, short, stock, favourite });
      return node;
    };
    const fav = p ? this.food(p.favouriteFood) : undefined;
    const hated = p ? this.food(p.hatedFood) : undefined;
    const others = f.foods.filter((x) => x.id !== fav?.id && x.id !== hated?.id);
    const tierLine = () => el('p', 'sheet-body-text', 'Happy kids count as one tier higher when added to a planting plot; odds stay capped.');
    const refused = hated
      ? el(
          'div',
          'feed-row is-refused',
          icon(`icon_food_${hated.id}`, '', 'feed-icon'),
          el('div', 'feed-text', el('span', 'feed-name', hated.name), el('span', 'feed-relation', icon('icon_warning', '', 'ui-icon-20'), 'Won’t eat this')),
          (() => {
            const b = el('button', 'ui-button feed-button is-disabled', el('span', 'action-label', 'Refused'), el('span', 'feed-price', 'Hated food'));
            b.type = 'button';
            b.setAttribute('aria-disabled', 'true');
            b.setAttribute('aria-label', `${hated.name}: refused, a hated food`);
            return b;
          })(),
          el('p', 'sheet-helper feed-refused', `${this.displayName()} won’t eat ${hated.name}. No food is used.`),
        )
      : null;
    s.body.replaceChildren(
      el('div', 'feed-head', el('p', 'sheet-helper', 'Take 1 bite from the pantry.'), openPantry),
      status.node,
      replaces,
      empty,
      viewFields,
      ...(fav
        ? [
            el(
              'section',
              'feed-best ui-surface',
              el('h4', 'kid-card-trait feed-heading', 'Favourite works best'),
              el('p', 'sheet-body-text', `Happy for ${formatDuration(f.favouriteSeconds)}; income ×${f.favouriteMultiplier}.`),
              row(fav, 'Favourite', true),
            ),
            tierLine(),
          ]
        : []),
      el('h4', 'kid-card-trait feed-heading', 'Other foods'),
      el('p', 'sheet-body-text', `Happy for ${formatDuration(f.happySeconds)}; income ×${f.happyMultiplier}.`),
      ...others.map((x) => row(x, null, false)),
      ...(refused ? [el('h4', 'kid-card-trait feed-heading is-short', 'Won’t eat this'), refused] : []),
    );
    return {
      update: () => {
        const at = this.where();
        const kid = at?.kid;
        s.setTitle(`Feed ${this.displayName()}`);
        status.update();
        replaces.hidden = !(at && (at.field === null ? at.kid.happy : at.kid.happiness));
        const pantry = this.game.state.pantry;
        empty.hidden = Object.values(pantry).some((n) => n > 0);
        viewFields.hidden = empty.hidden;
        const feeding = this.pending?.type === 'feed' ? this.pending.food : null;
        for (const r of rows) {
          const stock = pantry[r.food.id] ?? 0;
          const none = stock < 1;
          const label = feeding === r.food.id ? 'Feeding…' : none ? 'Empty' : 'Feed';
          if (r.label.textContent !== label) r.label.textContent = label;
          const sub = none ? '0 bites stored' : 'Uses 1 bite';
          // With none, the line under the row says what to do; its stock stands by its name.
          r.price.classList.toggle('is-none', none);
          if (r.price.textContent !== sub) r.price.textContent = sub;
          const text = stockText(stock);
          if (r.stock.textContent !== text) r.stock.textContent = text;
          r.button.setAttribute('aria-label', none ? `${r.food.name}: none stored` : `Feed ${r.food.name} to ${this.displayName()}, uses 1 pantry bite`);
          // The favourite with nothing stored says how to get some (§22.6).
          r.short.hidden = !(none && r.favourite);
          if (none && r.favourite) r.short.textContent = `Grow ${r.food.name} in a field to feed it.`;
          const on = !!kid && !this.readOnly() && !this.pending && !none;
          this.setEnabled(r.button, on);
          r.button.classList.toggle('ui-primary', on && r.favourite);
        }
      },
    };
  }

  // --- naming (§18.2) --------------------------------------------------------------------

  private namePage(): { update(): void } {
    const s = this.sheet!;
    const type = this.seen!.type;
    const n = this.content.balance.naming;
    const status = this.statusBox();
    const input = el('input', 'name-input');
    input.type = 'text';
    input.id = 'kid-name';
    input.placeholder = 'A name for this kid';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = this.draft ?? this.seen!.name ?? '';
    const label = el('label', 'name-label', 'Kid name');
    label.htmlFor = input.id;
    const count = el('p', 'sheet-helper name-count');
    const error = el('p', 'sheet-helper name-error');
    error.setAttribute('role', 'alert');
    const holding = el('p', 'sheet-body-text');
    const shortfall = el('p', 'sheet-helper is-short');
    let composing = false;
    input.addEventListener('compositionstart', () => (composing = true));
    input.addEventListener('compositionend', () => {
      composing = false;
      this.draft = input.value;
    });
    input.addEventListener('input', () => {
      this.draft = input.value;
    });
    const save = el('button', 'ui-button ui-primary sheet-action name-save');
    save.type = 'button';
    save.dataset.cue = 'success';
    /** Whether the draft can be saved now: checked at once, never from the last frame's state. */
    const canSave = () => {
      const check = checkName(input.value, n.maxLength);
      return !!this.where() && !this.readOnly() && !this.pending && check.ok && check.name !== this.seen!.name && this.game.state.materials >= n.price;
    };
    const trySave = () => {
      if (composing || !canSave()) return;
      this.send({ type: 'name', name: input.value });
    };
    save.addEventListener('click', trySave);
    // Enter saves only a valid, changed, affordable name, never mid-composition (§18.2).
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && !composing) {
        e.preventDefault();
        trySave();
      }
    });
    // A named kid can go back to its type name, free, after saying so.
    const clear = this.button('Use type name · free', 'plot-action-full', () => {
      clear.hidden = true;
      confirm.hidden = false;
      confirm.querySelector<HTMLElement>('.name-confirm-title')?.focus();
    });
    const confirmTitle = el('h4', 'dex-home-confirm-title name-confirm-title', 'Remove this name?');
    confirmTitle.tabIndex = -1;
    const keep = this.button('Keep', 'dex-home-action', () => {
      confirm.hidden = true;
      clear.hidden = false;
      clear.focus();
    });
    const remove = this.button('Remove name', 'ui-primary dex-home-action', () => this.send({ type: 'name', name: null }));
    // Its acceptance has its own tap: no click tap first (as Save name).
    remove.dataset.cue = 'success';
    const confirm = el('div', 'dex-home-confirm ui-surface', confirmTitle, el('p', 'sheet-body-text', `This kid will be called ${this.typeName(type)}.`), keep, remove);
    confirm.hidden = true;
    s.body.replaceChildren(
      status.node,
      el('div', 'name-portrait', portrait(kidRig!, type, NAME_PX, this.seen!.look), el('p', 'sheet-body-text', this.typeName(type))),
      el('div', 'name-head', label, count),
      input,
      error,
      el('p', 'sheet-helper', 'Names end when this kid fuses.'),
      el('p', 'sheet-helper', 'Names stay with a kid taken out of a plot; a sprout gets its own type name.'),
      el('hr', 'page-rule'),
      el('div', 'name-purse', icon('icon_materials', '', 'ui-icon-32'), holding),
      shortfall,
      clear,
      confirm,
    );
    s.footer.replaceChildren(save);
    return {
      update: () => {
        const kid = this.where()?.kid;
        s.setTitle('Name this kid');
        status.update();
        const check = checkName(input.value, n.maxLength);
        const length = graphemes(normalizeName(input.value)).length;
        const c = `${length} / ${n.maxLength} characters`;
        if (count.textContent !== c) count.textContent = c;
        const have = this.game.state.materials;
        holding.textContent = `You have ${formatExact(have)} Materials.`;
        shortfall.hidden = have >= n.price;
        shortfall.textContent = have < n.price ? `Need ${formatExact(Math.ceil(n.price - have))} more Materials.` : '';
        // The error says what to change; never during composition.
        const why = composing || check.ok ? '' : check.reason === 'empty' ? 'Enter a name, or keep the type name.' : check.reason === 'long' ? `Choose a name of ${n.maxLength} characters or fewer.` : 'Use letters, numbers, spaces, apostrophes or hyphens.';
        if (error.textContent !== why) error.textContent = why;
        const unchanged = check.ok && check.name === this.seen!.name;
        const saving = this.pending?.type === 'name' && this.pending.name !== null;
        const text = saving ? 'Saving…' : unchanged ? 'Name unchanged' : `Save name · ${formatExact(n.price)} Materials`;
        if (save.textContent !== text) save.textContent = text;
        const ok = canSave();
        this.setEnabled(save, ok);
        save.classList.toggle('ui-primary', ok);
        clear.hidden = clear.hidden || !this.seen!.name;
        if (!this.seen!.name) {
          clear.hidden = true;
          confirm.hidden = true;
        } else if (confirm.hidden && clear.hidden) clear.hidden = false;
        this.setEnabled(remove, !!kid && !this.readOnly() && !this.pending);
        // Gone while typing: stop editing, keep the draft shown, and move focus to the
        // notice first, so it never falls out of the sheet (§18.3; Codex review).
        const typing = document.activeElement === input;
        if (!kid && typing) status.node.focus();
        input.disabled = !kid || this.readOnly();
      },
    };
  }
}
