// Review session for saved cards: the word first, tap to flip, then "I knew it" / "Not yet".

import { translationOf, type Translation } from '../data/native';
import { cardWord, findWord, type CardWord } from '../data/words';
import { WORDS as VILLAGE_WORDS } from '../scenes/village/words';
import { speak } from '../speech';
import { allCards, dueCards, gradeCard, savedNative, type Card } from '../store';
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

function formatDue(due: number): string {
  const minutes = Math.round((due - Date.now()) / 60000);
  if (minutes <= 0) return 'now';
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'in 1 day' : `in ${days} days`;
}

export class ReviewModal {
  readonly element: HTMLElement;
  private readonly modal: HTMLElement;
  private queue: Card[] = [];
  private total = 0;
  private flipped = false;

  constructor(private readonly onClose: () => void) {
    this.modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Review word cards' });
    this.element = h('div', { class: 'modal-layer', hidden: true }, h('div', { class: 'scrim', onclick: () => this.close() }), this.modal);
    document.addEventListener('keydown', (event) => {
      if (this.element.hidden) return;
      if (event.key === 'Escape') this.close();
      if (event.key === ' ' && this.queue.length && !this.flipped) {
        event.preventDefault();
        this.flip();
      }
    });
  }

  open(): void {
    this.queue = dueCards();
    this.total = this.queue.length;
    this.flipped = false;
    this.element.hidden = false;
    this.render();
    this.speakCurrent();
  }

  close(): void {
    this.element.hidden = true;
    this.onClose();
  }

  private speakCurrent(): void {
    const card = this.queue[0];
    if (card) void speak(wordOf(card).en);
  }

  private flip(): void {
    this.flipped = true;
    this.render();
  }

  private grade(remembered: boolean): void {
    const card = this.queue.shift();
    if (!card) return;
    gradeCard(card.wordId, remembered);
    // Forgotten cards go to the back of this session's queue for another try.
    if (!remembered) this.queue.push(card);
    this.flipped = false;
    this.render();
    this.speakCurrent();
  }

  private render(): void {
    const head = h(
      'div',
      { class: 'modal__head' },
      h('h2', { class: 'modal__title' }, 'Review'),
      h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: () => this.close() }, icon('close')),
    );
    const card = this.queue[0];
    if (!card) {
      const cards = allCards();
      this.modal.replaceChildren(
        head,
        h(
          'div',
          { class: 'review__empty' },
          h('strong', {}, this.total > 0 ? 'All done for now!' : cards.length ? 'Nothing to review right now' : 'No word cards yet'),
          h('p', {}, cards.length ? 'Words you know come back after 1, 3, 7, 14… days.' : 'Tap anything in a scene. When you like a word, tap “Add to cards”.'),
          cards.length
            ? h(
                'ul',
                { class: 'deck' },
                ...cards
                  .slice()
                  .sort((a, b) => a.due - b.due)
                  .map((item) => {
                    const word = wordOf(item);
                    return h('li', {}, h('span', {}, h('span', { class: 'en' }, word.en), ' ', shortMeaning(nativeOf(item, word))), h('small', {}, formatDue(item.due)));
                  }),
              )
            : null,
          h('button', { class: 'btn btn--primary btn--block', style: 'margin-top:16px', onclick: () => this.close() }, 'Back to the scene'),
        ),
      );
      return;
    }

    const word = wordOf(card);
    const native = nativeOf(card, word);
    const done = this.total - this.queue.length;
    const face = this.flipped
      ? h(
          'div',
          { class: 'flashcard', role: 'button', tabindex: '0', onclick: () => void speak(word.en) },
          h('span', { class: 'flashcard__en', lang: 'en' }, word.en),
          h('span', { class: 'flashcard__hint' }, word.ipa ? `${word.pos} ${word.ipa}` : word.pos),
          native ? h('span', { class: 'flashcard__native' }, native.meaning) : null,
          word.def ? h('span', { class: 'flashcard__def' }, word.def) : null,
          word.example ? h('p', { class: 'flashcard__example', lang: 'en' }, word.example) : null,
          native?.example ? foldedTranslation(native.example, savedNative(), 'flashcard__extr') : null,
        )
      : h(
          'div',
          { class: 'flashcard', role: 'button', tabindex: '0', onclick: () => this.flip() },
          h('span', { class: 'flashcard__en', lang: 'en' }, word.en),
          h('span', { class: 'flashcard__hint' }, 'What does it mean? Think, then tap to flip.'),
        );

    this.modal.replaceChildren(
      head,
      h('div', { class: 'review__progress' }, `${Math.min(done + 1, this.total)} / ${this.total}`),
      face,
      h(
        'div',
        { class: 'review__grade' },
        h('button', { class: 'btn btn--secondary', 'aria-label': 'Listen', onclick: () => void speak(word.en) }, icon('speaker'), 'Listen'),
        this.flipped ? h('button', { class: 'btn btn--secondary', onclick: () => this.grade(false) }, 'Not yet') : null,
        this.flipped
          ? h('button', { class: 'btn btn--primary', onclick: () => this.grade(true) }, 'I knew it')
          : h('button', { class: 'btn btn--primary', onclick: () => this.flip() }, 'Flip'),
      ),
    );
  }
}
