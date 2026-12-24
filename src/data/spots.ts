/**
 * Kauai surf spots.
 * - lat/lon: the break itself (checked against OpenStreetMap + Esri satellite imagery).
 * - faces: compass direction the break opens toward (offshore wind blows from the opposite way).
 * - model: nearest valid PacIOOS SWAN Kauai grid cell ~0.8 km seaward of the break.
 * - tide: NOAA CO-OPS station. `tideHarmonic` stations give a smooth 6-minute curve;
 *   the others only give high/low times and the app interpolates between them.
 * - wind: NOAA station with a live anemometer, if one is close enough to be representative.
 */
export type Shore = 'North' | 'East' | 'South' | 'West';

export interface Spot {
  id: string;
  name: string;
  shore: Shore;
  lat: number;
  lon: number;
  faces: number;
  model: [number, number];
  tide: { id: string; name: string; harmonic: boolean };
  wind?: { id: string; name: string };
  /** Size multiplier for spots that are known to run bigger/smaller than the model point. */
  factor?: number;
  blurb: string;
  /** Live camera. Only add one after checking a live frame really shows this break (see RESEARCH.md). */
  cam?: Cam;
}

export interface Cam {
  name: string;
  /** YouTube live video id, played inside the app. */
  youtube: string;
  /** The camera owner's page: fallback if the video id changes or the player is blocked. */
  url: string;
  /** What you can see, and where the break is in the picture. */
  view: string;
}

const HANALEI = { id: '1611683', name: 'Hanalei Bay', harmonic: false };
const NAWILIWILI = { id: '1611400', name: 'Nawiliwili', harmonic: true };
const PORT_ALLEN = { id: '1611347', name: 'Port Allen', harmonic: true };
const NAWILIWILI_WIND = { id: '1611400', name: 'Nawiliwili Harbor' };

