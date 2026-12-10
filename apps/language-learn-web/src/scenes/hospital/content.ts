// The hospital's words and lines, without the 3D (see engine/content.ts).

import type { SceneContent } from '../../engine/content';
import { allConversationLines, GLOSSARY, LEARNER_VOICE, PEOPLE, TASKS } from './dialogue';
import { WORDS } from './words';

export const content: SceneContent = {
  id: 'hospital',
  words: WORDS,
  glossary: GLOSSARY,
  translations: {
    'zh-CN': async () => (await import('./translations/zh-CN')).default,
    'zh-TW': async () => (await import('./translations/zh-TW')).default,
  },
  npcs: Object.values(PEOPLE),
  tasks: TASKS,
  learnerVoice: LEARNER_VOICE,
  lines: allConversationLines,
};
