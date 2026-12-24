# Hawaii Surf Tracker: Data Source Research

Three rounds of research, checked live on 2026-12-21. Every endpoint below returned real data during testing.

## Round 3 (Kauai focus): corrections and new findings

1. **Several buoys I called "live" are stale.** CDIP serves files for them, but the last readings are old:

   | Buoy | Last reading |
   |---|---|
   | Pauwela 187 | 69 days old |
   | Kaneohe WETS 225 | 160 days old |
   | Hilo 188 | 9 days old |
   | Hanalei 202 | No file at all. NDBC 51208 says "No Recent Reports" |

   Truly live on 12/21: Waimea 106/51201, Mokapu 098/51202, Pearl Harbor 233/51211, Barbers Pt 238/51212, plus the offshore NDBC buoys.

   **The app checks each reading's timestamp** and marks anything older than 3 hours as stale.

2. **Kauai has no live nearshore buoy.** The app uses the SWAN model for "now" and shows these buoys for context:
   - NW Hawaii offshore 51101, which sees north swells about 8–12 hours before Kauai
   - Waimea Bay, Oahu, which sees them about 2–3 hours after Kauai

3. **CDIP can stand in for NDBC on nearshore buoys.** CDIP allows browser access (CORS) and has the same data, via OPeNDAP ASCII:
   - Read `.dds` for the array length.
   - Then request `.ascii?waveTime[n-1:n-1],waveHs[..],waveTp[..],waveDp[..]`.
   - Encode the brackets as %5B/%5D.

   **Offshore buoys (51101/51001) exist only in NDBC**, and their mirrors (NOAA CoastWatch ERDDAP) also block browser access. The Android build reads them natively (CapacitorHttp). The web build can't.

4. **Kauai wind observations.**
   - Only the Nawiliwili tide station (1611400) has a working anemometer.
   - Port Allen, Hanalei and Waimea-Kauai have no wind product.
   - Lihue airport (PHLI) returned wind in only 2 of its last 12 reports, and Barking Sands (PHBK) in 0 of 12.
   - Everything except the East Side uses the PacIOOS `wrf_hi` model.

5. **Tide stations for Kauai.**
   - Nawiliwili and Port Allen give full 6/15-minute curves.
   - Hanalei and Waimea give only highs and lows.
   - The app's cosine interpolation for Hanalei reproduced the NWS text product's times exactly (low −0.3 ft 5:36 PM, high 2.6 ft 1:52 AM).

