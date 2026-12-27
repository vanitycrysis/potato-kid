import type { Content } from '../content/types';
import type { MapScene } from '../render/scene';
import { trailWords, visitorsData } from '../content/artData';
import { countLine, foundOn, giverOf, listed, matches, pieces, seatsLine, TABS, type Piece, type Tab } from './catalogue';
import { el, icon } from './dom';
import { formatExact } from './format';
import type { Sheets } from './sheet';
import './decorations.css';

// "Decorations", a page of the Notebook (D-130; Astra's design): what the player has and what the
// shop sells. Nothing is bought here: a row's button puts the piece in the player's hand on the map.

const TAB_NAMES: Record<Tab, string> = { all: 'All', away: 'Put away', shop: 'Shop', keepsakes: 'Keepsakes' };
const NOTHING: Record<Tab, string> = { all: 'Nothing here yet.', away: 'Nothing put away yet.', shop: 'Nothing for sale yet.', keepsakes: 'A friend gives you a keepsake at four hearts.' };
const PICTURE = [64, 57] as const;

export interface PageActions {
  /** Takes a piece to the map: one put away, or one to buy. */
  place: (id: string, buy: boolean) => void;
  /** Shows the one at `site`. */
  find: (site: number) => void;
  /** Arrange what stands there. */
  arrange: () => void;
  readOnly: () => boolean;
}

interface Row {
  node: HTMLElement;
  update: (p: Piece) => void;
}

export class DecorationsPage {
  private tab: Tab = 'all';
  private query = '';
  private scrollTop = 0;
  /** The row whose other actions show. */
  private unfolded: string | null = null;
  private readonly pictures = new Map<string, ReturnType<MapScene['decorPicture']>>();

  constructor(
    private readonly scene: MapScene,
    private readonly content: Content,
    private readonly sheets: Sheets,
    private readonly actions: PageActions,
  ) {}

  /** Opens it where it was left; `gift`: at that piece, among the keepsakes or, a visitor's, what is put away. */
  open(launcher: HTMLElement | null, scrollTop?: number, gift?: string): void {
    if (gift) [this.tab, this.query, this.unfolded] = [gift.startsWith('keepsake_') ? 'keepsakes' : 'away', '', null];
    const { shop, mostPlaced } = this.content.balance.decorations;
    const rows = new Map<string, Row>();
    let order = '';
    const all = () => pieces(this.scene.game.state.decor, this.scene.decorShapes, shop);

    const count = el('span', 'decor-count');
    const money = el('span', '');
    const wallet = el('span', 'decor-wallet', icon('icon_materials', '', 'ui-icon-24'), money);
    const field = el('input', 'decor-search-field');
    Object.assign(field, { type: 'search', id: 'decor-search', autocomplete: 'off', placeholder: 'Find a decoration or kid', value: this.query });
    field.setAttribute('aria-label', 'Find a decoration or kid');
    const clear = el('button', 'ui-button ui-link decor-clear', icon('icon_close', 'Clear the search', 'ui-icon-24'));
    clear.type = 'button';
    const tabs = TABS.map((t) => {
      const b = el('button', 'decor-tab', TAB_NAMES[t]);
      b.type = 'button';
      b.dataset.tab = t;
      b.addEventListener('click', () => {
        this.tab = t;
        this.unfolded = null;
        list();
        sheet.scrollTo(0);
      });
      return b;
    });
    const body = el('div', 'decor-list');
    const empty = el('div', 'decor-empty');
    const said = el('p', 'visually-hidden');
    said.setAttribute('aria-live', 'polite');

    const list = () => {
      const now = all();
      const shown = listed(now, this.tab, this.scene.game.state.decor.recent).filter((p) => matches(p, this.query, this.giver(p)));
      order = this.key(now);
      rows.clear();
      for (const p of shown) rows.set(p.id, this.row(p, () => list()));
      body.replaceChildren(...[...rows.values()].map((r) => r.node));
      for (const b of tabs) {
        b.classList.toggle('is-selected', b.dataset.tab === this.tab);
        b.setAttribute('aria-pressed', String(b.dataset.tab === this.tab));
      }
      clear.hidden = !this.query;
      empty.hidden = shown.length > 0;
      if (!shown.length) {
        empty.replaceChildren(el('p', '', this.query ? 'Nothing here matches.' : NOTHING[this.tab]));
        if (this.query && this.tab !== 'all') {
          const every = el('button', 'ui-button ui-second', 'Search all');
          every.type = 'button';
          every.addEventListener('click', () => {
            this.tab = 'all';
            list();
            field.focus({ preventScroll: true });
          });
          empty.append(every);
        }
      }
      said.textContent = this.query ? `${shown.length} found` : '';
      update();
    };
    const update = () => {
      const { decor, materials } = this.scene.game.state;
      const now = all();
      // Something new came (a friend's keepsake): the list takes it in; what is there keeps its place.
      if (this.key(now) !== order) return list();
      const line = `${decor.placed.filter(Boolean).length} of ${mostPlaced} in the garden`;
      if (count.textContent !== line) count.textContent = line;
      const have = formatExact(materials);
      if (money.textContent !== have) {
        money.textContent = have;
        wallet.setAttribute('aria-label', `${have} Materials`);
      }
      for (const p of now) rows.get(p.id)?.update(p);
    };
    const sheet = this.sheets.open({ key: 'decorations', title: 'Decorations', requestedHeight: 794, update: () => { this.scrollTop = this.sheets.snapshot()?.scrollTop ?? 0; update(); } }, launcher);
    field.addEventListener('input', () => {
      this.query = field.value;
      list();
      sheet.scrollTo(0);
    });
    clear.addEventListener('click', () => {
      this.query = field.value = '';
      list();
      field.focus({ preventScroll: true });
    });
    const tabRow = el('div', 'decor-tabs', ...tabs);
    tabRow.setAttribute('role', 'group');
    tabRow.setAttribute('aria-label', 'Which decorations');
    sheet.bar.append(el('div', 'decor-head', count, wallet), el('div', 'decor-search', icon('icon_search', '', 'ui-icon-24'), field, clear), tabRow, said);
    sheet.body.append(body, empty);
    const move = el('button', 'ui-button ui-primary decor-move', 'Move things in the garden');
    move.type = 'button';
    move.disabled = this.actions.readOnly();
    move.addEventListener('click', () => this.actions.arrange());
    sheet.footer.append(...(this.actions.readOnly() ? [el('p', 'decor-locked', 'Update the game to decorate.')] : []), move);
    const top = scrollTop ?? (gift ? 0 : this.scrollTop);
    list();
    sheet.scrollTo(top);
    if (gift) rows.get(gift)?.node.scrollIntoView({ block: 'nearest' });
  }

