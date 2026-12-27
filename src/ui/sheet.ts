import type { MapScene } from '../render/scene';
import { el, icon } from './dom';
import { A, F, play, Q } from './motion';
import './sheets.css';

// The modal sheet shell (docs/archive/GUI_MVP.md §2; its look is Field notes, D-126): one bound
// book at a time over the dimmed garden, with a fixed head and optional footer around a scrolling
// page. Every visual decision is Codex's (D-036); this file implements it.

export interface SheetSpec {
  /** Which sheet (the tray cell that opened it shows as selected). */
  key: string;
  title: string;
  /** Requested height before the §2 caps (GUI_MVP §2, ui_v2 mvp.sheets.requestedHeightsPx); a panel is as tall as what it says, up to it. */
  requestedHeight: number;
  /** A loose note instead of the bound book: over the garden (Welcome back), or in the tray's place, the garden in view (a visitor). */
  look?: 'panel' | 'note';
  /** Called every frame while open, so live values (balances, levels) stay current. */
  update?: () => void;
  /** Escape: the sheet's own step back (e.g. closing an inline confirmation). True if handled. */
  onEscape?: () => boolean;
  /** `replaced`: another sheet is opening in its place (not a player's dismissal). */
  onClose?: (replaced: boolean) => void;
}

export interface OpenSheet {
  readonly key: string;
  /**
   * The way back above the title, for a view inside this sheet; null puts back the page's own.
   * Returns its button.
   */
  setBack(back: { label: string; run: () => void } | null): HTMLButtonElement | null;
  /** Controls beside the title (the Dex's kids and search). */
  readonly actions: HTMLElement;
  /** A fixed region between the header and the scrolling body (Compendium toolbar). */
  readonly bar: HTMLElement;
  readonly body: HTMLElement;
  readonly footer: HTMLElement;
  /** The foot of the page, under any footer (the Dex's bookmarks). */
  readonly shelf: HTMLElement;
  /** A view inside the sheet names itself (a Garden plot, GUI_MVP §15.4). */
  setTitle(text: string): void;
  setSubtitle(text: string): void;
  /** Scrolls whatever scrolls (the body, or a tight sheet) to `top`. */
  scrollTo(top: number): void;
}

/** Where an open sheet was, so it can come back after a summary interrupts it (GUI_MVP §8). */
export interface SheetSnapshot {
  key: string;
  scrollTop: number;
  launcher: HTMLElement | null;
}

/**
 * Fired on a sheet when what scrolls its content changes (body, tight sheet or page):
 * lazy lists re-target at once (see `Sheets.place`).
 */
export const SCROLLER_CHANGE = 'scrollerchange';

/** The HUD's row and the gap under it, which a sheet leaves in view. */
const HUD_ROOM = 60;
/** Above a loose note: the counters, and whoever it is about in full view. */
const NOTE_ROOM = 146;

/** Least body height beside a fixed bar: one 44 px control and its label (GUI_MVP §§2, 6). */
const BODY_MIN = 22 + 4 + 44 + 16;

/** The book comes up from below, tilted, and settles; it leaves faster the same way (motion-ui.md). */
const OPEN_MS = 320;
const CLOSE_MS = 280;
const TILT = -4;
const SETTLE_PX = 7;

/** The device's safe-area insets in CSS px, measured (CSS env() can't be read directly). */
function safeInsets(): { top: number; bottom: number; left: number; right: number } {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;top:env(safe-area-inset-top);bottom:env(safe-area-inset-bottom);left:env(safe-area-inset-left);right:env(safe-area-inset-right)';
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  const out = { top: parseFloat(cs.top) || 0, bottom: parseFloat(cs.bottom) || 0, left: parseFloat(cs.left) || 0, right: parseFloat(cs.right) || 0 };
  probe.remove();
  return out;
}

export class Sheets {
  private current: {
    spec: SheetSpec;
    scrim: HTMLElement;
    sheet: HTMLElement;
    subtitle: HTMLElement;
    bar: HTMLElement;
    body: HTMLElement;
    footer: HTMLElement;
    launcher: HTMLElement | null;
    watch: ResizeObserver;
    opening: Animation | null;
    /** How far below its place it starts, px: measured at rest. */
    way: number;
  } | null = null;
  /** True while `open` replaces a sheet, so its onClose knows it wasn't dismissed. */
  private replacing = false;
  /** The next `open` is a page of another sheet (Notebook, GUI_MVP §19.2): see `asPage`. */
  private nextPage: { back: { label: string; run: () => void } | null } | null = null;
  /** The sheet being replaced by a page goes at once, with no fade. */
  private swapping = false;
  /** The scroll root last announced to the open sheet's lists. */
  private announcedRoot: Element | null | undefined = undefined;
  private readonly onKey = (e: KeyboardEvent) => this.key(e);

