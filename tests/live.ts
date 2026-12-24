// Live smoke test: runs the app's real data functions against the real servers.
// Run with: npm run test:live
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
const { SPOTS } = await import('../src/data/spots.ts');
const { getWaves } = await import('../src/api/waves.ts');
const { getWindSeries, getWindNow, getListWinds } = await import('../src/api/wind.ts');
const { getTides } = await import('../src/api/tides.ts');
const { getBuoys } = await import('../src/api/buoys.ts');
const { getNwsKauai } = await import('../src/api/nws.ts');
const { fmtRange, compass, windQuality } = await import('../src/lib/surf.ts');
const { fmtDate, fmtTime } = await import('../src/lib/time.ts');

let failed = 0;
const check = (ok: boolean, msg: string) => { console.log(`${ok ? '✔' : '✘'} ${msg}`); if (!ok) failed++; };

for (const id of ['hanalei-bowl', 'kealia', 'pks', 'polihale']) {
  const s = SPOTS.find((x) => x.id === id)!;
  const w = await getWaves(s);
  const days = new Set(w.points.map((p) => fmtDate(p.t)));
  const now = w.points.reduce((b, p) => (Math.abs(p.t - Date.now()) < Math.abs(b.t - Date.now()) ? p : b));
  check(w.points.length > 140 && days.size >= 7, `${s.name}: ${w.points.length} wave hours over ${days.size} days (swan ${w.points.filter((p) => p.source === 'swan').length})`);
  console.log(`   now ≈ ${fmtRange(now.face)} ft  (Hs ${(now.hs * 3.281).toFixed(1)} ft @ ${now.tp.toFixed(0)}s ${compass(now.dir)})`);
  const ws = await getWindSeries(s);
  const wn = await getWindNow(s, ws);
  check(ws.length > 140 && !!wn, `${s.name}: ${ws.length} wind hours (wrf ${ws.filter((p) => p.source === 'wrf').length}); now ${wn?.speed.toFixed(0)} mph ${compass(wn!.dir)} [${wn?.source}] ${windQuality(wn!.dir, s.faces)}`);
  const t = await getTides(s);
  check(t.series.length > 250 && t.extremes.length >= 8, `${s.name}: tide ${t.series.length} pts, ${t.extremes.length} hi/lo; next: ${t.extremes.filter((e) => e.t > Date.now()).slice(0, 2).map((e) => `${e.type} ${e.v.toFixed(1)}ft ${fmtTime(e.t)}`).join(', ')}`);
}
const lw = await getListWinds(SPOTS);
check(lw.size === SPOTS.length, `list winds for ${lw.size} spots`);
const b = await getBuoys();
for (const x of b) console.log(`   buoy ${x.name}: ${x.status} ${x.hsFt ? x.hsFt.toFixed(1) + ' ft @ ' + x.tp + 's' : ''}`);
check(b.some((x) => x.status === 'live'), 'at least one live buoy');
const n = await getNwsKauai();
check(!!n.shores.North?.length, `NWS Kauai: ${n.columns.join(' | ')} North=${n.shores.North?.join(' ')}`);
await Promise.all(SPOTS.filter((s) => s.cam).map(async (s) => {
  const html = await (await fetch(`https://www.youtube.com/watch?v=${s.cam!.youtube}`)).text();
  check(html.includes('"isLiveNow":true') && html.includes('"playableInEmbed":true'), `${s.name}: camera "${s.cam!.name}" is live and embeddable`);
}));
process.exit(failed ? 1 : 0);
