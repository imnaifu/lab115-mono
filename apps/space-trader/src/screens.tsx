// The game's screens. App.tsx plays them against the server, Practice.tsx on the newcomer's map.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Board, ShipView, State } from '../server/src/api-types.ts';
import {
  afterRot, AUTO_SELL_MARGIN, boxesLost, BUILD, buildCost, costOf, dangerOf, depthAt, ENGINE_TIME, flightHours, flightCost, GOODS, HOLDS, LEVELS, maxQty, newsFlow, paysAt, perMinute, pirateRisk, planetOf, purseOf, RECIPES, RELIEF, robbedShare, sellAll, stockOf, slotsOf, standardStock, stormRisk, taxOf, tradesOf, TUTORIAL, usualMake, usualNeed, WEAPON_LOSS,
  type GoodId, type Item, type Part, type PlanetId,
} from '../server/src/rules.ts';
import { getBoard } from './api.ts';
import { boxes, count, goodName, load, nameOf, personName, say, setLang } from './lang.ts';
import { GoodIcon, HoldGrid, PlanetIcon, Rocket, type Tab } from './art.tsx';
import { StarMap } from './StarMap.tsx';
import { clock, duration, money, newsEffect, newsTime, newsTitle, noteText, signed, tone } from './text.ts';

const HOUR = 3_600_000;
/** What the player is about to buy. */
export type Order = { good: GoodId; qty: number }[];
export type Screen = Tab | 'dest' | 'reveal';
export type Run = (action: string, body?: object) => Promise<boolean>;

/** Held for a second, so that a jump, which can't be taken back, never happens by accident. */
function HoldButton({ onHeld, disabled, children }: { onHeld: () => void; disabled?: boolean; children: ReactNode }) {
  const [holding, setHolding] = useState(false);
  const act = useRef(onHeld);
  act.current = onHeld;
  useEffect(() => {
    if (!holding) return;
    const timer = setTimeout(() => { setHolding(false); act.current(); }, 1000);
    const stop = () => setHolding(false);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => { clearTimeout(timer); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); window.removeEventListener('blur', stop); };
  }, [holding]);
  return (
    <button className={`btn main ${holding ? 'holding' : ''}`} disabled={disabled} onPointerDown={() => setHolding(true)} onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); setHolding(true); } }} onKeyUp={() => setHolding(false)}>
      <i /><span>{children}</span>
    </button>
  );
}

export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(() => (matchMedia('(prefers-reduced-motion:reduce)').matches ? value : 0));
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return setShown(value);
    const started = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, (time - started) / 800));
      setShown(value * (1 - (1 - part) ** 3));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <div className={`pnl ${tone(value)}`}>{signed(shown)}</div>;
}

export const Warp = () => (
  <div className="warp" aria-hidden="true">
    <svg viewBox="-150 -295 300 590" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
      {Array.from({ length: 30 }, (_, i) => {
        const angle = i * 0.2094 + (i % 3) * 0.05;
        const start = 20 + (i % 4) * 12;
        return <line key={i} x1={Math.cos(angle) * start} y1={Math.sin(angle) * start} x2={Math.cos(angle) * 420} y2={Math.sin(angle) * 420} />;
      })}
    </svg>
  </div>
);

export const Head = ({ title, cash, onBack }: { title: string; cash: number; onBack?: () => void }) => (
  <div className="top">{onBack ? <button className="back" onClick={onBack}>‹ {title}</button> : <h1>{title}</h1>}<small>{say('信用点', 'Credits')} {money(cash)}</small></div>
);

const depthIn = (state: State, planet: PlanetId) => depthAt(state.season.depth, state.season, planet);
/** What these goods would earn at a planet's prices now, after `hours` of spoiling. */
const gainAt = (state: State, planet: PlanetId, items: Item[], hours: number) =>
  sellAll(items.map(({ good, qty }) => ({ good, qty: afterRot(good, qty, hours) })), (good) => state.prices[planet][good], depthIn(state, planet), state.funds[planet]).revenue - costOfAll(items);
