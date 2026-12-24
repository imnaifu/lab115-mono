// The newcomer's map: two planets, fixed prices, one 10-second trip that always earns the starting
// money. Nothing here touches the shared market; the real screens run on a made-up State, so what
// is learned is the real thing. Reloading starts the trip over.
import { useEffect, useState } from 'react';
import type { ShipView, State } from '../server/src/api-types.ts';
import { START_CASH, TUTORIAL, type GoodId, type PlanetId } from '../server/src/rules.ts';
import { nameOf, say, setLang, type Lang } from './lang.ts';
import { CountUp, Destinations, Head, MapScreen, Market, Reveal, Warp, type Order, type Screen } from './screens.tsx';
import { ShipFace } from './ship.tsx';
import { money } from './text.ts';

const HOME = 'bay';
const AWAY = 'forge';
const IRON: GoodId = 'iron';
const PRICES = {
  [HOME]: { [TUTORIAL.good]: TUTORIAL.buyAt, [IRON]: 64 },
  [AWAY]: { [TUTORIAL.good]: TUTORIAL.sellAt, [IRON]: 41 },
} as unknown as State['prices']; // only the two goods this map trades

function practiceState(ship: ShipView, look: number, cash: number, now: number): State {
  return {
    now,
    season: { id: 0, endsAt: now + 7 * 24 * 3_600_000, planets: [{ id: HOME, name: '曙光港', x: 92, y: 228, size: 1 }, { id: AWAY, name: '鲁布拉', x: 204, y: 122, size: 1 }], goods: [TUTORIAL.good, IRON], coef: {}, depth: TUTORIAL.depth },
    me: { name: '', look, cash, profit: 0, tax: 0, trips: 0, tutorial: 'new', canTakeRelief: false },
    ships: [ship], prices: PRICES, flows: {}, funds: { [HOME]: 1, [AWAY]: 1 }, pirates: null, news: [], oldNews: [], inbound: { [HOME]: 0, [AWAY]: 0 }, traffic: [],
  };
}
const EMPTY: ShipView = { id: 0, hold: 0, engine: 0, weapon: 0, planet: HOME, flight: null, cargo: null, autoSell: 'ask', pirates: false, notes: [], lastSale: null };

export function Practice({ look: shipLook, busy, error, onDone }: { look: number; busy: boolean; error: string; onDone: () => void }) {
  const [ship, setShip] = useState(EMPTY);
  const [screen, setScreen] = useState<Screen>('map');
  const [look, setLook] = useState<PlanetId | null>(null);
  const [order, setOrder] = useState<Order>([]);
  const [warping, setWarping] = useState(false);
  const [sold, setSold] = useState(false);
  const [now, setNow] = useState(Date.now);

  const arriveAt = ship.flight?.arriveAt;
  useEffect(() => {
    if (!arriveAt) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= arriveAt) setShip((flying) => ({ ...flying, flight: null }));
    }, 200);
    return () => clearInterval(timer);
  }, [arriveAt]);

  if (sold) {
    return (
      <main className="app">
        <Head title={nameOf('鲁布拉')} cash={START_CASH} />
        <div className="body reveal">
          <ShipFace look={shipLook} size={148} /><p>{say('你的第一桶金', 'Your first fortune')}</p><CountUp value={START_CASH} />
          <div className="why"><p>{say(`老乔：路子你会了。本钱我收回，赚的 ${money(START_CASH)} 归你。`, `Old Joe: You've got it. I'll take my loan back; the ${money(START_CASH)} you made is yours.`)}</p>
            <p>{say('外面的星系有 8 到 10 个星球，一趟要飞 20 分钟到 8 小时，价格由所有玩家一起推动，不会每趟都赚。', 'Out there are 8 to 10 planets, 20 minutes to 8 hours apart. Everyone moves the prices, so not every trip will pay.')}</p></div>
        </div>
        <div className="sheet">{error && <p className="mid" role="alert">{error}</p>}<button className="btn main" disabled={busy} onClick={onDone}>{say('进入本周星系', "Enter this week's galaxy")}</button></div>
      </main>
    );
  }

  const state = practiceState(ship, shipLook, ship.cargo ? 0 : TUTORIAL.cash, now);
  const jump = () => {
    const departAt = Date.now();
    setNow(departAt);
    setShip({ ...ship, planet: AWAY, flight: { from: HOME, to: AWAY, departAt, arriveAt: departAt + TUTORIAL.seconds * 1000 }, cargo: { items: [{ good: TUTORIAL.good, qty: TUTORIAL.qty, cost: TUTORIAL.cash }], estimate: START_CASH, pay: null } });
    setScreen('map');
    setWarping(true);
    setTimeout(() => setWarping(false), 900);
  };
  const [step, hint] =
    screen === 'market' ? look === AWAY ? [2, say('鲁布拉的彗星冰贵得多。回到曙光港，在便宜的地方买', 'Comet ice costs far more here. Go back to Dawnport and buy where it is cheap')] : order.length ? [2, say('货舱装满了。点下面的「选目的地」', 'The hold is full. Tap Choose where to go')] : [2, say('彗星冰在这里便宜。点上面的「鲁布拉」比比价，再回来点「买」', 'Comet ice is cheap here. Tap Rubra above to compare, then come back and tap Buy')]
    : screen === 'dest' ? [3, say('鲁布拉缺冰，能卖高价。按住下面的按钮 1 秒，出发后不能反悔', 'Rubra pays well for ice. Hold the button for a second. There is no turning back')]
    : screen === 'reveal' ? [5, say('低价买、高价卖，差价就是你赚的。点「卖出」', 'Buy low, sell high, keep the difference. Tap Sell')]
    : ship.flight ? [4, say('飞行中，船在路上不能改道。这趟只要 10 秒', 'On the way, and it cannot change course. This trip takes only 10 seconds')]
    : ship.cargo ? [5, say('到了！点「收货」看看赚了多少', 'Arrived! Tap Unload to see what you made')]
    : [1, say(`老乔借你 ${money(TUTORIAL.cash)} 当本钱，先跑一趟练手。点「看市场」`, `Old Joe lends you ${money(TUTORIAL.cash)} for a practice trip. Tap See market`)];
  return (
    <main className="app">
      <div className="coach top-gap" role="status"><div className="row"><small>{say('曲速商人 · 新手引导', 'Warp Trader · First trip')} {step} / 5</small><button onClick={() => setLang(say('en', 'zh') as Lang)}>{say('English', '中文')}</button></div>{hint}</div>
      {screen === 'map' && <MapScreen practice {...{ state, ship, now }} busy={false} run={async () => false} onPlanet={(planet) => { if (!ship.cargo) { setLook(planet); setScreen('market'); } }} onReveal={() => setScreen('reveal')} />}
      {screen === 'market' && <Market practice {...{ state, ship, now, look }} onLook={setLook} order={order} onOrder={setOrder} onGo={() => setScreen('dest')} />}
      {screen === 'dest' && <Destinations practice {...{ state, ship, now, order }} busy={false} onBack={() => setScreen('market')} onJump={jump} />}
      {screen === 'reveal' && <Reveal practice {...{ state, ship }} busy={false} onSell={() => setSold(true)} onCarry={() => undefined} />}
      {screen === 'map' && !ship.cargo && <button className="skip" disabled={busy} onClick={onDone}>{say(`玩过了，跳过引导，直接拿 ${money(START_CASH)}`, `Played before? Skip this and take the ${money(START_CASH)}`)}</button>}
      {error && <p className="toast" role="alert">{error}</p>}
      {warping && <Warp />}
    </main>
  );
}
