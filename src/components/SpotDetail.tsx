import { useMemo } from 'react';
import type { Spot } from '../data/spots.ts';
import { getWaves, valueAt, type WavePoint } from '../api/waves.ts';
import { getWindNow, getWindSeries, type WindPoint } from '../api/wind.ts';
import { getTides } from '../api/tides.ts';
import { getBuoys } from '../api/buoys.ts';
import { getNwsKauai } from '../api/nws.ts';
import { useAsync } from '../lib/useAsync.ts';
import { compass, fmtRange, windQuality } from '../lib/surf.ts';
import { ago, fmtDate, fmtDay, fmtTime, hstMidnight } from '../lib/time.ts';
import ScrubChart from './ScrubChart.tsx';
import { QUALITY_COLOR, Sat, Source, WindArrow, WindBadge } from './bits.tsx';
import { nwsNowIndex } from './SpotList.tsx';

const DAY = 86400_000;

export default function SpotDetail({ spot, refreshKey }: { spot: Spot; refreshKey: number }) {
  const waves = useAsync(() => getWaves(spot), [spot.id, refreshKey]);
  const wind = useAsync(async () => {
    const series = await getWindSeries(spot);
    return { series, now: await getWindNow(spot, series) };
  }, [spot.id, refreshKey]);
  const tides = useAsync(() => getTides(spot, 3), [spot.id, refreshKey]);
  const buoys = useAsync(() => getBuoys(), [refreshKey]);
  const nws = useAsync(() => getNwsKauai(), [refreshKey]);

  const t0 = hstMidnight(Date.now());
  const now = waves.data ? valueAt(waves.data.points, Date.now()) : undefined;
  const ni = nws.data ? nwsNowIndex(nws.data) : 0;

  return (
    <main className="detail">
      <div className="hero">
        <Sat spot={spot} size={720} className="hero-img" />
        <div className="hero-text">
          <h1>{spot.name}</h1>
          <p className="faint">
            {spot.shore} Shore · faces {compass(spot.faces)} · {spot.blurb}
          </p>
        </div>
      </div>

      <section className="now-grid" aria-label="Current conditions">
        <div className="panel">
          <div className="panel-label">Surf now</div>
          <div className="big">{now ? <>{fmtRange(now.face)}<small> ft</small></> : waves.loading ? <span className="skeleton" /> : '–'}</div>
          {now && (
            <div className="faint">
              Swell {(now.hs * 3.281).toFixed(1)} ft @ {Math.round(now.tp)}s from {compass(now.dir)} ({Math.round(now.dir)}°)
            </div>
          )}
          <Source>Estimated face height · PacIOOS SWAN model{waves.data?.stale ? ' · offline copy' : ''}</Source>
          {nws.data?.shores[spot.shore] && (
            <div className="nws-line">
              NWS {spot.shore.toLowerCase()} shore {nws.data.columns[ni]}: <b>{nws.data.shores[spot.shore]![ni]} ft</b>
            </div>
          )}
        </div>
        <div className="panel">
          <div className="panel-label">Wind now</div>
          {wind.data?.now ? (
            <>
              <div className="big">
                <WindArrow deg={wind.data.now.dir} size={30} /> {Math.round(wind.data.now.speed)}
                <small> mph {compass(wind.data.now.dir)}</small>
              </div>
              <div className="faint">
                {wind.data.now.gust ? <>Gusts {Math.round(wind.data.now.gust)} mph · </> : null}
                <WindBadge dir={wind.data.now.dir} speed={wind.data.now.speed} spot={spot} />
              </div>
              <Source>
                {wind.data.now.source === 'station'
                  ? `Measured at ${wind.data.now.stationName}, ${ago(wind.data.now.t)}`
                  : 'Model (PacIOOS WRF) – no wind sensor near this spot'}
              </Source>
            </>
          ) : wind.loading ? (
            <span className="skeleton" />
          ) : (
            '–'
          )}
        </div>
      </section>

      <section className="chart-section">
        <h2>Tide</h2>
        {tides.data ? (
          <ScrubChart
            label="Tide height over the next 3 days"
            points={tides.data.series}
            t0={t0}
            t1={t0 + 3 * DAY}
            kind="area"
            color="var(--tide)"
            step={15 * 60_000}
            markers={tides.data.extremes.map((e) => ({ t: e.t, v: e.v, text: `${e.v.toFixed(1)}`, below: e.type === 'L' }))}
            readout={(t, i) => {
              const s = tides.data!.series;
              const p = s[i];
              const rising = (s[i + 1]?.v ?? p.v) > (s[i - 1]?.v ?? p.v);
              const next = tides.data!.extremes.find((e) => e.t > p.t);
              return {
                value: `${p.v.toFixed(1)} ft ${rising ? '↑' : '↓'}`,
                detail: `${fmtDay(t)} ${fmtTime(p.t)}${next ? ` · next ${next.type === 'H' ? 'high' : 'low'} ${next.v.toFixed(1)} ft at ${fmtTime(next.t)}` : ''}`,
              };
            }}
          />
        ) : (
          <ChartState s={tides} />
        )}
        <Source>
          NOAA tide predictions, {spot.tide.name}
          {spot.tide.harmonic ? '' : ' (curve drawn between official high/low times)'} · ft above MLLW
        </Source>
      </section>

      <section className="chart-section">
        <h2>Wind</h2>
        {wind.data ? <WindChart spot={spot} series={wind.data.series} t0={t0} /> : <ChartState s={wind} />}
        <Source>PacIOOS WRF Hawaii model (~6 km), then Open-Meteo · bar colour = offshore (green) to onshore (red)</Source>
      </section>

      <section className="chart-section">
        <h2>7-day surf forecast</h2>
        {waves.data ? <WeekForecast spot={spot} points={waves.data.points} winds={wind.data?.series ?? []} t0={t0} /> : <ChartState s={waves} />}
        <Source>
          Estimated face heights. Days 1–6: PacIOOS SWAN Kauai (500 m). Later: NOAA GFS-Wave via Open-Meteo (lighter bars).
        </Source>
      </section>

      <section className="chart-section">
        <h2>Buoys</h2>
        <div className="buoys">
          {buoys.data?.map((b) => (
            <div key={b.id} className={`buoy buoy-${b.status}`}>
              <div className="buoy-head">
                <b>{b.name}</b> <span className="faint">#{b.id}</span>
                <span className={`status status-${b.status}`}>{b.status === 'app-only' ? 'in Android app' : b.status}</span>
              </div>
              {b.hsFt != null && b.status !== 'offline' && (
                <div>
                  {b.hsFt.toFixed(1)} ft{b.tp ? ` @ ${Math.round(b.tp)}s` : ''}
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

function ChartState({ s }: { s: { loading: boolean; error?: string } }) {
  return <div className="chart-placeholder">{s.loading ? 'Loading…' : `Couldn't load: ${s.error}`}</div>;
}

function WindChart({ spot, series, t0 }: { spot: Spot; series: WindPoint[]; t0: number }) {
  const t1 = t0 + 3 * DAY;
  const pts = useMemo(() => series.filter((p) => p.t >= t0 && p.t <= t1), [series, t0, t1]);
  return (
    <ScrubChart
      label="Wind speed over the next 3 days"
      points={pts.map((p) => ({ t: p.t, v: p.speed }))}
      overlay={pts.filter((p) => p.gust != null).map((p) => ({ t: p.t, v: p.gust! }))}
      arrows={pts.map((p) => ({ t: p.t, deg: p.dir }))}
      t0={t0}
      t1={t1}
      kind="bars"
      color={(i) => (pts[i].speed < 5 ? 'var(--good)' : QUALITY_COLOR[windQuality(pts[i].dir, spot.faces)])}
      step={3600_000}
      readout={(t, i) => {
        const p = pts[i];
        const q = p.speed < 5 ? 'glassy' : windQuality(p.dir, spot.faces);
        return {
          value: `${Math.round(p.speed)} mph ${compass(p.dir)}`,
          detail: `${fmtDay(t)} ${fmtTime(p.t)} · ${q}${p.gust ? ` · gusts ${Math.round(p.gust)}` : ''}`,
        };
      }}
    />
  );
}

function WeekForecast({ spot, points, winds, t0 }: { spot: Spot; points: WavePoint[]; winds: WindPoint[]; t0: number }) {
  const t1 = t0 + 7 * DAY;
  const pts = useMemo(() => points.filter((p) => p.t >= t0 && p.t < t1), [points, t0, t1]);
  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, d) => {
        const a = t0 + d * DAY, b = a + DAY;
        const day = pts.filter((p) => p.t >= a && p.t < b && fmtHourNum(p.t) >= 6 && fmtHourNum(p.t) <= 18);
        if (!day.length) return null;
        const peak = day.reduce((m, p) => (p.face > m.face ? p : m));
        // Morning wind (6–10am) is what most sessions care about.
        const am = winds.filter((w) => w.t >= a + 6 * 3600_000 && w.t <= a + 10 * 3600_000);
        const amWind = am.length ? { speed: am.reduce((s, w) => s + w.speed, 0) / am.length, dir: am[Math.floor(am.length / 2)].dir } : null;
        return { a, peak, amWind, global: peak.source === 'global' };
      }),
    [pts, winds, t0],
  );
  return (
    <>
      <ScrubChart
        label="Estimated surf height over the next 7 days"
        points={pts.map((p) => ({ t: p.t, v: p.face }))}
        t0={t0}
        t1={t1}
        kind="bars"
        height={160}
        color={(i) => (pts[i].source === 'swan' ? 'var(--surf)' : 'var(--surf-light)')}
        step={3600_000}
        readout={(t, i) => {
          const p = pts[i];
          return {
            value: `${fmtRange(p.face)} ft`,
            detail: `${fmtDay(t)} ${fmtTime(p.t)} · swell ${(p.hs * 3.281).toFixed(1)}ft @ ${Math.round(p.tp)}s ${compass(p.dir)}`,
          };
        }}
      />
      <div className="days">
        {days.map((d, i) =>
          d ? (
            <div key={d.a} className={`day${d.global ? ' day-global' : ''}`}>
              <div className="day-name">{i === 0 ? 'Today' : fmtDay(d.a)}</div>
              <div className="day-surf">{fmtRange(d.peak.face)}<small>ft</small></div>
              <div className="faint small">
                {Math.round(d.peak.tp)}s {compass(d.peak.dir)}
              </div>
              {d.amWind && (
                <div className="small day-wind">
                  <WindArrow deg={d.amWind.dir} size={13} /> {Math.round(d.amWind.speed)}
                  <i style={{ background: d.amWind.speed < 5 ? 'var(--good)' : QUALITY_COLOR[windQuality(d.amWind.dir, spot.faces)] }} />
                </div>
              )}
            </div>
          ) : null,
        )}
      </div>
      <div className="faint small">Daily size = biggest daylight hour. Wind = 6–10am average; dot colour = offshore → onshore.</div>
    </>
  );
}

function fmtHourNum(t: number): number {
  return new Date(t - 10 * 3600_000).getUTCHours();
}
