// The game's screens, after the cut-paper chart design: a dark sky or list on top, one light sheet below
// with the one thing to press.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Board, ShipView, State } from '../server/src/api-types.ts';
import {
  afterRot, costOf, dangerOf, depthAt, ENGINE_TIME, FIRST_TRIP_LEAST, flightCost, flightHours, GOODS, HOLDS, LEVELS, maxQty, newsFlow, PARTS, paysAt, perMinute, pirateRisk, planetOf, purseOf, RECIPES, RELIEF, robbedShare, sellAll, slotsOf, standardStock, stockOf, stormRisk, taxOf, TROUBLE, UPGRADE_COST, usualMake, usualNeed, WEAPON_LOSS,
  type GoodId, type Item, type Part, type Planet, type PlanetId, buysAt, flightBill, knownFor, sellsAt,
} from '../server/src/rules.ts';
import { getBoard } from './api.ts';
import { Arrow, GoodIcon, HoldGrid, Pencil, PlanetArt, PlanetIcon, type Tab } from './art.tsx';
import { count, goodName, load, nameOf, say, setLang, shipName } from './lang.ts';
import { randomLook, ShipArt, ShipFace } from './ship.tsx';
import { play, setChannel, useChannel } from './sound.ts';
import { StarMap } from './StarMap.tsx';
import { amount, clock, duration, money, newsEffect, newsTime, newsTitle, noteText, signed, tone } from './text.ts';
import { TrendChart, useHistory, type Point } from './trend.tsx';

const HOUR = 3_600_000;
/** What the player is about to buy. */
export type Order = { good: GoodId; qty: number }[];
export type Screen = Tab | 'dest' | 'reveal';
export type Run = (action: string, body?: object) => Promise<boolean>;

/** Held for a second, so that a jump, which can't be taken back, never happens by accident. */
function HoldButton({ onHeld, disabled, children }: { onHeld: () => void; disabled?: boolean; children: ReactNode }) {
  const [holding, setHolding] = useState(false);
  const act = useRef(onHeld);
  // Phones select the words under a long press, and React's own touch handlers aren't allowed to stop that.
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const here = button.current!;
    const refuse = (touch: Event) => touch.preventDefault();
    here.addEventListener('touchstart', refuse, { passive: false });
    return () => here.removeEventListener('touchstart', refuse);
  }, []);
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
    <button ref={button} data-sound="" className={`main hold-down ${holding ? 'holding' : ''}`} disabled={disabled} onPointerDown={() => setHolding(true)} onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); setHolding(true); } }} onKeyUp={() => setHolding(false)}>
      <span>{holding ? say('继续按住', 'Keep holding') : children}</span><span className="filled" aria-hidden="true">{say('继续按住', 'Keep holding')}</span>
    </button>
  );
}

/** Counts up once per arrival, not again as the price moves underneath. */
function useCountUp(value: number): number {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const won = useRef(Math.round(value) >= 0);
  useEffect(() => { play(won.current ? 'profit' : 'loss'); }, []);
  const [shown, setShown] = useState(calm ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (calm) return setShown(value);
    const [started, first] = [performance.now(), from.current];
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, (time - started) / 1500));
      from.current = first + (value - first) * (1 - (1 - part) ** 4);
      setShown(from.current);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, calm]);
  return shown;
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
/** Language, sound and what to know about the account, behind the gear on the player's own page. */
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
          <p className="soft">语言 / Language</p>
          <div className="seg"><button aria-pressed={language === 'zh'} onClick={() => setLang('zh')}>中文</button><button aria-pressed={language === 'en'} onClick={() => setLang('en')}>English</button></div>
          {([['music', say('背景音乐', 'Music')], ['sound', say('音效', 'Sound effects')]] as const).map(([channel, label]) => <Switch key={channel} {...{ channel, label }} />)}
          <p className="soft">{say('账号', 'Account')}</p>
          <p>{say('只存在这台设备的浏览器里，清除浏览器数据会丢失。', "Kept only in this browser. Clearing the browser's data loses it.")}</p>
          <button className="main" onClick={() => box.current?.close()}>{say('关闭', 'Close')}</button>
        </div>
      </dialog>
    </>
  );
}

const Corner = ({ cash, children }: { cash: number; children?: ReactNode }) => <span className="corner"><b className="number">{money(cash)}</b>{children}</span>;
/** A gain or a loss: colour, arrow and sign all say which. */
const Gain = ({ value }: { value: number }) => <span className={`gain number ${tone(value)}`}><Arrow up={Math.round(value) >= 0} />{signed(value)}</span>;
const Choice = <T extends string>({ options, chosen, onPick, disabled, label }: { options: readonly (readonly [T, string])[]; chosen: T; onPick: (next: T) => void; disabled?: boolean; label?: string }) => (
  <div className="seg" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} aria-pressed={id === chosen} disabled={disabled} onClick={() => onPick(id)}>{text}</button>)}</div>
);

const depthIn = (state: State, planet: PlanetId) => depthAt(state.season.depth, state.season, planet);
/** What a planet buys of these goods; the rest stays aboard. */
export const wantedAt = <T extends { good: GoodId }>(state: State, planet: PlanetId, items: T[]) => items.filter(({ good }) => buysAt(state.season, planet).includes(good));
/** These goods sold at a planet's prices now, after `hours` of spoiling. */
const saleAt = (state: State, planet: PlanetId, items: Item[], hours: number) =>
  sellAll(wantedAt(state, planet, items).map(({ good, qty }) => ({ good, qty: afterRot(good, qty, hours) })), (good) => state.prices[planet][good], depthIn(state, planet), state.funds[planet]);
