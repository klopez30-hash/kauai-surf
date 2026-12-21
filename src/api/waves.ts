import { cachedJson, cachedText, parseErddapCsv } from '../lib/http.ts';
import type { Spot } from '../data/spots.ts';
import { faceHeightFt } from '../lib/surf.ts';
import { hstMidnight } from '../lib/time.ts';

export interface WavePoint {
  t: number;
  hs: number; // m, significant height at the model point
  tp: number; // s, peak period
  dir: number; // deg, direction waves come FROM
  face: number; // ft, estimated breaking face height at the spot
  source: 'swan' | 'global';
}

const ERDDAP = 'https://pae-paha.pacioos.hawaii.edu/erddap/griddap';

/** Hourly forecast from PacIOOS SWAN Kauai (~500 m), extended to 7 days with Open-Meteo GFS-Wave 0.16°. */
export async function getWaves(spot: Spot): Promise<{ points: WavePoint[]; fetchedAt: number; stale: boolean }> {
  const start = new Date(hstMidnight(Date.now())).toISOString().slice(0, 19) + 'Z';
  const [la, lo] = spot.model;
  const cell = `[0][(${la})][(${(lo + 360).toFixed(3)})]`;
  const q = ['shgt', 'pper', 'pdir'].map((v) => `${v}[(${start}):1:(last)]${cell}`).join(',');
  const swan = await cachedText(`${ERDDAP}/swan_kauai.csv?${encodeURIComponent(q)}`, 120);

  const points: WavePoint[] = [];
  for (const r of parseErddapCsv(swan.data)) {
    const hs = parseFloat(r.shgt), tp = parseFloat(r.pper), dir = parseFloat(r.pdir);
    if (!isFinite(hs)) continue;
    points.push({ t: Date.parse(r.time), hs, tp, dir, face: faceHeightFt(hs, tp, dir, spot.faces, spot.factor), source: 'swan' });
  }

  // Fill out to 7 days with the global model (SWAN runs ~6 days).
  const end = hstMidnight(Date.now()) + 7 * 86400_000;
  const lastSwan = points.length ? points[points.length - 1].t : 0;
  if (lastSwan < end) {
    try {
      const om = await cachedJson<{ hourly: { time: string[]; wave_height: (number | null)[]; wave_period: (number | null)[]; wave_direction: (number | null)[] } }>(
        `https://marine-api.open-meteo.com/v1/marine?latitude=${la}&longitude=${lo}&hourly=wave_height,wave_period,wave_direction&models=ncep_gfswave016&forecast_days=8&timezone=GMT&timeformat=unixtime`,
        180,
      );
      const h = om.data.hourly;
      h.time.forEach((ts, i) => {
        const t = Number(ts) * 1000;
        const hs = h.wave_height[i], tp = h.wave_period[i], dir = h.wave_direction[i];
        if (t <= lastSwan || t > end || hs == null || tp == null || dir == null) return;
        points.push({ t, hs, tp, dir, face: faceHeightFt(hs, tp, dir, spot.faces, spot.factor), source: 'global' });
      });
    } catch {
      /* the SWAN days are still useful on their own */
    }
  }
  return { points, fetchedAt: swan.fetchedAt, stale: swan.stale };
}

export function valueAt<T extends { t: number }>(pts: T[], t: number): T | undefined {
  let best: T | undefined;
  for (const p of pts) {
    if (!best || Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
  }
  return best;
}
