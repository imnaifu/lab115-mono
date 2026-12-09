// Review session for saved cards: English first, tap to flip, then "记得" / "不记得".

import { cardWord, findWord, shortZh, type CardWord } from '../data/words';
import { WORDS as VILLAGE_WORDS } from '../scenes/village/words';
import { speak } from '../speech';
import { allCards, dueCards, gradeCard, type Card } from '../store';
import { h, icon } from './dom';

const VILLAGE_BY_ID = new Map(VILLAGE_WORDS.map((word) => [word.id, word]));

/** The card's word: kept on the card, or (cards saved before there were scenes) a village word. */
function wordOf(card: Card): CardWord {
  if (card.word) return card.word;
  const word = findWord(card.wordId) ?? VILLAGE_BY_ID.get(card.wordId);
  return word ? cardWord(word) : { en: card.wordId, pos: 'n.', zh: '', example: '', exampleZh: '' };
}

function formatDue(due: number): string {
  const minutes = Math.round((due - Date.now()) / 60000);
  if (minutes <= 0) return '现在';
  if (minutes < 60) return `${minutes} 分钟后`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} 小时后`;
  return `${Math.round(hours / 24)} 天后`;
}

export class ReviewModal {
  readonly element: HTMLElement;
  private readonly modal: HTMLElement;
  private queue: Card[] = [];
  private total = 0;
  private flipped = false;

  constructor(private readonly onClose: () => void) {
    this.modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '复习词卡' });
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
      h('h2', { class: 'modal__title' }, '复习词卡'),
      h('button', { class: 'iconbtn', 'aria-label': '关闭', onclick: () => this.close() }, icon('close')),
    );
    const card = this.queue[0];
    if (!card) {
      const cards = allCards();
      this.modal.replaceChildren(
        head,
        h(
          'div',
          { class: 'review__empty' },
          h('strong', {}, this.total > 0 ? '这一轮复习完啦！' : cards.length ? '现在没有要复习的词卡' : '还没有词卡'),
          h('p', {}, cards.length ? '记得的词会隔 1、3、7、14……天再出现。' : '在场景里点任何东西，看到喜欢的词就点「加入词卡」。'),
          cards.length
            ? h(
                'ul',
                { class: 'deck' },
                ...cards
                  .slice()
                  .sort((a, b) => a.due - b.due)
                  .map((item) => {
                    const word = wordOf(item);
                    return h('li', {}, h('span', {}, h('span', { class: 'en' }, word.en), ' ', shortZh(word)), h('small', {}, formatDue(item.due)));
                  }),
              )
            : null,
          h('button', { class: 'btn btn--primary btn--block', style: 'margin-top:16px', onclick: () => this.close() }, '回去接着玩'),
        ),
      );
      return;
    }

    const word = wordOf(card);
    const done = this.total - this.queue.length;
    const face = this.flipped
      ? h(
          'div',
          { class: 'flashcard', role: 'button', tabindex: '0', onclick: () => void speak(word.en) },
          h('span', { class: 'flashcard__en', lang: 'en' }, word.en),
          h('span', { class: 'flashcard__hint' }, word.ipa ? `${word.pos} ${word.ipa}` : word.pos),
          h('span', { class: 'flashcard__zh' }, word.zh),
          h('p', { class: 'flashcard__example', lang: 'en' }, word.example),
          h('p', { class: 'flashcard__exzh' }, word.exampleZh),
        )
      : h(
          'div',
          { class: 'flashcard', role: 'button', tabindex: '0', onclick: () => this.flip() },
          h('span', { class: 'flashcard__en', lang: 'en' }, word.en),
          h('span', { class: 'flashcard__hint' }, '想一想它是什么意思，再点卡片翻面'),
        );

    this.modal.replaceChildren(
      head,
      h('div', { class: 'review__progress' }, `第 ${Math.min(done + 1, this.total)} / ${this.total} 张`),
      face,
      h(
        'div',
        { class: 'review__grade' },
        h('button', { class: 'btn btn--secondary', 'aria-label': '朗读', onclick: () => void speak(word.en) }, icon('speaker'), '听'),
        this.flipped ? h('button', { class: 'btn btn--secondary', onclick: () => this.grade(false) }, '不记得') : null,
        this.flipped
          ? h('button', { class: 'btn btn--primary', onclick: () => this.grade(true) }, '记得')
          : h('button', { class: 'btn btn--primary', onclick: () => this.flip() }, '翻面'),
      ),
    );
  }
}
