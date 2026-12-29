// Numbers, times and events in words.
import type { Note, State } from '../server/src/api-types.ts';
import { planetOf, raises, THEMES, type Craft, type EventKind, type Kind, type News, type Rush } from '../server/src/rules.ts';
import { boxes, count, goodName, load, nameOf, say, shipName } from './lang.ts';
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
    case 'plundered': return say(`${shipName(note.who)}抢走 ${load(note.goods)}`, `${shipName(note.who)} took ${load(note.goods)}`);
    case 'raided': return say(`抢到${shipName(note.who)}的 ${load(note.goods)}`, `Took ${load(note.goods)} from ${shipName(note.who)}`);
    case 'seized': return say(`海关没收 ${load(note.goods)}`, `Customs took ${load(note.goods)}`);
    case 'rush': return say(`悬赏收了 ${boxes(note.qty, note.good)}，每箱 ${money(note.price)}。`, `A bounty took ${boxes(note.qty, note.good)} at ${money(note.price)} each.`);
    case 'missed': return say(`${shipName(note.who)}先到，抢走了${goodName(note.good)}悬赏。`, `${shipName(note.who)} got to the ${goodName(note.good)} bounty first.`);
    case 'rival': {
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
  return [say(`${place}收 ${boxes(rush.left, rush.good)}`, `${place}: ${rush.left} ${goodName(rush.good)}`), say(`每箱价格，剩 ${hours} 小时`, `per box, ${hours}h left`)];
};
export const rushTerms = (rush: Rush, now: number) => say(`${rush.left} 箱，每箱 ${money(rush.price)}，还剩 ${duration(rush.endAt - now)}`, `${count(rush.left)} at ${money(rush.price)}, ${duration(rush.endAt - now)} left`);
const EVENT_TEXT: Record<EventKind, () => string> = {
  war: () => say('备战', 'War prep'), truce: () => say('停战', 'Truce'), festival: () => say('庆典', 'Festival'), plague: () => say('疫情', 'Outbreak'),
  storm: () => say('仓库失火', 'Fire'), strike: () => say('全员罢工', 'Strike'), lode: () => say('大批到货', 'Big delivery'), harvest: () => say('产量暴增', 'Boom'),
};
export function newsTitle(item: News, season: State['season']): string {
  const place = nameOf(planetOf(season, item.planet).name);
  return `${place}${say('：', ': ')}${EVENT_TEXT[item.kind]()}`;
}
/** For a tag: the event and which way it sends the price. */
export const eventTag = (item: News, now: number): string => `${now < item.startAt ? say('即将', 'Soon: ') : ''}${EVENT_TEXT[item.kind]()} ${raises(item) ? '↑' : '↓'}`;
/** What it does to these goods, or to all it moves. */
export function newsEffect(item: News, goods = item.goods): string {
  // Three names and a count are enough to read.
  const names = goods.slice(0, 3).map(goodName).join(say('、', ', ')) + (goods.length > 3 ? say(`等 ${goods.length} 种`, ` and ${goods.length - 3} more`) : '');
  const more = item.shift > 0;
  const { what, times } = THEMES[item.kind];
  // By the event itself, not by THEMES: a season keeps the events it was drawn with when the rules change.
  const grown = Math.round(Math.exp(item.shift));
  if (what === 'stock') return more ? say(`${names}库存变成 ${grown} 倍，价格大跌`, `${names}: stock ×${grown}, prices plunge`) : say(`${names}库存少了一半，价格大涨`, `${names}: half the stock gone, prices jump`);
  // These move the price at once (wantOf), and then the stock little by little for as long as they last.
  if (what === 'need') return more ? say(`${names}消耗变成 ${times} 倍，价格大涨，还会慢慢涨`, `${names}: use ×${times}, prices jump and keep rising`) : say(`${names}几乎没人用，价格大跌`, `${names}: hardly used, prices plunge`);
  return more ? say(`${names}产量变成 ${times} 倍，价格大跌，还会慢慢跌`, `${names}: output ×${times}, prices drop and keep falling`) : say(`${names}几乎停产，价格大涨，还会慢慢涨`, `${names}: output all but stops, prices jump and keep rising`);
}
export function newsTime(item: News, now: number): string {
  if (now < item.startAt) return say(`${duration(item.startAt - now)}后开始，持续 ${duration(item.endAt - item.startAt)}`, `starts in ${duration(item.startAt - now)}, lasts ${duration(item.endAt - item.startAt)}`);
  // A stock jumps once: nothing goes on, it only matters how long ago that was.
  if (THEMES[item.kind].what === 'stock') return now - item.startAt < 60_000 ? say('刚刚', 'just now') : say(`${duration(now - item.startAt)}前`, `${duration(now - item.startAt)} ago`);
  return say(`还剩 ${duration(item.endAt - now)}`, `${duration(item.endAt - now)} left`);
}

export const CRAFT_TEXT: Record<Craft, { name: () => string; does: () => string }> = {
  freighter: { name: () => say('货船', 'Freighter'), does: () => say('装得最多，易被抢', 'Biggest hold, robbed most') },
  smuggler: { name: () => say('走私船', 'Smuggler'), does: () => say('不交税，怕海关', 'Pays no tax, fears customs') },
  pirate: { name: () => say('海盗船', 'Pirate'), does: () => say('抢别人，不会被抢', 'Robs others, never robbed') },
};
export const KIND_TEXT: Record<Kind, () => string> = {
  raw: () => say('原料', 'Raw'), need: () => say('必需品', 'Essential'), arms: () => say('武器', 'Arms'), luxury: () => say('奢侈品', 'Luxury'),
};
