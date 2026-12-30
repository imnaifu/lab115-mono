import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShipView, State } from '../server/src/api-types.ts';
import type { GoodId, Item, PlanetId } from '../server/src/rules.ts';
import { SaveReminder, useSignedIn } from './account.tsx';
import { ApiError, forget, getState, messageOf, move } from './api.ts';
import { Inks, TabIcon, type Tab } from './art.tsx';
import { Guide, useFirstTrip } from './guide.tsx';
import { say, useLang } from './lang.ts';
import { Arrival, isCalm, Launch, Opening } from './scenes.tsx';
import { play } from './sound.ts';
import { eventOf, track } from './track.ts';
import { Destinations, MapScreen, Market, Me, Rank, Reveal, wantedAt, SeasonOver, Tips, type Order, type Run, type Screen } from './screens.tsx';

const HOUR = 3_600_000;
const POLL_MS = 60_000; // the server's world moves once a minute
const SCAN_MS = 700; // as long as .scan in styles.css

/** The server's state, refreshed while the page is visible, with a clock that follows the server's. */
function useGame() {
  const [state, setState] = useState<State | null>(null);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const skew = useRef(0);
  // Answers can come back out of order; an older one must not undo a newer one.
  const latest = useRef(0);
  const current = useRef<State | null>(null);
  const accept = useCallback((next: State) => {
    if (next.now < latest.current) return;
    latest.current = next.now;
    skew.current = next.now - Date.now();
    current.current = next;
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
      const [before, after] = [current.current, await move(action, body)];
      accept(after);
      const event = eventOf(action, before, after);
      if (event) track(event.name, event.data);
      forget();
      setError('');
      return true;
    } catch (problem) {
      const message = messageOf(problem);
      track('error', { action, code: problem instanceof ApiError ? problem.message : 'unknown' });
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

  // Ask again the moment one of my ships is due, instead of up to a minute later.
  const nextArrival = Math.min(...(state?.ships ?? []).map((ship) => ship.flight?.arriveAt ?? Infinity));
  useEffect(() => {
    if (!Number.isFinite(nextArrival)) return;
    const wait = nextArrival - Date.now() - skew.current;
    if (wait > 9 * HOUR) return;
    const timer = setTimeout(() => void refresh(), Math.max(500, wait + 150));
    return () => clearTimeout(timer);
  }, [nextArrival, refresh]);

  return { state, now, error, busy, run, refresh, setError };
}


/** Something aboard that can be handed over where the ship is. */
const unloadable = (state: State, { cargo, planet }: ShipView) => !!cargo && wantedAt(state, planet, cargo.items).length > 0;

export function App() {
  useLang();
  const { state, now, error, busy, run, refresh, setError } = useGame();
  const [screen, setScreen] = useState<Screen>('map');
  const [look, setLook] = useState<PlanetId | null>(null);
  const [order, setOrder] = useState<Order>([]);
  // `ready` from the press of the button until the server has answered, then `go`.
  const [launching, setLaunching] = useState<'ready' | 'go' | null>(null);
  const [docking, setDocking] = useState(false);
  // What was aboard before the crate that is being opened.
  const [opening, setOpening] = useState<Item[] | null>(null);
  // The landing whose scene has been shown: looking at the same cargo again goes straight to the figures.
  const docked = useRef<number | null>(0);
  const [scanning, setScanning] = useState(false);
  // Counts the refreshes asked for, so that screens with data of their own fetch it again too.
  const [asked, setAsked] = useState(0);
  // The guide's last words stay up after the first sale, until they are read.
  const [graduated, setGraduated] = useState(false);
  const trip = useFirstTrip(state, order);

  const [told, setTold] = useState('');
  useSignedIn(setTold);
  useEffect(() => {
    if (!told) return;
    const timer = setTimeout(() => setTold(''), 5000);
    return () => clearTimeout(timer);
  }, [told]);

  const newest = Math.max(0, ...(state?.news ?? []).map((item) => item.announceAt));

  useEffect(() => { if (error) play('error'); }, [error]);
  const heard = useRef(0);
  useEffect(() => {
    if (heard.current && newest > heard.current) play('news');
    heard.current = newest;
  }, [newest]);

  // Once per visit: whether people get as far as the market.
  const sawMarket = useRef(false);
  const isNew = state?.me.tutorial === 'new';
  useEffect(() => {
    if (screen !== 'market' || sawMarket.current) return;
    sawMarket.current = true;
    track('market', { newcomer: isNew });
  }, [screen, isNew]);

  // A new season or a landing elsewhere can pull the ground from under an open screen.
  const ship = state?.ships[0];
  useEffect(() => {
    if (!ship) return;
    if (screen === 'dest' && ship.flight) setScreen('map');
    if (screen === 'reveal' && (ship.flight || !unloadable(state, ship))) setScreen('map');
  }, [screen, ship, order]);

  if (!state || !ship) {
    return <main className="app splash">{error ? <><p>{error}</p><button className="main" onClick={() => location.reload()}>{say('再试一次', 'Try again')}</button></> : <p>{say('正在连接星际跑商…', 'Finding Star Trade…')}</p>}</main>;
  }

  const guided = state.me.tutorial === 'new';
  const named = trip && order.length === 1 && order[0].good === trip.good ? trip.to : undefined;

  const launch = async (action: string, body?: object) => {
    if (!(await run(action, body))) return setLaunching(null);
    setOrder([]);
    setScreen('map');
    setLaunching('go');
  };
  const unload = () => {
    if (isCalm() || docked.current === ship.battery.at) return setScreen('reveal');
    docked.current = ship.battery.at;
    setDocking(true);
  };
  const sell = async (good?: GoodId) => {
    const last = !good || (ship.cargo && wantedAt(state, ship.planet, ship.cargo.items).length === 1);
    const sold = await run('sell', { ship: ship.id, good });
    if (sold) play('coin');
    if (sold && guided) setGraduated(true);
    if (sold && last) openMarket(null);
  };
  const buyCrate = async () => {
    const before = ship.cargo?.items ?? [];
    // Without the scene the market says what came out.
    if (await run('crate', { ship: ship.id })) isCalm() ? play('upgrade') : setOpening(before);
  };
  // Tapping the tab that is already open brings its data up to date and leaves everything else as it was.
  const tab = async (next: Tab) => {
    if (next !== screen) { setLook(null); setScreen(next); return; }
    if (scanning) return;
    setScanning(true);
    forget();
    setAsked((count) => count + 1);
    // Even an instant answer lets the sweep finish once.
    await Promise.all([refresh(), new Promise((done) => setTimeout(done, SCAN_MS))]);
    setScanning(false);
  };
  const openMarket = (planet: PlanetId | null) => { setLook(planet); setScreen('market'); };
  const waiting = state.ships.some((each) => unloadable(state, each) && !each.flight);

  return (
    <main className={launching === 'ready' ? 'app launching' : 'app'}>
      <Inks />
      {(guided || graduated) && <Guide {...{ state, ship, screen, look, order, trip, named, busy }} done={!guided} onEnd={() => { setGraduated(false); if (guided) { track('guide_skip', { screen }); void run('tutorial'); } }} />}
      {screen === 'map' && !guided && !graduated && <SaveReminder state={state} onOpen={() => setScreen('me')} />}
      {(screen === 'map' || screen === 'market' || screen === 'rank' || screen === 'me') && <Tips key={screen} {...{ state, ship, now }} tab={screen} />}
      {screen === 'map' && <MapScreen {...{ state, ship, now, busy, run }} onPlanet={openMarket} onReveal={unload} />}
      {screen === 'market' && <Market {...{ state, ship, now, asked, busy }} onCrate={() => void buyCrate()} hint={trip?.good} look={look} onLook={setLook} order={order} onOrder={setOrder} onGo={() => setScreen('dest')} />}
      {/* Not for the moment between taking off and the screen changing: the prices are gone by then. */}
      {screen === 'dest' && !ship.flight && <Destinations {...{ state, ship, now, busy, order, guided }} suggested={named} onBack={() => openMarket(null)} onHolding={(holding) => setLaunching(holding ? 'ready' : null)} onLaunch={(body) => void launch('depart', body)} />}
      {screen === 'reveal' && ship.cargo && !ship.flight && <Reveal {...{ state, ship, now, busy }} onSell={(good) => void sell(good)} onCarry={() => openMarket(null)} />}
      {screen === 'rank' && <Rank {...{ state, now, asked }} />}
      {screen === 'me' && <Me {...{ state, busy, run, now }} />}
      {told && !error && <button className="toast told" role="status" onClick={() => setTold('')}>{told}</button>}
      {error && <button className="toast" role="alert" onClick={() => setError('')}>{error}</button>}
      {screen !== 'dest' && screen !== 'reveal' && (
        <nav className="tabs">
          {([['map', say('星图', 'Map')], ['market', say('市场', 'Market')], ['rank', say('榜单', 'Ranks')], ['me', say('我的', 'Me')]] as const).map(([id, label]) => (
            <button key={id} aria-current={id === screen ? 'page' : undefined} className={scanning && id === screen ? 'busy' : undefined} onClick={() => void tab(id)}><TabIcon tab={id} />{label}{id === 'map' && id !== screen && waiting && <em />}</button>
          ))}
        </nav>
      )}
      {scanning && <div className="scan" role="status" aria-label={say('正在刷新', 'Refreshing')} />}
      {launching && <Launch {...{ state, ship }} phase={launching} onEnd={() => setLaunching(null)} />}
      {docking && <Arrival {...{ state, ship }} onLanded={() => setScreen('reveal')} onEnd={() => setDocking(false)} />}
      {opening && <Opening before={opening} after={ship.cargo?.items ?? []} onEnd={() => setOpening(null)} />}
      <SeasonOver {...{ state, run }} />
    </main>
  );
}

