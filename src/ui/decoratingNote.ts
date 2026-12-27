import { trailWords, visitorsData } from '../content/artData';
import type { Content } from '../content/types';
import type { InHand } from '../render/decorating';
import type { MapScene } from '../render/scene';
import type { DecorCommand } from '../sim/decor';
import type { GameEvent } from '../sim/game';
import { foundOn, giverOf, misfitLine, seatsLine } from './catalogue';
import { el } from './dom';
import { formatExact } from './format';

// Decorating (D-130; Astra's design): the note in the tray's place while the player arranges the
// garden, the sign beside what they drag, and the chance to take the last change back.

const UNDO_MS = 8000;
const SIGN = 30;
/** World units an arrow key moves it. */
const NUDGE = 20;
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-NUDGE, 0], ArrowRight: [NUDGE, 0], ArrowUp: [0, -NUDGE], ArrowDown: [0, NUDGE] };
/** What a decorating command's refusal is called here: the note says it, no card does. */
const COMMANDS: ReadonlySet<string> = new Set<DecorCommand['type']>(['placeDecoration', 'moveDecoration', 'storeDecoration', 'holdDecoration', 'undoDecoration']);

export interface NoteDeps {
  scene: MapScene;
  content: Content;
  picture: (id: string, size: readonly [number, number]) => HTMLElement;
  /** Where the map begins under the counters, CSS px. */
  top: () => number;
  /** Back to the book. */
  browse: () => void;
  /** The mode began or ended, or the note's height changed. */
  changed: () => void;
}

export class DecoratingNote {
  readonly root = el('section', 'decorating-note ui-surface');
  readonly over = el('div', 'decorating-over');
  readonly undo = el('div', 'decorating-undo ui-surface');
  private readonly sign = el('span', 'decorating-sign');
  private readonly tip = el('span', 'decorating-tip', 'Drag me');
  private readonly corners = el('span', 'decorating-corners', el('i', ''), el('i', ''), el('i', ''), el('i', ''));
  private readonly said = el('p', 'visually-hidden');
  private shown = '';
  private undoUntil = 0;
  /** The garden was full when a piece was asked for. */
  private full = false;
  /** Why the last thing didn't stay, until the next touch. */
  private trouble = '';
  private busy = false;
  private wasDragging = false;
  private moved = false;

  constructor(private readonly deps: NoteDeps) {
    this.root.hidden = this.undo.hidden = this.over.hidden = true;
    this.root.setAttribute('aria-label', 'Decorating');
    this.root.tabIndex = -1;
    this.said.setAttribute('aria-live', 'polite');
    this.undo.setAttribute('role', 'status');
    this.over.setAttribute('aria-hidden', 'true');
    this.over.append(this.corners, this.sign, this.tip);
    document.addEventListener('keydown', (e) => this.key(e));
    deps.scene.listenFrame(() => this.follow());
  }

  get on(): boolean {
    return this.deps.scene.decorating.on;
  }

  /** Takes a piece to the map; with a full garden, says so instead. */
  place(id: string, buy: boolean): void {
    const { placed } = this.deps.scene.game.state.decor;
    this.begin();
    this.full = placed.filter(Boolean).length >= this.deps.content.balance.decorations.mostPlaced;
    if (!this.full) this.deps.scene.decorating.choose(id, buy);
    this.moved = false;
    this.render();
  }

  find(site: number): void {
    this.begin();
    this.show(site);
  }

  begin(): void {
    this.deps.scene.decorating.start();
    this.full = false;
    this.trouble = '';
    this.moved = false;
    this.render();
    this.deps.changed();
    this.root.focus({ preventScroll: true });
  }

  /** Ordinary play again, where the view is now. */
  end(): void {
    if (!this.on) return;
    this.deps.scene.decorating.stop();
    this.hideUndo();
    this.render();
    this.deps.changed();
  }

  /** Android Back and Escape: a step back, then out. */
  back(): boolean {
    if (!this.on) return false;
    const { hand, dragging } = this.deps.scene.decorating;
    if (dragging) this.deps.scene.decorating.cancel();
    else if (hand?.site === null) this.leave();
    else if (hand) this.deps.scene.decorating.letGo();
    else this.end();
    return true;
  }

  /** The commands' answers. Returns those the note has said. */
  onStep(events: readonly GameEvent[]): GameEvent[] {
    const mine: GameEvent[] = [];
    for (const e of events) {
      if (e.type === 'rejected' && COMMANDS.has(e.command)) {
        mine.push(e);
        if (e.command === 'undoDecoration') this.trouble = 'That spot’s busy. Try again.';
        else if (e.command === 'storeDecoration') this.trouble = 'Give the kids room to hop off.';
        else if (e.reason === 'cost') this.trouble = 'Not enough Materials now.';
        else if (e.reason === 'gardenFull') this.full = true;
        else if (e.reason === 'noRoom') this.trouble = 'A kid’s here. Try beside them.';
      } else if (e.type === 'decorationPlaced') this.offer(e.paid ? `${this.name(e.id)} · ${formatExact(e.paid)} Materials` : `${this.name(e.id)} placed.`);
      else if (e.type === 'decorationMoved') this.offer(`${this.name(e.id)} moved.`);
      else if (e.type === 'decorationStored') this.offer(`${this.name(e.id)} put away.`);
      else if (e.type === 'decorationUndone') this.hideUndo();
    }
    return mine;
  }

