/**
 * fetch with a localStorage cache. Fresh entries are returned without a network call;
 * if the network fails, a stale entry is returned (flagged) so the app still works offline.
 */
type Entry = { t: number; body: string };
const PREFIX = 'st-cache:';

export type Cached<T> = { data: T; fetchedAt: number; stale: boolean };

export async function cachedText(url: string, maxAgeMin: number, init?: RequestInit): Promise<Cached<string>> {
  const key = PREFIX + url;
  let hit: Entry | null = null;
  try {
    hit = JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    hit = null;
  }
  if (hit && Date.now() - hit.t < maxAgeMin * 60_000) return { data: hit.body, fetchedAt: hit.t, stale: false };
  try {
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const body = await res.text();
    try {
      localStorage.setItem(key, JSON.stringify({ t: Date.now(), body }));
    } catch {
      pruneCache();
    }
    return { data: body, fetchedAt: Date.now(), stale: false };
  } catch (err) {
    if (hit) return { data: hit.body, fetchedAt: hit.t, stale: true };
    throw err;
  }
}

export async function cachedJson<T>(url: string, maxAgeMin: number, init?: RequestInit): Promise<Cached<T>> {
  const r = await cachedText(url, maxAgeMin, init);
  return { ...r, data: JSON.parse(r.data) as T };
}

function pruneCache() {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
  keys.forEach((k) => localStorage.removeItem(k));
}

/** True when running inside the native Android/iOS shell (CapacitorHttp bypasses CORS there). */
export function isNative(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

/** Parse an ERDDAP .csv response (row 0 = names, row 1 = units). */
export function parseErddapCsv(text: string): Record<string, string>[] {
  const lines = text.trim().split('\n');
  const names = lines[0].split(',');
  return lines.slice(2).map((l) => {
    const cells = l.split(',');
    return Object.fromEntries(names.map((n, i) => [n, cells[i]]));
  });
}
