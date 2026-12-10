// The conversation panel: the NPC's current line (every word tappable for a gloss), replay /
// slower, and either answer choices or a "tap it in the scene" prompt.

import type { Word } from '../data/words';
import type { Choice, Line } from '../engine/dialogue';
import { findTerms, gloss } from '../engine/glossary';
import { speak } from '../speech';
import { addCard, hasCard } from '../store';
import { h, icon, tokenize } from './dom';

export interface DialoguePanelCallbacks {
  onReplay: () => void;
  onSlow: () => void;
  onLeave: () => void;
  /** A scene word was tapped in a line (it counts as discovered). */
  onWord?: (word: Word) => void;
}

export type ChoiceState = 'wrong' | 'right' | 'asked';

export class DialoguePanel {
  readonly element: HTMLElement;
  private readonly lineElement: HTMLElement;
  private readonly body: HTMLElement;
  private readonly nameElement: HTMLElement;
  private readonly initialElement: HTMLElement;
  private popover: HTMLElement | null = null;

  constructor(private readonly callbacks: DialoguePanelCallbacks) {
    this.lineElement = h('p', { class: 'dialogue__line', lang: 'en' });
    this.body = h('div');
    this.nameElement = h('span', { class: 'dialogue__name' });
    this.initialElement = h('span', { class: 'avatar', 'aria-hidden': 'true' });
    this.element = h(
      'section',
      { class: 'sheet dialogue', hidden: true },
      h('div', { class: 'sheet__grip' }),
      h(
        'div',
        { class: 'dialogue__who' },
        this.initialElement,
        this.nameElement,
        h(
          'div',
          { class: 'dialogue__tools' },
          h('button', { class: 'tool', title: 'Say it again', 'aria-label': 'Say it again', onclick: () => callbacks.onReplay() }, icon('replay'), h('span', { class: 'tool__label' }, 'Again')),
          h('button', { class: 'tool', title: 'Say it slowly', 'aria-label': 'Say it slowly', onclick: () => callbacks.onSlow() }, icon('slow'), h('span', { class: 'tool__label' }, 'Slower')),
          h('button', { class: 'iconbtn', 'aria-label': 'Leave the conversation', onclick: () => callbacks.onLeave() }, icon('close')),
        ),
      ),
      this.lineElement,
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

  /** Whose line is shown (a conversation can have several people in it). */
  setSpeaker(name: string): void {
    this.nameElement.textContent = name;
    this.initialElement.textContent = name[0];
    this.element.setAttribute('aria-label', `Talking with ${name}`);
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  setLine(line: Line, isReply = false): void {
    this.closePopover();
    this.lineElement.classList.toggle('is-reply', isReply);
    // The scene's own words and phrases are one tap each (and can become cards); every
    // other word still glosses on its own.
    const plain = (text: string) =>
      tokenize(text).map(({ text: token, isWord }) =>
        isWord
          ? h('span', { class: 'token', role: 'button', tabindex: '0', onclick: (event: Event) => this.openPopover(event.currentTarget as HTMLElement, token) }, token)
          : document.createTextNode(token),
      );
    const parts: Node[] = [];
    let at = 0;
    for (const { start, end, word } of findTerms(line.en)) {
      parts.push(...plain(line.en.slice(at, start)));
      parts.push(
        h(
          'span',
          { class: 'token token--word', role: 'button', tabindex: '0', onclick: (event: Event) => this.openWordPopover(event.currentTarget as HTMLElement, word) },
          line.en.slice(start, end),
        ),
      );
      at = end;
    }
    parts.push(...plain(line.en.slice(at)));
    this.lineElement.replaceChildren(...parts);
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
                class: `choice${state ? ` is-${state}` : ''}`,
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
              ),
              h(
                'button',
                {
                  class: 'iconbtn',
                  'aria-label': 'Hear it first',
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
    render();
  }

  setPickHint(text: string): void {
    const render = () => this.body.replaceChildren(h('div', { class: 'pick-hint' }, icon('hand'), text));
    render();
  }

  /** The end of a conversation; `again` is the label of a button to have it once more. */
  setDone(title: string, text: string, leave: { label: string; onClick: () => void; main?: boolean }, again?: { label: string; onClick: () => void }): void {
    this.closePopover();
    this.lineElement.hidden = true;
    const render = () =>
      this.body.replaceChildren(
        h(
          'div',
          { class: 'dialogue__done' },
          h('h2', {}, title),
          h('p', {}, text),
          // The main button goes on the right: "again" in a shop, "leave" when the story moves on.
          leave.main || !again
            ? h(
                'div',
                { class: 'done__actions' },
                again ? h('button', { class: 'btn btn--secondary', onclick: again.onClick }, again.label) : null,
                h('button', { class: 'btn btn--primary', onclick: leave.onClick }, leave.label),
              )
            : h(
                'div',
                { class: 'done__actions' },
                h('button', { class: 'btn btn--secondary', onclick: leave.onClick }, leave.label),
                h('button', { class: 'btn btn--primary', onclick: again.onClick }, again.label),
              ),
        ),
      );
    render();
  }

  clearBody(): void {
    this.body.replaceChildren();
  }

  resetLine(): void {
    this.lineElement.hidden = false;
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
        meaning ? h('span', { class: 'popover__def' }, meaning) : null,
      ),
      h('button', { class: 'iconbtn', 'aria-label': 'Listen', onclick: () => void speak(token) }, icon('speaker')),
    );
    // Fixed-positioned on the page (the panel scrolls and would clip it), clamped so it
    // never runs off the panel's sides.
    const x = Math.min(Math.max(anchorBox.left + anchorBox.width / 2, panelBox.left + 90), panelBox.right - 90);
    popover.style.left = `${x}px`;
    popover.style.top = `${anchorBox.top}px`;
    document.body.append(popover);
    this.popover = popover;
  }

  /** A scene word: its dictionary form, meaning, and a button to keep it as a card. */
  private openWordPopover(anchor: HTMLElement, word: Word): void {
    this.closePopover();
    anchor.classList.add('is-active');
    void speak(word.en);
    this.callbacks.onWord?.(word);
    const keep = h('button', { class: 'popover__keep' });
    const refreshKeep = () => {
      const kept = hasCard(word.id);
      keep.textContent = kept ? 'In your cards' : '+ Cards';
      keep.toggleAttribute('disabled', kept);
    };
    keep.addEventListener('click', () => {
      addCard(word);
      refreshKeep();
    });
    refreshKeep();
    const popover = h(
      'div',
      { class: 'popover', role: 'dialog' },
      h(
        'div',
        { class: 'popover__text' },
        h('span', { class: 'popover__en', lang: 'en' }, word.en),
        h('span', { class: 'popover__def' }, word.def),
      ),
      h('button', { class: 'iconbtn', 'aria-label': 'Listen', onclick: () => void speak(word.en) }, icon('speaker')),
      keep,
    );
    this.placePopover(popover, anchor);
  }

  private placePopover(popover: HTMLElement, anchor: HTMLElement): void {
    const panelBox = this.element.getBoundingClientRect();
    const anchorBox = anchor.getBoundingClientRect();
    const x = Math.min(Math.max(anchorBox.left + anchorBox.width / 2, panelBox.left + 110), panelBox.right - 110);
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