  /** Each frame: the words follow the hand. */
  tick(now: number): void {
    this.busy = this.deps.scene.inputPaused;
    if (this.undoUntil && now > this.undoUntil) this.hideUndo();
    if (this.on) this.render();
  }

  private name(id: string): string {
    return this.deps.scene.decorShapes[id]?.name ?? id;
  }

  private price(h: InHand): string {
    return `${formatExact(this.deps.content.balance.decorations.shop[h.id] ?? 0)} Materials`;
  }

  /** A new piece goes back where it was chosen. */
  private leave(): void {
    this.deps.scene.decorating.letGo();
    this.deps.browse();
  }

  private show(site: number): void {
    const { scene } = this.deps;
    const d = scene.game.state.decor.placed[site];
    if (!d) return;
    scene.decorating.select(site);
    const s = scene.decorShapes[d.id]!.solid;
    scene.showAt(d.x, d.y + s[1] / 2);
    this.trouble = '';
    this.render();
  }

  private offer(text: string): void {
    this.trouble = '';
    if (!this.on) return;
    const b = this.act('Undo', 'ui-link', () => this.deps.scene.command({ type: 'undoDecoration' }));
    this.undo.replaceChildren(el('span', '', text), b);
    this.undo.hidden = false;
    this.undoUntil = performance.now() + UNDO_MS;
  }

  private hideUndo(): void {
    // The button goes with what had the focus: the note takes it.
    if (this.undo.contains(document.activeElement)) this.root.focus({ preventScroll: true });
    this.undo.hidden = true;
    this.undoUntil = 0;
  }

  private act(face: string, look: string, run: () => void): HTMLButtonElement {
    const b = el('button', `ui-button ${look}`, face);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  }

  /** Whoever sits on it now, by name. */
  private sitters(site: number): string[] {
    const { world } = this.deps.scene.game.state;
    return world.kids.filter((k) => k.activity.kind === 'visit' && k.activity.site === site && k.activity.phase === 'stay').map((k) => k.name ?? this.kid(k.type));
  }

  private kid(type: string): string {
    return this.deps.content.kids.find((k) => k.id === type)?.name ?? type;
  }

