import { cachedJson } from '../lib/http.ts';
import type { Spot } from '../data/spots.ts';
import { hstMidnight, hstYmd, parseHst } from '../lib/time.ts';

export interface TidePoint { t: number; v: number }
export interface TideExtreme { t: number; v: number; type: 'H' | 'L' }

const API = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter';
const DAY = 86400_000;

function url(station: string, interval: string, begin: number, end: number) {
  return `${API}?product=predictions&station=${station}&datum=MLLW&interval=${interval}&units=english&time_zone=lst_ldt&format=json&begin_date=${hstYmd(begin)}&end_date=${hstYmd(end)}&application=surf_tracker`;
}

/**
 * Tide curve (ft, MLLW) for `days` days starting at HST midnight today, plus highs/lows.
 * Subordinate stations only publish highs/lows, so the curve between them is drawn with
 * the standard cosine interpolation.
 */
export async function getTides(spot: Spot, days = 3): Promise<{ series: TidePoint[]; extremes: TideExtreme[] }> {
  const t0 = hstMidnight(Date.now());
  const t1 = t0 + days * DAY;
  // Pad by a day each side so the interpolated curve has an extreme before the first and after the last hour.
  const hilo = await cachedJson<{ predictions?: { t: string; v: string; type: 'H' | 'L' }[] }>(url(spot.tide.id, 'hilo', t0 - DAY, t1 + DAY), 720);
  const extremes: TideExtreme[] = (hilo.data.predictions ?? []).map((p) => ({ t: parseHst(p.t), v: +p.v, type: p.type }));

  let series: TidePoint[];
  if (spot.tide.harmonic) {
    const r = await cachedJson<{ predictions?: { t: string; v: string }[] }>(url(spot.tide.id, '15', t0, t1), 720);
    series = (r.data.predictions ?? []).map((p) => ({ t: parseHst(p.t), v: +p.v }));
  } else {
    series = interpolate(extremes, t0, t1, 15 * 60_000);
  }
  return { series: series.filter((p) => p.t >= t0 && p.t <= t1), extremes: extremes.filter((e) => e.t >= t0 && e.t <= t1) };
}

export function interpolate(ex: TideExtreme[], t0: number, t1: number, step: number): TidePoint[] {
  const out: TidePoint[] = [];
  let i = 0;
  for (let t = t0; t <= t1; t += step) {
    while (i < ex.length - 2 && ex[i + 1].t < t) i++;
    const a = ex[i], b = ex[i + 1];
    if (!a || !b) continue;
    const f = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
    out.push({ t, v: a.v + (b.v - a.v) * (1 - Math.cos(Math.PI * f)) / 2 });
  }
  return out;
}
