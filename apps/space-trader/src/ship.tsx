// Ships drawn from one number, the way a face is put together: a hull, wings, windows, engine, paint,
// markings and something on top. The same number always gives the same ship, here and on the map.
// Reordering or resizing any of these lists changes how everyone's ship looks.
import { useId, type ReactNode } from 'react';
import { LOOKS } from '../server/src/rules.ts';

/** Hull, its shaded side, trim. */
const PAINTS = [
  ['#f4f1ea', '#c3c0d6', '#ff6b5e'], ['#ff8a5c', '#d1553f', '#ffe3a8'], ['#5fd0c5', '#2f8f9d', '#fff3d1'], ['#ffd166', '#dc9a35', '#5b4bd6'],
  ['#8f7bf2', '#5a47b8', '#ffd166'], ['#ff7fa8', '#c04a83', '#fff0f4'], ['#7fb8ff', '#4476cf', '#ffffff'], ['#b7e07a', '#73a548', '#3c4a8f'],
  ['#5d6788', '#3b4263', '#5fe0d0'], ['#e9b7ff', '#a673cf', '#4d2f8a'], ['#ffb199', '#d8735f', '#2f3a6b'], ['#a9c6cc', '#6b8d99', '#ff9f43'],
] as const;
/** Each points right, inside about 44 by 22. */
const HULLS = [
  'M-16-7H3Q14-6 20 0 14 6 3 7H-16Q-19 0-16-7z',
  'M-20 1Q-16-6 0-6T20 1Q14 8 0 8T-20 1z',
  'M-18-6Q-18-9-15-9H7Q11-9 12-6L19-1V3L12 8H-15Q-18 8-18 5z',
  'M-19-4L0-6Q14-4 23 0 14 4 0 6L-19 4z',
  'M-18-3Q-10-11 4-9 18-6 19 1 17 8 4 9-10 10-18 4z',
  'M-13 0A13 10.5 0 1 1 13 0 13 10.5 0 1 1-13 0z',
  'M-17-10Q8-9 21 0 8 9-17 10-11 0-17-10z',
];
const WINGS = [
  null,
  'M-13-4L-21-15H-10L1-4zM-13 4L-21 15H-10L1 4z',
  'M-15-4L-21-12H-15L-7-5zM-15 4L-21 12H-15L-7 5z',
  'M-6-5V-16H6V-5zM-6 5V16H6V5z',
  'M-14-11Q-14-15-10-15H4Q9-14 9-12T4-9H-10Q-14-9-14-11zM-14 11Q-14 15-10 15H4Q9 14 9 12T4 9H-10Q-14 9-14 11z',
  'M2-5L-9-16H-4L13-4zM2 5L-9 16H-4L13 4z',
];
const GLASS = '#1d2350';
const SHINE = '#9fe8ff';
const WINDOWS: ReactNode[] = [
  <><circle cx="7" r="4" fill={GLASS} /><path d="M5-1.5A2.5 2.5 0 0 1 8-2.3" stroke={SHINE} strokeWidth="1.3" fill="none" /></>,
  <><path d="M5-4Q13-3 15 0 13 2 5 2.5 3-1 5-4z" fill={GLASS} /><path d="M7-2.5Q11-2 12.5-.5" stroke={SHINE} strokeWidth="1.3" fill="none" /></>,
  <><circle cx="-6" cy="-1" r="2" fill={GLASS} /><circle cx="0" cy="-1" r="2" fill={GLASS} /><circle cx="6" cy="-1" r="2" fill={GLASS} /><path d="M-6.5-1.800h.1M-.5-1.800h.1M5.5-1.800h.1" stroke={SHINE} strokeWidth="1.2" /></>,
  <><circle cx="3" r="3" fill="#fff" /><circle cx="10" r="3" fill="#fff" /><circle cx="4" r="1.5" fill={GLASS} /><circle cx="11" r="1.5" fill={GLASS} /></>,
  <><rect x="-3" y="-3.5" width="14" height="5" rx="2.5" fill={GLASS} /><path d="M0-1.800H6" stroke={SHINE} strokeWidth="1.3" /></>,
];
const FLAMES = ['M-17-3L-27 0-17 3z', 'M-17-6L-25-4-17-2zM-17 2L-25 4-17 6z', 'M-17-5Q-26-4-24 0-26 4-17 5z', 'M-17-2L-31 0-17 2z'];
const MARKS: ((trim: string) => ReactNode)[] = [
  () => null,
  (trim) => <path d="M-24 3.5H24V6H-24z" fill={trim} />,
  (trim) => <path d="M-11-14H-6V14H-11z" fill={trim} />,
  (trim) => <path d="M14-14H28V14H14z" fill={trim} />,
  (trim) => <path d="M-13-14L-8-14-15 14-20 14zM-5-14L0-14-7 14-12 14z" fill={trim} />,
  (trim) => <path d="M-8-4.5l1.3 2.8 3 .3-2.3 2 .7 3-2.7-1.600-2.7 1.600.7-3-2.3-2 3-.3z" fill={trim} />,
];
const TOPS: ((trim: string) => ReactNode)[] = [
  () => null,
  (trim) => <><path d="M-4-7L-7-15" stroke="#c9cbe0" strokeWidth="1.5" /><circle cx="-7" cy="-15.5" r="1.800" fill={trim} /></>,
  () => <><path d="M-3-7V-11" stroke="#c9cbe0" strokeWidth="1.5" /><path d="M-8-14Q-6-9.5 1-10.5z" fill="#e8e9f5" /></>,
  (trim) => <path d="M-13-6L-15-15-5-7z" fill={trim} />,
  () => <path d="M-5-7Q-4-13 2-13T8-7z" fill={SHINE} fillOpacity=".75" />,
];

