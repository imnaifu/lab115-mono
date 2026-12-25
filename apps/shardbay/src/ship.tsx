// Ships put together from one number, the way a face is: hull, wings, window, engine, markings, something
// on top and paint. The same number always gives the same ship, here and on the map. Side view, nose to
// the right, on a 96 by 60 grid; every hull covers x 24-62, y 20-44, so any part fits any hull.
// Reordering or resizing any of these lists changes how everyone's ship looks.
import { LOOKS } from '../server/src/rules.ts';

const dot = (x: number, y: number, r: number) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y} ${r} ${r} 0 1 0 ${x - r} ${y}z`;
/** Outline, then its shaded underside. */
const HULLS = [
  ['M20 20H58C74 20 88 27 95 32 84 42 70 45 58 46H20z', 'M20 37H91C82 43 70 45 58 46H20z'],
  ['M20 32C20 18 34 12 52 12 74 12 88 22 88 32 88 42 74 50 52 50 34 50 20 46 20 32z', 'M21 37H87C83 45 70 50 52 50 35 50 22 46 21 37z'],
  ['M18 16H70L86 26V42L80 48H18z', 'M18 37H86V42L80 48H18z'],
  ['M18 14L62 18 94 40 60 46H18z', 'M18 37H90L94 40 60 46H18z'],
  ['M18 26L28 18C48 10 74 16 92 32 74 50 48 52 28 46L18 40z', 'M18 37H87C73 50 48 52 28 46L18 40z'],
  ['M18 20H64V13H78C88 18 90 26 90 32 90 40 88 46 78 51H64V46H18z', 'M18 37H89C88 44 86 48 78 51H64V46H18z'],
] as const;
/** The far side, then the near one. */
const WINGS = [
  ['M26 22L14 3H34L54 22z', 'M30 42H56L34 59H16z'],
  ['M22 22H56L18 3z', 'M24 42H60L18 59z'],
  ['M30 22H52V5H30z', 'M30 43H54V55H30z'],
  ['M20 22L8 4H22L38 22z', 'M20 42H34L24 58H8z M42 43H56L46 57H33z'],
  ['M30 22H46L62 3H50z', 'M30 42H46L64 59H52z'],
] as const;
const WINDOWS = [dot(64, 30, 6.5), `${dot(53, 30, 4.5)} ${dot(66, 30, 4.5)}`, 'M54 25H68C73 26 77 30 78 33H54z', 'M48 26H54V34H48z M57 26H63V34H57z M66 27H72V34H66z', 'M46 28H74V32.5H46z'];
/** The flame, then the engine. */
const ENGINES = [
  ['M9 26L-1 32 9 38z', 'M21 25L8 20V44L21 39z'],
  ['M10 19L1 23 10 27z M10 37L1 41 10 45z', 'M9 17H22V29H9z M9 35H22V47H9z'],
  ['M6 23L-2 32 6 41z', 'M5 17H15V47H5z M17 21H22V43H17z'],
  ['M9 28L-1 32 9 36z', 'M9 12H15V52H9z M15 27H22V37H15z'],
  ['M10 17L4 20 10 23z M10 29L0 32 10 35z M10 41L4 44 10 47z', 'M9 15H22V24H9z M9 27.5H22V36.5H9z M9 40H22V49H9z'],
] as const;
const MARKS = ['', 'M29 20H40V44H29z', 'M27 20H32V44H27z M36 20H41V44H36z', `${dot(29, 27, 3)} ${dot(39, 27, 3)} ${dot(34, 35, 3)}`, 'M26 20H32L41 32 32 44H26L35 32z', 'M25 21H32V28H25z M32 28H39V35H32z M39 21H46V28H39z M25 35H32V42H25z M39 35H46V42H39z'];
const TOPS = ['', `M61 24H64V7H61z ${dot(62.5, 5, 4)}`, 'M52 24A11 19 0 0 1 74 24z', 'M53 1C55 12 66 16 76 10z M61 11H65V24H61z', 'M58 1H61V24H58z M61 2H77L72 7 77 12H61z', 'M54 4H60V24H54z M64 7H70V24H64z'];
/** Hull, wings and top, markings. */
const PAINTS = [
  ['#efe5f3', '#e0688a', '#e0688a'], ['#2f9b8c', '#c9dc8a', '#efe5f3'], ['#b9a2f0', '#e0b045', '#6a4fb0'], ['#e0b045', '#a34b3c', '#a34b3c'],
  ['#e0688a', '#efe5f3', '#8b3558'], ['#c9dc8a', '#2f9b8c', '#2f9b8c'], ['#b6533f', '#e0b045', '#efe5f3'], ['#d6ecea', '#7d63c9', '#3a9aa0'],
] as const;

function choices(look: number) {
  let rest = Math.abs(Math.trunc(look));
  const pick = <T,>(list: readonly T[]): T => { const chosen = list[rest % list.length]; rest = Math.floor(rest / list.length); return chosen; };
  return { paint: pick(PAINTS), hull: pick(HULLS), wing: pick(WINGS), window: pick(WINDOWS), engine: pick(ENGINES), mark: pick(MARKS), top: pick(TOPS) };
}
export const randomLook = () => Math.floor(Math.random() * LOOKS);

/** The ship itself on its 96 by 60 grid; its middle is at 48, 32. */
export function ShipArt({ look, burning = true }: { look: number; burning?: boolean }) {
  const { paint: [body, trim, marking], hull, wing, window, engine, mark, top } = choices(look);
  return (
    <>
      {burning && <path className="flame" d={engine[0]} fill="#f2e05a" />}
      <path d={engine[1]} fill="#9d86a8" /><path d={wing[0]} fill={trim} /><path d={top} fill={trim} />
      <path d={hull[0]} fill={body} /><path d={mark} fill={marking} /><path d={hull[1]} fill="#2a1033" fillOpacity=".42" />
      <path d={window} fill="#1b0822" /><path d={wing[1]} fill={trim} /><path d={wing[1]} fill="#2a1033" fillOpacity=".22" />
    </>
  );
}
/** Light and shade of gold, silver and bronze. */
const HONOURS = [['#f2e05a', '#ffb02e'], ['#dcecff', '#8fb8f0'], ['#ffb27a', '#e0643c']] as const;
export const honourOf = (medal: number) => HONOURS[medal - 1][0];
const STARS = [[8, 6], [88, 8], [98, 44], [30, -3], [66, 62]] as const;
/** What the first three of last season fly with, on the ship's own grid: a glowing wake, and the better the place the more stars around it. */
export function ShipGlory({ medal }: { medal: number }) {
  const [light, shade] = HONOURS[medal - 1];
  return (
    <g className="glory">
      {medal === 1 && <g className="halo" fill={shade}><ellipse cx="50" cy="32" rx="58" ry="37" fillOpacity=".16" /><ellipse cx="50" cy="32" rx="49" ry="30" fillOpacity=".2" /></g>}
      <g className="wake" fill="none" strokeWidth="3" strokeLinecap="round"><path d="M8 20H-22" stroke={shade} /><path d="M6 32H-34" stroke={light} strokeWidth="4.5" /><path d="M8 44H-22" stroke={shade} /></g>
      {STARS.slice(0, [5, 3, 1][medal - 1]).map(([x, y], i) => <path key={i} className="twinkle" style={{ animationDelay: `${i * -0.47}s` }} d={`M${x} ${y - 7}L${x + 1.8} ${y - 1.8} ${x + 7} ${y} ${x + 1.8} ${y + 1.8} ${x} ${y + 7} ${x - 1.8} ${y + 1.8} ${x - 7} ${y} ${x - 1.8} ${y - 1.8}z`} fill={light} />)}
    </g>
  );
}
/** A ship's portrait, for the ranks and the ship's own page. */
export const ShipFace = ({ look, width, medal }: { look: number; width: number; medal?: number | null }) => (
  <svg viewBox="-4 -1 102 62" width={width} height={Math.round(width * 0.61)} className="ship" aria-hidden="true">{medal && <ShipGlory medal={medal} />}<g className="sway"><ShipArt look={look} /></g></svg>
);
