// The word book: a list of every saved card, newest first, English only; tapping one opens it
// with its meaning and example. Nothing is read aloud until the learner taps a speaker.
// No review schedule, no right or wrong.

import { translationOf, type Translation } from '../data/native';
import { cardWord, findWord, type CardWord } from '../data/words';
import { WORDS as VILLAGE_WORDS } from '../scenes/village/words';
import { speak } from '../speech';
import { allCards, removeCard, savedNative, type Card } from '../store';
import { h, icon } from './dom';
import { foldedTranslation } from './foldedTranslation';

const VILLAGE_BY_ID = new Map(VILLAGE_WORDS.map((word) => [word.id, word]));

/** The card's word: kept on the card, or (cards saved before there were scenes) a village word. */
function wordOf(card: Card): CardWord {
  if (card.word?.def) return card.word;
  // Cards saved while meanings were in Chinese have no def: take the word as this page knows
  // it, or else keep the saved copy without its old meaning.
  const word = findWord(card.wordId) ?? VILLAGE_BY_ID.get(card.wordId);
  if (word) return cardWord(word);
  if (card.word) return { en: card.word.en, ipa: card.word.ipa, pos: card.word.pos, def: '', example: card.word.example };
  return { en: card.wordId, pos: 'n.', def: '', example: '' };
}

/** The card's word in the learner's language: as saved on the card, else as this page knows
 *  it, else (cards saved while the site was in Chinese) the Chinese it kept. */
function nativeOf(card: Card, word: CardWord): Translation | undefined {
  const lang = savedNative();
  if (!lang) return undefined;
  if (word.native?.lang === lang) return word.native;
  const loaded = translationOf(card.wordId, lang);
  if (loaded) return loaded;
  const legacy = card.word as { zh?: string; exampleZh?: string } | undefined;
  if (lang === 'zh-CN' && legacy?.zh) return { meaning: legacy.zh, example: legacy.exampleZh ?? '' };
  return undefined;
}

export class WordBook {
  readonly element: HTMLElement;
  private readonly modal: HTMLElement;
  private cards: Card[] = [];
  /** The card opened from the list; null while the list shows. */
  private opened: Card | null = null;

  constructor(private readonly onClose: () => void) {
    this.modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Word cards' });
    this.element = h('div', { class: 'modal-layer', hidden: true }, h('div', { class: 'scrim', onclick: () => this.close() }), this.modal);
    document.addEventListener('keydown', (event) => {
      if (this.element.hidden || event.key !== 'Escape') return;
      // Out of an opened card first, then out of the book.
      if (this.opened) this.showList();
      else this.close();
    });
  }

  open(): void {
    this.cards = allCards();
    this.opened = null;
    this.element.hidden = false;
    this.render();
  }

  close(): void {
    this.element.hidden = true;
    this.onClose();
  }

  private openCard(card: Card): void {
    this.opened = card;
    this.render();
    this.modal.scrollTop = 0;
  }

  private showList(): void {
    this.opened = null;
    this.render();
  }

  private remove(card: Card): void {
    removeCard(card.wordId);
    this.cards = allCards();
    this.showList();
  }

  private render(): void {
    const closeButton = h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: () => this.close() }, icon('close'));
    if (this.opened) {
      this.renderCard(this.opened, closeButton);
      return;
    }
    const head = h('div', { class: 'modal__head' }, h('h2', { class: 'modal__title' }, 'Word cards'), closeButton);
    if (!this.cards.length) {
      this.modal.replaceChildren(
        head,
        h(
          'div',
          { class: 'review__empty' },
          h('strong', {}, 'No word cards yet'),
          h('p', {}, 'Tap anything in a scene. When you like a word, tap “Add to cards”.'),
          h('button', { class: 'btn btn--primary btn--block', onclick: () => this.close() }, 'Back to the scene'),
        ),
      );
      return;
    }
    const count = this.cards.length;
    this.modal.replaceChildren(
      head,
      h('div', { class: 'review__progress' }, count === 1 ? '1 word' : `${count} words`),
      h(
        'ul',
        { class: 'deck' },
        ...this.cards.map((card) => {
          const word = wordOf(card);
          return h(
            'li',
            { class: 'deck__row' },
            h('button', { class: 'iconbtn', 'aria-label': `Listen to ${word.en}`, onclick: () => void speak(word.en) }, icon('speaker')),
            h('button', { class: 'deck__item', onclick: () => this.openCard(card) }, h('span', { class: 'en', lang: 'en' }, word.en), icon('next')),
          );
        }),
      ),
    );
  }

  /** One card, everything on it at once: the word, its meaning in the learner's language,
   *  the English definition and the example. */
  private renderCard(card: Card, closeButton: HTMLElement): void {
    const word = wordOf(card);
    const native = nativeOf(card, word);
    this.modal.replaceChildren(
      h(
        'div',
        { class: 'modal__head' },
        h('button', { class: 'btn btn--ghost btn--sm wordbook__back', onclick: () => this.showList() }, icon('back'), 'All cards'),
        closeButton,
      ),
      h(
        'div',
        { class: 'flashcard flashcard--open' },
        h('span', { class: 'flashcard__en', lang: 'en' }, word.en),
        h('span', { class: 'flashcard__hint' }, word.ipa ? `${word.pos} ${word.ipa}` : word.pos),
        native ? h('span', { class: 'flashcard__native' }, native.meaning) : null,
        word.def ? h('span', { class: 'flashcard__def' }, word.def) : null,
        word.example ? h('p', { class: 'flashcard__example', lang: 'en' }, word.example) : null,
        native?.example ? foldedTranslation(native.example, savedNative(), 'flashcard__extr') : null,
      ),
      h('div', { class: 'review__grade' }, h('button', { class: 'btn btn--secondary', onclick: () => void speak(word.en) }, icon('speaker'), 'Listen')),
      h('button', { class: 'btn btn--ghost btn--sm wordbook__remove', onclick: () => this.remove(card) }, 'Remove from my cards'),
    );
  }
}
