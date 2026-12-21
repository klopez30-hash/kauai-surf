import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { fmtDay, fmtHour, hstMidnight } from '../lib/time.ts';

export interface ChartPoint { t: number; v: number }

interface Props {
  label: string;
  points: ChartPoint[];
  t0: number;
  t1: number;
  kind: 'area' | 'bars';
  height?: number;
  /** Area colour, or per-point bar colour. */
  color: string | ((i: number) => string);
  overlay?: ChartPoint[];
  markers?: { t: number; v: number; text: string; below?: boolean }[];
  arrows?: { t: number; deg: number; color?: string }[];
  nights?: [number, number][];
  yMin?: number;
  unit?: string;
  step: number;
  /** Shared, controlled time cursor (epoch ms). */
  cursor: number;
  onCursor: (t: number) => void;
  readout: (i: number) => { value: string; detail?: string; color?: string };
}

const PAD = { l: 30, r: 10, t: 30, b: 28 };
const ARROW_ROW = 24;
const shortHour = (t: number) => fmtHour(t).replace(' AM', 'a').replace(' PM', 'p');

export function nearestIndex(points: { t: number }[], t: number): number {
  let lo = 0, hi = points.length - 1;
  if (hi < 0) return -1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t < t) lo = mid; else hi = mid;
  }
  return Math.abs(points[lo].t - t) <= Math.abs(points[hi].t - t) ? lo : hi;
}

