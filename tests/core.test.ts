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
