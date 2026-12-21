import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faceHeightFt, windQuality, surfRange, angleFactor } from '../src/lib/surf.ts';
import { parseSrf } from '../src/api/nws.ts';
import { interpolate } from '../src/api/tides.ts';
import { hstMidnight, parseHst, hstYmd } from '../src/lib/time.ts';

// Calibration cases from RESEARCH.md: SWAN Kauai at 2pm HST 2026-12-21 vs NWS Kauai surf ranges that afternoon.
const cases = [
  { name: 'Hanalei', hs: 5.0 / 3.281, tp: 12.1, dir: 345, faces: 330, nws: [7, 10] },
  { name: 'Tunnels', hs: 7.0 / 3.281, tp: 12.1, dir: 355, faces: 0, nws: [7, 10] },
  { name: 'Kealia', hs: 6.2 / 3.281, tp: 8.7, dir: 105, faces: 80, nws: [5, 7] },
  { name: 'Pakalas', hs: 1.8 / 3.281, tp: 14.7, dir: 165, faces: 220, nws: [1, 5] },
  { name: "PK's", hs: 4.0 / 3.281, tp: 8.1, dir: 105, faces: 180, nws: [1, 3] },
  { name: 'Polihale', hs: 4.8 / 3.281, tp: 12.1, dir: 335, faces: 280, nws: [3, 5] },
];
for (const c of cases) {
  test(`surf estimate lands in NWS range at ${c.name}`, () => {
    const ft = faceHeightFt(c.hs, c.tp, c.dir, c.faces);
    // allow 1 ft slack either side of the NWS range
    assert.ok(ft >= c.nws[0] - 1 && ft <= c.nws[1] + 1, `${c.name}: ${ft.toFixed(1)} ft vs NWS ${c.nws.join('-')}`);
  });
}

test('swell from behind the break gives no surf', () => {
  assert.equal(angleFactor(180, 0), 0);
  assert.equal(faceHeightFt(3, 15, 180, 0), 0);
});

test('wind quality relative to break direction', () => {
  // North-facing break: south wind blows off the land = offshore.
  assert.equal(windQuality(180, 0), 'offshore');
  assert.equal(windQuality(0, 0), 'onshore');
  assert.equal(windQuality(90, 0), 'cross');
  // Trades (ENE ~70°) at Hanalei (faces 330°) are cross-offshore-ish, at Kealia (faces 80°) onshore.
  assert.equal(windQuality(70, 80), 'onshore');
});

test('surfRange gives sensible ranges', () => {
  assert.deepEqual(surfRange(0.3), [0, 1]);
  assert.deepEqual(surfRange(6), [5, 7]);
});

test('parses the Kauai section of the NWS surf forecast', () => {
  const txt = readFileSync(new URL('./fixtures/srf-2026-12-21.txt', import.meta.url), 'utf8');
  const s = parseSrf(txt, '2026-12-21T18:20:00Z');
  assert.deepEqual(s.shores.North, ['5-7', '7-10', '6-8', '10-14']);
  assert.deepEqual(s.shores.East, ['6-8', '5-7', '4-6', '4-6']);
  assert.deepEqual(s.columns, ['Today AM', 'Today PM', 'Tuesday AM', 'Tuesday PM']);
  assert.match(s.discussion, /northwest swell/i);
});

test('tide cosine interpolation passes through highs and lows', () => {
  const ex = [
    { t: 0, v: 2, type: 'H' as const },
    { t: 6 * 3600_000, v: 0, type: 'L' as const },
    { t: 12 * 3600_000, v: 1.5, type: 'H' as const },
  ];
  const s = interpolate(ex, 0, 12 * 3600_000, 3600_000);
  assert.equal(s[0].v, 2);
  assert.equal(s[6].v, 0);
  assert.ok(Math.abs(s[3].v - 1) < 1e-9);
  assert.equal(s[12].v, 1.5);
});

test('HST helpers', () => {
  const t = Date.parse('2026-12-21T09:30:00Z'); // 11:30pm Dec 20 HST
  assert.equal(new Date(hstMidnight(t)).toISOString(), '2026-12-20T10:00:00.000Z');
  assert.equal(hstYmd(t), '20261220');
  assert.equal(new Date(parseHst('2026-12-21 02:16')).toISOString(), '2026-12-21T12:16:00.000Z');
});

import { sunTimes } from '../src/lib/sun.ts';
import { rateSurf } from '../src/lib/rating.ts';

test('sunrise/sunset at Hanalei match NWS (7:11 AM / 5:59 PM on 2026-12-21)', () => {
  const day = hstMidnight(Date.parse('2026-12-21T22:00:00Z'));
  const { rise, set } = sunTimes(day, 22.21, -159.50);
  const mins = (t: number) => (t - day) / 60000;
  assert.ok(Math.abs(mins(rise) - (7 * 60 + 11)) <= 3, `rise ${mins(rise)}`);
  assert.ok(Math.abs(mins(set) - (17 * 60 + 59)) <= 3, `set ${mins(set)}`);
});

test('ratings: flat, onshore slop, clean groundswell', () => {
  assert.equal(rateSurf(0.5, 8).label, 'Flat');
  assert.equal(rateSurf(5, 9, 22, 0, 0).label, 'Poor'); // strong onshore
  assert.equal(rateSurf(6, 14, 3, 0, 0).label, 'Epic'); // glassy 6ft groundswell
  assert.ok(['Good', 'Epic'].includes(rateSurf(5, 13, 10, 180, 0).label)); // offshore
});

import { nights } from '../src/lib/sun.ts';
test('night intervals are unique and cover pre-dawn', () => {
  const d = hstMidnight(Date.parse('2026-12-21T22:00:00Z'));
  const n = nights(d, d + 86400_000, 22.2, -159.5, hstMidnight);
  assert.equal(n.length, 2);
  assert.equal(n[0][0], d); // midnight → sunrise
  assert.equal(new Set(n.map((x) => x[0])).size, n.length);
});

import { spread, project, ASPECT } from '../src/lib/mapLayout.ts';
import { SPOTS } from '../src/data/spots.ts';
test('map pins are always at least 28px apart (phone + desktop, island + zoomed)', () => {
  for (const [w, zoom] of [[340, 1], [390, 1], [390, 2.2], [390, 2.6], [1100, 1], [1100, 2.8]]) {
    const pts = spread(SPOTS.map((s) => project(s.lat, s.lon)), w, zoom);
    const pxX = (w * zoom) / 100, pxY = ((w / ASPECT) * zoom) / 100;
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot((pts[i].dx - pts[j].dx) * pxX, (pts[i].dy - pts[j].dy) * pxY);
        assert.ok(d >= 27.5, `w=${w} z=${zoom}: ${SPOTS[i].name} / ${SPOTS[j].name} only ${d.toFixed(1)}px apart`);
      }
  }
});