  /** What decides which rows there are. */
  private key(all: readonly Piece[]): string {
    return all.map((p) => p.id).join();
  }

  private giver(p: Piece): string {
    return giverOf(p.id, (type) => this.content.kids.find((k) => k.id === type)?.name ?? '', this.content.balance.visitors.guests, (who) => visitorsData?.visitors[who]?.name ?? '', { finds: foundOn(this.content.trail), name: trailWords?.name ?? '' });
  }

  private row(first: Piece, again: () => void): Row {
    const { id, name } = first;
    const from = this.giver(first);
    const picture = el('span', 'decor-picture');
    picture.append(this.picture(id));
    const counts = el('span', 'decor-line');
    const short = el('span', 'decor-line decor-short');
    const about = el('button', 'decor-about', picture, el('span', 'decor-words', el('strong', 'decor-name', name, ...(first.giver ? [icon('icon_keepsake', '', 'decor-gift')] : [])), el('span', 'decor-line', from ? `From ${from}${first.seats ? ` ·\u00a0${seatsLine(first).replace(' ', '\u00a0')}` : ''}` : seatsLine(first)), counts, short));
    about.type = 'button';
    about.setAttribute('aria-expanded', String(this.unfolded === id));
    const main = el('div', 'decor-main');
    const more = el('div', 'decor-more');
    const node = el('div', `decor-row${first.giver ? ' is-gift' : ''}`, about, main, more);
    node.dataset.piece = id;
    about.addEventListener('click', () => {
      this.unfolded = this.unfolded === id ? null : id;
      again();
      document.querySelector<HTMLElement>(`.decor-row[data-piece="${id}"] .decor-about`)?.focus({ preventScroll: true });
    });
    const locked = this.actions.readOnly();
    const place = this.button('Place', 'ui-primary', `Place ${name}${from ? ` from ${from}` : ''}`, () => this.actions.place(id, false), locked);
    const find = this.button('Find', 'ui-second is-find', `Find ${name} in the garden`, () => this.actions.find(this.now(id)!.sites[0]!));
    const price = first.price === null ? null : formatExact(first.price);
    const buy = price === null ? null : this.button(el('span', 'decor-buy', el('span', '', 'Buy'), el('span', 'decor-price', icon('icon_materials', '', 'ui-icon-18'), price)), 'ui-buy', `Buy ${name} for ${price} Materials`, () => this.actions.place(id, true), locked);
    let shown = '';
    const update = (p: Piece) => {
      const line = countLine(p);
      if (counts.textContent !== line) counts.textContent = line;
      // In the shop, buying; elsewhere what is put away first, then what stands there, then the shop.
      const can = [...(p.away ? [place] : []), ...(p.sites.length ? [find] : []), ...(buy ? [buy] : [])];
      const lead = this.tab === 'shop' && buy ? buy : can[0]!;
      const open = this.unfolded === id;
      const missing = p.price === null ? 0 : Math.ceil(p.price - this.scene.game.state.materials);
      if (buy) {
        buy.classList.toggle('is-disabled', missing > 0);
        buy.setAttribute('aria-disabled', String(missing > 0 || locked));
      }
      const need = missing > 0 && open ? `${formatExact(missing)} more Materials needed.` : '';
      if (short.textContent !== need) short.textContent = need;
      const key = `${can.indexOf(lead)} ${can.length} ${open}`;
      if (key === shown) return;
      shown = key;
      main.replaceChildren(lead);
      more.replaceChildren(...(open ? can.filter((b) => b !== lead) : []));
    };
    update(first);
    buy?.addEventListener('click', () => {
      // Too dear: the row says by how much.
      if (buy.getAttribute('aria-disabled') !== 'true' || this.unfolded === id) return;
      this.unfolded = id;
      again();
    });
    return { node, update };
  }