const percent = (share: number) => `${Math.round(share * 100)}%`;
const PARTS: { part: Part; name: () => string; effect: (level: number) => string }[] = [
  { part: 'hold', name: () => say('货舱', 'Hold'), effect: (level) => say(`${HOLDS[level]} 格`, `${HOLDS[level]} slots`) },
  { part: 'engine', name: () => say('超空间引擎', 'Hyperdrive'), effect: (level) => (level ? say(`航程短 ${percent(1 - ENGINE_TIME[level])}`, `${percent(1 - ENGINE_TIME[level])} less time`) : say('标准航速', 'standard speed')) },
  { part: 'weapon', name: () => say('武器', 'Weapons'), effect: (level) => (level ? say(`被抢时少丢 ${percent(1 - WEAPON_LOSS[level])}`, `lose ${percent(1 - WEAPON_LOSS[level])} less to pirates`) : say('没有武器', 'unarmed')) },
];
/** A planet's purse in words: how full it is, and what it pays when it runs low. */
function Purse({ state, planet }: { state: State; planet: PlanetId }) {
  const pays = paysAt(state.funds[planet]);
  return <b className={pays < 0.995 ? 'low' : ''}>{money(state.funds[planet] * purseOf(depthIn(state, planet)))} {pays < 0.995 ? say(`紧张，收购价打 ${(pays * 10).toFixed(1)} 折`, `low: pays ${percent(pays)} of the price`) : say('充足，按原价收购', 'ample: pays in full')}</b>;
}

export function MapScreen({ state, ship, now, busy, run, practice, onPlanet, onReveal }: {
  state: State; ship: ShipView; now: number; busy: boolean; run: Run; practice?: boolean;
  onPlanet: (id: PlanetId | null) => void; onReveal: () => void;
}) {
  const [reading, setReading] = useState(false);
  const { cargo, flight } = ship;
  const here = nameOf(planetOf(state.season, ship.planet).name);
  const headline = state.news[0];

  let sheet: ReactNode;
  if (flight && ship.pirates && cargo) {
    sheet = (
      <>
        <b>{say('海盗拦住了你', 'Pirates stopped you')}</b>
        <p className="mid">{say(`船上有 ${load(cargo.items)}。到港前不选，就自动交过路费。`, `You carry ${load(cargo.items)}. Without an answer before you land, you pay.`)}</p>
        <button className="btn main" disabled={busy} onClick={() => void run('pirates', { ship: ship.id, choice: 'pay' })}>{say(`交 ${boxesLost(cargo.items, robbedShare('toll', ship.weapon))} 箱过路费`, `Pay ${count(boxesLost(cargo.items, robbedShare('toll', ship.weapon)))}`)}</button>
        <button className="btn" disabled={busy} onClick={() => void run('pirates', { ship: ship.id, choice: 'flee' })}>{say(`逃跑：六成没事，四成丢 ${boxesLost(cargo.items, robbedShare('plunder', ship.weapon))} 箱`, `Run: 60% safe, 40% lose ${count(boxesLost(cargo.items, robbedShare('plunder', ship.weapon)))}`)}</button>
      </>
    );
  } else if (flight && cargo) {
    const left = Math.max(0, flight.arriveAt - now);
    const value = gainAt(state, flight.to, cargo.items, (flight.arriveAt - flight.departAt) / HOUR);
    const nextMode = { ask: 'profit', profit: 'now', now: 'ask' }[ship.autoSell];
    sheet = (
      <>
        <div className="row"><b>{left ? say(`还有 ${duration(left)}`, `${duration(left)} to go`) : say('正在进港…', 'Docking…')}</b>{cargo.pay !== null ? <b className="high">{say('送到得', 'Pays')} {cargo.pay}</b> : <b className={tone(value)}>{say('现价', 'Now')} {signed(value)}</b>}</div>
        <div className="bar"><i style={{ width: `${Math.min(100, ((now - flight.departAt) / (flight.arriveAt - flight.departAt)) * 100)}%` }} /></div>
        <p className="mid">{say(`${load(cargo.items)}飞往${here}，${clock(flight.arriveAt)} 到，不能改道`, `${load(cargo.items)} to ${here}, landing ${clock(flight.arriveAt)}. No turning back`)}</p>
        {ship.notes.map((note, i) => <p key={i} className="mid">{noteText(note)}</p>)}
        {cargo.pay === null && !practice && (
          <button className="btn" disabled={busy} onClick={() => void run('auto', { ship: ship.id, mode: nextMode })}>
            {say('到港后：', 'On arrival: ')}{{ ask: say('等我决定', 'wait for me'), profit: say(`赚 ${percent(AUTO_SELL_MARGIN)} 以上的自动卖`, `sell what earns ${percent(AUTO_SELL_MARGIN)}+`), now: say('马上自动卖', 'sell at once') }[ship.autoSell]}
          </button>
        )}
      </>
    );
  } else if (cargo) {
    sheet = <><b>{say(`到了${here}`, `Arrived at ${here}`)}</b><p className="mid">{say(`${load(cargo.items)}，看看赚了没有`, `${load(cargo.items)}. Did it pay off?`)}</p><button className="btn main" onClick={onReveal}>{say('收货', 'Unload')}</button></>;
  } else {
    const sale = ship.lastSale;
    sheet = (
      <>
        <b>{say(`停在${here}，空舱`, `Docked at ${here}, hold empty`)}</b>
        <p className="mid">{sale ? <>{sale.auto ? say('自动卖出', 'Auto-sold') : say('上一趟卖出', 'Last sale:')} {load(sale.items)}{say('，', ', ')}<b className={tone(sale.profit)}>{signed(sale.profit)}</b></> : say('先买点货再出发', 'Buy something first')}</p>
        {sale?.auto && sale.notes.map((note, i) => <p key={i} className="mid">{noteText(note)}</p>)}
        <button className="btn main" onClick={() => onPlanet(null)}>{say('看市场', 'See market')}</button>
        {state.me.canTakeRelief && <button className="btn" disabled={busy} onClick={() => void run('relief')}>{say(`没本钱了：帮老乔送趟冰，得 ${RELIEF.pay}`, `Broke? Deliver ice for Old Joe, get ${RELIEF.pay}`)}</button>}
      </>
    );
  }

  return (
    <>
      <Head title={say('星图', 'Map')} cash={state.me.cash} />
      {state.season.endsAt - now < 24 * HOUR && <p className="ending">{say(`本周还剩 ${duration(Math.max(0, state.season.endsAt - now))}（${clock(state.season.endsAt)} 截止），到时没卖掉的货不算`, `${duration(Math.max(0, state.season.endsAt - now))} left this week (ends ${clock(state.season.endsAt)}). Unsold cargo won't count`)}</p>}
      {headline && (
        <div className="news">
          <button aria-expanded={reading} onClick={() => setReading(!reading)}>
            <span className="tag">{say('新闻', 'News')}</span><b>{newsTitle(headline, state.season)}</b><small>{state.news.length > 1 ? say(`共 ${state.news.length} 条`, `${state.news.length} items`) : ''} {reading ? '▴' : '▾'}</small>
          </button>
          {reading && <ul>{state.news.map((item) => (
            <li key={item.announceAt}><b>{newsTitle(item, state.season)}</b><span className={item.kind === 'glut' ? 'low' : 'high'}>{newsEffect(item)}</span><small className="mid">{newsTime(item, now)}</small></li>
          ))}</ul>}
        </div>
      )}
      <div className="map"><StarMap {...{ state, ship, now }} onPlanet={onPlanet} /></div>
      <div className="sheet">
        {sheet}
      </div>
    </>
  );
}