/** Smooth path through points (monotone cubic, so the curve never overshoots the data). */
function smoothPath(xy: [number, number][]): string {
  const n = xy.length;
  if (n < 3) return xy.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join('');
  const dx: number[] = [], m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = xy[i + 1][0] - xy[i][0];
    m[i] = (xy[i + 1][1] - xy[i][1]) / (dx[i] || 1);
  }
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${xy[0][0].toFixed(1)},${xy[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(xy[i][0] + h).toFixed(1)},${(xy[i][1] + t[i] * h).toFixed(1)} ${(xy[i + 1][0] - h).toFixed(1)},${(xy[i + 1][1] - t[i + 1] * h).toFixed(1)} ${xy[i + 1][0].toFixed(1)},${xy[i + 1][1].toFixed(1)}`;
  }
  return d;
}

function niceTicks(min: number, max: number): number[] {
  const span = max - min;
  const step = span <= 3 ? 1 : span <= 8 ? 2 : span <= 20 ? 5 : span <= 40 ? 10 : 20;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v);
  return out;
}

export default function ScrubChart(p: Props) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [active, setActive] = useState(false);
  const dragging = useRef(false);
  const lastTick = useRef(-1);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const h = p.height ?? 190;
  const plotB = h - PAD.b - (p.arrows ? ARROW_ROW : 0);
  const plotH = plotB - PAD.t;
  const span = p.t1 - p.t0;
  const vis = useMemo(() => p.points.filter((d) => d.t >= p.t0 - 3600_000 && d.t <= p.t1 + 3600_000), [p.points, p.t0, p.t1]);
  const visO = useMemo(() => p.overlay?.filter((d) => d.t >= p.t0 && d.t <= p.t1) ?? [], [p.overlay, p.t0, p.t1]);
  const rawMax = Math.max(1, ...vis.map((d) => d.v), ...visO.map((d) => d.v));
  const vMin = p.yMin ?? Math.min(0, ...vis.map((d) => d.v));
  const vMax = rawMax + (rawMax - vMin) * 0.18;
  const x = (t: number) => PAD.l + ((t - p.t0) / span) * (w - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + plotH - ((v - vMin) / (vMax - vMin)) * plotH;
  const colorAt = (i: number) => (typeof p.color === 'function' ? p.color(i) : p.color);

  const days: number[] = [];
  for (let d = hstMidnight(p.t0); d < p.t1; d += 86400_000) if (d >= p.t0) days.push(d);

  const pxPerHour = (w - PAD.l - PAD.r) / (span / 3600_000);
  const tickEvery = [1, 3, 6, 12].find((hrs) => pxPerHour * hrs >= 38) ?? 24;
  const hourTicks: number[] = [];
  if (tickEvery < 24) for (let t = hstMidnight(p.t0); t < p.t1; t += tickEvery * 3600_000) if (t > p.t0 && t !== hstMidnight(t)) hourTicks.push(t);

  let area: { line: string; fill: string } | null = null;
  if (p.kind === 'area' && vis.length > 1) {
    const line = smoothPath(vis.map((d) => [x(d.t), y(d.v)]));
    const base = y(vMin);
    area = { line, fill: `${line}L${x(vis[vis.length - 1].t).toFixed(1)},${base}L${x(vis[0].t).toFixed(1)},${base}Z` };
  }

  const inRange = p.cursor >= p.t0 && p.cursor <= p.t1;
  const idx = nearestIndex(p.points, p.cursor);
  const cur = p.points[idx];
  const ro = cur ? p.readout(idx) : { value: '–' };

  const tFromEvent = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left - PAD.l) / (r.width - PAD.l - PAD.r)));
    return p.t0 + f * span;
  };
  const move = (t: number, haptic: boolean) => {
    p.onCursor(t);
    const tick = Math.floor(t / p.step);
    if (haptic && tick !== lastTick.current) navigator.vibrate?.(3);
    lastTick.current = tick;
  };
  const onDown = (e: PointerEvent) => {
    dragging.current = true;
    setActive(true);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    move(tFromEvent(e), e.pointerType === 'touch');
  };
  const onMove = (e: PointerEvent) => {
    if (dragging.current || e.pointerType === 'mouse') move(tFromEvent(e), e.pointerType === 'touch' && dragging.current);
  };
  const onUp = () => {
    dragging.current = false;
    setActive(false);
  };
  const onKey = (e: KeyboardEvent) => {
    const s = p.step * (e.shiftKey ? 6 : 1);
    const map: Record<string, number> = { ArrowRight: s, ArrowUp: s, ArrowLeft: -s, ArrowDown: -s };
    let t: number | null = null;
    if (e.key in map) t = Math.min(p.t1, Math.max(p.t0, p.cursor + map[e.key]));
    else if (e.key === 'Home') t = p.t0;
    else if (e.key === 'End') t = p.t1;
    else if (e.key.toLowerCase() === 'n') t = Date.now();
    if (t != null) {
      e.preventDefault();
      p.onCursor(t);
    }
  };

  const barStep = vis.length > 1 ? x(vis[1].t) - x(vis[0].t) : 6;
  const barW = Math.max(1.5, barStep * 0.72);
  const cx = cur ? x(cur.t) : 0;
  const cy = cur ? y(cur.v) : 0;
  const arrowY = plotB + ARROW_ROW / 2 + 2;
  const visArrows = p.arrows?.filter((a) => a.t >= p.t0 && a.t <= p.t1) ?? [];
  const arrowEvery = Math.max(1, Math.ceil(visArrows.length / Math.max(1, Math.floor((w - PAD.l) / 24))));
  const now = Date.now();
  const bubbleW = Math.max(46, ro.value.length * 7.4 + 16);
  const bubbleX = Math.min(w - PAD.r - bubbleW / 2, Math.max(PAD.l + bubbleW / 2, cx));

  return (
    <div className={`scrub${active ? ' scrub-active' : ''}`} ref={wrap}>
      <div className="scrub-readout" aria-hidden="true">
        <span className="scrub-value" style={ro.color ? { color: ro.color } : undefined}>{ro.value}</span>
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
        aria-valuenow={Math.round(p.cursor)}
        aria-valuetext={`${ro.value}${ro.detail ? ', ' + ro.detail : ''}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={(e) => e.pointerType === 'mouse' && !dragging.current && setActive(false)}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(true)}
        onKeyDown={onKey}
        className="scrub-svg"
      >
        <defs>
          <linearGradient id={`g${gid}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={colorAt(0)} stopOpacity="0.55" />
            <stop offset="100%" stopColor={colorAt(0)} stopOpacity="0.03" />
          </linearGradient>
          <clipPath id={`c${gid}`}>
            <rect x={PAD.l} y={0} width={Math.max(0, w - PAD.l - PAD.r)} height={h} />
          </clipPath>
        </defs>

        {p.nights?.map(([a, b]) => {
          const x0 = Math.max(PAD.l, x(a)), x1 = Math.min(w - PAD.r, x(b));
          return x1 > x0 ? <rect key={a} x={x0} y={PAD.t - 8} width={x1 - x0} height={plotB - PAD.t + 8} className="night" /> : null;
        })}

        {niceTicks(vMin, rawMax).map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} className={v === 0 && vMin < 0 ? 'grid-zero' : 'grid-y'} />
            <text x={PAD.l - 6} y={y(v) + 3.5} className="axis-label" textAnchor="end">{v}</text>
          </g>
        ))}
        {p.unit && <text x={PAD.l - 6} y={PAD.t - 14} className="axis-label faint" textAnchor="end">{p.unit}</text>}

        {days.map((d) => (
          <g key={d}>
            <line x1={x(d)} x2={x(d)} y1={PAD.t - 8} y2={plotB} className="grid-day" />
            <text x={x(d) + 4} y={h - 9} className="axis-label day-label">{fmtDay(d)}</text>
          </g>
        ))}
        {hourTicks.map((t) => (
          <text key={t} x={x(t)} y={h - 9} className="axis-label faint" textAnchor="middle">{shortHour(t)}</text>
        ))}

        <g clipPath={`url(#c${gid})`}>
          {area && (
            <>
              <path d={area.fill} fill={`url(#g${gid})`} />
              <path d={area.line} fill="none" stroke={colorAt(0)} strokeWidth={2.5} strokeLinecap="round" />
            </>
          )}
          {p.kind === 'bars' &&
            p.points.map((d, i) =>
              d.t < p.t0 || d.t > p.t1 ? null : (
                <rect
                  key={d.t}
                  x={x(d.t) - barW / 2}
                  y={y(d.v)}
                  width={barW}
                  height={Math.max(0, y(vMin) - y(d.v))}
                  fill={colorAt(i)}
                  rx={Math.min(3, barW / 2)}
                  className={inRange && i === idx ? 'bar bar-on' : 'bar'}
                />
              ),
            )}
          {visO.length > 1 && <path d={smoothPath(visO.map((d) => [x(d.t), y(d.v)]))} fill="none" className="overlay-line" />}
        </g>

        {p.markers?.filter((m) => m.t >= p.t0 && m.t <= p.t1).map((m) => (
          <g key={m.t}>
            <circle cx={x(m.t)} cy={y(m.v)} r={3} className="marker-dot" />
            <text
              x={Math.min(w - PAD.r - m.text.length * 3, Math.max(PAD.l + m.text.length * 3, x(m.t)))}
              y={Math.min(plotB - 4, Math.max(PAD.t - 2, y(m.v) + (m.below ? 17 : -9)))}
              className="marker-label"
              textAnchor="middle"
            >
              {m.text}
            </text>
          </g>
        ))}
        {visArrows.map((a, i) =>
          i % arrowEvery ? null : (
            <g key={a.t} transform={`translate(${x(a.t)},${arrowY}) rotate(${a.deg + 180})`}>
              <path d="M0,-7 L4.5,5 L0,2.5 L-4.5,5 Z" style={{ fill: a.color ?? 'var(--faint)' }} />
            </g>
          ),
        )}

        {now >= p.t0 && now <= p.t1 && (
          <g className="now-mark">
            <line x1={x(now)} x2={x(now)} y1={PAD.t - 8} y2={plotB} />
            <text x={x(now)} y={PAD.t - 13} textAnchor="middle">NOW</text>
          </g>
        )}
        {cur && inRange && (
          <g className="cursor">
            <line x1={cx} x2={cx} y1={PAD.t - 4} y2={plotB} />
            <circle cx={cx} cy={cy} r={active ? 9 : 7} className="cursor-halo" />
            <circle cx={cx} cy={cy} r={active ? 5.5 : 4.5} className="cursor-dot" />
            <g transform={`translate(${bubbleX},${Math.max(15, cy - 24)})`} className="bubble">
              <rect x={-bubbleW / 2} y={-13} width={bubbleW} height={22} rx={11} />
              <text y={2.5} textAnchor="middle">{ro.value}</text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
