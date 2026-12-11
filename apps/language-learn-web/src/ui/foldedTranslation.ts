// An example sentence's translation, folded away behind "Show translation": the learner reads the
// English first and opens their own language only when they need it.

import { h, icon } from './dom';

export function foldedTranslation(
  text: string,
  lang: string | null,
  textClass: string,
  open = false,
  onToggle?: (open: boolean) => void,
): HTMLElement {
  let isOpen = open;
  const content = h('p', { class: textClass, lang: lang ?? undefined, hidden: !open });
  content.textContent = text;
  const label = h('span', {}, open ? 'Hide translation' : 'Show translation');
  const toggle = h(
    'button',
    {
      type: 'button',
      class: open ? 'fold fold--open' : 'fold',
      'aria-expanded': String(open),
      onclick: (event: Event) => {
        // Keep the click from reaching anything tappable it might sit inside.
        event.stopPropagation();
        isOpen = !isOpen;
        content.hidden = !isOpen;
        toggle.setAttribute('aria-expanded', String(isOpen));
        toggle.classList.toggle('fold--open', isOpen);
        label.textContent = isOpen ? 'Hide translation' : 'Show translation';
        onToggle?.(isOpen);
      },
    },
    icon('translate'),
    label,
  );
  return h('div', { class: 'fold__wrap' }, toggle, content);
}
