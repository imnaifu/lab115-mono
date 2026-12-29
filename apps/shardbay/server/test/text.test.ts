import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THEMES, type EventKind, type News } from '../src/rules.ts';

test('every event says what changes, by how much, and where the price goes', async () => {
  // The page's text reads the language from the browser as it loads.
  Object.assign(globalThis, { localStorage: { getItem: () => 'zh', setItem: () => undefined }, document: { documentElement: {} } });
  // By a variable, so that the server's type check stays out of the page's code, which needs a browser's types.
  const [textFile, langFile] = ['../../src/text.ts', '../../src/lang.ts'];
  const { newsEffect } = (await import(textFile)) as { newsEffect: (item: News) => string };
  const { setLang } = (await import(langFile)) as { setLang: (lang: 'zh' | 'en') => void };
  const say = (kind: EventKind) => newsEffect({ kind, planet: 'vine', goods: ['gel'], shift: Math.log(THEMES[kind].times), startAt: 0, endAt: 1, announceAt: 0 } as News);
  const all = () => Object.fromEntries((Object.keys(THEMES) as EventKind[]).map((kind) => [kind, say(kind)]));
  assert.match(newsEffect({ kind: 'lode', planet: 'vine', goods: ['gel'], shift: Math.log(2) } as News), /变成 2 倍/, 'an event drawn before the rules changed still tells what it did');
  assert.deepEqual(all(), {
    lode: '再生凝胶库存变成 5 倍，价格大跌', storm: '再生凝胶库存少了一半，价格大涨',
    harvest: '再生凝胶产量变成 3 倍，价格大跌，还会慢慢跌', strike: '再生凝胶几乎停产，价格大涨，还会慢慢涨',
    war: '再生凝胶消耗变成 10 倍，价格大涨，还会慢慢涨', festival: '再生凝胶消耗变成 10 倍，价格大涨，还会慢慢涨', plague: '再生凝胶消耗变成 10 倍，价格大涨，还会慢慢涨',
    truce: '再生凝胶几乎没人用，价格大跌',
  });
  setLang('en');
  assert.match(say('harvest'), /: output ×3, prices drop and keep falling$/);
  assert.match(say('strike'), /: output all but stops, prices jump and keep rising$/);
  assert.match(say('festival'), /: use ×10, prices jump and keep rising$/);
  assert.match(say('truce'), /: hardly used, prices plunge$/);
});
