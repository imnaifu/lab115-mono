// Flat cut-paper pictures in a few inks: planets, goods, the hold and icons. Shadows are hatching in the
// colour of space, never gradients. `Inks` holds the hatches and has to be on the page once.
import type { ReactNode } from 'react';
import { GOODS, type GoodId } from '../server/src/rules.ts';

const hatch = (id: string, size: number, width: number) => (
  <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse" patternTransform="rotate(-38)"><path d={`M0 0H${size}V${width}H0z`} fill="#2a1033" /></pattern>
);
export const Inks = () => (
  <svg width="0" height="0" className="inks" aria-hidden="true">
    <defs>
      {hatch('hatch', 4, 2.3)}
      {hatch('hatch-light', 5, 1.3)}
      <pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="2.5" cy="2.5" r="1.2" fill="#2a1033" /></pattern>
      <clipPath id="globe"><circle r="40" /></clipPath>
    </defs>
  </svg>
);

const SHADE = <path d="M-20 34.64A40 40 0 0 0 34.64-20 50 50 0 0 1-20 34.64z" fill="url(#hatch)" />;
/** Every planet is about 80 across, centred on 0, 0. */
const PLANETS: Record<string, ReactNode> = {
  bay: <><circle r="40" fill="#5b8be0" /><g clipPath="url(#globe)"><path d="M-42-20C-26-34-12-14 4-24S30-34 42-24V-14C28-22 18-8 2-12S-26-20-42-8z M-42 24C-28 14-16 28 0 22S26 12 42 20V28C26 22 16 34 0 32S-28 26-42 34z" fill="#efe5f3" /><path d="M-22 2L-8-4 2 4-4 12-18 12z M14 4L26 0 32 8 22 14z" fill="#2f9b8c" /></g>{SHADE}</>,
  forge: <><circle r="40" fill="#b6533f" /><g clipPath="url(#globe)"><path d="M-42-6L-26-14-14-2 0-12 10-30 6-42M-14-2L-18 16-2 24-6 42M-18 16L-42 24M0-12L16 0 42-8M16 0L14 20 32 34M-2 24L14 20" fill="none" stroke="#f2b04a" strokeWidth="6.5" strokeLinejoin="round" /></g>{SHADE}</>,
  ring: <><g transform="rotate(-24)"><path d="M-66 0A66 18 0 0 1 66 0H58A58 13 0 0 0-58 0z" fill="#8b3558" /></g><circle r="32" fill="#e0688a" /><path d="M-29-13A32 32 0 0 1 14-29C6-18-14-20-29-13z" fill="#f6b7bd" /><path d="M-16 27.712A32 32 0 0 0 27.712-16 40 40 0 0 1-16 27.712z" fill="url(#hatch)" /><g transform="rotate(-24)"><path d="M-66 0A66 18 0 0 0 66 0H60A60 14 0 0 1-60 0z M-56 0A56 11 0 0 0 56 0H51A51 8 0 0 1-51 0z" fill="#efe5f3" /></g></>,
  frost: <><circle r="40" fill="#d6ecea" /><g clipPath="url(#globe)"><path d="M-42-8L-26-22-14-6 2-24 16-4 28-16 42 0V8L26-4 16 10 2-10-14 10-26-8-42 6z M-42 26L-24 14-10 28 8 16 22 30 42 18V26L22 40 8 24-10 38-24 22-42 34z" fill="#3a9aa0" /></g>{SHADE}</>,
  vine: <><path d="M-38-14C-48-24-36-36-29-30-30-44-12-48-7-39 0-52 17-48 18-37 30-42 42-28 35-19A40 40 0 1 1-38-14z" fill="#2f9b8c" /><path d="M-30-14L-22-34-14-14z M-14-10L-3-36 8-10z M8-14L17-34 26-14z M-24 14L-16-4-8 14z M-4 18L6-4 16 18z" fill="#c9dc8a" />{SHADE}</>,
  dune: <><path d="M-64 17C-44-8 44-26 64-17 52-28-58-6-64 17z" fill="#8c6a2c" /><circle r="40" fill="#e0b045" /><g clipPath="url(#globe)"><path d="M-42-27C-14-33 12-20 42-29V-24C12-14-14-28-42-21z M-42-13C-10-20 14-4 42-14V-11C14-1-10-17-42-10z M-42 14C-12 8 16 24 42 14V20C16 30-12 14-42 20z M-42 27C-12 22 12 36 42 27V42H-42z" fill="#a34b3c" /><ellipse cx="-12" cy="4" rx="9" ry="4.5" fill="#a34b3c" /><ellipse cx="-12" cy="4" rx="4.5" ry="2" fill="#e0b045" /></g>{SHADE}<path d="M-64 17C-66 28 52 6 64-17 68-2-46 40-64 17z" fill="#efe5f3" /><path d="M-58 21C-40 26 40 10 60-8 44 14-40 34-58 21z" fill="url(#hatch-light)" /></>,
  rose: <><circle r="40" fill="#e0688a" /><path d="M-30-26L-12-10-20 8 0 20-6 39M-12-10L12-16 22-33M12-16L20 6 39 8M0 20L20 6" fill="none" stroke="#2a1033" strokeWidth="8" /></>,
  moon: <><circle cx="-10" cy="6" r="34" fill="#efe5f3" /><g fill="#d6c7dd"><circle cx="-22" cy="-6" r="8" /><circle cx="2" cy="-12" r="4.5" /><circle cx="-8" cy="18" r="6" /><circle cx="-30" cy="16" r="4" /></g><circle cx="36" cy="-20" r="15" fill="#b9a2f0" /><path d="M0 38A34 34 0 0 0 22-6 40 40 0 0 1 0 38z" fill="#2a1033" /></>,
  rust: <><path d="M-38-10L-24-32 4-40 30-28 40-6 36 22 12 40-20 36-40 14z" fill="#b6a7bb" /><path d="M4-40L30-28 40-6 36 22 12 40 16 14 6-10z" fill="url(#hatch)" /><circle cx="-16" cy="-12" r="9" fill="#2a1033" /><circle cx="-14" cy="-10" r="6.5" fill="#d9cddd" /><circle cx="-18" cy="16" r="6" fill="#2a1033" /><circle cx="-16.5" cy="17.5" r="4" fill="#d9cddd" /></>,
  dusk: <><circle r="40" fill="#4b3a86" /><circle r="40" fill="url(#dots)" /><path d="M14-37.5A40 40 0 1 0 14 37.5 44 44 0 0 1 14-37.5z" fill="#b9a2f0" /><path d="M-6-39.5A40 40 0 0 0-6 39.5 50 50 0 0 1-6-39.5z" fill="#efe5f3" /></>,
};
export const PlanetArt = ({ id }: { id: string }) => <>{PLANETS[id]}</>;
export const PlanetIcon = ({ id, size }: { id: string; size: number }) => (
  <svg viewBox="-54 -54 108 108" width={size} height={size} className="planet-icon" aria-hidden="true"><PlanetArt id={id} /></svg>
);
/** The burst behind the planet the pirates are at. */
export const PirateBurst = () => <path d="M0-46L10-26 32-34 26-12 46 0 26 12 32 34 10 26 0 46-10 26-32 34-26 12-46 0-26-12-32-34-10-26z" fill="#e0688a" />;

