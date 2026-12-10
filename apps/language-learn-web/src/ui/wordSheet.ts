// Bottom sheet with a word's card: spelling, IPA, meaning (in the learner's language, and in
// simple English), example, and "add to my cards".

import { translationOf } from '../data/native';
import type { Word } from '../data/words';
import { speak } from '../speech';
import { addCard, hasCard, removeCard, savedNative } from '../store';
import { append, h, icon } from './dom';
import { foldedTranslation } from './foldedTranslation';

export class WordSheet {
  readonly element: HTMLElement;
  private word: Word | null = null;
  // Kept across re-renders of the same word (adding it to the cards redraws the sheet).
  private translationOpen = false;

  constructor(private readonly onAdded: (word: Word) => void) {
    this.element = h('section', { class: 'sheet', hidden: true, 'aria-live': 'polite' });
  }

  get openWordId(): string | null {
    return this.element.hidden ? null : (this.word?.id ?? null);
  }

  show(word: Word): void {
    this.word = word;
    this.translationOpen = false;
    this.render();
    this.element.hidden = false;
  }

  hide(): void {
    this.element.hidden = true;
  }

  /** Draw the open word again (its translation has just loaded, or another language was picked). */
  refresh(): void {
    if (!this.element.hidden) this.render();
  }

  private render(): void {
    const word = this.word;
    if (!word) return;
    const inDeck = hasCard(word.id);
    const lang = savedNative();
    const translation = translationOf(word.id, lang);
    this.element.replaceChildren();
    append(
      this.element,
      h('div', { class: 'sheet__grip' }),
      h(
        'div',
        { class: 'word__head' },
        h('h2', { class: 'word__en', lang: 'en' }, word.en),
        h('button', { class: 'iconbtn iconbtn--soft', 'aria-label': 'Hear the word', onclick: () => void speak(word.en) }, icon('speaker')),
        h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: () => this.hide() }, icon('close')),
      ),
      h('div', { class: 'word__meta' }, h('span', {}, word.pos), word.ipa ? h('span', { class: 'word__ipa' }, word.ipa) : null),
      translation ? h('p', { class: 'word__native', lang: lang ?? undefined }, translation.meaning) : null,
      h('p', { class: 'word__def' }, word.def),
      word.note ? h('p', { class: 'word__note' }, word.note) : null,
      h(
        'div',
        { class: 'example' },
        h(
          'div',
          { class: 'example__text' },
          h('p', { class: 'example__en', lang: 'en' }, word.example),
          translation
            ? foldedTranslation(translation.example, lang, 'example__native', this.translationOpen, (open) => {
                this.translationOpen = open;
              })
            : null,
        ),
        h('button', { class: 'iconbtn iconbtn--soft', 'aria-label': 'Hear the example', onclick: () => void speak(word.example) }, icon('speaker')),
      ),
      h(
        'div',
        { class: 'word__actions' },
        inDeck
          ? h('button', { class: 'btn btn--secondary', disabled: true }, icon('check'), 'In your cards')
          : h(
              'button',
              {
                class: 'btn btn--primary',
                onclick: () => {
                  addCard(word);
                  this.onAdded(word);
                  this.render();
                },
              },
              icon('plus'),
              'Add to cards',
            ),
        inDeck
          ? h('button', { class: 'btn btn--ghost btn--sm', onclick: () => { removeCard(word.id); this.render(); } }, 'Remove')
          : null,
      ),
    );
  }
}
