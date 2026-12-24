// Chinese or English. Every sentence is written in both, side by side: say('卖出', 'Sell').
import { useSyncExternalStore } from 'react';
import { GOODS, type GoodId } from '../server/src/rules.ts';
import { GOODS_EN, NAMES_EN } from './names.ts';

export type Lang = 'zh' | 'en';
const KEY = 'space-trader-lang';
const saved = localStorage.getItem(KEY);
let lang: Lang = saved === 'zh' || saved === 'en' ? saved : navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
const listeners = new Set<() => void>();

function showOnPage(): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = say('曲速商人', 'Warp Trader');
}
export const say = (zh: string, en: string) => (lang === 'zh' ? zh : en);
export function setLang(next: Lang): void {
  lang = next;
  localStorage.setItem(KEY, next);
  showOnPage();
  listeners.forEach((listener) => listener());
}
/** Used once at the top: a switch redraws everything below it. */
export const useLang = () => useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => lang);

export const goodName = (good: GoodId) => say(GOODS[good].name, GOODS_EN[good]);
/** A planet. */
export const nameOf = (name: string) => say(name, NAMES_EN[name] ?? name);
/** A ship: a name it was given is translated, one somebody chose stays as it is. */
export const shipName = (name: string) => say(name, name.replace(/^[^-]+(?=$|-\d+$)/, (given) => NAMES_EN[given] ?? given));
export const boxes = (qty: number, good: GoodId) => say(`${qty} 箱${goodName(good)}`, `${qty} ${qty === 1 ? 'box' : 'boxes'} of ${goodName(good)}`);
export const load = (items: { qty: number; good: GoodId }[]) => items.map(({ qty, good }) => boxes(qty, good)).join(say('、', ', '));
export const count = (qty: number) => say(`${qty} 箱`, `${qty} ${qty === 1 ? 'box' : 'boxes'}`);
showOnPage();
