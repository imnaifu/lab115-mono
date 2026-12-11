// Background music on or off: two choices side by side, laid out like the language picker.
// In the character menu of a scene, and on the ticket on the home page.

import { musicOn, setMusicOn } from '../music';
import { h } from './dom';

export function createMusicChoices(): HTMLElement {
  const choices = ([['On', true], ['Off', false]] as const).map(([label, on]) => {
    const choice = h('button', { class: 'langs__item', role: 'radio', 'aria-checked': String(musicOn() === on) }, label);
    choice.addEventListener('click', () => {
      setMusicOn(on);
      for (const other of choices) other.setAttribute('aria-checked', String(other === choice));
    });
    return choice;
  });
  return h('div', { class: 'langs__row', role: 'radiogroup', 'aria-label': 'Music' }, ...choices);
}
