import { kidRig, placeName, type TrailWords } from '../content/artData';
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

// The trails in the Notebook (D-137, D-139; Astra's design): which there are, what waits along each, who
// walks it and what two of them do together, and the bag of each. Watching it is `trailWatch.ts`.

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

export const TRAIL_PAGES: ReadonlySet<string> = new Set(['trails', 'trailplace', 'trailteam', 'trailpair', 'trailbag']);

export class TrailPages {
  /** Who is chosen, from the back to the front, before they walk, and for which trail. */
  private team: KidId[] = [];
  private draft = '';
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
    const { unseen } = this;
    if (unseen) return this.own('open', unseen);
    if (!now.team.length) return placeName(now.where);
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

  // --- which trail (D-139) ---------------------------------------------------------------

  /** A line of its own for a trail: "Finish Bramble Lane to open this trail." */
  private own(what: 'lock' | 'open', where: string): string {
    const first = where.split('_')[0]!;
    return this.c[`${what}${first[0]!.toUpperCase()}${first.slice(1)}`] ?? '';
  }

  /** What opens once a trail has been walked to its end, in a few words. */
  opens(where: string): string {
    const next = this.trails.all.find((t) => t.after === where);
    return next ? this.own('open', next.id) : '';
  }

  /** A trail that is open and was never walked. */
  private get unseen(): string | null {
    const { trails } = this;
    return trails.all.find((t) => t.after && trails.unlocked(t.id) && t.id !== trails.now.where && !trails.now.rest[t.id])?.id ?? null;
  }

  private banner(where: string, className: string): HTMLElement {
    return icon(`banner_${where}`, '', className);
  }

  /** "5 finds", as many as the bag has rows. */
  private finds(bag: Bag): string {
    // Each bite and each Material is one (Astra's words). No row is made for it: it is asked every frame.
    const n = bag.specials.length + bag.kids.length + bag.pieces.length + bag.seeds + bag.clues + bag.materials + Object.values(bag.food).reduce((sum, k) => sum + k, 0);
    return n === 0 ? this.c.bagEmpty! : n === 1 ? this.c.oneFind! : fill(this.c.finds!, { count: n });
  }

  /** How a trail stands, on its card. */
  private standing(where: string): string {
    const { trails, c } = this;
    if (!trails.unlocked(where)) return this.own('lock', where);
    const { stop, done, bag } = trails.record(where);
    const out = trails.now.where === where && trails.now.team.length > 0;
    const { length } = trails.of(where).stops;
    const first = out ? `${c.onTrail} · ${fill(c.progress!, { stop: stop + 1 })}` : done >= length ? c.allDone! : stop > 0 ? fill(c.backTo!, { stop: stop + 1 }) : c.start!;
    return bagEmpty(bag) && !out && done < length ? first : `${first} · ${this.finds(bag)}`;
  }

  /** All the trails, and who is out on which. */
  open(launcher: HTMLElement | null, scrollTop = 0): void {
    let shown = '';
    const update = () => {
      const { all, now } = this.trails;
      const key = JSON.stringify([now.team, now.where, now.next, this.deps.readOnly(), all.map((t) => this.standing(t.id))]);
      if (key === shown) return;
      const lost = shown !== '' ? this.focused(sheet.body) : undefined;
      const first = shown === '';
      const at = this.deps.sheets.snapshot()?.scrollTop ?? 0;
      shown = key;
      const out = now.team.length > 0;
      const cards = all.map((t) => {
        const open = this.trails.unlocked(t.id);
        const card = el(open ? 'button' : 'div', `trail-card${out && t.id === now.where ? ' is-out' : ''}${open ? '' : ' is-shut'}`);
        card.append(this.banner(t.id, 'trail-banner'), el('span', 'trail-card-words', el('span', '', el('strong', '', placeName(t.id)), this.standing(t.id)), icon(open ? 'icon_next' : 'icon_lock', '', '')));
        card.dataset.part = t.id;
        if (card instanceof HTMLButtonElement) {
          card.type = 'button';
          card.addEventListener('click', () => this.place(launcher, t.id));
        }
        return card;
      });
      sheet.body.replaceChildren(
        el('p', 'trail-one', this.c.oneTeam!),
        el('div', 'trail-cards', ...cards),
        el('div', 'trail-who', el('h3', 'trail-heading', out ? fill(this.c.outAt!, { place: placeName(now.where) }) : this.c.coming!), out ? this.lineup(now.team, 56) : el('p', '', this.c.chooseNote!)),
      );
      sheet.footer.replaceChildren(
        ...(out && !bagEmpty(now.bag) ? [this.button(this.c.open!, 'ui-link trail-change', () => this.bag(launcher, 'page', now.where))] : []),
        out ? this.button(this.c.watch!, 'sheet-action ui-primary', () => this.deps.watch()) : this.button(this.c.choose!, 'sheet-action ui-primary', () => this.choose(launcher, now.where), this.deps.readOnly()),
      );
      if (!first) sheet.scrollTo(at);
      if (lost) sheet.body.querySelector<HTMLElement>(`[data-part="${lost}"]`)?.focus({ preventScroll: true });
    };
    const sheet = this.deps.sheets.open({ key: 'trails', title: this.c.trails!, requestedHeight: 820, update }, launcher);
    sheet.footer.classList.add('trail-footer');
    this.onSteps = null;
    update();
    sheet.scrollTo(scrollTop);
  }

