// The game's screens, after the cut-paper chart design: a dark sky or list on top, one light sheet below
// with the one thing to press.
import { AccountLines, SaveShip } from './account.tsx';
import { type TouchEvent as ReactTouchEvent, Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { Board, Haul, Note, ShipView, State } from '../server/src/api-types.ts';
import {
  BATTERY, CRATE, HOMES, levelOf, sellable, chargeNow, chargeWait, TRADE_TAX, costOf, depthAt, CRAFT_IDS, CRAFTS, flightCost, flightHours, nextTurn, travelHours, GOODS, maxQty, paysAt, perMinute, planetOf, purseOf, RECIPES, LOAN, PIRATE_BUYS, repaymentOf, robberyChance, isPrey, ROBBERY_ODDS, ROBBED, CUSTOMS, searchChance, slotsIn, buySlots, refundOf, TRADE_IN, UPGRADE_COST, upgradeTo, safetyOf, sellAll, slotsOf, standardStock, SHIP_NAME_LENGTH, START_CASH, STATION, stockOf, wantOf, taxOf, usualMake, usualNeed,
  type GoodId, type Item, type Craft, type Planet, type PlanetId, type Rush, flightBill, goodsAt, feeAt, feeFor, isStation, sizeName, wealthName, isHome, MARKET, knownFor, useAt, usedFor,
} from '../server/src/rules.ts';
import { getBoard } from './api.ts';
import { CrateIcon, EventIcon, GoodIcon, HoldGrid, Medal, Pencil, PlanetArt, PlanetIcon, type Tab } from './art.tsx';
import { openBox } from './box.ts';
import { Handbook } from './handbook.tsx';
import { goodName, load, nameOf, say, setLang, shipName } from './lang.ts';
import { EmblemIcon, randomLook, ShipArt, ShipFace } from './ship.tsx';
import { play, setChannel, useChannel } from './sound.ts';
import { StarMap } from './StarMap.tsx';
import { amount, clock, CRAFT_TEXT, duration, KIND_TEXT, money, eventTag, newsEffect, newsTime, newsTitle, noteText, rushShort, rushTerms, rushTitle, signed, tone } from './text.ts';
import { TrendChart, useHistory, type Point } from './trend.tsx';

const HOUR = 3_600_000;
/** What the player is about to buy. */
export type Order = { good: GoodId; qty: number }[];
export type Screen = Tab | 'dest' | 'reveal';
export type Run = (action: string, body?: object) => Promise<boolean>;

/** Held for a second, so that a launch, which can't be taken back, never happens by accident. `onHolding` hears of the press, and of its end if that came too soon. */
function HoldButton({ onHeld, onHolding, disabled, children }: { onHeld: () => void; onHolding: (holding: boolean) => void; disabled?: boolean; children: ReactNode }) {
  const [holding, setHolding] = useState(false);
  const act = useRef({ onHeld, onHolding });
  // Phones select the words under a long press, and React's own touch handlers aren't allowed to stop that.
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const here = button.current!;
    const refuse = (touch: Event) => touch.preventDefault();
    here.addEventListener('touchstart', refuse, { passive: false });
    return () => here.removeEventListener('touchstart', refuse);
  }, []);
  act.current = { onHeld, onHolding };
  useEffect(() => {
    if (!holding) return;
    const quiet = play('charge');
    let held = false;
    act.current.onHolding(true);
    const timer = setTimeout(() => { held = true; setHolding(false); act.current.onHeld(); }, 1000);
    const stop = () => setHolding(false);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => { quiet(); clearTimeout(timer); if (!held) act.current.onHolding(false); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); window.removeEventListener('blur', stop); };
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

function Switch({ channel, label }: { channel: 'music' | 'sound'; label: string }) {
  const isOn = useChannel(channel);
  return <button className="switch" role="switch" aria-checked={isOn} onClick={() => setChannel(channel, !isOn)}>{label}<i /></button>;
}
/** Language, sound and what to know about the account, behind the gear on the player's own page. */
function Settings({ state }: { state: State }) {
  const box = useRef<HTMLDialogElement>(null);
  const language = say('zh', 'en');
  return (
    <>
      <button className="gear" aria-label={say('设置', 'Settings')} onClick={() => openBox(box.current)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2" /><circle cx="12" cy="12" r="6.5" /></svg>
      </button>
      {/* A tap on the dimmed page around it closes it. */}
      <dialog tabIndex={-1} ref={box} className="settings" aria-label={say('设置', 'Settings')} onClick={(event) => { if (event.target === box.current) box.current.close(); }}>
        <div>
          <h2>{say('设置', 'Settings')}</h2>
          <p className="soft">语言 / Language</p>
          <div className="seg"><button aria-pressed={language === 'zh'} onClick={() => setLang('zh')}>中文</button><button aria-pressed={language === 'en'} onClick={() => setLang('en')}>English</button></div>
          {([['music', say('背景音乐', 'Music')], ['sound', say('音效', 'Sound effects')]] as const).map(([channel, label]) => <Switch key={channel} {...{ channel, label }} />)}
          <p className="soft">{say('账号', 'Account')}</p>
          <AccountLines state={state} />
          <button className="main" onClick={() => box.current?.close()}>{say('关闭', 'Close')}</button>
        </div>
      </dialog>
    </>
  );
}

const Corner = ({ cash, children }: { cash?: number; children?: ReactNode }) => <span className="corner">{cash !== undefined && <b className="number">{money(cash)}</b>}{children}</span>;
const Choice = <T extends string>({ options, chosen, onPick, disabled, label }: { options: readonly (readonly [T, string])[]; chosen: T; onPick: (next: T) => void; disabled?: boolean; label?: string }) => (
  <div className="seg" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} aria-pressed={id === chosen} disabled={disabled} onClick={() => onPick(id)}>{text}</button>)}</div>
);

const depthIn = (state: State, planet: PlanetId) => depthAt(state.season.depth, state.season, planet);
/** At the time the prices are from, so that the two fit. */
const wantIn = (state: State, planet: PlanetId, good: GoodId) => wantOf(state.news, planet, good, state.now);
/** What a planet trades of these goods; the rest stays aboard. Only the station sells crates, so only there can some of the cargo be fresh out of one. */
export const wantedAt = (state: State, planet: PlanetId, items: Item[]) => (isStation(planet) ? sellable(items) : items).filter(({ good }) => goodsAt(state.season, planet).includes(good));
const freshOf = (items: Item[]) => items.flatMap(({ good, fresh }) => (fresh ? [{ good, qty: fresh.qty }] : []));
const openRushes = (state: State, at: number) => state.rushes.filter((rush) => rush.endAt > at);
/** These goods sold at a planet's prices now; to its rush orders first, if `rushes` are given. */
const craftOf = (state: State) => state.ships[0].craft;
const saleAt = (state: State, planet: PlanetId, items: Item[], rushes: Rush[] = []) =>
  sellAll(wantedAt(state, planet, items), (good) => state.prices[planet][good], depthIn(state, planet), state.funds[planet], rushes.filter((rush) => rush.planet === planet), feeFor(planet, craftOf(state)), (good) => wantIn(state, planet, good));
/** Things to know, one to a line. */
const Foot = ({ lines }: { lines: string[] }) => <ul className="foot">{lines.map((line) => <li key={line}>{line}</li>)}</ul>;
const percent = (share: number) => `${Math.round(share * 100)}%`;
/** What is on or announced, the first to start first. */
const eventsOf = (state: State, now: number) => state.news.filter((item) => item.endAt > now).sort((one, other) => one.startAt - other.startAt);
/** "7.5 折" when the planet it is docked at has a purse so low that it pays less than the price. */
const discount = (state: State, planet: PlanetId) => {
  const pays = paysAt(state.funds[planet]);
  return pays < 0.995 ? say(`国库紧张，收购价打 ${(pays * 10).toFixed(1)} 折`, `Low treasury: pays ${percent(pays)} of the price`) : '';
};

const worthAt = (state: State, planet: PlanetId, goods: Haul) => goods.reduce((sum, { good, qty }) => sum + state.prices[planet][good] * qty, 0);
type Happening = { craft: Craft; text: string; value?: number };
/** What happened on the way, or came of it, each under the emblem of whoever did it. */
const Log = ({ events }: { events: Happening[] }) => (
  <ul className="log">{events.map(({ craft, text, value }, i) => <li key={i}><EmblemIcon craft={craft} size={26} /><b>{text}</b>{value !== undefined && <b className="number">{signed(value)}</b>}</li>)}</ul>
);
type Taken = Extract<Note, { goods: Haul }>;
const isTaken = (note: Note): note is Taken => 'goods' in note;
/** Robberies and searches with what the goods are worth at a planet now. */
const takenEvents = (state: State, planet: PlanetId, notes: Note[]): Happening[] => notes.filter(isTaken).map((note) => {
  const worth = worthAt(state, planet, note.goods);
  return { craft: note.kind === 'raided' ? 'freighter' : note.kind === 'seized' ? 'smuggler' : 'pirate', text: noteText(note), value: note.kind === 'raided' ? worth : -worth };
});

