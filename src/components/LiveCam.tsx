import { useState } from 'react';
import type { Cam } from '../data/spots.ts';
import { Source } from './bits.tsx';

/** Live camera for a break. The video only loads after a tap, to save mobile data. */
export default function LiveCam({ cam, spotName }: { cam: Cam; spotName: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <section className="chart-section">
      <h2>Live camera</h2>
      <div className="cam-frame">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${cam.youtube}?autoplay=1&mute=1&playsinline=1&rel=0`}
            title={`Live camera at ${spotName}`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            // YouTube refuses to play embeds that send no referrer.
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button className="cam-play" onClick={() => setPlaying(true)}>
            ▶ Watch live
          </button>
        )}
      </div>
      <p className="cam-view">{cam.view}</p>
      <Source>
        Camera: {cam.name}. Always shows right now, not the time picked on the graphs. Not playing?{' '}
        <a href={cam.url} target="_blank" rel="noreferrer">Open the camera page</a>
      </Source>
    </section>
  );
}
