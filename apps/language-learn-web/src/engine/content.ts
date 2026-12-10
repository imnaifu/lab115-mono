// A scene's words and lines, without any 3D: what tools/voice records, and what the scene's
// 3D side (scenes/<id>/index.ts) builds on. Kept free of three.js so Node can load it.

import { tokenize } from '../ui/dom';
import type { NativeLang, Translations } from '../data/native';
import { registerWords, type Word } from '../data/words';

export interface NpcInfo {
  id: string;
  /** Shown above their lines in the dialogue panel. */
  name: string;
  /** Kokoro voice their lines are recorded with. */
  voice: string;
}

/**
 * One thing to get done in a scene, by talking to someone. Tasks don't depend on each other:
 * any can be done first, and each counts only when finished (a task left halfway is never
 * recorded).
 */
export interface TaskInfo {
  /** Stable id, stored with each completion on the server ("buy-apples"). */
  id: string;
  /** Short English name for the task list ("Buy apples"). */
  title: string;
  /** Who to talk to (an id in npcs). */
  npc: string;
  /** Who and where, for the task list ("Rosie · fruit stall"). */
  where: string;
}

export interface SceneContent {
  id: string;
  /** Everything in the scene that can be tapped and learned. */
  words: Word[];
  /** Subtitle glosses for words the scene's lines use beyond the common ones. */
  glossary: [string, string][];
  /** Its words in each learner language, loaded only for the learner's own. */
  translations: Record<NativeLang, () => Promise<Translations>>;
  npcs: NpcInfo[];
  /** The scene's tasks, in the order the task list shows them. */
  tasks: TaskInfo[];
  /** The learner's voice in this scene, whatever their character (the mother in the
   *  hospital is always a woman's voice). Missing: each character's own voice. */
  learnerVoice?: string;
  /** Every line each NPC (by id) and the learner ("learner") can ever say. */
  lines(): Map<string, Set<string>>;
}

export interface SpokenTexts {
  /** Kokoro voice → texts in it. */
  byVoice: Map<string, Set<string>>;
  /** Said in whichever voice the learner's character has. */
  learner: Set<string>;
}

/**
 * Everything a scene can say out loud, by voice. Word cards (the word and its example) and
 * any word tapped in a subtitle are read by the narrator.
 */
export function spokenTexts(content: SceneContent, narratorVoice: string): SpokenTexts {
  const byVoice = new Map<string, Set<string>>();
  const add = (voice: string, text: string) => {
    if (!byVoice.has(voice)) byVoice.set(voice, new Set());
    byVoice.get(voice)!.add(text);
  };
  for (const word of content.words) {
    add(narratorVoice, word.en);
    add(narratorVoice, word.example);
  }
  // Lines are built from the words ("That's an apple."), which they look up by id.
  registerWords(content.words);
  const lines = content.lines();
  for (const npc of content.npcs) {
    for (const line of lines.get(npc.id) ?? []) {
      add(npc.voice, line);
      for (const token of tokenize(line)) if (token.isWord) add(narratorVoice, token.text);
    }
  }
  const learner = lines.get('learner') ?? new Set<string>();
  if (content.learnerVoice) {
    for (const text of learner) add(content.learnerVoice, text);
    return { byVoice, learner: new Set() };
  }
  return { byVoice, learner };
}
