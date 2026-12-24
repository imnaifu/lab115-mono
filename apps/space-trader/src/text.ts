// Numbers, times and events in words.
import type { Note, State } from '../server/src/api-types.ts';
import { planetOf, type News } from '../server/src/rules.ts';
import { boxes, count, goodName, nameOf, say, shipName } from './lang.ts';

const HOUR = 3_600_000;
export const amount = (value: number) => Math.round(value).toLocaleString('en-US');
/** Whole credits, written with a $ so that a price is never taken for a quantity. */
export const money = (value: number) => `$${amount(value)}`;
export const signed = (value: number) => (Math.round(value) < 0 ? '−' : '+') + money(Math.abs(value));
export const tone = (value: number) => (Math.round(value) < 0 ? 'low' : 'high');

export function duration(ms: number): string {
  if (ms < 60_000) return say(`${Math.max(1, Math.ceil(ms / 1000))} 秒`, `${Math.max(1, Math.ceil(ms / 1000))}s`);
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return say(`${minutes} 分钟`, `${minutes} min`);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return say(`${Math.floor(hours / 24)} 天${hours % 24 ? ` ${hours % 24} 小时` : ''}`, `${Math.floor(hours / 24)}d${hours % 24 ? ` ${hours % 24}h` : ''}`);
  return say(`${hours} 小时${minutes % 60 ? ` ${minutes % 60} 分` : ''}`, `${hours}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`);
}
/** Always the reader's own time zone. */
export const clock = (time: number) => new Date(time).toLocaleTimeString(say('zh-CN', 'en-GB'), { hour: '2-digit', minute: '2-digit', hour12: false });

export function noteText(note: Note): string {
  switch (note.kind) {
    case 'toll': return say(`给海盗交了 ${note.qty} 箱过路费。`, `Paid the pirates ${count(note.qty)}.`);
    case 'fled': return say('甩掉了海盗，一箱没丢。', 'Shook off the pirates without losing a box.');
    case 'plundered': return say(`没跑掉，被海盗抢走 ${note.qty} 箱。`, `Couldn't get away: the pirates took ${count(note.qty)}.`);
    case 'storm': return say(`遇到太空风暴，颠坏了 ${note.qty} 箱。`, `A space storm broke ${count(note.qty)}.`);
    case 'crate': return say(`路上捡到 ${note.qty} 箱漂流的${goodName(note.good)}。`, `Picked up ${boxes(note.qty, note.good)} adrift.`);
    case 'rot': return say(`路上坏了 ${boxes(note.qty, note.good)}。`, `${boxes(note.qty, note.good)} spoiled on the way.`);
    case 'rival': {
      if (note.as === 'pirate') return say(`海盗在你路上时来卖了 ${boxes(note.qty, note.good)}赃货。`, `Pirates sold ${boxes(note.qty, note.good)} of loot here while you were flying.`);
      const who = shipName(note.who);
      return say(`${who}在你路上时先卖了 ${boxes(note.qty, note.good)}。`, `${who} sold ${boxes(note.qty, note.good)} here while you were flying.`);
    }
  }
}

export function newsTitle(item: News, season: State['season']): string {
  const place = nameOf(planetOf(season, item.planet).name);
  if (item.kind === 'pirates') return say(`海盗流窜到${place}`, `Pirates have moved to ${place}`);
  const good = goodName(item.good!);
  return item.kind === 'demand' ? say(`${place}急缺${good}`, `${place} is short of ${good}`) : say(`${place}的${good}大丰收`, `Bumper output of ${good} at ${place}`);
}
export function newsEffect(item: News): string {
  if (item.kind === 'pirates') return say('进出这里容易被抢，赃货在这里低价出手', 'ships to and from here get robbed, and the loot is sold here');
  const change = `+${Math.round((Math.exp(item.shift) - 1) * 100)}%`;
  return item.kind === 'demand' ? say(`需求 ${change}，价格会涨`, `need ${change}, price rising`) : say(`产量 ${change}，价格会跌`, `output ${change}, price falling`);
}
export function newsTime(item: News, now: number): string {
  if (item.kind === 'pirates') return say(`${duration(now - item.startAt)}前到的`, `arrived ${duration(now - item.startAt)} ago`);
  if (now >= item.startAt) return say(`进行中，还剩 ${duration(item.endAt - now)}`, `on now, ${duration(item.endAt - now)} left`);
  const lasts = duration(Math.round((item.endAt - item.startAt) / HOUR) * HOUR);
  return say(`${duration(item.startAt - now)}后开始，持续 ${lasts}`, `starts in ${duration(item.startAt - now)}, lasts ${lasts}`);
}
