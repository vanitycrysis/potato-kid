import { el } from './dom';
import { footerState, keepPictures, preparePage, sameAs, turnPage, type Turn } from './page-turn';
import { LazyPortraits } from './portrait';

// The Dex's pages turn like paper (D-126, D-128): Astra's `page-turn.js`. The game's book is one
// page that is written anew, so what turns is a picture of it, laid over the real one: the page
// that leaves, or the one that comes back. The real page changes at once and has the tap and the
// focus from that moment; the picture takes neither.

export const TURN_MS = 350;
/** The page on the cover (`.sheet::before`), and the cover's border: CSS px. */
const PAPER = { left: 11, top: 8, right: 12, bottom: 15 };
const BORDER = 2;
/** The rings (`.sheet::after`): the rail's ends, a ring's own height, and its middle in it. */
const RAIL = { top: 20, bottom: 8, ring: 66, middle: 14 };
/** Below this many children a list is copied whole; in a longer one, only what is in view. */
const LONG = 16;
/** Room for the ribbons' tips, which hang below their shelf. */
const TIPS = 14;

export type Way = 'forward' | 'back';

interface Page {
  node: HTMLElement;
  /** Which page of the book it is a picture of. */
  key: string;
  /** Ends at the shelf with the ribbons, or takes the whole height. */
  short: boolean;
  filled: boolean;
}

export class BookTurn {
  private readonly stack = el('div', 'book-turn');
  private readonly look = el('style', '');
  private pages: Page[] = [];
  private turn: Turn | null = null;
  private warmed = false;

  constructor(
    private readonly sheet: HTMLElement,
    private readonly shelf: HTMLElement,
    private readonly ribbons: HTMLElement,
    /** Reduced motion, or a book still on its way up: pages change at once. */
    private readonly still: () => boolean,
  ) {
    this.stack.inert = true;
    this.stack.setAttribute('aria-hidden', 'true');
    // A picture that has just come in is made ready for the turn that takes it away.
    sheet.addEventListener('load', () => this.keep(), true);
  }

  get turning(): boolean {
    return this.turn?.active === true;
  }

  /**
   * Turns from what the book shows to what it shows after `change`. `from` and `to` name the two
   * pages, so a turn taken back half way goes back as the same sheet of paper.
   */
  go(way: Way, from: string, to: string, change: () => void): void {
    if (from === to || !this.canTurn()) {
      this.finish();
      change();
      return;
    }
    this.lay();
    // The ribbons as the page under the finger has them, not as a turn under way shows them,
    // nor one that has ended this very frame.
    this.settleShelf();
    // The page that leaves: as it stands under a turn still under way, or as it is now.
    const old = this.turning ? this.pageOf(this.turn!.to)! : this.add(from);
    if (!old.filled) this.fill(old);
    const shelfAt = this.shelf.hidden ? null : this.shelfPlace();
    this.writing = true;
    change();
    this.writing = false;
    // Written, but with the ribbons where the page has them: how it stands when it is still.
    this.settleShelf();
    const back = this.turning && this.turn!.from ? this.pageOf(this.turn!.from) : undefined;
    const next = back?.key === to ? back : this.add(to);
    this.measure(next);
    if (way === 'back' && !next.filled) this.fill(next);
    this.turn = turnPage(old.node, next.node, way, TURN_MS, this.binding());
    if (old.short && !next.short && shelfAt) this.float(shelfAt);
    this.turn.drawn = this.follow;
    this.paint();
  }

  /** At once at its end: before the book closes, is resized or shows something else. */
  finish(): void {
    if (!this.turn) return;
    this.turn.finish();
    this.paint();
  }

  private keeping = 0;

  private keep(): void {
    if (this.keeping || !this.canTurn()) return;
    this.keeping = window.setTimeout(() => {
      this.keeping = 0;
      if (this.turning) this.keep();
      else keepPictures(this.sheet);
    }, 200);
  }

  /** Prints a page once while nobody waits for it: the styles, the letters and the paper are ready for the first turn. */
  async warm(): Promise<void> {
    if (this.warmed || this.turning || !this.canTurn()) return;
    this.warmed = true;
    this.stack.classList.add('is-warming');
    this.lay();
    const page = this.add('');
    this.fill(page);
    keepPictures(this.sheet);
    try {
      await preparePage(page.node);
    } catch {
      // Without a print, pages change at once.
    }
    // The renderer draws a few unseen frames of its own.
    for (let i = 0; i < 9 && !this.turning; i++) await new Promise((r) => requestAnimationFrame(r));
    this.stack.classList.remove('is-warming');
    if (!this.turning) this.clear();
  }

