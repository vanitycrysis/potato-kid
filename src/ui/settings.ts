import type { SettingsStore } from '../save/settings';
import { replayButton } from './notebook';
import { el, icon } from './dom';
import type { Sheets } from './sheet';

// The Settings sheet (docs/archive/GUI_MVP.md §11, Codex's design, D-036). Choices apply and are
// stored at once; every way of closing keeps them. There is no audio yet, so nothing plays.

export function openSettings(sheets: Sheets, store: SettingsStore, launcher: HTMLElement | null, scrollTop = 0, replay?: (launcher: HTMLElement) => void): void {
  const s = sheets.open({ key: 'settings', title: 'Settings', requestedHeight: 715 }, launcher);
  s.setSubtitle('Make the garden your own.');

  /** A switch: a knob that slides over its On or Off. */
  const flip = (id: string, label: string, onFlip: () => void) => {
    const word = el('span', 'settings-switch-word');
    const b = el('button', 'settings-switch', word, el('span', 'settings-knob'));
    b.type = 'button';
    b.id = id;
    b.setAttribute('role', 'switch');
    const name = el('label', 'settings-label', label);
    name.htmlFor = id;
    name.id = `${id}-label`;
    b.setAttribute('aria-labelledby', name.id);
    b.addEventListener('click', onFlip);
    return {
      name,
      b,
      show: (on: boolean) => {
        b.setAttribute('aria-checked', String(on));
        word.textContent = on ? 'On' : 'Off';
      },
    };
  };
  const audioIcon = el('span', 'settings-audio-icon');
  const audio = flip('settings-audio', 'Audio', () => {
    store.set({ audio: !store.value.audio });
    render();
  });
  const audioRow = el('div', 'settings-row settings-audio', audioIcon, audio.name, audio.b);

  const slider = (key: 'music' | 'sfx', label: string) => {
    const value = el('span', 'settings-value');
    const input = el('input', 'settings-slider');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    input.id = `settings-${key}`;
    const name = el('label', 'settings-slider-label', label);
    name.htmlFor = input.id;
    const show = () => {
      const v = store.value[key];
      input.value = String(v);
      value.textContent = `${v}%`;
      input.setAttribute('aria-valuetext', `${v}%`);
      input.style.setProperty('--fill', String(v / 100));
    };
    input.addEventListener('input', () => {
      store.set({ [key]: Number(input.value) });
      show();
    });
    const section = el('div', 'settings-section', el('div', 'settings-slider-head', name, value), input);
    return { section, input, show };
  };
  const music = slider('music', 'Music');
  const sfx = slider('sfx', 'Sound effects');

  const render = () => {
    const on = store.value.audio;
    audioIcon.replaceChildren(icon(on ? 'icon_audio_on' : 'icon_audio_off', '', 'settings-speaker'));
    audio.show(on);
    // Off disables the sliders; their values stay where they were (GUI_MVP §11).
    for (const x of [music, sfx]) {
      x.input.disabled = !on;
      x.section.classList.toggle('is-off', !on);
      x.show();
    }
  };
  // Nicknames on the map (D-091, §27.7).
  const names = flip('settings-nicknames', 'Show nicknames on the map', () => {
    store.set({ showNicknames: !store.value.showNicknames });
    names.show(store.value.showNicknames);
  });
  names.show(store.value.showNicknames);
  const namesRow = el('div', 'settings-row settings-nicknames', names.name, names.b);

  s.body.append(audioRow, music.section, sfx.section, namesRow);
  // Under the preferences, the tutorial again (D-078, §23.3).
  if (replay) s.body.append(replayButton(replay));
  const done = el('button', 'ui-button ui-primary sheet-action', el('span', 'action-label', 'Done'));
  done.type = 'button';
  done.addEventListener('click', () => sheets.close());
  s.footer.append(done);
  render();
  s.scrollTo(scrollTop);
}