  constructor(
    private readonly scene: MapScene,
    /** Background regions made inert while a sheet is open. */
    private readonly background: () => HTMLElement[],
    /** Height taken by a persistent banner (+ its 8 px gap), which the sheet must not cover. */
    private readonly bannerSpace: () => number,
    private readonly reducedMotion: boolean,
    private readonly pageTurn = true,
  ) {
    window.addEventListener('resize', () => this.place());
    // A soft keyboard may shrink only the visual viewport: the sheet follows it, so its
    // lower controls stay above the keyboard (GUI_MVP §2; Codex review, PR #41).
    window.visualViewport?.addEventListener('resize', () => this.place());
    window.visualViewport?.addEventListener('scroll', () => this.place());
  }

  /** Whether the open book's pages turn: not under reduced motion, nor while it is still on its way up. */
  get turns(): boolean {
    return this.pageTurn && !this.reducedMotion && this.current?.opening?.playState !== 'running';
  }

  get isOpen(): boolean {
    return this.current !== null;
  }

  /** Where an open note begins, CSS px from the top at rest; null: none is open. */
  get noteTop(): number | null {
    const c = this.current;
    return c?.spec.look === 'note' ? c.sheet.offsetTop : null;
  }

  get openKey(): string | null {
    return this.current?.spec.key ?? null;
  }

  snapshot(): SheetSnapshot | null {
    const c = this.current;
    return c && { key: c.spec.key, scrollTop: this.scroller(c).scrollTop, launcher: c.launcher };
  }

  /**
   * What scrolls the open sheet's content: its body; the whole sheet when tight (see
   * `place`); or, in page mode, the page itself (GUI_MVP §3.1; Codex review, PR #41).
   */
  private scroller(c: { sheet: HTMLElement; body: HTMLElement }): Element {
    if (document.documentElement.dataset.hudFit === 'page') return document.scrollingElement ?? document.documentElement;
    return c.sheet.dataset.tight === 'true' ? c.sheet : c.body;
  }

  /** The element to observe visibility against (null: the page's viewport). */
  get scrollRoot(): Element | null {
    const c = this.current;
    if (!c || document.documentElement.dataset.hudFit === 'page') return null;
    return this.scroller(c);
  }

