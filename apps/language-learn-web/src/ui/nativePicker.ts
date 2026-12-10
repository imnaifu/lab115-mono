// Picking the learner's own language (home page, start card, character menu): word cards give
// meanings in it. A row of choices, each named in its own language.

import { NATIVE_LANGS, type NativeLang } from '../data/native';
import { h } from './dom';

export interface NativePicker {
  element: HTMLElement;
  /** Mark the current pick (one may come from the account after the picker is shown). */
  show(selected: NativeLang | null): void;
}

export function createNativePicker(label: string, onPick: (lang: NativeLang) => void): NativePicker {
  const items = NATIVE_LANGS.map((lang) =>
    h('button', { class: 'langs__item', role: 'radio', lang: lang.id, 'data-lang': lang.id, onclick: () => onPick(lang.id) }, lang.label),
  );
  const element = h(
    'div',
    { class: 'langs' },
    h('p', { class: 'langs__label' }, label),
    h('div', { class: 'langs__row', role: 'radiogroup', 'aria-label': label }, ...items),
  );
  return {
    element,
    show(selected) {
      for (const item of items) item.setAttribute('aria-checked', String(item.dataset.lang === selected));
    },
  };
}