  /**
   * The pictures' place on the book, with the look that code gives the whole game (`hud.ts`) as a
   * style of its own: a print has the styles there are, but not what is set on the document.
   */
  private lay(): void {
    if (this.stack.isConnected) return;
    const root = document.documentElement;
    const names = [...root.style].filter((name) => name.startsWith('--'));
    const all = getComputedStyle(root);
    this.look.textContent = `:root { ${[...names, '--page'].map((name) => `${name}: ${all.getPropertyValue(name)};`).join(' ')} }`;
    this.sheet.append(this.look, this.stack);
  }

  private canTurn(): boolean {
    return !this.still() && this.sheet.isConnected && this.sheet.dataset.tight !== 'true' && document.documentElement.dataset.hudFit !== 'page' && getComputedStyle(this.sheet, '::after').display !== 'none';
  }

  private pageOf(node: HTMLElement): Page | undefined {
    return this.pages.find((p) => p.node === node);
  }

  /** An empty page: the real one shows through it. */
  private add(key: string): Page {
    const page: Page = { node: el('div', 'turn-page'), key, short: false, filled: false };
    this.pages.push(page);
    this.stack.append(page.node);
    this.measure(page);
    return page;
  }

  private measure(page: Page): void {
    const paper = this.sheet.clientHeight - PAPER.top - PAPER.bottom;
    page.short = !this.shelf.hidden;
    page.node.style.height = `${page.short ? this.shelf.offsetTop - PAPER.top : paper}px`;
    page.node.style.setProperty('--paper', `${paper}px`);
    page.node.classList.toggle('at-shelf', page.short);
  }

  /** Copies onto it what the book shows now. */
  private fill(page: Page): void {
    LazyPortraits.show();
    this.measure(page);
    page.filled = true;
    page.node.classList.add('is-filled');
    // Laid out as the book lays out its own: the same box about the same parts, each as tall as it is.
    const book = getComputedStyle(this.sheet);
    const inside = el('div', 'turn-inside');
    Object.assign(inside.style, { left: `${-PAPER.left}px`, top: `${-PAPER.top}px`, width: `${this.sheet.clientWidth}px`, height: `${this.sheet.clientHeight}px`, padding: book.padding });
    page.node.append(inside);
    for (const part of this.sheet.children) {
      if (part === this.stack || part === this.look || part === this.shelf || !(part instanceof HTMLElement)) continue;
      const r = part.getBoundingClientRect();
      const copy = copyOf(part, r);
      // A scroll line that takes no room of its own (a phone's) shows only while a finger scrolls: a
      // print would have one all the time, and it came in as the page lifted (the owner, D-138).
      if (part.offsetWidth === part.clientWidth + part.clientLeft * 2) copy.style.overflow = 'hidden';
      if (r.height) Object.assign(copy.style, { flex: 'none', boxSizing: 'border-box', height: `${r.height}px`, minHeight: '0' });
      inside.append(copy);
      if (part.scrollTop) copy.scrollTop = part.scrollTop;
    }
  }

  private binding(): { cover: number; rings: number[] } {
    const rail = this.sheet.clientHeight - RAIL.top + RAIL.bottom;
    const count = Math.max(1, Math.round(rail / RAIL.ring));
    return { cover: PAPER.left + BORDER, rings: Array.from({ length: count }, (_, i) => RAIL.top - PAPER.top + ((i + RAIL.middle / RAIL.ring) * rail) / count) };
  }

  /** Where the shelf lies, to the fraction of a pixel, or its letters would shift as it is lifted out. */
  private shelfPlace(): { left: number; top: number; width: number } {
    const [r, sheet] = [this.shelf.getBoundingClientRect(), this.sheet.getBoundingClientRect()];
    const scale = sheet.width / this.sheet.offsetWidth || 1;
    return { left: (r.left - sheet.left) / scale - this.sheet.clientLeft, top: (r.top - sheet.top) / scale - this.sheet.clientTop, width: r.width / scale };
  }