/** A shape in the good's own colour, and what is cut into it. */
const GOODS_ART: Record<GoodId, [shape: string, cut: string]> = {
  ice: ['M17 2L27 10 25 23 14 30 5 22 6 9z', 'M17 2L15 13 6 9z M15 13L27 10 25 23z'],
  grain: ['M9 9C3 16 3 27 9 30H23C29 27 29 16 23 9z M9 2H23L20 8H12z', 'M15 27V15H17V27z M14.5 19C10 19 9 16 9 14 13 14 14.5 16 14.5 19z M17.5 19C22 19 23 16 23 14 19 14 17.5 16 17.5 19z M14.5 25C10 25 9 22 9 20 13 20 14.5 22 14.5 25z M17.5 25C22 25 23 22 23 20 19 20 17.5 22 17.5 25z'],
  cloth: ['M3 7C3 4 29 4 29 7V20C29 23 27 24 25 24V28C20 25 12 25 3 28z', 'M3 11C12 8 20 8 29 11V14C20 11 12 11 3 14z M3 18C12 15 20 15 29 18V21C20 18 12 18 3 21z'],
  med: ['M10 2H22V7H20V11L26 23C27 27 25 30 22 30H10C7 30 5 27 6 23L12 11V7H10z', 'M10 19H22L24.5 24C25 27 24 28 22 28H10C8 28 7 27 7.5 24z'],
  polymer: ['M16 1L24 5.5V14L16 18.5 8 14V5.5z M7 15.5L14.5 19.7V27L7 31 0 27V19.5z M25 15.5L32 19.5V27L25 31 17.5 27V19.7z', 'M16 6L20 8.3V12L16 14.3 12 12V8.3z'],
  iron: ['M9 5L20 3 29 12 27 24 16 29 5 24 3 13z', 'M9 5L14 14 3 13z M14 14L27 24 16 29z M20 3L29 12 20 11z'],
  fuel: ['M12 2H20V6H23C26 6 27 8 27 10V26C27 29 25 30 23 30H9C7 30 5 29 5 26V10C5 8 6 6 9 6H12z', 'M16 11C21 17 21 19 21 21A5 5 0 0 1 11 21C11 19 11 17 16 11z'],
  conductor: ['M3 5H29V9H3z M3 23H29V27H3z M6 9H26V23H6z', 'M6 11H26V13.5H6z M6 15H26V17.5H6z M6 19H26V21.5H6z'],
  battery: ['M11 1H21V5H11z M7 5H25V31H7z', 'M18 8L10 19H15L13 28 22 16H17z'],
  part: ['M13 1H19L20 5 24 7 28 5 31 10 28 13V18L31 21 28 27 24 25 20 27 19 31H13L12 27 8 25 4 27 1 21 4 18V13L1 10 4 5 8 7 12 5z', 'M10 16A6 6 0 1 0 22 16 6 6 0 1 0 10 16z'],
  chip: ['M7 7H25V25H7z M10 2H13V6H10z M19 2H22V6H19z M10 26H13V30H10z M19 26H22V30H19z M2 10H6V13H2z M2 19H6V22H2z M26 10H30V13H26z M26 19H30V22H26z', 'M12 12H20V20H12z'],
  drone: ['M1 6H13V9H9V12H23V9H19V6H31V9H26V12L28 15V22L23 26H9L4 22V15L6 12V9H1z M8 27H12L10 31H6z M20 27H24L26 31H22z', 'M11.5 19A4.5 4.5 0 1 0 20.5 19 4.5 4.5 0 1 0 11.5 19z'],
  spice: ['M2 17H30C30 25 25 30 20 30H12C7 30 2 25 2 17z M5 15C8 10 12 5 16 3 20 5 24 10 27 15z', 'M12 11H14.5V13.5H12z M17 8H19.5V10.5H17z M18 12H20.5V14.5H18z M4 20H28L27 22.5H5z'],
  wine: ['M13 1H19V9C23 11 24 14 24 18V31H8V18C8 14 9 11 13 9z', 'M8 18H24V26H8z'],
  crystal: ['M16 1L23 12 16 31 9 12z M5 13L8 17 5 26 2 17z M27 13L30 17 27 26 24 17z', 'M16 1V31L9 12z'],
  relic: ['M7 2H25V6H22C27 10 28 14 28 18 28 24 24 28 21 28V31H11V28C8 28 4 24 4 18 4 14 5 10 10 6H7z', 'M16 11L23 18 16 25 9 18z'],
};
export const GOOD_COLORS: Record<GoodId, string> = {
  ice: '#a9e3e6', grain: '#e6c66b', cloth: '#cf9fdc', med: '#f08ba0', polymer: '#a3d468', iron: '#b9aca4', fuel: '#e9e2cf', conductor: '#de8069',
  battery: '#5fc7b5', part: '#96aab5', chip: '#7ed3a2', drone: '#7fb0f0', spice: '#f2a04a', wine: '#d06fa8', crystal: '#a995f5', relic: '#d9b44a',
};
/** In its own colour on the dark, or in whatever `color` the light sheet gives it. */
export const GoodIcon = ({ good, plain, size = 28 }: { good: GoodId; plain?: boolean; size?: number }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} className="good-icon" style={plain ? undefined : { color: GOOD_COLORS[good] }} aria-hidden="true">
    <path fill="currentColor" d={GOODS_ART[good][0]} /><path fill="#0b2229" fillOpacity=".38" d={GOODS_ART[good][1]} />
  </svg>
);
/** The hold, slot by slot: each box takes as many as its size. */
export function HoldGrid({ size, items }: { size: number; items: { good: GoodId; qty: number }[] }) {
  const cells = items.flatMap(({ good, qty }) => Array.from({ length: qty * GOODS[good].size }, () => GOOD_COLORS[good]));
  return <div className="hold" style={{ '--columns': size <= 40 ? 20 : size <= 70 ? 35 : 40 } as React.CSSProperties} aria-hidden="true">{Array.from({ length: Math.max(size, cells.length) }, (_, i) => <i key={i} style={cells[i] ? { background: cells[i] } : undefined} />)}</div>;
}