/** One line at a time out of several; it rolls on to the next by itself, or under a thumb. */
function Rolling({ kind, label, every, children }: { kind: string; label: string; every: number; children: ReactNode[] }) {
  const box = useRef<HTMLDivElement>(null);
  const touchedAt = useRef(0);
  const count = children.length;
  useEffect(() => {
    if (count < 2) return;
    const timer = setInterval(() => {
      const list = box.current;
      // Whoever is reading or about to tap isn't hurried along.
      if (!list || Date.now() - touchedAt.current < 6000 || list.contains(document.activeElement)) return;
      const next = (Math.round(list.scrollTop / list.clientHeight) + 1) % count;
      list.scrollTo({ top: next * list.clientHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, every);
    return () => clearInterval(timer);
  }, [count, every]);
  const touch = () => { touchedAt.current = Date.now(); };
  return <div className={`rolling ${kind}`} ref={box} role="group" onPointerDown={touch} onTouchMove={touch} onWheel={touch} aria-label={label}>{children}</div>;
}
function Rushes({ state, now, onPlanet }: { state: State; now: number; onPlanet: (id: PlanetId) => void }) {
  const rushes = openRushes(state, now);
  if (!rushes.length) return null;
  const [ship] = state.ships;
  // How long it is from here, while that can still be acted on.
  const flightTo = (to: PlanetId) => (ship.flight || to === ship.planet ? '' : say('，飞去 ', ', a flight of ') + duration(flightHours(planetOf(state.season, ship.planet), planetOf(state.season, to), ship.craft) * HOUR));
  return (
    <Rolling kind="rushes" label={say('悬赏，先到先得', 'Bounties, first come, first served')} every={3500}>
      {rushes.map((rush, i) => { const [what, terms] = rushShort(rush, state.season); return <button key={rush.id} onClick={() => onPlanet(rush.planet)}><em className="flash">{say('悬赏', 'Bounty')}{rushes.length > 1 && ` ${i + 1}/${rushes.length}`}</em><span><b>{what}</b><small>{terms}{flightTo(rush.planet)}</small></span><b className="number">{money(rush.price)}</b></button>; })}
    </Rolling>
  );
}
const isOpen = (state: State, id: PlanetId) => state.season.planets.some((planet) => planet.id === id);
/** Hints and asides for each of the four tabs. Every line has to be true, and to fit a phone's width. */
const TIPS: Record<'map' | 'market' | 'rank' | 'me', (state: State, ship: ShipView, now: number) => string[]> = {
  map: (state) => [
    say('远处的差价通常更大，寂寞也是', 'Fly farther: wider gaps, more solitude'),
    say('骷髅画在哪条航线，海盗船就在哪条飞', 'A skull on a lane: pirate ships are flying it'),
    say('海盗不抢普通船，先起飞的先被抢', 'Pirates skip starter ships. First to leave, first robbed'),
    say('悬赏先到先得，后到的只能按市价哭', 'Bounties: first come, first paid'),
    say('备战和庆典提前一小时知道，别的说来就来', 'War prep and festivals are known an hour ahead'),
    say('哪里备战，哪里就缺武器，生意人都懂', 'War prep means they need arms. Just saying'),
    say('哪里停战，武器就别往哪运，会亏的', 'A truce? Take your arms somewhere else'),
    say('刚有大批到货的地方，再运过去可能会亏', 'After a big delivery, more of it may lose money'),
    say('全员罢工的地方，货会越来越贵', 'On strike: its goods get dearer by the hour'),
    say('情报马上就知道，别处的价格是旧的', 'Intel is instant. Prices elsewhere are old'),
    say('船在飞，你可以去睡觉，它不会想你', 'Go to sleep. Your ship flies itself'),
    // Only of planets that are open this season.
    ...(isOpen(state, 'moon') ? [say('帝国要塞有驻军，附近最太平', 'The Imperial fleet keeps its own space safe')] : []),
    ...(isOpen(state, 'rust') ? [say('飞船坟场最乱，坏人也爱捡破烂', 'The ship graveyard is the roughest corner')] : []),
    say('抢你的那艘海盗船，可能就在榜上', 'The pirate that robbed you may be on the ranks'),
    say('空间站什么都收，就是手续费不讲感情', 'The station buys everything, for a fee'),
    say('海关没收的货，装进盲盒在空间站卖', 'What customs takes is sold in mystery crates at the station'),
  ],
  market: () => [
    say('别处的价格是旧消息，越远越旧', 'Prices elsewhere are old news. Farther means older'),
    say('标「生产」的通常便宜，标「需求」的通常贵', 'Made here: usually cheap. Needed: usually dear'),
    say('看看走势图，现在算便宜还是算贵', 'Check the chart: is it cheap right now?'),
    say('低买高卖，说起来就四个字', 'Buy low, sell high. How hard can it be?'),
    say(`每颗星球产 ${HOMES.each} 种货，收 ${MARKET.goods - HOMES.each} 种货`, `A planet makes ${HOMES.each} goods and needs ${MARKET.goods - HOMES.each} more`),
    say('好久没人送的货，价格会一路往上爬', 'What nobody delivers keeps getting dearer'),
    say('一次买得越多越贵，星球也懂坐地起价', 'The more you buy at once, the more it costs'),
    say('一口气卖太多，价格会当场躺平', 'Sell too much and the price lies down'),
    say('小星球脾气大，一船货就能让它涨跌', 'Small planets overreact to a single shipload'),
    say('有人送货就兴旺，没人理就萧条', 'Planets thrive on deliveries, sulk without'),
    say('国库见底会压价，它是真的没钱了', 'A broke planet pays less. It is not a trick'),
    say('装错货不用清空，点别的「装满」直接换', 'Wrong cargo? Tap Fill on another good to swap'),
    say('左右滑一滑，看别的星球的旧价格和走势', 'Swipe sideways: old prices on other planets'),
    say('点一下星球名，看它有多大、治安好不好', 'Tap the planet name: its size and safety'),
    say('船上的货标着每箱买价，和这里比一比', 'Compare what you paid per box with the price here'),
    say('盲盒里是什么，海关也不知道', 'What is in a mystery crate? Even customs has no idea'),
    say('原料缺了，成品过一阵就会涨价', 'Short of inputs now, dearer products later'),
    say('产量暴增的地方，货会越等越便宜', 'During a boom, goods get cheaper by the hour'),
    say('治安分越低，来往的航线越容易被抢', 'Low safety means more robberies on its lanes'),
    say('没好货就空船走，飞行成本照付', 'Nothing good? Fly empty, at the usual flight cost'),
    say('奢侈品税最高，享受总是要付钱的', 'Luxuries are taxed the most, naturally'),
    say('废船零件：别人的垃圾，你的房贷', "Scrap: one ship's junk, your mortgage"),
  ],
  rank: () => [
    say('按赛季利润排名，卖出去才算数', 'Ranked by profit: only sold cargo counts'),
    say('升级花的钱不影响排名，放心花', "Upgrades don't lower your rank. Go on"),
    say('赛季结束还没卖的货，只剩纪念意义', 'Cargo unsold at the season end is a souvenir'),
    say('下赛季的空间站会用冠军的船名', "The champion's ship names the next station"),
    say('前三名下赛季带着金银铜背景飞', 'The top three get gold, silver and bronze next'),
    say(`第一名也是从 ${money(START_CASH)} 开始的`, `First place started with ${money(START_CASH)} too`),
    say('每个赛季都从头来，输赢都不过夜', 'Every season starts over, for everyone'),
    say('盯着榜单看，名次不会自己涨', "Staring at the ranks doesn't move them"),
    say('排在你前面的人，此刻可能正在被抢', 'Your rival may be getting robbed now'),
  ],
  me: (state, ship, now) => [
    say('飞行成本和耗电只看航程，什么船都一样', 'Flight cost and battery go by distance only'),
    say(`充满电能飞 ${BATTERY.hours} 小时，停港自动充`, `A full battery flies ${BATTERY.hours} hours. Port recharges it`),
    say('飞船也要充电，别问为什么不用太阳能', 'Ships need charging too. Do not ask why'),
    say('货船装得最多，被抢一次也丢得最多', 'Freighters carry the most, and lose the most'),
    say('走私船不交税，海关对此很有意见', 'Smugglers pay no tax. Customs has opinions'),
    say('海盗船可以空着出门，满载回来', 'Pirates may leave empty and come back full'),
    say(`海盗船买货只能装${PIRATE_BUYS === 0.5 ? '一半' : percent(PIRATE_BUYS)}，剩下的靠抢`, `Pirates fill ${percent(PIRATE_BUYS)} by buying, the rest by robbing`),
    say(`没钱进货？空船停港时能借 ${money(LOAN.amount)}，没利息`, `Broke? Dock empty and borrow ${money(LOAN.amount)}, no interest`),
    say('想换方向，先退回普通船，再重新选', 'To change kinds, reset the ship and choose again'),
    say('换外形不会飞得更快，但心情会', "A new look isn't faster. It only feels so"),
    say('给船起个好名字，上榜时才好看', 'Name your ship well: the ranks will show it'),
    say(`${duration(state.season.endsAt - now)}后新赛季，钱、船和货重新开始`, `New season in ${duration(state.season.endsAt - now)}: all starts over`),
  ],
};
/** What to know while the ship is flying; said before any tip. */
const IN_FLIGHT: Partial<Record<keyof typeof TIPS, (ship: ShipView) => string>> = {
  map: (ship) => ship.craft === 'pirate' ? say('抢没抢到，到港才知道', 'You learn what you robbed on landing') : ship.cargo && !isPrey(ship.craft) ? say('普通船不会被抢，安心等到港', 'Nobody robs a starter ship. Sit back') : ship.cargo ? say('路上有没有被抢，到港才知道', 'You learn on landing whether you were robbed') : say('空船飞着，到了就能买货', 'Flying empty: buy once you land'),
  market: () => say('离哪颗星球越近，那里的价格就越新', 'The nearer a planet, the fresher its prices'),
  me: () => say('船在路上，到港后才能升级', 'Upgrades wait until your ship lands'),
};
/** One tip at a time along the top of a tab, in another order on every visit. */
export function Tips({ tab, state, ship, now }: { tab: keyof typeof TIPS; state: State; ship: ShipView; now: number }) {
  const tips = TIPS[tab](state, ship, now);
  const flying = ship.flight && IN_FLIGHT[tab]?.(ship);
  const [order] = useState(() => tips.map((_, i) => ({ i, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ i }) => i));
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTurn((last) => last + 1), 5000);
    return () => clearInterval(timer);
  }, []);
  const lines = [...(flying ? [flying] : []), ...order.map((i) => tips[i])];
  return (
    <div className="tips">
      <span className="lamp"><svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5A7.6 7.6 0 0 0 7.6 15.3V18H16.4V15.3A7.6 7.6 0 0 0 12 1.5ZM8.2 19.6H15.8V21L14 22.8H10L8.2 21Z" fill="currentColor" /></svg></span>
      <span className="tip" key={turn}>{lines[turn % lines.length]}</span>
    </div>
  );
}

/** How much news there is, in the corner of the star map; a tap opens all of it, what is on first, then what is to come. */
function Headlines({ state, now, onPlanet }: { state: State; now: number; onPlanet: (id: PlanetId) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const events = eventsOf(state, now);
  return (
    <>
      <button className="headlines" onClick={() => openBox(box.current)}>{say('情报', 'Intel')}{events.length > 0 && <em className="number">{events.length}</em>}</button>
      {/* A tap on the dimmed page around it closes it. */}
      <dialog tabIndex={-1} ref={box} className="settings news" aria-label={say('情报', 'Intel')} onClick={(event) => { if (event.target === box.current) box.current.close(); }}>
        <div>
          <h2>{say('星际情报', 'Star intel')}</h2>
          <ul>{events.map((item) => (
            <li key={`${item.planet} ${item.kind}`}><button onClick={() => { box.current?.close(); onPlanet(item.planet); }}>
              <EventIcon kind={item.kind} on={item.startAt <= now} size={32} />
              <span><b>{newsTitle(item, state.season)}</b><small>{newsEffect(item)}{say('，', ', ')}{newsTime(item, now)}</small></span>
            </button></li>
          ))}</ul>
          {!events.length && <p className="soft">{say('现在各地都很太平', 'All quiet everywhere')}</p>}
          <button className="main" onClick={() => box.current?.close()}>{say('关闭', 'Close')}</button>
        </div>
      </dialog>
    </>
  );
}

/** What is aboard, good by good, and how full that makes the hold. */
const Aboard = ({ ship, items }: { ship: ShipView; items: Item[] }) => (
  <ul className="aboard" aria-label={say('船上的货', 'Aboard')}>
    {items.map((item, i) => { const each = paidEach(item); return <li key={i}><GoodIcon good={item.good} plain size={22} />{goodName(item.good)}<b className="number">×{item.qty}</b>{each !== null && <small>{say(`每箱 ${money(each)}`, `${money(each)} each`)}</small>}</li>; })}
    <li className="room">{say(`${slotsOf(items)}/${slotsIn(ship)} 格`, `${slotsOf(items)}/${slotsIn(ship)} slots`)}</li>
  </ul>
);

export function MapScreen({ state, ship, now, busy, run, onPlanet, onReveal }: {
  state: State; ship: ShipView; now: number; busy: boolean; run: Run; onPlanet: (id: PlanetId | null) => void; onReveal: () => void;
}) {
  const { cargo, flight } = ship;
  const here = nameOf(planetOf(state.season, ship.planet).name);
  // Heard only when it happens on screen. Whether pirates came by is known from this moment.
  const flying = useRef(!!flight);
  const robbed = ship.notes.some((note) => note.kind === 'plundered');
  useEffect(() => {
    if (flying.current && !flight) play(robbed ? 'alarm' : 'land');
    flying.current = !!flight;
  }, [flight, robbed]);

  let sheet: ReactNode;
  if (flight) {
    const left = Math.max(0, flight.arriveAt - now);
    const done = Math.min(100, ((now - flight.departAt) / (flight.arriveAt - flight.departAt)) * 100);
    const items = cargo?.items ?? [];
    // What it will bring is for the landing to tell.
    const paid = money(costOfAll(items));
    // Of what the ship has met so far; whoever sets out on the lane later adds to it.
    const risks = [
      ...(flight.odds === null ? [] : ship.craft === 'pirate' ? [say(`抢到货的概率 ${percent(flight.odds)}`, `Odds of a robbery ${percent(flight.odds)}`)] : items.length && !isPrey(ship.craft) ? [say('普通船不会被抢', 'Starter ships are never robbed')] : items.length ? [say(`被抢的概率 ${percent(flight.odds)}`, `Odds of being robbed ${percent(flight.odds)}`)] : []),
      ...(ship.craft === 'smuggler' && items.length ? [say(`到港被海关查 ${percent(searchChance(ship.planet, ship.craft))}`, `customs ${percent(searchChance(ship.planet, ship.craft))}`)] : []),
    ];
    sheet = (
      <>
        <div className="flying" style={{ '--letters': paid.length } as CSSProperties}>
          <span>{items.length ? say('这批货的成本', 'What the cargo cost') : ship.craft === 'pirate' ? say('空船巡航中，抢到', 'On the prowl, taken') : say('空船航行中', 'Flying empty')}</span><span>{say(`${clock(flight.arriveAt)} 到${here}`, `${here} at ${clock(flight.arriveAt)}`)}</span>
          <b className="number gain">{items.length ? paid : ship.craft === 'pirate' ? '?' : say(`${slotsIn(ship)} 格空着`, `${slotsIn(ship)} free`)}</b><b className="number">{left ? duration(left) : say('进港中', 'Docking')}</b>
        </div>
        <div className="bar" role="progressbar" aria-label={say('航程', 'Trip')} aria-valuenow={Math.round(done)}><i className="flow" style={{ width: `${done}%` }} /></div>
        {items.length > 0 && <Aboard {...{ ship, items }} />}
        {risks.length > 0 && <p className="soft">{risks.join(say('，', ', '))}</p>}
        {/* Nothing to sell, unless it is out robbing. */}
        {(items.length > 0 || ship.craft === 'pirate') &&
          <button className="switch" role="switch" aria-checked={ship.autoSell === 'now'} disabled={busy} onClick={() => void run('auto', { ship: ship.id, mode: ship.autoSell === 'now' ? 'ask' : 'now' })}><span>{say('到港自动卖', 'Sell on landing')}<small>{ship.autoSell === 'now' ? say('全卖掉，亏了也卖', 'All of it, even at a loss') : say('货留着，等你回来卖', 'It waits for you')}</small></span><i /></button>}
      </>
    );
  } else if (cargo && !wantedAt(state, ship.planet, cargo.items).length) {
    sheet = <><div><h2>{say(`停在${here}`, `Docked at ${here}`)}</h2><p>{freshOf(cargo.items).length ? say('刚开出来的货要运到别处卖。还能再加点货', 'What came out of the crate has to be sold elsewhere. There may be room for more') : say('船上的货这里不收。加点货，再运去收的星球', 'Nobody here buys what is aboard. Add cargo and fly to a planet that does')}</p></div><Aboard ship={ship} items={cargo.items} /><button className="main" onClick={() => onPlanet(null)}>{say('看市场', 'Open the market')}</button></>;
  } else if (cargo) {
    sheet = <><div><h2>{say(`到${here}了`, `Landed on ${here}`)}</h2><p>{say('货等你卸，看看赚了没有', 'Ready to unload. See how you did')}</p></div><Aboard ship={ship} items={cargo.items} /><button className="main" onClick={onReveal}>{say('卸货', 'Unload')}</button></>;
  } else {
    const sale = ship.lastSale;
    const broke = state.me.canBorrow;
    sheet = (
      <>
        <div>
          <h2>{say(`停在${here}`, `Docked at ${here}`)}</h2>
          <p><b>{broke ? say(`只剩 ${money(state.me.cash)}，不够进货`, `Only ${money(state.me.cash)} left, not enough for cargo`) : sale ? say('上一趟的结果', 'Your last trip') : say(`货舱空着，${slotsIn(ship)} 格都能装`, `Hold is empty, ${slotsIn(ship)} slots free`)}</b></p>
        </div>
        {sale && <Log events={[...(sale.auto ? takenEvents(state, ship.planet, sale.notes).slice(-2) : []), { craft: 'freighter', text: say(`${sale.auto ? '自动卖出' : '卖出'} ${load(sale.items)}`, `${sale.auto ? 'Auto-sold' : 'Sold'} ${load(sale.items)}`), value: sale.profit }]} />}
        {sale?.auto && sale.notes.filter((note) => !isTaken(note)).map((note, i) => <p key={i} className="soft">{noteText(note)}</p>)}
        {broke ? <>
          <div className="pair"><button className="main second" onClick={() => onPlanet(null)}>{say('看市场', 'Market')}</button><button className="main" disabled={busy} onClick={() => void run('loan')}>{say(`借 ${money(LOAN.amount)}`, `Borrow ${money(LOAN.amount)}`)}</button></div>
          <p className="soft center">{say('不收利息，以后每次卖货自动还一点', 'No interest: part of each sale repays it')}</p>
        </> : <button className="main" onClick={() => onPlanet(null)}>{say('看市场', 'Open the market')}</button>}
      </>
    );
  }
  return (
    <>
      <header className="sky">
        <small className="place">{say(`星际跑商 · 第 ${state.season.id} 赛季 · 还剩 ${duration(Math.max(0, state.season.endsAt - now))}`, `Star Trade · Season ${state.season.id} · ${duration(Math.max(0, state.season.endsAt - now))} left`)}</small>
        <Headlines {...{ state, now, onPlanet }} />
      </header>
      {state.season.endsAt - now < 24 * HOUR && <p className="ending">{say(`本赛季 ${clock(state.season.endsAt)} 截止，到时没卖掉的货不算`, `The season ends at ${clock(state.season.endsAt)}. Unsold cargo won't count`)}</p>}
      <Rushes {...{ state, now, onPlanet }} />
      <div className="map">
        <StarMap {...{ state, now }} onPlanet={onPlanet} />
      </div>
      <p className="lanes"><span><EmblemIcon craft="pirate" size={18} />{say('航线上的海盗船', 'Pirates on a lane')}</span><span className="busyness">{say('船少', 'Few ships')}<i /><i /><i />{say('船多', 'Many')}</span></p>
      <section className="sheet slim">{sheet}</section>
    </>
  );
}

const boxes = (count: number) => say(`${amount(count)} 箱`, `${amount(count)} ${Math.round(count) === 1 ? 'box' : 'boxes'}`);
/** The stock of a good and where it's heading, boxes a minute. */
function StockLine({ state, planet, good, now }: { state: State; planet: PlanetId; good: GoodId; now: number }) {
  const { coef, goods } = state.season;
  const depth = depthIn(state, planet);
  const usual = coef[planet][good];
  const { make, inputs, work, wants } = state.flows[planet][good];
  // Against the usual: more while much is made of it here, less while little is.
  const taken = work / wants / useAt(state.season, planet, good);
  const stock = stockOf(good, state.prices[planet][good], depth * wantIn(state, planet, good));
  const makes = perMinute(good, depth) * usualMake(usual) * make;
  // What is really used goes with the stock: plenty is used freely, a little is stretched.
  const uses = (perMinute(good, depth) * usualNeed(usual) * work * stock) / standardStock(good, depth);
  const change = makes - uses;
  const recipe = (isStation(planet) ? [] : RECIPES[good] ?? []).filter((input) => goods.includes(input));
  // The one it is shortest of, against what the planet usually has, holds the output back.
  const plenty = (input: GoodId) => levelOf(input, state.prices[planet][input]) * wantIn(state, planet, input) * coef[planet][input];
  const scarcest = recipe.reduce((least, input) => (plenty(input) < plenty(least) ? input : least), recipe[0]);
  const madeInto = isStation(planet) ? [] : usedFor(good, goods);
  const madeHere = madeInto.filter((each) => isHome(state.season, planet, each));
  const listed = (names: GoodId[]) => names.map(goodName).join(say('、', ' + '));
  const facts: [string, ReactNode][] = [
    [say('库存', 'In stock'), <>{amount(stock)}{change > 0.15 ? ' ↑' : change < -0.15 ? ' ↓' : ''}</>], [say('税率', 'Tax'), percent(taxOf(good, planet))],
    [isStation(planet) ? say('每分钟运来', 'Arrives per min') : say('每分钟生产', 'Made per min'), makes.toFixed(1)], [isStation(planet) ? say('每分钟运走', 'Leaves per min') : say('每分钟消耗', 'Used per min'), uses.toFixed(1)],
    [say('每箱占', 'Per box'), say(`${GOODS[good].size} 格`, `${GOODS[good].size} ${GOODS[good].size === 1 ? 'slot' : 'slots'}`)],
  ];
  return (
    <>
      <dl className="facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {recipe.length > 0 && <p className="soft">{say(`原料：${listed(recipe)}`, `Made from ${listed(recipe)}`)}{!isHome(state.season, planet, good) ? '' : inputs <= 0.92
        ? say(`。这里缺${goodName(scarcest)}，产量 −${percent(1 - inputs)}`, `. Short of ${goodName(scarcest)} here: output −${percent(1 - inputs)}`)
        : inputs >= 1.08 && say(`。这里原料充足，产量 +${percent(inputs - 1)}`, `. Plenty here: output +${percent(inputs - 1)}`)}</p>}
      {madeInto.length > 0 && <p className="soft">{say(`用来造：${listed(madeInto)}`, `Goes into ${madeInto.map(goodName).join(', ')}`)}{madeHere.length > 0 && Math.abs(taken - 1) >= 0.08 && (taken > 1
        ? say(`。这里在赶造${madeHere.map(goodName).join('、')}，消耗 +${percent(taken - 1)}`, `. Much is made of it here: use +${percent(taken - 1)}`)
        : say(`。这里${madeHere.map(goodName).join('、')}造得少，消耗 −${percent(1 - taken)}`, `. Little is made of it here: use −${percent(1 - taken)}`))}</p>}
    </>
  );
}

