import { visitorsData } from '../content/artData';
import type { Content } from '../content/types';
import type { MapScene } from '../render/scene';
import type { GameEvent } from '../sim/game';
import type { Guest } from '../sim/visitors';
import { el, icon } from './dom';
import { Q } from './motion';
import type { Rect } from './nameplates';
import type { OpenSheet, Sheets } from './sheet';
import { lineOf, receipt, termsOf } from './visitorWords';

// The visitor at the arch (D-130; Astra's design): its name over it on the map, and the loose note
// a tap opens. Hello, then what it asks, then thanks. Reading is free, and Later leaves everything
// as it was: only Trade and Say goodbye do anything.

const GLIDE_MS = 280;
/** The guest keeps this much room about it over the note, CSS px. */
const ROOM = 14;
/** The name stands over the guest, or higher where a kid is in the way, CSS px. */
const LIFTS = [3, 15, 27] as const;

export interface VisitorDeps {
  scene: MapScene;
  content: Content;
  sheets: Sheets;
  picture: (id: string, size: readonly [number, number]) => HTMLElement;
  readOnly: () => boolean;
  reducedMotion: boolean;
  /** The note came, went, or is as tall as something else now. */
  changed: () => void;
  openDecorations: (id: string) => void;
  openWishes: () => void;
  /** Kids to choose from for its favour. */
  chooseKid: (ids: number[]) => void;
}

type View = 'hello' | 'terms' | 'pass' | 'thanks' | 'leaving';

export class VisitorNote {
  /** Its name on the map. A tap reaches it through the map; a keyboard reaches the button. */
  readonly plate = el('button', 'visitor-plate');
  private sheet: OpenSheet | null = null;
  private view: View = 'hello';
  /** Who the note is about, as it was when it opened: thanks outlast the visit. */
  private guest: Guest | null = null;
  private shown = '';
  private sent = false;
  private top = 0;
  private glide: { from: { x: number; y: number }; to: { x: number; y: number }; at: number } | null = null;
  /** Its favour was done on the map: the next tap brings its thanks. */
  private owesThanks = false;
  private plateRect: Rect | null = null;

  constructor(private readonly deps: VisitorDeps) {
    this.plate.type = 'button';
    this.plate.hidden = true;
    this.plate.addEventListener('click', () => this.open());
  }

  private get here(): Guest | null {
    return this.deps.scene.game.state.visitors.here;
  }

  nameOf(who: string): string {
    return visitorsData?.visitors[who]?.name ?? who;
  }

  open(): void {
    const { here } = this;
    const art = here && visitorsData?.visitors[here.who];
    if (!here || !art || this.deps.readOnly() || this.deps.scene.dragging) return;
    this.view = here.left !== null ? (this.owesThanks ? 'thanks' : 'leaving') : here.asked ? 'terms' : 'hello';
    this.owesThanks = false;
    this.guest = { ...here };
    this.shown = '';
    this.live = null;
    this.top = 0;
    this.sent = false;
    this.sheet = this.deps.sheets.open(
      {
        key: 'visitor',
        title: `${art.name} ${art.kind}`,
        look: 'note',
        requestedHeight: 560,
        update: () => this.update(),
        onEscape: () => this.stepBack(),
        onClose: () => {
          this.sheet = null;
          this.glide = null;
          this.deps.changed();
        },
      },
      this.plate,
    );
    this.update();
  }

  /** What the note was showing, for coming back after the return summary. */
  snapshot(): { who: string; view: View } | null {
    return this.sheet && this.guest ? { who: this.guest.who, view: this.view } : null;
  }

  /** The note again, on the page it was on, if its guest is still here (Codex review). */
  restore({ who, view }: { who: string; view: View }): void {
    if (this.here?.who !== who) return;
    if (view === 'thanks') this.owesThanks = true;
    this.open();
    if (view === 'pass' && this.view === 'terms') this.show('pass');
  }

  /** Android Back and Escape: from "Let Pip go on?" back to its terms. */
  stepBack(): boolean {
    if (!this.sheet || this.view !== 'pass') return false;
    this.show('terms');
    return true;
  }

  /** The commands' answers. Returns those the note has said. */
  onStep(events: readonly GameEvent[]): GameEvent[] {
    const mine: GameEvent[] = [];
    for (const e of events) {
      if (e.type === 'visitorCame' || e.type === 'visitorLeft') this.owesThanks = false;
      if (e.type === 'rejected' && e.command === 'visitor') {
        this.sent = false;
        this.shown = '';
        mine.push(e);
      } else if (e.type === 'visitorDone') {
        const open = this.sheet && this.guest?.who === e.who;
        if (!open) this.owesThanks = !e.passed;
        else {
          mine.push(e);
          if (e.passed) this.deps.sheets.close();
          else this.show('thanks');
        }
      }
    }
    return mine;
  }

