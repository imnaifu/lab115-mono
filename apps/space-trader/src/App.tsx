import { useCallback, useEffect, useRef, useState } from 'react';
import type { State } from '../server/src/api-types.ts';
import type { GoodId, PlanetId } from '../server/src/rules.ts';
import { getState, messageOf, move } from './api.ts';
import { TabIcon, type Tab } from './art.tsx';
import { say, useLang } from './lang.ts';
import { Practice } from './Practice.tsx';
import { play } from './sound.ts';
import { Destinations, MapScreen, Market, Me, NewsScreen, Rank, Reveal, Warp, type Order, type Run, type Screen } from './screens.tsx';

const HOUR = 3_600_000;
const POLL_MS = 15_000;

/** The server's state, refreshed while the page is visible, with a clock that follows the server's. */
function useGame() {
  const [state, setState] = useState<State | null>(null);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const skew = useRef(0);
  // Answers can come back out of order; an older one must not undo a newer one.
  const latest = useRef(0);
  const accept = useCallback((next: State) => {
    if (next.now < latest.current) return;
    latest.current = next.now;
    skew.current = next.now - Date.now();
    setState(next);
    setNow(next.now);
  }, []);
  const refresh = useCallback(async () => {
    try {
      accept(await getState());
      setError('');
    } catch (problem) {
      setError(messageOf(problem));
    }
  }, [accept]);
  const running = useRef(false);
  const run: Run = useCallback(async (action, body) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    try {
      accept(await move(action, body));
      setError('');
      return true;
    } catch (problem) {
      const message = messageOf(problem);
      await refresh();
      setError(message);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [accept, refresh]);

  useEffect(() => {
    void refresh();
    const poll = setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);
    const second = setInterval(() => setNow(Date.now() + skew.current), 1000);
    const wake = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', wake);
    return () => { clearInterval(poll); clearInterval(second); document.removeEventListener('visibilitychange', wake); };
  }, [refresh]);

  // Ask again the moment one of my ships is due, instead of up to 15 seconds later.
  const nextArrival = Math.min(...(state?.ships ?? []).map((ship) => ship.flight?.arriveAt ?? Infinity));
  useEffect(() => {
    if (!Number.isFinite(nextArrival)) return;
    const wait = nextArrival - Date.now() - skew.current;
    if (wait > 9 * HOUR) return;
    const timer = setTimeout(() => void refresh(), Math.max(500, wait + 150));
    return () => clearTimeout(timer);
  }, [nextArrival, refresh]);

  return { state, now, error, busy, run, setError };
}

/** Where the browser keeps the time of the newest story read, for the dot on the tab. */
const NEWS_READ = 'space-trader-news-read';

export function App() {
  useLang();
  const { state, now, error, busy, run, setError } = useGame();
  const [screen, setScreen] = useState<Screen>('map');
  const [look, setLook] = useState<PlanetId | null>(null);
  const [order, setOrder] = useState<Order>([]);
  const [warping, setWarping] = useState(false);

  const newest = state?.news[0]?.announceAt ?? 0;
  const [readUpTo, setReadUpTo] = useState(() => Number(localStorage.getItem(NEWS_READ)) || 0);
  useEffect(() => {
    if (screen !== 'news' || newest <= readUpTo) return;
    localStorage.setItem(NEWS_READ, String(newest));
    setReadUpTo(newest);
  }, [screen, newest, readUpTo]);

  useEffect(() => { if (error) play('error'); }, [error]);
  const heard = useRef(0);
  useEffect(() => {
    if (heard.current && newest > heard.current) play('news');
    heard.current = newest;
  }, [newest]);

  // A new week or a landing elsewhere can pull the ground from under an open screen.
  const ship = state?.ships[0];
  useEffect(() => {
    if (!ship) return;
    if (screen === 'dest' && (ship.flight || (!ship.cargo && !order.length))) setScreen('map');
    if (screen === 'reveal' && (ship.flight || !ship.cargo)) setScreen('map');
  }, [screen, ship, order]);

  if (!state || !ship) {
    return <main className="app splash">{error ? <><p>{error}</p><button className="btn main" onClick={() => location.reload()}>{say('再试一次', 'Try again')}</button></> : <p className="mid">{say('正在连接星系…', 'Finding the galaxy…')}</p>}</main>;
  }

  if (state.me.tutorial === 'new') return <Practice look={state.me.look} busy={busy} error={error} onDone={() => void run('tutorial')} />;

  const jump = async (action: string, body?: object) => {
    if (!(await run(action, body))) return;
    setOrder([]);
    setScreen('map');
    setWarping(true);
    setTimeout(() => setWarping(false), 900);
  };
  const sell = async (good?: GoodId) => {
    const last = !good || ship.cargo?.items.length === 1;
    const sold = await run('sell', { ship: ship.id, good });
    if (sold) play('coin');
    if (sold && last) {
      setLook(null);
      setScreen(ship.cargo?.pay === null ? 'market' : 'map');
    }
  };
  const tab = (next: Tab) => { setLook(null); setScreen(next); };
  const openMarket = (planet: PlanetId | null) => { setLook(planet); setScreen('market'); };
  const waiting = state.ships.some((each) => each.pirates || (each.cargo && !each.flight));

  return (
    <main className="app">
      {screen === 'map' && <MapScreen {...{ state, ship, now, busy, run }} onPlanet={openMarket} onReveal={() => setScreen('reveal')} onNews={() => tab('news')} />}
      {screen === 'news' && <NewsScreen {...{ state, now }} onPlanet={openMarket} />}
      {screen === 'market' && <Market {...{ state, ship, now }} look={look} onLook={setLook} order={order} onOrder={setOrder} onGo={() => setScreen('dest')} />}
      {screen === 'dest' && (ship.cargo || order.length > 0) && <Destinations {...{ state, ship, now, busy, order }} onBack={() => setScreen('market')} onJump={(body) => void jump('depart', body)} />}
      {screen === 'reveal' && ship.cargo && <Reveal {...{ state, ship, busy }} onSell={(good) => void sell(good)} onCarry={() => openMarket(null)} />}
      {screen === 'rank' && <Rank {...{ state, now }} />}
      {screen === 'me' && <Me {...{ state, busy, run, now }} />}
      {error && <button className="toast" role="alert" onClick={() => setError('')}>{error}</button>}
      {screen !== 'dest' && screen !== 'reveal' && (
        <nav className="tabs">
          {([['map', say('星图', 'Map')], ['market', say('市场', 'Market')], ['news', say('新闻', 'News')], ['rank', say('榜单', 'Ranks')], ['me', say('我的', 'Me')]] as const).map(([id, label]) => (
            <button key={id} aria-current={id === screen ? 'page' : undefined} onClick={() => tab(id)}><TabIcon tab={id} />{label}{id !== screen && ((id === 'map' && waiting) || (id === 'news' && newest > readUpTo)) && <em />}</button>
          ))}
        </nav>
      )}
      {warping && <Warp />}
    </main>
  );
}