/** Money to shop with: the next flight's cost is kept back, so that no ship is stranded. */
/** Keeps back enough to fly anywhere, so that no planet is out of reach after buying. */
const toSpend = (state: State, ship: ShipView) => {
  const from = planetOf(state.season, ship.planet);
  return Math.max(0, state.me.cash - flightCost(Math.max(...state.season.planets.map((planet) => travelHours(from, planet)))));
};
function fit(state: State, ship: ShipView, order: Order): Item[] {
  let room = buySlots(ship) - slotsOf(ship.cargo?.items ?? []);
  let cash = toSpend(state, ship);
  return order.filter(({ good }) => goodsAt(state.season, ship.planet).includes(good)).flatMap(({ good, qty }) => {
    const price = state.prices[ship.planet][good];
    const fits = Math.min(qty, maxQty(good, price, cash, room, depthIn(state, ship.planet), wantIn(state, ship.planet, good)));
    if (fits < 1) return [];
    const cost = costOf(good, price, fits, depthIn(state, ship.planet), wantIn(state, ship.planet, good));
    room -= fits * GOODS[good].size;
    cash -= cost;
    return [{ good, qty: fits, cost }];
  });
}
const costOfAll = (items: Item[]) => items.reduce((sum, { cost }) => sum + cost, 0);
/** What each box left was bought for, to hold against a price: flights are a cost of the trip and stay out. Null for what was robbed. */
const paidEach = ({ qty, cost, flown = 0 }: Item) => (cost - flown >= 0.5 ? (cost - flown) / qty : null);
const paidText = (item: Item) => { const each = paidEach(item); return each === null ? say('没花钱', 'cost nothing') : say(`每箱 ${money(each)} 买的`, `bought at ${money(each)} each`); };

const WEALTH_TEXT = { rich: () => say('兴旺', 'thriving'), steady: () => say('平稳', 'steady'), poor: () => say('萧条', 'struggling') };

/** What a planet makes and needs, which everyone knows; not what it pays. */
function KnownFor({ state, planet }: { state: State; planet: PlanetId }) {
  const known = knownFor(state.season, planet);
  const list = (names: GoodId[]) => names.map(goodName).join(say('、', ', '));
  return (
    <dl>
      {known.makes.length > 0 && <><dt>{say('生产', 'Makes')}</dt><dd>{list(known.makes)}</dd></>}
      {known.lacks.length > 0 && <><dt>{say('需求', 'Needs')}</dt><dd>{list(known.lacks)}</dd></>}
      {feeAt(planet) > 0 && <><dt>{say('手续费', 'Fee')}</dt><dd>{say(`卖出另收 ${percent(feeAt(planet))}`, `${percent(feeAt(planet))} more on every sale`)}</dd></>}
    </dl>
  );
}
const sizeText = (size: number) => (sizeName(size) === 'big' ? say('大星球，价格稳', 'Big planet, steady prices') : sizeName(size) === 'small' ? say('小星球，价格一碰就动', 'Small planet, prices move easily') : say('中等星球', 'Medium planet'));