  private focused(body: HTMLElement): string | undefined {
    return body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.part : undefined;
  }

  private lineup(team: readonly KidId[], size = 66): HTMLElement {
    return el('div', 'trail-lineup', ...team.map((k) => this.face(k, size)));
  }

  // --- one trail -------------------------------------------------------------------------

  /** Who would go to a trail nobody is on: who was asked for, else who was picked for it, else those who are out. */
  private going(where: string): KidId[] {
    const { now, known } = this.trails;
    if (now.next?.where === where) return now.next.team;
    const picked = this.draft === where && this.team.length === 4 ? this.team : now.team;
    return picked.every((k) => known.includes(k)) ? [...picked] : [];
  }

  place(launcher: HTMLElement | null, where = this.trails.now.where): void {
    const { deps, c } = this;
    let shown = '';
    const update = () => {
      const { now } = this.trails;
      const { stop, done, again, lucky, bag } = this.trails.record(where);
      const key = JSON.stringify([now.team, now.where, now.next, now.leg === 'fight', this.going(where), stop, done, again, lucky, now.walked, bag, now.seeds, deps.readOnly()]);
      if (key === shown) return;
      const lost = shown !== '' ? this.focused(sheet.body) : undefined;
      const [first, foot] = [shown === '', sheet.footer.contains(document.activeElement)];
      const at = deps.sheets.snapshot()?.scrollTop ?? 0;
      shown = key;
      const [here, out] = [now.where === where, now.team.length > 0];
      const going = here ? now.team : this.going(where);
      const waiting = now.next?.where === where;
      const name = placeName(where);
      const bagHeld = sheet.actions.contains(document.activeElement);
      sheet.actions.replaceChildren(this.bagButton(launcher, where));
      if (bagHeld) sheet.actions.querySelector<HTMLElement>('button')!.focus({ preventScroll: true });
      sheet.body.replaceChildren(...this.lane(where));
      const footer = !out
        ? [this.button(c.choose!, 'sheet-action ui-primary', () => this.choose(launcher, where), deps.readOnly())]
        : here
          ? [this.button(c.change!, 'ui-link trail-change', () => this.choose(launcher, where), deps.readOnly()), this.button(c.watch!, 'sheet-action ui-primary', () => deps.watch())]
          : waiting
            ? [this.button(c.undo!, 'ui-link trail-change', () => deps.scene.command({ type: 'trail', act: 'stay' }), deps.readOnly()), this.button(c.watch!, 'sheet-action ui-primary', () => deps.watch())]
            : [
                this.button(c.pick!, 'ui-link trail-change', () => this.choose(launcher, where), deps.readOnly()),
                this.button(fill(c.switchTo!, { place: name }), 'sheet-action ui-primary', () => deps.scene.command({ type: 'trail', act: 'walk', team: going, pair: this.draft === where ? this.pair : now.pair, where }), deps.readOnly() || going.length < 4),
              ];
      sheet.footer.replaceChildren(...footer);
      if (!first) sheet.scrollTo(at);
      if (lost) sheet.body.querySelector<HTMLElement>(`[data-part="${lost}"]`)?.focus({ preventScroll: true });
      else if (foot && !first) sheet.footer.querySelector<HTMLElement>('.sheet-action')?.focus({ preventScroll: true });
    };
    deps.sheets.asPage({ label: c.trails!, run: () => deps.reopen(launcher) });
    const sheet = deps.sheets.open({ key: 'trailplace', title: placeName(where), requestedHeight: 820, update }, launcher);
    sheet.footer.classList.add('trail-footer');
    this.onSteps = null;
    update();
    sheet.scrollTo(0);
  }

