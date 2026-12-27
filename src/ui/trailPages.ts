import { kidRig, type TrailWords } from '../content/artData';
import type { Content, KidId } from '../content/types';
import type { MapScene } from '../render/scene';
import { trailLook } from '../render/trailView';
import type { GameEvent } from '../sim/game';
import { bagEmpty, type Bag, type Trails } from '../trail/trails';
import type { Find } from '../trail/types';
import { el, icon } from './dom';
import { formatExact } from './format';
import { portrait } from './portrait';
import type { Sheets } from './sheet';
import { fill, findLine } from './trailWords';
import './trail.css';

// Bramble Lane in the Notebook (D-137; Astra's design): what waits along the way, who walks it and what
// two of them do together, and the bag. Watching it is `trailWatch.ts`.

export interface TrailPageDeps {
  scene: MapScene;
  content: Content;
  words: TrailWords;
  sheets: Sheets;
  readOnly: () => boolean;
  /** A decoration's picture, at most so large. */
  picture: (id: string, size: readonly [number, number]) => HTMLElement;
  watch: () => void;
  /** This page again, as the Notebook's. */
  reopen: (launcher: HTMLElement | null) => void;
  openClues: (launcher: HTMLElement | null) => void;
}

export const TRAIL_PAGES: ReadonlySet<string> = new Set(['trails', 'trailteam', 'trailpair', 'trailbag']);

export class TrailPages {
  /** Who is chosen, from the back to the front, before they walk. */
  private team: KidId[] = [];
  private pair: KidId | null = null;
  private focus: KidId | null = null;
  /** The open page's answer to a step. */
  private onSteps: ((events: readonly GameEvent[]) => void) | null = null;

  constructor(private readonly deps: TrailPageDeps) {}

  private get trails(): Trails {
    return this.deps.scene.game.trails!;
  }

  private get c(): Record<string, string> {
    return this.deps.words.captions;
  }

  /** Whether the Notebook offers it: four who can walk are known. */
  get offered(): boolean {
    const t = this.deps.scene.game.trails;
    return !!t && !!this.deps.scene.trail && (t.open || t.now.team.length > 0);
  }

  /** A few words for the Notebook's row. */
  get note(): string {
    const { now } = this.trails;
    if (!now.team.length) return this.deps.words.name;
    return bagEmpty(now.bag) ? fill(this.c.progress!, { stop: now.stop + 1 }) : `${fill(this.c.progress!, { stop: now.stop + 1 })} · ${this.c.inBag}`;
  }

  onStep(events: readonly GameEvent[]): void {
    this.onSteps?.(events);
  }

  /** A kind's name in a few letters: "Fire". */
  kid(kind: KidId): string {
    return (this.deps.content.kids.find((k) => k.id === kind)?.name ?? kind).replace(/ Kid$/, '');
  }

  /** "Fire Kid". */
  kidName(kind: KidId): string {
    return this.deps.content.kids.find((k) => k.id === kind)?.name ?? kind;
  }

  private food(id: string): string {
    return this.deps.content.balance.feeding.foods.find((f) => f.id === id)?.name ?? id;
  }

  private piece(id: string): string {
    return this.deps.scene.decorShapes[id]?.name ?? id;
  }

  find(f: Find): string {
    return findLine(f, this.deps.words, (id) => this.food(id), (id) => this.piece(id), (id) => this.kidName(id));
  }

  /** A find's picture, about `size` px high. */
  prize(f: Find, size: number): HTMLElement {
    if ('piece' in f) return this.deps.picture(f.piece, [size * 1.5, size]);
    if ('kid' in f || 'special' in f) return portrait(kidRig!, 'kid' in f ? f.kid : f.special, size, undefined, undefined, { sleeve: false });
    const name = 'food' in f ? `icon_food_${f.food}` : 'materials' in f ? 'icon_materials' : 'clue' in f ? 'icon_clue' : 'icon_lucky_seed';
    const pic = icon(name, '', 'trail-prize');
    pic.style.width = pic.style.height = `${size}px`;
    return pic;
  }