/** The top of a planet's page; a tap unfolds its figures. */
function PlanetHead({ state, planet, params, unfolded, onUnfold }: { state: State; planet: PlanetId; params: [string, ReactNode][]; unfolded: boolean; onUnfold: () => void }) {
  const { name, size, namedBy } = planetOf(state.season, planet);
  const pirates = state.pirates[planet];
  return (
    <>
      <header className="planet-head">
        <svg viewBox="-54 -54 108 108" className="big-planet" aria-hidden="true"><PlanetArt id={planet} /></svg>
        <Corner cash={state.me.cash} />
        <h1>{nameOf(name)}</h1>
        <p><span>{isStation(planet) ? namedBy ? say(`空间站，用的是上赛季冠军的船名`, `The station, named after champion ${shipName(namedBy)}`) : say('什么都能买卖，价格居中', 'Trades everything at middling prices') : sizeText(size)}</span>{pirates > 0 && <em className="pirate">{say(`${pirates} 艘海盗船在附近`, `${pirates} pirate ${pirates === 1 ? 'ship' : 'ships'} nearby`)}</em>}</p>
        <KnownFor {...{ state, planet }} />
        <button className="unfold" aria-expanded={unfolded} aria-label={say(`${name}的参数`, `Figures for ${nameOf(name)}`)} onClick={onUnfold} />
      </header>
      {unfolded && <dl className="params">{params.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    </>
  );
}
/** The events and bounties at a planet. */
function Happenings({ state, planet, now, onGood }: { state: State; planet: PlanetId; now: number; /** Opens a good's card, where there is one to open. */ onGood?: (good: GoodId) => void }) {
  const line = (key: string | number, good: GoodId, icon: ReactNode, title: string, text: string) => {
    const inside = <>{icon}<span><b>{title}</b><small>{text}</small></span></>;
    return onGood ? <button key={key} className="happening" onClick={() => onGood(good)}>{inside}</button> : <div key={key} className="happening">{inside}</div>;
  };
  return (
    <>
      {eventsOf(state, now).filter((event) => event.planet === planet).map((event) => line(event.kind, event.goods[0], <EventIcon kind={event.kind} on={event.startAt <= now} size={32} />, newsTitle(event, state.season), newsEffect(event) + say('，', ', ') + newsTime(event, now)))}
      {openRushes(state, now).filter((rush) => rush.planet === planet).map((rush) => line(rush.id, rush.good, <GoodIcon good={rush.good} plain size={32} />, say(`悬赏：${rushTitle(rush)}`, `Bounty: ${rushTitle(rush)}`), rushTerms(rush) + say('，先到先得', '. First come, first served')))}
    </>
  );
}
/** What customs has taken, for sale at the station. `onBuy` where the ship is docked there. */
function Crates({ state, ship, busy, onBuy }: { state: State; ship: ShipView; busy?: boolean; onBuy?: () => void }) {
  const { crates, me } = state;
  const aboard = ship.cargo?.items ?? [];
  const opened = freshOf(aboard);
  // Why not, before anybody has to press it to find out; the server says the same.
  const missing = !crates ? '' : slotsOf(aboard) + CRATE.slots > slotsIn(ship) ? say(`货舱要先空出 ${CRATE.slots} 格`, `Needs ${CRATE.slots} free slots`)
    : slotsOf(aboard) + CRATE.slots > buySlots(ship) ? say(`海盗船最多买 ${buySlots(ship)} 格，装不下了`, `A pirate ship buys up to ${buySlots(ship)} slots: no room`)
      : me.cash < CRATE.price ? say('现金不够', 'Not enough cash') : '';
  return (
    <div className="happening">
      <CrateIcon />
      <span>
        <b>{say('盲盒', 'Mystery crates')} {money(CRATE.price)}</b>
        <small>{crates ? say(`海关没收的货，还剩 ${crates} 个`, `Taken by customs, ${crates} left`) : say('卖完了，等海关没收', 'None left until customs takes more')}</small>
        {opened.length > 0 && <small><b>{say(`开出 ${load(opened)}，要运到别处卖`, `You got ${load(opened)}: sell it elsewhere`)}</b></small>}
        {onBuy && missing && <small>{missing}</small>}
      </span>
      {onBuy && <button className="quiet" disabled={busy || !crates || !!missing} onClick={onBuy}>{say('买一个', 'Buy one')}</button>}
    </div>
  );
}
/** What it makes and what it needs, apart; the station has everything in one group without a name. */
const groupsAt = (state: State, planet: PlanetId): { title: string; goods: GoodId[] }[] => {
  const { makes, lacks } = knownFor(state.season, planet);
  return isStation(planet) ? [{ title: '', goods: goodsAt(state.season, planet) }] : [{ title: say('生产', 'Made here'), goods: makes }, { title: say('需求', 'Needed'), goods: lacks }];
};

type MarketProps = {
  state: State; ship: ShipView; now: number; asked: number; order: Order;
  /** The good the newcomer's guide is pointing at. */
  hint?: GoodId; onOrder: (order: Order) => void; onGo: () => void; busy: boolean; onCrate: () => void;
};
/** Every planet in a row along the top. Only the one the ship is docked at shows its prices now; the others show those of a flight ago. */
export function Market(props: MarketProps & { look: PlanetId | null; onLook: (id: PlanetId) => void }) {
  const { state, ship, now, look, onLook } = props;
  const planet = look ?? ship.planet;
  // The station leads the row: it trades everything and is there every season.
  const planets = [...state.season.planets].sort((a, b) => Number(isStation(b.id)) - Number(isStation(a.id)));
  // Whether the figures are unfolded; they stay so from one planet to the next.
  const [unfolded, setUnfolded] = useState(false);
  const onUnfold = () => setUnfolded(!unfolded);
  // The planet being looked at is kept in the middle of the row.
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const chosen = strip.current?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (chosen) strip.current!.scrollTo({ left: chosen.offsetLeft - (strip.current!.clientWidth - chosen.offsetWidth) / 2, behavior: 'smooth' });
  }, [planet]);
  const page = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swipeStart = (event: ReactTouchEvent) => {
    const { clientX: x, clientY: y } = event.touches[0];
    // Dragging along a chart reads its prices, and the screen's edges belong to the browser's own back gesture.
    const taken = event.touches.length > 1 || (event.target as Element).closest('.trend, .order') || x < 24 || x > window.innerWidth - 24;
    swipe.current = taken ? null : { x, y };
  };
  const swipeEnd = (event: ReactTouchEvent) => {
    const from = swipe.current;
    swipe.current = null;
    if (!from) return;
    const across = event.changedTouches[0].clientX - from.x;
    // Clearly sideways, so that scrolling down never changes the planet.
    if (Math.abs(across) < 50 || Math.abs(across) < 2 * Math.abs(event.changedTouches[0].clientY - from.y)) return;
    const next = planets[planets.findIndex((each) => each.id === planet) + (across < 0 ? 1 : -1)];
    if (!next) return;
    onLook(next.id);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) page.current?.animate([{ transform: `translateX(${across < 0 ? 40 : -40}px)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
  };
  return (
    <>
      <nav className="planets" ref={strip} aria-label={say('星球', 'Planets')}>
        {planets.map((each) => (
          <button key={each.id} aria-pressed={each.id === planet} onClick={() => { if (each.id === planet) onUnfold(); else onLook(each.id); }}>
            <PlanetIcon id={each.id} size={36} /><span>{nameOf(each.name)}</span>{each.id === ship.planet && <em>{ship.flight ? say('飞往', 'Going') : say('船在这', 'Ship')}</em>}
          </button>
        ))}
      </nav>
      <div className="market-page" ref={page} onTouchStart={swipeStart} onTouchEnd={swipeEnd} onTouchCancel={() => { swipe.current = null; }}>
        {!ship.flight && planet === ship.planet ? <PortMarket {...props} {...{ unfolded, onUnfold }} /> : <FarMarket key={planet} {...{ state, ship, planet, now, unfolded, onUnfold }} asked={props.asked} order={props.order} onBack={() => onLook(ship.planet)} />}
      </div>
    </>
  );
}
/** A planet the ship isn't docked at: what it makes, needs, what is going on there, and its prices as they were a flight ago. */
function FarMarket({ state, ship, planet, now, asked, order, unfolded, onUnfold, onBack }: { state: State; ship: ShipView; planet: PlanetId; now: number; asked: number; order: Order; unfolded: boolean; onUnfold: () => void; onBack: () => void }) {
  const { size } = planetOf(state.season, planet);
  const heard = state.heard[planet];
  const [open, setOpen] = useState<GoodId | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => { detail.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [open]);
  // Ends with the prices on the cards: nothing newer has reached the ship.
  const history = useHistory(planet, heard?.at ?? now, asked);
  const trend = (good: GoodId): Point[] => (history ? history.times.map((at, i) => ({ at, value: history.prices[good][i] })) : []);
  const old = heard ? say(`这是 ${duration(now - heard.at)}前的价格`, `Prices from ${duration(now - heard.at)} ago`) : say('赛季刚开始，那里的价格还没到', 'The season is young: no prices from here yet');
  const home = planetOf(state.season, ship.planet);
  const params: [string, ReactNode][] = [
    [say('体量', 'Size'), `× ${size.toFixed(2)}`],
    [say('治安', 'Safety'), `${safetyOf(planet)} / 100`],
    [say('产量下次变化', 'Output changes at'), clock(nextTurn(state.season.planets, planet, now))],
    [say('飞来的船', 'Ships inbound'), state.traffic.filter((flight) => flight.to === planet && flight.arriveAt > now).length + (ship.flight?.to === planet ? 1 : 0)],
  ];
  return (
    <div className="body">
      <PlanetHead {...{ state, planet, params, unfolded, onUnfold }} />
      <Happenings {...{ state, planet, now }} onGood={setOpen} />
      {isStation(planet) && <Crates {...{ state, ship }} />}
      {ship.flight ? <p className="notice"><b>{planet === ship.planet ? say(`还有 ${duration(Math.max(0, ship.flight.arriveAt - now))}到港。`, `Landing in ${duration(Math.max(0, ship.flight.arriveAt - now))}. `) : ''}{old}</b></p>
        : <p className="notice"><b>{say(`飞过去 ${duration(flightHours(home, planetOf(state.season, planet), ship.craft) * HOUR)}。`, `${duration(flightHours(home, planetOf(state.season, planet), ship.craft) * HOUR)} away. `)}{old}</b><button className="quiet" onClick={onBack}>{say('回去', 'Go back')}</button></p>}
      {groupsAt(state, planet).map(({ title, goods }) => <Fragment key={title}>{title && <h2 className="group">{title}</h2>}<div className="goods">
        {goods.map((good, i) => {
          const have = (ship.cargo?.items.find((each) => each.good === good)?.qty ?? 0) + (order.find((each) => each.good === good)?.qty ?? 0);
          const tag = have ? say(`船上 ${have} 箱`, `${have} aboard`) : '';
          const row = Math.floor(i / 2) * 2;
          return [
            <button key={good} className="good" style={{ order: row }} aria-expanded={open === good} onClick={() => setOpen(open === good ? null : good)}><b className="name">{goodName(good)}</b><span className="what"><small>{[KIND_TEXT[GOODS[good].kind](), tag].filter(Boolean).join(' · ')}</small><GoodIcon good={good} /></span><span className="cost number"><b>{heard ? money(heard.prices[good]) : '—'}</b></span></button>,
            open === good && (
              <div key={`${good} detail`} ref={detail} className="detail" style={{ order: row + 1 }}>
                {ship.cargo?.items.filter((item) => item.good === good).map((item) => <p key={item.good}><b>{say(`船上 ${item.qty} 箱，`, `${item.qty} aboard, `)}{paidText(item)}</b></p>)}
                {!heard ? <p className="soft">{old}</p> : history && (
                  <div className="trends">
                    <TrendChart name={say('价格', 'Price')} points={trend(good)} show={money} old />
                    <TrendChart name={say('库存', 'Stock')} points={history.times.map((at, k) => ({ at, value: history.stocks[good][k] }))} show={boxes} brief={amount} old />
                  </div>
                )}
                <dl className="facts">
                  <div><dt>{say('税率', 'Tax')}</dt><dd>{percent(taxOf(good, planet))}</dd></div>
                  <div><dt>{say('每箱占', 'Per box')}</dt><dd>{say(`${GOODS[good].size} 格`, `${GOODS[good].size} ${GOODS[good].size === 1 ? 'slot' : 'slots'}`)}</dd></div>
                </dl>
              </div>
            ),
          ];
        })}
      </div></Fragment>)}
    </div>
  );
}
function PortMarket({ state, ship, now, asked, order, hint, busy, unfolded, onUnfold, onOrder, onGo, onCrate }: MarketProps & { unfolded: boolean; onUnfold: () => void }) {
  const { planet } = ship;
  const depth = depthIn(state, planet);
  // One good at a time shows how many to take, its price chart, stock and tax.
  const [open, setOpen] = useState<GoodId | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => { detail.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [open]);
  const history = useHistory(planet, now, asked);
  /** The readings so far and the price right now. */
  const trend = (good: GoodId): Point[] => (history ? [...history.times.map((at, i) => ({ at, value: history.prices[good][i] })), { at: now, value: state.prices[planet][good] }] : []);
  const { size, wealth } = planetOf(state.season, planet);
  const low = discount(state, planet);
  const rushes = openRushes(state, now);
  const events = eventsOf(state, now).filter((event) => event.planet === planet);

  const aboard = ship.cargo?.items ?? [];
  const buying = fit(state, ship, order);
  const used = slotsOf(aboard) + slotsOf(buying);
  const slots = slotsIn(ship);
  const limit = buySlots(ship);
  const cash = toSpend(state, ship) - costOfAll(buying);
  const change = (good: GoodId, qty: number) => {
    const next = buying.map(({ good: each, qty: had }) => ({ good: each, qty: each === good ? qty : had })).filter((each) => each.qty > 0);
    onOrder(next.some((each) => each.good === good) || qty < 1 ? next : [...next, { good, qty }]);
  };
  const params: [string, ReactNode][] = [
    [say('体量', 'Size'), `× ${size.toFixed(2)}`],
    [say('繁荣度', 'Wealth'), wealth === undefined ? '—' : `${Math.round(wealth * 100)} ${WEALTH_TEXT[wealthName(wealth)]()}`],
    [say('治安', 'Safety'), `${safetyOf(planet)} / 100`],
    [say('国库', 'Treasury'), money(state.funds[planet] * purseOf(depth))],
    [say('平时国库', 'Usually'), money(purseOf(depth))],
    [say('收购价', 'Pays'), percent(paysAt(state.funds[planet]))],
    [say('产量下次变化', 'Output changes at'), clock(nextTurn(state.season.planets, planet, now))],
    [say('飞来的船', 'Ships inbound'), state.traffic.filter((flight) => flight.to === planet && flight.arriveAt > now).length],
  ];
  return (
    <>
      <div className="body">
        <PlanetHead {...{ state, planet, params, unfolded, onUnfold }} />
        <Happenings {...{ state, planet, now }} onGood={setOpen} />
        {/* Not before the first trip is done: the guide is about buying low and selling high. */}
        {isStation(planet) && state.me.tutorial !== 'new' && <Crates {...{ state, ship, busy }} onBuy={onCrate} />}
        {limit < slots && <p className="notice">{say(`海盗船买的货最多装到 ${limit} 格，剩下的只能装抢来的货`, `A pirate ship can buy up to ${limit} slots. The rest is for what it robs`)}</p>}
        {low && <p className="notice"><b>{low}</b></p>}
        {ship.lastSale && !order.length && <p className="notice">{say('上一趟卖出', 'Last sale:')} {load(ship.lastSale.items)}{say('，', ', ')}<b className={tone(ship.lastSale.profit)}>{signed(ship.lastSale.profit)}</b></p>}
        {groupsAt(state, planet).map(({ title, goods }) => <Fragment key={title}>{title && <h2 className="group">{title}</h2>}<div className="goods">
          {goods.map((good, i) => {
            const price = state.prices[planet][good];
            const chosen = buying.find((each) => each.good === good)?.qty ?? 0;
            const have = aboard.find((each) => each.good === good)?.qty ?? 0;
            // What could be had of this good if everything else in the order stays.
            const most = Math.max(chosen, maxQty(good, price, cash + (buying.find((each) => each.good === good)?.cost ?? 0), limit - used + chosen * GOODS[good].size, depth, wantIn(state, planet, good)));
            // Once another good fills the hold or takes all the money, or no more of this one fits, filling up puts the others back.
            const others = buying.filter((each) => each.good !== good);
            const filled = most <= chosen || others.some((each) => maxQty(each.good, state.prices[planet][each.good], cash + each.cost, limit - used + slotsOf([each]), depth, wantIn(state, planet, each.good)) <= each.qty);
            const alone = others.length && filled ? maxQty(good, price, toSpend(state, ship), limit - slotsOf(aboard), depth, wantIn(state, planet, good)) : 0;
            const swaps = alone > chosen;
            const step = Math.max(1, Math.round(slots / GOODS[good].size / 10));
            const item = events.find((each) => each.goods.includes(good));
            const rush = rushes.find((each) => each.good === good);
            const tag = chosen ? say(`买 ${chosen} 箱`, `Buying ${chosen}`) : have ? say(`船上 ${have} 箱`, `${have} aboard`) : rush ? (rush.planet === planet ? say('悬赏', 'Bounty') : say('别处悬赏', 'Bounty elsewhere')) : item ? eventTag(item, now) : '';
            const row = Math.floor(i / 2) * 2;
            return [
              <button key={good} className={`good ${chosen ? 'chosen' : ''} ${hint === good && !chosen ? 'hinted' : ''}`} style={{ order: row }} aria-expanded={open === good} onClick={() => setOpen(open === good ? null : good)}>
                <b className="name">{goodName(good)}</b><span className="what"><small>{[KIND_TEXT[GOODS[good].kind](), tag].filter(Boolean).join(' · ')}</small><GoodIcon good={good} plain={chosen > 0} /></span>
                <span className="cost number"><b>{money(price)}</b></span>
              </button>,
              open === good && (
                <div key={`${good} detail`} ref={detail} className="detail" style={{ order: row + 1 }}>
                  <div className="pick">
                    {/* The card above names it, so the room goes to the buttons. */}
                      <button aria-label={say(`少买${goodName(good)}`, `Less ${goodName(good)}`)} data-sound="less" disabled={!chosen} onClick={() => change(good, chosen - step)}>−</button>
                      <b className="number">{chosen}</b>
                      <button aria-label={say(`多买${goodName(good)}`, `More ${goodName(good)}`)} data-sound="add" disabled={most <= chosen} onClick={() => change(good, Math.min(most, chosen + step))}>+</button>
                      <button className="fill" aria-label={say(`装满${goodName(good)}`, `Fill up with ${goodName(good)}`)} data-sound="add" disabled={most <= chosen && !swaps} onClick={() => (swaps ? onOrder([{ good, qty: alone }]) : change(good, most))}>{say('装满', 'Fill')}</button>
                      <button className="fill clear" aria-label={say(`清空${goodName(good)}`, `Clear ${goodName(good)}`)} data-sound="less" disabled={!chosen} onClick={() => change(good, 0)}>{say('清空', 'Clear')}</button>
                  </div>
                  {buying.filter((item) => item.good === good).map(({ qty, cost }) => <p key={good}><b>{say(`买 ${qty} 箱共 ${money(cost)}，平均每箱 ${money(cost / qty)}`, `${qty} for ${money(cost)}, ${money(cost / qty)} each on average`)}</b></p>)}
                  {aboard.filter((item) => item.good === good).map((item) => <p key={good}><b>{say(`船上 ${item.qty} 箱，`, `${item.qty} aboard, `)}{paidText(item)}</b></p>)}
                  {swaps && <p><b>{say(`点「装满」会清空别的，全换成${goodName(good)}`, `Fill clears the rest and takes only ${goodName(good)}`)}</b></p>}
                  {most < 1 && !swaps && <p><b>{used + GOODS[good].size > slots ? say('货舱满了，减掉别的才能装', 'The hold is full. Take something out first') : used + GOODS[good].size > limit ? say(`买的货最多装到 ${limit} 格，剩下的只能装抢来的货`, `You can buy up to ${limit} slots. The rest is for what you rob`) : say('钱不够买一箱（已留出飞行成本）', 'Not enough money for one box (the flight cost is kept back)')}</b></p>}
                  {item && <p><b>{newsEffect(item, [good])}{say('，', ', ')}{newsTime(item, now)}</b></p>}
                  {rush && <p><b>{say('悬赏：', 'Bounty: ')}{rushTitle(rush)}{say('，', ', ')}{rushTerms(rush)}</b></p>}
                  <div className="trends">
                    <TrendChart name={say('价格', 'Price')} points={trend(good)} show={money} />
                    {history && history.times.length > 0 && <TrendChart name={say('库存', 'Stock')} points={[...history.times.map((at, k) => ({ at, value: history.stocks[good][k] })), { at: now, value: stockOf(good, price, depth * wantIn(state, planet, good)) }]} show={boxes} brief={amount} />}
                  </div>
                  <StockLine state={state} planet={planet} good={good} now={now} />
                </div>
              ),
            ];
          })}
        </div></Fragment>)}
      </div>
      <section className="sheet order">
        <HoldGrid size={slots} items={[...aboard, ...buying]} />
        <div className="total">
          <dl><dt>{say('成本', 'Cost')}</dt><dd className="number">{money(costOfAll(buying))}</dd><dt>{say('货舱', 'Hold')}</dt><dd className="number">{used}<small>/{slots}</small></dd></dl>
          <button className="main" onClick={onGo}>{used ? say('选目的地', 'Destination') : ship.craft === 'pirate' ? say('空船出巡', 'Prowl empty') : say('空船出发', 'Fly empty')}</button>
        </div>
      </section>
    </>
  );
}

type Option = {
  planet: Planet; hours: number; arriveAt: number; /** Goods it doesn't buy, which stay aboard. */ kept: GoodId[]; /** Goods aboard that it buys, and those of them it doesn't make itself. */ wanted: Item[]; needed: GoodId[]; robbery: number; /** For a pirate ship: the chance to rob somebody. */ raid: number; /** The chance that one meeting on this lane ends in a robbery. */ meeting: number;
  /** A bounty there for something aboard. */ rush?: Rush; /** Hours in port until the battery lasts that far. */ wait: number; /** What the flight costs. */ flying: number;
  /** Pirate ships on this lane right now, or for a pirate the ships it could rob. */ met: number; /** The chance that customs searches a smuggler there. */ search: number;
};
/** A sale's tax taken apart: each kind of good's own, the one on every sale, and the station's fee. Whole credits that add up to what is paid. */
function taxesOn(sales: { item: Item; tax: number }[], planet: PlanetId): { name: string; rate: number; due: number }[] {
  if (sales.every(({ tax }) => !tax)) return []; // a smuggler's
  const parts = new Map<string, { name: string; rate: number; due: number }>();
  const add = (name: string, rate: number, due: number) => { const part = parts.get(name) ?? { name, rate, due: 0 }; part.due += due; parts.set(name, part); };
  for (const { item: { good }, tax } of sales) {
    const [own, whole] = [GOODS[good].tax, taxOf(good, planet)];
    const fee = Math.round((tax * feeAt(planet)) / whole);
    const trade = Math.round((tax * TRADE_TAX) / whole);
    const kind = KIND_TEXT[GOODS[good].kind]();
    add(say(`${kind}税`, `${kind} tax`), own, tax - fee - trade);
    add(say('交易税', 'Trade tax'), TRADE_TAX, trade);
    if (fee) add(say('空间站手续费', 'Station fee'), feeAt(planet), fee);
  }
  // A kind's own tax first, what everything pays after it.
  const rank = ({ rate, name }: { rate: number; name: string }) => (name === say('空间站手续费', 'Station fee') ? 2 : name === say('交易税', 'Trade tax') ? 1 : 0) - rate / 100;
  return [...parts.values()].sort((a, b) => rank(a) - rank(b));
}
/** What each good brings before tax. They are sold one after the other out of the same purse, so each is what the sale grows by. */
function salesAt(state: State, planet: PlanetId, items: Item[], rushes?: Rush[]): { item: Item; tax: number; gross: number }[] {
  const upTo = items.map((_, i) => saleAt(state, planet, items.slice(0, i + 1), rushes));
  return items.map((item, i) => {
    const [sale, before] = [upTo[i], upTo[i - 1] ?? { revenue: 0, tax: 0 }];
    return { item, tax: sale.tax - before.tax, gross: sale.revenue + sale.tax - before.revenue - before.tax };
  });
}
const batteryNow = (ship: ShipView, now: number) => chargeNow(ship.battery.charge, ship.battery.at, now);
/** Everything aboard and about to be, and where it could go. What it would earn there nobody knows before landing. */
export function planTrip(state: State, ship: ShipView, order: Order, now: number, suggested?: PlanetId) {
  const buying = fit(state, ship, order);
  const items = [...(ship.cargo?.items ?? [])];
  for (const each of buying) {
    const aboard = items.findIndex((item) => item.good === each.good);
    if (aboard < 0) items.push(each);
    else items[aboard] = { ...items[aboard], qty: items[aboard].qty + each.qty, cost: items[aboard].cost + each.cost };
  }
  const from = planetOf(state.season, ship.planet);
  const battery = batteryNow(ship, now);
  // Only planets that buy some of it: a trip elsewhere would earn nothing.
  const others = state.season.planets.filter((planet) => planet.id !== ship.planet);
  const takers = items.length ? others.filter((planet) => wantedAt(state, planet.id, items).length) : others;
  const options = takers.map((planet): Option => {
    const hours = flightHours(from, planet, ship.craft);
    const onLane = state.traffic.filter((each) => each.arriveAt > now && ((each.from === from.id && each.to === planet.id) || (each.from === planet.id && each.to === from.id)));
    const strangers = onLane.filter((each) => (ship.craft === 'pirate' ? isPrey(each.craft) : isPrey(ship.craft) && each.craft === 'pirate'));
    const met = strangers.length;
    // Freighters and smugglers are equally easy to rob, so a pirate ship's odds are those of a freighter's.
    const meeting = robberyChance(from.id, planet.id, ship.craft === 'pirate' ? 'freighter' : ship.craft);
    const once = 1 - (1 - meeting) ** met;
    // By the pirate ships on the lane now; more may set out later.
    // One box of each kind can't be robbed.
    const robbery = ship.craft === 'pirate' || items.every(({ qty }) => qty < 2) ? 0 : once;
    // Of getting something out of at least one of them; a full hold takes nothing.
    const raid = ship.craft !== 'pirate' || slotsOf(items) >= slotsIn(ship) ? 0 : once;
    const search = items.length ? searchChance(planet.id, ship.craft) : 0;
    const flying = flightBill(travelHours(from, planet), state.me.cash, buying.length > 0);
    const wanted = wantedAt(state, planet.id, items);
    return {
      planet, hours, robbery, raid, meeting, met, search, flying, wanted, arriveAt: now + hours * HOUR, wait: chargeWait(battery, travelHours(from, planet)),
      kept: items.filter((item) => !wanted.includes(item)).map(({ good }) => good),
      needed: wanted.map(({ good }) => good).filter((good) => !isHome(state.season, planet.id, good)),
      rush: openRushes(state, now + hours * HOUR).find((rush) => rush.planet === planet.id && wanted.some(({ good }) => good === rush.good)),
    };
  });
  const inReach = options.filter((option) => !option.wait);
  // An empty pirate ship goes by what it could rob, everyone else by what is near.
  const better = (a: Option, b: Option) => (items.length || ship.craft !== 'pirate' ? 0 : b.met - a.met) || a.hours - b.hours;
  const near = [...(inReach.length ? inReach : options)].sort(better);
  // The one the guide named; or the nearest that doesn't make all of the cargo itself, where it would be cheap.
  const best = near.find((option) => option.planet.id === suggested) ?? near.find((option) => !items.length || option.needed.length) ?? near[0];
  return { buying, items, options, better, best, refusing: others.length - takers.length, cost: costOfAll(buying) };
}

/** What the trip has cost by the time it lands, and the tax on what it sells there. */
function Bill({ option: { wanted, flying, planet }, state, now, craft }: { option: Option; state: State; now: number; craft: Craft | null }) {
  const heard = state.heard[planet.id];
  return (
    <span className="bill">
      {heard && wanted.length > 0 && <span><span>{say(`那里 ${duration(now - heard.at)}前的价格`, `Prices there ${duration(now - heard.at)} ago`)}</span><b className="number">{wanted.map(({ good }) => (wanted.length > 1 ? `${goodName(good)} ` : '') + money(heard.prices[good])).join(say('、', ', '))}</b></span>}
      {wanted.map(({ good, qty, cost }) => <span key={good}><span>{goodName(good)} × {qty}<small>{cost ? say(`每箱 ${money(cost / qty)} 买`, `bought at ${money(cost / qty)}`) : say('没花钱', 'cost nothing')}{craft === 'smuggler' ? '' : say(`，卖出税 ${percent(taxOf(good, planet.id))}`, `, sales tax ${percent(taxOf(good, planet.id))}`)}</small></span><b className="number">{money(cost)}</b></span>)}
      <span><span>{say('飞行成本', 'Flight cost')}</span><b className="number">{money(flying)}</b></span>
      {wanted.length > 0 && <span className="sum"><span>{say('一共要花', 'Cost in all')}</span><b className="number">{money(costOfAll(wanted) + flying)}</b></span>}
    </span>
  );
}

type Odds = 'robbery' | 'raid' | 'search';
/** Where one of the odds comes from, line by line. */
function Why({ odds, option, state, ship, items }: { odds: Odds; option: Option; state: State; ship: ShipView; items: Item[] }) {
  const from = planetOf(state.season, ship.planet);
  const single = items.length > 0 && items.every(({ qty }) => qty < 2);
  const safety = ({ id, name }: Planet) => <span key={id}><span>{say(`${name}的治安`, `Safety of ${nameOf(name)}`)}</span><b className="number">{safetyOf(id)}</b></span>;
  const range = (least: number, most: number) => say(`${percent(least)} 到 ${percent(most)}`, `${percent(least)} to ${percent(most)}`);
  const more = say('路上还可能遇到新的，那样会更高', 'More may set out on the way, which raises it');
  if (odds === 'search') {
    return (
      <span className="bill why">
        {safety(option.planet)}
        <span className="sum"><span>{say('到港时被查', 'Searched on landing')}</span><b className="number">{percent(option.search)}</b></span>
        <small>{items.length ? say(`治安越高查得越严，${range(CUSTOMS.least, CUSTOMS.most)}。查到就没收约 ${percent(CUSTOMS.share)} 的货，每种会留 1 箱`, `The safer the planet, the stricter: ${range(CUSTOMS.least, CUSTOMS.most)}. Caught, you lose about ${percent(CUSTOMS.share)} of the cargo, never the last box of a kind`) : say('空船没有货可查', 'An empty ship has nothing to search')}</small>
      </span>
    );
  }
  const raiding = odds === 'raid';
  const full = raiding && slotsOf(items) >= slotsIn(ship);
  return (
    <span className="bill why">
      {[from, option.planet].map(safety)}
      <span><span>{raiding ? say('碰到一艘，抢到的概率', 'Odds of robbing one you meet') : say('碰到一艘，被抢的概率', 'Odds of being robbed by one')}</span><b className="number">{percent(option.meeting)}</b></span>
      <span><span>{raiding ? say('航线上能抢的船', 'Ships to rob on this lane now') : say('航线上的海盗船', 'Pirate ships on this lane now')}</span><b className="number">{option.met}</b></span>
      <span className="sum"><span>{raiding ? say('这一趟抢到货', 'Robbing at least one') : say('这一趟被抢', 'Being robbed this trip')}</span><b className="number">{percent(raiding ? option.raid : option.robbery)}</b></span>
      <small>{say(`治安越低，碰到一艘的概率越高，${range(ROBBERY_ODDS.least, ROBBERY_ODDS.most)}`, `The less safe the two ends, the higher the odds per ship: ${range(ROBBERY_ODDS.least, ROBBERY_ODDS.most)}`)}</small>
      <small>{full ? say('货舱满了，抢不了', 'Your hold is full, so there is no room for loot')
        : raiding ? say(`每艘能抢到约 ${percent(ROBBED)} 的货。空船没有货，但也算在里面，所以实际会低一点`, `Each gives about ${percent(ROBBED)} of its cargo. Empty ships are counted too but give nothing, so the real odds are a little lower`)
          : !items.length ? say('空船没有货可抢', 'An empty ship has nothing to rob')
            : single ? say('每种货只有 1 箱时不会被抢', 'With one box of each kind you cannot be robbed')
              : say(`被抢一次丢约 ${percent(ROBBED)} 的货，一趟最多一次`, `A robbery takes about ${percent(ROBBED)} of the cargo, once a trip at most`)}</small>
      {!full && (raiding || (items.length > 0 && !single)) && <small>{more}</small>}
    </span>
  );
}

/** What to know before going there: the odds, what else speaks for or against it, and the bill. */
function Terms({ option, state, ship, now, items, why, onWhy }: { option: Option; state: State; ship: ShipView; now: number; items: Item[]; /** Which of the odds is explained. */ why: Odds | null; onWhy: (next: Odds | null) => void }) {
  const { id } = option.planet;
  const known = knownFor(state.season, id);
  // Only what concerns the cargo: the rest is on the map.
  const news = eventsOf(state, now).filter((event) => event.planet === id && items.some((item) => event.goods.includes(item.good)));
  const extra = [
    option.wait ? say(`电量不够，再充 ${duration(option.wait * HOUR)}才能飞`, `Battery too low: ready in ${duration(option.wait * HOUR)}`) : '',
    ship.craft === null && items.length > 0 ? say('普通船不会被抢，选了货船或走私船才会', 'Pirates leave starter ships alone; freighters and smugglers do get robbed') : '',
    option.rush ? say(`悬赏：${rushTitle(option.rush)}，先到先得`, `Bounty: ${rushTitle(option.rush)}, first come, first served`) : '',
    option.wanted.length > 0 && !option.needed.length && !isStation(id) ? say('这批货那里自己就产，通常卖不贵', 'It makes this cargo itself, so it is usually cheap there') : '',
    option.kept.length ? say(`不收${option.kept.map(goodName).join('、')}，会留在船上`, `Doesn't buy ${option.kept.map(goodName).join(', ')}: stays aboard`) : '',
    ...news.map((event) => `${eventTag(event, now)}${say('：', ' ')}${newsEffect(event, items.map((item) => item.good).filter((good) => event.goods.includes(good)))}${say('，', ', ')}${newsTime(event, now)}`),
    option.arriveAt > state.season.endsAt ? say('本赛季结束前到不了，货会作废', "Won't land before the season ends: the cargo is lost") : '',
  ].filter(Boolean);
  const facts: [value: string | number, label: string, odds?: Odds, risky?: boolean][] = ship.craft === 'pirate'
    ? [[option.met, say('艘可抢', 'to rob')], [percent(option.raid), say('抢到货', 'to rob one'), 'raid'], [slotsIn(ship) - slotsOf(items), say('格空着能装', 'slots free')]]
    // Nothing to explain for a starter ship: it is never robbed.
    : [isPrey(ship.craft) ? [percent(option.robbery), say('被抢劫', 'Robbery'), 'robbery', option.robbery >= 0.1] : [percent(0), say('被抢劫', 'Robbery')], ...(ship.craft === 'smuggler' ? [[percent(option.search), say('被海关查', 'Customs'), 'search', option.search >= 0.1] as [string, string, Odds, boolean]] : []), [state.inbound[id], say('艘也在飞去', 'also going')]];
  return (
    <div className="odds">
      <span className="facts-row">{facts.map(([value, label, odds, risky]) => {
        const inside = <><b className={`number ${risky ? 'danger' : ''}`}>{value}</b>{label}</>;
        return odds ? <button key={label} aria-expanded={why === odds} onClick={() => onWhy(why === odds ? null : odds)}>{inside}<i /></button> : <span key={label}>{inside}</span>;
      })}</span>
      {why && facts.some(([, , odds]) => odds === why) && <Why odds={why} {...{ option, state, ship, items }} />}
      {ship.craft !== 'pirate' && option.met > 0 && <b className="met"><EmblemIcon craft="pirate" size={22} />{say(`${option.met} 艘海盗船正在这条航线上飞`, `${option.met} pirate ${option.met === 1 ? 'ship is' : 'ships are'} flying this lane`)}</b>}
      {extra.map((line) => <b key={line} className="extra">{line}</b>)}
      {!isStation(id) && <span>{say('生产', 'Makes')} {known.makes.map(goodName).join(say('、', ', '))}<br />{say('需求', 'Needs')} {known.lacks.map(goodName).join(say('、', ', '))}</span>}
      <Bill {...{ option, state, now }} craft={ship.craft} />
    </div>
  );
}

const VIEW_KEY = 'shardbay-dest-view';
export function Destinations({ state, ship, now, busy, order, guided, suggested, onBack, onHolding, onLaunch }: {
  state: State; ship: ShipView; now: number; busy: boolean; order: Order; guided: boolean; suggested?: PlanetId; onBack: () => void; onHolding: (holding: boolean) => void; onLaunch: (body: object) => void;
}) {
  // As it was left last time; the guide points at the list.
  const [view, setView] = useState<'list' | 'map'>(() => (!guided && localStorage.getItem(VIEW_KEY) === 'map' ? 'map' : 'list'));
  const [sort, setSort] = useState<'prey' | 'time'>('prey');
  const [picked, setPicked] = useState<PlanetId | null>(null);
  const { buying, items, options, better, best, refusing, cost } = planTrip(state, ship, order, now, suggested);
  const target = options.find((option) => option.planet.id === picked) ?? best;
  const { flying } = target;
  const short = cost + flying > state.me.cash;
  /** An empty pirate ship goes by what it could rob; any other flies empty only to buy elsewhere. */
  const prowling = !items.length && ship.craft === 'pirate';
  const events = eventsOf(state, now);
  const row = useRef<HTMLDivElement>(null);
  // Stays open from one destination to the next, to compare them.
  const [why, setWhy] = useState<Odds | null>(null);
  useEffect(() => { row.current?.scrollIntoView({ block: 'nearest' }); }, [target.planet.id, sort, view]);
  const show = (next: typeof view) => { localStorage.setItem(VIEW_KEY, next); setView(next); };
  const prey = say('艘可抢', 'to rob');
  const lands = say(`${clock(target.arriveAt)} 到`, `Lands ${clock(target.arriveAt)}`);
  const launch = <>
    <HoldButton disabled={busy || short || target.wait > 0} onHolding={onHolding} onHeld={() => onLaunch({ ship: ship.id, to: target.planet.id, maxCost: Math.ceil((cost + flying) * 1.02), ...(buying.length ? { buy: buying.map(({ good, qty }) => ({ good, qty })) } : {}) })}>{short ? say(`还差 ${money(cost + flying - state.me.cash)}`, `${money(cost + flying - state.me.cash)} short`) : target.wait ? say(`再充 ${duration(target.wait * HOUR)}`, `Ready in ${duration(target.wait * HOUR)}`) : prowling ? say('按住，空船出巡', 'Hold to go prowling') : say('按住起飞', 'Hold to launch')}</HoldButton>
    <p className="soft center">{say(`电量够 ${duration(batteryNow(ship, now) * HOUR)}航程，这趟用 ${duration(travelHours(planetOf(state.season, ship.planet), target.planet) * HOUR)}`, `Battery ${duration(batteryNow(ship, now) * HOUR)}, this trip uses ${duration(travelHours(planetOf(state.season, ship.planet), target.planet) * HOUR)}`)}</p>
  </>;
  return (
    <>
      <header className="plain picking"><button className="back" onClick={onBack} aria-label={say('返回市场', 'Back to market')}><i className="to-left" /></button><h1>{say('选目的地', 'Destination')}</h1><EmblemIcon craft={ship.craft} size={26} /><Choice options={[['list', say('列表', 'List')], ['map', say('星图', 'Map')]] as const} chosen={view} onPick={show} label={say('显示方式', 'View')} /></header>
      {view === 'map' ? <>
        <div className="map choosing"><StarMap {...{ state, now }} onPlanet={setPicked} picking={{ chosen: target.planet.id, offers: options.map((option) => ({ id: option.planet.id, text: prowling ? say(`${option.met} 艘 ${percent(option.raid)}`, `${option.met} · ${percent(option.raid)}`) : duration(option.hours * HOUR), tone: '' })) }} /></div>
        <section className="sheet going">
          <div className="row"><span><h2 className="smaller">{say(`去${target.planet.name}`, `To ${nameOf(target.planet.name)}`)}</h2><b>{lands}</b></span>{prowling && <span className="big"><b className="number">{target.met}</b><small>{prey}</small></span>}</div>
          <div className="scroll"><Terms {...{ state, ship, now, items, why }} option={target} onWhy={setWhy} /></div>
          {launch}
        </section>
      </> : <>
        {/* Only pirates have something to compare; everyone else goes by distance. */}
        {prowling && <div className="under"><Choice options={[['prey', say('船最多', 'Most ships')], ['time', say('按距离', 'By distance')]] as const} chosen={sort} onPick={setSort} /></div>}
        <div className="body dests">
          {options.sort((a, b) => (sort === 'time' ? a.hours - b.hours : better(a, b))).map((option) => {
            const { id, name } = option.planet;
            const on = option === target;
            const news = events.some((event) => event.planet === id && items.some((item) => event.goods.includes(item.good)));
            const risks = ship.craft === 'pirate' ? (prowling ? [say(`抢到 ${percent(option.raid)}`, `Odds ${percent(option.raid)}`)] : [option.met ? `${option.met} ${prey}${say('，抢到 ', ', odds ')}${percent(option.raid)}` : say('没有船可抢', 'nobody to rob')])
              : [isPrey(ship.craft) ? say(`被抢 ${percent(option.robbery)}`, `Robbery ${percent(option.robbery)}`) : say('不会被抢', 'No robbery'), ...(ship.craft === 'smuggler' ? [say(`海关 ${percent(option.search)}`, `Customs ${percent(option.search)}`)] : [])];
            return (
              <div key={id} ref={on ? row : undefined} className={`dest ${on ? 'on' : ''} ${option.wait ? 'far' : ''}`}>
                <button className="line" aria-pressed={on} onClick={() => setPicked(id)}><PlanetIcon id={id} size={52} /><span><b className="title">{nameOf(name)}</b>{ship.craft !== 'pirate' && option.met > 0 && <span className="skulls" role="img" aria-label={say(`${option.met} 艘海盗船`, `${option.met} pirate ships`)}><EmblemIcon craft="pirate" size={18} /><b className="number">{option.met}</b></span>}{option.rush && <em className="flash">{say('悬赏', 'Bounty')}</em>}{news && <em className="flash">{say('情报', 'Intel')}</em>}<small>{duration(option.hours * HOUR)}{!on && risks.map((risk) => <b key={risk}>{risk}</b>)}</small></span>{prowling ? <span className="prey"><b className="number">{option.met}</b><small>{prey}</small></span> : option.wanted.length > 0 && !isStation(id) && <span className="prey"><b className="makes">{option.needed.length ? say('需求', 'Needs it') : say('生产', 'Makes it')}</b></span>}</button>
                {on && <Terms {...{ option, state, ship, now, items, why }} onWhy={setWhy} />}
              </div>
            );
          })}
          <Foot lines={[
            ...(refusing ? [say(`另外 ${refusing} 颗星球不收这批货`, `${refusing} other ${refusing === 1 ? "planet doesn't" : "planets don't"} buy this cargo`)] : []),
            ...(prowling ? [say('每艘能抢到约三成货，装满为止', 'Each ship robbed gives about 30% of its cargo, until your hold is full')] : !items.length ? [say('空船也要付飞行成本，算进利润', 'An empty flight still costs money, and counts against your profit')] : [say('看到的是旧价格，现在什么价，到了才知道', 'Prices shown are old: you learn the current ones on landing')]),
            ...(ship.craft === 'pirate' ? [say('抢到的概率按现在航线上的货船和走私船算，普通船不能抢，空船和被抢过的抢不了；路上还可能遇到新的', 'The odds count the freighters and smugglers on the lane now: starter ships cannot be robbed. Empty or already robbed ones give nothing; more may set out')] : isPrey(ship.craft) ? [say('被抢劫的概率按现在航线上的海盗船算，路上还可能遇到新的', 'Robbery counts the pirate ships on the lane now; more may set out')] : []),
          ]} />
        </div>
        <section className="sheet">
          <div className="row"><h2 className="smaller">{say(`去${target.planet.name}`, `To ${nameOf(target.planet.name)}`)}</h2><b>{lands}</b></div>
          {launch}
        </section>
      </>}
    </>
  );
}

const RAYS = Array.from({ length: 24 }, (_, i) => {
  const [angle, long] = [(i * Math.PI) / 12 + 0.04, i % 2 ? 214 : 194];
  const corner = (radius: number, side: number) => `${(195 + Math.cos(angle + side / radius) * radius).toFixed(1)} ${(156 + Math.sin(angle + side / radius) * radius).toFixed(1)}`;
  return `M${corner(164, -4)}L${corner(long, -4.6)} ${corner(long, 4.6)} ${corner(164, 4)}z`;
}).join('');
/** A sun for a profit, a thin moon for a loss. All one drawing, so that on a low screen it shrinks together. */
function Verdict({ value, look, craft, cash, title }: { value: number; look: number; craft: Craft | null; cash: number; title: string }) {
  const shown = useCountUp(value);
  const won = Math.round(value) >= 0;
  // As large as the disc has room for, by how many figures there are.
  const size = Math.min(won ? 122 : 108, (won ? 730 : 640) / signed(value).length);
  const middle = won ? 195 : 206;
  return (
    <div className={`verdict ${won ? 'won' : 'lost'}`}>
      <svg viewBox="0 0 390 312" preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${title} ${signed(value)}`}>
        {won ? <><path className="rays" d={RAYS} fill="#ff9a50" /><circle cx="195" cy="156" r="152" fill="#ff9a50" /></>
          : <><g fill="none" stroke="#41204d" strokeWidth="2">{[186, 222, 258].map((radius) => <circle key={radius} cx="195" cy="156" r={radius} />)}</g><path d="M191.5 4A152 152 0 1 0 304.9 261 142 142 0 1 1 191.5 4z" fill="#74c4fa" /></>}
        <g fill={won ? '#2a1033' : '#92d2ff'} textAnchor="middle"><text className="title" x={middle} y="74" fontSize="32">{title}</text><text className="number" x={middle} y={128 + size * 0.36} fontSize={size}>{signed(shown)}</text></g>
        <g transform="translate(136 194) scale(1.24)"><g className="sway"><ShipArt look={look} craft={craft} /></g></g>
      </svg>
      <span className="cash"><small>{say('现金', 'Cash')}</small><b className="number">{money(cash)}</b></span>
    </div>
  );
}

export function Reveal({ state, ship, now, busy, onSell, onCarry }: { state: State; ship: ShipView; now: number; busy: boolean; onSell: (good?: GoodId) => void; onCarry: () => void }) {
  const cargo = ship.cargo!;
  const { revenue } = saleAt(state, ship.planet, cargo.items, openRushes(state, now));
  const selling = wantedAt(state, ship.planet, cargo.items);
  const opened = freshOf(cargo.items);
  const kept = cargo.items.filter((item) => !item.fresh && !selling.includes(item));
  if (!selling.length) return null;
  const profit = revenue - costOfAll(selling);
  const repaid = repaymentOf(state.me.debt, revenue);
  // Before tax and flights, which have lines of their own; all the lines add up to the profit.
  const sales = salesAt(state, ship.planet, selling, openRushes(state, now));
  const flown = selling.reduce((sum, item) => sum + (item.flown ?? 0), 0);
  // Goods taken on the way were paid for all the same: out of each good's own cost, onto lines of their own.
  const taken = ship.notes.filter(isTaken).filter(({ kind }) => kind !== 'raided');
  const lost = { plundered: 0, seized: 0 };
  const each = sales.map(({ item, gross }) => {
    const paid = item.cost - (item.flown ?? 0);
    const gone = taken.flatMap(({ kind, goods }) => goods.filter(({ good }) => good === item.good).map(({ qty }) => ({ kind: kind as keyof typeof lost, qty })));
    const perBox = paid / (item.qty + gone.reduce((sum, { qty }) => sum + qty, 0));
    for (const { kind, qty } of gone) lost[kind] += perBox * qty;
    const bought = perBox * item.qty;
    return { item, gross, bought, gain: gross - bought };
  });
  // The same terms the sale will get: only when the order pays more than the market.
  const rushed = openRushes(state, now).flatMap((rush) => selling.filter((item) => rush.planet === ship.planet && rush.good === item.good && rush.price > state.prices[ship.planet][rush.good]).map((item) => noteText({ kind: 'rush', good: rush.good, qty: Math.min(rush.left, item.qty), price: rush.price })));
  const many = selling.length > 1;
  const won = Math.round(profit) >= 0;
  const line = (label: ReactNode, value: number, small?: string) => <span><span>{label}{small && <small>{small}</small>}</span><b className="number">{signed(value)}</b></span>;
  // What the goods themselves say already isn't repeated in figures here.
  const events = takenEvents(state, ship.planet, ship.notes).map(({ craft, text }) => ({ craft, text }));
  const rest = [...(opened.length ? [say(`刚开出来的${opened.map(({ good }) => goodName(good)).join('、')}要运到别处卖。`, `${opened.map(({ good }) => goodName(good)).join(', ')} from the crate can only be sold elsewhere.`)] : []), ...rushed, ...ship.notes.filter((note) => !isTaken(note)).map(noteText), ...(kept.length ? [say(`这里不收${kept.map(({ good }) => goodName(good)).join('、')}，会留在船上。`, `Nobody buys ${kept.map(({ good }) => goodName(good)).join(', ')} here: it stays aboard.`)] : [])];
  return (
    <>
      <Verdict value={profit} look={state.me.look} craft={ship.craft} cash={state.me.cash} title={won ? say('能赚', 'Profit') : say('会亏', 'Loss')} />
      <section className="sheet landed">
        <div className="scroll">
          {events.length > 0 && <Log events={events} />}
          <div className="sales">{each.map(({ item: { good, qty }, gross, bought, gain }) => (
            <div className="sale" key={good}><span className="crate"><GoodIcon good={good} size={28} /></span><span><b>{goodName(good)} × {qty}</b><small>{Math.round(bought) ? say(`花 ${money(bought)}，卖 ${money(gross)}`, `cost ${money(bought)}, sells for ${money(gross)}`) : say(`没花钱，卖 ${money(gross)}`, `cost nothing, sells for ${money(gross)}`)}</small><small>{Math.round(bought) ? say(`每箱 ${money(bought / qty)} 买，${money(gross / qty)} 卖`, `per box: ${money(bought / qty)}, sells at ${money(gross / qty)}`) : say(`每箱卖 ${money(gross / qty)}`, `${money(gross / qty)} per box`)}</small></span><b className={`number gain ${tone(gain)}`}>{signed(gain)}</b>
              {many && <button className="quiet" aria-label={say(`只卖${goodName(good)}`, `Sell only ${goodName(good)}`)} disabled={busy} onClick={() => onSell(good)}>{say('卖', 'Sell')}</button>}</div>
          ))}</div>
          <span className="bill">
            {lost.plundered >= 0.5 && line(say('被抢的货，进价', 'Paid for what was robbed'), -lost.plundered)}
            {lost.seized >= 0.5 && line(say('没收的货，进价', 'Paid for what customs took'), -lost.seized)}
            {ship.craft === 'smuggler' ? <span><span>{say('税，走私船不交', 'Tax: smugglers pay none')}</span><b className="number">$0</b></span> : taxesOn(sales, ship.planet).filter(({ due }) => due > 0).map(({ name, rate, due }) => <Fragment key={name}>{line(name, -due, percent(rate))}</Fragment>)}
            {flown > 0 && line(say('飞行成本', 'Flight cost'), -flown)}
            <span className="sum"><span>{say('利润', 'Profit')}{selling.every(({ cost }) => !cost) && <small>{say('出发时是空船', 'left empty')}</small>}</span><b className="number">{signed(profit)}</b></span>
          </span>
          {repaid > 0 && <span className="bill owed">
            {line(say(`自动还债，${repaid < state.me.debt ? `还欠 ${money(state.me.debt - repaid)}` : '还清了'}`, `Loan repaid, ${repaid < state.me.debt ? `${money(state.me.debt - repaid)} still owed` : 'all of it'}`), -repaid)}
            <b>{line(say('卖完现金多出', 'Added to your cash'), revenue - repaid)}</b>
          </span>}
          {rest.length > 0 && <ul className="soft list">{rest.map((text) => <li key={text}>{text}</li>)}</ul>}
        </div>
        {won ? <div className="pair"><button className="main second" disabled={busy} onClick={onCarry}>{say('先不卖', 'Keep it')}</button><button className="main" disabled={busy} onClick={() => onSell()}>{many ? say('全部卖出', 'Sell everything') : say('卖出', 'Sell')}</button></div>
          : <div className="pair even"><button className="main second" disabled={busy} onClick={() => onSell()}>{say(`亏 ${money(-profit)} 也卖`, `Sell, lose ${money(-profit)}`)}</button><button className="main" disabled={busy} onClick={onCarry}>{say('换个地方卖', 'Sell elsewhere')}</button></div>}
      </section>
    </>
  );
}

export function Rank({ state, now, asked }: { state: State; now: number; asked: number }) {
  const [which, setWhich] = useState<'now' | 'last'>('now');
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed(false);
    getBoard(which, state.season.id).then((next) => { if (current) setBoard(next); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [which, state.season.id, asked]);
  // The other board starts empty; the same one, fetched again, stays up until the new one is in.
  const pick = (next: typeof which) => { if (next !== which) { setBoard(null); setWhich(next); } };
  const rows = board?.rows ?? [];
  const top = rows.length >= 3 ? rows.slice(0, 3) : [];
  const mine = rows.findIndex((row) => row.me);
  const me = rows[mine];
  // The next one who has earned more; whoever is level shares my place.
  const ahead = me && rows.filter((row) => row.rank < me.rank).at(-1);
  const worth = (row: Board['rows'][number]) => (row.value < 0 ? signed(row.value) : money(row.value));
  const gap = ahead && money(ahead.value - me.value + 1);
  // Past the thirtieth, that is the last one shown, not my neighbour.
  const near = ahead && me.rank <= mine + 1;
  return (
    <>
      <header className="plain"><h1>{say('榜单', 'Ranks')}</h1><span className="left">{which === 'last' ? say('已结束', 'Final') : say(`还剩 ${duration(state.season.endsAt - now)}`, `${duration(state.season.endsAt - now)} left`)}</span></header>
      <div className="under"><Choice options={[['now', say('本赛季', 'This season')], ['last', say('上赛季', 'Last season')]] as const} chosen={which} onPick={pick} /></div>
      <div className="body ranks">
        {top.length > 0 && <div className="podium">{[top[1], top[0], top[2]].map((row, i) => (
          <div key={i} className={['second', 'first', 'third'][i]}><ShipFace look={row.look} craft={row.craft} medal={which === 'last' ? row.rank : row.medal} width={which === 'last' || row.medal ? 96 : 84} /><div>{row.rank <= 3 ? <Medal place={row.rank} /> : <b className="number">{row.rank}</b>}<span><b>{shipName(row.name)}{row.me && <em>{say('你', 'you')}</em>}</b><strong className="number">{worth(row)}</strong></span></div></div>
        ))}</div>}
        {failed && <p className="notice">{say('榜单没加载出来，再点一次「榜单」试试', "The ranks didn't load. Tap Ranks again to retry")}</p>}
        {board?.rows.length === 0 && <p className="notice">{which === 'last' ? say('没有上赛季的成绩', 'No results from last season') : say('还没有人上榜', 'Nobody ranks yet')}</p>}
        {rows.slice(top.length).map((row, i) => <div key={i} className={`rank ${row.me ? 'you' : ''}`}><b className="number">{row.rank}</b><ShipFace look={row.look} craft={row.craft} medal={row.medal} width={48} /><span>{shipName(row.name)}</span><strong className="number">{worth(row)}</strong></div>)}
      </div>
      {board && <div className="my-rank">{me ? <><b className="number">{me.rank}</b><ShipFace look={me.look} craft={me.craft} width={38} /><span><b>{shipName(me.name)}</b><small>{which === 'last' ? say(`上赛季第 ${me.rank} 名`, `Finished #${me.rank}`) : !ahead ? say('你是第一名', 'You lead') : near ? say(`再赚 ${gap} 到第 ${ahead.rank} 名`, `${gap} more for #${ahead.rank}`) : say(`再赚 ${gap} 进前 30`, `${gap} more for the top 30`)}</small></span><strong className="number">{worth(me)}</strong></>
        : <><ShipFace look={state.me.look} craft={craftOf(state)} width={38} /><span><b>{shipName(state.me.name)}</b><small>{which === 'last' ? say('上赛季没有上榜', 'Not ranked last season') : say('卖出第一批货就能上榜', 'Sell your first cargo to rank')}</small></span></>}</div>}
    </>
  );
}

