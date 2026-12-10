// The village's words and lines, without the 3D (see engine/content.ts).

import type { SceneContent } from '../../engine/content';
import { allConversationLines, GLOSSARY, TASKS, VENDOR_ID, VENDOR_NAME } from './dialogue';
import { WORDS } from './words';

/** Rosie's Kokoro voice (picked by ear on 12-08; also the narrator's). */
export const VENDOR_VOICE = 'af_heart';

export const content: SceneContent = {
  id: 'village',
  words: WORDS,
  glossary: GLOSSARY,
  translations: {
    'zh-CN': async () => (await import('./translations/zh-CN')).default,
    'zh-TW': async () => (await import('./translations/zh-TW')).default,
  },
  npcs: [{ id: VENDOR_ID, name: VENDOR_NAME, voice: VENDOR_VOICE }],
  tasks: TASKS,
  lines: () => allConversationLines(WORDS.map((word) => word.id)),
};