  /** A friend as it walks, `size` px across; a Rare without its sparkles, which would cover its hearts. */
  face(kind: KidId, size: number): HTMLElement {
    const pic = portrait(kidRig!, kind, size, trailLook(kind, Object.keys(this.trails.set.friends)), undefined, { sleeve: false });
    pic.classList.add('trail-face');
    return pic;
  }

  private button(label: string, className: string, run: () => void, disabled = false): HTMLButtonElement {
    const b = el('button', `ui-button ${className}`, label);
    b.type = 'button';
    b.disabled = disabled;
    b.addEventListener('click', run);
    return b;
  }

  // --- the lane ------------------------------------------------------------------------

  open(launcher: HTMLElement | null, scrollTop = 0): void {
    const { words } = this.deps;
    let shown = '';
    const update = () => {
      const { now } = this.trails;
      const key = JSON.stringify([now.team, now.stop, now.done, now.again, now.lucky, now.walked, now.bag, now.seeds]);
      if (key === shown) return;
      const lost = shown !== '' && sheet.body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.part : undefined;
      const first = shown === '';
      const at = this.deps.sheets.snapshot()?.scrollTop ?? 0;
      shown = key;
      sheet.body.replaceChildren(...this.lane(launcher));
      const out = now.team.length > 0;
      sheet.footer.replaceChildren(
        ...(out ? [this.button(this.c.change!, 'ui-link trail-change', () => this.choose(launcher), this.deps.readOnly())] : []),
        out ? this.button(this.c.watch!, 'sheet-action ui-primary', () => this.deps.watch()) : this.button(this.c.choose!, 'sheet-action ui-primary', () => this.choose(launcher), this.deps.readOnly()),
      );
      if (!first) sheet.scrollTo(at);
      if (lost) sheet.body.querySelector<HTMLElement>(`[data-part="${lost}"]`)?.focus({ preventScroll: true });
    };
    const sheet = this.deps.sheets.open({ key: 'trails', title: words.name, requestedHeight: 820, update }, launcher);
    sheet.footer.classList.add('trail-footer');
    this.onSteps = null;
    update();
    sheet.scrollTo(scrollTop);
  }