/** What a planet is known for, who is on the way there, and any pirates about. */
function PlanetFacts({ state, planet, known, now }: { state: State; planet: PlanetId; known: ReturnType<typeof tradesOf>; now: number }) {
  const list = (goods: GoodId[]) => goods.map(goodName).join(say('、', ', '));
  const pirates = state.pirates?.planet === planet ? state.pirates : null;
  const { size } = planetOf(state.season, planet);
  return (
    <div className="facts">
      <p><span className="mid">{say('市场', 'Market')}</span> <b>{size > 1 ? say('大星球：货多，价格稳', 'big: plenty of goods, steady prices') : size < 1 ? say('小星球：货少，价格一碰就动', 'small: few goods, prices move easily') : say('中等', 'medium')}</b></p>
      {known.makes.length > 0 && <p><span className="mid">{say('盛产', 'Makes')}</span> <b className="low">{list(known.makes)}</b></p>}
      {known.lacks.length > 0 && <p><span className="mid">{say('缺', 'Short of')}</span> <b className="high">{list(known.lacks)}</b></p>}
      <p><span className="mid">{say('国库', 'Purse')}</span> <Purse state={state} planet={planet} /></p>
      <p><span className="mid">{say('正飞过来', 'On the way here')}</span> <b>{say(`${state.inbound[planet]} 条船`, state.inbound[planet] === 1 ? '1 ship' : `${state.inbound[planet]} ships`)}</b></p>
      {pirates && <p className="flash">{say(`海盗在这里，来了 ${duration(now - pirates.since)}`, `Pirates are here, for ${duration(now - pirates.since)} now`)}{pirates.strength >= 1.15 ? say('，正壮大', ', and growing strong') : pirates.strength <= 0.85 ? say('，比较虚弱', ', and weak') : ''}{say('。', '. ')}{pirates.sold > 0 ? say(`已卖掉 ${pirates.sold} 箱赃货`, `${count(pirates.sold)} of loot sold`) : say('还没卖赃货', 'No loot sold yet')}</p>}
    </div>
  );
}
/** The stock of a good and where it's heading, boxes a minute. */
function StockLine({ state, planet, good, now }: { state: State; planet: PlanetId; good: GoodId; now: number }) {
  const { coef, goods } = state.season;
  const depth = depthIn(state, planet);
  const usual = coef[planet][good];
  const { make, inputs } = state.flows[planet][good];
  const news = newsFlow(state.news, planet, good, now);
  const stock = stockOf(good, state.prices[planet][good], depth);
  const makes = perMinute(good, depth) * usualMake(usual) * make * news.make;
  const needs = perMinute(good, depth) * usualNeed(usual) * news.need;
  // What is really used goes with the stock, so this is where the stock, and with it the price, is heading.
  const change = makes - (needs * stock) / standardStock(good, depth);
  const input = RECIPES[good];
  return (
    <>
      <small className="mid">{say('库存', 'Stock')} {money(stock)} {change > 0.15 ? '↑' : change < -0.15 ? '↓' : ''} · {say('每分钟产', 'makes')} {makes.toFixed(1)}{say('，需', ', needs')} {needs.toFixed(1)}{say('', ' /min')}</small>
      {input && goods.includes(input) && Math.abs(inputs - 1) >= 0.08 && <small className="mid">{inputs < 1
        ? say(`缺原料${goodName(input)}，产量 −${percent(1 - inputs)}`, `Short of ${goodName(input)}: output −${percent(1 - inputs)}`)
        : say(`原料${goodName(input)}充足，产量 +${percent(inputs - 1)}`, `Plenty of ${goodName(input)}: output +${percent(inputs - 1)}`)}</small>}
    </>
  );
}

