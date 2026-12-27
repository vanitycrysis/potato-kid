export interface Turn {
  active: boolean;
  readonly from?: HTMLElement;
  readonly to: HTMLElement;
  finish(): void;
  /** Called after each frame of the turn. */
  drawn?: () => void;
}
/** Prints a page ahead of its turn. */
export function preparePage(page: HTMLElement, css?: string): Promise<unknown> | undefined;
/** `cover`: from the hinge to the cover's left edge; `rings`: their centres from the page's top. In CSS px. */
export function turnPage(oldPage: HTMLElement, newPage: HTMLElement, direction: 'forward' | 'back', duration?: number, binding?: { cover: number; rings: number[] }): Turn;
/** `copy` shows what the picture `live` does, which has it loaded already. */
export function sameAs(copy: HTMLImageElement, live: HTMLImageElement): void;
/** Embeds the pictures under `root` ahead of the turn that prints them. */
export function keepPictures(root: HTMLElement): void;
/** How the ribbons at the book's foot come and go with a page that has none. */
export function footerState(turn: Turn, grids: HTMLElement[], at?: { left?: number; line?: number; width?: number }): { hidden: boolean; cssText: string; edge: number | null };