  /**
   * Opens a sheet (closing any other). A held kid is settled first and world input is
   * paused while it is open; simulation and income continue (GUI_MVP §2).
   */
  open(spec: SheetSpec, launcher: HTMLElement | null): OpenSheet {
    const page = this.nextPage;
    this.nextPage = null;
    if (this.current) {
      this.replacing = true;
      this.swapping = page !== null;
      this.close(false);
      this.swapping = false;
      this.replacing = false;
    }
    this.scene.cancelDrag();
    this.scene.inputPaused = true;

    const scrim = el('div', 'sheet-scrim');
    // Close on click, after the press's default focus change, so focus can return to the
    // launcher (a pointerdown close would lose it to the page). Only for a press that began on
    // the scrim: a touch tap that opened this sheet from the map gets its click after the sheet
    // is up, aimed at whatever is now under the finger (owner bug, kids at the top of the screen).
    let pressed = false;
    scrim.addEventListener('pointerdown', () => (pressed = true));
    scrim.addEventListener('click', (e) => {
      if (e.target === scrim && pressed) this.close();
      pressed = false;
    });
    const titleId = `sheet-title-${spec.key}`;
    const title = el('h2', 'sheet-title', spec.title);
    title.id = titleId;
    title.tabIndex = -1;
    const subtitle = el('p', 'sheet-subtitle');
    const close = el('button', 'ui-button sheet-close', icon('icon_close', '', 'ui-icon-28'));
    close.type = 'button';
    close.setAttribute('aria-label', `Close ${spec.title}`);
    close.addEventListener('click', () => this.close());
    const actions = el('div', 'sheet-actions');
    const header = el('header', 'sheet-header', title, subtitle, actions, close);
    const bar = el('div', 'sheet-bar');
    const body = el('div', 'sheet-body');
    const footer = el('footer', 'sheet-footer');
    const shelf = el('div', 'sheet-shelf');
    const sheet = el('section', 'sheet', header, bar, body, footer, shelf);
    sheet.dataset.key = spec.key;
    if (spec.look) sheet.dataset.look = spec.look;
    // The way back sits above the title: the page's own, or a view's inside it.
    const nav = el('div', 'sheet-page-nav');
    const setBack = (to: { label: string; run: () => void } | null): HTMLButtonElement | null => {
      const way = to ?? page?.back ?? null;
      if (!way) {
        nav.remove();
        return null;
      }
      const b = el('button', 'ui-button sheet-page-back', icon('icon_back', '', 'ui-icon-24'), way.label);
      b.type = 'button';
      b.addEventListener('click', way.run);
      nav.replaceChildren(b);
      if (!nav.isConnected) sheet.prepend(nav);
      return b;
    };
    setBack(null);
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', titleId);
    // UI touches never reach the world (D-022).
    for (const t of [scrim, sheet]) t.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.append(scrim, sheet);
    document.documentElement.dataset.sheetOpen = 'true';
    if (spec.look === 'note') document.documentElement.dataset.noteOpen = 'true';
    for (const b of this.background()) b.inert = true;
    document.addEventListener('keydown', this.onKey, true);

    // The bar grows when a status appears, a footer when a notice does: the fit is
    // checked again (see `place`).
    const watch = new ResizeObserver(() => this.place());
    watch.observe(bar);
    watch.observe(footer);
    if (spec.look) new MutationObserver(() => this.place()).observe(body, { childList: true });
    this.current = { spec, scrim, sheet, subtitle, bar, body, footer, launcher, watch, opening: null, way: 0 };
    this.announcedRoot = undefined;
    this.place();
    // A page replaces its parent in place: the shell doesn't open again.
    if (!page) this.comeUp();
    title.focus({ preventScroll: true });
    const current = this.current;
    return {
      key: spec.key,
      setBack,
      actions,
      bar,
      body,
      footer,
      shelf,
      setTitle: (t) => {
        if (title.textContent === t) return;
        title.textContent = t;
        close.setAttribute('aria-label', `Close ${t}`);
      },
      setSubtitle: (t) => {
        if (subtitle.textContent === t) return;
        subtitle.textContent = t;
        // A level stands beside the title; a line of words goes under it.
        subtitle.classList.toggle('is-line', /[.!?]$/.test(t));
      },
      scrollTo: (top) => {
        this.place();
        this.scroller(current).scrollTop = top;
      },
    };
  }

  /**
   * The next sheet opened is a page of the open one (Notebook's tools, GUI_MVP §19.2): it
   * swaps in with no fade, and with `back`, shows a control with that label that runs it.
   */
  asPage(back: { label: string; run: () => void } | null = null): void {
    this.nextPage = { back };
  }

  /**
   * Closes the open sheet; focus returns to whatever opened it (GUI_MVP §2). `instant`: gone at
   * once, no fade (a sheet put aside, to come back later: it must not linger beside its return).
   */
  close(restoreFocus = true, instant = false): void {
    const c = this.current;
    if (!c) return;
    this.current = null;
    c.watch.disconnect();
    delete document.documentElement.dataset.sheetOpen;
    delete document.documentElement.dataset.noteOpen;
    document.removeEventListener('keydown', this.onKey, true);
    for (const b of this.background()) b.inert = false;
    this.scene.inputPaused = false;
    const remove = () => {
      c.scrim.remove();
      c.sheet.remove();
    };
    // While it leaves, the closed sheet takes no input: a touch right after closing
    // reaches the world, not the vanishing scrim.
    for (const t of [c.scrim, c.sheet]) t.style.pointerEvents = 'none';
    c.sheet.inert = true;
    // Nor is it a dialog any more: assistive tech (and tests) see only the open one.
    c.sheet.removeAttribute('role');
    c.sheet.setAttribute('aria-hidden', 'true');
    // Closed while still coming up, it turns round where it is.
    const up = c.opening?.playState === 'running' ? Q(Number(c.opening.currentTime), 0, OPEN_MS) : 1;
    const leave = this.reducedMotion || this.swapping || instant ? null : this.slide(c, CLOSE_MS, (u) => up * (1 - F(u, 0, CLOSE_MS) ** 2), true);
    if (leave) {
      leave.onfinish = remove;
      leave.oncancel = remove;
    } else remove();
    c.spec.onClose?.(this.replacing);
    if (restoreFocus) c.launcher?.focus({ preventScroll: true });
  }

