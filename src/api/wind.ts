import { cachedJson, cachedText, parseErddapCsv } from '../lib/http.ts';
import type { Spot } from '../data/spots.ts';
import { hstMidnight, parseHst } from '../lib/time.ts';

export interface WindPoint {
  t: number;
  speed: number; // mph
  gust?: number; // mph
  dir: number; // deg FROM
  source: 'wrf' | 'global';
}
export interface WindNow {
  t: number;
  speed: number;
  gust?: number;
  dir: number;
  source: 'station' | 'model';
  stationName?: string;
}

const MS_TO_MPH = 2.23694;
const KT_TO_MPH = 1.15078;

/** Hourly wind: PacIOOS WRF Hawaii (~6 km) for ~4.5 days, then Open-Meteo out to 7 days. */
export async function getWindSeries(spot: Spot): Promise<WindPoint[]> {
  const start = new Date(hstMidnight(Date.now())).toISOString().slice(0, 19) + 'Z';
  const cell = `[(${spot.lat.toFixed(3)})][(${spot.lon.toFixed(3)})]`;
  const q = ['Uwind', 'Vwind'].map((v) => `${v}[(${start}):1:(last)]${cell}`).join(',');
  const pts: WindPoint[] = [];
  try {
    const wrf = await cachedText(`https://pae-paha.pacioos.hawaii.edu/erddap/griddap/wrf_hi.csv?${encodeURIComponent(q)}`, 120);
    for (const r of parseErddapCsv(wrf.data)) {
      const u = parseFloat(r.Uwind), v = parseFloat(r.Vwind);
      if (!isFinite(u) || !isFinite(v)) continue;
      const dir = ((270 - (Math.atan2(v, u) * 180) / Math.PI) % 360 + 360) % 360;
      pts.push({ t: Date.parse(r.time), speed: Math.hypot(u, v) * MS_TO_MPH, dir, source: 'wrf' });
    }
  } catch {
    /* fall through to Open-Meteo for everything */
  }

  const om = await cachedJson<{ hourly: { time: number[]; wind_speed_10m: number[]; wind_direction_10m: number[]; wind_gusts_10m: number[] } }>(
    `https://api.open-meteo.com/v1/forecast?latitude=${spot.lat}&longitude=${spot.lon}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=mph&forecast_days=8&timezone=GMT&timeformat=unixtime`,
    60,
  );
  const h = om.data.hourly;
  const gustAt = new Map<number, number>();
  const lastWrf = pts.length ? pts[pts.length - 1].t : 0;
  const end = hstMidnight(Date.now()) + 7 * 86400_000;
  const first = hstMidnight(Date.now());
  h.time.forEach((ts, i) => {
    const t = ts * 1000;
    gustAt.set(t, h.wind_gusts_10m[i]);
    if (t > lastWrf && t >= first && t <= end && h.wind_speed_10m[i] != null) {
      pts.push({ t, speed: h.wind_speed_10m[i], gust: h.wind_gusts_10m[i], dir: h.wind_direction_10m[i], source: 'global' });
    }
  });
  // WRF has no gusts; borrow the global model's gust-to-wind ratio.
  for (const p of pts) if (p.gust == null && gustAt.has(p.t)) p.gust = Math.max(p.speed, gustAt.get(p.t)!);
  return pts;
}

/** Live anemometer if the spot has one reporting within 90 min; otherwise the model value for now. */
export async function getWindNow(spot: Spot, series: WindPoint[]): Promise<WindNow | undefined> {
  if (spot.wind) {
    try {
      const r = await cachedJson<{ data?: { t: string; s: string; d: string; g: string }[] }>(
        `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=wind&station=${spot.wind.id}&date=latest&units=english&time_zone=lst_ldt&format=json&application=surf_tracker`,
        10,
      );
      const d = r.data.data?.[0];
      if (d && Date.now() - parseHst(d.t) < 90 * 60_000) {
        return { t: parseHst(d.t), speed: +d.s * KT_TO_MPH, gust: +d.g * KT_TO_MPH, dir: +d.d, source: 'station', stationName: spot.wind.name };
      }
    } catch {
      /* use model */
    }
  }
  const now = Date.now();
  const p = series.reduce<WindPoint | undefined>((b, x) => (!b || Math.abs(x.t - now) < Math.abs(b.t - now) ? x : b), undefined);
  return p && { t: p.t, speed: p.speed, gust: p.gust, dir: p.dir, source: 'model' };
}

/** One call for the whole spot list: current model wind at every spot. */
export async function getListWinds(spots: Spot[]): Promise<Map<string, { speed: number; dir: number; gust: number }>> {
  const lat = spots.map((s) => s.lat).join(','), lon = spots.map((s) => s.lon).join(',');
  const r = await cachedJson<{ current: { wind_speed_10m: number; wind_direction_10m: number; wind_gusts_10m: number } }[]>(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=mph`,
    20,
  );
  return new Map(spots.map((s, i) => [s.id, { speed: r.data[i].current.wind_speed_10m, dir: r.data[i].current.wind_direction_10m, gust: r.data[i].current.wind_gusts_10m }]));
}
