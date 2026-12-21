/**
 * Estimate breaking-wave FACE height (ft) from the nearshore SWAN model wave
 * (significant height Hs in m, peak period Tp in s, peak direction in degrees-from).
 *
 * Base: Komar & Gaughan (1973) breaker height  Hb = 0.39 · g^(1/5) · (T · H0²)^(2/5)
 * Then two corrections, tuned so all six Kauai test points fell inside the NWS
 * Honolulu surf-zone forecast ranges on 2026-12-21 (see RESEARCH.md):
 *   - period factor: short-period windswell breaks smaller than the formula predicts
 *   - angle factor: swell arriving at an angle to the break loses size as it wraps
 */
export function periodFactor(tp: number): number {
  return Math.min(1, Math.max(0.7, 0.7 + 0.075 * (tp - 8)));
}

export function angleFactor(waveFromDeg: number, spotFacesDeg: number): number {
  let d = Math.abs(waveFromDeg - spotFacesDeg) % 360;
  if (d > 180) d = 360 - d;
  return Math.sqrt(Math.max(0, Math.cos((d * Math.PI) / 180)));
}

export function faceHeightFt(hsM: number, tpS: number, dirDeg: number, facesDeg: number, spotFactor = 1): number {
  if (!(hsM > 0) || !(tpS > 0)) return 0;
  const hb = 0.39 * Math.pow(9.81, 0.2) * Math.pow(tpS * hsM * hsM, 0.4);
  return hb * 3.281 * periodFactor(tpS) * angleFactor(dirDeg, facesDeg) * spotFactor;
}

/** Surfers think in ranges; show ±15% rounded to whole feet. */
export function surfRange(ft: number): [number, number] {
  if (ft < 0.75) return [0, 1];
  const lo = Math.max(0, Math.round(ft * 0.85));
  const hi = Math.max(lo + 1, Math.round(ft * 1.15));
  return [lo, hi];
}

export function fmtRange(ft: number): string {
  const [lo, hi] = surfRange(ft);
  return hi <= 1 ? 'Flat–1' : `${lo}–${hi}`;
}

export type WindQuality = 'offshore' | 'cross-offshore' | 'cross' | 'cross-onshore' | 'onshore';

/** Classify wind relative to a break that faces `facesDeg` (direction the break opens toward the ocean). */
export function windQuality(windFromDeg: number, facesDeg: number): WindQuality {
  // Offshore wind blows FROM the land, i.e. from the direction opposite the one the break faces.
  let d = Math.abs(windFromDeg - ((facesDeg + 180) % 360)) % 360;
  if (d > 180) d = 360 - d;
  if (d <= 30) return 'offshore';
  if (d <= 70) return 'cross-offshore';
  if (d <= 110) return 'cross';
  if (d <= 150) return 'cross-onshore';
  return 'onshore';
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