  /** Android Back: closes a sheet if one is open (returns whether it did). */
  back(): boolean {
    if (!this.current) return false;
    this.close();
    return true;
  }

  /** Per-frame refresh of the open sheet's live values. */
  tick(): void {
    this.current?.spec.update?.();
  }

  /**
   * Geometry (GUI_MVP §2, D-126): width min(600, W − ML − MR), centred, 12 px above the bottom
   * (or the safe area); as tall as Astra drew it, but clear of the HUD (or, on a short screen, of
   * the top edge) and of any persistent banner.
   */
  place(): void {
    const c = this.current;
    if (!c) return;
    // Page mode (GUI_MVP §3.1) is laid out by sheets.css, which overrides this geometry.
    const inset = safeInsets();
    const vv = window.visualViewport;
    const w = vv?.width ?? window.innerWidth;
    const h = vv?.height ?? window.innerHeight;
    // The layout viewport below the visible one (a soft keyboard), which the sheet clears.
    const hidden = vv ? Math.max(0, window.innerHeight - vv.offsetTop - vv.height) : 0;
    const compact = h <= 520;
    const st = Math.max(compact ? 8 : 24, inset.top);
    const sb = Math.max(compact ? 8 : 12, inset.bottom);
    const ml = Math.max(8, inset.left);
    const mr = Math.max(8, inset.right);
    const ua = h - st - sb - this.bannerSpace();
    const panel = c.spec.look === 'panel';
    const note = c.spec.look === 'note';
    const most = Math.min(c.spec.requestedHeight, ua - (compact ? 16 : note ? NOTE_ROOM : HUD_ROOM));
    const room = w - ml - mr;
    // It is a little narrower than the book where there is room, before its words are counted.
    // What the reader has scrolled, before anything is measured.
    const tight = c.sheet.dataset.tight === 'true';
    const before = { tight, scroll: tight ? c.sheet.scrollTop : c.body.scrollTop };
    const width = panel ? Math.min(420, room > 360 ? room - 30 : room) : note ? Math.min(460, room - 10) : Math.min(600, room);
    c.sheet.style.width = `${width}px`;
    // A loose note ends where its words do, and lies a little below the middle of the garden.
    const height = panel || note ? this.wanted(c, most) : most;
    const lift = compact ? 0 : panel ? Math.max(0, (ua - HUD_ROOM - height) * 0.46) : note ? Math.max(0, Math.max(26, inset.bottom + 8) - sb) : 0;
    c.sheet.style.height = `${Math.max(0, height)}px`;
    c.sheet.style.left = `${ml + (w - ml - mr - width) / 2}px`;
    c.sheet.style.bottom = `${sb + hidden + lift}px`;
    c.sheet.dataset.compact = String(compact);
    this.fitBar(c, before);
    // Lists watching for visibility must re-target before the next intersection check, or
    // it measures against an element that no longer clips and loads everything.
    const root = this.scrollRoot;
    if (root !== this.announcedRoot) {
      this.announcedRoot = root;
      c.sheet.dispatchEvent(new Event(SCROLLER_CHANGE));
    }
  }

  /** How tall a panel is with all of its body in view, at most `most`. */
  private wanted(c: { sheet: HTMLElement; body: HTMLElement }, most: number): number {
    c.sheet.style.height = `${Math.max(0, most)}px`;
    // As a sheet with room is laid out; `fitBar` looks again.
    c.sheet.dataset.tight = 'false';
    c.sheet.dataset.flow = 'false';
    // Its words' own height: the body's box is stretched to fill the sheet.
    const last = c.body.lastElementChild as HTMLElement | null;
    if (!last) return most;
    // By its layout, not where it is drawn: it may be on its way in.
    const top = last.offsetParent === c.body ? 0 : c.body.offsetTop;
    const end = last.offsetTop - top + last.offsetHeight + parseFloat(getComputedStyle(last).marginBottom);
    return Math.min(most, Math.ceil(most - (c.body.offsetHeight - end)));
  }

