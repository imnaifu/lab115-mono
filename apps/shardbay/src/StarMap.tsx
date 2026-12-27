import type { State } from '../server/src/api-types.ts';
import { isStation, planetOf, STATION, routePoint, type Planet, type PlanetId } from '../server/src/rules.ts';
import { EventBadge, PlanetArt } from './art.tsx';
import { nameOf, say } from './lang.ts';
import { Emblem, GloryPlace, ShipArt, ShipGlory } from './ship.tsx';

/** Few and small, spread over more than the map so the sky runs on behind the header. */
const STARS = Array.from({ length: 34 }, (_, i) => ({ x: -90 + ((i * 0.754877) % 1) * 474, y: -120 + ((i * 0.56984) % 1) * 600, r: 0.7 + (i % 3) * 0.25 }));
const LANES = ['#5f4170', '#a283b3', '#efe5f3'];
/** Ships between two planets, either way: one, a few, a crowd. */
const laneOf = (ships: number) => (ships >= 3 ? 2 : ships >= 2 ? 1 : 0);

function pathOf(a: Planet, b: Planet, done = 1): string {
  return `M${Array.from({ length: 25 }, (_, i) => routePoint(a, b, (i / 24) * done)).map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
}
/** A label on a strip of paper. */
function Strip({ x, y, text, rush }: { x: number; y: number; text: string; rush?: boolean }) {
  const width = [...text].reduce((sum, letter) => sum + (letter > '\u2e80' ? 11.5 : 5.8), 6);
  return <g className={`strip ${rush ? 'rush' : ''}`}><rect x={x - width / 2} y={y - 11} width={width} height="15" /><text x={x} y={y} textAnchor="middle">{text}</text></g>;
}

/** While a destination is being picked: what each planet promises, and the one chosen. */
export type Picking = { chosen: PlanetId; offers: { id: PlanetId; text: string; tone: string }[] };

export function StarMap({ state, now, onPlanet, picking }: { state: State; now: number; onPlanet: (id: PlanetId) => void; picking?: Picking }) {
  const { planets } = state.season;
  const at = (id: string) => planetOf(state.season, id);
  const doneOf = (flight: { departAt: number; arriveAt: number }) => Math.min(1, Math.max(0, (now - flight.departAt) / (flight.arriveAt - flight.departAt)));
  const mine = state.ships[0];
  const { medal } = state.me;
  // What is on there now, or else what is about to be.
  const eventOf = (id: string) => state.news.filter((item) => item.planet === id && item.endAt > now).sort((one, other) => one.startAt - other.startAt)[0];
  // One lane for every pair of planets with ships between them, whichever way its ships are going.
  const aloft = state.traffic.filter((flight) => flight.arriveAt > now);
  const lanes = planets.flatMap((a, i) => planets.slice(i + 1).map((b) => {
    const flights = aloft.filter(({ from, to }) => (from === a.id && to === b.id) || (from === b.id && to === a.id));
    return { a, b, ships: flights.length, pirates: flights.filter(({ craft }) => craft === 'pirate').length };
  }));
  const joins = ({ a, b }: { a: Planet; b: Planet }, one: string, other: string) => (a.id === one && b.id === other) || (a.id === other && b.id === one);
  const isMine = (lane: { a: Planet; b: Planet }) => !!mine.flight && joins(lane, mine.flight.from, mine.flight.to);
  const scaleOf = ({ id, size }: Planet) => (isStation(id) ? 0.36 : 0.16 + 0.18 * Math.sqrt(size));
  const home = at(mine.planet);
  // In port it lies beside the planet, on the side with more room: above, it would cover the name of whatever is next up.
  const berth = home.x > 147 ? -1 : 1;
  const done = mine.flight ? doneOf(mine.flight) : 0;
  const spot = mine.flight ? routePoint(at(mine.flight.from), home, done) : { x: home.x + berth * (40 * scaleOf(home) + (medal ? 25 : 19)), y: home.y - 4, angle: 0 };
  // From the planet it is at only, while picking: the rest would hide which way leads where.
  const shown = lanes.filter((lane) => (picking ? lane.a.id === mine.planet || lane.b.id === mine.planet : lane.ships > 0) && !isMine(lane));
  return (
    <svg viewBox={`0 0 294 ${picking ? 372 : 350}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={say('星图，航线越粗越亮，船越多', 'Star map; the thicker and brighter a lane, the more ships on it')}>
      {/* Around the station, the middle of the bay, wherever the ship is. */}
      {[225, 150, 75].map((radius, i) => <circle key={radius} cx={STATION.x} cy={STATION.y} r={radius} fill={['#30143b', '#371842', '#41204d'][i]} />)}
      {STARS.map(({ x, y, r }, i) => <circle key={i} cx={x} cy={y} r={r} fill="#efe5f3" />)}
      {picking && <path d={pathOf(home, at(picking.chosen))} fill="none" stroke="#f2e05a" strokeWidth="8" />}
      {[...shown].sort((one, other) => one.ships - other.ships).map(({ a, b, ships }) => <path key={`${a.id} ${b.id}`} d={picking && b.id === mine.planet ? pathOf(b, a) : pathOf(a, b)} fill="none" stroke={LANES[laneOf(ships)]} strokeWidth={[1.3, 2.1, 3][laneOf(ships)]} />)}
      {mine.flight && <><path d={pathOf(at(mine.flight.from), home)} fill="none" stroke="#2a1033" strokeWidth="7" /><path className="ahead" d={pathOf(at(mine.flight.from), home)} stroke="#f2e05a" /></>}
      {planets.map((planet) => {
        const scale = scaleOf(planet);
        const reach = 40 * scale;
        const rush = !picking && state.rushes.some((each) => each.planet === planet.id && each.endAt > now);
        // My ship beside the planet sends the marks to its other side.
        const event = picking ? undefined : eventOf(planet.id);
        const docked = !mine.flight && mine.planet === planet.id;
        const free = docked ? -berth : -1;
        const offer = picking?.offers.find(({ id }) => id === planet.id);
        const chosen = picking?.chosen === planet.id;
        const dead = !!picking && !offer;
        return (
          <g key={planet.id} transform={`translate(${planet.x} ${planet.y})`} className={`planet ${dead ? 'dead' : ''} ${dead && !docked ? 'faded' : ''}`} role="button" tabIndex={dead ? -1 : 0} aria-pressed={offer ? chosen : undefined} aria-disabled={dead || undefined}
            aria-label={offer ? `${nameOf(planet.name)} ${offer.text}` : say(`看${planet.name}的行情`, `Prices at ${nameOf(planet.name)}`)}
            onClick={() => { if (!dead) onPlanet(planet.id); }} onKeyDown={(press) => { if (press.key === 'Enter' && !dead) onPlanet(planet.id); }}>
            <circle r="24" fill="transparent" />
            {chosen && <circle r={reach + 5} fill="#1b0822" stroke="#f2e05a" strokeWidth="3" />}
            <g transform={`scale(${scale})`}><PlanetArt id={planet.id} /></g>
            <text className="name" y={reach + (chosen ? 18 : 13)} textAnchor="middle">{nameOf(planet.name)}</text>
            {offer && <text className={`offer ${offer.tone}`} y={reach + (chosen ? 34 : 29)} textAnchor="middle">{offer.text}</text>}
            {rush && <Strip x={0} y={-reach - 4} text={say('悬赏', 'Bounty')} rush />}
            {event && <g transform={`translate(${free * (reach + 8)} ${-reach * 0.5}) scale(.85)`}><EventBadge kind={event.kind} on={event.startAt <= now} /></g>}
          </g>
        );
      })}
      <g pointerEvents="none">
        {(picking ? shown : lanes).filter(({ pirates }) => pirates > 0).map((lane) => {
          // Out of the way of my own ship.
          const { x, y } = routePoint(lane.a, lane.b, isMine(lane) && Math.abs(done - 0.5) < 0.25 ? (done < 0.5 === (mine.flight!.from === lane.a.id) ? 0.78 : 0.22) : 0.5);
          return <g key={`${lane.a.id} ${lane.b.id}`} transform={`translate(${x} ${y})`} role="img" aria-label={say(`${lane.pirates} 艘海盗船`, `${lane.pirates} pirate ships`)}><g transform="scale(.72)"><Emblem craft="pirate" /></g><text className="count" x="10" y="5">{lane.pirates}</text></g>;
        })}
        {!picking && <><circle className="ping" cx={spot.x} cy={spot.y} r="17" /><circle className="ping late" cx={spot.x} cy={spot.y} r="17" /></>}
        <g transform={`translate(${spot.x} ${spot.y})`}>
          {medal ? <g transform="scale(.21)"><ShipGlory medal={medal} /></g> : <circle className="here" r="17" />}
          <g transform={`rotate(${spot.angle}) scale(${medal ? 0.25 : 0.3}) translate(-48 -32)`}><g className="sway"><ShipArt look={state.me.look} craft={mine.craft} burning={!!mine.flight} /></g></g>
          {medal && <g transform="scale(.21)"><GloryPlace medal={medal} small /></g>}
        </g>
      </g>
    </svg>
  );
}
