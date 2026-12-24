import { useMemo, useState } from 'react';
import { SHORES, SPOTS, type Shore, type Spot } from '../data/spots.ts';
import { getWaves, valueAt, type WavePoint } from '../api/waves.ts';
import { getListWinds } from '../api/wind.ts';
import { getNwsKauai, type NwsSurf } from '../api/nws.ts';
import { pool, useAsync } from '../lib/useAsync.ts';
import { compass, fmtRange } from '../lib/surf.ts';
import { rateSurf, type Rating } from '../lib/rating.ts';
import { ago } from '../lib/time.ts';
import { RatingChip, Sat, Sparkline, WindArrow, windColor, windLabel } from './bits.tsx';
import IslandMap from './IslandMap.tsx';

/** The NWS column (AM/PM today) closest to now. */
export function nwsNowIndex(n: NwsSurf): number {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Pacific/Honolulu', hour: 'numeric', hourCycle: 'h23' }).format(Date.now()));
  return hour >= 12 && n.columns.length > 1 ? 1 : 0;
}

interface Row {
  spot: Spot;
  now?: WavePoint;
  next24: number[];
  wind?: { speed: number; dir: number; gust: number };
  rating?: Rating;
}

type Filter = Shore | 'All';

export default function SpotList({ open, refreshKey }: { open: (id: string) => void; refreshKey: number }) {
  const [shore, setShore] = useState<Filter>(() => (sessionStorage.getItem('shore') as Filter) || 'All');
  const [sort, setSort] = useState<'shore' | 'best'>('shore');
  const [selected, setSelected] = useState<string | null>(null);
  const pickShore = (s: Filter) => {
    setShore(s);
    sessionStorage.setItem('shore', s);
  };

  const waves = useAsync(async () => {
    const res = await pool(SPOTS, 4, (s) => getWaves(s));
    return new Map(SPOTS.map((s, i) => [s.id, res[i]]));
  }, [refreshKey]);
  const winds = useAsync(() => getListWinds(SPOTS), [refreshKey]);
  const nws = useAsync(() => getNwsKauai(), [refreshKey]);
  const ni = nws.data ? nwsNowIndex(nws.data) : 0;

  const rows: Row[] = useMemo(
    () =>
      SPOTS.map((spot) => {
        const pts = waves.data?.get(spot.id)?.points ?? [];
        const now = pts.length ? valueAt(pts, Date.now()) : undefined;
        const t = Date.now();
        const next24 = pts.filter((p) => p.t >= t - 3600_000 && p.t <= t + 24 * 3600_000).map((p) => p.face);
        const wind = winds.data?.get(spot.id);
        const rating = now ? rateSurf(now.face, now.tp, wind?.speed, wind?.dir, spot.faces) : undefined;
        return { spot, now, next24, wind, rating };
      }),
    [waves.data, winds.data],
  );

  const shown = rows.filter((r) => shore === 'All' || r.spot.shore === shore);
  const best = [...rows].filter((r) => r.rating).sort((a, b) => b.rating!.score - a.rating!.score).slice(0, 3);
  const fetchedAt = Math.min(...[...(waves.data?.values() ?? [])].filter(Boolean).map((w) => w!.fetchedAt));
  const groups: { title: string; rows: Row[]; nws?: string }[] =
    sort === 'best'
      ? [{ title: 'Best right now', rows: [...shown].sort((a, b) => (b.rating?.score ?? 0) - (a.rating?.score ?? 0)) }]
      : SHORES.filter((s) => shore === 'All' || s === shore).map((s) => ({ title: `${s} Shore`, rows: shown.filter((r) => r.spot.shore === s), nws: nws.data?.shores[s]?.[ni] }));

  return (
    <main className="list">
      <section className="map-card">
        <IslandMap
          items={rows.map((r) => ({ spot: r.spot, face: r.now?.face, rating: r.rating }))}
          shore={shore}
          onShore={pickShore}
          selected={selected}
          onSelect={setSelected}
          onOpen={open}
          nws={nws.data ? Object.fromEntries(SHORES.map((s) => [s, nws.data!.shores[s]?.[ni] ?? ''])) : undefined}
        />
        <div className="map-foot">
          <span className="faint small">
            {nws.data ? <>NWS face-height forecast · {nws.data.columns[ni]}</> : 'Loading forecast…'}
          </span>
          <span className="legend">
            {(['Flat', 'Poor', 'Fair', 'Good', 'Epic'] as const).map((l) => (
              <span key={l}><i style={{ background: `var(--r-${l.toLowerCase()})` }} />{l}</span>
            ))}
          </span>
        </div>
      </section>

      <div className="controls">
        <div className="segmented" role="tablist" aria-label="Shore">
          {(['All', ...SHORES] as Filter[]).map((s) => (
            <button key={s} role="tab" aria-selected={shore === s} className={shore === s ? 'on' : ''} onClick={() => { pickShore(s); setSelected(null); }}>
              {s}
            </button>
          ))}
        </div>
        <button className="sort" onClick={() => setSort(sort === 'shore' ? 'best' : 'shore')} aria-label="Change sort order">
          {sort === 'shore' ? '⇅ By shore' : '★ Best first'}
        </button>
      </div>

      {shore === 'All' && sort === 'shore' && best.length > 0 && (
        <section className="picks" aria-label="Best spots right now">
          <h2>Best right now</h2>
          <div className="picks-row">
            {best.map((r, i) => (
              <button key={r.spot.id} className="pick" onClick={() => open(r.spot.id)} style={{ animationDelay: `${i * 60}ms` }}>
                <Sat spot={r.spot} size={320} className="pick-img" />
                <span className="pick-shade" />
                <span className="pick-text">
                  <span className="pick-rank">#{i + 1}</span>
                  <b>{r.spot.name}</b>
                  <span className="pick-size">{fmtRange(r.now!.face)} ft</span>
                  <RatingChip r={r.rating!} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.title} className="shore">
          <h2>
            {g.title}
            {g.nws && <span className="nws-pill">NWS {g.nws} ft</span>}
          </h2>
          <div className="cards">
            {g.rows.map((r, i) => (
              <button
                key={r.spot.id}
                className="card"
                onClick={() => open(r.spot.id)}
                onMouseEnter={() => setSelected(r.spot.id)}
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
                aria-label={`${r.spot.name}${r.now ? `, ${fmtRange(r.now.face)} feet` : ''}${r.rating ? `, ${r.rating.label}` : ''}. Open details`}
              >
                <div className="card-media">
                  <Sat spot={r.spot} size={480} className="card-img" transitionName />
                  <span className="card-shade" />
                  <span className="card-title">
                    <b>{r.spot.name}</b>
                    <small>{r.spot.shore} Shore · faces {compass(r.spot.faces)}{r.spot.cam && " · 🎥 Live cam"}</small>
                  </span>
                  {r.rating && <span className="card-rating"><RatingChip r={r.rating} /></span>}
                </div>
                <div className="card-body">
                  <div className="card-size">
                    {r.now ? (
                      <>
                        <span className="surf">{fmtRange(r.now.face)}<small>ft</small></span>
                        <span className="faint small">{(r.now.hs * 3.281).toFixed(1)}ft @ {Math.round(r.now.tp)}s {compass(r.now.dir)}</span>
                      </>
                    ) : waves.loading ? (
                      <span className="skeleton" />
                    ) : (
                      <span className="faint">No data</span>
                    )}
                  </div>
                  <Sparkline values={r.next24} color={r.rating?.color} />
                  <div className="card-wind">
                    {r.wind ? (
                      <>
                        <WindArrow deg={r.wind.dir} size={20} color={windColor(r.wind.dir, r.wind.speed, r.spot.faces)} />
                        <span>
                          <b>{Math.round(r.wind.speed)}</b> mph
                          <small className="faint"> {windLabel(r.wind.dir, r.wind.speed, r.spot.faces)}</small>
                        </span>
                      </>
                    ) : winds.loading ? (
                      <span className="skeleton short" />
                    ) : null}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="faint center small">
        {isFinite(fetchedAt) && <>Wave model loaded {ago(fetchedAt)} · </>}Sizes are estimated wave-face heights · rating blends size, period and wind.
      </p>
    </main>
  );
}