export const SPOTS: Spot[] = [
  // North Shore
  { id: 'hanalei-bowl', name: 'Hanalei Bay (The Bowl)', shore: 'North', lat: 22.2181, lon: -159.5014, faces: 330, model: [22.225, -159.505], tide: HANALEI,
    blurb: 'Long right-hand point/reef at the east end of Hanalei Bay. Handles real size.' },
  { id: 'pine-trees', name: 'Pine Trees', shore: 'North', lat: 22.2055, lon: -159.504, faces: 0, model: [22.215, -159.505], tide: HANALEI, factor: 0.8,
    blurb: 'Beach/reef peaks inside Hanalei Bay. Smaller and friendlier than the Bowl.' },
  { id: 'waikoko', name: 'Waikoko', shore: 'North', lat: 22.2112, lon: -159.5153, faces: 30, model: [22.215, -159.51], tide: HANALEI,
    blurb: 'Left-hand reef on the west side of Hanalei Bay.' },
  { id: 'hideaways', name: 'Hideaways', shore: 'North', lat: 22.2245, lon: -159.496, faces: 330, model: [22.23, -159.5], tide: HANALEI,
    blurb: 'Reef break below the Princeville cliffs. Short, hollow, shallow.' },
  { id: 'tunnels', name: 'Tunnels (Makua)', shore: 'North', lat: 22.2286, lon: -159.563, faces: 0, model: [22.235, -159.565], tide: HANALEI,
    blurb: 'Outer reef at Haena. Needs a solid north swell and light winds.' },
  { id: 'kalihiwai', name: 'Kalihiwai', shore: 'North', lat: 22.22, lon: -159.4285, faces: 0, model: [22.225, -159.43], tide: HANALEI,
    blurb: 'Right point at the mouth of Kalihiwai Bay. Comes alive on big N swells.' },
  // East Side
  { id: 'kealia', name: 'Kealia', shore: 'East', lat: 22.1, lon: -159.3035, faces: 80, model: [22.1, -159.295], tide: NAWILIWILI, wind: NAWILIWILI_WIND,
    blurb: 'Exposed beach break that picks up trade windswell and NE swell.' },
  { id: 'wailua', name: 'Wailua', shore: 'East', lat: 22.0475, lon: -159.3335, faces: 90, model: [22.05, -159.325], tide: NAWILIWILI, wind: NAWILIWILI_WIND,
    blurb: 'River-mouth sandbars and reef near Wailua Beach.' },
  { id: 'kalapaki', name: 'Kalapaki', shore: 'East', lat: 21.959, lon: -159.3495, faces: 140, model: [21.955, -159.345], tide: NAWILIWILI, wind: NAWILIWILI_WIND, factor: 0.7,
    blurb: 'Sheltered bay in Nawiliwili harbor. Small, mellow, good for learning.',
    cam: { name: 'Royal Sonesta Kauai', youtube: 'YAJx8kQfpDo', url: 'https://www.ozolio.com/explore/IDWX000000A6',
      view: 'Looks over Kalapaki Bay from the resort. The camera moves, so it may show the whole bay or zoom in on part of it.' } },
  // South Shore
  { id: 'pks', name: "PK's", shore: 'South', lat: 21.8801, lon: -159.4765, faces: 180, model: [21.87, -159.475], tide: PORT_ALLEN,
    blurb: 'Right-hand reef off Prince Kuhio Park. The classic Poipu summer wave.',
    cam: { name: 'Lawai Beach Resort', youtube: 'wTLnC0o0UJ0', url: 'https://www.youtube.com/channel/UCdz7UmkCvw3GlZTxHRR6Pyw/live',
      view: "Wide view across Lawai Road to the reef. PK's breaks left of center, just right of the Beach House point." } },
  { id: 'brenneckes', name: "Brennecke's", shore: 'South', lat: 21.8728, lon: -159.4513, faces: 180, model: [21.865, -159.45], tide: PORT_ALLEN, factor: 0.8,
    blurb: 'Shorebreak next to Poipu Beach Park. Bodyboard and bodysurf spot.' },
  { id: 'shipwrecks', name: 'Shipwrecks', shore: 'South', lat: 21.8718, lon: -159.4385, faces: 170, model: [21.865, -159.435], tide: PORT_ALLEN,
    blurb: 'Keoneloa Bay. Sandy peaks that also catch east windswell wrap.' },
  // West Side
  { id: 'pakalas', name: 'Pakalas (Infinities)', shore: 'West', lat: 21.9405, lon: -159.6575, faces: 220, model: [21.935, -159.66], tide: PORT_ALLEN,
    blurb: 'Long left reef near Waimea town. Best on south/southwest swells.' },
  { id: 'kekaha', name: 'Kekaha', shore: 'West', lat: 21.9715, lon: -159.733, faces: 225, model: [21.965, -159.74], tide: PORT_ALLEN,
    blurb: 'Open west-side beach break along Kekaha.' },
  { id: 'polihale', name: 'Polihale', shore: 'West', lat: 22.087, lon: -159.759, faces: 280, model: [22.09, -159.765], tide: PORT_ALLEN,
    blurb: 'Remote, powerful beach break at the end of the road. Strong currents.' },
];

export const SHORES: Shore[] = ['North', 'East', 'South', 'West'];

/** Esri World Imagery snapshot centered on the break. */
export function satelliteUrl(s: Spot, sizePx = 480, spanDeg = 0.008): string {
  const h = spanDeg / 2;
  const hLon = h / Math.cos((s.lat * Math.PI) / 180); // keep the image square on the ground
  const bbox = [s.lon - hLon, s.lat - h, s.lon + hLon, s.lat + h].map((v) => v.toFixed(5)).join(',');
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=4326&imageSR=3857&size=${sizePx},${sizePx}&format=jpg&f=image`;
}

/** Wide (2:1) satellite banner for the spot page, same ground scale as the square thumbnail. */
export function satelliteWideUrl(s: Spot, wPx = 960, hPx = 480, spanLatDeg = 0.006): string {
  const h = spanLatDeg / 2;
  const hLon = (h * (wPx / hPx)) / Math.cos((s.lat * Math.PI) / 180);
  const bbox = [s.lon - hLon, s.lat - h, s.lon + hLon, s.lat + h].map((v) => v.toFixed(5)).join(',');
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=4326&imageSR=3857&size=${wPx},${hPx}&format=jpg&f=image`;
}