/** The order cut down to what the hold, the money and the shelves allow right now, with its cost. */
/** Money to shop with: the next jump's cost is kept back, so that no ship is stranded. The practice trip is free. */
const toSpend = (state: State, ship: ShipView) => Math.max(0, state.me.cash - (state.season.id ? flightCost(ship) : 0));
function fit(state: State, ship: ShipView, order: Order): Item[] {
  let room = HOLDS[ship.hold] - slotsOf(ship.cargo?.items ?? []);
  let cash = toSpend(state, ship);
  return order.flatMap(({ good, qty }) => {
    const price = state.prices[ship.planet][good];
    const fits = Math.min(qty, maxQty(good, price, cash, room, depthIn(state, ship.planet)));
    if (fits < 1) return [];
    const cost = costOf(good, price, fits, depthIn(state, ship.planet));
    room -= fits * GOODS[good].size;
    cash -= cost;
    return [{ good, qty: fits, cost }];
  });
}
const costOfAll = (items: Item[]) => items.reduce((sum, { cost }) => sum + cost, 0);

export function Market({ state, ship, now, practice, look, order, onLook, onOrder, onGo }: { practice?: boolean; state: State; ship: ShipView; now: number; look: PlanetId | null; order: Order; onLook: (id: PlanetId) => void; onOrder: (order: Order) => void; onGo: () => void }) {
  const planet = look ?? ship.planet;
  const docked = !ship.flight && planet === ship.planet;
  const canBuy = docked && (ship.cargo?.pay ?? null) === null;
  const { planets, goods } = state.season;
  const depth = depthIn(state, planet);
  const known = practice ? { makes: [], lacks: [] } : tradesOf(state.season.coef[planet], goods);
  const ordered = [planetOf(state.season, ship.planet), ...planets.filter((each) => each.id !== ship.planet)];
  const aboard = ship.cargo?.items ?? [];
  const buying = canBuy ? fit(state, ship, order) : [];
  const used = slotsOf(aboard) + slotsOf(buying);
  const size = HOLDS[ship.hold];
  const cash = toSpend(state, ship) - costOfAll(buying);
  const change = (good: GoodId, qty: number) => {
    const next = buying.map(({ good: each, qty: count }) => ({ good: each, qty: each === good ? qty : count })).filter((each) => each.qty > 0);
    onOrder(next.some((each) => each.good === good) || qty < 1 ? next : [...next, { good, qty }]);
  };
  return (
    <>
      <Head title={say('市场', 'Market')} cash={state.me.cash} />
      <div className="seg many">{ordered.map((each) => <button key={each.id} aria-pressed={each.id === planet} onClick={() => onLook(each.id)}>{nameOf(each.name)}</button>)}</div>
      <div className="body">
        <p className="mid small">{canBuy ? say(`船停在这里，货舱 ${size} 格，可以混装`, `Your ship is here, ${size} slots. Mix goods as you like`) : docked ? say('先把老乔的货交了', "Hand over Old Joe's delivery first") : ship.flight ? say('船在路上，只能看价', 'Your ship is flying: prices only') : say(`船在${planetOf(state.season, ship.planet).name}，这里只能看价`, `Your ship is at ${nameOf(planetOf(state.season, ship.planet).name)}: prices only`)}</p>
        {ship.lastSale && docked && <p className="why">{say('上一趟卖出', 'Last sale:')} {load(ship.lastSale.items)}{say('，', ', ')}<b className={tone(ship.lastSale.profit)}>{signed(ship.lastSale.profit)}</b></p>}
        {!practice && <PlanetFacts state={state} planet={planet} known={known} now={now} />}
        {goods.map((good) => {
          const price = state.prices[planet][good];
          const off = Math.round((price / GOODS[good].base - 1) * 100);
          const chosen = buying.find((each) => each.good === good)?.qty ?? 0;
          // What could be had of this good if everything else in the order stays.
          const most = canBuy ? Math.max(chosen, maxQty(good, price, cash + (buying.find((each) => each.good === good)?.cost ?? 0), size - used + chosen * GOODS[good].size, depth)) : 0;
          const step = Math.max(1, Math.round(size / GOODS[good].size / 10));
          const item = state.news.find((each) => each.planet === planet && each.good === good);
          return (
            <div className="good" key={good}>
              <GoodIcon good={good} />
              <div>
                <strong>{money(price)}</strong> {goodName(good)}{known.makes.includes(good) && <em className="known low">{say('特产', 'made here')}</em>}{known.lacks.includes(good) && <em className="known high">{say('紧缺', 'scarce')}</em>}
                <small className="mid">{say(`每箱 ${GOODS[good].size} 格`, `${GOODS[good].size} ${GOODS[good].size === 1 ? 'slot' : 'slots'} a box`)} · {say('税', 'tax')} {Math.round(taxOf(good) * 100)}%{GOODS[good].rot ? say(' · 易坏', ' · spoils') : ''}</small>
                <small className={off <= -10 ? 'low' : off >= 10 ? 'high' : 'mid'}>{off <= -10 ? say(`▼ 便宜 ${-off}%`, `▼ ${-off}% cheap`) : off >= 10 ? say(`▲ 贵 ${off}%`, `▲ ${off}% dear`) : say('价格正常', 'usual price')}</small>
                {!practice && <StockLine state={state} planet={planet} good={good} now={now} />}
                {item && <small className="flash">{say('新闻：', 'News: ')}{newsEffect(item)}{say('，', ', ')}{newsTime(item, now)}</small>}
              </div>
              {canBuy && (chosen && !practice ? (
                <div className="count">
                  <button aria-label={say(`少买${goodName(good)}`, `Less ${goodName(good)}`)} onClick={() => change(good, chosen - step)}>−</button>
                  <b>{chosen}</b>
                  <button aria-label={say(`多买${goodName(good)}`, `More ${goodName(good)}`)} disabled={most <= chosen} onClick={() => change(good, Math.min(most, chosen + step))}>+</button>
                </div>
              ) : chosen ? <b>{count(chosen)}</b> : <button className="buy" aria-label={say(`买${goodName(good)}`, `Buy ${goodName(good)}`)} disabled={most < 1 || (practice && good !== TUTORIAL.good)} onClick={() => change(good, most)}>{say('买', 'Buy')}</button>)}
            </div>
          );
        })}
        <p className="mid small">{say('便宜和贵，都是和全星系的基准价比', 'Cheap and dear are against the galaxy-wide base price')}</p>
        {!practice && <p className="mid small">{say('库存越少越贵：少一半，价格翻倍。库存少时大家省着用，多时用得快。', 'The thinner the stock, the dearer: half the stock, twice the price. A thin stock is eked out, a full one is used faster.')}</p>}
      </div>
      {canBuy && used > 0 && (
        <div className="sheet">
          <div className="row"><b>{say(`货舱 ${used} / ${size} 格`, `Hold ${used} / ${size}`)}</b>{buying.length > 0 && <small className="mid">{say('成本', 'Cost')} {money(costOfAll(buying))}</small>}</div>
          <HoldGrid size={size} items={[...aboard, ...buying.map((each) => ({ ...each, planned: true }))]} />
          {buying.length > 0 && used >= size && !practice && <p className="mid small">{say('装满了。按 − 腾出格子，可以换别的货', 'Full. Tap − to make room for something else')}</p>}
          <button className="btn main" onClick={onGo}>{say('选目的地', 'Choose where to go')}</button>
        </div>
      )}
    </>
  );
}

