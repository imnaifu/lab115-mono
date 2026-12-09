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
  /** Chinese name, for the card and the browser tab. */
  titleZh: string;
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
    titleZh: '村口水果摊',
    blurb: '在小村子里逛一逛，跟摊主 Rosie 用英语买水果。',
    cover: ['#bfe0a6', '#7fb6d9'],
    content: async () => (await import('./village/content')).content,
    load: async () => (await import('./village')).default,
  },
  {
    id: 'hospital',
    lang: 'en',
    title: 'Hospital',
    titleZh: '医院：迎接新生命',
    blurb: '你是准妈妈：前台登记、待产、打无痛、分娩、新生儿检查，一直到抱宝宝出院。',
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
