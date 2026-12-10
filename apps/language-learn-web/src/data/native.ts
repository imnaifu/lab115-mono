// The learner's own language. The site is in English; only word cards (the word sheet and
// the review deck) give a word's meaning and its example sentence in the learner's language
// too. Each scene keeps one file per language (scenes/<id>/translations/<lang>.ts) and the
// page loads only the learner's.

export type NativeLang = 'zh-CN' | 'zh-TW';

/** In the order the picker shows them, each named in its own language. */
export const NATIVE_LANGS: readonly { id: NativeLang; label: string }[] = [
  { id: 'zh-CN', label: '简体中文' },
  { id: 'zh-TW', label: '繁體中文' },
];

export function isNativeLang(value: unknown): value is NativeLang {
  return NATIVE_LANGS.some((lang) => lang.id === value);
}

/** A word in the learner's language: what it means, and its example sentence translated. */
export interface Translation {
  meaning: string;
  example: string;
}

/** Word id → its translation, for one scene and one language. */
export type Translations = Record<string, Translation>;

/** The open scene's words in the learner's language (one language at a time). */
const loaded = new Map<string, Translation>();
let loadedLang: NativeLang | null = null;

export function setTranslations(lang: NativeLang, table: Translations): void {
  if (loadedLang !== lang) loaded.clear();
  loadedLang = lang;
  for (const [wordId, translation] of Object.entries(table)) loaded.set(wordId, translation);
}

/** The word in `lang`, if this page has loaded that language's translations. */
export function translationOf(wordId: string, lang: NativeLang | null): Translation | undefined {
  return lang !== null && lang === loadedLang ? loaded.get(wordId) : undefined;
}
