import { useRef, useState, type ReactNode } from 'react';
import type { Spot } from '../data/spots.ts';
import { satelliteUrl, satelliteWideUrl } from '../data/spots.ts';
import { compass, windQuality, type WindQuality } from '../lib/surf.ts';
import type { Rating } from '../lib/rating.ts';

export const QUALITY_COLOR: Record<WindQuality, string> = {
  offshore: 'var(--good)',
  'cross-offshore': 'var(--ok)',
  cross: 'var(--meh)',
  'cross-onshore': 'var(--meh-bad)',
  onshore: 'var(--bad)',
};

export const windColor = (dir: number, speed: number, faces: number) => (speed < 5 ? 'var(--good)' : QUALITY_COLOR[windQuality(dir, faces)]);
export const windLabel = (dir: number, speed: number, faces: number) => (speed < 5 ? 'glassy' : windQuality(dir, faces));

export function WindBadge({ dir, speed, spot }: { dir: number; speed: number; spot: Spot }) {
  return (
    <span className="badge" style={{ background: windColor(dir, speed, spot.faces) }}>
      {windLabel(dir, speed, spot.faces)}
    </span>
  );
}

/** Keeps an angle continuous so CSS rotation animates the short way round (359° → 1° spins 2°, not 358°). */
function useUnwrapped(deg: number): number {
  const prev = useRef<number | null>(null);
  if (prev.current == null) prev.current = deg;
  else {
    const d = ((deg - prev.current) % 360 + 540) % 360 - 180;
    prev.current += d;
  }
  return prev.current;
}

export function WindArrow({ deg, size = 18, color }: { deg: number; size?: number; color?: string }) {
  const r = useUnwrapped(deg + 180);
  // Arrow points the way the wind is blowing TO.
  return (
    <svg width={size} height={size} viewBox="-10 -10 20 20" aria-label={`wind from ${compass(deg)}`} role="img" className="wind-arrow">
      {/* viewBox is centred on 0,0, so rotate about the origin (not the default 'center' of the view box). */}
      <path d="M0,-8 L5.5,6 L0,3 L-5.5,6 Z" style={{ transform: `rotate(${r}deg)`, transformOrigin: '0px 0px', fill: color }} className="spin" />
    </svg>
  );
}

export function RatingChip({ r, big }: { r: Rating; big?: boolean }) {
  const bars = Math.round(r.score);
  return (
    <span className={`rating${big ? ' rating-big' : ''}`} style={{ ['--rc' as string]: r.color }}>
      <span className="rating-bars" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <i key={i} className={i <= Math.max(1, bars) ? 'on' : ''} />
        ))}
      </span>
      {r.label}
    </span>
  );
}

export function Sat({ spot, size, className, transitionName }: { spot: Spot; size: number; className?: string; transitionName?: boolean }) {
  return (
    <img
      className={className}
      src={satelliteUrl(spot, size)}
      alt={`Satellite view of ${spot.name}`}
      loading="lazy"
      decoding="async"
      width={size}
      height={size}
      draggable={false}
      style={transitionName ? { viewTransitionName: `img-${spot.id}` } : undefined}
    />
  );
}

/** Tiny area chart of the next 24 hours. */
export function Sparkline({ values, color = 'var(--surf)', w = 96, h = 30 }: { values: number[]; color?: string; w?: number; h?: number }) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values), min = 0;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - ((v - min) / (max - min)) * (h - 4)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  const trend = values[values.length - 1] - values[0];
  return (
    <span className="spark" title="Next 24 hours">
      <svg width={w} height={h} aria-hidden="true">
        <path d={`${line}L${w},${h}L0,${h}Z`} fill={color} opacity={0.18} />
        <path d={line} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      </svg>
      <span className="trend" aria-label={trend > 0.5 ? 'rising' : trend < -0.5 ? 'dropping' : 'steady'}>
        {trend > 0.5 ? '↗' : trend < -0.5 ? '↘' : '→'}
      </span>
    </span>
  );
}

/**
 * Compass dial for a break: shaded ocean window (where swell can reach it),
 * the swell arrow (size ∝ wave height) and the wind arrow, both pointing the way they travel.
 */