/** How last season ended, once, on the first visit after it. The server stops sending it once it has been read. */
export function SeasonOver({ state, run }: { state: State; run: Run }) {
  const last = state.lastSeason;
  // Closed at once, without waiting for the server's answer.
  const [read, setRead] = useState(0);
  const box = useRef<HTMLDialogElement>(null);
  const due = !!last && last.season > read;
  useEffect(() => { if (due && !box.current?.open) openBox(box.current); }, [due]);
  if (!due) return null;
  const close = () => { setRead(last.season); void run('summary', { season: last.season }); };
  const won = last.rank === 1;
  return (
    <dialog tabIndex={-1} className="settings season-over" ref={box} onClose={close} aria-label={say('上赛季总结', 'Last season')}>
      <div>
        <h2>{won ? say('你是上赛季冠军！', 'You won the season!') : say(`星际跑商第 ${last.season} 赛季结束`, `Star Trade season ${last.season} is over`)}</h2>
        <ShipFace look={state.me.look} craft={craftOf(state)} medal={state.me.medal} width={110} />
        <p>{say(`${last.ranked} 艘船里排第`, `Out of ${last.ranked} ships you came`)}</p>
        <strong className="number">{last.rank}</strong>
        <dl className="facts">
          <div><dt>{say('利润', 'Profit')}</dt><dd>{signed(last.profit)}</dd></div>
          <div><dt>{say('航行', 'Trips')}</dt><dd>{say(`${last.trips} 趟`, `${last.trips}`)}</dd></div>
        </dl>
        <ol className="top">{last.top.map((row, i) => <li key={i} className={row.me ? 'mine' : undefined}><b className="number">{row.rank}</b><ShipFace look={row.look} craft={row.craft} width={48} /><span>{shipName(row.name)}</span><b>{signed(row.profit)}</b></li>)}</ol>
        {last.rank <= 3 && <p><b>{say('这赛季你的船带着前三名的背景飞', 'Your ship flies with its top-three backdrop this season')}</b></p>}
        {won && <p><b>{say(`空间站这赛季叫${planetOf(state.season, STATION.id).name}`, `The station is now ${nameOf(planetOf(state.season, STATION.id).name)}`)}</b></p>}
        <p className="soft">{say(`新赛季开始了：开放的星球换了一批，每人重新从 ${money(START_CASH)} 出发。`, `A new season has begun: other planets are open, and everyone starts again from ${money(START_CASH)}.`)}</p>
        <button className="main" onClick={() => box.current?.close()}>{say('开始新赛季', 'Start the new season')}</button>
      </div>
    </dialog>
  );
}

