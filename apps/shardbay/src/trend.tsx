// The price and stock charts of the good that is open in the market.
import { useEffect, useState, type PointerEvent } from 'react';
import type { History } from '../server/src/api-types.ts';
import { CHART_MS, type PlanetId } from '../server/src/rules.ts';
import { getHistory } from './api.ts';
import { say } from './lang.ts';
import { clock } from './text.ts';

export type Point = { at: number; value: number };

/** The past day at one planet, asked for again whenever the server has a new reading. */
export function useHistory(planet: PlanetId, now: number, asked: number): History | null {
  const [loaded, setLoaded] = useState<{ planet: PlanetId; history: History } | null>(null);
  const reading = Math.floor(now / CHART_MS);
  useEffect(() => {
    let current = true;
    // Without it the market still works, only without charts, so a failure stays quiet.
    getHistory(planet, reading).then((history) => { if (current) setLoaded({ planet, history }); }, () => undefined);
    return () => { current = false; };
  }, [planet, reading, asked]);
  return loaded?.planet === planet ? loaded.history : null;
}

function scale(points: Point[], width: number, height: number, include: number[] = []) {
  const values = [...points.map(({ value }) => value), ...include];
  const middle = (Math.min(...values) + Math.max(...values)) / 2;
  // At least a tenth of the value from top to bottom, so that a flat line looks flat.
  const reach = Math.max((Math.max(...values) - Math.min(...values)) / 2, middle * 0.05);
  const first = points[0].at;
  const span = Math.max(1, points[points.length - 1].at - first);
  const x = (at: number) => ((at - first) / span) * width;
  const y = (value: number) => height / 2 - ((value - middle) / reach) * (height / 2);
  return { x, y, line: points.map(({ at, value }, i) => `${i ? 'L' : 'M'}${x(at).toFixed(1)} ${y(value).toFixed(1)}`).join('') };
}

/** Half a card wide, so the words are few. `mark` is where the dashed line goes, and `markText` says what it is; `brief` is `show` without the unit. */
export function TrendChart({ name, points, show, brief = show, mark, markText }: { name: string; points: Point[]; show: (value: number) => string; brief?: (value: number) => string; mark: number; markText: string }) {
  const [touched, setTouched] = useState<number | null>(null);
  if (points.length < 2) return <p className="soft">{say('走势图正在积累，每 10 分钟记一次价。', 'The chart is still filling up: one reading every 10 minutes.')}</p>;
  const width = 140;
  const height = 84;
  const { x, y, line } = scale(points, width, height, [mark]);
  const last = points[points.length - 1];
  const shown = touched === null ? last : points[Math.min(touched, points.length - 1)];
  const values = points.map(({ value }) => value);
  const touch = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = points[0].at + Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * (last.at - points[0].at);
    setTouched(points.reduce((best, point, i) => (Math.abs(point.at - at) < Math.abs(points[best].at - at) ? i : best), 0));
  };
  return (
    <figure className="trend">
      <figcaption><span>{name}{shown !== last && ` ${clock(shown.at)}`}</span><b>{show(shown.value)}</b><small>{brief(Math.min(...values))} ~ {brief(Math.max(...values))}</small></figcaption>
      <svg viewBox={`0 -6 ${width} ${height + 12}`} preserveAspectRatio="none" role="img" aria-label={say(`${name}走势：最低 ${show(Math.min(...values))}，最高 ${show(Math.max(...values))}，现在 ${show(last.value)}`, `${name} trend: low ${show(Math.min(...values))}, high ${show(Math.max(...values))}, now ${show(last.value)}`)}
        onContextMenu={(event) => event.preventDefault()} onPointerDown={touch} onPointerMove={touch} onPointerLeave={() => setTouched(null)} onPointerUp={() => setTouched(null)} onPointerCancel={() => setTouched(null)}>
        <path className="area" d={`${line}V${height + 6}H0z`} />
        <path className="base" d={`M0 ${y(mark).toFixed(1)}H${width}`} />
        <path className="line" d={line} />
        {touched !== null && <path className="cross" d={`M${x(shown.at).toFixed(1)} -6V${height + 6}`} />}
        {/* A dot of no length: its round cap stays round however the chart is stretched. */}
        <path className="dot" d={`M${x(shown.at).toFixed(1)} ${y(shown.value).toFixed(1)}h.01`} />
      </svg>
      <div className="row soft"><small>{clock(points[0].at)}</small><small>{say('现在', 'now')}</small></div>
      <small className="soft">{markText}</small>
    </figure>
  );
}
