/** Pure geometry for the island map: projection and pin de-overlapping (unit-tested). */
// Map extent (Kauai) in lon/lat; the Esri export is requested in Web Mercator so pins line up exactly.
export const LON0 = -159.83, LON1 = -159.26, LAT0 = 21.82, LAT1 = 22.285;
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
export const ASPECT = ((LON1 - LON0) * Math.PI) / 180 / (mercY(LAT1) - mercY(LAT0));
export const IMG_W = 1600;
export const IMG_H = Math.round(IMG_W / ASPECT);
export const MAP_URL = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${LON0},${LAT0},${LON1},${LAT1}&bboxSR=4326&imageSR=3857&size=${IMG_W},${IMG_H}&format=jpg&f=image`;

export const project = (lat: number, lon: number) => ({
  x: ((lon - LON0) / (LON1 - LON0)) * 100,
  y: ((mercY(LAT1) - mercY(lat)) / (mercY(LAT1) - mercY(LAT0))) * 100,
});

export type Placed<T> = T & { x: number; y: number; dx: number; dy: number; moved: boolean };

/**
 * Fan out pins that would overlap on screen at the current zoom, so every spot stays tappable.
 * Positions are in % of the (unscaled) map; overlap is measured in screen pixels.
 */
export function spread<T extends { x: number; y: number }>(pins: T[], mapW: number, zoom: number): Placed<T>[] {
  const mapH = mapW / ASPECT;
  const pxX = (mapW * zoom) / 100, pxY = (mapH * zoom) / 100; // screen px per 1% of map
  const MIN = 28; // px between pin centres
  const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot((ax - bx) * pxX, (ay - by) * pxY);
  // Start with every pin in its own group; merge groups whose laid-out pins collide, then lay out again.
  let groups: number[][] = pins.map((_, i) => [i]);
  let out: Placed<T>[] = [];
  for (let pass = 0; pass < 12; pass++) {
    out = pins.map((p) => ({ ...p, dx: p.x, dy: p.y, moved: false }));
    for (const g of groups) {
      if (g.length < 2) continue;
      const cx = g.reduce((a, i) => a + pins[i].x, 0) / g.length;
      const cy = g.reduce((a, i) => a + pins[i].y, 0) / g.length;
      const ang = (i: number) => Math.atan2((pins[i].y - cy) * pxY, (pins[i].x - cx) * pxX);
      // Keep each pin on its own side of the group so the fan still reads like the coastline.
      const order = [...g].sort((a, b) => ang(a) - ang(b));
      const r = Math.max(MIN * 0.75, MIN / (2 * Math.sin(Math.PI / g.length)) + 2);
      const a0 = ang(order[0]);
      order.forEach((i, k) => {
        const a = a0 + (k * 2 * Math.PI) / g.length;
        out[i].dx = cx + (r * Math.cos(a)) / pxX;
        out[i].dy = cy + (r * Math.sin(a)) / pxY;
        out[i].moved = true;
      });
    }
    let merged = false;
    outer: for (let a = 0; a < groups.length; a++)
      for (let b = a + 1; b < groups.length; b++)
        for (const i of groups[a])
          for (const j of groups[b])
            if (dist(out[i].dx, out[i].dy, out[j].dx, out[j].dy) < MIN) {
              groups[a] = [...groups[a], ...groups[b]];
              groups = groups.filter((_, k) => k !== b);
              merged = true;
              break outer;
            }
    if (!merged) break;
  }
  return out;
}
