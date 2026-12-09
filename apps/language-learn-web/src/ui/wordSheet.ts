// Bottom sheet with a word's card: spelling, IPA, meaning, example, and "add to my cards".

import type { Word } from '../data/words';
import { speak } from '../speech';
import { addCard, hasCard, removeCard } from '../store';
import { append, h, icon } from './dom';

export class WordSheet {
  readonly element: HTMLElement;
  private word: Word | null = null;

  constructor(private readonly onAdded: (word: Word) => void) {
    this.element = h('section', { class: 'sheet', hidden: true, 'aria-live': 'polite' });
  }

  get openWordId(): string | null {
    return this.element.hidden ? null : (this.word?.id ?? null);
  }

  show(word: Word): void {
    this.word = word;
    this.render();
    this.element.hidden = false;
  }

  hide(): void {
    this.element.hidden = true;
  }

  private render(): void {
    const word = this.word;
    if (!word) return;
    const inDeck = hasCard(word.id);
    this.element.replaceChildren();
    append(
      this.element,
      h('div', { class: 'sheet__grip' }),
      h(
        'div',
        { class: 'word__head' },
        h('h2', { class: 'word__en', lang: 'en' }, word.en),
        h('button', { class: 'iconbtn iconbtn--soft', 'aria-label': '朗读单词', onclick: () => void speak(word.en) }, icon('speaker')),
        h('button', { class: 'iconbtn', 'aria-label': '关闭', onclick: () => this.hide() }, icon('close')),
      ),
      h('div', { class: 'word__meta' }, h('span', {}, word.pos), word.ipa ? h('span', { class: 'word__ipa' }, word.ipa) : null),
      h('p', { class: 'word__zh' }, word.zh),
      word.note ? h('p', { class: 'word__note' }, word.note) : null,
      h(
        'div',
        { class: 'example' },
        h(
          'div',
          { class: 'example__text' },
          h('p', { class: 'example__en', lang: 'en' }, word.example),
          h('p', { class: 'example__zh' }, word.exampleZh),
        ),
        h('button', { class: 'iconbtn iconbtn--soft', 'aria-label': '朗读例句', onclick: () => void speak(word.example) }, icon('speaker')),
      ),
      h(
        'div',
        { class: 'word__actions' },
        inDeck
          ? h('button', { class: 'btn btn--secondary', disabled: true }, icon('check'), '已在词卡里')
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
              '加入词卡',
            ),
        inDeck
          ? h('button', { class: 'btn btn--ghost btn--sm', onclick: () => { removeCard(word.id); this.render(); } }, '移出')
          : null,
      ),
    );
  }
}
