// The game's screens. App.tsx plays them against the server, Practice.tsx on the newcomer's map.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Board, ShipView, State } from '../server/src/api-types.ts';
import {
  afterRot, boxesLost, BUILD, buildCost, costOf, dangerOf, depthAt, ENGINE_TIME, flightHours, flightCost, GOODS, HOLDS, LEVELS, maxQty, newsFlow, paysAt, perMinute, pirateRisk, planetOf, purseOf, RECIPES, RELIEF, robbedShare, sellAll, stockOf, slotsOf, standardStock, stormRisk, taxOf, tradesOf, TUTORIAL, usualMake, usualNeed, WEAPON_LOSS,
  type GoodId, type Item, type Part, type PlanetId,
} from '../server/src/rules.ts';
import { getBoard } from './api.ts';
import { boxes, count, goodName, load, nameOf, say, setLang, shipName } from './lang.ts';
import { randomLook, ShipFace } from './ship.tsx';
import { GoodIcon, HoldGrid, PartIcon, PlanetIcon, type Tab } from './art.tsx';
import { play, setChannel, useChannel } from './sound.ts';
import { StarMap } from './StarMap.tsx';
import { Spark, TrendChart, useHistory, type Point } from './trend.tsx';
import { amount, clock, duration, money, newsEffect, newsTime, newsTitle, noteText, signed, tone } from './text.ts';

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
    const quiet = play('charge');
    const timer = setTimeout(() => { setHolding(false); act.current(); }, 1000);
    const stop = () => setHolding(false);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => { quiet(); clearTimeout(timer); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); window.removeEventListener('blur', stop); };
  }, [holding]);
  return (
    <button data-sound="" className={`btn main ${holding ? 'holding' : ''}`} disabled={disabled} onPointerDown={() => setHolding(true)} onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); setHolding(true); } }} onKeyUp={() => setHolding(false)}>
      <i /><span>{children}</span>
    </button>
  );
}

