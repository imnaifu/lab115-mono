// Tap-a-word glossary for subtitles: lower-case surface form → short Chinese gloss. Common
// words are here; each scene adds the rest of what its lines use, and its own words (with
// plurals) are added when it registers them.

import { findWord, shortZh, type Word } from '../data/words';

const GLOSSARY = new Map<string, string>([
  ['a', '一个'], ['an', '一个'], ['the', '这个；那个'], ['some', '一些'],
  ['i', '我'], ['me', '我'], ['my', '我的'], ['you', '你'], ['your', '你的'],
  ['we', '我们'], ['our', '我们的'], ['they', '它们；他们'], ['he', '他'], ['she', '她'], ['it', '它'],
  ['is', '是'], ['are', '是'], ['am', '是'], ['was', '是（过去式）'], ['be', '是；成为'],
  ["it's", '它是（it is）'], ["that's", '那是（that is）'], ["they're", '它们是（they are）'],
  ["i'm", '我是（I am）'], ["you're", '你是（you are）'], ["here's", '这是（here is）'],
  ["i'd", '我想（I would）'], ["let's", '让我们（let us）'], ["don't", '不（do not）'], ["can't", '不能（cannot）'],
  ['this', '这；这个'], ['that', '那；那个'], ['those', '那些'], ['these', '这些'],
  ['here', '这里'], ['there', '那里'], ['what', '什么'], ['how', '怎样；多么'], ['where', '哪里'],
  ['when', '什么时候'], ['who', '谁'], ['why', '为什么'], ['which', '哪个'],
  ['yes', '是的'], ['no', '不'], ['not', '不'], ['please', '请'], ['thank', '感谢'], ['thanks', '谢谢'],
  ['hello', '你好'], ['hi', '嗨'], ['bye', '再见'], ['goodbye', '再见'], ['sorry', '对不起'],
  ['oh', '哦'], ['ok', '好的'], ['okay', '好的'], ['wow', '哇'], ['sure', '当然'],
  ['good', '好的'], ['great', '太好了'], ['nice', '美好的'], ['very', '非常'], ['too', '太；也'],
  ['and', '和'], ['or', '或者'], ['but', '但是'], ['so', '所以；这么'], ['if', '如果'],
  ['to', '到；向'], ['in', '在……里'], ['on', '在……上'], ['at', '在'], ['of', '……的'], ['for', '为了；给'],
  ['with', '和；带着'], ['from', '从'], ['up', '向上'], ['down', '向下'], ['into', '进入'], ['now', '现在'],
  ['can', '能'], ['could', '能（委婉请求）'], ['will', '将会'], ['would', '会；想（委婉）'], ['should', '应该'],
  ['do', '做'], ['have', '有；度过'], ['has', '有'], ['need', '需要'], ['want', '想要'], ['like', '想要；喜欢'],
  ['go', '去'], ['come', '来'], ['get', '得到'], ['see', '看见'], ['look', '看'], ['let', '让'],
  ['wait', '等等'], ['just', '刚刚；只'], ['only', '只；才'], ['again', '再；又'], ['already', '已经'],
  ['today', '今天'], ['time', '时间'], ['day', '一天'], ['right', '正好；就；对的'], ['all', '所有'],
  ['one', '一'], ['two', '二'], ['three', '三'], ['four', '四'], ['five', '五'], ['six', '六'],
  ['seven', '七'], ['eight', '八'], ['nine', '九'], ['ten', '十'],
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
      if (/^[A-Za-z']+$/.test(surface)) GLOSSARY.set(surface.toLowerCase(), shortZh(word));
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
