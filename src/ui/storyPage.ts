import { friendWords, kidRig } from '../content/artData';
import type { Content, KidId } from '../content/types';
import { el, icon } from './dom';
import { portrait } from './portrait';
import type { Sheets } from './sheet';

export interface StorySnapshot {
  type: KidId;
  back: { label: string; run: () => void };
}

/** A kind's story (D-130), the gift of its third heart: a page of its own, with the way back to where it was opened. */
export class StoryPage {
  private shown: StorySnapshot | null = null;

  constructor(
    private readonly content: Content,
    private readonly sheets: Sheets,
  ) {}

  snapshot(): StorySnapshot | null {
    return this.shown;
  }

  open(type: KidId, launcher: HTMLElement | null, back: StorySnapshot['back'], scrollTop = 0): void {
    const words = friendWords?.kinds[type];
    if (!words) return;
    const name = this.content.kids.find((k) => k.id === type)?.name ?? type;
    // Back where it was opened, on the button that opened it.
    const goBack = () => {
      this.sheets.asPage();
      back.run();
      document.querySelector<HTMLElement>('.sheet .friendship-story')?.focus({ preventScroll: true });
    };
    this.sheets.asPage({ label: back.label, run: goBack });
    const mine: StorySnapshot = { type, back };
    const sheet = this.sheets.open(
      {
        key: 'story',
        title: 'A story',
        requestedHeight: 794,
        onEscape: () => {
          goBack();
          return true;
        },
        onClose: () => {
          if (this.shown === mine) this.shown = null;
        },
      },
      launcher,
    );
    this.shown = mine;
    sheet.body.append(
      el('div', 'story-picture', portrait(kidRig!, type, 156, undefined, undefined, { sleeve: false }), icon('icon_story', '', '')),
      el('h3', 'story-name', name),
      el('p', 'story-words', words.story),
      el('div', 'story-end', icon('ui_book_flower', '', '')),
    );
    sheet.scrollTo(scrollTop);
  }
}
