import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { fmtDay, fmtHour, hstMidnight } from '../lib/time.ts';

const shortHour = (t: number) => fmtHour(t).replace(' AM', 'a').replace(' PM', 'p');

export interface ChartPoint { t: number; v: number }

interface Props {
  label: string;
  points: ChartPoint[];
  t0: number;
  t1: number;
  kind: 'area' | 'bars';
  height?: number;
  /** Fill colour per point (bars) or the area colour. */
  color: string | ((i: number) => string);
  /** Optional second series drawn as a thin line (e.g. gusts). */
  overlay?: ChartPoint[];
  /** Small labels pinned to points (e.g. tide highs/lows). */
  markers?: { t: number; v: number; text: string; below?: boolean }[];
  /** Direction arrows under the chart, degrees FROM (meteorological). */
  arrows?: { t: number; deg: number }[];
  yMin?: number;
  /** Keyboard step in ms (Shift = ×6). */
  step: number;
  /** Text shown above the chart for the time under the cursor. */
  readout: (t: number, i: number) => { value: string; detail?: string };
}

const PAD = { l: 8, r: 8, t: 22, b: 34 };
const ARROW_ROW = 22;

export function nearestIndex(points: ChartPoint[], t: number): number {
  let lo = 0, hi = points.length - 1;
  if (hi < 0) return -1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t < t) lo = mid; else hi = mid;
  }
  return Math.abs(points[lo].t - t) <= Math.abs(points[hi].t - t) ? lo : hi;
}

