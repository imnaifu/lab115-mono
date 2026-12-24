// Flat pictures with a dark outline: planets, ships and goods.
import { useId, type ReactNode } from 'react';
import { GOODS, type GoodId, type Part } from '../server/src/rules.ts';

const LINE = { stroke: '#0c0f1c', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Ball({ fill, children }: { fill: string; children?: ReactNode }) {
  const id = useId();
  return (
    <>
      <defs>
        <clipPath id={id}><circle r="27" /></clipPath>
        <radialGradient id={`${id}l`} cx="32%" cy="26%" r="80%"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".38" stopColor="#fff" stopOpacity="0" /><stop offset=".62" stopColor="#0b0930" stopOpacity=".12" /><stop offset="1" stopColor="#0b0930" stopOpacity=".78" /></radialGradient>
        <radialGradient id={`${id}g`}><stop offset=".62" stopColor={fill} stopOpacity=".5" /><stop offset="1" stopColor={fill} stopOpacity="0" /></radialGradient>
      </defs>
      <circle r="41" fill={`url(#${id}g)`} />
      <circle r="27" fill={fill} />
      <g clipPath={`url(#${id})`}>{children}<circle r="27" fill={`url(#${id}l)`} /></g>
    </>
  );
}
function Ring() {
  const id = useId();
  const band = (
    <>
      <ellipse rx="43" ry="11" transform="rotate(-16)" fill="none" stroke="#ffe3b0" strokeWidth="5" strokeOpacity=".9" />
    </>
  );
  return (
    <>
      {band}
      <Ball fill="#c9b8e0"><path d="M-30-14H30v7H-30z" fill="#e2d7f0" /></Ball>
      <defs><clipPath id={id}><path d="M-50 14L50-15V40H-50z" /></clipPath></defs>
      <g clipPath={`url(#${id})`}>{band}</g>
    </>
  );
}
const PLANETS: Record<string, () => ReactNode> = {
  bay: () => <Ball fill="#a9d3ee"><path d="M-30-6q8-8 16 0t16 0 16 0 16 0V-16H-30z" fill="#fff" /><path d="M-22 10q6-5 12 0t12 0M2 19q5-4 10 0t10 0" fill="none" stroke="#2f6fb0" strokeWidth="2.5" strokeLinecap="round" /></Ball>,
  forge: () => <Ball fill="#ef9a7f"><path d="M-30 8l12-5 8 8 11-9 9 7 20-6V30H-30z" fill="#f7c948" /><circle cx="-8" cy="-11" r="5" fill="#cf6f55" /><circle cx="11" cy="-14" r="3" fill="#cf6f55" /></Ball>,
  ring: () => <Ring />,
  frost: () => <Ball fill="#eef6fa"><path d="M-30 12L-12-4-2 8 10-8 30 12V30H-30z" fill="#bfe0ea" /></Ball>,
  vine: () => <Ball fill="#b9dcc0"><circle cx="-10" cy="-8" r="10" fill="#7fb98c" /><circle cx="12" cy="9" r="13" fill="#7fb98c" /><circle cx="-13" cy="17" r="5" fill="#7fb98c" /></Ball>,
  rose: () => <Ball fill="#f2b8cb"><path d="M-30-13q15 6 30 0t30 0v9q-15 6-30 0t-30 0zM-30 9q15 6 30 0t30 0v6q-15 6-30 0t-30 0z" fill="#dd8fab" /></Ball>,
  moon: () => <><Ball fill="#e9e2d0"><circle cx="-8" cy="6" r="8" fill="#cfc5ab" /><circle cx="9" cy="-9" r="5" fill="#cfc5ab" /></Ball><circle cx="31" cy="-22" r="7" fill="#a9d3ee" /><path d="M31-15a7 7 0 0 0 6.5-9.5 8 8 0 0 1-9.5 8.800z" fill="#4c6a9c" /></>,
  rust: () => <Ball fill="#b98a72"><circle cx="-9" cy="-7" r="8" fill="#94664f" /><circle cx="10" cy="10" r="9" fill="#94664f" /><circle cx="12" cy="-13" r="4" fill="#94664f" /></Ball>,
  dusk: () => <Ball fill="#5f6fb3"><path d="M-12-5h.1M4-13h.1M12 3h.1M-4 10h.1M-17 12h.1M8 17h.1" stroke="#f7c948" strokeWidth="5" strokeLinecap="round" /></Ball>,
  dune: () => <Ball fill="#ecd3a4"><path d="M-30-8q15-9 30 0t30 0V2q-15 9-30 0t-30 0z" fill="#d8b173" /><path d="M-30 15q15-7 30 0t30 0" fill="none" stroke="#d8b173" strokeWidth="4" /></Ball>,
};
export const PlanetArt = ({ id }: { id: string }) => <>{PLANETS[id]?.()}</>;
export const PlanetIcon = ({ id, size }: { id: string; size: number }) => (
  <svg viewBox="-46 -46 92 92" width={size} height={size} aria-hidden="true"><PlanetArt id={id} /></svg>
);

const GOODS_ART: Record<GoodId, ReactNode> = {
  ice: <><path d="M35 5L22 13M34 15l-9 4M24 4l-7 7" stroke="#a9d3ee" strokeWidth="2.5" strokeLinecap="round" /><path d="M14 12l10 4 3 9-7 8-11-1-5-9z" fill="#a9d3ee" {...LINE} /><path d="M14 12l1 10-11 1M15 22l5 11M15 22l12 3" fill="none" {...LINE} /></>,
  grain: <><path d="M12 12Q4 18 6 28q2 5 13 5t13-5q2-10-6-16z" fill="#ecd3a4" {...LINE} /><path d="M11 6l3 6h10l3-6-8 3z" fill="#ecd3a4" {...LINE} /><path d="M19 18v9M15 21l4 3 4-3" fill="none" {...LINE} /></>,
  cloth: <><path d="M5 13l8-6h20l-6 6z" fill="#f7dbe5" {...LINE} /><path d="M5 13h22v18H5zM27 13l6-6v18l-6 6z" fill="#f2b8cb" {...LINE} /><path d="M11 13v18" {...LINE} /></>,
  med: <><rect x="5" y="9" width="28" height="22" rx="5" fill="#f4b9b0" {...LINE} /><path d="M19 14V26M13 20H25" {...LINE} /></>,
  polymer: <><path d="M19 4l13 7.5v15L19 34 6 26.5v-15z" fill="#b9dcc0" {...LINE} /><circle cx="19" cy="19" r="4.5" fill="#fff" {...LINE} /><path d="M19 14.5V9M23 21.5l5 3M15 21.5l-5 3" {...LINE} /></>,
  iron: <><path d="M12 7l13-2 9 10-2 13-12 6-13-5-3-12z" fill="#aab1bf" {...LINE} /><circle cx="15" cy="16" r="3.5" fill="#8b93a5" {...LINE} /><circle cx="25" cy="23" r="4.5" fill="#8b93a5" {...LINE} /></>,
  fuel: <><rect x="8" y="6" width="22" height="27" rx="4" fill="#ef9a7f" {...LINE} /><path d="M8 14h22M8 25h22" {...LINE} /></>,
  conductor: <><circle cx="19" cy="19" r="13" fill="#d9925f" {...LINE} /><circle cx="19" cy="19" r="5" fill="#fff" {...LINE} /><path d="M10 14a11 11 0 0 1 5-4" fill="none" {...LINE} /></>,
  battery: <><path d="M15 4h8v5h-8z" fill="#c9ced8" {...LINE} /><rect x="9" y="8" width="20" height="26" rx="4" fill="#b9dcc0" {...LINE} /><path d="M20 13l-5 8h8l-5 8" fill="none" {...LINE} /></>,
  part: <><path d="M16 4h6l1 5 5 2 4-3 4 5-3 4v4l3 4-4 5-4-3-5 2-1 5h-6l-1-5-5-2-4 3-4-5 3-4v-4l-3-4 4-5 4 3 5-2z" transform="translate(2 2) scale(.9)" fill="#c9ced8" {...LINE} /><circle cx="19" cy="19" r="4.5" fill="#fff" {...LINE} /></>,
  chip: <><path d="M13 4V34M25 4V34M4 13H34M4 25H34" stroke="#b9dcc0" strokeWidth="2.5" strokeLinecap="round" /><rect x="8" y="8" width="22" height="22" rx="3" fill="#b9dcc0" {...LINE} /><rect x="14" y="14" width="10" height="10" fill="#fff" {...LINE} /></>,
  drone: <><path d="M6 10h8M24 10h8M10 10l5 7M28 10l-5 7" fill="none" stroke="#c9b8e0" strokeWidth="2.5" strokeLinecap="round" /><rect x="8" y="15" width="22" height="13" rx="6" fill="#c9b8e0" {...LINE} /><circle cx="19" cy="21.5" r="3.5" fill="#fff" {...LINE} /><path d="M13 28l-3 6M25 28l3 6" stroke="#c9b8e0" strokeWidth="2.5" strokeLinecap="round" /></>,
  spice: <><path d="M5 18h28q-1 14-14 14T5 18z" fill="#fff" {...LINE} /><path d="M8 18q2-9 11-11 9 2 11 11z" fill="#ef9a7f" {...LINE} /></>,
  wine: <><path d="M15 4h8v8q6 4 6 10v11H9V22q0-6 6-10z" fill="#a8557a" {...LINE} /><path d="M9 22h20v7H9z" fill="#fdf1cc" {...LINE} /></>,
  crystal: <><path d="M12 6h14l8 10-15 18L4 16z" fill="#a9e0e6" {...LINE} /><path d="M4 16h30M13 16l6 18 6-18-6-10z" fill="none" {...LINE} /></>,
  relic: <><path d="M12 5h14l-2 7q8 5 8 12-1 9-13 9T6 24q0-7 8-12z" fill="#d8b173" {...LINE} /><path d="M8 20l5 3 6-4 6 4 5-3" fill="none" {...LINE} /></>,
};
const GOOD_COLORS: Record<GoodId, string> = {
  ice: '#a9d3ee', grain: '#ecd3a4', cloth: '#f2b8cb', med: '#f4b9b0', polymer: '#b9dcc0', iron: '#aab1bf', fuel: '#ef9a7f', conductor: '#d9925f',
  battery: '#8fcf9d', part: '#c9ced8', chip: '#7fd1b9', drone: '#c9b8e0', spice: '#f0b46a', wine: '#a8557a', crystal: '#6fc6d0', relic: '#d8b173',
};
/** The hold, slot by slot: each box takes as many as its size. Goods aboard are solid, those about to be bought dimmer. */
export function HoldGrid({ size, items }: { size: number; items: { good: GoodId; qty: number; planned?: boolean }[] }) {
  const cells = items.flatMap(({ good, qty, planned }) => Array.from({ length: qty * GOODS[good].size }, (_, i) => ({ color: GOOD_COLORS[good], first: i % GOODS[good].size === 0, planned })));
  return (
    <div className={`hold ${size > 40 ? 'dense' : ''}`} aria-hidden="true">
      {Array.from({ length: Math.max(size, cells.length) }, (_, i) => <i key={i} className={cells[i]?.first ? 'first' : ''} style={cells[i] && { background: cells[i].color, opacity: cells[i].planned ? 0.7 : 1 }} />)}
    </div>
  );
}
export const GoodIcon = ({ good }: { good: GoodId }) => <span className="tile" style={{ '--tint': GOOD_COLORS[good] } as React.CSSProperties}><svg viewBox="0 0 38 38" width="28" height="28" aria-hidden="true">{GOODS_ART[good]}</svg></span>;

const PART_ART = {
  hold: <path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" />,
  engine: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  weapon: <><circle cx="12" cy="12" r="6.5" /><path d="M12 2v6M12 16v6M2 12h6M16 12h6" /></>,
};
export const PartIcon = ({ part }: { part: Part }) => <span className="tile plain"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{PART_ART[part]}</svg></span>;

const TABS = {
  map: <><circle cx="12" cy="12" r="5" /><path d="M4 16c-6 5 3 5 11-1S25 4 19 7" /></>,
  market: <path d="M4 9h16l-1.5 11h-13zM8 9a4 4 0 0 1 8 0" />,
  news: <path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7.5 9h6M7.5 12.5h6M7.5 16h4" />,
  rank: <path d="M4 20v-7h5v7M9 20V5h6v15M15 20v-9h5v9z" />,
  me: <path d="M12 2.5c4 3 5 7 4.5 12h-9C7 9.5 8 5.5 12 2.5zM7.5 11L4 16v3l4-2M16.5 11l3.5 5v3l-4-2M12 8v2M10 18l2 3.5 2-3.5" />,
};
export type Tab = keyof typeof TABS;
export const TabIcon = ({ tab }: { tab: Tab }) => <svg viewBox="0 0 24 24" aria-hidden="true">{TABS[tab]}</svg>;
