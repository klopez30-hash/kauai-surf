export const TZ = 'Pacific/Honolulu';
/** Hawaii does not observe DST: HST is always UTC-10. */
export const HST_OFFSET_MS = -10 * 3600_000;

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...opts });
const timeF = fmt({ hour: 'numeric', minute: '2-digit' });
const hourF = fmt({ hour: 'numeric' });
const dayF = fmt({ weekday: 'short' });
const dateF = fmt({ weekday: 'short', month: 'short', day: 'numeric' });

export const fmtTime = (t: number) => timeF.format(t);
export const fmtHour = (t: number) => hourF.format(t);
export const fmtDay = (t: number) => dayF.format(t);
export const fmtDate = (t: number) => dateF.format(t);

/** Midnight HST (as epoch ms) of the day containing t. */
export function hstMidnight(t: number): number {
  const local = t + HST_OFFSET_MS;
  return local - (((local % 86400_000) + 86400_000) % 86400_000) - HST_OFFSET_MS;
}

/** "YYYYMMDD" in HST, for NOAA tide requests. */
export function hstYmd(t: number): string {
  const d = new Date(t + HST_OFFSET_MS);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** Parse "YYYY-MM-DD HH:MM" given in HST (NOAA lst_ldt for Hawaii) to epoch ms. */
export function parseHst(s: string): number {
  return Date.parse(s.replace(' ', 'T') + ':00Z') - HST_OFFSET_MS;
}

export function ago(t: number, now = Date.now()): string {
  const m = Math.round((now - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} hr ago` : `${Math.round(h / 24)} days ago`;
}