  private lane(where: string): HTMLElement[] {
    const { now } = this.trails;
    const def = this.trails.of(where);
    const words = this.deps.words.places?.[where];
    const record = this.trails.record(where);
    const here = now.where === where;
    const out = now.team.length > 0;
    // Where they are, or would go on.
    const marked = here ? out : record.stop > 0;
    const stops = def.stops.map((s, i) => {
      const found = this.trails.found(i, where);
      const li = el('li', `trail-stop${i < record.done ? ' is-done' : ''}${found ? ' is-found' : ''}${marked && i === record.stop ? ' is-here' : ''}`, el('span', 'trail-gift', this.prize(s.find, 'piece' in s.find ? 37 : 'special' in s.find ? 40 : 32)), el('span', 'trail-number', String(i + 1)));
      li.setAttribute('aria-label', `Stop ${i + 1}: ${this.find(s.find)}${found ? ', found' : ''}${marked && i === record.stop ? (here ? ', your friends are on the way there' : ', next') : ''}`);
      return li;
    });
    const route = el('ol', 'trail-route', ...stops);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('viewBox', '0 0 332 270');
    line.setAttribute('preserveAspectRatio', 'none');
    line.setAttribute('aria-hidden', 'true');
    line.innerHTML = '<path d="M41 62H291C345 62 345 152 291 152H41C-12 152 -12 242 41 242H291" fill="none" stroke="#bc925e" stroke-width="4" stroke-dasharray="6 8" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
    // The friend found nowhere else, or the next three worth walking for.
    const only = def.stops.flatMap((s, i) => {
      if (!('special' in s.find) || this.trails.found(i, where)) return [];
      const { special } = s.find;
      return [el('div', 'trail-only', this.prize(s.find, 68), el('p', '', el('strong', '', `${i + 1} · ${this.kidName(special)}`), fill(this.c.onlyAt!, { place: placeName(where) }), el('br', ''), this.about(special)))];
    });
    const pieces = only.length
      ? only
      : def.stops
          .flatMap((s, i) => {
            const f = s.find;
            if (this.trails.found(i, where) || !('piece' in f || 'seed' in f)) return [];
            return [el('div', 'trail-ahead', el('span', 'trail-ahead-picture', this.prize(f, 'piece' in f ? 42 : 34)), el('span', '', 'piece' in f ? `${i + 1} · ${this.piece(f.piece)}` : `${i + 1} · ${this.c.seedNote}`))];
          })
          .slice(0, 3);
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
      record.again > 0
        ? [
            el('h3', 'trail-heading', this.c.repeat!),
            el('p', 'trail-every', this.c.everyStop!),
            share(this.c.nextBite!, record.again, bite, this.prize({ food: foods[Math.floor(record.again / bite) % foods.length]! }, 26)),
            share(this.c.nextKid!, record.again, kid, icon('icon_kids', '', 'ui-icon-28')),
            ...(record.done > seedStop ? [share(this.c.nextSeed!, record.lucky, seed, this.prize({ seed: true }, 26))] : []),
          ]
        : [];
    if (here && now.walked > 0) again.push(share(this.c.closer!, now.walked, def.rules.closer, icon('icon_heart_full', '', 'ui-icon-28')));
    const map = el('div', 'trail-map', route);
    map.prepend(line);
    return [
      el('p', 'trail-text', words?.about ?? this.c.route!),
      this.banner(where, 'trail-place-banner'),
      ...(words?.twist ? [el('div', 'trail-twist', icon(`icon_twist_${where}`), el('p', '', words.twist))] : []),
      map,
      ...pieces,
      ...(now.seeds > 0 ? [el('div', 'trail-ahead is-seed', el('span', 'trail-ahead-picture', this.prize({ seed: true }, 34)), el('span', '', this.c.nextPlot!))] : []),
      ...again,
      this.who(where),
    ];
  }

