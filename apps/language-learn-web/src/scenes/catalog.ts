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
    subtitle: 'Labor and delivery',
    blurb: 'Six tasks in English, in any order: check in, contractions, an epidural, the birth, the newborn checkup, going home.',
    cover: ['#f6c9d4', '#9fcfe0'],
    content: async () => (await import('./hospital/content')).content,
    load: async () => (await import('./hospital')).default,
  },
  {
    id: 'cafe',
    lang: 'en',
    title: 'Café',
    subtitle: 'Order a coffee',
    blurb: 'Five tasks in English, in any order: order a drink, order something to eat, pick up your drink, fix a wrong order, find a seat.',
    cover: ['#ecd3b0', '#a9cbb7'],
    content: async () => (await import('./cafe/content')).content,
    load: async () => (await import('./cafe')).default,
  },
];

export function scenePath(entry: SceneEntry): string {
  return `/${entry.lang}/${entry.id}`;
}

export function findScene(lang: string, id: string): SceneEntry | undefined {
  return SCENES.find((entry) => entry.lang === lang && entry.id === id);
}
