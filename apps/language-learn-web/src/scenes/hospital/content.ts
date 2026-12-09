// The hospital's words and lines, without the 3D (see engine/content.ts).

import type { SceneContent } from '../../engine/content';
import { allConversationLines, GLOSSARY, LEARNER_VOICE, PEOPLE } from './dialogue';
import { WORDS } from './words';

export const content: SceneContent = {
  id: 'hospital',
  words: WORDS,
  glossary: GLOSSARY,
  npcs: Object.values(PEOPLE),
  learnerVoice: LEARNER_VOICE,
  lines: allConversationLines,
};
