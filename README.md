# Kauai Surf

Surf, wind and tides for every major break on Kauai, on your phone or computer.

- **Spot list**: each break shows a satellite photo, the estimated surf size right now, the wind, and whether it's offshore or onshore.
- **Spot page**: current surf and wind, plus three graphs you drag your finger across (or use arrow keys on): **tide** and **wind** for the next 3 days, and **surf** for the next 7 days.
- The official NWS Honolulu surf forecast for each shore, nearby buoys, and the forecaster's discussion.

## Get the app

| Device | How |
|---|---|
| **Android** | Download **`KauaiSurf.apk`** from the [latest release](../../releases/latest) on your phone and open it. Android will ask you to allow installs from your browser the first time. New versions install over the old one. |
| **iPhone / iPad** | Open the [web app](https://klopez30-hash.github.io/kauai-surf/) in Safari, tap **Share → Add to Home Screen**. (Apple doesn't allow installing apps directly from GitHub.) |
| **Computer** | Open the [web app](https://klopez30-hash.github.io/kauai-surf/) in any browser. |

The Android app also shows the NW Hawaii offshore buoy. That NOAA feed can't be read by web pages, so it's missing from the web version.

## Where the numbers come from

All sources are free and need no API key.

| What | Source |
|---|---|
| Wave forecast | [PacIOOS SWAN Kauai](https://www.pacioos.hawaii.edu/waves/model-kauai/) nearshore model (~500 m, ~6 days), then NOAA GFS-Wave via [Open-Meteo](https://open-meteo.com) for day 7 |
| Surf size | Breaking-wave estimate (Komar & Gaughan 1973), adjusted for swell period and angle. Tuned against NWS Kauai forecasts; see `RESEARCH.md` |
| Wind | NOAA anemometer at Nawiliwili (east side), otherwise the PacIOOS WRF Hawaii model (~6 km), then Open-Meteo |
| Tides | NOAA CO-OPS predictions (Hanalei, Nawiliwili, Port Allen) |
| Buoys | CDIP / Scripps and NOAA NDBC |
| Official forecast | NWS Honolulu Surf Zone Forecast (api.weather.gov) |
| Satellite images | Esri World Imagery (Esri, Maxar, Earthstar Geographics) |

Surf sizes are model estimates of wave **face** height. Always look at the water yourself before paddling out.

## Development

```bash
npm install
npm run dev          # local web app at http://localhost:5173
npm test             # unit tests (surf formula, NWS parser, tides, time zone)
npm run test:live    # calls every real data source and checks the results
npm run build        # production web build in dist/
```

Code layout:

- `src/data/spots.ts`: spot list. Each entry has coordinates, the direction the break faces, its wave-model point, and its tide and wind stations.
- `src/api/`: one file per data source.
- `src/lib/surf.ts`: surf-height and wind-quality math.
- `src/components/ScrubChart.tsx`: the drag/keyboard graph.

### Android builds

Every push to `main` runs `.github/workflows/android.yml`. It builds a signed APK and publishes it as a GitHub Release. The signing key lives in three repository secrets:

- `ANDROID_KEYSTORE_B64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`

Keep a backup of the original key file. Without the same key, phones must uninstall the app before installing a new build.

To build the APK locally, install Android Studio and run `npm run android:sync`. Then open the `android/` folder in Android Studio.

### Adding a spot

Add an entry to `src/data/spots.ts`. The `model` point must be a water cell in the PacIOOS SWAN grid, about 1 km seaward of the break. `RESEARCH.md` describes how to check one.
