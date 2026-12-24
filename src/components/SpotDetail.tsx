import { useMemo, useState } from 'react';
import type { Spot } from '../data/spots.ts';
import { getWaves, type WavePoint } from '../api/waves.ts';
import { getWindNow, getWindSeries, type WindPoint } from '../api/wind.ts';
import { getTides } from '../api/tides.ts';
import { getBuoys } from '../api/buoys.ts';
import { getNwsKauai } from '../api/nws.ts';
import { useAsync } from '../lib/useAsync.ts';
import { compass, fmtRange } from '../lib/surf.ts';
import { rateSurf, type Rating } from '../lib/rating.ts';
import { nights, sunTimes } from '../lib/sun.ts';
import { ago, fmtDate, fmtDay, fmtTime, hstMidnight } from '../lib/time.ts';
import ScrubChart, { nearestIndex } from './ScrubChart.tsx';
import { ConditionDial, HeroImage, RatingChip, Source, WindArrow, WindBadge, windColor, windLabel } from './bits.tsx';
import LiveCam from './LiveCam.tsx';
import { nwsNowIndex } from './SpotList.tsx';

const DAY = 86400_000;
const HOUR = 3600_000;

export default function SpotDetail({ spot, refreshKey }: { spot: Spot; refreshKey: number }) {
  const waves = useAsync(() => getWaves(spot), [spot.id, refreshKey]);
  const wind = useAsync(async () => {
    const series = await getWindSeries(spot);
    return { series, now: await getWindNow(spot, series) };
  }, [spot.id, refreshKey]);
  const tides = useAsync(() => getTides(spot, 7), [spot.id, refreshKey]);
  const buoys = useAsync(() => getBuoys(), [refreshKey]);
  const nws = useAsync(() => getNwsKauai(), [refreshKey]);

  const t0 = hstMidnight(Date.now());
  const [cursor, setCursor] = useState(() => Date.now());
  const now = Date.now();
  const isNow = Math.abs(cursor - now) < 30 * 60_000;
  const day = Math.min(6, Math.max(0, Math.floor((cursor - t0) / DAY)));
  const d0 = t0 + day * DAY;

  const wavePts = waves.data?.points ?? [];
  const windPts = wind.data?.series ?? [];
  const windAt = (t: number): WindPoint | undefined => {
    if (!windPts.length) return undefined;
    return windPts[nearestIndex(windPts, t)];
  };
  // Hourly rating, used to colour the week chart and the day strip.
  const ratings: Rating[] = useMemo(
    () => wavePts.map((p) => {
      const w = windPts.length ? windPts[nearestIndex(windPts, p.t)] : undefined;
      return rateSurf(p.face, p.tp, w?.speed, w?.dir, spot.faces);
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wavePts, windPts, spot.faces],
  );

  const wi = wavePts.length ? nearestIndex(wavePts, cursor) : -1;
  const wave: WavePoint | undefined = wavePts[wi];
  const liveWind = isNow && wind.data?.now?.source === 'station' ? wind.data.now : undefined;
  const modelNow = isNow && wind.data?.now?.source === 'model' ? wind.data.now : undefined;
  const w = liveWind ?? modelNow ?? windAt(cursor);
  const rating = wave ? rateSurf(wave.face, wave.tp, w?.speed, w?.dir, spot.faces) : undefined;
  const tideSeries = tides.data?.series ?? [];
  const ti = tideSeries.length ? nearestIndex(tideSeries, cursor) : -1;
  const tide = tideSeries[ti];
  const tideRising = tide ? (tideSeries[ti + 1]?.v ?? tide.v) > (tideSeries[ti - 1]?.v ?? tide.v) : false;
  const sun = sunTimes(d0, spot.lat, spot.lon);
  const ni = nws.data ? nwsNowIndex(nws.data) : 0;

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, d) => {
        const a = t0 + d * DAY;
        const s = sunTimes(a, spot.lat, spot.lon);
        let best = -1;
        wavePts.forEach((p, i) => {
          if (p.t >= s.rise && p.t <= s.set && (best < 0 || ratings[i].score > ratings[best].score)) best = i;
        });
        if (best < 0) return null;
        const am = windPts.filter((x) => x.t >= a + 6 * HOUR && x.t <= a + 10 * HOUR);
        const amWind = am.length ? { speed: am.reduce((q, x) => q + x.speed, 0) / am.length, dir: am[Math.floor(am.length / 2)].dir } : null;
        const maxFace = Math.max(...wavePts.filter((p) => p.t >= s.rise && p.t <= s.set).map((p) => p.face));
        return { a, best: wavePts[best], rating: ratings[best], maxFace, amWind, global: wavePts[best].source === 'global' };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wavePts, windPts, ratings, t0],
  );

  const jumpToDay = (d: number) => {
    const info = days[d];
    // Today jumps back to now; other days jump to their best daylight hour.
    setCursor(d === 0 ? Date.now() : info ? info.best.t : t0 + d * DAY + 7 * HOUR);
  };

  const weekNights = useMemo(() => nights(t0, t0 + 7 * DAY, spot.lat, spot.lon, hstMidnight), [t0, spot.lat, spot.lon]);
  const dayNights = useMemo(() => nights(d0, d0 + DAY, spot.lat, spot.lon, hstMidnight), [d0, spot.lat, spot.lon]);

  return (
    <main className="detail">
      <div className="hero">
        <HeroImage spot={spot} />
        <div className="hero-text">
          <div className="hero-kicker">{spot.shore} Shore · faces {compass(spot.faces)}</div>
          <h1>{spot.name}</h1>
          <p>{spot.blurb}</p>
        </div>
      </div>

      <section className={`conditions${isNow ? '' : ' conditions-future'}`} aria-live="polite">
        <div className="cond-head">
          <div>
            <div className="panel-label">{isNow ? 'Right now' : 'Forecast for'}</div>
            <div className="cond-when">{isNow ? fmtTime(now) : `${fmtDate(cursor)} · ${fmtTime(wave?.t ?? cursor)}`}</div>
          </div>
          {!isNow && (
            <button className="now-btn" onClick={() => setCursor(Date.now())}>
              ⟲ Back to now
            </button>
          )}
        </div>
        <div className="cond-grid">
          <ConditionDial
            faces={spot.faces}
            swellDir={wave?.dir}
            swellFt={wave?.face}
            windDir={w?.dir}
            windMph={w?.speed}
            center={
              <>
                <span className="dial-size">{wave ? fmtRange(wave.face) : '–'}</span>
                <span className="dial-unit">ft face</span>
              </>
            }
          />
          <div className="cond-stats">
            {rating && <RatingChip r={rating} big />}
            <Stat label="Swell" loading={waves.loading && !wave}>
              {wave && (
                <>
                  <b>{(wave.hs * 3.281).toFixed(1)} ft</b> @ <b>{Math.round(wave.tp)}s</b> from {compass(wave.dir)} <span className="faint">{Math.round(wave.dir)}°</span>
                </>
              )}
            </Stat>
            <Stat label="Wind" loading={wind.loading && !w}>
              {w && (
                <>
                  <WindArrow deg={w.dir} size={18} color={windColor(w.dir, w.speed, spot.faces)} /> <b>{Math.round(w.speed)} mph</b> {compass(w.dir)}
                  {w.gust ? <span className="faint"> · gusts {Math.round(w.gust)}</span> : null} <WindBadge dir={w.dir} speed={w.speed} spot={spot} />
                </>
              )}
            </Stat>
            <Stat label="Tide" loading={tides.loading && !tide}>
              {tide && (
                <>
                  <b>{tide.v.toFixed(1)} ft</b> <span className="tide-dir">{tideRising ? '▲ rising' : '▼ falling'}</span>
                </>
              )}
            </Stat>
            <Stat label="Sun">
              ☀ {fmtTime(sun.rise)} – {fmtTime(sun.set)}
            </Stat>
            <div className="cond-src">
              {liveWind ? `Wind measured at ${liveWind.stationName}, ${ago(liveWind.t)}` : 'Wind: PacIOOS WRF model'} · Waves: PacIOOS SWAN
              {waves.data?.stale ? ' (offline copy)' : ''}
            </div>
            {nws.data?.shores[spot.shore] && isNow && (
              <div className="nws-line">
                Official NWS {spot.shore.toLowerCase()} shore, {nws.data.columns[ni]}: <b>{nws.data.shores[spot.shore]![ni]} ft</b>
              </div>
            )}
          </div>
        </div>
        <div className="hint">👆 Drag any graph below — everything on this page follows the time you pick.</div>
      </section>

      {spot.cam && <LiveCam key={spot.id} cam={spot.cam} spotName={spot.name} />}

      <div className="daystrip" role="tablist" aria-label="Pick a day">
        {days.map((d, i) =>
          d ? (
            <button key={d.a} role="tab" aria-selected={day === i} className={`daychip${day === i ? ' on' : ''}${d.global ? ' daychip-global' : ''}`} onClick={() => jumpToDay(i)} style={{ ['--rc' as string]: d.rating.color }}>
              <span className="daychip-name">{i === 0 ? 'Today' : fmtDay(d.a)}</span>
              <span className="daychip-size">{fmtRange(d.maxFace)}</span>
              <span className="daychip-bar" />
              <span className="daychip-meta">
                {d.rating.label}
                {d.amWind && <i style={{ background: windColor(d.amWind.dir, d.amWind.speed, spot.faces) }} title={`AM wind ${Math.round(d.amWind.speed)} mph ${windLabel(d.amWind.dir, d.amWind.speed, spot.faces)}`} />}
              </span>
            </button>
          ) : (
            <span key={i} className="daychip skeleton-chip" />
          ),
        )}
      </div>

      <section className="chart-section">
        <h2>Surf · 7 days</h2>
        {waves.data ? (
          <ScrubChart
            label="Estimated surf height over the next 7 days"
            points={wavePts.map((p) => ({ t: p.t, v: p.face }))}
            t0={t0}
            t1={t0 + 7 * DAY}
            kind="bars"
            height={200}
            unit="ft"
            nights={weekNights}
            color={(i) => ratings[i]?.color ?? 'var(--surf)'}
            step={HOUR}
            cursor={cursor}
            onCursor={setCursor}
            readout={(i) => {
              const p = wavePts[i];
              return { value: `${fmtRange(p.face)} ft`, detail: `${fmtDay(p.t)} ${fmtTime(p.t)} · ${ratings[i]?.label ?? ''} · ${(p.hs * 3.281).toFixed(1)}ft @ ${Math.round(p.tp)}s ${compass(p.dir)}`, color: ratings[i]?.color };
            }}
          />
        ) : (
          <ChartState s={waves} />
        )}
        <Source>Bar colour = rating (size + period + wind). Shaded = night. Days 1–6 PacIOOS SWAN (500 m); later NOAA GFS-Wave via Open-Meteo.</Source>
      </section>

      <section className="chart-section">
        <h2>Tide · {day === 0 ? 'Today' : fmtDate(d0)}</h2>
        {tides.data ? (
          <ScrubChart
            label={`Tide height on ${fmtDate(d0)}`}
            points={tideSeries}
            t0={d0}
            t1={d0 + DAY}
            kind="area"
            unit="ft"
            nights={dayNights}
            color="var(--tide)"
            step={15 * 60_000}
            cursor={cursor}
            onCursor={setCursor}
            markers={tides.data.extremes.map((e) => ({ t: e.t, v: e.v, text: `${e.v.toFixed(1)}′ ${fmtTime(e.t).replace(':00', '').replace(' AM', 'a').replace(' PM', 'p')}`, below: e.type === 'L' }))}
            readout={(i) => {
              const p = tideSeries[i];
              const rising = (tideSeries[i + 1]?.v ?? p.v) > (tideSeries[i - 1]?.v ?? p.v);
              const next = tides.data!.extremes.find((e) => e.t > p.t);
              return {
                value: `${p.v.toFixed(1)} ft ${rising ? '▲' : '▼'}`,
                detail: `${fmtTime(p.t)}${next ? ` · next ${next.type === 'H' ? 'high' : 'low'} ${next.v.toFixed(1)} ft at ${fmtTime(next.t)}` : ''}`,
              };
            }}
          />
        ) : (
          <ChartState s={tides} />
        )}
        <Source>NOAA tide predictions, {spot.tide.name}{spot.tide.harmonic ? '' : ' (curve drawn between official high/low times)'} · ft above MLLW</Source>
      </section>

      <section className="chart-section">
        <h2>Wind · {day === 0 ? 'Today' : fmtDate(d0)}</h2>
        {wind.data ? (
          <ScrubChart
            label={`Wind speed on ${fmtDate(d0)}`}
            points={windPts.map((p) => ({ t: p.t, v: p.speed }))}
            overlay={windPts.filter((p) => p.gust != null).map((p) => ({ t: p.t, v: p.gust! }))}
            arrows={windPts.map((p) => ({ t: p.t, deg: p.dir, color: windColor(p.dir, p.speed, spot.faces) }))}
            t0={d0}
            t1={d0 + DAY}
            kind="bars"
            unit="mph"
            nights={dayNights}
            color={(i) => windColor(windPts[i].dir, windPts[i].speed, spot.faces)}
            step={HOUR}
            cursor={cursor}
            onCursor={setCursor}
            readout={(i) => {
              const p = windPts[i];
              return {
                value: `${Math.round(p.speed)} mph ${compass(p.dir)}`,
                detail: `${fmtTime(p.t)} · ${windLabel(p.dir, p.speed, spot.faces)}${p.gust ? ` · gusts ${Math.round(p.gust)}` : ''}`,
                color: windColor(p.dir, p.speed, spot.faces),
              };
            }}
          />
        ) : (
          <ChartState s={wind} />
        )}
        <Source>
          Bars: <span style={{ color: 'var(--good)' }}>●</span> offshore → <span style={{ color: 'var(--bad)' }}>●</span> onshore · dashed line = gusts · PacIOOS WRF (~6 km), then Open-Meteo
        </Source>
      </section>

      <section className="chart-section">
        <h2>Buoys</h2>
        <div className="buoys">
          {buoys.data?.map((b) => (
            <div key={b.id} className={`buoy buoy-${b.status}`}>
              <div className="buoy-head">
                <span className={`pulse pulse-${b.status}`} />
                <b>{b.name}</b> <span className="faint">#{b.id}</span>
                <span className={`status status-${b.status}`}>{b.status === 'app-only' ? 'Android app' : b.status}</span>
              </div>
              {b.hsFt != null && b.status !== 'offline' && (
                <div className="buoy-reading">
                  <b>{b.hsFt.toFixed(1)} ft</b>
                  {b.tp ? ` @ ${Math.round(b.tp)}s` : ''}
                  {b.dir != null ? ` from ${compass(b.dir)}` : ''} <span className="faint">· {b.t ? ago(b.t) : ''}</span>
                </div>
              )}
              <div className="faint small">{b.note}</div>
            </div>
          )) ?? <ChartState s={buoys} />}
        </div>
      </section>

      {nws.data?.discussion && (
        <details className="chart-section">
          <summary>NWS surf discussion</summary>
          <p>{nws.data.discussion}</p>
          <Source>National Weather Service Honolulu · issued {fmtDate(Date.parse(nws.data.issued))} {fmtTime(Date.parse(nws.data.issued))}</Source>
        </details>
      )}
    </main>
  );
}

function Stat({ label, loading, children }: { label: string; loading?: boolean; children: React.ReactNode }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-val">{loading ? <span className="skeleton short" /> : children ?? '–'}</span>
    </div>
  );
}

function ChartState({ s }: { s: { loading: boolean; error?: string } }) {
  return <div className="chart-placeholder">{s.loading ? <span className="skeleton wide" /> : `Couldn't load: ${s.error}`}</div>;
}