  /** A trail's bag, beside its name. */
  private bagButton(launcher: HTMLElement | null, where: string): HTMLButtonElement {
    const { bag } = this.trails.record(where);
    const full = !bagEmpty(bag);
    const b = el('button', `trail-bag${full ? ' is-full' : ''}`, icon('icon_trails', '', ''), el('span', '', full ? this.finds(bag) : this.c.empty!));
    b.type = 'button';
    b.setAttribute('aria-label', full ? `${this.c.open}, ${this.finds(bag)}` : this.c.bagEmpty!);
    b.addEventListener('click', () => this.bag(launcher, 'page', where));
    return b;
  }

  /** Who walks here, or would. */
  private who(where: string): HTMLElement {
    const { now } = this.trails;
    const { c } = this;
    const heading = (text: string) => el('h3', 'trail-heading', text);
    if (!now.team.length) return el('div', 'trail-who', heading(c.coming!), el('p', '', c.chooseNote!));
    if (now.where === where) {
      const off = now.next ? [el('p', 'trail-off', fill(c.queued!, { place: placeName(now.next.where) }))] : [];
      return el('div', 'trail-who', heading(fill(c.outStop!, { stop: now.stop + 1 })), ...off, this.lineup(now.team, 56));
    }
    const line = now.next?.where === where ? fill(c.queued!, { place: placeName(where) }) : now.leg === 'fight' ? fill(c.when!, { place: placeName(now.where) }) : c.switchNow!;
    return el('div', 'trail-who', heading(fill(c.nextAt!, { destination: placeName(where) })), el('p', '', line), this.lineup(this.going(where), 52));
  }

  /** A line about a kid who lives on a trail. */
  about(kid: KidId): string {
    return this.c[`${kid.split('_')[0]}Line`] ?? '';
  }

  // --- who comes -----------------------------------------------------------------------

  private toLane(launcher: HTMLElement | null, where: string): { label: string; run: () => void } {
    return { label: placeName(where), run: () => this.place(launcher, where) };
  }

