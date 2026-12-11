// The café's words and lines, without the 3D (see engine/content.ts).

import type { SceneContent } from '../../engine/content';
import { allConversationLines, GLOSSARY, PEOPLE, TASKS } from './dialogue';
import { WORDS } from './words';

export const content: SceneContent = {
  id: 'cafe',
  words: WORDS,
  glossary: GLOSSARY,
  translations: {
    'zh-CN': async () => (await import('./translations/zh-CN')).default,
    'zh-TW': async () => (await import('./translations/zh-TW')).default,
  },
  npcs: Object.values(PEOPLE),
  tasks: TASKS,
  lines: allConversationLines,
};
