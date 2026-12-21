import type { Spot } from '../data/spots.ts';
import { satelliteUrl } from '../data/spots.ts';
import { compass, windQuality, type WindQuality } from '../lib/surf.ts';

export const QUALITY_COLOR: Record<WindQuality, string> = {
  offshore: 'var(--good)',
  'cross-offshore': 'var(--ok)',
  cross: 'var(--meh)',
  'cross-onshore': 'var(--meh-bad)',
  onshore: 'var(--bad)',
};

export function WindBadge({ dir, speed, spot }: { dir: number; speed: number; spot: Spot }) {
  // Under ~5 mph the direction barely matters: call it glassy.
  const q = windQuality(dir, spot.faces);
  const label = speed < 5 ? 'glassy' : q;
  return (
    <span className="badge" style={{ background: speed < 5 ? 'var(--good)' : QUALITY_COLOR[q] }}>
      {label}
    </span>
  );
}

export function WindArrow({ deg, size = 18 }: { deg: number; size?: number }) {
  // Arrow points the way the wind is blowing TO.
  return (
    <svg width={size} height={size} viewBox="-10 -10 20 20" aria-label={`from ${compass(deg)}`} role="img" className="wind-arrow">
      <g transform={`rotate(${deg + 180})`}>
        <path d="M0,-8 L5,6 L0,3 L-5,6 Z" />
      </g>
    </svg>
  );
}

export function Sat({ spot, size, className }: { spot: Spot; size: number; className?: string }) {
  return (
    <img
      className={className}
      src={satelliteUrl(spot, size)}
      alt={`Satellite view of ${spot.name}`}
      loading="lazy"
      width={size}
      height={size}
      draggable={false}
    />
  );
}

export function Source({ children }: { children: React.ReactNode }) {
  return <span className="source">{children}</span>;
}
