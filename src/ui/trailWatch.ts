import { placeName, type TrailWords } from '../content/artData';
import type { MapScene } from '../render/scene';
import type { GameEvent } from '../sim/game';
import type { TrailEvent, Trails } from '../trail/trails';
import { el, icon } from './dom';
import type { Sheets } from './sheet';
import type { TrailPages } from './trailPages';
import { adviceLine, coming, fill, saidOf, together, warningLine, type Names } from './trailWords';

// Watching the friends on the trail (D-137; Astra's design): the lane is drawn by `trailView.ts`; this is
// what stands over it. Four big buttons are the whole of the player's part. Leaving it changes nothing:
// the friends go on by themselves.

export interface WatchDeps {
  scene: MapScene;
  sheets: Sheets;
  words: TrailWords;
  pages: TrailPages;
  /** Back to the lane's page. */
  leave: () => void;
  change: () => void;
  readOnly: () => boolean;
  changed: () => void;
}

const CUE_MS = 1500;
const LINE_MS = 2300;
/** A press this long before the trick is ready still counts: it goes off as soon as it can. */
const EARLY_MS = 700;

interface Trick {
  node: HTMLButtonElement;
  fill: HTMLElement;
  state: HTMLElement;
  shown: string;
  /** Until when a press waits for the trick to be ready. */
  wanted: number;
}

export class TrailWatch {
  readonly root = el('section', 'trail-watch');
  private readonly place = el('span', '');
  private readonly progress = el('small', '');
  private readonly cue = el('p', 'trail-cue is-empty');
  private readonly cueText = el('span', '');
  private readonly fuse = el('i', '');
  private readonly line = el('p', 'trail-line is-empty');
  private readonly dock = el('div', 'trail-dock');
  private readonly row = el('div', 'trail-tricks');
  private readonly pairNote = el('p', 'trail-pair-note');
  private readonly receipt = el('div', 'trail-receipt');
  private readonly said = el('p', 'visually-hidden');
  private readonly bagButton: HTMLButtonElement;
  private tricks: Trick[] = [];
  private team = '';
  private shown = { cue: '', line: '', told: '', warn: false, pair: '', progress: '' };
  private spoken: { cue: string; until: number; line: string; lineUntil: number } = { cue: '', until: 0, line: '', lineUntil: 0 };
  /** What the receipt is about; the player may put it away. */
  private paper = '';
  private paperOf = 0;
  private advised: { battle: unknown; tick: number; line: string } = { battle: null, tick: -1, line: '' };
  private met = false;
  private room = '';

  constructor(private readonly deps: WatchDeps) {
    const c = deps.words.captions;
    this.root.hidden = true;
    this.root.tabIndex = -1;
    const tile = (glyph: string, label: string, run: () => void) => {
      const b = el('button', 'trail-tile-button', icon(glyph, '', ''), el('span', '', label));
      b.type = 'button';
      b.addEventListener('click', run);
      return b;
    };
    this.bagButton = tile('icon_trails', c.bag!, () => deps.pages.bag(this.bagButton, 'watch'));
    this.cue.append(el('b', 'trail-bang', '!'), this.cueText, el('b', 'trail-fuse', this.fuse));
    this.dock.append(this.row, this.pairNote);
    this.said.setAttribute('aria-live', 'polite');
    this.root.append(el('div', 'trail-bar', tile('icon_back', c.trail!, () => deps.leave()), el('p', 'trail-title', this.place, this.progress), this.bagButton), this.cue, this.line, this.dock, this.receipt, this.said);
    for (const e of ['pointerdown', 'pointerup', 'wheel']) this.root.addEventListener(e, (ev) => ev.stopPropagation());
    this.receipt.hidden = true;
  }

  private get trails(): Trails {
    return this.deps.scene.game.trails!;
  }

  private get names(): Names {
    return { words: this.deps.words, def: this.trails.def, kid: (k) => this.deps.pages.kid(k) };
  }

  get on(): boolean {
    return !this.root.hidden;
  }

  begin(): void {
    if (this.on || !this.deps.scene.trail) return;
    this.root.hidden = false;
    document.documentElement.dataset.trail = 'true';
    this.spoken = { cue: '', until: 0, line: '', lineUntil: 0 };
    [this.team, this.paper, this.room] = ['', '', ''];
    this.receipt.hidden = true;
    this.deps.scene.watchTrail(true);
    this.deps.changed();
    this.tick(performance.now());
    this.root.focus({ preventScroll: true });
  }

