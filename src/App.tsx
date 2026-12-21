import { useEffect, useState } from 'react';
import { SPOTS } from './data/spots.ts';
import SpotList from './components/SpotList.tsx';
import SpotDetail from './components/SpotDetail.tsx';

const route = () => /^#\/spot\/([\w-]+)/.exec(location.hash)?.[1] ?? null;

export default function App() {
  const [spotId, setSpotId] = useState<string | null>(route);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const on = () => {
      setSpotId(route());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  // Refresh when the app comes back to the foreground after a while.
  useEffect(() => {
    let hidden = 0;
    const on = () => {
      if (document.hidden) hidden = Date.now();
      else if (hidden && Date.now() - hidden > 10 * 60_000) setRefreshKey((k) => k + 1);
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  const spot = SPOTS.find((s) => s.id === spotId);
  return (
    <>
      <header className="top">
        {spot ? (
          <a href="#/" className="back" aria-label="Back to all spots">‹ Spots</a>
        ) : (
          <div className="brand">
            <span className="logo" aria-hidden="true">〰</span> Kauai Surf
          </div>
        )}
        <button className="refresh" onClick={() => setRefreshKey((k) => k + 1)} aria-label="Refresh data">↻</button>
      </header>
      {spot ? (
        <SpotDetail key={spot.id} spot={spot} refreshKey={refreshKey} />
      ) : (
        <SpotList open={(id) => (location.hash = `#/spot/${id}`)} refreshKey={refreshKey} />
      )}
      <footer className="foot faint small">
        Data: NOAA NDBC &amp; CO-OPS, CDIP/Scripps, PacIOOS (Univ. of Hawaiʻi), NWS Honolulu, Open-Meteo (CC BY 4.0). Imagery: Esri, Maxar,
        Earthstar Geographics. Forecasts are estimates – always check conditions yourself.
      </footer>
    </>
  );
}