/** Takes the number apart, one choice at a time. */
function choices(look: number) {
  let rest = Math.abs(Math.trunc(look)) % LOOKS;
  const pick = <T,>(list: readonly T[]): T => { const chosen = list[rest % list.length]; rest = Math.floor(rest / list.length); return chosen; };
  return { paint: pick(PAINTS), hull: pick(HULLS), wing: pick(WINGS), window: pick(WINDOWS), flame: pick(FLAMES), blue: pick([false, true, false]), mark: pick(MARKS), top: pick(TOPS) };
}
export const randomLook = () => Math.floor(Math.random() * LOOKS);

/** The ship itself, nose to the right, centred on 0, 0. */
export function ShipArt({ look, burning = true }: { look: number; burning?: boolean }) {
  const id = useId();
  const { paint: [hull, shade, trim], hull: shape, wing, window, flame, blue, mark, top } = choices(look);
  return (
    <>
      <defs><clipPath id={id}><path d={shape} /></clipPath></defs>
      {burning && <path d={flame} fill={blue ? '#6fd8ff' : '#ffb03a'} strokeLinejoin="round" stroke={blue ? '#6fd8ff' : '#ffb03a'} strokeWidth="1.5" />}
      {wing && <path d={wing} fill={trim} stroke={shade} strokeWidth="1.5" strokeLinejoin="round" />}
      {top(trim)}
      <path d={shape} fill={hull} />
      <g clipPath={`url(#${id})`}>{mark(trim)}<path d="M-26 2.5Q0 6 26 1V16H-26z" fill={shade} fillOpacity=".6" /><path d="M-26-16H26V-6.5Q0-9-26-5z" fill="#fff" fillOpacity=".3" /></g>
      <g strokeLinecap="round">{window}</g>
    </>
  );
}

/** A ship's portrait, for the ranks and the ship's own page. */
export const ShipFace = ({ look, size }: { look: number; size: number }) => (
  <span className="face" style={{ width: size, height: size, '--tint': choices(look).paint[1] } as React.CSSProperties}>
    <svg viewBox="-28 -28 56 56" width={size} height={size} aria-hidden="true"><g transform="rotate(-28)"><ShipArt look={look} /></g></svg>
  </span>
);