  /** Choosing four for a trail, as it was left; from the start, those who walk now or were chosen for it. */
  choose(launcher: HTMLElement | null, where = this.trails.now.where, fresh = true): void {
    const { deps, trails } = this;
    const { words } = deps;
    const known = trails.known;
    if (fresh && !(this.draft === where && where !== trails.now.where)) [this.team, this.pair] = [trails.now.team.filter((k) => known.includes(k)), trails.now.pair];
    this.draft = where;
    // Others are out elsewhere: these are only picked, and sent from the trail's own page.
    const later = where !== trails.now.where && trails.now.team.length > 0;
    this.focus ??= this.team[0] ?? known[0] ?? null;
    deps.sheets.asPage(this.toLane(launcher, where));
    const sheet = deps.sheets.open({ key: 'trailteam', title: this.c.four!, requestedHeight: 820 }, launcher);
    const count = el('span', '');
    const moves = this.button(this.c.moves!, 'ui-link', () => this.moves(launcher, where));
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
      if (later) return this.place(launcher, where);
      deps.scene.command({ type: 'trail', act: 'walk', team: this.team, pair: this.pair, where });
      deps.watch();
    });
    const chargeOf = (k: KidId) => {
      const seconds = trails.set.friends[k]!.charge;
      const took = el('span', 'trail-took', `${seconds} s`);
      took.setAttribute('aria-label', `${this.c.chargeTime}: ${seconds} seconds`);
      return took;
    };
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
      about.replaceChildren(...(f ? [icon(`icon_trick_${this.focus}`, '', 'trail-trick'), el('p', '', el('strong', '', f.trick), full ? this.c.full! : f.line), chargeOf(this.focus!)] : []));
      order.replaceChildren(el('span', '', this.c.back!), ...[0, 1, 2, 3].map((i) => (team[i] ? this.face(team[i], 46) : el('span', 'trail-missing', '?'))), el('span', '', this.c.front!));
      const left = 4 - team.length;
      go.disabled = left > 0 || deps.readOnly();
      go.textContent = left > 0 ? [this.c.pickOne, this.c.pickTwo, this.c.pickThree, this.c.pickFour][left - 1]! : later ? this.c.useFour! : this.c.walk!;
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
  private moves(launcher: HTMLElement | null, where: string): void {
    const { deps, trails } = this;
    const pairs = trails.pairs(this.team);
    deps.sheets.asPage({ label: this.c.four!, run: () => this.choose(launcher, where, false) });
    const sheet = deps.sheets.open({ key: 'trailpair', title: this.c.moves!, requestedHeight: 820 }, launcher);
    const back = () => this.choose(launcher, where, false);
    if (!pairs.length) {
      sheet.body.append(el('p', 'trail-none', el('strong', '', this.c.noMove!), this.c.stillWalk!));
      sheet.footer.append(this.button(this.c.four!, 'sheet-action ui-primary', back));
      return;
    }
    const use = this.button('', 'sheet-action ui-primary', back);
    const rows = pairs.map((p) => {
      const move = trails.set.moves[p.result]!;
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
  bag(launcher: HTMLElement | null, from: 'page' | 'watch', where = this.trails.now.where): void {
    const { deps } = this;
    if (from === 'page') deps.sheets.asPage(this.toLane(launcher, where));
    let shown = '';
    /** `stay`: a kid had to stay in the bag, as the garden is full now. */
    let home: { bag: Bag; clues: number; stay: boolean } | null = null;
    /** Nothing could be taken: only kids wait, and there is no room for one. */
    let full = false;
    const update = () => {
      const bag = home?.bag ?? this.trails.record(where).bag;
      const { game } = deps.scene;
      const room = Math.max(0, game.capacity - game.state.world.kids.length);
      const key = JSON.stringify([bag, !!home, Math.min(room, bag.kids.length + bag.specials.length), full]);
      if (key === shown) return;
      const focused = sheet.footer.contains(document.activeElement);
      shown = key;
      const rows = this.haul(bag, home?.clues ?? bag.clues, (i) => (home ? this.c.garden! : i < room ? this.c.kidNote! : this.c.kidFull!));
      sheet.body.replaceChildren(
        el('div', 'trail-origin', icon('icon_trails', '', 'trail-pack'), el('h3', 'trail-heading', home ? this.c.home! : rows.length ? fill(this.c.fromPlace!, { place: placeName(where) }) : this.c.emptyBag!)),
        ...(rows.length ? [el('div', 'trail-haul', ...rows)] : [el('p', '', this.trails.now.team.length && this.trails.now.where === where ? this.c.stillWalking! : this.c.chooseNote!)]),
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
    const take = this.button(this.c.take!, 'sheet-action ui-primary', () => deps.scene.command({ type: 'trail', act: 'take', where }), deps.readOnly());
    take.dataset.cue = 'success';
    const sheet = deps.sheets.open({ key: 'trailbag', title: this.c.trailBag!, requestedHeight: 820, update }, launcher);
    this.onSteps = (events) => {
      if (deps.sheets.openKey !== 'trailbag') return void (this.onSteps = null);
      for (const e of events)
        if (e.type === 'bagTaken' && e.where === where) {
          home = { bag: structuredClone(e.bag), clues: e.clues.length, stay: this.trails.record(where).bag.kids.length + this.trails.record(where).bag.specials.length > 0 };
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
      ...bag.specials.map((k, i) => row({ special: k }, this.kidName(k), kidNote(i))),
      ...bag.kids.map((k, i) => row({ kid: k }, fill(c.kid!, { kid: this.kidName(k) }), kidNote(bag.specials.length + i))),
      ...bag.pieces.map((p) => row({ piece: p }, this.piece(p), c.stored!)),
      ...(bag.seeds ? [row({ seed: true }, bag.seeds > 1 ? `${formatExact(bag.seeds)} lucky seeds` : c.seed!, c.seedChance!)] : []),
      ...(clues ? [row({ clue: true }, clues > 1 ? `${clues} clues` : c.clue!, c.clueNote!)] : []),
      ...Object.entries(bag.food).filter(([, n]) => n > 0).map(([food, n]) => row({ food }, n === 1 ? fill(c.bite!, { food: this.food(food).toLowerCase() }) : fill(c.bites!, { count: formatExact(n), food: this.food(food).toLowerCase() }), c.pantry!)),
      ...(bag.materials ? [row({ materials: bag.materials }, bag.materials === 1 ? c.material! : fill(c.materials!, { count: formatExact(bag.materials) }), c.garden!)] : []),
    ];
  }
}
