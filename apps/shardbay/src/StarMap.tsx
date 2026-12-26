import type { State } from '../server/src/api-types.ts';
import { isEvent, isStation, planetOf, STATION, routePoint, type Planet } from '../server/src/rules.ts';
import { EventBadge, PirateBadge, PlanetArt } from './art.tsx';
import { nameOf, say } from './lang.ts';
import { honourOf, ShipArt, ShipGlory } from './ship.tsx';

/** Few and small, spread over more than the map so the sky runs on behind the header. */
const STARS = Array.from({ length: 34 }, (_, i) => ({ x: -90 + ((i * 0.754877) % 1) * 474, y: -120 + ((i * 0.56984) % 1) * 600, r: 0.7 + (i % 3) * 0.25 }));
const LANES = ['#7d5a8c', '#3fb8a6', '#f2e05a'];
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

export function StarMap({ state, now, onPlanet }: { state: State; now: number; onPlanet: (id: string) => void }) {
  const { planets } = state.season;
  const at = (id: string) => planetOf(state.season, id);
  const doneOf = (flight: { departAt: number; arriveAt: number }) => Math.min(1, Math.max(0, (now - flight.departAt) / (flight.arriveAt - flight.departAt)));
  const mine = state.ships[0];
  const { medal } = state.me;
  // What is on there now, or else what is about to be.
  const eventOf = (id: string) => state.news.filter(isEvent).filter((item) => item.planet === id && item.endAt > now).sort((one, other) => one.startAt - other.startAt)[0];
  // One lane for every pair of planets with ships between them, whichever way its ships are going. Mine counts, and runs the way I fly.
  const aloft = [...state.traffic.filter((flight) => flight.arriveAt > now), ...(mine.flight ? [mine.flight] : [])];
  const lanes = planets.flatMap((a, i) => planets.slice(i + 1).map((b) => ({ a, b, ships: aloft.filter(({ from, to }) => (from === a.id && to === b.id) || (from === b.id && to === a.id)).length })));
  const isMine = ({ a, b }: { a: Planet; b: Planet }) => !!mine.flight && [mine.flight.from, mine.flight.to].every((id) => id === a.id || id === b.id);
  const myLane = LANES[laneOf(lanes.find(isMine)?.ships ?? 0)];
  const scaleOf = ({ id, size }: Planet) => (isStation(id) ? 0.36 : 0.16 + 0.18 * Math.sqrt(size));
  const home = at(mine.planet);
  // In port it lies beside the planet, on the side with more room: above, it would cover the name of whatever is next up.
  const berth = home.x > 147 ? -1 : 1;
  const spot = mine.flight ? routePoint(at(mine.flight.from), home, doneOf(mine.flight)) : { x: home.x + berth * (40 * scaleOf(home) + 18), y: home.y - 4, angle: 0 };
  return (
    <svg viewBox="0 0 294 350" preserveAspectRatio="xMidYMid meet" role="group" aria-label={say('星图，航线颜色表示船多船少', 'Star map; lane colours show how many ships are on them')}>
      {/* Around the station, the middle of the bay, wherever the ship is. */}
      {[225, 150, 75].map((radius, i) => <circle key={radius} cx={STATION.x} cy={STATION.y} r={radius} fill={['#30143b', '#371842', '#41204d'][i]} />)}
      {STARS.map(({ x, y, r }, i) => <circle key={i} cx={x} cy={y} r={r} fill="#efe5f3" />)}
      {lanes.filter((lane) => lane.ships > 0 && !isMine(lane)).sort((one, other) => one.ships - other.ships).map(({ a, b, ships }) => <path key={`${a.id} ${b.id}`} d={pathOf(a, b)} fill="none" stroke={LANES[laneOf(ships)]} strokeWidth={[1.3, 1.6, 2][laneOf(ships)]} />)}
      {mine.flight && <g stroke={myLane}><path className="ahead" d={pathOf(at(mine.flight.from), home)} /><path d={pathOf(at(mine.flight.from), home, doneOf(mine.flight))} fill="none" strokeWidth="4.5" /></g>}
      {planets.map((planet) => {
        const scale = scaleOf(planet);
        const pirates = state.pirates?.planet === planet.id;
        const reach = 40 * scale;
        const rush = state.rushes.some((each) => each.planet === planet.id && each.endAt > now);
        // My ship beside the planet sends the marks to its other side; a label above it sends the pirates to the side.
        const event = eventOf(planet.id);
        const docked = !mine.flight && mine.planet === planet.id;
        const free = docked ? -berth : -1;
        return (
          <g key={planet.id} transform={`translate(${planet.x} ${planet.y})`} className="planet" role="button" tabIndex={0} aria-label={say(`看${planet.name}的行情${pirates ? '，海盗在这里' : ''}`, `Prices at ${nameOf(planet.name)}${pirates ? ', pirates here' : ''}`)}
            onClick={() => onPlanet(planet.id)} onKeyDown={(press) => { if (press.key === 'Enter') onPlanet(planet.id); }}>
            <circle r="24" fill="transparent" />
            <g transform={`scale(${scale})`}><PlanetArt id={planet.id} /></g>
            <text className="name" y={reach + 13} textAnchor="middle">{nameOf(planet.name)}</text>
            {pirates && <g transform={docked ? `translate(${free * (reach + 6)} -1)` : rush ? `translate(${reach + 5} -1)` : `translate(${reach * 0.85} ${-reach * 0.85})`}><PirateBadge /></g>}
            {rush && <Strip x={0} y={-reach - 4} text={say('悬赏', 'Bounty')} rush />}
            {event && <g transform={`translate(${free * (reach + (docked && pirates ? 22 : 8))} ${docked && pirates ? 0 : -reach * 0.5}) scale(.85)`}><EventBadge kind={event.kind} on={event.startAt <= now} /></g>}
          </g>
        );
      })}
      <g pointerEvents="none">
        <circle className="ping" cx={spot.x} cy={spot.y} r="15" /><circle className="ping late" cx={spot.x} cy={spot.y} r="15" />
        <circle className="here" cx={spot.x} cy={spot.y} r="15" style={medal ? { stroke: honourOf(medal) } : undefined} />
        {medal && <g transform={`translate(${spot.x} ${spot.y}) scale(.5) translate(-48 -32)`}><ShipGlory medal={medal} /></g>}
        <g transform={`translate(${spot.x} ${spot.y}) rotate(${spot.angle}) scale(.265) translate(-48 -32)`}><g className="sway"><ShipArt look={state.me.look} burning={!!mine.flight} /></g></g>
        {mine.flight && <Strip x={spot.x} y={spot.y - 21} text={say('你的船', 'You')} />}
      </g>
    </svg>
  );
}
