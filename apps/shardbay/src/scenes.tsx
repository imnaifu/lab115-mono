// Short scenes over the whole page: the ship taking off, coming in with its cargo, and a crate being opened. Everything in
// them is drawn from the game's own ships, planets and goods; styles.css does all the moving, so whoever
// asks their phone for less motion sees none of them.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Note, ShipView, State } from '../server/src/api-types.ts';
import { CRATE, GOODS, LOOKS, type Craft, type Item } from '../server/src/rules.ts';
import { GoodIcon, PlanetArt } from './art.tsx';
import { ShipArt, ShipGlory } from './ship.tsx';
import { play } from './sound.ts';
import { boxes, say } from './lang.ts';
import { noteText } from './text.ts';

/** Milliseconds each part takes. The page hands them to the styles, so that they are only written here. */
const TIMES = { launch: 1800, robbery: 1600, dock: 1300, fade: 250, rattle: 1100, show: 2200 };
export const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The same sky every time, spread evenly without rows. */
const SKY = Array.from({ length: 34 }, (_, i) => ({ x: -170 + ((i * 0.754877) % 1) * 340, y: -330 + ((i * 0.56984) % 1) * 660 }));
/** Stars while the ship stands still, and the lines they are drawn out into when it goes. */
const Sky = () => (
  <>
    <g className="stars">{SKY.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={0.8 + (i % 3) * 0.4} />)}</g>
    <g transform="rotate(-10)"><g className="streaks">{SKY.map(({ y }, i) => <path key={i} d={`M300 ${y}h${70 + (i % 5) * 34}`} style={{ animationDelay: `${-(i * 0.754877 % 1) * 0.5}s` }} />)}</g></g>
  </>
);
const Puffs = () => <g className="puffs">{[[-34, 10, 9], [-46, -8, 7], [-28, 22, 7], [-56, 6, 10], [-40, 18, 6]].map(([x, y, r], i) => <circle key={i} r={r} style={{ '--x': `${x}px`, '--y': `${y}px`, '--i': i } as CSSProperties} />)}</g>;
/** Around its own middle, nose to the right. */
const Hull = ({ look, craft, medal }: { look: number; craft: Craft | null; medal?: number | null }) => (
  <>{medal && <g transform="scale(.9)"><ShipGlory medal={medal} /></g>}<g transform="scale(1.35) translate(-48 -32)"><ShipArt look={look} craft={craft} /></g></>
);
const Frame = ({ children }: { children: ReactNode }) => <svg viewBox="-150 -295 300 590" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">{children}</svg>;

/**
 * `ready` while the button is held and until the server has answered, `go` once the ship is really off.
 * One scene for both, so that nothing jumps in between.
 */
export function Launch({ state, ship, phase, onEnd }: { state: State; ship: ShipView; phase: 'ready' | 'go'; onEnd: () => void }) {
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (phase !== 'go') return;
    play('warp');
    const timer = setTimeout(() => end.current(), isCalm() ? 0 : TIMES.launch);
    return () => clearTimeout(timer);
  }, [phase]);
  return (
    <div className={`scene launch ${phase}`} aria-hidden="true" onClick={onEnd} style={{ '--long': `${TIMES.launch}ms` } as CSSProperties}>
      <Frame>
        <Sky />
        {/* High enough to stay clear of the sheet with the button. Once it is off, `planet` is where it is going. */}
        <g transform="translate(0 -30)"><g className="ground"><g transform="scale(1.5)"><PlanetArt id={ship.flight?.from ?? ship.planet} /></g></g></g>
        <g transform="translate(0 -122)"><g className="craft"><Puffs /><g className="shake"><Hull look={state.me.look} craft={ship.craft} medal={state.me.medal} /></g></g></g>
      </Frame>
    </div>
  );
}

