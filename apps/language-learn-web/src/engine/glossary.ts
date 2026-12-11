// Tap-a-word glossary for subtitles: lower-case surface form → a short meaning in simple
// English. Common words are here; each scene adds the rest of what its lines use, and its own
// words (with plurals) are added when it registers them. Grammar words (a, the, is, to…) have
// none: tapping them just says them.

import { findWord, type Word } from '../data/words';

const GLOSSARY = new Map<string, string>([
  ['some', 'a few, or a bit of'], ['was', 'past of is / am'], ['be', 'to exist; is, am, are'],
  ["it's", 'it is'], ["that's", 'that is'], ["they're", 'they are'], ["i'm", 'I am'], ["you're", 'you are'],
  ["here's", 'here is'], ["i'd", 'I would'], ["let's", 'let us: a way to say "we should"'], ["don't", 'do not'], ["can't", 'cannot'],
  ['here', 'in this place'], ['there', 'in that place'], ['what', 'which thing'], ['how', 'in what way'], ['where', 'in what place'],
  ['when', 'at what time'], ['who', 'which person'], ['why', 'for what reason'], ['which', 'what one, out of a few'],
  ['yes', 'a word to agree'], ['no', 'a word to say something is not true, or to refuse'], ['not', 'makes a sentence mean the opposite'],
  ['please', 'a polite word when you ask for something'], ['thank', 'to say you are glad about what someone did'], ['thanks', 'thank you'],
  ['hello', 'what you say when you meet someone'], ['hi', 'hello'], ['bye', 'goodbye'], ['goodbye', 'what you say when you leave'],
  ['sorry', 'what you say when you did something wrong, or feel bad for someone'],
  ['oh', 'a sound you make when you are surprised'], ['ok', 'all right; yes'], ['okay', 'all right; yes'], ['wow', 'what you say when something surprises you'], ['sure', 'yes, of course'],
  ['good', 'nice; the way it should be'], ['great', 'very good'], ['nice', 'pleasant; kind'], ['very', 'a lot; more than usual'], ['too', 'also; or: more than you want'],
  ['so', 'very; or: because of that'], ['if', 'in case something happens'],
  ['up', 'toward a higher place'], ['down', 'toward a lower place'], ['into', 'to the inside of'], ['now', 'at this moment'],
  ['can', 'to be able to'], ['could', 'a polite way to say can'], ['will', 'a word for the future'], ['would', 'a polite way to ask or say what you want'], ['should', 'the right thing to do'],
  ['do', 'to make something happen'], ['have', 'to own; or: to eat, drink, or spend time'], ['has', 'have (with he, she, it)'], ['need', 'to have to have something'], ['want', 'to wish to have something'], ['like', 'to enjoy; or: the same as'],
  ['go', 'to move to a place'], ['come', 'to move toward here'], ['get', 'to receive or buy; or: to arrive'], ['see', 'to notice with your eyes'], ['look', 'to turn your eyes toward something'], ['let', 'to allow'],
  ['wait', 'to stay until something happens'], ['just', 'only; or: a very short time ago'], ['only', 'no more than'], ['again', 'one more time'], ['already', 'before now'],
  ['today', 'this day'], ['time', 'minutes, hours and days; or: a moment'], ['day', '24 hours; or: the time when it is light'], ['right', 'correct; or: exactly'], ['all', 'every one; the whole amount'],
  ['one', '1'], ['two', '2'], ['three', '3'], ['four', '4'], ['five', '5'], ['six', '6'],
  ['seven', '7'], ['eight', '8'], ['nine', '9'], ['ten', '10'],
]);

/** Ways a scene word is written in lines ("contractions", "umbilical cord", "My water
 *  broke"), longest first so a phrase wins over a word inside it. */
let terms: { text: string; wordId: string }[] = [];

export function addGlossary(entries: Iterable<[string, string]>): void {
  for (const [token, meaning] of entries) GLOSSARY.set(token.toLowerCase(), meaning);
}

/** A scene's own words gloss themselves (and their plurals) in subtitles. */
export function addWordsToGlossary(words: readonly Word[]): void {
  for (const word of words) {
    const surfaces = [word.en, ...(word.plural ? [word.plural] : []), ...(word.forms ?? [])];
    for (const surface of surfaces) {
      if (/^[A-Za-zÀ-ÖØ-öø-ÿ']+$/.test(surface)) GLOSSARY.set(surface.toLowerCase(), word.def);
      terms.push({ text: surface.toLowerCase(), wordId: word.id });
    }
  }
  terms = terms.sort((a, b) => b.text.length - a.text.length);
}

export interface TermMatch {
  start: number;
  end: number;
  word: Word;
}

/** Where a line mentions this scene's words, as whole words, without overlaps. */
export function findTerms(text: string): TermMatch[] {
  const lower = text.toLowerCase();
  const taken = new Uint8Array(text.length);
  const found: TermMatch[] = [];
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const start = lower.indexOf(term.text, from);
      if (start < 0) break;
      const end = start + term.text.length;
      from = start + 1;
      // Whole words only: "pain" is not in "paint", "ink" is not in "think".
      if (/[a-z']/.test(lower[start - 1] ?? '') || /[a-z]/.test(lower[end] ?? '')) continue;
      if (taken.subarray(start, end).some(Boolean)) continue;
      const word = findWord(term.wordId);
      if (!word) continue;
      taken.fill(1, start, end);
      found.push({ start, end, word });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

export function gloss(token: string): string | undefined {
  return GLOSSARY.get(token.toLowerCase());
}