export function ConditionDial({ faces, swellDir, swellFt, windDir, windMph, center }: { faces: number; swellDir?: number; swellFt?: number; windDir?: number; windMph?: number; center: ReactNode }) {
  const S = 172, R = 70, c = S / 2;
  const swellR = useUnwrapped(swellDir ?? 0);
  const windR = useUnwrapped(windDir ?? 0);
  const arc = (a0: number, a1: number, r: number) => {
    const p = (a: number) => [c + r * Math.sin((a * Math.PI) / 180), c - r * Math.cos((a * Math.PI) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${c},${c}L${x0},${y0}A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1},${y1}Z`;
  };
  const swellLen = Math.min(34, 16 + (swellFt ?? 0) * 2.2);
  return (
    <div className="dial" role="img" aria-label={`Swell from ${swellDir != null ? compass(swellDir) : 'unknown'}, wind from ${windDir != null ? compass(windDir) : 'unknown'}. Break faces ${compass(faces)}.`}>
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`}>
        <defs>
          <radialGradient id="dial-ocean">
            <stop offset="30%" stopColor="var(--tide)" stopOpacity="0.05" />
            <stop offset="100%" stopColor="var(--tide)" stopOpacity="0.38" />
          </radialGradient>
        </defs>
        <circle cx={c} cy={c} r={R} className="dial-land" />
        <path d={arc(faces - 90, faces + 90, R)} fill="url(#dial-ocean)" />
        <circle cx={c} cy={c} r={R} className="dial-ring" />
        {Array.from({ length: 16 }, (_, i) => i * 22.5).map((a) => (
          <line key={a} x1={c} y1={c - R} x2={c} y2={c - R + (a % 90 ? 4 : 8)} transform={`rotate(${a} ${c} ${c})`} className="dial-tick" />
        ))}
        {(['N', 'E', 'S', 'W'] as const).map((l, i) => (
          <text key={l} x={c + (R + 11) * Math.sin((i * Math.PI) / 2)} y={c - (R + 11) * Math.cos((i * Math.PI) / 2) + 4} textAnchor="middle" className="dial-label">
            {l}
          </text>
        ))}
        {swellDir != null && (
          <g style={{ transform: `rotate(${swellR}deg)`, transformOrigin: `${c}px ${c}px` }} className="spin">
            <path d={`M${c},${c - R + 2} L${c},${c - R + 2 + swellLen}`} className="dial-swell" />
            <path d={`M${c - 7},${c - R + swellLen - 6} L${c},${c - R + swellLen + 6} L${c + 7},${c - R + swellLen - 6}`} className="dial-swell-head" />
          </g>
        )}
        {windDir != null && (
          <g style={{ transform: `rotate(${windR}deg)`, transformOrigin: `${c}px ${c}px` }} className="spin">
            <path d={`M${c},${c - R - 2} L${c},${c - R + 22}`} className="dial-wind" style={{ strokeWidth: 2 + Math.min(4, (windMph ?? 0) / 6) }} />
            <path d={`M${c - 5},${c - R + 15} L${c},${c - R + 24} L${c + 5},${c - R + 15}`} className="dial-wind-head" />
          </g>
        )}
      </svg>
      <div className="dial-center">{center}</div>
      <div className="dial-legend">
        <span><i className="lg-swell" /> swell</span>
        <span><i className="lg-wind" /> wind</span>
        <span><i className="lg-ocean" /> open ocean</span>
      </div>
    </div>
  );
}

export function Source({ children }: { children: ReactNode }) {
  return <span className="source">{children}</span>;
}

/**
 * Spot banner: shows the (already cached) list thumbnail instantly, then fades in a sharper wide image.
 */
export function HeroImage({ spot }: { spot: Spot }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="hero-media" style={{ viewTransitionName: `img-${spot.id}` }}>
      <img className="hero-img hero-low" src={satelliteUrl(spot, 480)} alt="" aria-hidden="true" draggable={false} />
      <img
        className={`hero-img hero-hi${loaded ? ' in' : ''}`}
        src={satelliteWideUrl(spot)}
        alt={`Satellite view of ${spot.name}`}
        onLoad={() => setLoaded(true)}
        draggable={false}
      />
    </div>
  );
}
