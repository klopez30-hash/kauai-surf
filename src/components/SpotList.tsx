import { SHORES, SPOTS, type Shore } from '../data/spots.ts';
import { getWaves, valueAt, type WavePoint } from '../api/waves.ts';
import { getListWinds } from '../api/wind.ts';
import { getNwsKauai, type NwsSurf } from '../api/nws.ts';
import { pool, useAsync } from '../lib/useAsync.ts';
import { compass, fmtRange } from '../lib/surf.ts';
import { ago } from '../lib/time.ts';
import { Sat, WindArrow, WindBadge } from './bits.tsx';

/** The NWS column (AM/PM today) closest to now. */
export function nwsNowIndex(n: NwsSurf): number {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Pacific/Honolulu', hour: 'numeric', hourCycle: 'h23' }).format(Date.now()));
  return hour >= 12 && n.columns.length > 1 ? 1 : 0;
}

export default function SpotList({ open, refreshKey }: { open: (id: string) => void; refreshKey: number }) {
  const waves = useAsync(async () => {
    const res = await pool(SPOTS, 4, (s) => getWaves(s));
    return new Map(SPOTS.map((s, i) => [s.id, res[i]]));
  }, [refreshKey]);
  const winds = useAsync(() => getListWinds(SPOTS), [refreshKey]);
  const nws = useAsync(() => getNwsKauai(), [refreshKey]);
  const ni = nws.data ? nwsNowIndex(nws.data) : 0;
  const fetchedAt = Math.min(...[...(waves.data?.values() ?? [])].filter(Boolean).map((w) => w!.fetchedAt));

  return (
    <main className="list">
      {nws.data && (
        <section className="nws-strip" aria-label="Official NWS surf forecast for Kauai">
          <div className="nws-title">
            NWS Kauai forecast · {nws.data.columns[ni]} <span className="faint">(face ft)</span>
          </div>
          <div className="nws-shores">
            {SHORES.map((s) => (
              <a key={s} href={`#shore-${s}`} className="nws-chip">
                <span>{s}</span>
                <b>{nws.data!.shores[s]?.[ni] ?? '–'}</b>
              </a>
            ))}
          </div>
        </section>
      )}

      {SHORES.map((shore: Shore) => (
        <section key={shore} id={`shore-${shore}`} className="shore">
          <h2>
            {shore} Shore
            {nws.data?.shores[shore] && <span className="faint"> · NWS {nws.data.shores[shore]![ni]} ft</span>}
          </h2>
          <div className="cards">
            {SPOTS.filter((s) => s.shore === shore).map((s) => {
              const w = waves.data?.get(s.id);
              const now: WavePoint | undefined = w ? valueAt(w.points, Date.now()) : undefined;
              const wind = winds.data?.get(s.id);
              return (
                <button key={s.id} className="card" onClick={() => open(s.id)} aria-label={`${s.name}, open details`}>
                  <Sat spot={s} size={360} className="card-img" />
                  <div className="card-body">
                    <div className="card-name">{s.name}</div>
                    <div className="card-row">
                      <span className="surf">
                        {now ? <>{fmtRange(now.face)}<small> ft</small></> : waves.loading ? <span className="skeleton" /> : '–'}
                      </span>
                      {now && (
                        <span className="faint">
                          {(now.hs * 3.281).toFixed(1)}ft @ {Math.round(now.tp)}s {compass(now.dir)}
                        </span>
                      )}
                    </div>
                    <div className="card-row">
                      {wind ? (
                        <>
                          <span className="wind">
                            <WindArrow deg={wind.dir} /> {Math.round(wind.speed)} mph {compass(wind.dir)}
                          </span>
                          <WindBadge dir={wind.dir} speed={wind.speed} spot={s} />
                        </>
                      ) : winds.loading ? (
                        <span className="skeleton" />
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <p className="faint center small">
        {isFinite(fetchedAt) && <>Wave model loaded {ago(fetchedAt)} · </>}Surf sizes are estimated face heights from the PacIOOS SWAN model.
      </p>
    </main>
  );
}
