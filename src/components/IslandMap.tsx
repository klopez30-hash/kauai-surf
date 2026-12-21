import { useEffect, useMemo, useRef, useState } from 'react';
import { SHORES, type Shore, type Spot } from '../data/spots.ts';
import type { Rating } from '../lib/rating.ts';
import { fmtRange } from '../lib/surf.ts';
import { ASPECT, IMG_H, IMG_W, MAP_URL, project, spread } from '../lib/mapLayout.ts';

export { project };

// Where each shore's summary bubble sits, and how far to zoom when it is selected.
const SHORE_VIEW: Record<Shore, { lat: number; lon: number; zoom: number }> = {
  North: { lat: 22.215, lon: -159.5, zoom: 2.6 },
  East: { lat: 22.03, lon: -159.33, zoom: 2.4 },
  South: { lat: 21.9, lon: -159.48, zoom: 2.6 },
  West: { lat: 22.0, lon: -159.71, zoom: 2.2 },
};
// Shore summary bubbles sit inland (over the mountains) so they never cover a surf-spot pin.
const SHORE_LABEL: Record<Shore, { lat: number; lon: number }> = {
  North: { lat: 22.15, lon: -159.52 },
  East: { lat: 22.06, lon: -159.42 },
  South: { lat: 21.945, lon: -159.5 },
  West: { lat: 22.04, lon: -159.65 },
};

export interface MapSpot { spot: Spot; face?: number; rating?: Rating }

interface Props {
  items: MapSpot[];
  shore: Shore | 'All';
  onShore: (s: Shore | 'All') => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  nws?: Partial<Record<Shore, string>>;
}

export default function IslandMap({ items, shore, onShore, selected, onSelect, onOpen, nws }: Props) {
  const view = shore === 'All' ? null : SHORE_VIEW[shore];
  const zoom = view?.zoom ?? 1;
  // Translate so the shore's centre sits in the middle of the frame, clamped to the image edges.
  const tx = view ? Math.min(0, Math.max(-(zoom - 1) * 100, 50 - project(view.lat, view.lon).x * zoom)) : 0;
  const ty = view ? Math.min(0, Math.max(-(zoom - 1) * 100, 50 - project(view.lat, view.lon).y * zoom)) : 0;
  const sel = items.find((i) => i.spot.id === selected);
  const mapRef = useRef<HTMLDivElement>(null);
  const [mapW, setMapW] = useState(360);
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setMapW(e.contentRect.width || 360));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pins = useMemo(() => spread(items.map((i) => ({ ...i, ...project(i.spot.lat, i.spot.lon) })), mapW, zoom), [items, mapW, zoom]);

  return (
    <>
    <div className="map" ref={mapRef} style={{ aspectRatio: `${IMG_W} / ${IMG_H}`, width: `min(100%, ${(64 * ASPECT).toFixed(1)}vh)` }}>
      <div
        className="map-inner"
        style={{ transform: `translate(${tx}%, ${ty}%) scale(${zoom})`, ['--z' as string]: zoom }}
        onClick={(e) => e.target === e.currentTarget && onSelect(null)}
      >
        <img src={MAP_URL} alt="Satellite map of Kauai" className="map-img" draggable={false} onClick={() => onSelect(null)} />
        {shore === 'All' &&
          SHORES.map((s) => {
            const p = project(SHORE_LABEL[s].lat, SHORE_LABEL[s].lon);
            return (
              <button key={s} className="shore-bubble" style={{ left: `${p.x}%`, top: `${p.y}%` }} onClick={() => onShore(s)}>
                <span>{s}</span>
                {nws?.[s] && <b>{nws[s]} ft</b>}
              </button>
            );
          })}
        <svg className="leaders" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {pins.filter((p) => p.moved).map((p) => (
            <line key={p.spot.id} x1={p.x} y1={p.y} x2={p.dx} y2={p.dy} style={{ stroke: p.rating?.color ?? 'var(--faint)' }} />
          ))}
        </svg>
        {pins.filter((p) => p.moved).map((p) => (
          <span key={p.spot.id} className="pin-anchor" style={{ left: `${p.x}%`, top: `${p.y}%`, ['--pc' as string]: p.rating?.color ?? 'var(--faint)' }} />
        ))}
        {pins.map((p) => (
          <button
            key={p.spot.id}
            className={`pin${selected === p.spot.id ? ' pin-on' : ''}${shore !== 'All' && p.spot.shore !== shore ? ' pin-dim' : ''}`}
            style={{ left: `${p.dx}%`, top: `${p.dy}%`, ['--pc' as string]: p.rating?.color ?? 'var(--faint)' }}
            onClick={(e) => {
              e.stopPropagation();
              if (selected === p.spot.id) onOpen(p.spot.id);
              else {
                onSelect(p.spot.id);
                if (shore !== 'All' && p.spot.shore !== shore) onShore(p.spot.shore);
              }
            }}
            aria-label={`${p.spot.name}${p.face != null ? `, ${fmtRange(p.face)} feet` : ''}${p.rating ? `, ${p.rating.label}` : ''}`}
          >
            <span className="pin-dot" />
            {<span className={`pin-label${p.dx * zoom + tx < 18 ? ' pin-label-l' : p.dx * zoom + tx > 82 ? ' pin-label-r' : ''}`}>{p.spot.name.replace(/ \(.*\)/, '')}{p.face != null && <b> {fmtRange(p.face)}</b>}</span>}
          </button>
        ))}
      </div>
      <span className="map-credit">Esri, Maxar, Earthstar Geographics</span>
    </div>
    {/* Controls live below the map, never on top of it, so no pin is ever covered. */}
      {shore !== 'All' && (
        <button className="map-back" onClick={() => { onShore('All'); onSelect(null); }} aria-label="Show the whole island">
          ⤢ Whole island
        </button>
      )}

      {sel && (
        <button className="map-pop" onClick={() => onOpen(sel.spot.id)}>
          <span className="map-pop-name">{sel.spot.name}</span>
          <span className="map-pop-meta">
            {sel.face != null && <b>{fmtRange(sel.face)} ft</b>}
            {sel.rating && <span style={{ color: sel.rating.color }}> · {sel.rating.label}</span>}
          </span>
          <span className="map-pop-go">View ›</span>
        </button>
      )}
    </>
  );
}
