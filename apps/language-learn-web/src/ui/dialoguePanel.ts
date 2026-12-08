// The conversation panel: Rosie's current line (every word tappable for a gloss), replay /
// slower / Chinese toggles, and either answer choices or a "tap it in the scene" prompt.

import { gloss, VENDOR_NAME, type Choice, type Line } from '../data/dialogue';
import { speak } from '../speech';
import { h, icon, tokenize } from './dom';

export interface DialoguePanelCallbacks {
  onReplay: () => void;
  onSlow: () => void;
  onLeave: () => void;
}

export type ChoiceState = 'wrong' | 'right';

export class DialoguePanel {
  readonly element: HTMLElement;
  private readonly lineElement: HTMLElement;
  private readonly zhElement: HTMLElement;
  private readonly body: HTMLElement;
  private readonly zhToggle: HTMLButtonElement;
  private showZh = false;
  private line: Line | null = null;
  private popover: HTMLElement | null = null;
  private rerenderBody: (() => void) | null = null;

  constructor(callbacks: DialoguePanelCallbacks) {
    this.lineElement = h('p', { class: 'dialogue__line', lang: 'en' });
    this.zhElement = h('p', { class: 'dialogue__zh', hidden: true });
    this.body = h('div');
    this.zhToggle = h(
      'button',
      { class: 'tool', 'aria-pressed': 'false', title: '显示中文', 'aria-label': '显示中文', onclick: () => this.toggleZh() },
      icon('translate'),
      h('span', { class: 'tool__label' }, '中文'),
    );
    this.element = h(
      'section',
      { class: 'sheet dialogue', hidden: true, 'aria-label': `和 ${VENDOR_NAME} 对话` },
      h('div', { class: 'sheet__grip' }),
      h(
        'div',
        { class: 'dialogue__who' },
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, VENDOR_NAME[0]),
        h('span', { class: 'dialogue__name' }, VENDOR_NAME),
        h(
          'div',
          { class: 'dialogue__tools' },
          h('button', { class: 'tool', title: '再说一遍', 'aria-label': '再说一遍', onclick: () => callbacks.onReplay() }, icon('replay'), h('span', { class: 'tool__label' }, '再说一遍')),
          h('button', { class: 'tool', title: '说慢一点', 'aria-label': '说慢一点', onclick: () => callbacks.onSlow() }, icon('slow'), h('span', { class: 'tool__label' }, '慢一点')),
          this.zhToggle,
          h('button', { class: 'iconbtn', 'aria-label': '离开对话', onclick: () => callbacks.onLeave() }, icon('close')),
        ),
      ),
      this.lineElement,
      this.zhElement,
      this.body,
    );
    // Tapping anywhere else closes an open word popover.
    document.addEventListener('pointerdown', (event) => {
      if (this.popover && !(event.target as HTMLElement).closest('.token, .popover')) this.closePopover();
    });
  }

  open(): void {
    this.element.hidden = false;
  }

  close(): void {
    this.closePopover();
    this.element.hidden = true;
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  setLine(line: Line, isReply = false): void {
    this.line = line;
    this.closePopover();
    this.lineElement.classList.toggle('is-reply', isReply);
    this.lineElement.replaceChildren(
      ...tokenize(line.en).map(({ text, isWord }) =>
        isWord
          ? h('span', { class: 'token', role: 'button', tabindex: '0', onclick: (event: Event) => this.openPopover(event.currentTarget as HTMLElement, text) }, text)
          : document.createTextNode(text),
      ),
    );
    this.zhElement.textContent = line.zh;
    this.zhElement.hidden = !this.showZh;
  }

  setChoices(choices: Choice[], states: Map<number, ChoiceState>, onPick: (index: number) => void, busy: boolean): void {
    const render = () =>
      this.body.replaceChildren(
        h(
          'div',
          { class: 'choices' },
          ...choices.map((choice, index) => {
            const state = states.get(index);
            return h(
              'div',
              {
                class: `choice${state === 'wrong' ? ' is-wrong' : ''}${state === 'right' ? ' is-right' : ''}`,
                role: 'button',
                tabindex: state || busy ? '-1' : '0',
                'aria-disabled': state || busy ? 'true' : 'false',
                onclick: () => {
                  if (!state && !busy) onPick(index);
                },
                onkeydown: (event: KeyboardEvent) => {
                  if ((event.key === 'Enter' || event.key === ' ') && !state && !busy) {
                    event.preventDefault();
                    onPick(index);
                  }
                },
              },
              h(
                'span',
                { class: 'choice__text' },
                h('span', { class: 'choice__en', lang: 'en' }, choice.en),
                this.showZh ? h('span', { class: 'choice__zh' }, choice.zh) : null,
              ),
              h(
                'button',
                {
                  class: 'iconbtn',
                  'aria-label': '先听一下这句',
                  onclick: (event: Event) => {
                    // Preview only: don't pick the answer.
                    event.stopPropagation();
                    void speak(choice.en, { who: 'learner' });
                  },
                },
                icon('speaker'),
              ),
            );
          }),
        ),
      );
    this.rerenderBody = render;
    render();
  }

  setPickHint(text: string): void {
    const render = () => this.body.replaceChildren(h('div', { class: 'pick-hint' }, icon('hand'), text));
    this.rerenderBody = render;
    render();
  }

  setDone(title: string, text: string, onAgain: () => void, onLeave: () => void): void {
    this.closePopover();
    this.lineElement.hidden = true;
    this.zhElement.hidden = true;
    const render = () =>
      this.body.replaceChildren(
        h(
          'div',
          { class: 'dialogue__done' },
          h('h2', {}, title),
          h('p', {}, text),
          h(
            'div',
            { class: 'done__actions' },
            h('button', { class: 'btn btn--secondary', onclick: onLeave }, '回到村子'),
            h('button', { class: 'btn btn--primary', onclick: onAgain }, '再买一次'),
          ),
        ),
      );
    this.rerenderBody = render;
    render();
  }

  clearBody(): void {
    this.rerenderBody = null;
    this.body.replaceChildren();
  }

  resetLine(): void {
    this.lineElement.hidden = false;
  }

  private toggleZh(): void {
    this.showZh = !this.showZh;
    this.zhToggle.setAttribute('aria-pressed', String(this.showZh));
    if (this.line && !this.lineElement.hidden) this.zhElement.hidden = !this.showZh;
    this.rerenderBody?.();
  }

  private openPopover(anchor: HTMLElement, token: string): void {
    this.closePopover();
    anchor.classList.add('is-active');
    void speak(token);
    const meaning = gloss(token);
    const panelBox = this.element.getBoundingClientRect();
    const anchorBox = anchor.getBoundingClientRect();
    const popover = h(
      'div',
      { class: 'popover', role: 'dialog' },
      h(
        'div',
        { class: 'popover__text' },
        h('span', { class: 'popover__en', lang: 'en' }, token),
        h('span', { class: 'popover__zh' }, meaning ?? '（暂无释义）'),
      ),
      h('button', { class: 'iconbtn', 'aria-label': '朗读', onclick: () => void speak(token) }, icon('speaker')),
    );
    // Fixed-positioned on the page (the panel scrolls and would clip it), clamped so it
    // never runs off the panel's sides.
    const x = Math.min(Math.max(anchorBox.left + anchorBox.width / 2, panelBox.left + 90), panelBox.right - 90);
    popover.style.left = `${x}px`;
    popover.style.top = `${anchorBox.top}px`;
    document.body.append(popover);
    this.popover = popover;
  }

  private closePopover(): void {
    this.popover?.remove();
    this.popover = null;
    this.lineElement.querySelectorAll('.token.is-active').forEach((element) => element.classList.remove('is-active'));
  }
}
