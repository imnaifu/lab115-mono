// What a word is, and the words known on this page. Each scene brings its own list
// (scenes/<id>/words.ts) and registers it when it opens; a word in several scenes has one id
// everywhere, because the review deck and the discovered list key on it. Ids must never be
// renamed once people have saved cards.

export type PartOfSpeech = 'n.' | 'v.' | 'adj.' | 'adv.' | 'phr.';

export interface Word {
  id: string;
  en: string;
  /** Missing for multi-word phrases. */
  ipa?: string;
  pos: PartOfSpeech;
  zh: string;
  example: string;
  exampleZh: string;
  /** Plural used in dialogue ("some apples"). */
  plural?: string;
  /** How to say "That's …" about it: "a"/"an" by default, "the" for one-of-a-kind things,
   *  "none" for mass nouns ("That's grass."), "plural" for "Those are grapes." */
  article?: 'the' | 'none' | 'plural' | 'a' | 'an';
  /** Short Chinese note shown under the meaning, e.g. a usage hint. */
  note?: string;
  /** Other spellings in subtitles that mean this word ("contractions", "pushing", or
   *  "umbilical" for "umbilical cord"): tapping one there offers this word's card. */
  forms?: string[];
}

/** What a saved card keeps of its word, so the deck works on any page, whatever scene is open. */
export type CardWord = Pick<Word, 'en' | 'ipa' | 'pos' | 'zh' | 'example' | 'exampleZh'>;

/** "a" or "an" before a word, by its sound where spelling misleads ("an IV"). */
export function indefinite(word: Pick<Word, 'en' | 'article'>): 'a' | 'an' {
  if (word.article === 'a' || word.article === 'an') return word.article;
  return /^[aeiou]/i.test(word.en) ? 'an' : 'a';
}

const registry = new Map<string, Word>();

export function registerWords(words: readonly Word[]): void {
  for (const word of words) registry.set(word.id, word);
}

export function findWord(id: string): Word | undefined {
  return registry.get(id);
}

export function getWord(id: string): Word {
  const word = registry.get(id);
  if (!word) throw new Error(`Unknown word: ${id}`);
  return word;
}

export function cardWord(word: Word): CardWord {
  const { en, ipa, pos, zh, example, exampleZh } = word;
  return { en, ipa, pos, zh, example, exampleZh };
}

/** The first of the Chinese meanings ("门；大门" → "门"), for labels and lists. */
export function shortZh(word: Pick<Word, 'zh'>): string {
  return word.zh.split('；')[0];
}