function Battery({ ship, now }: { ship: ShipView; now: number }) {
  const charge = batteryNow(ship, now);
  const left = duration(charge * HOUR);
  const full = charge >= BATTERY.hours;
  return (
    <div className="battery">
      <b className="title">{say('电量', 'Battery')}</b>
      <span><i className="gauge" aria-hidden="true"><i className={ship.flight ? 'flow drains' : full ? '' : 'flow'} style={{ width: percent(charge / BATTERY.hours) }} /></i>
        <small>{ship.flight ? say(`飞行中，到港后还能飞 ${duration(ship.battery.charge * HOUR)}`, `In flight: ${duration(ship.battery.charge * HOUR)} left on landing`) : full ? say(`充满了，能飞 ${left}`, `Full: ${left} of flight`) : say(`能飞 ${left}，${duration(chargeWait(charge, BATTERY.hours) * HOUR)}后充满`, `${left} of flight, full in ${duration(chargeWait(charge, BATTERY.hours) * HOUR)}`)}</small>
        <small className="rule">{say(`1 小时航程耗 1 小时电，停港 1 小时充 ${BATTERY.perHour} 小时`, `1h of route uses 1h, 1h docked adds ${BATTERY.perHour}h`)}</small></span>
      <b className="number">{percent(charge / BATTERY.hours)}</b>
    </div>
  );
}
const levelName = (craft: Craft, level: number) => say(`${CRAFT_TEXT[craft].name()} ${level} 级`, `${CRAFT_TEXT[craft].name()} Lv ${level}`);
/** A question over the page, answered at its bottom edge. */
function Ask({ box, label, children }: { box: RefObject<HTMLDialogElement | null>; label: string; children: ReactNode }) {
  return <dialog tabIndex={-1} ref={box} className="settings ask" aria-label={label} onClick={(event) => { if (event.target === box.current) box.current?.close(); }}><div>{children}</div></dialog>;
}
type Dock = { state: State; ship: ShipView; busy: boolean; run: Run };
/** Before the first upgrade: the three kinds side by side, and a word of warning before the money goes. */
function Kinds({ state: { me }, ship, busy, run }: Dock) {
  const box = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState<Craft>('freighter');
  const start = CRAFTS.freighter.holds[0];
  const [price] = UPGRADE_COST;
  const left = me.cash - price;
  const poor = left < LOAN.below;
  const choose = () => { box.current?.close(); void run('upgrade', { ship: ship.id, craft: asked }).then((done) => { if (done) play('upgrade'); }); };
  const yes = <button className={`main ${poor ? 'second' : ''}`} disabled={busy} onClick={choose}>{say(`花 ${money(price)} 选它`, `Pay ${money(price)}`)}</button>;
  const no = <button className={`main ${poor ? '' : 'second'}`} onClick={() => box.current?.close()}>{poor ? say('先去跑商', 'Trade first') : say('再想想', 'Not yet')}</button>;
  return (
    <div className="body parts">
      {CRAFT_IDS.map((craft) => {
        const { name, does } = CRAFT_TEXT[craft];
        const { holds, time } = CRAFTS[craft];
        const why = ship.flight ? say('等到港', 'On landing') : me.debt ? say('先还债', 'Debt first') : left < 0 ? say(`还差 ${money(-left)}`, `${money(-left)} short`) : '';
        return (
          <div key={craft} className="part">
            <EmblemIcon craft={craft} size={48} />
            <b className="title">{name()}</b>
            <p><b className="number">{start}</b><i aria-hidden="true">→</i><b className="number next">{holds[1]}</b><small>{say('格', 'slots')}</small></p>
            <small>{say(`飞行时间 ${percent(time)}`, `flight time ${percent(time)}`)}</small>
            <small className="does">{does()}</small>
            <button className="buy" aria-label={say(`选${name()}，${money(price)}`, `Choose ${name()}, ${money(price)}`)} disabled={busy || !!why} onClick={() => { setAsked(craft); openBox(box.current); }}><b className="number">{money(price)}</b><small>{why || say('选它', 'Choose')}</small></button>
          </div>
        );
      })}
      <Ask box={box} label={say('选船', 'Choose a ship')}>
        <header className="kind"><EmblemIcon craft={asked} size={54} /><span><h2>{say(`选${CRAFT_TEXT[asked].name()}？`, `Choose ${CRAFT_TEXT[asked].name()}?`)}</h2><small>{CRAFT_TEXT[asked].does()}</small></span></header>
        <div className="figures"><span><b className="number"><i>{start}→</i>{CRAFTS[asked].holds[1]}</b>{say('货舱格数', 'Slots')}</span><span><b className="number">{percent(CRAFTS[asked].time)}</b>{say('飞行时间', 'Flight time')}</span><span><b className={`number ${poor ? 'danger' : ''}`}>{money(left)}</b>{say('选完剩下的钱', 'Cash left')}</span></div>
        {poor && <p className="danger"><b>{say(`选完只剩 ${money(left)}，可能得借钱才能进货。先跑几趟再选更稳。`, `You would have ${money(left)} left and may need a loan to buy cargo. Trade a few trips first.`)}</b></p>}
        {asked === 'pirate' && <p><b>{say(`买的货最多装到 ${buySlots({ craft: asked, hold: 1 })} 格，剩下的只能装抢来的货。`, `It can buy up to ${buySlots({ craft: asked, hold: 1 })} slots. The rest is for what it robs.`)}</b></p>}
        <p>{say(`以后想换，要先退回普通船，只退 ${percent(TRADE_IN)} 的钱。`, `To change later you must reset the ship, for ${percent(TRADE_IN)} of the cost.`)}</p>
        <div className="pair even">{poor ? <>{yes}{no}</> : <>{no}{yes}</>}</div>
      </Ask>
    </div>
  );
}
/** One of the three kinds: its levels, the next one, and the way back to the first ship. */
function Owned({ state: { me }, ship, craft, busy, run }: Dock & { craft: Craft }) {
  const box = useRef<HTMLDialogElement>(null);
  const { holds, time } = CRAFTS[craft];
  const next = upgradeTo(ship, craft);
  const why = !next ? say('已满级', 'Top level') : ship.flight ? say('到港后才能升级', 'Land to upgrade') : me.debt ? say('先还债', 'Debt first') : me.cash < next.price ? say(`还差 ${money(next.price - me.cash)}`, `${money(next.price - me.cash)} short`) : '';
  const stuck = ship.flight ? say('到港后才能退', 'Land to reset') : me.debt ? say('还清债才能退', 'Debt first') : slotsOf(ship.cargo?.items ?? []) > holds[0] ? say('卸货后才能退', 'Unload first') : '';
  return (
    <>
      <div className="own">
        <header className="kind"><EmblemIcon craft={craft} size={44} /><span><b className="title">{levelName(craft, ship.hold)}</b><small>{CRAFT_TEXT[craft].does()}</small></span><button className="tile" disabled={busy || !!stuck} onClick={() => openBox(box.current)}>{stuck || say('退回普通船', 'Reset ship')}</button></header>
        <ol className="levels">{UPGRADE_COST.map((cost, i) => (
          <li key={cost} className={i + 1 === ship.hold ? 'now' : i === ship.hold ? 'next' : ''}><b>{say(`${i + 1} 级`, `Lv ${i + 1}`)}</b><b>{i + 1 === ship.hold ? say('现在', 'Now') : i < ship.hold ? say('已升过', 'Done') : money(cost)}</b><span><b className="number">{holds[i + 1]}</b>{say('格', 'slots')}</span></li>
        ))}</ol>
      </div>
      <section className="sheet upgrade">
        <div className="row"><span><b className="number">{next && <i>{holds[ship.hold]}→</i>}{holds[next?.hold ?? ship.hold]}</b>{say('格', 'slots')}</span>{craft === 'pirate' && <span>{say('最多买', 'Can buy')}<b className="number">{next && <i>{buySlots(ship)}→</i>}{buySlots(next ? { craft, hold: next.hold } : ship)}</b></span>}<span>{say('飞行时间', 'Flight time')}<b className="number">{percent(time)}</b></span></div>
        <button className="main" disabled={busy || !!why} onClick={() => void run('upgrade', { ship: ship.id, craft }).then((done) => { if (done) play('upgrade'); })}>{why || <><span>{say('升级', 'Upgrade')}</span><b className="number">{money(next!.price)}</b></>}</button>
      </section>
      <Ask box={box} label={say('退回普通船', 'Reset ship')}>
        <h2>{say('退回普通船？', 'Reset your ship?')}</h2>
        <div className="swap">
          {([[craft, levelName(craft, ship.hold), holds[ship.hold]], [null, say('普通船', 'Starter ship'), holds[0]]] as const).map(([kind, name, slots]) => <span key={name}><i><ShipFace look={me.look} craft={kind} width={108} /></i><b>{name}</b><small><b className="number">{slots}</b>{say('格', 'slots')}</small></span>)}
        </div>
        <div className="row refund"><b>{say(`花的钱退 ${percent(TRADE_IN)}`, `${percent(TRADE_IN)} of the cost back`)}</b><b className="number high">{signed(refundOf(ship.hold))}</b></div>
        <p>{say(`${CRAFT_TEXT[craft].name()}的等级会清掉。退回后可以重新三选一，每种 ${money(UPGRADE_COST[0])}。`, `Its levels are lost. After that you can choose again, ${money(UPGRADE_COST[0])} for any kind.`)}</p>
        <div className="pair"><button className="main second" onClick={() => box.current?.close()}>{say('不退', 'Keep it')}</button><button className="main" disabled={busy} onClick={() => { box.current?.close(); void run('reset', { ship: ship.id }); }}>{say('退回普通船', 'Reset ship')}</button></div>
      </Ask>
    </>
  );
}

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
      <div className="stats">
        <span>{say('当前现金', 'Cash now')}<b className="number">{money(me.cash)}</b>{me.debt > 0 && <em>{say(`还欠 ${money(me.debt)}`, `owes ${money(me.debt)}`)}</em>}</span><span>{say('本赛季利润', 'Season profit')}<b className={`number ${tone(me.profit)}`}>{signed(me.profit)}</b></span><span>{say('航行次数', 'Trips')}<b className="number">{me.trips}</b></span>
      </div>
      <header className="hangar">
        <svg viewBox="0 0 390 262" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><circle cx="195" cy="128" r="190" fill="#371842" /><circle cx="195" cy="128" r="116" fill="#4a2656" /><g fill="#efe5f3"><circle cx="52" cy="66" r="1.8" /><circle cx="340" cy="88" r="1.8" /><circle cx="312" cy="196" r="1.5" /><circle cx="70" cy="180" r="1.5" /></g></svg>
        {name === null ? <>
          <button className="named" aria-label={say('改名', 'Rename')} onClick={() => setName(shipName(me.name))}><span>{shipName(me.name)}</span><Pencil /></button>
          <Corner><Handbook /><Settings state={state} /></Corner>
        </> : (
          <form onSubmit={(event) => { event.preventDefault(); rename(); }}><input autoFocus aria-label={say('飞船名字', "Your ship's name")} maxLength={SHIP_NAME_LENGTH} value={name} onChange={(event) => setName(event.target.value)} /><button className="tile light" disabled={busy}>{say('保存', 'Save')}</button></form>
        )}
        <ShipFace look={look ?? me.look} craft={ship.craft} medal={me.medal} width={me.medal ? 330 : 214} />
        <span className="looks"><button className="tile" onClick={() => setLook(randomLook())}>{say('换个外形', 'New look')}</button>{look !== null && <button className="tile light" disabled={busy} onClick={() => void run('look', { look }).then((done) => { if (done) setLook(null); })}>{say('就用这个', 'Keep it')}</button>}</span>
      </header>
      <Battery ship={ship} now={now} />
      {!me.signedIn && <SaveShip />}
      {ship.craft ? <Owned {...{ state, ship, craft: ship.craft, busy, run }} /> : <Kinds {...{ state, ship, busy, run }} />}
    </>
  );
}
