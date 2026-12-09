// Everything the site can say out loud, grouped by who says it. tools/voice records each
// entry ahead of time; anything missing falls back to the browser's own voice (speech.ts).

import { tokenize } from '../ui/dom';
import { allConversationLines } from './dialogue';
import { WORDS } from './words';

export function spokenTexts(): { vendor: string[]; learner: string[] } {
  const { vendor: rosie, learner } = allConversationLines();
  const vendor = new Set<string>();
  // Word cards: the word and its example sentence (wordSheet, review, scene taps).
  for (const word of WORDS) {
    vendor.add(word.en);
    vendor.add(word.example);
  }
  for (const line of rosie) {
    vendor.add(line);
    // Any word in Rosie's subtitle can be tapped and is then read on its own.
    for (const token of tokenize(line)) if (token.isWord) vendor.add(token.text);
  }
  return { vendor: [...vendor], learner };
}
