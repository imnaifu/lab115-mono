// Flat cut-paper pictures in a few inks: planets, goods, the hold and icons. Shadows are hatching in the
// colour of space, never gradients. `Inks` holds the hatches and has to be on the page once.
import type { ReactNode } from 'react';
import { GOODS, type EventKind, type GoodId } from '../server/src/rules.ts';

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
  station: <><path d="M-4-42H4V42H-4z M-42-4H42V4H-42z" fill="#a991b5" /><circle r="29" fill="none" stroke="#efe5f3" strokeWidth="9" /><path d="M-29 0A29 29 0 0 0 29 0" fill="none" stroke="#a991b5" strokeWidth="9" /><circle r="13" fill="#f2e05a" /><path d="M-13 0A13 13 0 0 0 13 0z" fill="#d9a63f" /><path d="M-9-47H9V-37H-9z M-9 37H9V47H-9z M-47-9H-37V9H-47z M37-9H47V9H37z" fill="#5fe0c8" /></>,
  bay: <><circle r="40" fill="#3f6fae" /><g clipPath="url(#globe)"><path d="M-42 14C-30 6-22 20-10 14S10 6 20 14 34 18 42 12V20C34 26 28 20 20 22S0 16-10 22-30 16-42 22z M-42 29C-26 22-16 34 0 29S28 24 42 30V36C26 32 14 40 0 36S-28 30-42 36z" fill="#9fc6e8" /><path d="M-42-42H42V-14C34-6 26-6 20-12 14-2 0-2-6-10-14-2-28-2-32-12-38-8-42-10-42-14z" fill="#efe5f3" /><path d="M8-16L-6 4H2L-4 20 14-2H6L14-16z" fill="#f2e05a" /></g>{SHADE}</>,
  forge: <><circle r="40" fill="#b6533f" /><g clipPath="url(#globe)"><path d="M-42-6L-26-14-14-2 0-12 10-30 6-42M-14-2L-18 16-2 24-6 42M-18 16L-42 24M0-12L16 0 42-8M16 0L14 20 32 34M-2 24L14 20" fill="none" stroke="#f2b04a" strokeWidth="6.5" strokeLinejoin="round" /></g>{SHADE}</>,
  ring: <><circle r="40" fill="#6a5a9e" /><g clipPath="url(#globe)"><path d="M-42 42V-2H-32V-14H-22V6H-16V-26H-10V-34H-6V-26H0V0H6V-18H18V8H24V-8H34V4H42V42z" fill="#2a1033" /><path d="M-42 42V16H-28V8H-18V20H-6V10H8V22H16V14H30V20H42V42z" fill="#e0688a" /><path d="M-13-20H-9V-16H-13z M-13-11H-9V-7H-13z M-7-15H-3V-11H-7z M-29-9H-25V-5H-29z M9-12H13V-8H9z M9-3H13V1H9z M27-3H31V1H27z M-25 13H-21V17H-25z M-2 15H2V19H-2z M-36 21H-32V25H-36z M21 19H25V23H21z M8 27H12V31H8z M-14 26H-10V30H-14z" fill="#f2e05a" /></g>{SHADE}<path d="M-52-14C-30-30 26-34 52-18L50-15C24-29-28-26-50-11z" fill="#efe5f3" /></>,
  frost: <><circle r="40" fill="#d6ecea" /><g clipPath="url(#globe)"><path d="M-42-8L-26-22-14-6 2-24 16-4 28-16 42 0V8L26-4 16 10 2-10-14 10-26-8-42 6z M-42 26L-24 14-10 28 8 16 22 30 42 18V26L22 40 8 24-10 38-24 22-42 34z" fill="#3a9aa0" /></g>{SHADE}</>,
  vine: <><path d="M-38-14C-48-24-36-36-29-30-30-44-12-48-7-39 0-52 17-48 18-37 30-42 42-28 35-19A40 40 0 1 1-38-14z" fill="#2f9b8c" /><path d="M-30-14L-22-34-14-14z M-14-10L-3-36 8-10z M8-14L17-34 26-14z M-24 14L-16-4-8 14z M-4 18L6-4 16 18z" fill="#c9dc8a" />{SHADE}</>,
  dune: <><circle cx="-34" cy="-34" r="11" fill="#f2e05a" /><circle cx="-14" cy="-45" r="7" fill="#ff9a4a" /><circle r="40" fill="#2a1033" /><circle r="38" fill="#e0b045" /><g clipPath="url(#globe)"><path d="M-42-4C-26-18-10-14 4-4 14-12 30-14 42-6V8C26 0 14 2 4 10-10 2-26 0-42 10z" fill="#c47a3c" /><path d="M-42 24C-24 8-6 14 8 24 20 14 34 14 42 20V42H-42z" fill="#a34b3c" /></g>{SHADE}</>,
  rose: <><circle r="40" fill="#e88fa6" /><g clipPath="url(#globe)"><path d="M-42 42V14C-34 6-24 8-20 14-12 4 4 4 8 14 16 6 30 8 32 16 38 12 42 14 42 18V42z" fill="#efe5f3" /><path d="M-42-26C-24-32-6-24 12-28S34-30 42-26V-21C30-24 22-20 8-22S-24-26-42-20z" fill="#f6c9d0" /></g>{SHADE}<path d="M-24 0H24L16 9H-16z M-3 9H3L1 26H-1z" fill="#2a1033" /><path d="M-18 0V-8H-12V-16H-6V-24H-2V-32H2V-24H6V-16H12V-8H18V0z" fill="#4b3a86" /><path d="M-9-11H-6V-7H-9z M-2-18H2V-13H-2z M6-11H9V-7H6z M-2-7H2V-3H-2z" fill="#f2e05a" /></>,
  moon: <><path d="M0-46L12-30 30-34 30-16 46-4 34 10 36 30 16 30 0 44-16 30-36 30-34 10-46-4-30-16-30-34-12-30z" fill="#c2453f" /><path d="M0-38L26-22V16L0 34-26 16V-22z" fill="#d6cbdd" /><path d="M0-38L26-22V16L0 34z" fill="url(#hatch)" /><path d="M0-20L14-11V8L0 17-14 8V-11z" fill="#2a1033" /><path d="M0-12L7-7V4L0 9-7 4V-7z" fill="#e0688a" /><path d="M-26-22L-14-11M26-22L14-11M-26 16L-14 8M26 16L14 8" stroke="#2a1033" strokeWidth="3" /></>,
  rust: <><circle r="40" fill="#8d6f63" /><g clipPath="url(#globe)"><path d="M-42 10C-20 2-4 14 14 8S34 6 42 10V42H-42z" fill="#5d4350" /></g>{SHADE}<path d="M-36 12L-6-34 6-28-14 18z" fill="#b6c3c4" /><path d="M-6-34L6-28-14 18-20 16z" fill="url(#hatch)" /><path d="M-24-2L-40-8-36 12z" fill="#e0688a" /><path d="M4 18L14-12 32-6 34 20z" fill="#d9cddd" /><circle cx="22" cy="-2" r="5" fill="#2a1033" /><path d="M-10 26L20 20 26 30-4 34z" fill="#f2b04a" /></>,
  dusk: <><circle r="40" fill="#4b3a86" /><circle r="40" fill="url(#dots)" /><path d="M-30 24H30V30H-30z M-26 18H26V24H-26z M-22-8H22V-2H-22z M-26-8L0-28 26-8z" fill="#efe5f3" /><path d="M-20-2H-13V18H-20z M-7-2H-3V18H-7z M3-2H7V18H3z M13-2H20V18H13z" fill="#b9a2f0" /><path d="M0-20L5-14 0-9-5-14z" fill="#5fe0c8" /><path d="M-3 0H3V18H-3z" fill="#5fe0c8" /></>,
};
export const PlanetArt = ({ id }: { id: string }) => <>{PLANETS[id]}</>;
export const PlanetIcon = ({ id, size }: { id: string; size: number }) => (
  <svg viewBox="-54 -54 108 108" width={size} height={size} className="planet-icon" aria-hidden="true"><PlanetArt id={id} /></svg>
);
/** The burst behind the planet the pirates are at. */
/** A skull on a red badge, 22 across around the middle: the pirates are here. */
export const PirateBadge = () => (
  <g>
    <circle r="9.7" fill="#ff4d6a" stroke="#34163f" strokeWidth="2.5" />
    <path d="M0-5.9A5.3 5.3 0 0 1 3.3 3.3V5.9H-3.3V3.3A5.3 5.3 0 0 1 0-5.9z" fill="#efe5f3" />
    <path d="M-3.6-2H-.8V.8H-3.6z M.8-2H3.6V.8H.8z M-.7 2H.7V3.3H-.7z M-1.6 4.4H-.9V5.9H-1.6z M.9 4.4H1.6V5.9H.9z" fill="#1b0822" />
  </g>
);