  /** The shelf and its ribbons over a page that has none, where they were, until the page they belong to has gone by. */
  private float(at: { left: number; top: number; width: number }): void {
    this.shelf.hidden = false;
    this.shelf.classList.add('is-leaving');
    Object.assign(this.shelf.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px` });
  }

  private settleShelf(): void {
    this.shelf.classList.remove('is-leaving', 'is-turning');
    this.shelf.style.left = this.shelf.style.top = this.shelf.style.width = this.shelf.style.visibility = '';
    this.shelf.style.removeProperty('--gone');
    this.ribbons.style.zIndex = this.ribbons.style.clipPath = this.ribbons.style.maskImage = '';
    const page = this.pageless;
    if (page !== null) this.shelf.hidden = page;
  }

  /** The book is writing its next page. */
  private writing = false;

  /** Whether the real page has no ribbons, as the book last said. */
  private pageless: boolean | null = null;

  /** The book says each frame whether its page has ribbons; a turn decides when they come and go. */
  shelfHidden(page: boolean): void {
    this.pageless = page;
    // A page being written is laid out as it will stand, or its list's place would be wrong (Codex review, #167).
    if (!this.turning || this.writing) this.shelf.hidden = page;
  }

  /** The next frame's painting: one, however many turns a player's taps have cut short (Codex review, #167). */
  private painting = 0;

  private readonly paint = (): void => {
    cancelAnimationFrame(this.painting);
    const turn = this.turn;
    if (!turn) return;
    if (!turn.active) {
      this.turn = null;
      this.settleShelf();
      this.clear();
      return;
    }
    this.follow();
    // Pages no turn needs any more.
    this.pages = this.pages.filter((p) => p.node.isConnected);
    this.painting = requestAnimationFrame(this.paint);
  };

  /** The shelf and the ribbons, as far as the paper has gone. */
  private readonly follow = (): void => {
    const { turn } = this;
    if (!turn?.active) return;
    const strip = this.ribbons;
    const left = PAPER.left - this.shelf.offsetLeft - strip.offsetLeft;
    const foot = footerState(turn, this.pages.filter((p) => p.short).map((p) => p.node), { left, line: 1, width: this.stack.clientWidth });
    // Unseen, but with its room kept: the live page under the turn must not move (nor its list).
    this.shelf.style.visibility = foot.hidden ? 'hidden' : '';
    // The shelf goes, or comes, on the paper it belongs to (the owner, D-138: it was gone at once).
    this.shelf.classList.toggle('is-turning', foot.edge !== null);
    if (foot.edge !== null) this.shelf.style.setProperty('--gone', `${Math.max(0, this.shelf.offsetWidth - strip.offsetLeft - foot.edge)}px`);
    if (foot.cssText) strip.style.cssText = foot.cssText.replace('100% 100%,0 100%', `100% calc(100% + ${TIPS}px),0 calc(100% + ${TIPS}px)`);
    else strip.style.zIndex = strip.style.clipPath = strip.style.maskImage = '';
  };

  private clear(): void {
    this.pages = [];
    this.stack.replaceChildren();
    this.keep();
    this.stack.remove();
    this.look.remove();
  }
}

/** A lifeless copy of `node`: as it looks, with nothing to find, name or press. `view`: what is in sight of it. */
function copyOf(node: HTMLElement, view: DOMRect): HTMLElement {
  const copy = node.cloneNode(true) as HTMLElement;
  const live = [node, ...node.querySelectorAll<HTMLElement>('*')];
  const copies = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
  live.forEach((from, i) => {
    const to = copies[i]!;
    for (const name of ['id', 'name', 'for', 'role', 'data-kid']) to.removeAttribute(name);
    // Nor a stop for the Tab key, which the sheet counts for itself (Codex review, #167).
    if (to.tabIndex >= 0) to.tabIndex = -1;
    if (from instanceof HTMLInputElement) (to as HTMLInputElement).value = from.value;
    // Painted with the page it is on, not a frame later.
    if (!(to instanceof HTMLImageElement)) return;
    to.decoding = 'sync';
    sameAs(to, from as HTMLImageElement);
  });
  live.forEach((from, i) => {
    if (from.children.length < LONG) return;
    [...from.children].forEach((child, j) => {
      const r = child.getBoundingClientRect();
      if (!r.height || (r.bottom > view.top - 8 && r.top < view.bottom + 8)) return;
      // Out of sight: only its room.
      const room = copies[i]!.children[j] as HTMLElement;
      Object.assign(room.style, { boxSizing: 'border-box', height: `${r.height}px` });
      room.replaceChildren();
    });
  });
  return copy;
}