  end(): void {
    if (!this.on) return;
    this.root.hidden = true;
    delete document.documentElement.dataset.trail;
    this.deps.scene.watchTrail(false);
    this.deps.changed();
  }

  /** Android Back and Escape. */
  back(): boolean {
    if (!this.on) return false;
    this.deps.leave();
    return true;
  }

  private say(now: number, cue: string | undefined, line?: string, ms = CUE_MS): void {
    if (cue) [this.spoken.cue, this.spoken.until] = [cue, now + ms];
    if (line) [this.spoken.line, this.spoken.lineUntil] = [line, now + Math.max(ms, LINE_MS)];
    if (cue || line) this.said.textContent = [cue, line].filter(Boolean).join(' ');
  }

  /** The commands' answers and what happened out there. Returns those this has said. */
  onStep(events: readonly GameEvent[]): GameEvent[] {
    const mine = events.filter((e) => (e.type === 'rejected' && e.command === 'trail') || e.type === 'trail' || e.type === 'bagTaken');
    if (!this.on) return mine;
    const now = performance.now();
    const c = this.deps.words.captions;
    for (const e of events) {
      if (e.type !== 'trail') continue;
      const { battle } = this.trails;
      const fight = e.events.filter((x): x is Exclude<TrailEvent, { type: 'arrived' | 'stopDone' | 'napping' | 'moved on' }> => x.type !== 'arrived' && x.type !== 'stopDone' && x.type !== 'napping' && x.type !== 'moved on');
      if (battle && fight.length) {
        const { cue, line } = saidOf(this.names, battle, this.trails.now.team, fight);
        this.say(now, cue, line);
      }
      for (const x of e.events) {
        if (x.type === 'arrived') {
          const who = this.foes(x.stop);
          const again = x.stop < this.trails.now.done;
          const cue = fill(again ? c.friends! : this.trails.def.stops[x.stop]!.foes.length > 1 ? c.arrivals! : c.arrival!, { who });
          this.say(now, cue, this.met ? undefined : c.intro!, 1700);
          this.met = true;
          this.paper = '';
        } else if (x.type === 'stopDone') {
          this.spoken.until = this.spoken.lineUntil = 0;
          if (x.first && x.finds[0]) this.done(x.where, x.stop, x.finds[0]);
          else {
            // The best of it is said: a seed, or a kid, before the bite or Material.
            const find = x.finds.at(-1);
            this.say(now, fill(c.done!, { stop: x.stop + 1 }), !find ? undefined : 'kid' in find ? fill(c.foundKid!, { kid: this.deps.pages.kidName(find.kid) }) : fill(c.found!, { find: this.deps.pages.find(find) }));
          }
        } else if (x.type === 'napping') this.asleep(x.stop, x.next);
        else if (x.type === 'moved on') {
          // What the last trail came to stays to be read; a nap there is over.
          if (this.paper === 'nap') this.paper = '';
          this.say(now, placeName(x.where), this.deps.words.places?.[x.where]?.about, 2600);
        }
      }
    }
    return mine;
  }

  private foes(stop: number): string {
    return together(this.trails.def.stops[stop]!.foes.map(([k]) => this.deps.words.foes[k]!.name));
  }

  // --- what a stop came to ---------------------------------------------------------------

  private button(label: string, className: string, run: () => void): HTMLButtonElement {
    const b = el('button', `ui-button ${className}`, label);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  }

  private show(key: string, ...parts: HTMLElement[]): void {
    this.paper = key;
    this.receipt.replaceChildren(...parts);
    this.said.textContent = this.receipt.querySelector('.trail-receipt-words')?.textContent ?? '';
  }

