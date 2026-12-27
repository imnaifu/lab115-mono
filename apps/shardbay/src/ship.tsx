// Ships put together from one number, the way a face is: paint, hull, wings, window, engine, markings and
// something on top. The same number always gives the same ship, here and on the map. Side view, nose to the
// right, on a 96 by 60 grid. The first hulls cover x 24-62, y 20-44, so any part fits them as it is; the
// others say how the parts have to move. Reordering or resizing any list changes how everyone's ship looks.
import { type ReactNode } from 'react';
import { LOOKS, type Craft } from '../server/src/rules.ts';

const dot = (x: number, y: number, r: number) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y} ${r} ${r} 0 1 0 ${x - r} ${y}z`;
type Corner = [x: number, y: number];
/** Corners going round, now on the outer circle, now on the inner one. */
const ring = (points: number, outer: number, inner: number, x = 0, y = 0) => Array.from({ length: points * 2 }, (_, i): Corner => {
  const [angle, radius] = [(i / points) * Math.PI - Math.PI / 2, i % 2 ? inner : outer];
  return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
});
const poly = (corners: Corner[]) => `M${corners.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}z`;
/** The part of an outline below a line, for its shade. */
const under = (corners: Corner[], line: number) => poly(corners.flatMap((corner, i) => {
  const next = corners[(i + 1) % corners.length];
  const crossing = (corner[1] - line) * (next[1] - line) < 0 ? [[corner[0] + ((next[0] - corner[0]) * (line - corner[1])) / (next[1] - corner[1]), line] as Corner] : [];
  return [...(corner[1] >= line ? [corner] : []), ...crossing];
}));
const SUN = ring(11, 27, 21, 52, 32);
const STAR = ring(5, 30, 17, 52, 33);
/** How far the parts move on a hull of its own shape: engine across, far wing, near wing and top; the window and the markings go to a place, at a size. */
type Fit = { e: number; f: Corner; n: Corner; t: Corner; w: [x: number, y: number, size: number]; p: [x: number, y: number, size: number] };
/** Outline, its shaded underside, and how the parts fit. */
const HULLS: readonly (readonly [string, string, Fit?])[] = [
  ['M20 20H58C74 20 88 27 95 32C84 42 70 45 58 46H20z', 'M20 37H91C82 43 70 45 58 46H20z'], // Dart
  ['M18 16H70L86 26V42L80 48H18z', 'M18 37H86V42L80 48H18z'], // Hauler
  ['M12 32C12 22 22 18 38 17C45 7 67 7 73 17C87 19 96 25 96 32C96 42 78 51 55 51C30 51 12 42 12 32z', 'M14 37H94C89 45 74 51 55 51C32 51 17 45 14 37z'], // Saucer
  ['M18 17H66L94 22L80 32L94 42L66 48H18z', 'M18 37H87L94 42L66 48H18z'], // Jaws
  [dot(30, 32, 15) + ' ' + dot(52, 32, 16) + ' ' + dot(76, 32, 13), 'M15.9 37A15 15 0 0 0 44.1 37zM36.8 37A16 16 0 0 0 67.2 37zM64 37A13 13 0 0 0 88 37z'], // Beads
  [dot(52, 32, 24), 'M29.4 40A24 24 0 0 0 74.6 40z', { e: 8, f: [6, -7], n: [6, 6], t: [-6, -11], w: [56, 24, .92], p: [48, 41, .78] }], // Ball
  ['M31 9H73L76 12V52L73 55H31L28 52V12z', 'M28 41H76V52L73 55H31L28 52z', { e: 7, f: [8, -11], n: [8, 11], t: [-3, -14], w: [57, 23, .98], p: [45, 41, .85] }], // Cube
  [poly(STAR), under(STAR, 41), { e: 13, f: [10, -3], n: [13, 6], t: [2, -4], w: [53, 27, .84], p: [52, 40, .68] }], // Star
  ['M28 5L84 32L28 59z', 'M28 41H65.3L28 59z', { e: 7, f: [6, -5], n: [6, 6], t: [-17, -5], w: [53, 31, .8], p: [38, 44, .62] }], // Triangle
  ['M52 58C40 48 26 37 26 22C26 12 33 7 40 7C46 7 50 10 52 15C54 10 58 7 64 7C71 7 78 12 78 22C78 37 64 48 52 58z', 'M33.6 40H70.4C65 47 58 53 52 58C46 53 39 47 33.6 40z', { e: 9, f: [6, -8], n: [12, 4], t: [1, -11], w: [53, 25, .92], p: [51, 40, .66] }], // Heart
  ['M52 3L83 32L52 61L21 32z', 'M30.6 41H73.4L52 61z', { e: 8, f: [8, -4], n: [8, 5], t: [-4, -6], w: [54, 28, .86], p: [51, 43, .66] }], // Diamond
  ['M71 16A26 26 0 1 0 71 48A18 18 0 0 1 71 16z', 'M25.6 41A26 26 0 0 0 71 48A18 18 0 0 1 63.6 41z', { e: 4, f: [4, -10], n: [4, 11], t: [-13, -14], w: [47, 26, .74], p: [44, 42, .72] }], // Moon
  ['M39 7H65V19H79V45H65V57H39V45H26V19H39z', 'M26 40H79V45H65V57H39V45H26z', { e: 5, f: [17, -13], n: [17, 13], t: [-10, -15], w: [55, 27, .96], p: [52, 43, .76] }], // Plus
  [dot(38, 36, 13) + ' ' + dot(52, 23, 15) + ' ' + dot(67, 34, 14) + ' ' + dot(52, 43, 13), 'M26 41A13 13 0 0 0 50 41zM54.9 41A14 14 0 0 0 79.1 41zM39.2 41A13 13 0 1 0 64.8 41z', { e: 6, f: [6, -5], n: [8, 10], t: [-10, -13], w: [55, 27, .94], p: [50, 43, .72] }], // Cloud
  [poly(SUN), under(SUN, 41), { e: 11, f: [9, -9], n: [9, 9], t: [-9, -14], w: [54, 25, .86], p: [49, 41, .76] }], // Sun
];
/** The far side, then the near one. */
const WINGS = [
  ['M26 22L14 3H34L54 22z', 'M30 42H56L34 59H16z'],
  ['M22 22H56L18 3z', 'M24 42H60L18 59z'],
  ['M30 22H52V5H30z', 'M30 43H54V55H30z'],
  ['M20 22L8 4H22L38 22z', 'M20 42H34L24 58H8zM42 43H56L46 57H33z'],
  ['M30 22H46L62 3H50z', 'M30 42H46L64 59H52z'],
  ['M24 22C15 14 13 6 19 1C24 10 34 13 50 22z', 'M24 42C15 50 13 56 19 60C24 52 34 50 52 42z'],
  ['M34 22L20 1H28L48 22z', 'M34 42L20 61H28L48 42z'],
  ['M20 22L15 8L26 14L28 3L38 12L43 2L56 22z', 'M20 42L15 56L26 50L28 60L38 52L43 61L58 42z'],
  ['M26 3H48V10H41V22H33V10H26z', 'M33 42H41V51H50L57 55L50 59H22V51H33z'],
  ['M20 22A16 18 0 0 1 52 22z', 'M20 42A17 17 0 0 0 54 42z'],
] as const;
const WINDOWS = [
  dot(64, 30, 6.5),
  [dot(53, 30, 4.5), dot(66, 30, 4.5)].join(' '),
  'M54 25H68C73 26 77 30 78 33H54z',
  'M48 26H54V34H48zM57 26H63V34H57zM66 27H72V34H66z',
  'M46 28H74V32.5H46z',
  'M54 33A10 10 0 0 1 74 33z',
  [dot(47, 29, 2.8), dot(55.5, 29, 2.8), dot(64, 29, 2.8), dot(72.5, 29, 2.8)].join(' '),
  [dot(54, 31, 3.2), dot(67, 29.5, 6)].join(' '),
  'M61 22.5H66V27H71V32H66V36.5H61V32H56V27H61z',
  'M49 25L60 29V34H49zM64 29L75 27.5V34H64z',
];
/** The flame, then the engine. */
const ENGINES = [
  ['M9 26L-1 32L9 38z', 'M21 25L8 20V44L21 39z'],
  ['M10 19L1 23L10 27zM10 37L1 41L10 45z', 'M9 17H22V29H9zM9 35H22V47H9z'],
  ['M6 23L-2 32L6 41z', 'M5 17H15V47H5zM17 21H22V43H17z'],
  ['M9 28L-1 32L9 36z', 'M9 12H15V52H9zM15 27H22V37H15z'],
  ['M10 17L4 20L10 23zM10 29L0 32L10 35zM10 41L4 44L10 47z', 'M9 15H22V24H9zM9 27.5H22V36.5H9zM9 40H22V49H9z'],
  ['M2 28L-5 32L2 36z', 'M2 28H22V36H2zM14 22H22V42H14z'],
  ['M13 28L-1 32L13 36z', 'M22 28L5 15V28L14 32L5 36V49L22 36z'],
  ['M8 17L2 20L8 23zM8 25L2 28L8 31zM8 33L2 36L8 39zM8 41L2 44L8 47z', 'M8 15H14V49H8zM16 19H22V45H16z'],
  ['M7 27L-2 32L7 37z', 'M18 26H22V38H18zM12.5 20H16.5V44H12.5zM7 14H11V50H7z'],
  ['M8 12L0 13L8 22zM8 42L0 51L8 52z', 'M22 21L7 11V24L22 32zM22 32L7 40V53L22 43z'],
] as const;
const MARKS = [
  '',
  'M29 20H40V44H29z',
  'M27 20H32V44H27zM36 20H41V44H36z',
  dot(29, 27, 3) + ' ' + dot(39, 27, 3) + ' ' + dot(34, 35, 3),
  'M26 20H32L41 32L32 44H26L35 32z',
  'M25 21H32V28H25zM32 28H39V35H32zM39 21H46V28H39zM25 35H32V42H25zM39 35H46V42H39z',
  'M22 28H45V33H22z',
  'M25 21L36 26.5L25 32zM25 33L36 38.5L25 44z',
  'M35 21L37.9 28L45.5 28.6L39.7 33.5L41.5 41L35 37L28.5 41L30.3 33.5L24.5 28.6L32.1 28z',
  'M38 20L26 34H33L30 44L44 29H36.5L43 20z',
  dot(35, 32, 10) + 'M29 32A6 6 0 0 1 41 32A6 6 0 0 1 29 32z' + dot(35, 32, 2.6),
  'M28 20H34L26 44H22V38zM38 20H44L36 44H30z',
];
const TOPS = [
  '',
  'M61 24H64V7H61z' + dot(62.5, 5, 4),
  'M52 24A11 19 0 0 1 74 24z',
  'M53 1C55 12 66 16 76 10zM61 11H65V24H61z',
  'M60 9H63V24H60zM61.5 -1L68 5.5L61.5 12L55 5.5z',
  'M54 4H60V24H54zM64 7H70V24H64z',
  'M52 24L55 7L59 20L62.5 3L66 20L70 8L74 24z',
  'M57 24V3H72V10H64V24z',
  'M49 3H76V7H49zM61 7H64V24H61z',
  'M52 5H61.5V24H52zM63.5 9H72V24H63.5z',
  'M51 24L53 2L62 24zM64 24L72 2L75 24z',
  'M51 5A12 4.5 0 0 0 75 5A12 4.5 0 0 0 51 5zM55 5A8 1.8 0 0 1 71 5A8 1.8 0 0 1 55 5z',
];
/** Hull, wings and top, markings. */
const PAINTS = [
  ['#efe5f3', '#e0688a', '#e0688a'],
  ['#2f9b8c', '#c9dc8a', '#efe5f3'],
  ['#b9a2f0', '#e0b045', '#6a4fb0'],
  ['#e0b045', '#a34b3c', '#a34b3c'],
  ['#e0688a', '#efe5f3', '#8b3558'],
  ['#c9dc8a', '#2f9b8c', '#2f9b8c'],
  ['#b6533f', '#e0b045', '#efe5f3'],
  ['#d6ecea', '#7d63c9', '#3a9aa0'],
  ['#8fd8c0', '#8568cf', '#5b3f8f'],
  ['#8568cf', '#f2e05a', '#e0688a'],
  ['#f2b5a7', '#a8446b', '#a8446b'],
  ['#9a9f45', '#efe5f3', '#e8d28a'],
  ['#a8446b', '#f6b7bd', '#e0b045'],
  ['#f2e05a', '#8568cf', '#2f9b8c'],
  ['#a79bb0', '#b6533f', '#efe5f3'],
  ['#e58a86', '#2f9b8c', '#efe5f3'],
] as const;

function choices(look: number) {
  let rest = Math.abs(Math.trunc(look));
  const pick = <T,>(list: readonly T[]): T => { const chosen = list[rest % list.length]; rest = Math.floor(rest / list.length); return chosen; };
  return { paint: pick(PAINTS), hull: pick(HULLS), wing: pick(WINGS), window: pick(WINDOWS), engine: pick(ENGINES), mark: pick(MARKS), top: pick(TOPS) };
}
export const randomLook = () => Math.floor(Math.random() * LOOKS);

/** What each kind of ship carries on its side, around 0 0: a crate, a mask, a skull. */
const EMBLEMS: Record<Craft, [ground: string, sign: ReactNode]> = {
  freighter: ['#f2e05a', <><path d="M0-7.4L6.4-3.7V3.7L0 7.4-6.4 3.7V-3.7z" fill="#2a1033" /><path d="M0-5.4L3.9-3.15 0-.9-3.9-3.15z M-4.7-1.8L-.8.5V5L-4.7 2.8z M4.7-1.8L.8.5V5L4.7 2.8z" fill="#f2e05a" /></>],
  smuggler: ['#5fe0c8', <><path d="M-8-3.6C-4.6-5-2-3.8 0-2.7 2-3.8 4.6-5 8-3.6 8.4 1 6.6 4.4 3.8 4.4 1.8 4.4 1.2 2.2 0 2.2S-1.8 4.4-3.8 4.4C-6.6 4.4-8.4 1-8-3.6z" fill="#2a1033" /><path d="M-6-.9C-4.4-2.2-2.6-1.6-1.6.5-3 1.8-5.2 1.6-6-.9z M6-.9C4.4-2.2 2.6-1.6 1.6.5 3 1.8 5.2 1.6 6-.9z" fill="#5fe0c8" /></>],
  pirate: ['#ff4d6a', <><path d="M0-7.2C4.8-7.2 7-4.2 7-1 7 1.4 5.8 2.8 4.1 3.4V6.6H-4.1V3.4C-5.8 2.8-7 1.4-7-1-7-4.2-4.8-7.2 0-7.2z" fill="#efe5f3" /><path d={`${dot(-2.9, -0.9, 2)} ${dot(2.9, -0.9, 2)} M0 1.2L1.1 3H-1.1z M-1.9 4.4H-.9V6.6H-1.9z M.9 4.4H1.9V6.6H.9z`} fill="#2a1033" /></>],
};
/** The round plate the emblem goes on; empty until the ship has become one of the three kinds. */
export const Emblem = ({ craft }: { craft: Craft | null }) => (
  <g><circle r="11" fill="#2a1033" /><circle r="8.9" fill={craft ? EMBLEMS[craft][0] : '#efe5f3'} />{craft ? EMBLEMS[craft][1] : <circle r="6.2" fill="none" stroke="#b5a3bd" strokeWidth="1.7" strokeDasharray="3 1.87" />}</g>
);
export const EmblemIcon = ({ craft, size }: { craft: Craft | null; size: number }) => <svg viewBox="-11.5 -11.5 23 23" width={size} height={size} className="emblem" aria-hidden="true"><Emblem craft={craft} /></svg>;

/** The ship itself on its 96 by 60 grid; its middle is at 48, 32. */
export function ShipArt({ look, craft, burning = true }: { look: number; craft: Craft | null; burning?: boolean }) {
  const { paint: [body, trim, marking], hull: [outline, shade, fit], wing, window, engine, mark, top } = choices(look);
  // Around the point where a part touches the hull, so that it shrinks without coming loose.
  const beside = ([dx, dy]: Corner, size: number, x: number, y: number) => (fit ? `translate(${x + dx - x * size} ${y + dy - y * size}) scale(${size})` : undefined);
  const placed = (place: Fit['w'] | undefined, x: number, y: number) => place && `translate(${place[0]} ${place[1]}) scale(${place[2]}) translate(${-x} ${-y})`;
  const back = beside([(fit?.e ?? 0) + 1, 0], 0.85, 22, 32);
  const near = fit && beside([fit.n[0] + 2, fit.n[1] - 3], 0.72, 40, 42);
  return (
    // The tall ones a little smaller, so that wings and tops stay in the frame.
    <g transform={fit && 'translate(48 32) scale(.93) translate(-50 -32)'}>
      <g transform={back}>{burning && <path className="flame" d={engine[0]} fill="#f2e05a" />}<path d={engine[1]} fill="#9d86a8" /></g>
      <path d={wing[0]} fill={trim} transform={fit && beside([fit.f[0] + 3, fit.f[1] + 3], 0.72, 37, 22)} />
      <path d={top} fill={trim} transform={fit && beside([fit.t[0], fit.t[1] + 2], 0.72, 63, 24)} />
      <path d={outline} fill={body} /><path d={mark} fill={marking} transform={placed(fit?.p, 35, 32)} /><path d={shade} fill="#2a1033" fillOpacity=".42" />
      <path d={window} fill="#1b0822" transform={placed(fit?.w, 62, 29.5)} />
      <g transform={near}><path d={wing[1]} fill={trim} /><path d={wing[1]} fill="#2a1033" fillOpacity=".22" /></g>
      {/* Always here: every hull reaches this far, and no window does. */}
      <g transform={fit ? `translate(${fit.p[0]} ${fit.p[1]}) scale(${fit.p[2] + 0.14})` : 'translate(33 32) scale(1.07)'}><Emblem craft={craft} /></g>
    </g>
  );
}

/** Gold, silver and bronze. All as big: in the ranks anything larger runs into the next row. */
const HONOURS = ['#ffc93c', '#c3d3df', '#dc8250'];
const DIGITS = ['M-3-2.8L.2-5.5H2V5.5H-.8V-1.8L-3-.4z', 'M-3.4-5.5H3.4V1.2H-.7V3H3.4V5.5H-3.4V-1.2H.7V-3H-3.4z', 'M-3.4-5.5H3.4V5.5H-3.4V3H.7V1.2H-2.2V-1.2H.7V-3H-3.4z'];
const RAYS = poly(ring(16, 100, 78));
/** What the first three of last season fly in front of, around 0 0: a ring of rays, and a dark middle 132 across. */
export function ShipGlory({ medal }: { medal: number }) {
  const metal = HONOURS[medal - 1];
  return (
    <g>
      {medal === 1 && <circle className="glow" r="98" fill="#ffbe3c" fillOpacity=".3" />}
      <path className="spin" d={RAYS} fill={metal} />
      {medal === 1 && <circle className="glow" r="73" fill="#fff3b8" />}
      <circle r="66" fill="#24102e" />
    </g>
  );
}
/** The place they took, for in front of the ship. `small` is bigger and off to the side, to be read at 40 pixels. */
export const GloryPlace = ({ medal, small }: { medal: number; small?: boolean }) => (
  <g transform={small ? 'translate(62 54) scale(2.3)' : 'translate(0 70)'}><circle r="17" fill="#24102e" /><circle r="14" fill={HONOURS[medal - 1]} /><path d={DIGITS[medal - 1]} transform="scale(1.7)" fill="#24102e" /></g>
);
/** A ship's portrait, for the ranks and the ship's own page. With a medal it is as wide, but round. */
export const ShipFace = ({ look, craft, width, medal }: { look: number; craft: Craft | null; width: number; medal?: number | null }) => (medal
  ? <svg viewBox="-112 -100 224 200" width={width} height={Math.round((width * 200) / 224)} className="ship" aria-hidden="true"><ShipGlory medal={medal} /><g transform="scale(1.4) translate(-48 -32)"><g className="sway"><ShipArt look={look} craft={craft} /></g></g><GloryPlace medal={medal} small={width <= 90} /></svg>
  : <svg viewBox="-4 -1 102 62" width={width} height={Math.round(width * 0.61)} className="ship" aria-hidden="true"><g className="sway"><ShipArt look={look} craft={craft} /></g></svg>);