  private lane(launcher: HTMLElement | null): HTMLElement[] {
    const { now, def } = this.trails;
    const out = now.team.length > 0;
    const full = !bagEmpty(now.bag);
    const bag = el('button', `trail-bag${full ? ' is-full' : ''}`, icon('icon_trails', '', ''), el('span', '', full ? this.c.open! : this.c.empty!));
    bag.type = 'button';
    bag.dataset.part = 'bag';
    bag.addEventListener('click', () => this.bag(launcher, 'page'));
    const stops = def.stops.map((s, i) => {
      const found = this.trails.found(i);
      const li = el('li', `trail-stop${i < now.done ? ' is-done' : ''}${found ? ' is-found' : ''}${out && i === now.stop ? ' is-here' : ''}`, el('span', 'trail-gift', this.prize(s.find, 'piece' in s.find ? 37 : 32)), el('span', 'trail-number', String(i + 1)));
      li.setAttribute('aria-label', `Stop ${i + 1}: ${this.find(s.find)}${found ? ', found' : ''}${out && i === now.stop ? ', your friends are on the way there' : ''}`);
      return li;
    });
    const route = el('ol', 'trail-route', ...stops);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('viewBox', '0 0 332 270');
    line.setAttribute('preserveAspectRatio', 'none');
    line.setAttribute('aria-hidden', 'true');
    line.innerHTML = '<path d="M41 62H291C345 62 345 152 291 152H41C-12 152 -12 242 41 242H291" fill="none" stroke="#bc925e" stroke-width="4" stroke-dasharray="6 8" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
    // The next three worth walking for.
    const pieces = def.stops.flatMap((s, i) => {
      const f = s.find;
      if (this.trails.found(i) || !('piece' in f || 'seed' in f)) return [];
      return [el('div', 'trail-ahead', el('span', 'trail-ahead-picture', this.prize(f, 'piece' in f ? 42 : 34)), el('span', '', 'piece' in f ? `${i + 1} · ${this.piece(f.piece)}` : `${i + 1} · ${this.c.seedNote}`))];
    }).slice(0, 3);
    const { bite, kid, seed, foods } = def.rules.again;
    const share = (label: string, n: number, of: number, picture: HTMLElement) => {
      const rail = el('span', 'trail-rail', el('i', ''));
      (rail.firstElementChild as HTMLElement).style.width = `${(100 * (n % of)) / of}%`;
      const row = el('div', 'trail-share', picture, el('span', '', label), rail);
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', `${label}: ${n % of} of ${of}`);
      return row;
    };
    const seedStop = def.stops.findIndex((s) => 'seed' in s.find);
    // What the next stops bring (D-138): shown from the first stop that is done again.
    const again =
      now.again > 0
        ? [
            el('h3', 'trail-heading', this.c.repeat!),
            el('p', 'trail-every', this.c.everyStop!),
            share(this.c.nextBite!, now.again, bite, this.prize({ food: foods[Math.floor(now.again / bite) % foods.length]! }, 26)),
            share(this.c.nextKid!, now.again, kid, icon('icon_kids', '', 'ui-icon-28')),
            ...(now.done > seedStop ? [share(this.c.nextSeed!, now.lucky, seed, this.prize({ seed: true }, 26))] : []),
          ]
        : [];
    if (now.walked > 0) again.push(share(this.c.closer!, now.walked, def.rules.closer, icon('icon_heart_full', '', 'ui-icon-28')));
    return [
      el('div', 'trail-top', el('p', '', out ? fill(this.c.walking!, { stop: now.stop + 1 }) : this.c.route!), bag),
      el('div', 'trail-map', route),
      ...pieces,
      ...(now.seeds > 0 ? [el('div', 'trail-ahead is-seed', el('span', 'trail-ahead-picture', this.prize({ seed: true }, 34)), el('span', '', this.c.nextPlot!))] : []),
      ...again,
      el('div', 'trail-who', el('h3', 'trail-heading', out ? this.c.out! : this.c.coming!), out ? el('div', 'trail-lineup', ...now.team.map((k) => this.face(k, 66))) : el('p', '', this.c.chooseNote!)),
    ].map((n, i) => {
      if (i === 1) n.prepend(line);
      return n;
    });
  }

  // --- who comes -----------------------------------------------------------------------

  private toLane(launcher: HTMLElement | null): { label: string; run: () => void } {
    return { label: this.deps.words.name, run: () => this.deps.reopen(launcher) };
  }

