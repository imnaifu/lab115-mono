// The learner's English name: typed on the start card or in the character menu, shown above
// their character (and, once there is a multiplayer mode, to other players).

import { savedName, saveName } from '../store';
import { h } from './dom';

export const NAME_MAX_LENGTH = 20;

/**
 * Tidy what was typed: spaces collapsed, each word capitalised ("amy lee" → "Amy Lee").
 * Latin letters only (plus space, hyphen and apostrophe), since it names someone in an
 * English scene. Empty means no name; anything else is rejected.
 */
export function cleanName(raw: string): { ok: true; name: string | null } | { ok: false } {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return { ok: true, name: null };
  if (trimmed.length > NAME_MAX_LENGTH || !/^[A-Za-z][A-Za-z' -]*$/.test(trimmed)) return { ok: false };
  return { ok: true, name: trimmed.replace(/(^|[ -])([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase()) };
}

export interface NameField {
  element: HTMLElement;
  /** Show the saved name again (after the account's progress arrives, or reopening a menu). */
  reset(): void;
  /** Save what is typed; false (with a hint shown) if it isn't a name we can use. */
  commit(): boolean;
}

export function createNameField(id: string, label: string): NameField {
  const hint = h('p', { class: 'name-field__hint', role: 'alert', hidden: true }, 'Letters A–Z only');
  const input = h('input', {
    id,
    class: 'name-field__input',
    type: 'text',
    lang: 'en',
    maxlength: String(NAME_MAX_LENGTH),
    placeholder: 'e.g. Amy',
    autocomplete: 'off',
    autocapitalize: 'words',
    spellcheck: 'false',
    enterkeyhint: 'done',
  });
  const commit = (): boolean => {
    const result = cleanName(input.value);
    hint.hidden = result.ok;
    if (!result.ok) return false;
    saveName(result.name);
    input.value = result.name ?? '';
    return true;
  };
  // Saved on leaving the box (or Enter), not per keystroke: every save is a sync to the account.
  input.addEventListener('change', commit);
  input.addEventListener('input', () => (hint.hidden = true));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
  });
  const reset = () => {
    input.value = savedName() ?? '';
    hint.hidden = true;
  };
  reset();
  const element = h('div', { class: 'name-field' }, h('label', { class: 'name-field__label', for: id }, label), input, hint);
  return { element, reset, commit };
}
