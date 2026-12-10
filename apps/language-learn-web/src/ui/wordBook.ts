// The word book: every saved card, newest first. One card at a time (the word, tap to flip for
// its meaning and example) plus the list of all of them. No review schedule, no right or wrong.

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

/** The first of several meanings ("门；大门" → "门"), for the list of cards. */
function shortMeaning(translation: Translation | undefined): string {
  return translation ? translation.meaning.split('；')[0] : '';
}

export class WordBook {
  readonly element: HTMLElement;
  private readonly modal: HTMLElement;
  private cards: Card[] = [];
  private index = 0;
  private flipped = false;

  constructor(private readonly onClose: () => void) {
    this.modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Word cards' });
    this.element = h('div', { class: 'modal-layer', hidden: true }, h('div', { class: 'scrim', onclick: () => this.close() }), this.modal);
    document.addEventListener('keydown', (event) => {
      if (this.element.hidden) return;
      if (event.key === 'Escape') this.close();
      if (!this.cards.length) return;
      if (event.key === ' ') {
        event.preventDefault();
        this.flipped = !this.flipped;
        this.render();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.show(this.index - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.show(this.index + 1);
      }
    });
  }

  open(): void {
    this.cards = allCards();
    this.index = 0;
    this.flipped = false;
    this.element.hidden = false;
    this.render();
    this.speakCurrent();
  }

  close(): void {
    this.element.hidden = true;
    this.onClose();
  }

  /** Go to a card (wrapping around at either end), front side up. */
  private show(index: number): void {
    if (!this.cards.length) return;
    this.index = (index + this.cards.length) % this.cards.length;
    this.flipped = false;
    this.render();
    this.speakCurrent();
  }

  private speakCurrent(): void {
    const card = this.cards[this.index];
    if (card) void speak(wordOf(card).en);
  }

  private remove(card: Card): void {
    removeCard(card.wordId);
    this.cards = allCards();
    // The next card slides into the removed one's place (or the last one, at the end).
    this.index = Math.min(this.index, Math.max(this.cards.length - 1, 0));
    this.flipped = false;
    this.render();
  }

  private render(): void {
    const head = h(
      'div',
      { class: 'modal__head' },
      h('h2', { class: 'modal__title' }, 'Word cards'),
      h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: () => this.close() }, icon('close')),
    );
    const card = this.cards[this.index];
    if (!card) {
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

    const word = wordOf(card);
    const native = nativeOf(card, word);
    const face = this.flipped
      ? h(
          'div',
          { class: 'flashcard', role: 'button', tabindex: '0', 'aria-label': 'Show the word only', onclick: () => { this.flipped = false; this.render(); } },
          h('span', { class: 'flashcard__en', lang: 'en' }, word.en),
          h('span', { class: 'flashcard__hint' }, word.ipa ? `${word.pos} ${word.ipa}` : word.pos),
          native ? h('span', { class: 'flashcard__native' }, native.meaning) : null,
          word.def ? h('span', { class: 'flashcard__def' }, word.def) : null,
          word.example ? h('p', { class: 'flashcard__example', lang: 'en' }, word.example) : null,
          native?.example ? foldedTranslation(native.example, savedNative(), 'flashcard__extr') : null,
        )
      : h(
          'div',
          { class: 'flashcard', role: 'button', tabindex: '0', 'aria-label': 'Flip the card', onclick: () => { this.flipped = true; this.render(); } },
          h('span', { class: 'flashcard__en', lang: 'en' }, word.en),
          h('span', { class: 'flashcard__hint' }, 'Tap to see what it means'),
        );

    const several = this.cards.length > 1;
    this.modal.replaceChildren(
      head,
      h('div', { class: 'review__progress' }, `${this.index + 1} / ${this.cards.length}`),
      face,
      h(
        'div',
        { class: 'review__grade' },
        several ? h('button', { class: 'btn btn--secondary wordbook__step', 'aria-label': 'Previous card', onclick: () => this.show(this.index - 1) }, icon('back')) : null,
        h('button', { class: 'btn btn--secondary', onclick: () => void speak(word.en) }, icon('speaker'), 'Listen'),
        several ? h('button', { class: 'btn btn--secondary wordbook__step', 'aria-label': 'Next card', onclick: () => this.show(this.index + 1) }, icon('next')) : null,
      ),
      // Only on the back, so it isn't tapped by mistake while flipping through; on the front its
      // room stays, so the list below doesn't jump as the card flips.
      this.flipped
        ? h('button', { class: 'btn btn--ghost btn--sm wordbook__remove', onclick: () => this.remove(card) }, 'Remove from my cards')
        : h('div', { class: 'wordbook__remove wordbook__remove--room', 'aria-hidden': 'true' }),
      h(
        'ul',
        { class: 'deck' },
        ...this.cards.map((item, position) => {
          const itemWord = wordOf(item);
          return h(
            'li',
            {},
            h(
              'button',
              { class: position === this.index ? 'deck__item deck__item--current' : 'deck__item', 'aria-current': position === this.index ? 'true' : null, onclick: () => this.show(position) },
              h('span', { class: 'en', lang: 'en' }, itemWord.en),
              h('span', { class: 'deck__meaning' }, shortMeaning(nativeOf(item, itemWord))),
            ),
          );
        }),
      ),
    );
  }
}
