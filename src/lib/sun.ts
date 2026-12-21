/** Sunrise/sunset (NOAA solar position equations, accurate to ~1 min). Returns epoch ms. */
const rad = Math.PI / 180;

export function sunTimes(dayStart: number, lat: number, lon: number): { rise: number; set: number } {
  // Evaluate at local solar noon of that day.
  const noonGuess = dayStart + 12 * 3600_000;
  const jd = noonGuess / 86400_000 + 2440587.5;
  const jc = (jd - 2451545) / 36525;
  const l0 = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360;
  const m = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const c = Math.sin(m * rad) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) + Math.sin(2 * m * rad) * (0.019993 - 0.000101 * jc) + Math.sin(3 * m * rad) * 0.000289;
  const omega = 125.04 - 1934.136 * jc;
  const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * rad);
  const eps0 = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * rad);
  const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lambda * rad));
  const y = Math.tan((eps / 2) * rad) ** 2;
  const eot = 4 / rad * (y * Math.sin(2 * l0 * rad) - 2 * e * Math.sin(m * rad) + 4 * e * y * Math.sin(m * rad) * Math.cos(2 * l0 * rad) - 0.5 * y * y * Math.sin(4 * l0 * rad) - 1.25 * e * e * Math.sin(2 * m * rad));
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl)) / rad;
  // Minutes after UTC midnight of the UTC date containing local noon.
  const utcMidnight = Math.floor(noonGuess / 86400_000) * 86400_000;
  const noonMin = 720 - 4 * lon - eot;
  let rise = utcMidnight + (noonMin - 4 * ha) * 60_000;
  let set = utcMidnight + (noonMin + 4 * ha) * 60_000;
  // Keep both inside the local day.
  while (rise < dayStart) rise += 86400_000, set += 86400_000;
  while (rise > dayStart + 86400_000) rise -= 86400_000, set -= 86400_000;
  return { rise, set };
}

/** Night intervals overlapping [t0, t1]. */
export function nights(t0: number, t1: number, lat: number, lon: number, dayStartOf: (t: number) => number): [number, number][] {
  const out: [number, number][] = [];
  for (let d = dayStartOf(t0) - 86400_000; d <= t1; d += 86400_000) {
    const a = sunTimes(d, lat, lon), b = sunTimes(d + 86400_000, lat, lon);
    const s = Math.max(a.set, t0), e = Math.min(b.rise, t1);
    if (e > s) out.push([s, e]);
  }
  return out;
}
