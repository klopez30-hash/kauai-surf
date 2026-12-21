import { cachedText, isNative } from '../lib/http.ts';

export interface BuoyReading {
  id: string;
  name: string;
  note: string;
  t?: number;
  hsFt?: number;
  tp?: number;
  dir?: number;
  status: 'live' | 'stale' | 'offline' | 'app-only';
}

const M_TO_FT = 3.281;
const STALE_MS = 3 * 3600_000;

interface BuoyDef { id: string; name: string; note: string; cdip?: string; ndbc?: string }

/** Buoys that matter for Kauai, best first. */
export const KAUAI_BUOYS: BuoyDef[] = [
  { id: '51208', name: 'Hanalei, Kauai', note: 'Right off the North Shore. Offline since late 2026; shows up here automatically if it returns.', cdip: '202' },
  { id: '51101', name: 'NW Hawaii (offshore)', note: '186 nm NW of Kauai. North swells hit this buoy ~8–12 hours before Kauai.', ndbc: '51101' },
  { id: '51201', name: 'Waimea Bay, Oahu', note: 'Nearest live nearshore buoy. Same north swells reach it ~2–3 hours after Kauai.', cdip: '106' },
];

async function readCdip(stn: string): Promise<Partial<BuoyReading>> {
  const base = `https://thredds.cdip.ucsd.edu/thredds/dodsC/cdip/realtime/${stn}p1_rt.nc`;
  const dds = await cachedText(`${base}.dds`, 20);
  const n = Number(/Int32 waveTime\[waveTime = (\d+)\]/.exec(dds.data)?.[1]);
  if (!n) throw new Error('no data');
  const i = n - 1;
  const r = await cachedText(`${base}.ascii?${['waveTime', 'waveHs', 'waveTp', 'waveDp'].map((v) => `${v}%5B${i}:${i}%5D`).join(',')}`, 20);
  const val = (name: string) => Number(new RegExp(`^${name}\\[1\\]\\s*\\n(?:\\[0\\],\\s*)?([-\\d.eE]+)`, 'm').exec(r.data)?.[1]);
  return { t: val('waveTime') * 1000, hsFt: val('waveHs') * M_TO_FT, tp: val('waveTp'), dir: val('waveDp') };
}

async function readNdbc(stn: string): Promise<Partial<BuoyReading>> {
  const r = await cachedText(`https://www.ndbc.noaa.gov/data/realtime2/${stn}.txt`, 20);
  // Columns: YY MM DD hh mm WDIR WSPD GST WVHT DPD APD MWD ...
  for (const line of r.data.split('\n')) {
    if (line.startsWith('#') || !line.trim()) continue;
    const c = line.trim().split(/\s+/);
    if (c[8] === 'MM') continue; // wave fields only every other report
    const t = Date.UTC(+c[0], +c[1] - 1, +c[2], +c[3], +c[4]);
    return { t, hsFt: +c[8] * M_TO_FT, tp: c[9] === 'MM' ? undefined : +c[9], dir: c[11] === 'MM' ? undefined : +c[11] };
  }
  throw new Error('no wave rows');
}

export async function getBuoys(): Promise<BuoyReading[]> {
  return Promise.all(
    KAUAI_BUOYS.map(async (b): Promise<BuoyReading> => {
      const base = { id: b.id, name: b.name, note: b.note };
      // NDBC blocks browser requests (no CORS); the Android app fetches it natively.
      if (b.ndbc && !isNative()) return { ...base, status: 'app-only' };
      try {
        const r = b.cdip ? await readCdip(b.cdip) : await readNdbc(b.ndbc!);
        const status = r.t && Date.now() - r.t < STALE_MS ? 'live' : 'stale';
        return { ...base, ...r, status };
      } catch {
        return { ...base, status: 'offline' };
      }
    }),
  );
}
