import { cachedJson } from '../lib/http.ts';
import type { Shore } from '../data/spots.ts';

export interface NwsSurf {
  issued: string;
  columns: string[]; // e.g. ["Today AM", "Today PM", "Tuesday AM", "Tuesday PM"]
  shores: Partial<Record<Shore, string[]>>; // face-height ranges in ft, one per column
  discussion: string;
}

/** Latest NWS Honolulu Surf Zone Forecast (SRF), Kauai section. */
export async function getNwsKauai(): Promise<NwsSurf> {
  const list = await cachedJson<{ '@graph': { id: string }[] }>('https://api.weather.gov/products/types/SRF/locations/HFO', 30);
  const id = list.data['@graph'][0]?.id;
  const prod = await cachedJson<{ productText: string; issuanceTime: string }>(`https://api.weather.gov/products/${id}`, 720);
  return parseSrf(prod.data.productText, prod.data.issuanceTime);
}

export function parseSrf(text: string, issued: string): NwsSurf {
  const lines = text.replace(/\r/g, '').split('\n');
  const disc = /\.DISCUSSION\.\.\.\s*([\s\S]*?)\n\s*\n\s*\n/.exec(text)?.[1] ?? '';
  const start = lines.findIndex((l) => /^Kauai-?\s*$/i.test(l.trim()));
  const out: NwsSurf = { issued, columns: [], shores: {}, discussion: disc.replace(/\s*\n\s*/g, ' ').trim() };
  if (start < 0) return out;
  let days: string[] = [];
  for (let i = start; i < Math.min(lines.length, start + 40); i++) {
    const l = lines[i];
    if (/^\s+\S+\s{5,}\S+\s*$/.test(l) && !days.length && /day|night|tonight|today/i.test(l)) days = l.trim().split(/\s{2,}/);
    const m = /^(North|West|South|East) Facing\s+(.*)$/.exec(l.trim());
    if (m) out.shores[m[1] as Shore] = m[2].trim().split(/\s+/);
    if (l.startsWith('.REST OF') || l.startsWith('.TODAY') || l.startsWith('.TONIGHT')) break;
  }
  const n = Math.max(0, ...Object.values(out.shores).map((v) => v!.length));
  out.columns = Array.from({ length: n }, (_, i) => `${days[Math.floor(i / 2)] ?? ''} ${i % 2 ? 'PM' : 'AM'}`.trim());
  return out;
}
