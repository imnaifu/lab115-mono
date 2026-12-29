// The picture a shared link shows (public/share.png, 1200 × 630) and the home-screen icon (public/icon.png, 180 × 180),
// drawn with the game's own planets and ships. `sh design/source/share.sh` makes both; then raise ?v= in index.html, or Cloudflare keeps the old ones.
import { renderToStaticMarkup } from 'react-dom/server';
import { Inks, PlanetIcon } from '../../src/art.tsx';
import { ShipArt } from '../../src/ship.tsx';

const icon = process.argv[2] === 'icon';
const at = (left: number, top: number) => ({ position: 'absolute', left, top }) as const;
const Ship = ({ look, craft, width, turn = 0 }: { look: number; craft: 'freighter' | 'pirate' | 'smuggler'; width: number; turn?: number }) => (
  <svg viewBox="-6 -10 112 70" width={width} style={{ transform: `rotate(${turn}deg)`, overflow: 'visible' }}><ShipArt look={look} craft={craft} /></svg>
);
// Scattered, the same every time, and none behind the words.
const scatter = (seed: number) => { const wave = Math.sin(seed * 127.1) * 43758.5453; return wave - Math.floor(wave); };
const stars = Array.from({ length: 90 }, (_, i) => [scatter(i + 1) * 1200, scatter(i + 501) * 630, 1 + (i % 3)]).filter(([x, y]) => x > 620 || y < 130 || y > 560);

const Card = () => <>
  <svg width="1200" height="630" style={at(0, 0)}>
    <g fill="none" stroke="#3b1b46" strokeWidth="3">{[210, 330, 450].map((radius) => <circle key={radius} cx="850" cy="315" r={radius} />)}</g>
    {stars.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#efe5f3" opacity=".7" />)}
    <path d="M700 470Q860 300 1040 170" fill="none" stroke="#f2e05a" strokeWidth="8" strokeDasharray="4 18" strokeLinecap="round" />
  </svg>
  <div style={at(960, 60)}><PlanetIcon id="ring" size={200} /></div>
  <div style={at(600, 390)}><PlanetIcon id="forge" size={190} /></div>
  <div style={at(1010, 410)}><PlanetIcon id="frost" size={130} /></div>
  <div style={at(700, 70)}><PlanetIcon id="vine" size={110} /></div>
  <div style={at(770, 235)}><Ship look={1234567} craft="freighter" width={230} turn={-38} /></div>
  <div style={{ ...at(70, 150), fontFamily: 'Title', color: '#efe5f3', fontSize: 128, lineHeight: 1 }}>星际跑商</div>
  <div style={{ ...at(76, 330), fontFamily: 'Title', color: '#f2e05a', fontSize: 72, lineHeight: 1 }}>Star Trade</div>
  <div style={{ ...at(76, 440), color: '#efe5f3', fontSize: 32, lineHeight: 1.45, fontWeight: 600 }}>低买高卖，躲开海盗<br />Buy low, sell high, dodge pirates</div>
</>;
// iOS rounds the corners itself, so the colour has to reach them.
const Icon = () => <div style={at(8, 8)}><PlanetIcon id="ring" size={164} /></div>;

console.log(`<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Title;src:url(fonts/title.woff2)}body{margin:0;background:#2a1033;position:relative;overflow:hidden;font-family:'PingFang SC',sans-serif}</style>${renderToStaticMarkup(<><Inks />{icon ? <Icon /> : <Card />}</>)}`);
