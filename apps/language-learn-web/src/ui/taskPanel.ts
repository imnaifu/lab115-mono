// The scene's task list, top left under the bar. Closed, it shows how many tasks are done and
// the one picked now (and whom to find for it); opened, every task, ticked once it has been
// done. Picking one there makes it the current task. Tasks don't depend on each other, so
// they can be done in any order.

import type { TaskInfo } from '../engine/content';
import { h, icon } from './dom';

export class TaskPanel {
  readonly element: HTMLElement;
  private readonly head: HTMLButtonElement;
  private readonly count: HTMLElement;
  private readonly current: HTMLElement;
  private readonly list: HTMLElement;
  private opened = false;

  constructor(
    private readonly tasks: TaskInfo[],
    private readonly onPick: (task: TaskInfo) => void,
  ) {
    this.count = h('span', { class: 'tasks__count' });
    this.current = h('span', { class: 'tasks__current' });
    this.head = h(
      'button',
      { class: 'tasks__head', 'aria-expanded': 'false', onclick: () => this.toggle() },
      this.count,
      this.current,
      h('span', { class: 'tasks__chevron' }, icon('next')),
    );
    this.list = h('ol', { class: 'tasks__list', hidden: true });
    this.element = h('aside', { class: 'tasks', hidden: true, 'aria-label': 'Tasks' }, this.head, this.list);
  }

  /** Redraw: `selected` is the current task, `timesDone` how often each has been done. */
  render(selected: string | null, timesDone: (taskId: string) => number): void {
    const done = this.tasks.filter((task) => timesDone(task.id) > 0).length;
    this.count.textContent = `Tasks ${done}/${this.tasks.length}`;
    const picked = this.tasks.find((task) => task.id === selected);
    this.current.replaceChildren(
      ...(picked ? [h('b', {}, picked.title), h('span', { class: 'tasks__where' }, picked.where)] : []),
    );
    this.list.replaceChildren(
      ...this.tasks.map((task) => {
        const finished = timesDone(task.id) > 0;
        return h(
          'li',
          {},
          h(
            'button',
            {
              class: `task${task.id === selected ? ' is-current' : ''}${finished ? ' is-done' : ''}`,
              'aria-current': task.id === selected ? 'true' : 'false',
              onclick: () => {
                this.onPick(task);
                this.toggle(false);
              },
            },
            h('span', { class: 'task__mark', 'aria-label': finished ? 'Done' : 'Not done yet' }, finished ? icon('check') : ''),
            h('span', { class: 'task__text' }, h('b', {}, task.title), h('span', { class: 'task__where' }, task.where)),
          ),
        );
      }),
    );
  }

  /** Shown when the scene has tasks and no conversation is on. */
  setVisible(visible: boolean): void {
    this.element.hidden = !visible || this.tasks.length === 0;
    if (!visible) this.toggle(false);
  }

  private toggle(open = !this.opened): void {
    this.opened = open;
    this.list.hidden = !open;
    this.head.setAttribute('aria-expanded', String(open));
    this.element.classList.toggle('is-open', open);
  }
}
