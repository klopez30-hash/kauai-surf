import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { SPOTS } from './data/spots.ts';
import SpotList from './components/SpotList.tsx';
import SpotDetail from './components/SpotDetail.tsx';
import { fmtDate, fmtTime } from './lib/time.ts';

const route = () => /^#\/spot\/([\w-]+)/.exec(location.hash)?.[1] ?? null;

type VTDocument = Document & { startViewTransition?: (cb: () => void) => unknown };

export default function App() {
  const [spotId, setSpotId] = useState<string | null>(route);
  const [refreshKey, setRefreshKey] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [clock, setClock] = useState(Date.now());

  useEffect(() => {
    const on = () => {
      const next = route();
      const apply = () => {
        flushSync(() => setSpotId(next));
        window.scrollTo(0, next ? 0 : Number(sessionStorage.getItem('listScroll') || 0));
      };
      const doc = document as VTDocument;
      // Animated hand-off between the list card photo and the spot hero photo.
      if (doc.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) doc.startViewTransition(apply);
      else apply();
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    let hidden = 0;
    const on = () => {
      if (document.hidden) hidden = Date.now();
      else if (hidden && Date.now() - hidden > 10 * 60_000) setRefreshKey((k) => k + 1);
    };
    document.addEventListener('visibilitychange', on);
    const tick = setInterval(() => setClock(Date.now()), 30_000);
    return () => {
      document.removeEventListener('visibilitychange', on);
      clearInterval(tick);
    };
  }, []);

  // Expose the header's height so other sticky bars sit right under it.
  useEffect(() => {
    const el = document.querySelector('.top');
    if (!el) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', `${(el as HTMLElement).offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const refresh = () => {
    setSpinning(true);
    setTimeout(() => setSpinning(false), 900);
    setRefreshKey((k) => k + 1);
  };
  const open = (id: string) => {
    sessionStorage.setItem('listScroll', String(window.scrollY));
    location.hash = `#/spot/${id}`;
  };

  const spot = SPOTS.find((s) => s.id === spotId);
  return (
    <>
      <header className={`top${spot ? ' top-detail' : ''}`}>
        <svg className="top-waves" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true">
          <path className="w1" d="M0 30 Q 75 10 150 30 T 300 30 T 450 30 T 600 30 T 750 30 T 900 30 T 1050 30 T 1200 30 T 1350 30 V60 H0Z" />
          <path className="w2" d="M0 38 Q 100 22 200 38 T 400 38 T 600 38 T 800 38 T 1000 38 T 1200 38 T 1400 38 V60 H0Z" />
        </svg>
        <div className="top-row">
          {spot ? (
            <a href="#/" className="back" aria-label="Back to all spots">‹ All spots</a>
          ) : (
            <div className="brand">
              <span className="brand-name">Kauaʻi Surf</span>
              <span className="brand-sub">{fmtDate(clock)} · {fmtTime(clock)} HST</span>
            </div>
          )}
          <button className={`refresh${spinning ? ' spinning' : ''}`} onClick={refresh} aria-label="Refresh data">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </header>
      {spot ? <SpotDetail key={spot.id} spot={spot} refreshKey={refreshKey} /> : <SpotList open={open} refreshKey={refreshKey} />}
      <footer className="foot">
        Data: NOAA NDBC &amp; CO-OPS · CDIP/Scripps · PacIOOS (Univ. of Hawaiʻi) · NWS Honolulu · Open-Meteo (CC BY 4.0). Imagery: Esri, Maxar,
        Earthstar Geographics. Forecasts are estimates — always check conditions yourself.
      </footer>
    </>
  );
}