  /** Each frame: the name goes with the guest. `kids`: where they are; `taken`: what it keeps clear of. */
  follow(kids: readonly { box: Rect; held: boolean }[], band: Rect, taken: readonly Rect[]): Rect | null {
    const v = this.deps.scene.visitorOnScreen();
    const busy = !v?.ready || this.deps.sheets.isOpen || this.deps.scene.dragging || this.deps.scene.decorating.on;
    this.plateRect = null;
    if (!busy) {
      const name = this.nameOf(v.who);
      if (this.plate.textContent !== name) {
        this.plate.replaceChildren(el('bdi', '', name));
        this.plate.setAttribute('aria-label', `${name} is at the flower arch. Say hello`);
      }
      this.plate.hidden = false;
      const [w, h] = [this.plate.offsetWidth, this.plate.offsetHeight];
      const x = v.x + (v.left + v.right - 2 * v.x) / 2;
      for (const lift of LIFTS) {
        const r = { left: x - w / 2, right: x + w / 2, top: v.top - lift - h, bottom: v.top - lift };
        if (r.left < band.left || r.right > band.right || r.top < band.top || r.bottom > band.bottom) continue;
        if ([...kids.map((k) => k.box), ...taken].some((b) => r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom)) continue;
        this.plateRect = r;
        this.plate.style.transform = `translate(${Math.round(r.left)}px, ${Math.round(r.top)}px)`;
        break;
      }
    }
    // Out of the way it is not seen, but a keyboard still finds it while its guest is on the screen.
    this.plate.hidden = busy;
    this.plate.classList.toggle('is-covered', !this.plateRect);
    return this.plateRect;
  }