const gainAt = (state: State, planet: PlanetId, items: Item[], hours: number) => saleAt(state, planet, items, hours).revenue - costOfAll(wantedAt(state, planet, items));
/** What a good costs right now, averaged over the planets that trade it: what cheap and dear are measured against. */
const averageOf = (state: State, good: GoodId) => {
  const prices = state.season.planets.filter(({ id }) => sellsAt(state.season, id).includes(good) || buysAt(state.season, id).includes(good)).map(({ id }) => state.prices[id][good]);
  return prices.reduce((sum, price) => sum + price, 0) / prices.length;
};
/** Things to know, one to a line. */
const Tips = ({ lines }: { lines: string[] }) => <ul className="foot">{lines.map((line) => <li key={line}>{line}</li>)}</ul>;
const percent = (share: number) => `${Math.round(share * 100)}%`;
const eventOf = (state: State) => state.news.find((item) => item.kind !== 'pirates');
/** "7.5 折" when a planet's purse is so low that it pays less than the price. */
const discount = (state: State, planet: PlanetId) => {
  const pays = paysAt(state.funds[planet]);
  return pays < 0.995 ? say(`国库紧张，收购价打 ${(pays * 10).toFixed(1)} 折`, `Low treasury: pays ${percent(pays)} of the price`) : '';
};