export function Destinations({ state, ship, now, busy, practice, order, onBack, onJump }: {
  state: State; ship: ShipView; now: number; busy: boolean; practice?: boolean; order: Order; onBack: () => void; onJump: (body: object) => void;
}) {
  const [sort, setSort] = useState<'time' | 'gain'>('gain');
  const [picked, setPicked] = useState<PlanetId | null>(null);
  const buying = fit(state, ship, order);
  const items = [...(ship.cargo?.items ?? [])];
  for (const each of buying) {
    const aboard = items.findIndex((item) => item.good === each.good);
    if (aboard < 0) items.push(each);
    else items[aboard] = { good: each.good, qty: items[aboard].qty + each.qty, cost: items[aboard].cost + each.cost };
  }
  const cost = costOfAll(buying);
  const flying = practice ? 0 : flightCost(ship);
  const short = cost + flying > state.me.cash;
  const from = planetOf(state.season, ship.planet);
  const options = state.season.planets.filter((planet) => planet.id !== ship.planet).map((planet) => {
    const hours = practice ? TUTORIAL.seconds / 3600 : flightHours(from, planet, ship.engine);
    return {
      planet, hours, arriveAt: now + hours * HOUR,
      spoiled: items.reduce((sum, { good, qty }) => sum + qty - afterRot(good, qty, hours), 0),
      gain: gainAt(state, planet.id, items, hours) - flying,
      pirates: pirateRisk(hours, dangerOf(state.season, state.pirates, from, planet)),
      item: state.news.find((each) => each.planet === planet.id && (each.kind === 'pirates' || items.some((item) => item.good === each.good))),
    };
  }).sort((a, b) => (sort === 'time' ? a.hours - b.hours : b.gain - a.gain));
  const target = options.find((option) => option.planet.id === picked) ?? options.reduce((best, option) => (option.gain > best.gain ? option : best));
  return (
    <>
      <Head title={say('选目的地', 'Where to?')} cash={state.me.cash} onBack={onBack} />
      <div className="body">
        <div className="why"><b>{load(items)}</b><small className="mid block">{say(`占 ${slotsOf(items)} / ${HOLDS[ship.hold]} 格`, `${slotsOf(items)} / ${HOLDS[ship.hold]} slots`)}{cost > 0 && <> · {say('成本', 'cost')} {money(cost)}</>}</small></div>
        {!practice && <div className="seg">
          <button aria-pressed={sort === 'gain'} onClick={() => setSort('gain')}>{say('赚得多在前', 'Best profit')}</button>
          <button aria-pressed={sort === 'time'} onClick={() => setSort('time')}>{say('近的在前', 'Nearest')}</button>
        </div>}
        {options.map((option) => (
          <button key={option.planet.id} className="dest" aria-pressed={option === target} onClick={() => setPicked(option.planet.id)}>
            <PlanetIcon id={option.planet.id} size={36} />
            <span>
              <b>{nameOf(option.planet.name)}</b>
              <small>{duration(option.hours * HOUR)}{!practice && <> · <span className={option.pirates >= 0.15 ? 'danger' : ''}>{say('抢劫', 'pirates')} {percent(option.pirates)}</span> · {say('风暴', 'storm')} {percent(stormRisk(option.hours))}</>}</small>
              {!practice && <small>{state.inbound[option.planet.id] ? say(`${state.inbound[option.planet.id]} 条船也在飞去`, `${state.inbound[option.planet.id]} also heading there`) : say('没有船飞去', 'nobody heading there')}{option.spoiled ? say(` · 约坏 ${option.spoiled} 箱`, ` · ~${option.spoiled} will spoil`) : ''}</small>}
              {option.item && <small className="flash">{say('新闻：', 'News: ')}{newsEffect(option.item)}{say('，', ', ')}{newsTime(option.item, now)}</small>}
              {!practice && paysAt(state.funds[option.planet.id]) < 0.995 && <small className="flash">{say(`国库紧张，收购价打 ${(paysAt(state.funds[option.planet.id]) * 10).toFixed(1)} 折`, `Purse is low: pays ${percent(paysAt(state.funds[option.planet.id]))} of the price`)}</small>}
              {option.arriveAt > state.season.endsAt && <small className="flash">{say('本周结束前到不了，货会作废', "Won't land before the week ends: the cargo is lost")}</small>}
            </span>
            <span className={`est ${tone(option.gain)}`}>{signed(option.gain)}<small>{say('现价估算', 'at this price')}</small></span>
          </button>
        ))}
        {!practice && <p className="mid small">{say('估算已扣税、飞行成本和损耗。到港时价格会变。航线离海盗越近，越容易被抢；升级武器能少丢货。', 'Tax, flight cost and spoilage are already taken off. Prices will have moved by the time you land. Routes near the pirates are robbed more often; better weapons save cargo.')}</p>}
      </div>
      <div className="sheet">
        <HoldButton disabled={busy || !items.length || short} onHeld={() => onJump({ ship: ship.id, to: target.planet.id, maxCost: Math.ceil((cost + flying) * 1.02), ...(buying.length ? { buy: buying.map(({ good, qty }) => ({ good, qty })) } : {}) })}>{say(`按住，跳向${target.planet.name}`, `Hold to jump to ${nameOf(target.planet.name)}`)}</HoldButton>
        <p className="mid small center">{!practice && (short ? say(`钱不够付 ${flying} 飞行成本。`, `Not enough money for the ${flying} flight cost. `) : say(`飞行成本 ${flying}，远近都一样。`, `Flight cost ${flying}, near or far. `))}{say(`${clock(target.arriveAt)} 到，出发后不能改`, `Lands ${clock(target.arriveAt)}. No turning back`)}</p>
      </div>
    </>
  );
}

