// Numbers, times and events in words.
import type { Note, State } from '../server/src/api-types.ts';
import { planetOf, type Kind, type News, type Rush } from '../server/src/rules.ts';
import { boxes, count, goodName, nameOf, say, shipName } from './lang.ts';
import { BUYERS } from './names.ts';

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
    case 'plundered': return say(`遇到海盗，被抢走 ${note.qty} 箱。`, `Pirates took ${count(note.qty)}.`);
    case 'rush': return say(`悬赏收了 ${boxes(note.qty, note.good)}，每箱 ${money(note.price)}。`, `A bounty took ${boxes(note.qty, note.good)} at ${money(note.price)} each.`);
    case 'missed': return say(`${shipName(note.who)}先到，抢走了${goodName(note.good)}悬赏。`, `${shipName(note.who)} got to the ${goodName(note.good)} bounty first.`);
    case 'rival': {
      if (note.as === 'pirate') return say(`海盗在你路上时来卖了 ${boxes(note.qty, note.good)}赃货。`, `Pirates sold ${boxes(note.qty, note.good)} of loot here while you were flying.`);
      const who = shipName(note.who);
      return say(`${who}在你路上时先卖了 ${boxes(note.qty, note.good)}。`, `${who} sold ${boxes(note.qty, note.good)} here while you were flying.`);
    }
  }
}

export const rushTitle = (rush: Rush) => { const [zh, en] = BUYERS[rush.planet]; return say(`${zh}要${goodName(rush.good)}`, `${en} ${goodName(rush.good)}`); };
/** For the one line there is room for on the star map. */
export const rushShort = (rush: Rush, season: State['season'], now: number): [string, string] => {
  const place = nameOf(planetOf(season, rush.planet).name);
  const hours = Math.max(1, Math.round((rush.endAt - now) / 3_600_000));
  return [say(`${place}收 ${boxes(rush.left, rush.good)}`, `${place}: ${rush.left} ${goodName(rush.good)}`), say(`${money(rush.price)}/箱，剩 ${hours} 小时`, `${money(rush.price)}, ${hours}h`)];
};
export const rushTerms = (rush: Rush, now: number) => say(`${rush.left} 箱，每箱 ${money(rush.price)}，还剩 ${duration(rush.endAt - now)}`, `${count(rush.left)} at ${money(rush.price)}, ${duration(rush.endAt - now)} left`);
export function newsTitle(item: News, season: State['season']): string {
  const place = nameOf(planetOf(season, item.planet).name);
  if (item.kind === 'pirates') return say(`海盗在${place}附近`, `Pirates near ${place}`);
  const good = goodName(item.good!);
  if (item.kind === 'boom') return say(`${place}${good}大丰收`, `${place}: ${good} boom`);
  return say(`${place}${good}减产`, `${place}: ${good} slump`);
}
export function newsEffect(item: News): string {
  if (item.kind === 'pirates') return say('治安少 40 分，进出都容易被抢，赃货在这里低价出手', 'safety is down 40: flights in and out get robbed more, and the loot is sold here');
  const times = Math.exp(item.shift);
  if (item.kind === 'boom') return say(`产量是平时的 ${times.toFixed(1)} 倍`, `output ${times.toFixed(1)}× the usual`);
  return say(`产量只有平时的 ${Math.round(times * 100)}%`, `output ${Math.round(times * 100)}% of the usual`);
}
export function newsTime(item: News, now: number): string {
  if (item.kind === 'pirates') return say(`${duration(now - item.startAt)}前到的`, `arrived ${duration(now - item.startAt)} ago`);
  // Nobody knows when a swing will be over.
  if (item.kind === 'boom' || item.kind === 'slump') return say(`${duration(now - item.startAt)}前开始`, `began ${duration(now - item.startAt)} ago`);
  return say(`还剩 ${duration(item.endAt - now)}`, `${duration(item.endAt - now)} left`);
}

export const KIND_TEXT: Record<Kind, () => string> = {
  raw: () => say('原料', 'Raw'), need: () => say('必需品', 'Essential'), arms: () => say('武器', 'Arms'), luxury: () => say('奢侈品', 'Luxury'),
};