  /** Whether a point on the screen is on its name. */
  plateAt(x: number, y: number): boolean {
    const r = this.plateRect;
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  private show(view: View): void {
    this.view = view;
    this.shown = '';
    this.live = null;
    this.sent = false;
    this.update();
    // What was pressed is gone: the reader starts at the top of what is new.
    this.root?.querySelector<HTMLElement>('.sheet-title')?.focus({ preventScroll: true });
  }

  /** The terms on the page, and how to write new ones over them; false: they are of another shape. */
  private live: { view: View; who: string; write: (terms: ReturnType<typeof termsOf>) => boolean } | null = null;

  private get root(): HTMLElement | null {
    return this.sheet?.body.closest<HTMLElement>('.sheet') ?? null;
  }

  private command(act: 'ask' | 'deal' | 'pass'): void {
    if (this.guest) this.deps.scene.command({ type: 'visitor', who: this.guest.who, act });
  }

  private act(face: string, look: string, run: () => void, label?: string): HTMLButtonElement {
    const b = el('button', `ui-button ${look}`, el('span', '', face));
    b.type = 'button';
    b.dataset.act = face;
    if (label && label !== face) b.setAttribute('aria-label', label);
    b.addEventListener('click', run);
    return b;
  }

  private update(): void {
    const { sheet, guest } = this;
    if (!sheet || !guest) return;
    this.render(sheet, guest);
    this.settle();
  }

  private render(sheet: OpenSheet, guest: Guest): void {
    const { scene, content, sheets } = this.deps;
    const art = visitorsData!.visitors[guest.who]!;
    const { business, gift } = content.balance.visitors.guests[guest.who]!;
    const say = (beat: 'arrival' | 'asking' | 'thanks' | 'leaving') => el('p', 'visitor-says', `“${lineOf(art, guest, beat, business.kind)}”`);
    const { state } = scene.game;
    const terms = this.view === 'terms' ? termsOf(content, state, guest, art.name, scene.decorShapes, scene.game.canGiveClue) : null;
    const key = `${this.view}|${this.sent}|${terms ? JSON.stringify(terms) : ''}`;
    if (key === this.shown) return;
    this.shown = key;
    // The same terms with other numbers: written over, so a press on a button is never lost (Codex review).
    if (terms && this.live?.view === this.view && this.live.who === guest.who && this.live.write(terms)) return;
    this.live = null;
    const held = (document.activeElement as HTMLElement | null)?.dataset.act;
    const close = () => sheets.close();
    const picture = (p: { icon: string } | { piece: string }, size: readonly [number, number]) => el('span', 'visitor-picture', 'icon' in p ? icon(p.icon, '', 'ui-icon-48') : this.deps.picture(p.piece, size));
    const body: HTMLElement[] = [];
    const foot: HTMLElement[] = [];
    let title = `${art.name} ${art.kind}`;
    let pass: HTMLElement | null = null;
    if (this.view === 'hello') {
      const face = scene.visitorPicture(guest.who, 92, 84);
      face.setAttribute('aria-hidden', 'true');
      body.push(el('div', 'visitor-hello', face, say('arrival')));
      foot.push(this.act('Later', 'ui-second', close), this.act('Have a look', 'ui-primary', () => {
        this.command('ask');
        this.show('terms');
      }));
    } else if (terms) {
      pass = this.act('Pass', 'ui-link visitor-pass', () => this.show('pass'), `Pass on ${art.name}’s offer`);
      const rows = terms.rows.map((r) => ({ title: el('strong', '', r.title), line: el('span', '', r.line), picture: r.picture }));
      const last = el('p', 'visitor-foot', terms.foot);
      body.push(say('asking'), el('div', 'visitor-rows', ...rows.map((r) => el('div', 'visitor-row', picture(r.picture, [48, 48]), el('div', '', r.title, r.line)))), last);
      let to = terms.go;
      const go = this.act(terms.act.face, 'ui-primary', () => this.go(to), terms.act.label);
      go.disabled = !terms.act.ready || this.sent;
      this.live = {
        view: this.view,
        who: guest.who,
        write: (now) => {
          if (JSON.stringify(now.rows.map((r) => r.picture)) !== JSON.stringify(rows.map((r) => r.picture)) || now.act.face !== terms.act.face || now.act.label !== terms.act.label) return false;
          now.rows.forEach((r, i) => {
            rows[i]!.title.textContent = r.title;
            rows[i]!.line.textContent = r.line;
          });
          last.textContent = now.foot;
          to = now.go;
          go.disabled = !now.act.ready || this.sent;
          return true;
        },
      };
      foot.push(this.act('Later', 'ui-second', close), go);
    } else if (this.view === 'pass') {
      title = `Let ${art.name} go on?`;
      body.push(el('p', 'visitor-says', `${art.name} can bring this again.`));
      const bye = this.act('Say goodbye', 'ui-primary', () => {
        this.command('pass');
        this.sent = true;
      });
      bye.disabled = this.sent;
      foot.push(this.act('Keep waiting', 'ui-second', () => this.show('terms')), bye);
    } else if (this.view === 'thanks') {
      body.push(el('div', 'visitor-gift', picture(gift ? { piece: gift } : { icon: 'icon_clue' }, [66, 66])), say('thanks'));
      body.push(el('p', 'visitor-item', gift ? (scene.decorShapes[gift]?.name ?? gift) : 'One earned clue'), el('p', 'visitor-foot', gift ? receipt(content, state, guest.who, art.name) : 'Filed in Wishes and clues'));
      foot.push(this.act('Goodbye', 'ui-second', close), gift ? this.act('Decorations', 'ui-primary', () => this.leaveFor(() => this.deps.openDecorations(gift))) : this.act('Wishes and clues', 'ui-primary', () => this.leaveFor(() => this.deps.openWishes())));
    } else {
      body.push(say('leaving'));
      foot.push(this.act('See you soon', 'ui-primary', close));
    }
    sheet.setTitle(title);
    sheet.actions.replaceChildren(...(pass ? [pass] : []));
    sheet.body.replaceChildren(...body);
    sheet.footer.replaceChildren(...foot);
    if (held) this.root?.querySelector<HTMLElement>(`[data-act="${held}"]`)?.focus({ preventScroll: true });
  }

  private go(to: ReturnType<typeof termsOf>['go']): void {
    if (to === 'deal') {
      this.command('deal');
      this.sent = true;
    } else if ('feed' in to) this.leaveFor(() => this.deps.chooseKid(to.feed));
    else {
      const at = this.deps.scene.game.state.decor.placed[to.seat];
      this.deps.sheets.close();
      if (at) this.deps.scene.showAt(at.x, at.y);
    }
  }

  private leaveFor(open: () => void): void {
    this.deps.sheets.close(false, true);
    open();
  }

  /** The guest stands in full view over the note: the map moves only if it doesn't. */
  private settle(): void {
    const { scene, sheets, reducedMotion } = this.deps;
    const top = sheets.noteTop;
    if (top !== null && top !== this.top) {
      this.top = top;
      this.deps.changed();
      const v = scene.visitorOnScreen();
      const to = scene.visitorSpot(); // null once it is on its way out, though still in the picture
      const band = scene.playBand;
      if (v && to && (v.left < ROOM || v.right > window.innerWidth - ROOM || v.top < band.top + ROOM || v.bottom > band.bottom - ROOM)) {
        this.glide = { from: scene.bandCentre(), to, at: performance.now() };
      }
    }
    if (!this.glide) return;
    const { from, to, at } = this.glide;
    const u = reducedMotion ? 1 : Q(performance.now() - at, 0, GLIDE_MS);
    scene.showAt(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u);
    if (u >= 1) this.glide = null;
  }
}