export function Reveal({ state, ship, busy, practice, onSell, onCarry }: { practice?: boolean; state: State; ship: ShipView; busy: boolean; onSell: (good?: GoodId) => void; onCarry: () => void }) {
  const cargo = ship.cargo!;
  const here = nameOf(planetOf(state.season, ship.planet).name);
  if (cargo.pay !== null) {
    return (
      <>
        <Head title={here} cash={state.me.cash} />
        <div className="body reveal"><img src="/astronaut.webp" alt="" /><p>{say('货送到了', 'Delivered')}</p><CountUp value={cargo.pay} />
          <p className="why">{say('老乔：谢了。拿去当本钱，再来一次。', 'Old Joe: Thanks. Here is a stake to start again.')}</p></div>
        <div className="sheet"><button className="btn main" disabled={busy} onClick={() => onSell()}>{say('收下', 'Take')} {cargo.pay}</button></div>
      </>
    );
  }
  const profit = gainAt(state, ship.planet, cargo.items, 0);
  return (
    <>
      <Head title={here} cash={state.me.cash} />
      <div className="body reveal">
        <img src="/astronaut.webp" alt="" /><p>{cargo.items.length > 1 ? say(`船上 ${cargo.items.length} 种货，现在全卖`, `${cargo.items.length} goods aboard, all sold now`) : say(`${load(cargo.items)}，现在卖`, `${load(cargo.items)}, sold now`)}</p><CountUp key={cargo.items.length} value={profit} />
        {cargo.items.length > 1 && cargo.items.map((item) => (
          <div className="sale" key={item.good}><GoodIcon good={item.good} /><span>{boxes(item.qty, item.good)}</span><b className={tone(gainAt(state, ship.planet, [item], 0))}>{signed(gainAt(state, ship.planet, [item], 0))}</b>
            <button className="buy" aria-label={say(`只卖${goodName(item.good)}`, `Sell only ${goodName(item.good)}`)} disabled={busy} onClick={() => onSell(item.good)}>{say('卖', 'Sell')}</button></div>
        ))}
        <div className="why"><p>{say(`出发时估 ${signed(cargo.estimate)}。`, `Expected ${signed(cargo.estimate)} when you left.`)}</p>{ship.notes.length ? ship.notes.map((note, i) => <p key={i}>{noteText(note)}</p>) : <p>{say('路上很太平，变化来自行情起伏。', 'A quiet trip. Any change is the market moving.')}</p>}</div>
      </div>
      <div className="sheet"><button className="btn main" disabled={busy} onClick={() => onSell()}>{cargo.items.length > 1 ? say('全部卖出', 'Sell everything') : say('卖出', 'Sell')}</button>{!practice && <button className="btn" disabled={busy} onClick={onCarry}>{say('先不卖，回市场加货或去下一站', 'Keep it: add goods or fly on')}</button>}</div>
    </>
  );
}