  private render(): void {
    const { scene } = this.deps;
    this.root.hidden = this.over.hidden = !this.on;
    document.documentElement.toggleAttribute('data-decorating', this.on);
    if (!this.on) {
      this.shown = '';
      return;
    }
    const { hand } = scene.decorating;
    if (hand?.dragging && !this.wasDragging) {
      this.trouble = '';
      this.hideUndo();
      this.moved = true;
    }
    this.wasDragging = !!hand?.dragging;
    const { placed } = scene.game.state.decor;
    const n = placed.filter(Boolean).length;
    const most = this.deps.content.balance.decorations.mostPlaced;
    // While it comes down there is nothing left to decide.
    const h = hand && hand.state !== 'landing' ? hand : null;
    const reason = h?.misfit ? misfitLine(h.misfit, (id) => this.name(id)) : '';
    const sitting = h && h.site !== null && !h.dragging ? this.sitters(h.site) : [];
    const wish = h && h.site !== null ? scene.game.state.wishes.open.find((w) => w.want.kind === 'seat' && w.want.site === h.id) : undefined;
    const same = h && h.site !== null ? placed.flatMap((p, i) => (p?.id === h.id ? [i] : [])) : [];
    const key = JSON.stringify([h?.id, h?.site, h?.buy, h?.dragging, reason, sitting, same, wish?.kidId, this.trouble, h ? 0 : n, this.full, this.moved]);
    if (key === this.shown) return;
    this.shown = key;
    const focused = this.root.contains(document.activeElement);
    const parts: HTMLElement[] = [];
    if (this.full && !h) {
      parts.push(el('h2', 'decorating-title', `${n} of ${most} in the garden`), el('p', 'decorating-line', 'Put something away to make room. You can still move things.'));
      parts.push(this.actions(this.act('Browse', 'ui-second', () => this.deps.browse()), this.act('Choose on map', 'ui-primary', () => {
        this.full = false;
        this.render();
      })));
    } else if (!h) {
      parts.push(el('h2', 'decorating-title', 'Decorating'), el('p', `decorating-line${this.trouble ? ' is-no' : ''}`, this.trouble || 'Tap a decoration to move it or put it away.'));
      parts.push(this.actions(this.act(`Browse · ${n}/${most}`, 'ui-second', () => this.deps.browse()), this.act('Done', 'ui-primary', () => this.end())));
    } else {
      const { seats } = scene.decorShapes[h.id]!;
      const from = giverOf(h.id, (type) => this.kid(type), this.deps.content.balance.visitors.guests, (who) => visitorsData?.visitors[who]?.name ?? '', { finds: foundOn(this.deps.content.trail), name: trailWords?.name ?? '' });
      const giver = from && `From ${from}`;
      const about = [giver || seatsLine({ seats: seats.length }), ...(h.buy ? [this.price(h)] : []), ...(sitting.length ? [`${sitting.join(' and ')} ${sitting.length > 1 ? 'are' : 'is'} here`] : [])].join(' · ');
      const head = el('div', 'decorating-head', el('span', 'decorating-picture', this.deps.picture(h.id, [54, 48])), el('div', 'decorating-words', el('h2', 'decorating-title', this.name(h.id)), el('p', 'decorating-about', about)));
      if (h.site === null) head.append(this.act('Cancel', 'ui-link', () => this.leave()));
      else if (h.dragging) head.append(this.act('Cancel', 'ui-link', () => scene.decorating.cancel()));
      else if (same.length > 1) head.append(this.act(`Next · ${same.indexOf(h.site) + 1} of ${same.length}`, 'ui-link', () => this.show(same[(same.indexOf(h.site!) + 1) % same.length]!)));
      parts.push(head);
      if (h.site !== null && !h.dragging) {
        const hop = sitting.length ? ` ${sitting.join(' and ')} will hop off.` : '';
        const line = this.trouble || (wish ? `${this.wisher(wish.kidId, wish.type)} wished to sit here.` : `Drag to move it.${hop}`);
        parts.push(el('p', `decorating-line${this.trouble ? ' is-no' : ''}`, line));
        parts.push(this.actions(this.act('Put away', 'ui-second', () => scene.decorating.putAway()), this.act('Leave here', 'ui-primary', () => scene.decorating.letGo())));
      } else {
        if (!h.dragging && !this.moved) parts.push(el('p', 'decorating-line', `Drag the ${this.name(h.id).toLowerCase()} to a spot you like.`));
        const no = reason || (h.dragging ? '' : this.trouble);
        const yes = h.buy ? (this.moved ? `Let go to buy for ${this.price(h)}.` : 'Let go to buy and place.') : 'Let go to place it.';
        const again = !h.dragging && this.moved && reason ? ' Try another spot.' : '';
        parts.push(el('p', `decorating-status${no ? ' is-no' : ''}`, el('span', 'decorating-mark', no ? '✕' : '✓'), el('span', '', (no || yes) + again)));
      }
    }
    // Said only as it changes: the reason, or that it fits.
    const status = this.root.isConnected && h ? (reason || (h.dragging ? 'It fits here.' : '')) : '';
    if (this.said.textContent !== status) this.said.textContent = status;
    this.root.replaceChildren(...parts, this.said);
    // Its buttons are made anew: the note keeps the focus, so keys still move what is in the hand.
    if (focused) this.root.focus({ preventScroll: true });
  }

  private wisher(kidId: number, type: string): string {
    const { world } = this.deps.scene.game.state;
    return world.kids.find((k) => k.id === kidId)?.name ?? this.kid(type);
  }

  private actions(...b: HTMLElement[]): HTMLElement {
    return el('div', 'decorating-actions', ...b);
  }

  /** The sign, the corners and the tip go with the piece. */
  private follow(): void {
    if (!this.on) return;
    const { decorating } = this.deps.scene;
    const h = decorating.hand;
    const show = !!h && h.state === 'chosen' && !this.busy;
    const carried = show && (h.site === null || h.dragging || h.misfit !== null);
    this.corners.hidden = !show || carried;
    this.sign.hidden = !carried;
    this.tip.hidden = !carried || h.site !== null || h.dragging || this.moved;
    if (!show) return;
    const b = decorating.onScreen(h.id, h);
    const put = (e: HTMLElement, x: number, y: number) => (e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
    if (!this.corners.hidden) {
      put(this.corners, b.left - 6, b.top - 6);
      this.corners.style.width = `${b.right - b.left + 12}px`;
      this.corners.style.height = `${b.bottom - b.top + 12}px`;
    }
    if (carried) {
      const no = !!h.misfit;
      this.sign.classList.toggle('is-no', no);
      const mark = no ? '✕' : '✓';
      if (this.sign.textContent !== mark) this.sign.textContent = mark;
      const y = b.top + (b.bottom - b.top) * 0.4 - SIGN / 2;
      put(this.sign, b.right + SIGN + 4 > window.innerWidth ? b.left - SIGN + 4 : b.right - 4, y);
      // Under the counters, however high the piece reaches.
      put(this.tip, (b.left + b.right) / 2, Math.max(b.top - 38, this.deps.top() + 6));
    }
  }

  private key(e: KeyboardEvent): void {
    if (!this.on || this.deps.scene.inputPaused || e.defaultPrevented) return;
    const { decorating } = this.deps.scene;
    if (e.key === 'Escape') this.back();
    else if (KEYS[e.key] && decorating.hand) {
      this.moved = true;
      decorating.nudge(...KEYS[e.key]!);
    } else if (e.key === 'Enter' && decorating.hand && this.moved && document.activeElement === this.root) decorating.commit();
    else return;
    e.preventDefault();
  }
}
