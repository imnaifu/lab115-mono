import type { ShipView, State } from '../server/src/api-types.ts';
import { PIRATES, planetOf, routePoint, type Planet } from '../server/src/rules.ts';
import { PlanetArt, Rocket } from './art.tsx';
import { nameOf, say } from './lang.ts';

const STARS = [[30, 40], [262, 52], [230, 140], [40, 150], [118, 180], [272, 300], [150, 322], [20, 322], [92, 30], [190, 170]];
const OUTLINE = { stroke: '#141829', strokeWidth: 4, strokeLinejoin: 'round', paintOrder: 'stroke' } as const;

function pathOf(a: Planet, b: Planet): string {
  const points = Array.from({ length: 25 }, (_, i) => routePoint(a, b, i / 24));
  return `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
}

export function StarMap({ state, ship, now, onPlanet }: { state: State; ship: ShipView; now: number; onPlanet: (id: string) => void }) {
  const { planets } = state.season;
  const place = (flight: { from: string; to: string; departAt: number; arriveAt: number }) =>
    routePoint(planetOf(state.season, flight.from), planetOf(state.season, flight.to), Math.min(1, Math.max(0, (now - flight.departAt) / (flight.arriveAt - flight.departAt))));
  const troubled = new Set(state.news.filter((item) => item.kind !== 'pirates').map((item) => item.planet));
  const den = state.pirates && planetOf(state.season, state.pirates.planet);
  const traffic = state.traffic.filter((flight) => flight.arriveAt > now);
  return (
    <svg viewBox="0 0 294 350" preserveAspectRatio="xMidYMid meet" role="group" aria-label={say('星图', 'Star map')}>
      {STARS.map(([x, y], i) => (i % 3
        ? <circle key={i} cx={x} cy={y} r="2" fill="#5c668f" />
        : <path key={i} d={`M${x - 5} ${y}h10M${x} ${y - 5}v10`} stroke="#5c668f" strokeWidth="2" strokeLinecap="round" />))}
      {den && <><circle cx={den.x} cy={den.y} r={PIRATES.reach} fill="#e8607a" fillOpacity=".1" /><circle cx={den.x} cy={den.y} r={PIRATES.reach * 0.55} fill="#e8607a" fillOpacity=".12" /></>}
      {state.ships.map((mine) => mine.flight && (
        <path key={mine.id} d={pathOf(planetOf(state.season, mine.flight.from), planetOf(state.season, mine.flight.to))} fill="none" stroke="#f7c948"
          strokeOpacity={mine.id === ship.id ? 1 : 0.4} strokeWidth="2.5" strokeDasharray="7 6" />
      ))}
      {planets.map((planet) => (
        <g key={planet.id} transform={`translate(${planet.x} ${planet.y})`} className="planet" role="button" tabIndex={0} aria-label={say(`看${planet.name}的行情`, `Prices at ${nameOf(planet.name)}`)}
          onClick={() => onPlanet(planet.id)} onKeyDown={(event) => { if (event.key === 'Enter') onPlanet(planet.id); }}>
          <circle r="24" fill="transparent" />
          <g transform={`scale(${planet.size > 1 ? 0.62 : planet.size < 1 ? 0.38 : 0.5})`}><PlanetArt id={planet.id} /></g>
          <text y="26" textAnchor="middle" fontSize="10" fontWeight="800" fill="#f2efe6" {...OUTLINE}>{nameOf(planet.name)}</text>
          {troubled.has(planet.id) && <g transform="translate(-15 -13)"><circle r="6.5" fill="#f7c948" stroke="#0c0f1c" strokeWidth="1.5" /><path d="M0-3.2v3.6M0 3v.1" stroke="#1c2136" strokeWidth="2" strokeLinecap="round" /></g>}
        </g>
      ))}
      {den && (
        <g transform={`translate(${den.x - 18} ${den.y + 3})`} pointerEvents="none">
          <path d="M-6-1a6 6 0 0 1 12 0c0 2-1 3-2 4v3h-8v-3c-1-1-2-2-2-4z" fill="#e8607a" stroke="#141829" strokeWidth="1.5" /><circle cx="-2.3" cy="-.5" r="1.5" fill="#141829" /><circle cx="2.3" cy="-.5" r="1.5" fill="#141829" />
        </g>
      )}
      {traffic.map((flight, i) => {
        const { x, y, angle } = place(flight);
        return <g key={i} transform={`translate(${x} ${y}) rotate(${angle}) scale(.3)`}><Rocket fill={flight.as === 'bot' ? '#aab1cc' : '#fff'} /></g>;
      })}
      {state.ships.map((mine, i) => {
        const docked = planetOf(state.season, mine.planet);
        const { x, y, angle } = mine.flight ? place(mine.flight) : { x: docked.x + 17 + i * 5, y: docked.y - 16 + i * 9, angle: -45 };
        return (
          <g key={mine.id} opacity={mine.id === ship.id ? 1 : 0.65}>
            <g transform={`translate(${x} ${y}) rotate(${angle}) scale(.62)`}><Rocket fill="#f7c948" /></g>
            {mine.pirates && <g transform={`translate(${x + 14} ${y - 12}) rotate(140) scale(.55)`}><Rocket fill="#e8607a" /></g>}
          </g>
        );
      })}
    </svg>
  );
}
