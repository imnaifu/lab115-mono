import type { State } from '../server/src/api-types.ts';
import { PIRATES, planetOf, routePoint, type Planet } from '../server/src/rules.ts';
import { PlanetArt } from './art.tsx';
import { nameOf, say } from './lang.ts';
import { ShipArt } from './ship.tsx';

/** Spread over more than the map itself, so the sky runs on under the header and the panel. */
const STARS = Array.from({ length: 110 }, (_, i) => {
  const part = (step: number) => (i * step) % 1;
  return { x: -90 + part(0.754877) * 474, y: -190 + part(0.569840) * 730, r: 0.35 + part(0.381966) ** 4 * 1.3, dim: 0.25 + part(0.618034) * 0.6 };
});
const OUTLINE = { stroke: '#0d0b26', strokeWidth: 3.5, strokeLinejoin: 'round', paintOrder: 'stroke' } as const;

const Skull = () => <><path d="M-6-1a6 6 0 0 1 12 0c0 2-1 3-2 4v3h-8v-3c-1-1-2-2-2-4z" fill="#ff5d7d" stroke="#141829" strokeWidth="1.5" /><circle cx="-2.3" cy="-.5" r="1.5" fill="#141829" /><circle cx="2.3" cy="-.5" r="1.5" fill="#141829" /></>;

function pathOf(a: Planet, b: Planet): string {
  const points = Array.from({ length: 25 }, (_, i) => routePoint(a, b, i / 24));
  return `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
}

export function StarMap({ state, now, onPlanet }: { state: State; now: number; onPlanet: (id: string) => void }) {
  const { planets } = state.season;
  const place = (flight: { from: string; to: string; departAt: number; arriveAt: number }) =>
    routePoint(planetOf(state.season, flight.from), planetOf(state.season, flight.to), Math.min(1, Math.max(0, (now - flight.departAt) / (flight.arriveAt - flight.departAt))));
  const troubled = new Set(state.news.filter((item) => item.kind !== 'pirates').map((item) => item.planet));
  const den = state.pirates && planetOf(state.season, state.pirates.planet);
  const traffic = state.traffic.filter((flight) => flight.arriveAt > now);
  return (
    <svg viewBox="0 0 294 350" preserveAspectRatio="xMidYMid meet" role="group" aria-label={say('星图', 'Star map')}>
      {STARS.map(({ x, y, r, dim }, i) => <circle key={i} cx={x} cy={y} r={r} fill={i % 7 ? '#fff' : '#ffd9a0'} fillOpacity={dim} />)}
      {den && <><circle cx={den.x} cy={den.y} r={PIRATES.reach} fill="#ff5d7d" fillOpacity=".1" /><circle cx={den.x} cy={den.y} r={PIRATES.reach * 0.55} fill="#ff5d7d" fillOpacity=".12" /></>}
      {state.ships.map((mine) => mine.flight && (
        <path key={mine.id} d={pathOf(planetOf(state.season, mine.flight.from), planetOf(state.season, mine.flight.to))} fill="none" stroke="#ffcf4d" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="1 5" />
      ))}
      {planets.map((planet) => {
        const scale = planet.size > 1 ? 0.8 : planet.size < 1 ? 0.46 : 0.62;
        return <g key={planet.id} transform={`translate(${planet.x} ${planet.y})`} className="planet" role="button" tabIndex={0} aria-label={say(`看${planet.name}的行情`, `Prices at ${nameOf(planet.name)}`)}
          onClick={() => onPlanet(planet.id)} onKeyDown={(event) => { if (event.key === 'Enter') onPlanet(planet.id); }}>
          <circle r="24" fill="transparent" />
          <g transform={`scale(${scale})`}><PlanetArt id={planet.id} /></g>
          <text y={27 * scale + 11} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#f4f1ff" {...OUTLINE}>{nameOf(planet.name)}</text>
          {troubled.has(planet.id) && <g transform={`translate(${-21 * scale} ${-21 * scale})`}><circle r="6" fill="#ffcf4d" /><path d="M0-3.200v3.600M0 3v.1" stroke="#1a1538" strokeWidth="2" strokeLinecap="round" /></g>}
        </g>;
      })}
      {den && (
        <g transform={`translate(${den.x - 18} ${den.y + 3})`} pointerEvents="none">
          <Skull />
        </g>
      )}
      {traffic.map((flight, i) => {
        const { x, y, angle } = place(flight);
        return <g key={i} transform={`translate(${x} ${y}) rotate(${angle}) scale(.3)`} opacity={flight.as === 'bot' ? 0.75 : 1}><ShipArt look={flight.look} /></g>;
      })}
      {state.ships.map((mine) => {
        const docked = planetOf(state.season, mine.planet);
        const { x, y, angle } = mine.flight ? place(mine.flight) : { x: docked.x + 19, y: docked.y - 17, angle: -35 };
        return (
          <g key={mine.id} pointerEvents="none">
            <circle cx={x} cy={y} r="14" fill="#ffcf4d" fillOpacity=".16" stroke="#ffcf4d" strokeOpacity=".55" strokeWidth=".8" />
            <g transform={`translate(${x} ${y}) rotate(${angle}) scale(.52)`}><ShipArt look={state.me.look} burning={!!mine.flight} /></g>
            {mine.pirates && <g transform={`translate(${x + 15} ${y - 13})`}><Skull /></g>}
          </g>
        );
      })}
    </svg>
  );
}
