// Every scene on the site, in the order the home page lists them. Loading this file loads no
// scene: each one's code (and three.js) is fetched only when it is opened, so adding scenes
// never makes another one slower. tools/voice reads `content` of each to record its lines.

import type { SceneContent } from '../engine/content';
import type { SceneDefinition } from '../engine/scene';

export interface SceneEntry {
  id: string;
  /** The language taught; the scene lives at /<lang>/<id>. */
  lang: 'en';
  /** English name, big on the card. */
  title: string;
  /** What happens there, in a few words, under the title on the card. */
  subtitle: string;
  blurb: string;
  /** The card's colours (a gradient), in the scene's own mood. */
  cover: [string, string];
  content: () => Promise<SceneContent>;
  load: () => Promise<SceneDefinition>;
}

export const SCENES: SceneEntry[] = [
  {
    id: 'village',
    lang: 'en',
    title: 'Village',
    subtitle: 'The fruit stall',
    blurb: 'Walk around a little village and buy fruit from Rosie, in English.',
    cover: ['#bfe0a6', '#7fb6d9'],
    content: async () => (await import('./village/content')).content,
    load: async () => (await import('./village')).default,
  },
  {
    id: 'hospital',
    lang: 'en',
    title: 'Hospital',
    subtitle: 'A baby is born',
    blurb: "You're the mom-to-be: check in, get through labor, get an epidural, give birth, have your newborn checked, and get ready to go home.",
    cover: ['#f6c9d4', '#9fcfe0'],
    content: async () => (await import('./hospital/content')).content,
    load: async () => (await import('./hospital')).default,
  },
];

export function scenePath(entry: SceneEntry): string {
  return `/${entry.lang}/${entry.id}`;
}

export function findScene(lang: string, id: string): SceneEntry | undefined {
  return SCENES.find((entry) => entry.lang === lang && entry.id === id);
}