export default function ScrubChart(p: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const now = Date.now();
  const [cursor, setCursor] = useState(() => (now >= p.t0 && now <= p.t1 ? now : p.t0));
  const dragging = useRef(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const h = p.height ?? 170;
  const plotH = h - PAD.t - PAD.b - (p.arrows ? ARROW_ROW : 0);
  const all = p.overlay ? [...p.points, ...p.overlay] : p.points;
  const vMax = Math.max(1, ...all.map((d) => d.v)) * 1.12;
  const vMin = p.yMin ?? Math.min(0, ...all.map((d) => d.v));
  const x = (t: number) => PAD.l + ((t - p.t0) / (p.t1 - p.t0)) * (w - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + plotH - ((v - vMin) / (vMax - vMin)) * plotH;
  const colorAt = (i: number) => (typeof p.color === 'function' ? p.color(i) : p.color);

  const days = useMemo(() => {
    const out: number[] = [];
    for (let d = hstMidnight(p.t0); d < p.t1; d += 86400_000) if (d >= p.t0) out.push(d);
    return out;
  }, [p.t0, p.t1]);

  const areaPath = useMemo(() => {
    if (p.kind !== 'area' || !p.points.length) return '';
    const line = p.points.map((d, i) => `${i ? 'L' : 'M'}${x(d.t).toFixed(1)},${y(d.v).toFixed(1)}`).join('');
    return { line, area: `${line}L${x(p.points[p.points.length - 1].t).toFixed(1)},${y(vMin)}L${x(p.points[0].t).toFixed(1)},${y(vMin)}Z` };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.points, w, h, vMax, vMin]) as { line: string; area: string } | '';

  const idx = nearestIndex(p.points, cursor);
  const cur = p.points[idx];
  const ro = cur ? p.readout(cursor, idx) : { value: '–' };

  const tFromEvent = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left - PAD.l) / (r.width - PAD.l - PAD.r)));
    return p.t0 + f * (p.t1 - p.t0);
  };
  const onDown = (e: PointerEvent) => {
    dragging.current = true;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setCursor(tFromEvent(e));
  };
  const onMove = (e: PointerEvent) => {
    // Mouse: follow hover. Touch/pen: only while the finger is down.
    if (dragging.current || e.pointerType === 'mouse') setCursor(tFromEvent(e));
  };
  const onUp = () => (dragging.current = false);
  const onKey = (e: KeyboardEvent) => {
    const s = p.step * (e.shiftKey ? 6 : 1);
    const map: Record<string, number> = { ArrowRight: s, ArrowUp: s, ArrowLeft: -s, ArrowDown: -s };
    let t: number | null = null;
    if (e.key in map) t = cursor + map[e.key];
    else if (e.key === 'Home') t = p.t0;
    else if (e.key === 'End') t = p.t1;
    else if (e.key === 'PageDown') t = cursor + 86400_000;
    else if (e.key === 'PageUp') t = cursor - 86400_000;
    else if (e.key.toLowerCase() === 'n' && now >= p.t0 && now <= p.t1) t = now;
    if (t != null) {
      e.preventDefault();
      setCursor(Math.min(p.t1, Math.max(p.t0, t)));
    }
  };

  // Hour ticks only when there is room: 6a/12p/6p when wide, just noon when narrow, none on the week view.
  const pxPerHour = (w - PAD.l - PAD.r) / ((p.t1 - p.t0) / 3600_000);
  const tickHours = pxPerHour * 6 >= 46 ? [6, 12, 18] : pxPerHour * 12 >= 46 ? [12] : [];
  const hourTicks = days.flatMap((d) => tickHours.map((hh) => d + hh * 3600_000)).filter((t) => t < p.t1);

  const barW = p.points.length > 1 ? Math.max(1, x(p.points[1].t) - x(p.points[0].t) - 1) : 4;
  const cx = cur ? x(cur.t) : 0;
  const arrowY = h - PAD.b - ARROW_ROW / 2 + 2;
  const arrowEvery = Math.max(1, Math.ceil((p.arrows?.length ?? 0) / Math.max(1, Math.floor(w / 26))));

  return (
    <div className="scrub" ref={wrap}>
      <div className="scrub-readout" aria-hidden="true">
        <span className="scrub-value">{ro.value}</span>
        {ro.detail && <span className="scrub-detail">{ro.detail}</span>}
      </div>
      <svg
        width={w}
        height={h}
        role="slider"
        tabIndex={0}
        aria-label={`${p.label}. Drag, or use arrow keys to move through time. Shift for bigger steps, N for now.`}
        aria-valuemin={p.t0}
        aria-valuemax={p.t1}
        aria-valuenow={Math.round(cursor)}
        aria-valuetext={`${ro.value}${ro.detail ? ', ' + ro.detail : ''}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        className="scrub-svg"
      >
        {/* day separators + labels */}
        {days.map((d) => (
          <g key={d}>
            <line x1={x(d)} x2={x(d)} y1={PAD.t - 6} y2={h - PAD.b} className="grid-day" />
            <text x={x(d) + 3} y={h - 8} className="axis-label">{fmtDay(d)}</text>
          </g>
        ))}
        {hourTicks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={PAD.t} y2={h - PAD.b - (p.arrows ? ARROW_ROW : 0)} className="grid-hour" />
              <text x={x(t)} y={h - 8} className="axis-label faint" textAnchor="middle">{shortHour(t)}</text>
            </g>
          ))}
        {vMin < 0 && <line x1={PAD.l} x2={w - PAD.r} y1={y(0)} y2={y(0)} className="grid-zero" />}

        {p.kind === 'area' && areaPath && (
          <>
            <path d={areaPath.area} fill={colorAt(0)} opacity={0.22} />
            <path d={areaPath.line} fill="none" stroke={colorAt(0)} strokeWidth={2} />
          </>
        )}
        {p.kind === 'bars' &&
          p.points.map((d, i) => (
            <rect key={d.t} x={x(d.t) - barW / 2} y={y(d.v)} width={barW} height={Math.max(0, y(vMin) - y(d.v))} fill={colorAt(i)} rx={barW > 4 ? 1.5 : 0} />
          ))}
        {p.overlay && (
          <path
            d={p.overlay.map((d, i) => `${i ? 'L' : 'M'}${x(d.t).toFixed(1)},${y(d.v).toFixed(1)}`).join('')}
            fill="none"
            className="overlay-line"
          />
        )}
        {p.markers?.map((m) => (
          <text key={m.t} x={x(m.t)} y={y(m.v) + (m.below ? 14 : -7)} className="marker-label" textAnchor="middle">
            {m.text}
          </text>
        ))}
        {p.arrows?.map((a, i) =>
          i % arrowEvery ? null : (
            <g key={a.t} transform={`translate(${x(a.t)},${arrowY}) rotate(${a.deg + 180})`}>
              <path d="M0,-6 L4,4 L0,2 L-4,4 Z" className="arrow" />
            </g>
          ),
        )}

        {now >= p.t0 && now <= p.t1 && <line x1={x(now)} x2={x(now)} y1={PAD.t - 6} y2={h - PAD.b} className="now-line" />}
        {cur && (
          <g className="cursor">
            <line x1={cx} x2={cx} y1={PAD.t - 6} y2={h - PAD.b} />
            <circle cx={cx} cy={y(cur.v)} r={5} />
          </g>
        )}
      </svg>
    </div>
  );
}