export const Arrow = ({ up }: { up: boolean }) => <svg viewBox="0 0 12 12" className="arrow" aria-hidden="true"><path d={up ? 'M6 0L12 7H8V12H4V7H0z' : 'M6 12L0 5H4V0H8V5H12z'} fill="currentColor" /></svg>;
export const Pencil = () => <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="M1 13L11 3 15 7 5 17H1z M12.4 1.6L14 0 18 4 16.4 5.6z" fill="currentColor" /></svg>;

const TABS = {
  map: <><circle cx="13" cy="13" r="7.5" fill="currentColor" /><path d="M2 17C6 21 24 13 24 8" fill="none" stroke="currentColor" strokeWidth="2.6" /></>,
  market: <path d="M4 9L13 4 22 9 13 14z M4 11.5L12 16V23L4 18.5z M22 11.5L14 16V23L22 18.5z" fill="currentColor" />,
  rank: <path d="M10 5H16V22H10z M3 12H8.5V22H3z M17.5 15H23V22H17.5z" fill="currentColor" />,
  me: <path d="M7 9C13 5 21 8 25 13 21 18 13 21 7 17z M1 10H5.5V16H1z M8 8L5 2H10L15 6.6z" fill="currentColor" />,
};
export type Tab = keyof typeof TABS;
export const TabIcon = ({ tab }: { tab: Tab }) => <svg viewBox="0 0 26 26" width="24" height="24" aria-hidden="true">{TABS[tab]}</svg>;