  /** Choosing four, as it was left; from the start, those who walk now. */
  choose(launcher: HTMLElement | null, fresh = true): void {
    const { deps, trails } = this;
    const { words } = deps;
    const known = trails.known;
    if (fresh) [this.team, this.pair] = [trails.now.team.filter((k) => known.includes(k)), trails.now.pair];
    this.focus ??= this.team[0] ?? known[0] ?? null;
    deps.sheets.asPage(this.toLane(launcher));
    const sheet = deps.sheets.open({ key: 'trailteam', title: this.c.four!, requestedHeight: 820 }, launcher);
    const count = el('span', '');
    const moves = this.button(this.c.moves!, 'ui-link', () => this.moves(launcher));
    const about = el('div', 'trail-about');
    about.setAttribute('aria-live', 'polite');
    const order = el('div', 'trail-order');
    const tiles = known.map((k) => {
      const f = words.friends[k]!;
      const hearts = trails.hearts(k);
      const heart = el('span', 'trail-hearts', icon('icon_heart_full', '', ''), String(hearts));
      heart.setAttribute('aria-label', hearts === 1 ? '1 heart' : `${hearts} hearts`);
      const b = el('button', 'trail-tile', heart, icon('icon_check', '', 'trail-check'), this.face(k, 53), el('span', 'trail-name', this.kid(k)), el('small', '', f.trick));
      b.type = 'button';
      b.dataset.kid = k;
      b.addEventListener('click', () => {
        this.focus = k;
        if (this.team.includes(k)) this.team = this.team.filter((x) => x !== k);
        else if (this.team.length < 4) this.team = [...this.team, k];
        else full = true;
        draw();
        full = false;
      });
      return b;
    });
    let full = false;
    const go = this.button('', 'sheet-action ui-primary', () => {
      deps.scene.command({ type: 'trail', act: 'walk', team: this.team, pair: this.pair });
      deps.watch();
    });
    const draw = () => {
      const { team } = this;
      count.textContent = `${fill(this.c.picked!, { count: team.length })} · ${this.c.hearts}`;
      for (const t of tiles) {
        const on = team.includes(t.dataset.kid!);
        t.classList.toggle('is-chosen', on);
        t.classList.toggle('is-focus', t.dataset.kid === this.focus);
        t.setAttribute('aria-pressed', String(on));
      }
      const f = this.focus ? words.friends[this.focus] : undefined;
      about.replaceChildren(...(f ? [icon(`icon_trick_${this.focus}`, '', 'trail-trick'), el('p', '', el('strong', '', f.trick), full ? this.c.full! : f.line)] : []));
      order.replaceChildren(el('span', '', this.c.back!), ...[0, 1, 2, 3].map((i) => (team[i] ? this.face(team[i], 46) : el('span', 'trail-missing', '?'))), el('span', '', this.c.front!));
      const left = 4 - team.length;
      go.disabled = left > 0 || deps.readOnly();
      go.textContent = left > 0 ? [this.c.pickOne, this.c.pickTwo, this.c.pickThree, this.c.pickFour][left - 1]! : this.c.walk!;
      const pairs = trails.pairs(team);
      if (!pairs.some((p) => p.result === this.pair)) this.pair = pairs[0]?.result ?? null;
    };
    sheet.body.append(el('div', 'trail-top', count, moves), el('div', 'trail-roster', ...tiles), about, order);
    sheet.footer.append(go);
    this.onSteps = null;
    draw();
    sheet.scrollTo(0);
  }

  /** Which two move together. */
  private moves(launcher: HTMLElement | null): void {
    const { deps, trails } = this;
    const pairs = trails.pairs(this.team);
    deps.sheets.asPage({ label: this.c.four!, run: () => this.choose(launcher, false) });
    const sheet = deps.sheets.open({ key: 'trailpair', title: this.c.moves!, requestedHeight: 820 }, launcher);
    const back = () => this.choose(launcher, false);
    if (!pairs.length) {
      sheet.body.append(el('p', 'trail-none', el('strong', '', this.c.noMove!), this.c.stillWalk!));
      sheet.footer.append(this.button(this.c.four!, 'sheet-action ui-primary', back));
      return;
    }
    const use = this.button('', 'sheet-action ui-primary', back);
    const rows = pairs.map((p) => {
      const move = trails.def.moves[p.result]!;
      const b = el('button', 'trail-pair', this.face(p.who[0], 48), el('span', 'trail-plus', '+'), this.face(p.who[1], 48), el('span', 'trail-pair-name', el('strong', '', this.kid(p.result)), el('small', '', deps.words.pairs[move])), this.face(p.result, 57), icon('icon_check', '', 'trail-check'));
      b.type = 'button';
      b.setAttribute('aria-label', `${this.kid(p.who[0])} and ${this.kid(p.who[1])}: ${this.kid(p.result)}, ${deps.words.pairs[move]}`);
      b.addEventListener('click', () => {
        this.pair = p.result;
        draw();
      });
      return b;
    });
    const draw = () => {
      rows.forEach((r, i) => {
        r.classList.toggle('is-chosen', pairs[i]!.result === this.pair);
        r.setAttribute('aria-pressed', String(pairs[i]!.result === this.pair));
      });
      use.textContent = fill(this.c.use!, { move: this.kid(this.pair ?? pairs[0]!.result) });
    };
    sheet.body.append(el('p', '', this.c.pair!), el('div', 'trail-pairs', ...rows), el('p', 'trail-hint', this.c.known!));
    sheet.footer.append(use);
    draw();
  }

  // --- the bag -------------------------------------------------------------------------