  private done(where: string, stop: number, find: Parameters<TrailPages['find']>[0]): void {
    const { pages, words } = this.deps;
    const c = words.captions;
    const last = stop === this.trails.of(where).stops.length - 1;
    const open = () => pages.bag(this.bagButton, 'watch', where);
    const choices = el('div', 'trail-choices', this.button(c.keep!, 'ui-link', () => (this.paper = '')), this.button(c.open!, 'sheet-action ui-primary', open));
    // The trail that opens with this one's last stop (D-139).
    const opens = last ? pages.opens(where) : '';
    this.paperOf = stop;
    if ('special' in find) {
      const full = this.deps.scene.game.state.world.kids.length >= this.deps.scene.game.capacity;
      return this.show(
        'done',
        el('div', 'trail-win', pages.prize(find, 88), el('div', 'trail-receipt-words', el('h2', '', pages.kidName(find.special)), el('p', '', `${c.special} · ${c.onlyHere}`))),
        el('p', '', pages.about(find.special)),
        el('p', '', [full ? c.waitFriend! : c.takeFriend!, opens].filter(Boolean).join(' ')),
        choices,
      );
    }
    this.show(
      'done',
      el('div', 'trail-win', pages.prize(find, 63), el('div', 'trail-receipt-words', el('h2', '', fill(c.done!, { stop: stop + 1 })), el('p', '', fill(c.found!, { find: pages.find(find) })))),
      el('p', '', opens || (last ? c.round! : fill(c.onward!, { stop: stop + 2 }))),
      choices,
    );
  }

  private asleep(stop: number, next: number): void {
    const c = this.deps.words.captions;
    this.say(performance.now(), c.rest, undefined, 2900);
    this.show(
      'nap',
      el('div', 'trail-receipt-words', el('h2', '', c.nap!), el('p', '', next === stop ? fill(c.retry!, { stop: stop + 1 }) : c.again!)),
      el('div', 'trail-choices', this.button(c.change!, 'ui-link', () => this.deps.change()), this.button(c.tryNow!, 'sheet-action ui-primary', () => {
        this.deps.scene.command({ type: 'trail', act: 'again' });
        this.paper = '';
      })),
    );
  }

  // --- each frame --------------------------------------------------------------------------