export function MapScreen({ state, ship, now, busy, run, onPlanet, onReveal }: {
  state: State; ship: ShipView; now: number; busy: boolean; run: Run; onPlanet: (id: PlanetId | null) => void; onReveal: () => void;
}) {
  const { cargo, flight } = ship;
  const here = nameOf(planetOf(state.season, ship.planet).name);
  const event = eventOf(state);
  // Landing and pirates are heard only when they happen on screen.
  const flying = useRef(!!flight);
  useEffect(() => {
    if (flying.current && !flight && cargo) play('land');
    flying.current = !!flight;
  }, [flight, cargo]);
  const robbed = !!flight && ship.notes.some((note) => note.kind === 'plundered');
  const wasRobbed = useRef(robbed);
  useEffect(() => {
    if (robbed && !wasRobbed.current) play('alarm');
    wasRobbed.current = robbed;
  }, [robbed]);

  let sheet: ReactNode;
  if (flight && cargo) {
    const left = Math.max(0, flight.arriveAt - now);
    const value = cargo.pay ?? gainAt(state, flight.to, cargo.items, (flight.arriveAt - flight.departAt) / HOUR);
    sheet = (
      <>
        <div className="flying" style={{ '--letters': signed(value).length } as CSSProperties}>
          <span>{cargo.pay !== null ? say('送到得', 'Pays') : say('按现价能赚', 'At prices now')}</span><span>{say(`到${here}还有`, `${here} in`)}</span>
          <Gain value={value} /><b className="number">{left ? duration(left) : say('进港中', 'Docking')}</b>
        </div>
        <div className="bar" role="progressbar" aria-label={say('航程', 'Trip')} aria-valuenow={Math.round(((now - flight.departAt) / (flight.arriveAt - flight.departAt)) * 100)}><i style={{ width: `${Math.min(100, ((now - flight.departAt) / (flight.arriveAt - flight.departAt)) * 100)}%` }} /></div>
        <p className="soft">{say(`${load(cargo.items)}，${clock(flight.arriveAt)} 到，不能改道`, `${load(cargo.items)}. Lands ${clock(flight.arriveAt)}, no turning back`)}</p>
        {ship.notes.map((note, i) => <p key={i}><b>{noteText(note)}</b></p>)}
        {cargo.pay === null && (
          <div><p>{ship.autoSell === 'now' ? say('到港以后：一到就全卖掉，亏了也卖', 'On arrival: sell everything, even at a loss') : say('到港以后：货留着，等你回来卖', 'On arrival: keep the cargo until you are back')}</p>
            <Choice label={say('到港以后', 'On arrival')} options={[['ask', say('等我决定', 'Wait for me')], ['now', say('到了就卖', 'Sell on arrival')]] as const} chosen={ship.autoSell} disabled={busy} onPick={(mode) => { if (ship.autoSell !== mode) void run('auto', { ship: ship.id, mode }); }} /></div>
        )}
      </>
    );
  } else if (cargo && cargo.pay === null && !wantedAt(state, ship.planet, cargo.items).length) {
    sheet = <><div><h2>{say(`停在${here}`, `Docked at ${here}`)}</h2><p>{say(`船上还有${load(cargo.items)}，这里不收。加点货，再运去收的星球`, `${load(cargo.items)} aboard, which nobody buys here. Add cargo and fly to a planet that does`)}</p></div><button className="main" onClick={() => onPlanet(null)}>{say('看市场', 'Open the market')}</button></>;
  } else if (cargo) {
    sheet = <><div><h2>{say(`到${here}了`, `Landed on ${here}`)}</h2><p>{say(`${load(cargo.items)}等你卸，看看赚了没有`, `${load(cargo.items)} to unload. See how you did`)}</p></div><button className="main" onClick={onReveal}>{say('收货', 'Unload')}</button></>;
  } else {
    const sale = ship.lastSale;
    sheet = (
      <>
        <div>
          <h2>{say(`停在${here}`, `Docked at ${here}`)}</h2>
          <p>{sale ? <>{sale.auto ? say('自动卖出', 'Auto-sold') : say('上一趟卖出', 'Last sale:')} {load(sale.items)}{say('，', ', ')}<b className={tone(sale.profit)}>{signed(sale.profit)}</b></> : say(`货舱空着，${HOLDS[ship.hold]} 格都能装`, `Hold is empty, ${HOLDS[ship.hold]} slots free`)}</p>
          {sale?.auto && sale.notes.map((note, i) => <p key={i} className="soft">{noteText(note)}</p>)}
        </div>
        <button className="main" onClick={() => onPlanet(null)}>{say('看市场', 'Open the market')}</button>
        {state.me.canTakeRelief && <button className="quiet" disabled={busy} onClick={() => void run('relief')}>{say(`没本钱了：帮老乔送趟冰，得 ${money(RELIEF.pay)}`, `Broke? Deliver ice for Old Joe, get ${money(RELIEF.pay)}`)}</button>}
      </>
    );
  }
  return (
    <>
      <header className="sky">
        <b className="cash number" aria-label={say('信用点', 'Credits')}>{money(state.me.cash)}</b>
        {event ? <button className="event" onClick={() => onPlanet(event.planet)}><b>{newsTitle(event, state.season)}</b><small>{newsTime(event, now)}</small></button> : <span />}
      </header>
      {state.season.endsAt - now < 24 * HOUR && <p className="ending">{say(`本周还剩 ${duration(Math.max(0, state.season.endsAt - now))}（${clock(state.season.endsAt)} 截止），到时没卖掉的货不算`, `${duration(Math.max(0, state.season.endsAt - now))} left this week (ends ${clock(state.season.endsAt)}). Unsold cargo won't count`)}</p>}
      <div className="map">
        <StarMap {...{ state, now }} onPlanet={onPlanet} />
      </div>
      <p className="lanes"><b>{say('航线', 'Lanes')}</b><span><i />{say('没船', 'Empty')}</span><span><i />{say('空闲', 'Quiet')}</span><span><i />{say('一般', 'Steady')}</span><span><i />{say('繁忙', 'Busy')}</span></p>
      <section className="sheet">{sheet}</section>
    </>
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
  const facts: [string, ReactNode][] = [
    [say('库存', 'In stock'), <>{amount(stock)}{change > 0.15 ? ' ↑' : change < -0.15 ? ' ↓' : ''}</>], [say('税率', 'Tax'), percent(taxOf(good))],
    [say('每分钟产出', 'Made per min'), makes.toFixed(1)], [say('每分钟需求', 'Used per min'), needs.toFixed(1)],
    [say('每箱占', 'Per box'), say(`${GOODS[good].size} 格`, `${GOODS[good].size} ${GOODS[good].size === 1 ? 'slot' : 'slots'}`)], [say('星系均价', 'Average'), money(averageOf(state, good))],
  ];
  return (
    <>
      <dl className="facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {GOODS[good].rot > 0 && <p className="soft">{say(`易坏：每小时约坏 ${percent(GOODS[good].rot)}`, `Spoils: about ${percent(GOODS[good].rot)} an hour`)}</p>}
      {input && goods.includes(input) && Math.abs(inputs - 1) >= 0.08 && <p className="soft">{inputs < 1
        ? say(`缺原料${goodName(input)}，产量 −${percent(1 - inputs)}`, `Short of ${goodName(input)}: output −${percent(1 - inputs)}`)
        : say(`原料${goodName(input)}充足，产量 +${percent(inputs - 1)}`, `Plenty of ${goodName(input)}: output +${percent(inputs - 1)}`)}</p>}
    </>
  );
}

/** Money to shop with: the next jump's cost is kept back, so that no ship is stranded. */
const toSpend = (state: State, ship: ShipView) => Math.max(0, state.me.cash - flightCost(ship));
function fit(state: State, ship: ShipView, order: Order): Item[] {
  let room = HOLDS[ship.hold] - slotsOf(ship.cargo?.items ?? []);
  let cash = toSpend(state, ship);
  return order.filter(({ good }) => sellsAt(state.season, ship.planet).includes(good)).flatMap(({ good, qty }) => {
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

export function Market({ state, ship, now, asked, look, order, hint, onLook, onOrder, onGo }: {
  state: State; ship: ShipView; now: number; asked: number; look: PlanetId | null; order: Order;
  /** The good the newcomer's guide is pointing at. */
  hint?: GoodId; onLook: (id: PlanetId) => void; onOrder: (order: Order) => void; onGo: () => void;
}) {
  const planet = look ?? ship.planet;
  const docked = !ship.flight && planet === ship.planet;
  const canBuy = docked && (ship.cargo?.pay ?? null) === null;
  const { planets, goods } = state.season;
  const depth = depthIn(state, planet);
  // One good at a time shows how many to take, its price chart, stock and tax.
  const [open, setOpen] = useState<GoodId | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => { detail.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [open]);
  const history = useHistory(planet, now, asked);
  /** The readings so far and the price right now. */
  const trend = (good: GoodId): Point[] => (history ? [...history.times.map((at, i) => ({ at, price: history.prices[good][i] })), { at: now, price: state.prices[planet][good] }] : []);
  const known = knownFor(state.season, planet);
  const { trades } = state.season;
  // Weeks from before planets specialised have one long list of everything.
  const groups: { title: string; note: string; goods: GoodId[] }[] = trades
    ? [{ title: say('这里卖', 'For sale here'), note: say('买了运走', 'Buy and take away'), goods: trades[planet].sells }, { title: say('这里收', 'Wanted here'), note: say('从别处运来卖', 'Bring from elsewhere'), goods: trades[planet].buys }]
    : [{ title: '', note: '', goods }];
  const { name, size } = planetOf(state.season, planet);
  // The planet being looked at is kept in the middle of the row.
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const chosen = strip.current?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (chosen) strip.current!.scrollTo({ left: chosen.offsetLeft - (strip.current!.clientWidth - chosen.offsetWidth) / 2, behavior: 'smooth' });
  }, [planet]);
  const pirates = state.pirates?.planet === planet ? state.pirates : null;
  const low = discount(state, planet);
  const event = eventOf(state);

  const aboard = ship.cargo?.items ?? [];
  const buying = canBuy ? fit(state, ship, order) : [];
  const used = slotsOf(aboard) + slotsOf(buying);
  const slots = HOLDS[ship.hold];
  const cash = toSpend(state, ship) - costOfAll(buying);
  const change = (good: GoodId, qty: number) => {
    const next = buying.map(({ good: each, qty: had }) => ({ good: each, qty: each === good ? qty : had })).filter((each) => each.qty > 0);
    onOrder(next.some((each) => each.good === good) || qty < 1 ? next : [...next, { good, qty }]);
  };
  const list = (names: GoodId[]) => names.map(goodName).join(say('、', ', '));
  const columns = trades ? 2 : 3;
  return (
    <>
      <nav className="planets" ref={strip} aria-label={say('星球', 'Planets')}>
        {planets.map((each) => (
          <button key={each.id} aria-pressed={each.id === planet} onClick={() => { if (each.id !== planet) { setOpen(null); onLook(each.id); } }}>
            <PlanetIcon id={each.id} size={36} /><span>{nameOf(each.name)}</span>{each.id === ship.planet && !ship.flight && <em>{say('船在这', 'Ship')}</em>}
          </button>
        ))}
      </nav>
      <div className="body">
        <header className="planet-head">
          <svg viewBox="-54 -54 108 108" className="big-planet" aria-hidden="true"><PlanetArt id={planet} /></svg>
          <Corner cash={state.me.cash} />
          <h1>{nameOf(name)}</h1>
          <p><span>{size > 1 ? say('大星球，价格稳', 'Big planet, steady prices') : size < 1 ? say('小星球，价格一碰就动', 'Small planet, prices move easily') : say('中等星球', 'Medium planet')}</span>{pirates && <em className="pirate">{say('有海盗', 'Pirates')}</em>}</p>
          <dl>
            {!trades && known.makes.length > 0 && <><dt>{say('盛产', 'Makes')}</dt><dd>{list(known.makes)}</dd></>}
            {!trades && known.lacks.length > 0 && <><dt>{say('紧缺', 'Short on')}</dt><dd>{list(known.lacks)}</dd></>}
            <dt>{say('国库', 'Treasury')}</dt><dd>{money(state.funds[planet] * purseOf(depth))}</dd>
          </dl>
        </header>
        {event?.planet === planet && (
          <button className="happening" onClick={() => setOpen(event.good)}>
            <GoodIcon good={event.good!} plain size={32} />
            <span><b>{newsTitle(event, state.season)}</b><small>{newsEffect(event)}{say('，', ', ')}{newsTime(event, now)}{say('。', '. ')}{event.kind === 'demand' ? say('适合运来卖', 'A good place to sell it') : say('适合来这里买', 'A good place to buy it')}</small></span>
          </button>
        )}
        {!canBuy && <p className="notice"><b>{docked ? say('先把老乔的货交了', "Hand over Old Joe's delivery first") : ship.flight ? say('船在路上，这里只能看价', 'Prices only: your ship is flying') : say(`船停在${planetOf(state.season, ship.planet).name}，这里只能看价`, `Prices only: your ship is at ${nameOf(planetOf(state.season, ship.planet).name)}`)}</b>{!docked && !ship.flight && <button className="quiet" onClick={() => { setOpen(null); onLook(ship.planet); }}>{say('回去', 'Go there')}</button>}</p>}
        {low && <p className="notice"><b>{low}</b></p>}
        {pirates && <p className="notice">{say(`海盗来了 ${duration(now - pirates.since)}`, `Pirates here for ${duration(now - pirates.since)}`)}{pirates.sold > 0 ? say(`，已卖掉 ${pirates.sold} 箱赃货`, `, ${count(pirates.sold)} of loot sold`) : ''}</p>}
        {ship.lastSale && docked && !order.length && <p className="notice">{say('上一趟卖出', 'Last sale:')} {load(ship.lastSale.items)}{say('，', ', ')}<b className={tone(ship.lastSale.profit)}>{signed(ship.lastSale.profit)}</b></p>}
        {groups.map((group) => <section key={group.title}>
        {group.title && <h2 className="group">{group.title}<small>{group.note}</small></h2>}
        <div className={`goods ${trades ? 'pairs' : ''}`}>
          {group.goods.map((good, i) => {
            const price = state.prices[planet][good];
            const average = averageOf(state, good);
            const off = Math.round((price / average - 1) * 100);
            const chosen = buying.find((each) => each.good === good)?.qty ?? 0;
            const have = aboard.find((each) => each.good === good)?.qty ?? 0;
            // What could be had of this good if everything else in the order stays.
            const forSale = sellsAt(state.season, planet).includes(good);
            const most = canBuy && forSale ? Math.max(chosen, maxQty(good, price, cash + (buying.find((each) => each.good === good)?.cost ?? 0), slots - used + chosen * GOODS[good].size, depth)) : 0;
            const step = Math.max(1, Math.round(slots / GOODS[good].size / 10));
            const item = state.news.find((each) => each.planet === planet && each.good === good);
            const tag = chosen ? say(`买 ${chosen} 箱`, `Buying ${chosen}`) : have && docked ? say(`船上 ${have} 箱`, `${have} aboard`) : item ? (item.kind === 'demand' ? say('正急缺', 'Shortage') : say('大丰收', 'Glut')) : known.makes.includes(good) ? say('盛产', 'Plenty') : known.lacks.includes(good) ? say('紧缺', 'Scarce') : '';
            const row = Math.floor(i / columns) * 2;
            return [
              <button key={good} className={`good ${chosen ? 'chosen' : ''} ${hint === good && !chosen ? 'hinted' : ''}`} style={{ order: row }} aria-expanded={open === good} onClick={() => setOpen(open === good ? null : good)}>
                <b className="name">{goodName(good)}</b><span className="what"><small>{tag}</small><GoodIcon good={good} plain={chosen > 0} /></span>
                <span className="cost number"><b>{money(price)}</b><i className={off < 0 ? 'low' : 'high'}>{off < 0 ? '−' : '+'}{Math.abs(off)}%</i></span>
              </button>,
              open === good && (
                <div key={`${good} detail`} ref={detail} className="detail" style={{ order: row + 1 }}>
                  <div className="pick">
                    <h3>{goodName(good)}</h3>
                    {canBuy && forSale && <>
                      <button aria-label={say(`少买${goodName(good)}`, `Less ${goodName(good)}`)} data-sound="less" disabled={!chosen} onClick={() => change(good, chosen - step)}>−</button>
                      <b className="number">{chosen}</b>
                      <button aria-label={say(`多买${goodName(good)}`, `More ${goodName(good)}`)} data-sound="add" disabled={most <= chosen} onClick={() => change(good, Math.min(most, chosen + step))}>+</button>
                      <button className="fill" aria-label={say(`装满${goodName(good)}`, `Fill up with ${goodName(good)}`)} data-sound="add" disabled={most <= chosen} onClick={() => change(good, most)}>{say('装满', 'Fill')}</button>
                    </>}
                  </div>
                  {canBuy && !forSale && <p className="soft">{say('这里只收不卖。从别处低价买来，在这里卖掉。', 'Bought here, not sold. Buy it cheap elsewhere and sell it here.')}</p>}
                  {canBuy && forSale && most < 1 && <p><b>{used + GOODS[good].size > slots ? say('货舱满了，减掉别的才能装', 'The hold is full. Take something out first') : say('钱不够买一箱（已留出飞行成本）', 'Not enough money for one box (the flight cost is kept back)')}</b></p>}
                  {item && <p><b>{newsEffect(item)}{say('，', ', ')}{newsTime(item, now)}</b></p>}
                  <TrendChart points={trend(good)} average={average} />
                  <StockLine state={state} planet={planet} good={good} now={now} />
                </div>
              ),
            ];
          })}
        </div>
        </section>)}
        <Tips lines={[
          say('百分比是和现在的星系均价比', 'Percentages compare with the average price right now'),
          say('蓝色便宜，适合买', 'Blue is cheap: good to buy'),
          say('橙色贵，适合卖', 'Orange is dear: good to sell'),
        ]} />
      </div>
      {canBuy && (
        <section className="sheet order">
          <HoldGrid size={slots} items={[...aboard, ...buying]} />
          <div className="total">
            <dl><dt>{say('成本', 'Cost')}</dt><dd className="number">{money(costOfAll(buying))}</dd><dt>{say('货舱', 'Hold')}</dt><dd className="number">{used}<small>/{slots}</small></dd></dl>
            <button className="main" disabled={!used} onClick={onGo}>{used ? say('选目的地', 'Pick destination') : say('先买点货', 'Buy cargo first')}</button>
          </div>
        </section>
      )}
    </>
  );
}

type Option = { planet: Planet; hours: number; arriveAt: number; spoiled: number; gain: number; /** With the average loss on the way taken off. */ likely: number; /** Goods it doesn't buy, which stay aboard. */ kept: GoodId[]; robbery: number; storm: number };
/** Everything aboard and about to be, and what it would earn at every other planet. */
export function planTrip(state: State, ship: ShipView, order: Order, now: number, suggested?: PlanetId) {
  const buying = fit(state, ship, order);
  const items = [...(ship.cargo?.items ?? [])];
  for (const each of buying) {
    const aboard = items.findIndex((item) => item.good === each.good);
    if (aboard < 0) items.push(each);
    else items[aboard] = { good: each.good, qty: items[aboard].qty + each.qty, cost: items[aboard].cost + each.cost };
  }
  const flying = flightBill(ship, state.me.cash, buying.length > 0);
  const from = planetOf(state.season, ship.planet);
  // Only planets that buy some of it: a jump elsewhere would earn nothing.
  const others = state.season.planets.filter((planet) => planet.id !== ship.planet);
  const takers = items.length ? others.filter((planet) => wantedAt(state, planet.id, items).length) : others;
  const options = takers.map((planet): Option => {
    const hours = flightHours(from, planet, ship.engine);
    const { revenue } = saleAt(state, planet.id, items, hours);
    const robbery = pirateRisk(hours, dangerOf(state.season, state.pirates, from, planet));
    const storm = stormRisk(hours);
    const wanted = wantedAt(state, planet.id, items);
    const cost = costOfAll(wanted) + flying;
    return {
      kept: items.filter((item) => !wanted.includes(item)).map(({ good }) => good),
      planet, hours, robbery, storm, arriveAt: now + hours * HOUR, gain: revenue - cost,
      likely: revenue * (1 - robbery * robbedShare(ship.weapon) - storm * TROUBLE.storm) - cost,
      spoiled: items.reduce((sum, { good, qty }) => sum + qty - afterRot(good, qty, hours), 0),
    };
  });
  const best = options.reduce((most, option) => (option.gain > most.gain ? option : most));
  // For the guide: the shortest trip worth making with this cargo, or the one it named if that is still worth it.
  const worthIt = options.filter((option) => option.likely >= FIRST_TRIP_LEAST).sort((a, b) => a.hours - b.hours);
  const easy = worthIt.find((option) => option.planet.id === suggested) ?? worthIt[0] ?? best;
  return { buying, items, options, best, easy, flying, refusing: others.length - takers.length, cost: costOfAll(buying) };
}

export function Destinations({ state, ship, now, busy, order, guided, suggested, onBack, onJump }: {
  state: State; ship: ShipView; now: number; busy: boolean; order: Order; guided: boolean; suggested?: PlanetId; onBack: () => void; onJump: (body: object) => void;
}) {
  const [sort, setSort] = useState<'gain' | 'time'>(guided ? 'time' : 'gain');
  const [picked, setPicked] = useState<PlanetId | null>(null);
  const { buying, items, options, best, easy, flying, refusing, cost } = planTrip(state, ship, order, now, suggested);
  const short = cost + flying > state.me.cash;
  const target = options.find((option) => option.planet.id === picked) ?? (guided ? easy : best);
  const event = eventOf(state);
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => { row.current?.scrollIntoView({ block: 'nearest' }); }, [target.planet.id, sort]);
  return (
    <>
      <header className="plain"><button className="back" onClick={onBack} aria-label={say('返回市场', 'Back to market')}><i className="to-left" /></button><h1>{say('选目的地', 'Pick destination')}</h1></header>
      <div className="under"><Choice options={[['gain', say('按利润', 'By profit')], ['time', say('按距离', 'By distance')]] as const} chosen={sort} onPick={setSort} /></div>
      <div className="body dests">
        {options.sort((a, b) => (sort === 'time' ? a.hours - b.hours : b.gain - a.gain)).map((option) => {
          const { id, name } = option.planet;
          const on = option === target;
          const news = event?.planet === id ? event : null;
          const extra = [
            option.kept.length ? say(`不收${option.kept.map(goodName).join('、')}，会留在船上`, `Doesn't buy ${option.kept.map(goodName).join(', ')}: stays aboard`) : '',
            option.spoiled ? say(`路上约坏 ${option.spoiled} 箱`, `About ${option.spoiled} will spoil`) : '',
            news ? `${goodName(news.good!)}${say('', ': ')}${newsEffect(news)}` : '', discount(state, id),
            option.arriveAt > state.season.endsAt ? say('本周结束前到不了，货会作废', "Won't land before the week ends: the cargo is lost") : '',
          ].filter(Boolean);
          return (
            <button key={id} ref={on ? row : undefined} className="dest" aria-pressed={on} onClick={() => setPicked(id)}>
              <span className="line"><PlanetIcon id={id} size={52} /><span><b className="title">{nameOf(name)}</b>{state.pirates?.planet === id && <em className="pirate">{say('有海盗', 'Pirates')}</em>}{news && <em className="flash">{say('事件', 'Event')}</em>}<small>{duration(option.hours * HOUR)}</small></span><Gain value={option.gain} /></span>
              {on && <span className="odds">
                <span><b className={`number ${option.robbery >= 0.1 ? 'danger' : ''}`}>{percent(option.robbery)}</b>{say('被抢劫', 'Robbery')}</span><span><b className="number">{percent(option.storm)}</b>{say('遇风暴', 'Storm')}</span><span><b className="number">{state.inbound[id]}</b>{say('艘也在飞去', 'also going there')}</span>
                {extra.map((line) => <b key={line} className="extra">{line}</b>)}
              </span>}
            </button>
          );
        })}
        <Tips lines={[
          ...(refusing ? [say(`另外 ${refusing} 颗星球不收这批货`, `${refusing} other ${refusing === 1 ? "planet doesn't" : "planets don't"} buy this cargo`)] : []),
          say('利润按现价估算，到港时价格会变', 'Profit is at prices now; they will move before you land'),
          say('已扣税、飞行成本和路上损耗', 'Tax, flight cost and spoilage are taken off'),
        ]} />
      </div>
      <section className="sheet">
        <div className="row"><h2 className="smaller">{say(`去${target.planet.name}`, `To ${nameOf(target.planet.name)}`)}</h2><b>{say(`${clock(target.arriveAt)} 到`, `Lands ${clock(target.arriveAt)}`)}</b></div>
        <HoldButton disabled={busy || !items.length || short} onHeld={() => onJump({ ship: ship.id, to: target.planet.id, maxCost: Math.ceil((cost + flying) * 1.02), ...(buying.length ? { buy: buying.map(({ good, qty }) => ({ good, qty })) } : {}) })}>{short ? say(`还差 ${money(cost + flying - state.me.cash)}`, `${money(cost + flying - state.me.cash)} short`) : say('按住起飞', 'Hold to launch')}</HoldButton>
        <p className="soft center">{say(`飞行成本 ${money(flying)}，远近都一样。起飞后不能改道`, `Flight cost ${money(flying)}, near or far. No turning back`)}</p>
      </section>
    </>
  );
}

const RAYS = Array.from({ length: 24 }, (_, i) => {
  const [angle, long] = [(i * Math.PI) / 12, i % 2 ? 330 : 270];
  const corner = (radius: number, side: number) => `${(195 + Math.cos(angle + side / radius) * radius).toFixed(1)} ${(262 + Math.sin(angle + side / radius) * radius).toFixed(1)}`;
  return `M${corner(205, -4.5)}L${corner(long, -5.5)} ${corner(long, 5.5)} ${corner(205, 4.5)}z`;
}).join('');
/** A sun for a profit, a thin moon for a loss. */
function Verdict({ value, look, cash, title }: { value: number; look: number; cash: number; title: string }) {
  const shown = useCountUp(value);
  const won = Math.round(value) >= 0;
  return (
    <div className={`verdict ${won ? 'won' : 'lost'}`} style={{ '--letters': signed(value).length } as CSSProperties}>
      <svg viewBox="0 0 390 540" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
        {won ? <><path className="rays" d={RAYS} fill="#ff9a50" /><circle cx="195" cy="262" r="188" fill="#ff9a50" /><path d="M330 131A188 188 0 0 1 101 425 226 226 0 0 0 330 131z" fill="url(#hatch)" fillOpacity=".45" /></>
          : <><g fill="none" stroke="#3d1f49" strokeWidth="2">{[214, 246, 286, 334].map((radius) => <circle key={radius} cx="195" cy="262" r={radius} />)}</g><circle cx="195" cy="262" r="188" fill="#74c4fa" /><path d="M61 130A188 188 0 0 0 195 450 200 200 0 0 1 61 130z" fill="url(#hatch)" fillOpacity=".5" /><circle cx="217" cy="248" r="178" fill="#1b0822" /><g fill="#74c4fa"><circle cx="300" cy="130" r="2" /><circle cx="126" cy="150" r="1.6" /><circle cx="318" cy="330" r="1.8" /><circle cx="256" cy="106" r="1.4" /></g></>}
        <g transform={won ? 'translate(196 376) rotate(-8) scale(1.5) translate(-48 -32)' : 'translate(206 360) rotate(7) scale(1.15) translate(-48 -32)'}><g className="sway"><ShipArt look={look} /></g></g>
      </svg>
      <b className="cash number">{money(cash)}</b>
      <p className="title">{title}</p>
      <p className="hero number" aria-label={signed(value)}>{signed(shown)}</p>
    </div>
  );
}

export function Reveal({ state, ship, busy, onSell, onCarry }: { state: State; ship: ShipView; busy: boolean; onSell: (good?: GoodId) => void; onCarry: () => void }) {
  const cargo = ship.cargo!;
  if (cargo.pay !== null) {
    return (
      <>
        <Verdict value={cargo.pay} look={state.me.look} cash={state.me.cash} title={say('货送到了', 'Delivered')} />
        <section className="sheet"><p>{say('老乔：谢了。拿去当本钱，再来一次。', 'Old Joe: Thanks. Here is a stake to start again.')}</p><button className="main" disabled={busy} onClick={() => onSell()}>{say('收下', 'Take')} {money(cargo.pay)}</button></section>
      </>
    );
  }
  const { revenue, tax } = saleAt(state, ship.planet, cargo.items, 0);
  const selling = wantedAt(state, ship.planet, cargo.items);
  const kept = cargo.items.filter((item) => !selling.includes(item));
  if (!selling.length) return null;
  const profit = revenue - costOfAll(selling);
  const each = selling.map((item) => ({ item, gain: gainAt(state, ship.planet, [item], 0) }));
  const most = each.reduce((best, next) => (Math.abs(next.gain) > Math.abs(best.gain) ? next : best));
  const many = selling.length > 1;
  return (
    <>
      <Verdict value={profit} look={state.me.look} cash={state.me.cash} title={Math.round(profit) >= 0 ? say('赚了', 'Profit') : say('亏了', 'Loss')} />
      <section className="sheet">
        <div className="row"><b>{many ? (most.gain >= 0 ? say(`${goodName(most.item.good)}赚得最多`, `Most from ${goodName(most.item.good)}`) : say(`${goodName(most.item.good)}亏得最多`, `Worst: ${goodName(most.item.good)}`)) : say(`出发时估 ${signed(cargo.estimate)}`, `Expected ${signed(cargo.estimate)}`)}</b><b>{say('交税', 'Tax')} {money(tax)}</b></div>
        <div className="sales">{each.map(({ item: { good, qty }, gain }) => (
          <div className="sale" key={good}><GoodIcon good={good} plain size={30} /><span><b>{goodName(good)}</b><small>{count(qty)}</small></span><Gain value={gain} />
            {many && <button className="quiet" aria-label={say(`只卖${goodName(good)}`, `Sell only ${goodName(good)}`)} disabled={busy} onClick={() => onSell(good)}>{say('卖', 'Sell')}</button>}</div>
        ))}</div>
        <ul className="soft list">
          {ship.notes.length ? ship.notes.map((note, i) => <li key={i}>{noteText(note)}</li>) : <li>{say('路上很太平，变化来自行情起伏。', 'A quiet trip. Any change is the market moving.')}</li>}
          {kept.length > 0 && <li>{say(`这里不收${kept.map(({ good }) => goodName(good)).join('、')}，会留在船上。`, `Nobody buys ${kept.map(({ good }) => goodName(good)).join(', ')} here: it stays aboard.`)}</li>}
        </ul>
        <button className="main" disabled={busy} onClick={() => onSell()}>{many ? say('全部卖出', 'Sell everything') : say('卖出', 'Sell')}</button>
        <button className="link" disabled={busy} onClick={onCarry}>{say('先不卖，回市场加货或去下一站', 'Keep it: add goods or fly on')}</button>
      </section>
    </>
  );
}

export function Rank({ state, now, asked }: { state: State; now: number; asked: number }) {
  const [by, setBy] = useState<'profit' | 'tax'>('profit');
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed(false);
    getBoard(by, state.season.id).then((next) => { if (current) setBoard(next); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [by, state.season.id, asked]);
  // The other board starts empty; the same one, fetched again, stays up until the new one is in.
  const pick = (next: typeof by) => { if (next !== by) { setBoard(null); setBy(next); } };
  const rows = board?.rows ?? [];
  const top = rows.length >= 3 ? rows.slice(0, 3) : [];
  const mine = rows.findIndex((row) => row.me);
  const me = rows[mine];
  const ahead = rows[mine - 1];
  const worth = (row: Board['rows'][number]) => (row.value < 0 ? signed(row.value) : money(row.value));
  const gap = ahead && money(ahead.value - me.value + 1);
  // Past the thirtieth, the row above mine is the last one shown, not my neighbour.
  const near = ahead && me.rank - ahead.rank <= 1;
  return (
    <>
      <header className="plain"><h1>{say('榜单', 'Ranks')}</h1><span className="left">{say(`还剩 ${duration(state.season.endsAt - now)}`, `${duration(state.season.endsAt - now)} left`)}</span></header>
      <div className="under"><Choice options={[['profit', say('利润榜', 'Profit')], ['tax', say('纳税榜', 'Tax paid')]] as const} chosen={by} onPick={pick} /></div>
      <div className="body ranks">
        {top.length > 0 && <div className="podium">{[top[1], top[0], top[2]].map((row, i) => (
          <div key={i} className={['second', 'first', 'third'][i]}><ShipFace look={row.look} width={i === 1 ? 118 : 88} /><div><b className="number">{row.rank}</b><span><b>{shipName(row.name)}{row.me && <em>{say('你', 'you')}</em>}</b><strong className="number">{worth(row)}</strong></span></div></div>
        ))}</div>}
        {failed && <p className="notice">{say('榜单没加载出来，再点一次「榜单」试试', "The ranks didn't load. Tap Ranks again to retry")}</p>}
        {board?.rows.length === 0 && <p className="notice">{say('还没有人上榜', 'Nobody ranks yet')}</p>}
        {rows.slice(top.length).map((row, i) => <div key={i} className={`rank ${row.me ? 'you' : ''}`}><b className="number">{row.rank}</b><ShipFace look={row.look} width={54} /><span>{shipName(row.name)}</span><strong className="number">{worth(row)}</strong></div>)}
      </div>
      {board && <div className="my-rank">{me ? <><b className="number">{me.rank}</b><ShipFace look={me.look} width={38} /><span><b>{shipName(me.name)}</b><small>{!ahead ? say('你是第一名', 'You lead') : by === 'profit' ? (near ? say(`再赚 ${gap} 超过前一名`, `${gap} more to move up`) : say(`再赚 ${gap} 进前 30`, `${gap} more for the top 30`)) : near ? say(`再交 ${gap} 超过前一名`, `${gap} more to move up`) : say(`再交 ${gap} 进前 30`, `${gap} more for the top 30`)}</small></span><strong className="number">{worth(me)}</strong></>
        : <><ShipFace look={state.me.look} width={38} /><span><b>{shipName(state.me.name)}</b><small>{say('卖出第一批货就能上榜', 'Sell your first cargo to rank')}</small></span></>}</div>}
    </>
  );
}

const PART_TEXT: Record<Part, { name: () => string; effect: (level: number) => string }> = {
  hold: { name: () => say('货舱', 'Hold'), effect: (level) => say(`${HOLDS[level]} 格`, `${HOLDS[level]} slots`) },
  engine: { name: () => say('引擎', 'Engine'), effect: (level) => (level ? say(`航程短 ${percent(1 - ENGINE_TIME[level])}`, `trips ${percent(1 - ENGINE_TIME[level])} shorter`) : say('标准航速', 'standard speed')) },
  weapon: { name: () => say('武器', 'Weapons'), effect: (level) => (level ? say(`被抢时少丢 ${percent(1 - WEAPON_LOSS[level])}`, `lose ${percent(1 - WEAPON_LOSS[level])} less to pirates`) : say('没有武器', 'unarmed')) },
};
export function Me({ state, busy, run, now }: { state: State; busy: boolean; run: Run; now: number }) {
  const [name, setName] = useState<string | null>(null);
  // A look being tried on, until it is kept.
  const [look, setLook] = useState<number | null>(null);
  const { me, ships: [ship] } = state;
  const rename = () => {
    if (name === null || busy) return;
    if (name.trim() === shipName(me.name)) return setName(null);
    void run('name', { name }).then((done) => { if (done) setName(null); });
  };
  return (
    <>
      <header className="hangar">
        <svg viewBox="0 0 390 262" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><circle cx="195" cy="128" r="190" fill="#371842" /><circle cx="195" cy="128" r="116" fill="#4a2656" /><g fill="#efe5f3"><circle cx="52" cy="66" r="1.8" /><circle cx="340" cy="88" r="1.8" /><circle cx="312" cy="196" r="1.5" /><circle cx="70" cy="180" r="1.5" /></g></svg>
        <Corner cash={me.cash}><Settings /></Corner>
        <ShipFace look={look ?? me.look} width={176} />
        <div className="row">
          {name === null ? <button className="named" aria-label={say('改名', 'Rename')} onClick={() => setName(shipName(me.name))}>{shipName(me.name)}<Pencil /></button> : (
            <form onSubmit={(event) => { event.preventDefault(); rename(); }}><input autoFocus aria-label={say('飞船名字', "Your ship's name")} maxLength={12} value={name} onChange={(event) => setName(event.target.value)} /><button className="tile" disabled={busy}>{say('保存', 'Save')}</button></form>
          )}
          {name === null && <span className="looks"><button className="tile" onClick={() => setLook(randomLook())}>{say('换个外形', 'New look')}</button>{look !== null && <button className="tile light" disabled={busy} onClick={() => void run('look', { look }).then((done) => { if (done) setLook(null); })}>{say('就用这个', 'Keep it')}</button>}</span>}
        </div>
      </header>
      <div className="stats">
        <span><b className={`number ${tone(me.profit)}`}>{signed(me.profit)}</b>{say('本周利润', 'Profit this week')}</span><span><b className="number">{money(me.tax)}</b>{say('本周交税', 'Tax paid')}</span><span><b className="number">{me.trips}</b>{say('跳跃次数', 'Jumps')}</span>
      </div>
      <div className="body parts">
        {PARTS.map((part) => {
          const level = ship[part];
          const { name: label, effect } = PART_TEXT[part];
          const price = level < LEVELS ? UPGRADE_COST[part][level] : null;
          return (
            <div key={part} className="part">
              <span><b className="title">{label()}<i className="pips" role="img" aria-label={say(`${level} 级，最高 ${LEVELS} 级`, `Level ${level} of ${LEVELS}`)}>{Array.from({ length: LEVELS }, (_, i) => <i key={i} className={i < level ? 'on' : ''} />)}</i></b>
                <small>{effect(level)}{price !== null && ` → ${effect(level + 1)}`}</small></span>
              {price === null ? <b>{say('满级', 'Max')}</b> : (
                <button className="buy" aria-label={say(`升级${label()}，${money(price)}`, `Upgrade ${label()}, ${money(price)}`)} disabled={busy || !!ship.flight || me.cash < price} onClick={() => void run('upgrade', { ship: ship.id, part }).then((done) => { if (done) play('upgrade'); })}>
                  <b className="number">{money(price)}</b><small>{me.cash < price ? say('钱不够', 'Too dear') : say('升级', 'Upgrade')}</small>
                </button>
              )}
            </div>
          );
        })}
        {ship.flight && <p className="notice"><b>{say('船在路上，到港后才能升级', 'Upgrades wait until your ship lands')}</b></p>}
        <Tips lines={[
          say(`每次起飞 ${money(flightCost(ship))}：货舱越大、引擎越快越贵，武器不加钱`, `Each jump costs ${money(flightCost(ship))}: more for a bigger hold and a faster engine, nothing for weapons`),
          say('升级花的钱不影响利润榜', "Upgrades don't lower your profit rank"),
          say(`${duration(state.season.endsAt - now)}后换新星系，钱、船和货都重新开始`, `A new galaxy in ${duration(state.season.endsAt - now)}: money, ship and cargo start over`),
        ]} />
      </div>
    </>
  );
}