  /** What waits in the bag; `from` the lane's page, or over the lane as it is watched. */
  bag(launcher: HTMLElement | null, from: 'page' | 'watch'): void {
    const { deps } = this;
    if (from === 'page') deps.sheets.asPage(this.toLane(launcher));
    let shown = '';
    /** `stay`: a kid had to stay in the bag, as the garden is full now. */
    let home: { bag: Bag; clues: number; stay: boolean } | null = null;
    /** Nothing could be taken: only kids wait, and there is no room for one. */
    let full = false;
    const update = () => {
      const bag = home?.bag ?? this.trails.now.bag;
      const { game } = deps.scene;
      const room = Math.max(0, game.capacity - game.state.world.kids.length);
      const key = JSON.stringify([bag, !!home, Math.min(room, bag.kids.length), full]);
      if (key === shown) return;
      const focused = sheet.footer.contains(document.activeElement);
      shown = key;
      const rows = this.haul(bag, home?.clues ?? bag.clues, (i) => (home ? this.c.garden! : i < room ? this.c.kidNote! : this.c.kidFull!));
      sheet.body.replaceChildren(
        el('div', 'trail-origin', icon('icon_trails', '', 'trail-pack'), el('h3', 'trail-heading', home ? this.c.home! : rows.length ? this.c.from! : this.c.emptyBag!)),
        ...(rows.length ? [el('div', 'trail-haul', ...rows)] : [el('p', '', this.trails.now.team.length ? this.c.stillWalking! : this.c.chooseNote!)]),
      );
      const clue = home && home.clues > 0;
      sheet.footer.replaceChildren(
        ...(home
          ? [el('p', 'trail-done', ...(home.stay ? [this.c.fullGarden!] : [icon('icon_check', '', ''), this.c.bagHome!])), ...(clue ? [this.button(this.c.clueNote!.replace(/\.$/, ''), 'sheet-action ui-primary', () => deps.openClues(launcher))] : [])]
          : rows.length
            ? [...(full && !room ? [el('p', 'trail-done', this.c.fullGarden!)] : []), take]
            : []),
      );
      if (focused) sheet.footer.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    };
    const take = this.button(this.c.take!, 'sheet-action ui-primary', () => deps.scene.command({ type: 'trail', act: 'take' }), deps.readOnly());
    take.dataset.cue = 'success';
    const sheet = deps.sheets.open({ key: 'trailbag', title: this.c.trailBag!, requestedHeight: 820, update }, launcher);
    this.onSteps = (events) => {
      if (deps.sheets.openKey !== 'trailbag') return void (this.onSteps = null);
      for (const e of events)
        if (e.type === 'bagTaken') {
          home = { bag: structuredClone(e.bag), clues: e.clues.length, stay: this.trails.now.bag.kids.length > 0 };
          update();
        } else if (e.type === 'rejected' && e.command === 'trail' && e.reason === 'full') {
          full = true;
          update();
        }
    };
    update();
    sheet.scrollTo(0);
  }

  private haul(bag: Bag, clues: number, kidNote: (nth: number) => string): HTMLElement[] {
    const row = (f: Find, title: string, note: string) => el('div', 'trail-row', el('span', 'trail-row-picture', this.prize(f, 46)), el('p', '', el('strong', '', title), note));
    const c = this.c;
    return [
      ...bag.kids.map((k, i) => row({ kid: k }, fill(c.kid!, { kid: this.kidName(k) }), kidNote(i))),
      ...bag.pieces.map((p) => row({ piece: p }, this.piece(p), c.stored!)),
      ...(bag.seeds ? [row({ seed: true }, bag.seeds > 1 ? `${formatExact(bag.seeds)} lucky seeds` : c.seed!, c.seedChance!)] : []),
      ...(clues ? [row({ clue: true }, clues > 1 ? `${clues} clues` : c.clue!, c.clueNote!)] : []),
      ...Object.entries(bag.food).filter(([, n]) => n > 0).map(([food, n]) => row({ food }, n === 1 ? fill(c.bite!, { food: this.food(food).toLowerCase() }) : fill(c.bites!, { count: formatExact(n), food: this.food(food).toLowerCase() }), c.pantry!)),
      ...(bag.materials ? [row({ materials: bag.materials }, bag.materials === 1 ? c.material! : fill(c.materials!, { count: formatExact(bag.materials) }), c.garden!)] : []),
    ];
  }
}