  private build(): void {
    const { pages, words } = this.deps;
    const { team } = this.trails.now;
    this.tricks = team.map((kind, i) => {
      const f = words.friends[kind]!;
      const [bar, state] = [el('i', ''), el('span', 'trail-state')];
      const node = el('button', 'trail-trick-button', el('span', 'trail-token', pages.face(kind, 52), icon(`icon_trick_${kind}`, '', '')), el('span', 'trail-word', f.trick), el('span', 'trail-charge', bar), state);
      node.type = 'button';
      const trick: Trick = { node, fill: bar, state, shown: '', wanted: 0 };
      const press = () => {
        trick.wanted = performance.now() + EARLY_MS;
        this.use(trick, i);
      };
      // As the finger comes down, not when it has left again: a browser gives no click for two thumbs
      // at once or a finger that slides a little, and the trick then went off by itself 3 s later
      // (the owner's notes, D-138). A click of its own is the keyboard's, or a screen reader's.
      let touched = -Infinity;
      node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        touched = performance.now();
        press();
      });
      node.addEventListener('click', () => {
        if (performance.now() - touched > 1000) press();
      });
      node.addEventListener('contextmenu', (e) => e.preventDefault());
      return trick;
    });
    this.row.replaceChildren(...this.tricks.map((t) => t.node));
  }

  private use(t: Trick, i: number): void {
    if (this.deps.readOnly() || !this.trails.battle?.ready(i)) return;
    t.wanted = 0;
    this.deps.scene.command({ type: 'trail', act: 'trick', friend: i });
  }

  tick(now: number): void {
    if (!this.on) return;
    const { words, pages } = this.deps;
    const c = words.captions;
    const { now: trail, battle, def } = this.trails;
    const name = placeName(trail.where);
    if (this.place.textContent !== name) {
      this.place.textContent = name;
      this.root.setAttribute('aria-label', name);
    }
    if (trail.team.join() !== this.team) {
      this.team = trail.team.join();
      this.build();
    }
    this.tricks.forEach((t, i) => {
      const b = battle?.bodies[i];
      const asleep = trail.leg === 'nap' || (!!b && b.energy <= 0);
      const ready = !!battle?.ready(i);
      if (ready && now < t.wanted) this.use(t, i);
      const state = asleep ? 'asleep' : ready ? 'ready' : 'waiting';
      if (t.shown !== state) {
        t.shown = state;
        t.node.dataset.state = state;
        t.state.textContent = asleep ? c.asleep! : ready ? c.ready! : '';
        t.node.setAttribute('aria-disabled', String(!ready));
        t.node.setAttribute('aria-label', `${pages.kid(trail.team[i]!)}: ${words.friends[trail.team[i]!]!.trick}${ready ? ', ready' : asleep ? ', asleep' : ''}`);
      }
      t.fill.style.transform = `scaleX(${(battle ? battle.charged(i) : 0).toFixed(3)})`;
    });

    const next = battle && coming(battle);
    const warn = !!next;
    if (next) this.fuse.style.transform = `scaleX(${Math.min(1, 1 - next.left / next.tell).toFixed(3)})`;
    let cue = battle && warn ? warningLine(this.names, battle) : now < this.spoken.until ? this.spoken.cue : '';
    if (!cue && trail.leg === 'walk' && !this.paper) cue = `${c.next} · ${this.foes(trail.stop)}`;
    let line = now < this.spoken.lineUntil ? this.spoken.line : '';
    // Played out on a copy (`Battle.ahead`): once a tick of the fight, not once a frame.
    if (battle && warn) {
      if (this.advised.battle !== battle || this.advised.tick !== battle.ticks) this.advised = { battle, tick: battle.ticks, line: adviceLine(this.names, battle) };
      line = this.advised.line || line;
    }
    if (!line) line = trail.leg === 'walk' ? c.away! : this.tricks.some((t) => t.shown === 'ready') ? c.idle! : '';
    this.words(this.cue, this.cueText, 'cue', cue);
    this.words(this.line, this.line, 'line', line);
    if (this.shown.warn !== warn) {
      this.shown.warn = warn;
      this.cue.classList.toggle('is-warning', warn);
    }
    // Read out as each begins, also when one follows close on another.
    const told = warn ? cue : '';
    if (this.shown.told !== told) {
      this.shown.told = told;
      if (told) this.said.textContent = told;
    }
    const pair = this.trails.pairs(trail.team).find((p) => p.result === trail.pair);
    const note = pair ? (battle?.paired ? `${pages.kid(pair.result)} · ${c.used}` : `${pages.kid(pair.who[0])} + ${pages.kid(pair.who[1])} · ${pages.kid(pair.result)}`) : '';
    if (this.shown.pair !== note) {
      this.shown.pair = note;
      this.pairNote.replaceChildren(...(note ? [icon(battle?.paired ? 'icon_check' : 'icon_friend', '', battle?.paired ? 'is-check' : ''), note] : []));
    }
    // It is put away as they walk on, or by the player.
    if (this.paper === 'done' && trail.leg === 'fight') this.paper = '';
    if (this.paper === 'nap' && trail.leg !== 'nap') this.paper = '';
    // The stop they are at, or on the way to; while a receipt speaks of the last, that.
    const progress = `Stop ${(this.paper === 'done' ? this.paperOf : trail.stop) + 1} of ${def.stops.length}`;
    if (this.shown.progress !== progress) this.progress.textContent = this.shown.progress = progress;
    const paper = this.paper !== '';
    if (this.receipt.hidden === paper) {
      const held = this.receipt.contains(document.activeElement);
      this.receipt.hidden = !paper;
      this.dock.inert = paper;
      this.root.dataset.paper = String(paper);
      if (held) this.root.focus({ preventScroll: true });
    }
    this.fit();
  }

  private words(node: HTMLElement, text: HTMLElement, key: 'cue' | 'line', to: string): void {
    if (this.shown[key] === to) return;
    this.shown[key] = to;
    if (to) text.textContent = to;
    node.classList.toggle('is-empty', !to);
  }

  /** Tells the lane which part of the screen is its own. */
  private fit(): void {
    const size = `${window.innerWidth}x${window.innerHeight}`;
    const [bar, dock] = [this.root.querySelector('.trail-bar')!.getBoundingClientRect(), this.dock.getBoundingClientRect()];
    const key = [size, bar.bottom, dock.top, dock.left].map(String).join();
    if (key === this.room) return;
    this.room = key;
    const beside = dock.left > window.innerWidth * 0.3;
    // Under the bar there is room for one warning; above the buttons, for one line.
    const top = bar.bottom + 66;
    // On a long screen it hangs a little lower, nearer to what it is about.
    this.root.style.setProperty('--trail-cue', `${bar.bottom + (beside ? 4 : 8) + (beside ? 0 : Math.min(48, Math.max(0, (window.innerHeight - 780) * 0.4)))}px`);
    this.root.style.setProperty('--trail-side', `${beside ? window.innerWidth - dock.left : 0}px`);
    this.deps.scene.trail?.fit(beside ? { left: 0, top, right: dock.left - 8, bottom: window.innerHeight - 36 } : { left: 0, top, right: window.innerWidth, bottom: dock.top - 42 });
  }
}