  private now(id: string): Piece | undefined {
    return pieces(this.scene.game.state.decor, this.scene.decorShapes, this.content.balance.decorations.shop).find((p) => p.id === id);
  }

  private button(face: string | HTMLElement, look: string, label: string, run: () => void, locked = false): HTMLButtonElement {
    const b = el('button', `ui-button decor-act ${look}`, face);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.disabled = locked;
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') !== 'true') run();
    });
    return b;
  }

  /**
   * Draws the pictures its page and the trail's would show first, one at a time while nothing else
   * goes on: a page is printed as it begins to turn, and they should be on it.
   */
  prepare(): void {
    const { state } = this.scene.game;
    const first = listed(pieces(state.decor, this.scene.decorShapes, this.content.balance.decorations.shop), this.tab, state.decor.recent).slice(0, 8);
    const left = [...first.map((p) => p.id), ...foundOn(this.content.trail)].filter((id) => !this.pictures.has(id) && this.scene.decorShapes[id]);
    // A game that draws all the time is seldom idle: at most this long is waited for it.
    const idle = (run: () => void) => (window.requestIdleCallback ? void window.requestIdleCallback(run, { timeout: 60 }) : void setTimeout(run, 30));
    const next = () => {
      const id = left.shift();
      if (id === undefined) return;
      this.picture(id);
      void this.pictures.get(id)!.drawn.catch(() => {}).then(() => idle(next));
    };
    idle(next);
  }

  /** Its picture, cut once from the map's drawing. */
  picture(id: string, [w, h]: readonly [number, number] = PICTURE): HTMLElement {
    let cut = this.pictures.get(id);
    if (!cut) {
      const made = (cut = this.scene.decorPicture(id, ...PICTURE));
      this.pictures.set(id, made);
      // One that could not be drawn is tried again the next time it is asked for.
      made.drawn.catch(() => this.pictures.delete(id));
    }
    const { canvas, drawn } = cut;
    const copy = document.createElement('canvas');
    [copy.width, copy.height] = [canvas.width, canvas.height];
    // At once if it is there, or as soon as it is; in place of what was shown, never over it.
    const pen = copy.getContext('2d')!;
    pen.globalCompositeOperation = 'copy';
    const show = () => pen.drawImage(canvas, 0, 0);
    show();
    void drawn.then(show, () => {});
    const k = Math.min(w / PICTURE[0], h / PICTURE[1]);
    copy.style.width = `${parseFloat(canvas.style.width) * k}px`;
    copy.style.height = `${parseFloat(canvas.style.height) * k}px`;
    copy.setAttribute('aria-hidden', 'true');
    return copy;
  }
}
