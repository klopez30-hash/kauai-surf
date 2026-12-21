import { windQuality, type WindQuality } from './surf.ts';

export type RatingLabel = 'Flat' | 'Poor' | 'Fair' | 'Good' | 'Epic';
export interface Rating { score: number; label: RatingLabel; color: string }

const WIND_FACTOR: Record<WindQuality, number> = {
  offshore: 1,
  'cross-offshore': 0.85,
  cross: 0.65,
  'cross-onshore': 0.45,
  onshore: 0.3,
};

export const RATING_COLOR: Record<RatingLabel, string> = {
  Flat: 'var(--r-flat)',
  Poor: 'var(--r-poor)',
  Fair: 'var(--r-fair)',
  Good: 'var(--r-good)',
  Epic: 'var(--r-epic)',
};

/**
 * 0–5 surf quality score: size sets the ceiling, wind decides how much of it you get,
 * and long-period groundswell gets a small bonus.
 */
export function rateSurf(faceFt: number, tp: number, windMph?: number, windDir?: number, facesDeg?: number): Rating {
  const size = faceFt < 1 ? faceFt * 0.6 : faceFt < 2 ? 1 + (faceFt - 1) * 0.8 : faceFt < 4 ? 1.8 + (faceFt - 2) * 0.55 : faceFt < 8 ? 2.9 + (faceFt - 4) * 0.35 : Math.min(5, 4.3 + (faceFt - 8) * 0.1);
  let wind = 0.8;
  if (windMph != null && windDir != null && facesDeg != null) {
    if (windMph < 5) wind = 1;
    else {
      const q = WIND_FACTOR[windQuality(windDir, facesDeg)];
      // Light onshore isn't so bad; strong onshore wrecks it.
      const strength = Math.min(1, Math.max(0, (windMph - 5) / 15));
      wind = 1 - (1 - q) * (0.4 + 0.6 * strength);
    }
  }
  const bonus = faceFt >= 2 && tp >= 12 ? 0.35 : 0;
  const score = Math.max(0, Math.min(5, size * wind + bonus));
  const label: RatingLabel = score < 0.8 ? 'Flat' : score < 1.7 ? 'Poor' : score < 2.6 ? 'Fair' : score < 3.6 ? 'Good' : 'Epic';
  return { score, label, color: RATING_COLOR[label] };
}
