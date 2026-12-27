import { kidRig } from '../content/artData';
import type { Content } from '../content/types';
import type { MapScene } from '../render/scene';
import { el, icon } from './dom';
import { portrait } from './portrait';
import type { Sheets } from './sheet';
import { wishIcon } from './wishBubbles';
import { clueParts, foundRow, wishLine } from './wishCards';

/**
 * "Wishes and clues", a page of the Notebook (D-130): who would like what now, the clues to
 * recipes not found, and the ones found with a clue's help. A wish opens its kid.
 */
export class WishesPage {
  constructor(
    private readonly scene: MapScene,
    private readonly content: Content,
    private readonly sheets: Sheets,
    private readonly openKid: (kidId: number, launcher: HTMLElement | null, back: { label: string; go: () => void }) => void,
    /** Opens this page again, as a page of the Notebook, where it was. */
    private readonly reopen: (launcher: HTMLElement | null, scrollTop: number) => void,
  ) {}

  open(launcher: HTMLElement | null, scrollTop = 0): void {
    let shown = '';
    const update = () => {
      const { wishes, discoveredRecipes, world, fields } = this.scene.game.state;
      const names = wishes.open.map((w) => [...world.kids, ...fields.flatMap((f) => f.workers)].find((k) => k.id === w.kidId)?.name ?? null);
      const key = JSON.stringify([wishes.open, names, wishes.clues, discoveredRecipes.length]);
      if (key === shown) return;
      // What had the focus is made anew: the title takes it.
      const lost = shown !== '' && sheet.body.contains(document.activeElement);
      const at = this.sheets.snapshot()?.scrollTop ?? 0;
      const first = shown === '';
      shown = key;
      sheet.body.replaceChildren(...this.contents(launcher, names));
      if (!first) sheet.scrollTo(at);
      if (lost) sheet.body.closest('.sheet')?.querySelector<HTMLElement>('.sheet-title')?.focus({ preventScroll: true });
    };
    const sheet = this.sheets.open({ key: 'wishes', title: 'Wishes and clues', requestedHeight: 794, update }, launcher);
    update();
    sheet.scrollTo(scrollTop);
  }

  private contents(launcher: HTMLElement | null, names: readonly (string | null)[]): HTMLElement[] {
    const { wishes, discoveredRecipes } = this.scene.game.state;
    const typeName = (t: string) => this.content.kids.find((k) => k.id === t)?.name ?? t;
    const entries = wishes.open.map((w, i) => {
      const b = el('button', 'wish-entry', portrait(kidRig!, w.type, 56), el('span', 'wish-entry-text', el('strong', '', names[i] ?? typeName(w.type)), el('span', '', wishLine(this.content, w))), icon(wishIcon(w.want), '', 'wish-entry-icon'));
      b.type = 'button';
      b.dataset.kid = String(w.kidId);
      b.addEventListener('click', () => {
        const at = this.sheets.snapshot()?.scrollTop ?? 0;
        this.openKid(w.kidId, launcher, { label: 'Back to Wishes and clues', go: () => this.reopen(launcher, at) });
      });
      return b;
    });
    const found = new Set(discoveredRecipes);
    // The newest first.
    const clues = [...wishes.clues].reverse();
    const open = clues.filter((c) => !found.has(c.recipe)).map((c) => el('div', 'clue-card', ...clueParts(this.content, c)));
    const done = clues.filter((c) => found.has(c.recipe)).flatMap((c) => foundRow(this.content, c) ?? []);
    const started = discoveredRecipes.length > 0;
    const section = (glyph: string, title: string) => el('h3', 'wish-heading', icon(glyph, '', 'ui-icon-32'), title);
    const wishesPart = entries.length
      ? [section('icon_wish', 'Open wishes'), ...entries]
      : [
          ...(clues.length ? [] : [el('div', 'wish-empty-art', icon('icon_wish', '', 'wish-empty-cloud'), portrait(kidRig!, 'plain', 164))]),
          el('h3', 'wish-empty-title', started ? 'No open wishes' : 'No wishes yet'),
          el('p', 'wish-empty-text', started ? 'Look for a little bubble over a kid in the garden.' : 'After your first fusion, look for a little bubble over a kid in the garden.'),
        ];
    if (!clues.length) {
      const help = 'Grant a wish to get a clue about two kids you can put together. Your clues stay here.';
      return [...wishesPart, el('div', 'wish-help', icon('icon_clue', '', 'wish-help-icon'), el('div', '', el('h3', 'wish-title is-small', 'A clue for a wish'), el('p', '', help)))];
    }
    return [...wishesPart, section('icon_clue', 'Recipe clues'), ...(open.length ? open : [el('p', 'wish-empty-text', 'Every clue is solved. Grant a wish for more.')]), ...done];
  }
}