export function CountUp({ value }: { value: number }) {
  // Once per arrival, not again as the price moves underneath.
  const won = useRef(Math.round(value) >= 0);
  useEffect(() => { play(won.current ? 'profit' : 'loss'); }, []);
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

export function Warp() {
  useEffect(() => { play('warp'); }, []);
  return (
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
}

function Switch({ channel, label }: { channel: 'music' | 'sound'; label: string }) {
  const isOn = useChannel(channel);
  return <button className="switch" role="switch" aria-checked={isOn} onClick={() => setChannel(channel, !isOn)}>{label}<i /></button>;
}
/** Language, sound and what to know about the account, behind the gear on every main screen. */
function Settings() {
  const box = useRef<HTMLDialogElement>(null);
  const language = say('zh', 'en');
  return (
    <>
      <button className="gear" aria-label={say('设置', 'Settings')} onClick={() => box.current?.showModal()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2" /><circle cx="12" cy="12" r="6.5" /></svg>
      </button>
      {/* A tap on the dimmed page around it closes it. */}
      <dialog ref={box} className="settings" aria-label={say('设置', 'Settings')} onClick={(event) => { if (event.target === box.current) box.current.close(); }}>
        <div>
          <h2>{say('设置', 'Settings')}</h2>
          <p className="mid small">语言 / Language</p>
          <div className="seg"><button aria-pressed={language === 'zh'} onClick={() => setLang('zh')}>中文</button><button aria-pressed={language === 'en'} onClick={() => setLang('en')}>English</button></div>
          {([['music', say('背景音乐', 'Music')], ['sound', say('音效', 'Sound effects')]] as const).map(([channel, label]) => <Switch key={channel} {...{ channel, label }} />)}
          <p className="mid small">{say('账号', 'Account')}</p>
          <p>{say('只存在这台设备的浏览器里，清除浏览器数据会丢失。', "Kept only in this browser. Clearing the browser's data loses it.")}</p>
          <button className="btn" onClick={() => box.current?.close()}>{say('关闭', 'Close')}</button>
        </div>
      </dialog>
    </>
  );
}

export const Head = ({ title, cash, onBack }: { title: string; cash: number; onBack?: () => void }) => (
  <div className="top">{onBack ? <button className="back" onClick={onBack}>‹ {title}</button> : <h1>{title}</h1>}<span className="corner"><span className="purse" aria-label={say('信用点', 'Credits')}><i aria-hidden="true" />{money(cash)}</span>{!onBack && <Settings />}</span></div>
);

const depthIn = (state: State, planet: PlanetId) => depthAt(state.season.depth, state.season, planet);
/** What these goods would earn at a planet's prices now, after `hours` of spoiling. */
const gainAt = (state: State, planet: PlanetId, items: Item[], hours: number) =>
  sellAll(items.map(({ good, qty }) => ({ good, qty: afterRot(good, qty, hours) })), (good) => state.prices[planet][good], depthIn(state, planet), state.funds[planet]).revenue - costOfAll(items);
/** What a good costs right now, averaged over every planet: what cheap and dear are measured against. */
const averageOf = (state: State, good: GoodId) => state.season.planets.reduce((sum, { id }) => sum + state.prices[id][good], 0) / state.season.planets.length;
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

export function MapScreen({ state, ship, now, busy, run, practice, onPlanet, onReveal, onNews }: {
  state: State; ship: ShipView; now: number; busy: boolean; run: Run; practice?: boolean;
  onPlanet: (id: PlanetId | null) => void; onReveal: () => void; onNews?: () => void;
}) {
  const { cargo, flight } = ship;
  const here = nameOf(planetOf(state.season, ship.planet).name);
  const headline = state.news[0];
  // Landing and pirates are heard only when they happen on screen.
  const flying = useRef(!!flight);
  useEffect(() => {
    if (flying.current && !flight && cargo) play('land');
    flying.current = !!flight;
  }, [flight, cargo]);
  useEffect(() => { if (ship.pirates) play('alarm'); }, [ship.pirates]);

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
    sheet = (
      <>
        <div className="duo">
          <span><small>{say(`飞往${here}`, `To ${here}`)}</small><b>{left ? say(`还有 ${duration(left)}`, `${duration(left)} to go`) : say('正在进港…', 'Docking…')}</b></span>
          <span>{cargo.pay !== null ? <><small>{say('送到得', 'Pays')}</small><b className="high">{money(cargo.pay)}</b></> : <><small>{say('按现价算', 'At prices now')}</small><b className={tone(value)}>{signed(value)}</b></>}</span>
        </div>
        <div className="bar"><i style={{ width: `${Math.min(100, ((now - flight.departAt) / (flight.arriveAt - flight.departAt)) * 100)}%` }} /></div>
        <p className="mid small">{say(`${load(cargo.items)}，${clock(flight.arriveAt)} 到，不能改道`, `${load(cargo.items)}, landing ${clock(flight.arriveAt)}. No turning back`)}</p>
        {ship.notes.map((note, i) => <p key={i} className="mid">{noteText(note)}</p>)}
        {cargo.pay === null && !practice && (
          <div className="arrival" role="group" aria-label={say('到港后', 'On arrival')}>
            <small className="mid">{say('到港后（路上随时能改）', 'On arrival (change it any time on the way)')}</small>
            <div className="seg">
              {([['ask', say('等我决定', 'Wait for me')], ['now', say('到了就卖', 'Sell at once')]] as const).map(([mode, label]) => (
                <button key={mode} aria-pressed={ship.autoSell === mode} disabled={busy} onClick={() => ship.autoSell !== mode && void run('auto', { ship: ship.id, mode })}>{label}</button>
              ))}
            </div>
            <small className="mid">{{
              ask: say('货留在船上，等你回来再卖', 'The cargo stays on board until you sell it'),
              now: say('一到就全部卖掉，亏了也卖', 'Everything sells on landing, even at a loss'),
            }[ship.autoSell]}</small>
          </div>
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
        {state.me.canTakeRelief && <button className="btn" disabled={busy} onClick={() => void run('relief')}>{say(`没本钱了：帮老乔送趟冰，得 ${money(RELIEF.pay)}`, `Broke? Deliver ice for Old Joe, get ${money(RELIEF.pay)}`)}</button>}
      </>
    );
  }

  return (
    <>
      <Head title={say('星图', 'Map')} cash={state.me.cash} />
      {state.season.endsAt - now < 24 * HOUR && <p className="ending">{say(`本周还剩 ${duration(Math.max(0, state.season.endsAt - now))}（${clock(state.season.endsAt)} 截止），到时没卖掉的货不算`, `${duration(Math.max(0, state.season.endsAt - now))} left this week (ends ${clock(state.season.endsAt)}). Unsold cargo won't count`)}</p>}
      {headline && (
        <button className="news" onClick={onNews}>
          <span className="tag">{say('新闻', 'News')}</span><b>{newsTitle(headline, state.season)}</b><small>{state.news.length > 1 ? say(`共 ${state.news.length} 条`, `${state.news.length} items`) : ''} ›</small>
        </button>
      )}
      <div className="map"><StarMap {...{ state, now }} onPlanet={onPlanet} /></div>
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
      <PlanetIcon id={planet} size={150} />
      <h2>{nameOf(planetOf(state.season, planet).name)}</h2>
      <p className="mid">{size > 1 ? say('大星球：货多，价格稳', 'Big: plenty of goods, steady prices') : size < 1 ? say('小星球：货少，价格一碰就动', 'Small: few goods, prices move easily') : say('中等星球', 'Medium planet')}</p>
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
      <small className="mid">{say('库存', 'Stock')} {amount(stock)} {change > 0.15 ? '↑' : change < -0.15 ? '↓' : ''} · {say('每分钟产', 'makes')} {makes.toFixed(1)}{say('，需', ', needs')} {needs.toFixed(1)}{say('', ' /min')}</small>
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
  // One good at a time shows its stock, output and tax.
  const [open, setOpen] = useState<GoodId | null>(null);
  const history = useHistory(planet, now, practice);
  /** The readings so far and the price right now. */
  const trend = (good: GoodId): Point[] => (history ? [...history.times.map((at, i) => ({ at, price: history.prices[good][i] })), { at: now, price: state.prices[planet][good] }] : []);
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
      <div className="orbit">{ordered.map((each) => <button key={each.id} aria-pressed={each.id === planet} onClick={() => { setOpen(null); onLook(each.id); }}><PlanetIcon id={each.id} size={44} />{nameOf(each.name)}</button>)}</div>
      <div className="body">
        <p className="mid small">{canBuy ? say(`船停在这里，货舱 ${size} 格，可以混装`, `Your ship is here, ${size} slots. Mix goods as you like`) : docked ? say('先把老乔的货交了', "Hand over Old Joe's delivery first") : ship.flight ? say('船在路上，只能看价', 'Your ship is flying: prices only') : say(`船在${planetOf(state.season, ship.planet).name}，这里只能看价`, `Your ship is at ${nameOf(planetOf(state.season, ship.planet).name)}: prices only`)}</p>
        {ship.lastSale && docked && <p className="why">{say('上一趟卖出', 'Last sale:')} {load(ship.lastSale.items)}{say('，', ', ')}<b className={tone(ship.lastSale.profit)}>{signed(ship.lastSale.profit)}</b></p>}
        {!practice && <PlanetFacts state={state} planet={planet} known={known} now={now} />}
        {goods.map((good) => {
          const price = state.prices[planet][good];
          const average = averageOf(state, good);
          const off = Math.round((price / average - 1) * 100);
          const chosen = buying.find((each) => each.good === good)?.qty ?? 0;
          // What could be had of this good if everything else in the order stays.
          const most = canBuy ? Math.max(chosen, maxQty(good, price, cash + (buying.find((each) => each.good === good)?.cost ?? 0), size - used + chosen * GOODS[good].size, depth)) : 0;
          const step = Math.max(1, Math.round(size / GOODS[good].size / 10));
          const item = state.news.find((each) => each.planet === planet && each.good === good);
          return (
            <div className={`good ${chosen ? 'chosen' : ''}`} key={good}>
              <button className="what" aria-expanded={practice ? undefined : open === good} onClick={() => !practice && setOpen(open === good ? null : good)}>
                <GoodIcon good={good} />
                <span>
                  <b>{goodName(good)}</b>{known.makes.includes(good) && <em className="known low">{say('特产', 'made here')}</em>}{known.lacks.includes(good) && <em className="known high">{say('紧缺', 'scarce')}</em>}
                  <small className={off <= -10 ? 'low' : off >= 10 ? 'high' : 'mid'}>{off <= -10 ? say(`▼ 比均价便宜 ${-off}%`, `▼ ${-off}% below average`) : off >= 10 ? say(`▲ 比均价贵 ${off}%`, `▲ ${off}% above average`) : say('和均价差不多', 'about average')}</small>
                </span>
                {trend(good).length > 1 && <Spark points={trend(good)} />}
                <strong>{money(price)}</strong>
              </button>
              {canBuy && (chosen && !practice ? (
                <div className="count">
                  <button aria-label={say(`少买${goodName(good)}`, `Less ${goodName(good)}`)} data-sound="less" onClick={() => change(good, chosen - step)}>−</button>
                  <b>{chosen}</b>
                  <button aria-label={say(`多买${goodName(good)}`, `More ${goodName(good)}`)} data-sound="add" disabled={most <= chosen} onClick={() => change(good, Math.min(most, chosen + step))}>+</button>
                </div>
              ) : chosen ? <b>{count(chosen)}</b> : <button className="buy" aria-label={say(`买${goodName(good)}`, `Buy ${goodName(good)}`)} data-sound="add" disabled={most < 1 || (practice && good !== TUTORIAL.good)} onClick={() => change(good, most)}>{say('买', 'Buy')}</button>)}
              {item && <small className="flash wide">{newsEffect(item)}{say('，', ', ')}{newsTime(item, now)}</small>}
              {open === good && !practice && (
                <div className="detail">
                  <TrendChart points={trend(good)} average={average} />
                  <StockLine state={state} planet={planet} good={good} now={now} />
                  <small className="mid">{say(`每箱 ${GOODS[good].size} 格`, `${GOODS[good].size} ${GOODS[good].size === 1 ? 'slot' : 'slots'} a box`)} · {say('税', 'tax')} {Math.round(taxOf(good) * 100)}%{GOODS[good].rot ? say(' · 易坏', ' · spoils') : ''} · {say(`均价 ${money(average)}`, `average ${money(average)}`)}</small>
                </div>
              )}
            </div>
          );
        })}
        <p className="mid small foot">{say('均价是所有星球现在的平均价。便宜就买，运到贵的地方卖。', 'The average is over every planet right now. Buy below it, sell above it. ')}{!practice && say('小图是过去一天的价格。点一种货，看大图、库存、产量和税。库存少一半，价格翻倍。', 'The small chart is the past day. Tap a good for the full chart, stock, output and tax. Half the stock, twice the price.')}</p>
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
        <div className="manifest"><span>{items.map(({ good }) => <GoodIcon key={good} good={good} />)}</span><b>{load(items)}</b><small className="mid block">{say(`占 ${slotsOf(items)} / ${HOLDS[ship.hold]} 格`, `${slotsOf(items)} / ${HOLDS[ship.hold]} slots`)}{cost > 0 && <> · {say('成本', 'cost')} {money(cost)}</>}</small></div>
        {!practice && <div className="seg">
          <button aria-pressed={sort === 'gain'} onClick={() => setSort('gain')}>{say('赚得多在前', 'Best profit')}</button>
          <button aria-pressed={sort === 'time'} onClick={() => setSort('time')}>{say('近的在前', 'Nearest')}</button>
        </div>}
        {options.map((option) => (
          <button key={option.planet.id} className="dest" aria-pressed={option === target} onClick={() => setPicked(option.planet.id)}>
            <PlanetIcon id={option.planet.id} size={52} />
            <span>
              <b>{nameOf(option.planet.name)}</b>
              <small className="time">{duration(option.hours * HOUR)}</small>
              {!practice && <small><span className={option.pirates >= 0.15 ? 'danger' : ''}>{say('抢劫', 'pirates')} {percent(option.pirates)}</span> · {say('风暴', 'storm')} {percent(stormRisk(option.hours))}{state.inbound[option.planet.id] ? say(` · ${state.inbound[option.planet.id]} 条船也在飞去`, ` · ${state.inbound[option.planet.id]} also heading there`) : ''}{option.spoiled ? say(` · 约坏 ${option.spoiled} 箱`, ` · ~${option.spoiled} will spoil`) : ''}</small>}
              {option.item && <small className="flash">{say('新闻：', 'News: ')}{newsEffect(option.item)}{say('，', ', ')}{newsTime(option.item, now)}</small>}
              {!practice && paysAt(state.funds[option.planet.id]) < 0.995 && <small className="flash">{say(`国库紧张，收购价打 ${(paysAt(state.funds[option.planet.id]) * 10).toFixed(1)} 折`, `Purse is low: pays ${percent(paysAt(state.funds[option.planet.id]))} of the price`)}</small>}
              {option.arriveAt > state.season.endsAt && <small className="flash">{say('本周结束前到不了，货会作废', "Won't land before the week ends: the cargo is lost")}</small>}
            </span>
            <span className={`est ${tone(option.gain)}`}>{signed(option.gain)}</span>
          </button>
        ))}
        {!practice && <p className="mid small">{say('右边是按现价估算的利润，已扣税、飞行成本和损耗。到港时价格会变。航线离海盗越近，越容易被抢；升级武器能少丢货。', 'On the right: profit at prices now, with tax, flight cost and spoilage already taken off. Prices will have moved by the time you land. Routes near the pirates are robbed more often; better weapons save cargo.')}</p>}
      </div>
      <div className="sheet">
        <HoldButton disabled={busy || !items.length || short} onHeld={() => onJump({ ship: ship.id, to: target.planet.id, maxCost: Math.ceil((cost + flying) * 1.02), ...(buying.length ? { buy: buying.map(({ good, qty }) => ({ good, qty })) } : {}) })}>{say(`按住，跳向${target.planet.name}`, `Hold to jump to ${nameOf(target.planet.name)}`)}</HoldButton>
        <p className="mid small center">{!practice && (short ? say(`钱不够付 ${money(flying)} 飞行成本。`, `Not enough money for the ${money(flying)} flight cost. `) : say(`飞行成本 ${money(flying)}，远近都一样。`, `Flight cost ${money(flying)}, near or far. `))}{say(`${clock(target.arriveAt)} 到，出发后不能改`, `Lands ${clock(target.arriveAt)}. No turning back`)}</p>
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
        <div className="body reveal"><ShipFace look={state.me.look} size={148} /><p>{say('货送到了', 'Delivered')}</p><CountUp value={cargo.pay} />
          <p className="why">{say('老乔：谢了。拿去当本钱，再来一次。', 'Old Joe: Thanks. Here is a stake to start again.')}</p></div>
        <div className="sheet"><button className="btn main" disabled={busy} onClick={() => onSell()}>{say('收下', 'Take')} {money(cargo.pay)}</button></div>
      </>
    );
  }
  const profit = gainAt(state, ship.planet, cargo.items, 0);
  return (
    <>
      <Head title={here} cash={state.me.cash} />
      <div className="body reveal">
        <ShipFace look={state.me.look} size={148} /><p>{cargo.items.length > 1 ? say(`船上 ${cargo.items.length} 种货，现在全卖`, `${cargo.items.length} goods aboard, all sold now`) : say(`${load(cargo.items)}，现在卖`, `${load(cargo.items)}, sold now`)}</p><CountUp key={cargo.items.length} value={profit} />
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

export function NewsScreen({ state, now, onPlanet }: { state: State; now: number; onPlanet: (id: PlanetId) => void }) {
  const list = (items: State['news'], over: boolean) => items.map((item) => (
    <button key={`${item.planet} ${item.startAt}`} className={`story ${over ? 'over' : ''}`} onClick={() => onPlanet(item.planet)}>
      <PlanetIcon id={item.planet} size={48} />
      <span><b>{newsTitle(item, state.season)}</b><small>{newsEffect(item)}</small><small className="mid">{over ? say(`${duration(now - item.endAt)}前结束`, `over ${duration(now - item.endAt)} ago`) : newsTime(item, now)}</small></span>
    </button>
  ));
  return (
    <>
      <Head title={say('新闻', 'News')} cash={state.me.cash} />
      <div className="body">
        <p className="mid small">{say('点一条，看那个星球的市场', 'Tap a story to see that planet\'s market')}</p>
        {state.news.length ? list(state.news, false) : <p className="mid">{say('现在没有新闻', 'Nothing in the news right now')}</p>}
        {state.oldNews.length > 0 && <><h2 className="past">{say('过去一天', 'The past day')}</h2>{list(state.oldNews, true)}</>}
      </div>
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
  const top = board?.rows.slice(0, 3) ?? [];
  const nameIn = (row: Board['rows'][number]) => <>{shipName(row.name)}{row.me && <span className="mine">{say('你', 'you')}</span>}</>;
  const worth = (row: Board['rows'][number]) => (by === 'tax' ? money(row.value) : signed(row.value));
  return (
    <>
      <Head title={say('榜单', 'Ranks')} cash={state.me.cash} />
      <div className="body">
        <div className="seg"><button aria-pressed={by === 'profit'} onClick={() => setBy('profit')}>{say('利润榜', 'Profit')}</button><button aria-pressed={by === 'tax'} onClick={() => setBy('tax')}>{say('纳税榜', 'Tax paid')}</button></div>
        <p className="mid small">{say(`本周还剩 ${duration(state.season.endsAt - now)}`, `${duration(state.season.endsAt - now)} left this week`)}</p>
        {failed && <p className="mid">{say('榜单没加载出来，切换一下再试', "The ranks didn't load. Switch boards to try again")}</p>}
        {board?.rows.length === 0 && <p className="mid">{say('还没有人上榜', 'Nobody ranks yet')}</p>}
        {top.length === 3 && <div className="podium">{[top[1], top[0], top[2]].map((row, i) => (
          <div key={i} className={`${i === 1 ? 'first' : ''} ${row.me ? 'you' : ''}`}><ShipFace look={row.look} size={i === 1 ? 92 : 70} /><em>{row.rank}</em><b>{nameIn(row)}</b><strong>{worth(row)}</strong></div>
        ))}</div>}
        {board?.rows.slice(top.length === 3 ? 3 : 0).map((row, i) => <div key={i} className={`rank ${row.me ? 'you' : ''}`}><span className="mid">{row.rank}</span><ShipFace look={row.look} size={42} /><b>{nameIn(row)}</b><strong>{worth(row)}</strong></div>)}
      </div>
    </>
  );
}

export function Me({ state, busy, run, now }: { state: State; busy: boolean; run: Run; now: number }) {
  const [name, setName] = useState<string | null>(null);
  // A look being tried on, until it is kept.
  const [look, setLook] = useState<number | null>(null);
  const { me, ships: [ship] } = state;
  const work = (what: Part, level: number, planet: PlanetId) => {
    const { good, qty, labour } = BUILD[what];
    return { price: buildCost(what, level, state.prices[planet][good], depthIn(state, planet)), needs: say(`${goodName(good)} ${qty[level]} 箱 + 工钱 ${money(labour[level])}`, `${boxes(qty[level], good)} + ${money(labour[level])} for the work`) };
  };
  return (
    <>
      <Head title={say('我的', 'Me')} cash={me.cash} />
      <div className="body">
        <div className="hangar">
          <ShipFace look={look ?? me.look} size={168} />
          <form className="name" onSubmit={(event) => { event.preventDefault(); if (name !== null) void run('name', { name }).then((done) => { if (done) setName(null); }); }}>
            <input aria-label={say('飞船名字', "Your ship's name")} maxLength={12} value={name ?? shipName(me.name)} onChange={(event) => setName(event.target.value)} />
            {name !== null && name !== shipName(me.name) && <button className="buy" disabled={busy}>{say('保存', 'Save')}</button>}
          </form>
          <div className="pair">
            <button className="btn" onClick={() => setLook(randomLook())}>{say('随机换个外形', 'Try another look')}</button>
            {look !== null && <button className="btn main" disabled={busy} onClick={() => void run('look', { look }).then((done) => { if (done) setLook(null); })}>{say('就用这个', 'Use this one')}</button>}
          </div>
        </div>
        <div className="box stats">
          <span><b className={tone(me.profit)}>{signed(me.profit)}</b><small className="mid">{say('本周利润', 'Profit this week')}</small></span><span><b>{money(me.tax)}</b><small className="mid">{say('本周交税', 'Tax paid')}</small></span><span><b>{me.trips}</b><small className="mid">{say('跳跃次数', 'Jumps')}</small></span>
        </div>
        <div className="row"><h2>{say('升级', 'Upgrades')}</h2><small className="mid">{ship.flight ? say('飞往', 'To ') : say('停在', 'At ')}{nameOf(planetOf(state.season, ship.planet).name)}</small></div>
          <div className="box">
            {PARTS.map(({ part, name: title, effect }) => {
              const level = ship[part];
              const next = level < LEVELS ? work(part, level, ship.planet) : null;
              return (
                <div className="part" key={part}>
                  <PartIcon part={part} />
                  <span><b>{title()}</b><span className="pips" aria-hidden="true">{Array.from({ length: LEVELS }, (_, i) => <i key={i} className={i < level ? 'on' : ''} />)}</span><small>{effect(level)}</small>{next && <small className="mid">{say('下一级：', 'Next: ')}{effect(level + 1)}{!ship.flight && <> · {next.needs}</>}</small>}</span>
                  {!next ? <small className="mid">{say('满级', 'Max')}</small> : (
                    <button className="buy" aria-label={say(`升级${title()}`, `Upgrade ${title()}`)} disabled={busy || !!ship.flight || me.cash < next.price} onClick={() => void run('upgrade', { ship: ship.id, part, maxCost: Math.ceil(next.price * 1.02) }).then((done) => { if (done) play('upgrade'); })}>{money(next.price)}</button>
                  )}
                </div>
              );
            })}
            <small className="mid">{say(`每次起飞 ${money(flightCost(ship))}。货舱越大、引擎越快越贵，武器不加钱。`, `Each jump costs ${money(flightCost(ship))}: more for a bigger hold and a faster engine, nothing for weapons.`)}</small>
            {ship.flight && <small className="mid">{say('到港后才能升级', 'Upgrades have to wait until it lands')}</small>}
          </div>
        <p className="mid small">{say('材料从船停靠的星球买，按那里的现价。在产地升级更便宜。', 'Material comes from the planet the ship is at, at its price of the moment. Upgrading where it is made is cheaper.')}</p>
        <p className="mid small">{say(`${duration(state.season.endsAt - now)}后换新星系，钱、船和货都重新开始。升级花的钱不影响利润榜。`, `A new galaxy in ${duration(state.season.endsAt - now)}: money, ship and cargo all start over. What you spend on upgrades doesn't lower your profit rank.`)}</p>
      </div>
    </>
  );
}