export function Rank({ state, now }: { state: State; now: number }) {
  const [by, setBy] = useState<'profit' | 'tax'>('profit');
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setBoard(null);
    setFailed(false);
    getBoard(by).then((next) => { if (current) setBoard(next); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [by, state.season.id]);
  return (
    <>
      <Head title={say('榜单', 'Ranks')} cash={state.me.cash} />
      <div className="body">
        <div className="seg"><button aria-pressed={by === 'profit'} onClick={() => setBy('profit')}>{say('利润榜', 'Profit')}</button><button aria-pressed={by === 'tax'} onClick={() => setBy('tax')}>{say('纳税榜', 'Tax paid')}</button></div>
        <p className="mid small">{say(`本周还剩 ${duration(state.season.endsAt - now)}，bot 不上榜`, `${duration(state.season.endsAt - now)} left this week. Bots don't rank`)}</p>
        {failed && <p className="mid">{say('榜单没加载出来，切换一下再试', "The ranks didn't load. Switch boards to try again")}</p>}
        {board?.rows.length === 0 && <p className="mid">{say('还没有人上榜', 'Nobody ranks yet')}</p>}
        {board?.rows.map((row, i) => <div key={i} className={`rank ${row.me ? 'you' : ''}`}><span className="mid">{row.rank}</span><b>{personName(row.name)}{row.me && say('（你）', ' (you)')}</b><b>{by === 'tax' ? money(row.value) : signed(row.value)}</b></div>)}
      </div>
    </>
  );
}

export function Me({ state, busy, run, now }: { state: State; busy: boolean; run: Run; now: number }) {
  const [name, setName] = useState<string | null>(null);
  const { me, ships: [ship] } = state;
  const work = (what: Part, level: number, planet: PlanetId) => {
    const { good, qty, labour } = BUILD[what];
    return { price: buildCost(what, level, state.prices[planet][good], depthIn(state, planet)), needs: say(`${goodName(good)} ${qty[level]} 箱 + 工钱 ${money(labour[level])}`, `${boxes(qty[level], good)} + ${money(labour[level])} for the work`) };
  };
  return (
    <>
      <Head title={say('我的', 'Me')} cash={me.cash} />
      <div className="body">
        <div className="seg"><button aria-pressed={say('zh', 'en') === 'zh'} onClick={() => setLang('zh')}>中文</button><button aria-pressed={say('zh', 'en') === 'en'} onClick={() => setLang('en')}>English</button></div>
        <form className="name" onSubmit={(event) => { event.preventDefault(); if (name !== null) void run('name', { name }).then((done) => { if (done) setName(null); }); }}>
          <input aria-label={say('你的名字', 'Your name')} maxLength={12} value={name ?? personName(me.name)} onChange={(event) => setName(event.target.value)} />
          {name !== null && name !== personName(me.name) && <button className="buy" disabled={busy}>{say('保存', 'Save')}</button>}
        </form>
        <div className="box stats">
          <span><b className={tone(me.profit)}>{signed(me.profit)}</b><small className="mid">{say('本周利润', 'Profit this week')}</small></span><span><b>{money(me.tax)}</b><small className="mid">{say('本周交税', 'Tax paid')}</small></span><span><b>{me.trips}</b><small className="mid">{say('跳跃次数', 'Jumps')}</small></span>
        </div>
        <h2>{say('飞船', 'Ship')}</h2>
          <div className="box">
            <div className="row"><span className="ship"><svg viewBox="-20 -12 40 24" width="40" height="24" aria-hidden="true"><Rocket fill="#f7c948" /></svg><b>{say('我的船', 'My ship')}</b></span>
              <small className="mid">{ship.flight ? say('飞往', 'To ') : say('停在', 'At ')}{nameOf(planetOf(state.season, ship.planet).name)}</small></div>
            {PARTS.map(({ part, name: title, effect }) => {
              const level = ship[part];
              const next = level < LEVELS ? work(part, level, ship.planet) : null;
              return (
                <div className="part" key={part}>
                  <span><b>{title()}</b> {effect(level)}{next && <small className="mid">{say('下一级：', 'Next: ')}{effect(level + 1)}{!ship.flight && <> · {next.needs}</>}</small>}</span>
                  {!next ? <small className="mid">{say('满级', 'Max')}</small> : (
                    <button className="buy" aria-label={say(`升级${title()}`, `Upgrade ${title()}`)} disabled={busy || !!ship.flight || me.cash < next.price} onClick={() => void run('upgrade', { ship: ship.id, part, maxCost: Math.ceil(next.price * 1.02) })}>{money(next.price)}</button>
                  )}
                </div>
              );
            })}
            <small className="mid">{say(`每次起飞 ${flightCost(ship)} 信用点。货舱越大、引擎越快越贵，武器不加钱。`, `Each jump costs ${flightCost(ship)} credits: more for a bigger hold and a faster engine, nothing for weapons.`)}</small>
            {ship.flight && <small className="mid">{say('到港后才能升级', 'Upgrades have to wait until it lands')}</small>}
          </div>
        <p className="mid small">{say('材料从船停靠的星球买，按那里的现价。在产地升级更便宜。', 'Material comes from the planet the ship is at, at its price of the moment. Upgrading where it is made is cheaper.')}</p>
        <p className="mid small">{say(`${duration(state.season.endsAt - now)}后换新星系，钱、船和货都重新开始。升级花的钱不影响利润榜。`, `A new galaxy in ${duration(state.season.endsAt - now)}: money, ship and cargo all start over. What you spend on upgrades doesn't lower your profit rank.`)}</p>
        <p className="mid small">{say('账号只存在这台设备的浏览器里，清除数据会丢失。', 'Your account lives only in this browser. Clearing its data loses it.')}</p>
      </div>
    </>
  );
}
