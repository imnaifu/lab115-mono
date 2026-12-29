// The newcomer's guide: a strip above the real game, in this week's real galaxy, saying what to press
// next until the first cargo is sold. The server suggests the shortest trip that should pay (firstTrip): the page doesn't know other planets' prices.
import { useRef } from 'react';
import type { ShipView, State } from '../server/src/api-types.ts';
import { planetOf } from '../server/src/rules.ts';
import { goodName, nameOf, say } from './lang.ts';
import { type Order, type Screen } from './screens.tsx';
import { clock, duration, money } from './text.ts';

type Trip = NonNullable<State['firstTrip']>;
const HOUR = 3_600_000;
const FRESH_MS = 10 * 60_000;

/** The suggestion, kept for ten minutes so that it doesn't change under the reader's thumb. */
export function useFirstTrip(state: State | null, order: Order): Trip | null {
  const kept = useRef<{ season: number; planet: string; at: number; trip: Trip | null } | null>(null);
  const ship = state?.ships[0];
  if (!state || !ship || state.me.tutorial === 'done' || ship.flight || ship.cargo) return null;
  const { current } = kept;
  if (!current || current.season !== state.season.id || current.planet !== ship.planet || (!order.length && state.now - current.at > FRESH_MS)) {
    kept.current = { season: state.season.id, planet: ship.planet, at: state.now, trip: state.firstTrip };
  }
  return kept.current!.trip;
}

export function Guide({ state, ship, screen, look, order, trip, named, done, busy, onEnd }: {
  state: State; ship: ShipView; screen: Screen; look: string | null; order: Order; trip: Trip | null; /** Where the suggestion goes, when it was taken. */ named?: string; done: boolean; busy: boolean; onEnd: () => void;
}) {
  const nameAt = (id: string) => nameOf(planetOf(state.season, id).name);
  const [step, text] = ((): [number, string] => {
    if (done) return [5, say('第一趟完成！价格由所有玩家一起推动，不是每趟都赚。记住各地的价格，下一趟自己挑', 'First trip done! Everyone moves the prices, so not every trip pays. Remember what each planet paid: the next trip is your call')];
    if (screen === 'reveal') return [5, say('低价买、高价卖，差价就是你赚的。点「卖出」', 'Buy low, sell high, keep the difference. Tap Sell')];
    if (ship.flight) return [4, say(`在飞了，${clock(ship.flight.arriveAt)} 到。可以关掉页面，到时回来卸货`, `On the way, landing ${clock(ship.flight.arriveAt)}. You can close this page and come back then`)];
    if (ship.cargo && screen === 'map') return [5, say('到了！点「卸货」看看赚了多少', 'You have landed! Tap Unload to see how you did')];
    if (screen === 'dest') {
      return [3, named && trip
        ? say(`去${nameAt(named)}多半能赚，只飞 ${duration(trip.hours * HOUR)}。按住下面的按钮 1 秒`, `${nameAt(named)} should pay and is close, ${duration(trip.hours * HOUR)} away. Hold the button below for a second`)
        : say('挑一个标着「需求」的近处，那里通常卖得贵。按住下面的按钮 1 秒', 'Pick somewhere near that needs it: it usually pays more there. Hold the button below for a second')];
    }
    if (screen !== 'market') return [1, say(`欢迎来到星际跑商。你有 ${money(state.me.cash)} 和一条小船。先买货：点「${screen === 'map' ? '看市场' : '市场'}」`, `Welcome to Star Trade. You have ${money(state.me.cash)} and a small ship. First, cargo: tap ${screen === 'map' ? 'Open the market' : 'Market'}`)];
    if (look && look !== ship.planet) return [2, say(`船停在${nameAt(ship.planet)}，要回那里才能买货。点「回去」`, `Your ship is at ${nameAt(ship.planet)}: you can only buy there. Tap Go back`)];
    if (order.length) return [2, say('装好了。点「选目的地」', 'Loaded. Tap Pick destination')];
    if (!trip) return [2, say('标着「生产」的货在这里通常便宜。点一种，再点「装满」', 'Goods made here are usually cheap. Tap one, then Fill')];
    return [2, say(`${goodName(trip.good)}运到${nameAt(trip.to)}多半能赚，只飞 ${duration(trip.hours * HOUR)}。点它，再点「装满」`, `Take ${goodName(trip.good)} to ${nameAt(trip.to)}: it should pay, and it's only ${duration(trip.hours * HOUR)} away. Tap it, then Fill`)];
  })();
  return (
    <aside className="guide" role="status">
      <p>{text}</p>
      <div><span className="steps" role="img" aria-label={say(`第 ${step} 步，共 5 步`, `Step ${step} of 5`)}>{[1, 2, 3, 4, 5].map((each) => <i key={each} className={each <= step ? 'on' : ''} />)}</span><button disabled={busy} onClick={onEnd}>{done ? say('知道了', 'Got it') : say('跳过', 'Skip')}</button></div>
    </aside>
  );
}
