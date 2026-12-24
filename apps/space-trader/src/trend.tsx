// Price charts: a small one in every market row, a full one for the good that is open.
import { useEffect, useState, type PointerEvent } from 'react';
import type { History } from '../server/src/api-types.ts';
import { STEP_MS, type PlanetId } from '../server/src/rules.ts';
import { getHistory } from './api.ts';
import { say } from './lang.ts';
import { clock, money } from './text.ts';

export type Point = { at: number; price: number };

/** The past day at one planet, asked for again whenever the server has a new reading. */
export function useHistory(planet: PlanetId, now: number, off = false, asked = 0): History | null {
  const [loaded, setLoaded] = useState<{ planet: PlanetId; history: History } | null>(null);
  const reading = Math.floor(now / STEP_MS);
  useEffect(() => {
    if (off) return;
    let current = true;
    // Without it the market still works, only without charts, so a failure stays quiet.
    getHistory(planet, reading).then((history) => { if (current) setLoaded({ planet, history }); }, () => undefined);
    return () => { current = false; };
  }, [planet, reading, off, asked]);
  return loaded?.planet === planet ? loaded.history : null;
}

function scale(points: Point[], width: number, height: number, include: number[] = []) {
  const prices = [...points.map(({ price }) => price), ...include];
  const middle = (Math.min(...prices) + Math.max(...prices)) / 2;
  // At least a tenth of the price from top to bottom, so that a flat price looks flat.
  const reach = Math.max((Math.max(...prices) - Math.min(...prices)) / 2, middle * 0.05);
  const first = points[0].at;
  const span = Math.max(1, points[points.length - 1].at - first);
  const x = (at: number) => ((at - first) / span) * width;
  const y = (price: number) => height / 2 - ((price - middle) / reach) * (height / 2);
  return { x, y, line: points.map(({ at, price }, i) => `${i ? 'L' : 'M'}${x(at).toFixed(1)} ${y(price).toFixed(1)}`).join('') };
}

export function Spark({ points }: { points: Point[] }) {
  const { y, line } = scale(points, 46, 20);
  return (
    <svg className="spark" viewBox="-2 -4 54 28" width="54" height="28" aria-hidden="true">
      <path d={line} /><circle cx="46" cy={y(points[points.length - 1].price)} r="2.5" />
    </svg>
  );
}

export function TrendChart({ points, average }: { points: Point[]; average: number }) {
  const [touched, setTouched] = useState<number | null>(null);
  if (points.length < 2) return <p className="mid small">{say('走势图正在积累，每 10 分钟记一次价。', 'The chart is still filling up: one reading every 10 minutes.')}</p>;
  const width = 300;
  const height = 84;
  const { x, y, line } = scale(points, width, height, [average]);
  const last = points[points.length - 1];
  const shown = touched === null ? last : points[Math.min(touched, points.length - 1)];
  const prices = points.map(({ price }) => price);
  const touch = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = points[0].at + Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * (last.at - points[0].at);
    setTouched(points.reduce((best, point, i) => (Math.abs(point.at - at) < Math.abs(points[best].at - at) ? i : best), 0));
  };
  return (
    <figure className="trend">
      <figcaption><b>{money(shown.price)}</b> <span>{shown === last ? say('现在', 'now') : clock(shown.at)}</span><span className="range">{say('最低', 'low')} {money(Math.min(...prices))} · {say('最高', 'high')} {money(Math.max(...prices))}</span></figcaption>
      <svg viewBox={`0 -6 ${width} ${height + 12}`} preserveAspectRatio="none" role="img" aria-label={say(`价格走势：最低 ${money(Math.min(...prices))}，最高 ${money(Math.max(...prices))}，现在 ${money(last.price)}`, `Price trend: low ${money(Math.min(...prices))}, high ${money(Math.max(...prices))}, now ${money(last.price)}`)}
        onPointerDown={touch} onPointerMove={touch} onPointerLeave={() => setTouched(null)} onPointerUp={() => setTouched(null)} onPointerCancel={() => setTouched(null)}>
        <path className="area" d={`${line}V${height + 6}H0z`} />
        <path className="base" d={`M0 ${y(average).toFixed(1)}H${width}`} />
        <path className="line" d={line} />
        {touched !== null && <path className="cross" d={`M${x(shown.at).toFixed(1)} -6V${height + 6}`} />}
        {/* A dot of no length: its round cap stays round however the chart is stretched. */}
        <path className="dot" d={`M${x(shown.at).toFixed(1)} ${y(shown.price).toFixed(1)}h.01`} />
      </svg>
      <div className="row mid"><small>{clock(points[0].at)}</small><small>{say(`虚线：现在的均价 ${money(average)}`, `Dashed: average now, ${money(average)}`)}</small><small>{say('现在', 'now')}</small></div>
    </figure>
  );
}
