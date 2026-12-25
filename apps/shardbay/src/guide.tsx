// The newcomer's guide: a strip above the real game, in this week's real galaxy, saying what to press
// next until the first cargo is sold. It suggests the shortest trip that should pay (firstTrip).
import { useRef } from 'react';
import type { ShipView, State } from '../server/src/api-types.ts';
import { firstTrip, planetOf, type Trip } from '../server/src/rules.ts';
import { goodName, nameOf, say } from './lang.ts';
import { planTrip, type Order, type Screen } from './screens.tsx';
import { clock, duration, money } from './text.ts';

const HOUR = 3_600_000;
const FRESH_MS = 10 * 60_000;

/** The suggestion, kept for ten minutes so that it doesn't change under the reader's thumb. */
export function useFirstTrip(state: State | null, order: Order): Trip | null {
  const kept = useRef<{ season: number; planet: string; at: number; trip: Trip | null } | null>(null);
  const ship = state?.ships[0];
  if (!state || !ship || state.me.tutorial === 'done' || ship.flight || ship.cargo) return null;
  const { current } = kept;
  if (!current || current.season !== state.season.id || current.planet !== ship.planet || (!order.length && state.now - current.at > FRESH_MS)) {
    kept.current = { season: state.season.id, planet: ship.planet, at: state.now, trip: firstTrip(state, ship, state.me.cash) };
  }
  return kept.current!.trip;
}

export function Guide({ state, ship, screen, look, order, now, trip, named, done, busy, onEnd }: {
  state: State; ship: ShipView; screen: Screen; look: string | null; order: Order; now: number; trip: Trip | null; /** Where the suggestion goes, when it was taken. */ named?: string; done: boolean; busy: boolean; onEnd: () => void;
}) {
  const nameAt = (id: string) => nameOf(planetOf(state.season, id).name);
  const [step, text] = ((): [number, string] => {
    if (done) return [5, say('第一趟完成！价格由所有玩家一起推动，不是每趟都赚，多比比价再出发', 'First trip done! Everyone moves the prices, so not every trip pays. Compare before you fly')];
    if (screen === 'reveal') return [5, say('低价买、高价卖，差价就是你赚的。点「卖出」', 'Buy low, sell high, keep the difference. Tap Sell')];
    if (ship.flight) return [4, say(`在飞了，${clock(ship.flight.arriveAt)} 到。可以关掉页面，到时回来收货`, `On the way, landing ${clock(ship.flight.arriveAt)}. You can close this page and come back then`)];
    if (ship.cargo && screen === 'map') return [5, say('到了！点「收货」看看赚了多少', 'You have landed! Tap Unload to see how you did')];
    if (screen === 'dest') {
      const { easy } = planTrip(state, ship, order, now, named);
      return [3, easy.gain > 0
        ? say(`去${easy.planet.name}能赚，只飞 ${duration(easy.hours * HOUR)}，近的先试。按住下面的按钮 1 秒`, `${nameOf(easy.planet.name)} pays and is close, ${duration(easy.hours * HOUR)} away. Hold the button below for a second`)
        : say('这批货现在去哪都不赚。点左上角返回，换一种货', 'This cargo pays nowhere right now. Go back and pick another good')];
    }
    if (screen !== 'market') return [1, say(`欢迎来到碎星湾。你有 ${money(state.me.cash)} 和一条小船。先买货：点「${screen === 'map' ? '看市场' : '市场'}」`, `Welcome to Shardbay. You have ${money(state.me.cash)} and a small ship. First, cargo: tap ${screen === 'map' ? 'Open the market' : 'Market'}`)];
    if (look && look !== ship.planet) return [2, say(`船停在${nameAt(ship.planet)}，要回那里才能买货。点「回去」`, `Your ship is at ${nameAt(ship.planet)}: you can only buy there. Tap Go there`)];
    if (order.length) return [2, say('装好了。点「选目的地」', 'Loaded. Tap Pick destination')];
    if (!trip) return [2, say('蓝色的货比别处便宜。点一种，再点「装满」', 'Goods in blue are cheaper here than elsewhere. Tap one, then Fill')];
    return [2, say(`${goodName(trip.good)}运到${nameAt(trip.to)}能赚钱，只飞 ${duration(trip.hours * HOUR)}。点它，再点「装满」`, `Take ${goodName(trip.good)} to ${nameAt(trip.to)}: it pays, and it's only ${duration(trip.hours * HOUR)} away. Tap it, then Fill`)];
  })();
  return (
    <aside className="guide" role="status">
      <p>{text}</p>
      <div><span className="steps" role="img" aria-label={say(`第 ${step} 步，共 5 步`, `Step ${step} of 5`)}>{[1, 2, 3, 4, 5].map((each) => <i key={each} className={each <= step ? 'on' : ''} />)}</span><button disabled={busy} onClick={onEnd}>{done ? say('知道了', 'Got it') : say('跳过', 'Skip')}</button></div>
    </aside>
  );
}