type Robbery = Extract<Note, { kind: 'plundered' | 'raided' }>;
/** The other ship as it looks, if it is still about; or else one that always looks the same for that name. */
function otherShip(state: State, { kind, who }: Robbery): { look: number; craft: Craft | null } {
  const seen = state.traffic.find(({ name }) => name === who);
  return { look: seen?.look ?? [...who].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) % LOOKS, 7), craft: kind === 'plundered' ? 'pirate' : seen ? seen.craft : 'freighter' };
}
/** What came of the trip: whoever robbed it, or was robbed by it, passes first; then it sets down. */
export function Arrival({ state, ship, onLanded, onEnd }: { state: State; ship: ShipView; onLanded: () => void; onEnd: () => void }) {
  // As it was when the scene began: a refresh in the middle doesn't change the story.
  const { current: told } = useRef(ship.notes.filter((note): note is Robbery => note.kind === 'plundered' || note.kind === 'raided'));
  const kind = told[0]?.kind;
  const late = kind ? TIMES.robbery : 0;
  const total = late + TIMES.dock;
  const act = useRef({ onLanded, onEnd });
  act.current = { onLanded, onEnd };
  useEffect(() => {
    const steps = [
      ...(kind ? [setTimeout(() => play(kind === 'plundered' ? 'alarm' : 'coin'), TIMES.robbery * 0.3)] : []),
      setTimeout(() => play('land'), late + 300),
      // The figures start to count as this fades.
      setTimeout(() => act.current.onLanded(), total - TIMES.fade),
      setTimeout(() => act.current.onEnd(), total),
    ];
    return () => steps.forEach(clearTimeout);
  }, [kind, late, total]);
  const crates = told.flatMap(({ goods }) => goods.flatMap(({ good, qty }) => Array.from({ length: Math.min(3, qty) }, () => good))).slice(0, 6);
  return (
    <div className={`scene arrival ${kind ?? ''}`} aria-hidden="true" onClick={() => { onLanded(); onEnd(); }} style={{ '--late': `${late}ms`, '--rob': `${TIMES.robbery}ms`, '--total': `${total}ms`, '--fade': `${TIMES.fade}ms` } as CSSProperties}>
      <Frame>
        <Sky />
        <g transform="translate(0 106)"><g className="ground"><g transform="scale(2.2)"><PlanetArt id={ship.planet} /></g></g></g>
        {told[0] && <g transform="translate(0 -136)"><g className="other"><Hull {...otherShip(state, told[0])} /></g></g>}
        <g transform="translate(0 -30)"><g className="craft"><g className="touch"><Puffs /><g className="shake"><Hull look={state.me.look} craft={ship.craft} medal={state.me.medal} /></g></g></g></g>
        {crates.map((good, i) => <g key={i} className="loot" style={{ '--i': i } as CSSProperties}><rect x="-12" y="-12" width="24" height="24" rx="3" fill="#3b1b46" stroke="#efe5f3" strokeWidth="1.6" /><g transform="translate(-9 -9)"><GoodIcon good={good} size={18} /></g></g>)}
      </Frame>
      {told.length > 0 && <p>{told.slice(0, 3).map((note, i) => <b key={i}>{noteText(note)}</b>)}</p>}
    </div>
  );
}

const BEAMS = Array.from({ length: 12 }, (_, i) => `rotate(${i * 30})`);
/** A crate from customs: it rattles, the lid flies off, and up comes what was inside. */
export function Opening({ before, after, onEnd }: { before: Item[]; after: Item[]; onEnd: () => void }) {
  // Kept from when the scene began, like the notes above.
  const { current: found } = useRef(after.flatMap(({ good, qty }) => { const more = qty - (before.find((item) => item.good === good)?.qty ?? 0); return more > 0 ? [{ good, qty: more }] : []; })[0]);
  const end = useRef(onEnd);
  end.current = onEnd;
  // Well above what it cost, by what it is usually worth rather than by what anybody pays today: that is for the player to find out.
  const lucky = !!found && GOODS[found.good].base * found.qty >= CRATE.price * 1.5;
  useEffect(() => {
    if (!found) return end.current();
    play('charge');
    const steps = [setTimeout(() => play(lucky ? 'profit' : 'loss'), TIMES.rattle), setTimeout(() => end.current(), TIMES.rattle + TIMES.show)];
    return () => steps.forEach(clearTimeout);
  }, [found, lucky]);
  if (!found) return null;
  return (
    <div className={`scene opening ${lucky ? 'lucky' : ''}`} role="status" onClick={onEnd} style={{ '--rattle': `${TIMES.rattle}ms`, '--show': `${TIMES.show}ms`, '--fade': `${TIMES.fade}ms` } as CSSProperties}>
      <Frame>
        <Sky />
        <g transform="translate(0 -70)"><g className="beams">{BEAMS.map((turn) => <path key={turn} d="M-9 -190L0 0L9 -190Z" transform={turn} />)}</g></g>
        <g transform="translate(0 40)"><g className="box">
          <path d="M-62 -40H62V48H-62Z" className="wood" /><path d="M-62 -12H62M-62 20H62M-40 -40V48M40 -40V48" className="slats" />
          <g className="lid"><path d="M-68 -58H68V-38H-68Z" className="wood" /></g>
          <g className="tape"><path d="M-68 -30L68 28V42L-68 -16Z" /></g>
        </g></g>
        <g transform="translate(0 -70)"><g className="prize"><circle r="50" /><g transform="translate(-34 -34)"><GoodIcon good={found.good} plain size={68} /></g></g></g>
      </Frame>
      <p><b>{boxes(found.qty, found.good)}</b><small>{lucky ? say('好货！运到缺它的地方卖', 'A good one! Take it where it is needed') : say('不算值钱，看看哪里缺它', 'Not much luck. See who needs it')}</small></p>
    </div>
  );
}