6. **Picking the model point matters.**
   - The SWAN cell *nearest* a break can sit in shallow water where the model has already broken the waves (Sunset Beach's nearest cell: 1.1 m vs 3.0 m 1 km out).
   - Each spot uses a cell about 0.8 km seaward along the direction the break faces.
   - All 15 Kauai spots have valid cells.

7. **Spot coordinates** were checked against OpenStreetMap and Esri imagery. Three corrections:

   | Spot | Error |
   |---|---|
   | Pakalas | ~5 km too far west |
   | Pine Trees | ~750 m off, now on the Waioli beach shorebreak |
   | Waikoko | ~800 m off, now on the west-side reef |

8. **Surf-size formula.**
   - The Caldwell (UH/NWS) paper was unreachable: the ifremer PDF host returned 503, and the bioone page is JavaScript-only.
   - The app uses Komar & Gaughan (1973): Hb = 0.39·g^0.2·(T·H0²)^0.4.
   - It's multiplied by a period factor (0.7 at ≤8 s, rising to 1.0 at ≥12 s) and an angle factor √cos(swell angle vs. break facing).
   - On 12/21, all six Kauai test points (Hanalei, Tunnels, Kealia, Pakalas, PK's, Polihale) fell inside the NWS shore ranges.
   - The formula without corrections over-called PK's (5.4 ft vs NWS 1–3) and Polihale. Encoded as unit tests in `tests/core.test.ts`.
   - Caveat: one day of calibration. Worth re-checking against NWS over a few weeks.

9. **NWS Surf Zone Forecast via API.**
   - `api.weather.gov/products/types/SRF/locations/HFO` → latest id → `productText`. It's CORS-friendly.
   - The tgftp text mirror is **not** CORS-friendly.

10. **Shipping the mobile app from GitHub.**
    - **Android:** Capacitor 9 wraps the web app. GitHub Actions builds a signed APK (Java 21, SDK 37) and attaches it to a GitHub Release, which anyone can sideload.
      - The signing key must stay the same between builds, or updates won't install over each other. It's a PKCS12 key made with openssl and stored as a repo secret.
    - **iPhone:** Apple doesn't allow sideloading from GitHub without a paid developer account (TestFlight/App Store). iPhone users install the web version from GitHub Pages via "Add to Home Screen".


## Live cameras (checked 2026-12-22, about 8:30 am HST)

A camera goes in the app only if a live frame, compared with satellite imagery, shows the break itself.

| Camera | Verdict |
|---|---|
| Lawai Beach Resort (YouTube) | **Used for PK's.** Live. Faces the reef just right of the Beach House |
| Royal Sonesta Kauai (Ozolio / YouTube) | **Used for Kalapaki.** Live. Moves between views of the bay; surfers visible |
| Hanalei Bay Resort (HDOnTap) | Offline. Last image is from 2026-10-29; HDOnTap staff blame hurricane damage. Also blocks embedding. Recheck later for The Bowl |
| Kuhio Shores (Angelcam) | Aimed at PK's, but stuck on "Connecting to camera" |
| Brennecke's Beach Broiler (Angelcam) | Live, but faces the Poipu Beach sandbar, not Brennecke's Beach. Embedding only allowed on their site |
| Sheraton Kauai (Ozolio) | Live, but shows Kiahuna Beach. None of our breaks are identifiable |
| Poipu Beach (EarthCam) | Not live: played an archived clip from 2021 |
| Hanalei Colony Resort (Ozolio) | About 2 km from Tunnels, around the point |
| Holly's Kauai Condo, Princeville (ipcamlive) | Live, but open ocean below a cliff. Not confirmed as Hideaways |
| Poipu Bay Golf Course (YouTube) | Golf course only |

No camera found for Pine Trees, Waikoko, Kalihiwai, Kealia, Wailua, Shipwrecks, Pakalas, Kekaha or Polihale.
PK's pin was corrected on 2026-12-23 from 21.8735, -159.4575 (off Poipu Beach) to 21.8801, -159.4765 (the reef right of the Beach House), with wave-model cell 21.87, -159.475.

Surfline's site blocks automated checks, so its cameras were not verified.

## Bottom line

**No API key is needed for any of the data.** Everything comes from free government or university sources. The one optional key is a free Esri key for satellite imagery in production.

| Need | Best source | Backup / fill-in | Key? | Callable from browser? |
|---|---|---|---|---|
| Live wave readings | NOAA NDBC buoys | CDIP (Scripps) for buoys NDBC isn't relaying | None | NDBC: **no**, needs a server proxy. CDIP: yes |
| Surf size by shore (expert) | **NWS Honolulu Surf Zone Forecast**: face heights for each island and shore, written by forecasters | — | None | yes (api.weather.gov) |
| Nearshore wave forecast | **PacIOOS SWAN models** (~500 m grid; Oahu, Maui, Kauai, Big Island; about 6 days) | Open-Meteo Marine (7+ days, global) | None | yes |
| Current wind (measured) | **NOAA tide-station anemometers** (CO-OPS) | NWS airport stations (unreliable, see below) | None | yes |
| Wind forecast graph | **PacIOOS WRF Hawaii** (~6 km, hourly, about 4.5 days) | Open-Meteo for days 5–7 | None | yes |
| Tide graph | NOAA CO-OPS predictions | — | None | yes |
| Satellite image | Esri World Imagery | Mapbox Satellite (key required) | Optional free key | yes |

---

## Round 2 findings

### 1. NWS Honolulu Surf Zone Forecast: the best "how big is it" source
- Raw text: `https://tgftp.nws.noaa.gov/data/raw/fz/fzhw52.phfo.srf.hfo.txt`. It is also available as product type `SRF` from office `HFO` on api.weather.gov.
- Issued about twice a day. It covers **Kauai, Oahu, Maui and the Big Island**, with separate ranges for **north, west, south and east facing shores**, AM and PM, for today and tomorrow. Heights are **face heights in feet**.
- Each zone also includes wind text, tide times, sunrise and sunset, plus a written discussion. For example, today's says: "Large, long period NW swell builds Tuesday, peaks Wed–Thu at advisory levels…"
- **Use:** show it as an "Official forecast" badge on each spot. It's also what we'll use to calibrate our own surf-size estimate (section 3).

### 2. PacIOOS nearshore wave models (much better than global models)
ERDDAP server: `https://pae-paha.pacioos.hawaii.edu/erddap/griddap/{dataset}.csv?...`

| Dataset | Covers | Lat | Lon (0–360°) |
|---|---|---|---|
| `swan_oahu` | Oahu | 21.2–21.75 | 201.65–202.4 |
| `swan_kauai` | Kauai | 21.7–22.35 | 199.65–200.8 |
| `swan_maui` | Maui, Lanai, Molokai | 20.4–21.3 | 202.6–204.1 |
| `swan_bigi` | Big Island | 18.85–20.35 | 203.8–205.3 |
| `ww3_hawaii` | All islands, ~5 km (wind waves + swell split) | 18–23 | 199–206 |

- Variables: `shgt` (significant height, m), `pper` (peak period, s), `pdir` (peak direction), `mper`, `mdir`. Hourly, updated daily around 1:30 PM HST.
- Example query (Pipeline):
  `swan_oahu.csv?shgt[(2026-12-22T00:00:00Z):1:(last)][0][(21.67)][(201.95)]`
  - Note the **0–360° longitude**: -158.05 becomes 201.95.
  - Note the depth index `[0]`.
- Today's Pipeline output: 5 ft on 12/22, rising to 11–13 ft by 12/24–27. That lines up with the NWS warning-level swell call.
- Grid points next to the reef can be land-masked. Pick a point a few hundred meters offshore of each break.
- PacIOOS asks for attribution and notes it's research data.

### 3. Turning open-ocean numbers into surf size
- Head-to-head at the Waimea buoy (51201), same hours:
  - Buoy: **2.1–2.3 m @ 13 s**
  - Open-Meteo `best_match`: 2.2 m @ **8.9 s** (height right, period badly wrong)
  - `ncep_gfswave016`: 1.7 m @ 11–11.6 s (period closest)
  - `ecmwf_wam025`: 2.9 m @ 8.3 s
  - `ncep_gfswave025`: returned **0.0** (the point is land-masked)
- Period matters a lot. A 13 s swell breaks far bigger than an 8 s swell of the same height. **If Open-Meteo is used, request `models=ncep_gfswave016` explicitly**, not the default.
- The standard Hawaii method (Caldwell, Univ. of Hawaii / NWS) fits buoy Hs and period to observed **face height** (H1/10). The paper's PDF was unreachable (server 503), so the exact coefficients aren't confirmed.
- **Plan instead:** face height ≈ Hs × factor(period) × spot factor.
  - factor(period) is about 1.0 at 8 s, 1.4 at 12 s, 1.8 at 16 s and above. It gets tuned so our numbers match the NWS shore forecasts.
  - Spot factor examples: outer reefs and Pipeline > 1, Waimea Bay ≈ 0.7 of outer reefs (per UHSLC).
  - Swell from the wrong direction for a break (e.g., a north swell at a south-shore spot) is set to roughly zero.
- Facts from UHSLC useful for the UI:
  - The Hawaiian scale is about half the face height. Show face feet by default and offer a Hawaiian-scale toggle.
  - Waves break at a depth of about 1.25× their height.
  - Big sets arrive every 9 ± 6 min (H1/10), so the number is a typical set, not every wave.

### 4. Wind: measured vs. forecast
- **NOAA tide-station anemometers work well.** Every 6 min, reported in knots. All of these returned data:

  | Station | ID | Area |
  |---|---|---|
  | Honolulu | 1612340 | South Shore Oahu |
  | Mokuoloe | 1612480 | Windward Oahu |
  | Kahului | 1615680 | Maui North Shore |
  | Nawiliwili | 1611400 | East Kauai |
  | Hilo | 1617760 | East Big Island |
  | Kawaihae | 1617433 | Kona / Kohala |

  `datagetter?product=wind&station=ID&date=latest&units=english&time_zone=lst_ldt&format=json`
- **NWS airport stations are unreliable.** Many "latest" readings came back null (PHOG, PHLI, PHTO, PHHI, PHMK). Use them only as a fallback.
- **No measured wind on the North Shore of Oahu or Kauai.** Use model wind there: PacIOOS `wrf_hi`, ~6 km, hourly, about 4.5 days out.
  - Example query: `wrf_hi.csv?Uwind[(t1):1:(t2)][(21.67)][(-158.05)],Vwind[...]`
  - Its longitude is **-180…180** (unlike SWAN) and there's **no depth index**.
  - It returns U/V in m/s. Convert to speed and direction: speed = √(U²+V²), from-direction = (270 − atan2(V,U)·180/π) mod 360.
  - Today's North Shore value is about 16 mph from the east (trades), which is a plausible reading.
- Days 5–7 of wind come from Open-Meteo.
- Offshore/onshore label: compare the wind's from-direction to each spot's facing direction (stored per spot).

### 5. Tides: watch out for small stations
- **Smooth 6-minute curves (`interval=6`) only work at "harmonic" stations:**

  | Station | ID |
  |---|---|
  | Honolulu | 1612340 |
  | Ford Island | 1612401 |
  | Mokuoloe | 1612480 |
  | Nawiliwili | 1611400 |
  | Port Allen | 1611347 |
  | Kahului | 1615680 |
  | Hilo | 1617760 |
  | Kawaihae | 1617433 |

- Small stations nearer the breaks only return **high/low times** (`interval=hilo`):
  - Haleiwa 1612668
  - Hanalei 1611683
  - Waianae 1612482
  - Waimanalo 1612376
  - Makena 1615202
  - Kailua-Kona 1617846

  For these, the app draws a smooth cosine curve between highs and lows. That's the standard method, and it's accurate enough for a scrub graph.

### 6. CORS (calling sources directly from the browser)
- **Allowed:** CDIP, Open-Meteo, NOAA tides, PacIOOS ERDDAP, api.weather.gov, Esri tiles.
- **Not allowed:** NDBC. The app needs a small server route to fetch NDBC, which it should have anyway for caching.
- api.weather.gov asks for a `User-Agent` header identifying the app.

### 7. Satellite imagery terms
- The key-free Esri URL works today. Esri's terms require attribution, and they can change or discontinue free services at any time.
- Commercial use without a key is unclear.
- **Recommendation:** a free ArcGIS Location Platform key (2M tiles/month free) once the app goes public. For personal use, key-free with "Esri, Maxar, Earthstar Geographics" attribution is fine.
- Satellite thumbnails can be cached and served as images so the spot list doesn't make dozens of tile requests.

---

## Proposed spot list (data mapping)

Coordinates are approximate and will be fine-tuned on the satellite view.

"Faces" is the direction the break opens toward. Offshore wind blows from the opposite direction.

| Spot | Island / Shore | Lat, Lon | Faces | Buoy | Wave model | Tide stn | Wind obs |
|---|---|---|---|---|---|---|---|
| Haleiwa | Oahu N | 21.596, -158.108 | 315° | 51201 | swan_oahu | 1612668 | model |
| Laniakea | Oahu N | 21.619, -158.086 | 320° | 51201 | swan_oahu | 1612668 | model |
| Waimea Bay | Oahu N | 21.642, -158.066 | 330° | 51201 | swan_oahu | 1612668 | model |
| Pipeline / Backdoor | Oahu N | 21.665, -158.053 | 330° | 51201 | swan_oahu | 1612668 | model |
| Rocky Point | Oahu N | 21.670, -158.048 | 330° | 51201 | swan_oahu | 1612668 | model |
| Sunset Beach | Oahu N | 21.679, -158.041 | 320° | 51201 | swan_oahu | 1612668 | model |
| Velzyland | Oahu N | 21.686, -158.035 | 330° | 51201 | swan_oahu | 1612668 | model |
| Makaha | Oahu W | 21.476, -158.223 | 270° | 51212 | swan_oahu | 1612482 | model |
| Ala Moana Bowls | Oahu S | 21.288, -157.851 | 190° | 51211 | swan_oahu | 1612340 | 1612340 |
| Kewalos | Oahu S | 21.292, -157.858 | 190° | 51211 | swan_oahu | 1612340 | 1612340 |
| Kaisers | Oahu S | 21.283, -157.842 | 190° | 51211 | swan_oahu | 1612340 | 1612340 |
| Queens / Canoes | Oahu S | 21.275, -157.828 | 200° | 51211 | swan_oahu | 1612340 | 1612340 |
| Diamond Head | Oahu S | 21.256, -157.807 | 180° | 51211 | swan_oahu | 1612340 | 1612340 |
| Sandy Beach | Oahu SE | 21.286, -157.672 | 150° | 51202 | swan_oahu | 1612376 | model |
| Makapuu | Oahu E | 21.311, -157.660 | 90° | 51202 | swan_oahu | 1612376 | 1612480 |
| Hanalei Bay | Kauai N | 22.217, -159.505 | 0° | model (51208 offline) | swan_kauai | 1611683 | model |
| Tunnels | Kauai N | 22.225, -159.565 | 0° | model | swan_kauai | 1611683 | model |
| Kealia | Kauai E | 22.099, -159.304 | 80° | model | swan_kauai | 1611400 | 1611400 |
| Poipu / PK's | Kauai S | 21.874, -159.451 | 180° | model | swan_kauai | 1611347 | model |
| Pakalas | Kauai SW | 21.956, -159.704 | 220° | model | swan_kauai | 1611347 | model |
| Hookipa | Maui N | 20.936, -156.357 | 0° | 51205 (CDIP 187) | swan_maui | 1615680 | 1615680 |
| Jaws (Peahi) | Maui N | 20.944, -156.298 | 10° | 51205 (CDIP 187) | swan_maui | 1615680 | 1615680 |
| Honolua Bay | Maui NW | 21.014, -156.639 | 330° | 51205 (CDIP 187) | swan_maui | 1615680 | model |
| Lahaina Breakwall | Maui SW | 20.871, -156.679 | 220° | model | swan_maui | 1615202 | model |
| The Cove (Kihei) | Maui SW | 20.728, -156.449 | 240° | model | swan_maui | 1615202 | model |
| Honolii | Big Isl. E | 19.759, -155.091 | 60° | 51206 (CDIP 188) | swan_bigi | 1617760 | 1617760 |
| Banyans | Big Isl. W | 19.610, -155.981 | 270° | model | swan_bigi | 1617846 | 1617433 |
| Pine Trees | Big Isl. W | 19.695, -156.049 | 270° | model | swan_bigi | 1617846 | 1617433 |

---

## Live buoy reference (from round 1)

- NDBC: `https://www.ndbc.noaa.gov/data/realtime2/{ID}.txt` (summary) and `.spec` (swell/wind-wave split). Updated every 30 min, times UTC, heights in meters.
- CDIP: `https://thredds.cdip.ucsd.edu/thredds/dodsC/cdip/realtime/{CDIP}p1_rt.nc` (OPeNDAP).

| Buoy | NDBC | CDIP | Status 12/21 |
|---|---|---|---|
| Waimea Bay | 51201 | 106 | Live |
| Mokapu Pt | 51202 | 098 | Live |
| Kaneohe WETS | 51210 | 225 | CDIP only |
| Pearl Harbor | 51211 | 233 | Live |
| Barbers Pt | 51212 | 238 | Live |
| Pauwela, Maui | 51205 | 187 | CDIP only |
| Hilo | 51206 | 188 | CDIP live (NDBC stale) |
| Hanalei, Kauai | 51208 | 202 | **Offline** |
| Lanai SW | 51213 | 239 | **Offline** |
| NW Hawaii offshore | 51001 / 51101 | — | Live (swell early warning) |

## Suggested architecture

- **Next.js web app**, built mobile-first and responsive, installable on a phone as a PWA, hosted free on Vercel. One codebase covers phone and computer.
- **Server routes cache everything for 30–60 min:** NDBC proxy, SWAN/WRF point extraction, NWS SRF parsing. This keeps load on the free government services tiny.
- Pages:
  - **Spot list**, grouped by island and shore, each card showing a satellite thumbnail, current surf size, wind and an offshore/onshore indicator.
  - **Spot detail**:
    - current wave height (buoy, labeled as measured or model)
    - wind
    - NWS forecast range
    - scrubbable tide chart
    - scrubbable wind chart
    - 7-day wave forecast
- One shared scrub-chart component that responds to touch drag, mouse and arrow keys.