/** A shape in the good's own colour, and what is cut into it. */
const GOODS_ART: Record<GoodId, [shape: string, cut: string]> = {
  rime: ['M12 3L22 2 29 12 27 25 17 30 6 27 2 15z', 'M12 3L15 13 2 15z M15 13L29 12 17 30z'],
  algae: ['M14 31C15 22 8 20 8 13 8 8 11 6 10 1 16 5 15 11 14 14 17 10 17 6 22 3 21 9 25 11 23 17 21 22 18 24 18 31z M3 14C8 15 11 19 12 25 6 25 3 20 3 14z M29 17C24 18 21 21 20 26 26 27 29 22 29 17z', 'M15 31C16 23 14 19 15 15L17 15C17 20 18 24 17 31z'],
  scrap: ['M13 1H19L20 5 24 7 28 5 31 10 28 13V18L31 21 28 27 24 25 20 27 19 31H13L12 27 8 25 4 27 1 21 4 18V13L1 10 4 5 8 7 12 5z', 'M10 16A6 6 0 1 0 22 16 6 6 0 1 0 10 16z'],
  steel: ['M11 5H21L24 14H8z M4 17H13L15.5 27H1z M19 17H28L31 27H16.5z', 'M12.5 8H19.5L20 10H12z M5.5 20H11.5L12 22H5z M20.5 20H26.5L27 22H20z'],
  gem: ['M16 1L23 10 20 31H12L9 10z M5 13L8 18 10 31H4L1 20z M27 13L31 20 28 31H22L24 18z', 'M16 1V31H20L23 10z'],
  water: ['M12 2H20V6H24C27 6 28 8 28 11V26C28 29 26 30 24 30H8C6 30 4 29 4 26V11C4 8 5 6 8 6H12z', 'M16 10C21 16 22 18 22 21A6 6 0 0 1 10 21C10 18 11 16 16 10z'],
  ration: ['M5 4H27V9L25 11V27L27 30H5L7 27V11L5 9z', 'M5 4H27V7H5z M11 14H21V17H11z M11 20H21V23H11z'],
  gel: ['M10 2H22V7H20V11L26 23C27 27 25 30 22 30H10C7 30 5 27 6 23L12 11V7H10z', 'M10 19H22L24.5 24C25 27 24 28 22 28H10C8 28 7 27 7.5 24z'],
  armour: ['M5 3H27V17C27 24 22 28 16 31 10 28 5 24 5 17z', 'M16 3H27V17C27 24 22 28 16 31z M8 6H11V9H8z'],
  blaster: ['M2 9H22V7H26V9H31V14H26V17H19L17 21H14L12 30H4L7 17H2z', 'M5 11H20V13H5z M19 15H16L14 19H16.5z'],
  sword: ['M25 1L30 6 15 22 10 17z M7 16L16 25 13 28 11 26 5 31 1 27 6 21 4 19z', 'M27 3L30 6 15 22 12.5 19.5z'],
  droid: ['M15 1H17V5H24C27 5 28 7 28 9V20C28 23 26 24 24 24H20V27H25V31H7V27H12V24H8C6 24 4 23 4 20V9C4 7 5 5 8 5H15z M0 11H3V18H0z M29 11H32V18H29z', 'M8 10H14V15H8z M18 10H24V15H18z M10 18H22V20H10z'],
  spice: ['M2 17H30C30 25 25 30 20 30H12C7 30 2 25 2 17z M5 15C8 10 12 5 16 3 20 5 24 10 27 15z', 'M12 11H14.5V13.5H12z M17 8H19.5V10.5H17z M18 12H20.5V14.5H18z M4 20H28L27 22.5H5z'],
  relic: ['M7 2H25V6H22C27 10 28 14 28 18 28 24 24 28 21 28V31H11V28C8 28 4 24 4 18 4 14 5 10 10 6H7z', 'M16 11L23 18 16 25 9 18z'],
};
export const GOOD_COLORS: Record<GoodId, string> = {
  rime: '#cfeef2', algae: '#7ed3a2', scrap: '#de8069', steel: '#b9aca4', gem: '#e08af0', water: '#5fa8e6', ration: '#c3d96b', gel: '#f08ba0',
  armour: '#c08a63', blaster: '#5fc7b5', sword: '#a995f5', droid: '#e9e2cf',
  spice: '#f2a04a', relic: '#d9b44a',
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

/** The three parts a ship can improve, in the same flat shapes as the ships. */
export const PartIcon = ({ part }: { part: 'hold' | 'engine' | 'weapon' }) => (
  <svg className="part-icon" viewBox="0 0 64 48" width="64" height="48" aria-hidden="true">
    {part === 'hold' && <><path d="M10 14h44v28H10z" fill="#e98a5b" /><path d="M10 14l8-8h28l8 8z" fill="#f2e05a" /><path d="M10 30h44v12H10z" fill="#b7603f" /><path d="M27 14h10v12H27z" fill="#efe5f3" /></>}
    {part === 'engine' && <><path d="M20 16L2 24l18 8z" fill="#f2e05a" /><path d="M20 20l-9 4 9 4z" fill="#efe5f3" /><path d="M20 10h8v28h-8z" fill="#efe5f3" /><path d="M28 14h24l8 10-8 10H28z" fill="#3fb8a6" /><path d="M28 24h32l-8 10H28z" fill="#27806f" /></>}
    {part === 'weapon' && <><path d="M8 18h30v14H8z" fill="#e0688a" /><path d="M8 25h30v7H8z" fill="#a3466a" /><path d="M38 21h16v8H38z" fill="#efe5f3" /><path d="M54 18h5v14h-5z" fill="#f2e05a" /><path d="M16 32h12v10H16z" fill="#8a6a9a" /><path d="M14 10h14v8H14z" fill="#8a6a9a" /></>}
  </svg>
);

/** Gold, silver and bronze, each as its face, its rim and its number. */
const MEDALS = [['#f7b733', '#a85a12', '#4a2205'], ['#cfd6e4', '#76809a', '#2a1033'], ['#dc8a52', '#8a4420', '#3d1905']];
/** A medal on its ribbon, for a place in the first three. */
export function Medal({ place }: { place: number }) {
  const [face, rim, ink] = MEDALS[place - 1];
  return (
    <svg className="medal" width="34" height="42" viewBox="0 0 34 42" role="img" aria-label={String(place)}>
      <path d="M5 0h10l6 14h-10z" fill="#e0688a" /><path d="M29 0h-10l-6 14h10z" fill="#3fb8a6" />
      <circle cx="17" cy="26" r="15" fill={rim} /><circle cx="17" cy="26" r="12" fill={face} />
      <text x="17" y="33" textAnchor="middle" fill={ink}>{place}</text>
    </svg>
  );
}

const EVENT_ICONS: Record<EventKind, ReactNode> = {
  war: <path d="M-5-5 4 4M5-5-4 4M-6 2-2 6M6 2 2 6" fill="none" stroke="currentColor" strokeWidth="2" />,
  truce: <path d="M-5 7V-7H6L3-3.5 6 0H-3V7z" fill="currentColor" />,
  festival: <path d="M-7-5H7V-3.5H-7zM-6.5-3.5h4l-2 5zM-2-3.5h4L0 3zM2.5-3.5h4l-2 5z" fill="currentColor" />,
  plague: <path d="M-2-6H2V-2H6V2H2V6H-2V2H-6V-2H-2z" fill="currentColor" />,
  storm: <path d="M2-7-5 1H-1L-3 7 5-2H1z" fill="currentColor" />,
  strike: <path d="M-5-5h3.5V5H-5zM1.5-5H5V5H1.5z" fill="currentColor" />,
  lode: <path d="M-6-2-3-6H3L6-2 0 6z" fill="currentColor" />,
  harvest: <path d="M-1 7V2C-5 2-6-1-6-4-3-4-1-3 0-1 1-3 3-4 6-4 6-1 5 2 1 2V7z" fill="currentColor" />,
};
/** An event's badge, around 0 0: full once it is on, an outline while it is only announced. */
export const EventBadge = ({ kind, on }: { kind: EventKind; on: boolean }) => (
  <g color={on ? '#2a1033' : '#f2e05a'}>
    <circle r="10" fill={on ? '#f2e05a' : '#2a1033'} stroke={on ? '#2a1033' : '#f2e05a'} strokeWidth="1.5" strokeDasharray={on ? undefined : '3 2'} />{EVENT_ICONS[kind]}
  </g>
);
export const EventIcon = ({ kind, on, size }: { kind: EventKind; on: boolean; size: number }) => <svg viewBox="-11 -11 22 22" width={size} height={size} aria-hidden="true"><EventBadge kind={kind} on={on} /></svg>;