  /**
   * A fixed bar (the Compendium's balances, message and status) or a tall footer (the
   * planting picker's odds) may leave the body too little room on a short screen, hiding
   * search and every card. Then the bar scrolls with the body under a sticky header and
   * footer, so every control stays reachable (GUI_MVP §2 required-action visibility; Codex
   * review, PR #41). If even that leaves no room, the footer scrolls in the flow too, below
   * the content (§15.3: "all in flow"; Codex review, PR #72). `before`: how it was laid out and
   * where the reader was in it, which stays (Codex review, #176).
   */
  private fitBar(c: { sheet: HTMLElement; bar: HTMLElement; body: HTMLElement }, before: { tight: boolean; scroll: number }): void {
    const header = c.sheet.querySelector<HTMLElement>(':scope > .sheet-header');
    const footer = c.sheet.querySelector<HTMLElement>(':scope > .sheet-footer');
    c.sheet.dataset.tight = 'false';
    c.sheet.dataset.flow = 'false';
    // A page's way back takes height above the body too (Codex review round 5, PR #87), and so
    // do bookmarks at its foot.
    const pageNav = c.sheet.querySelector(':scope > .sheet-page-nav, :scope > .sheet-shelf:not(:empty)') !== null;
    // A header that leaves the body too little room crowds it as well: a stat help sheet's
    // wrapped title and value on a tiny screen (Codex review, #105).
    const crowded = pageNav || c.bar.childElementCount > 0 || (footer?.childElementCount ?? 0) > 0 || (header?.offsetHeight ?? 0) + BODY_MIN > c.sheet.clientHeight;
    // A loose note is as low as its few words: it is tight only when they don't fit.
    const fits = c.sheet.dataset.look === 'note' && c.body.scrollHeight <= c.body.clientHeight + 1;
    const tight = crowded && !fits && c.body.clientHeight < BODY_MIN;
    c.sheet.dataset.tight = String(tight);
    const flow = tight && c.sheet.clientHeight - (header?.offsetHeight ?? 0) - (footer?.offsetHeight ?? 0) < BODY_MIN;
    c.sheet.dataset.flow = String(flow);
    // Scrolling something into view (a message, a focused control) stops clear of the
    // sticky header and footer, never under them (Codex review, PR #54).
    c.sheet.style.scrollPaddingTop = tight && !flow && header ? `${header.offsetHeight}px` : '';
    c.sheet.style.scrollPaddingBottom = tight && !flow && footer ? `${footer.offsetHeight}px` : '';
    const scroller = tight ? c.sheet : c.body;
    if (tight !== before.tight || scroller.scrollTop !== before.scroll) scroller.scrollTop = before.scroll;
  }

  /** The book comes up over the garden and settles. */
  private comeUp(): void {
    const c = this.current;
    if (!c || this.reducedMotion) return;
    c.opening = this.slide(c, OPEN_MS, (u) => Q(u, 0, OPEN_MS), false, (u) => SETTLE_PX * A(u, OPEN_MS / 2, OPEN_MS));
  }

  /** Moves the book with `up` (0: out of sight below, 1: in place), and dims the garden with it. */
  private slide(c: { scrim: HTMLElement; sheet: HTMLElement; opening: Animation | null; way: number }, ms: number, up: (u: number) => number, stay: boolean, lift: (u: number) => number = () => 0): Animation | null {
    if (document.documentElement.dataset.hudFit === 'page') return null;
    // Turned round on its way up, it goes the way it came: where it is now is not its place (Codex review, #166).
    if (c.opening?.playState !== 'running') c.way = window.innerHeight - c.sheet.getBoundingClientRect().top + 20;
    const way = c.way;
    c.sheet.style.transformOrigin = '50% 98%';
    const fill = stay ? 'both' : 'backwards';
    play(c.scrim, ms, (u) => ({ opacity: up(u) }), { fill });
    return play(c.sheet, ms, (u) => ({ transform: `translateY(${way * (1 - up(u)) - lift(u)}px) rotate(${TILT * (1 - up(u))}deg)` }), { fill });
  }

  /** Escape closes; Tab stays inside the sheet (focus trap). */
  private key(e: KeyboardEvent): void {
    const c = this.current;
    if (!c) return;
    // The tutorial is open over this sheet (a replay): its keys are the tutorial's (§24.1).
    if (document.documentElement.dataset.tutorialOpen === 'true') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!c.spec.onEscape?.()) this.close();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = [...c.sheet.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      // Only real tab stops: a roving group's inactive members (tabindex -1) are skipped
      // by native Tab, so the trap must skip them too (Codex review, PR #43).
      (x) => !x.hasAttribute('disabled') && x.tabIndex >= 0 && x.offsetParent !== null,
    );
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    // Backward from the first stop, or from anything not in the tab order (the heading
    // focused on open), wraps to the last stop (Codex review, PR #39).
    const active = document.activeElement as HTMLElement | null;
    if (e.shiftKey && (active === first || !active || !focusables.includes(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}
