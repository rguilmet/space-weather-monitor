# Plan 6: Keyless Weather Radar & GOES Cloud Satellite Card

**Status:** Complete & Archived (`v8.21.0` -- Waves A & B Shipped)  
**Target Release:** `v8.18.2` (Wave A Core Card + Esri Dark Gray + Z7 Cap) -> `v8.21.0` (Wave B Animated GOES IR Loops + METAR Station Pins)  
**Parent Index:** [`../README.md`](../README.md) | **Archive Index:** [`README.md`](README.md) | **Related Plan:** [`plan_5_ecowitt_pws_integration.md`](plan_5_ecowitt_pws_integration.md) (complete)  
**Architectural Guardrails:** [`../../AGENTS.md`](../../AGENTS.md) | [`../../.agents/hyper-context-anchor.md`](../../.agents/hyper-context-anchor.md)

---

## 1. Objective

Add a keyless, privacy-first **Weather Radar & GOES Cloud Satellite** card (`card-radar-sat`, category `'local-weather'`) so aurora chasers can visually inspect approaching precipitation bands and 24/7 infrared cloud breaks directly inside SWM -- using zero paid API keys and zero external mapping library bloat.

---

## 2. Empirically Verified Public Data Sources (`2026-12-06`)

All endpoints below were probed live on `2026-12-06` with `Origin: https://rguilmet.github.io`, returning **`HTTP 200`** and open **`Access-Control-Allow-Origin: *`** with zero API keys:

| Layer | Endpoint / Pattern | Refresh / Frames | Notes |
| :--- | :--- | :--- | :--- |
| **Dark Basemap & Borders (Global)** | **Esri ArcGIS Dark Gray Canvas + Boundaries Overlay:** `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}` + `Reference/World_Boundaries_and_Places` | Static dark PNG/JPEG | High-contrast night-vision dark coastlines, state lines, and city labels with zero watermarks and zero API keys *(replaced CartoDB in `v8.18.1` after CartoDB added an `API KEY REQUIRED` watermark on browser referrers)*. |
| **Animated Radar (Primary Global)** | **RainViewer Public Maps API:** `https://api.rainviewer.com/public/weather-maps.json` + `{host}{path}/256/{z}/{x}/{y}/2/1_1.png` | `13` past frames (~2 hours at 10m steps) | Note: RainViewer free `satellite.infrared` currently returns `0` frames, so satellite uses NOAA/IEM directly. |
| **High-Res US Radar (Secondary / Fallback)** | **IEM NEXRAD Composite:** `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png` (`-m05m`..`-m50m`) | 5 min composites (CONUS) | Reliable US base reflectivity tile backup if RainViewer rate-limits or drops a frame. |
| **Live Cloud Satellite (Slippy Map Overlay)** | **IEM GOES-East & GOES-West:** `goes-east-ir-4km-900913` / `goes-west-ir-4km-900913` / `goes-east-vis-1km-900913` (`/{z}/{x}/{y}.png`) | ~5-10 min (North America, 24/7 Band 13 IR) | Aligns pixel-for-pixel on the same Web Mercator grid as Radar so users can overlay **Radar + Cloud IR** together! Auto-picks East (`lon >= -105`) vs West (`lon < -105`). |
| **GOES-19 / GOES-18 Sector Quick-View** | **NOAA STAR CDN:** `https://cdn.star.nesdis.noaa.gov/GOES{19\|18}/ABI/SECTOR/{sector}/{GEOCOLOR\|13}/600x600.jpg` | 5 min (`Last-Modified` verified < 1 min old; ~205-265 KB) | Auto-maps observer `lat`/`lon` to regional sector (e.g., `ne`, `can`, `umv`, `nr`, `pnw`, `psw`, `se`, `sp`, `conus`); optional **Load Animated Loop** button loads the `.gif` (`5-8 MB`) only on explicit click so mobile bandwidth is never wasted. |

---

## 3. Card Width Choice -- Option 1 Confirmed (`v8.18.0`)

| Width Option | Dashboard Placement (`card-registry.js`) | Pros & Tradeoffs |
| :--- | :--- | :--- |
| **Option 1 (Recommended): Half-Width + Expand Toggle** | `section: 'astro'` (`lg:grid-cols-2`, 2 per row) with a one-click **`Expand [Expand]` (`lg:col-span-2`)** header button persisted in `safeStorage`. | Sits side-by-side right next to **Viewing Conditions (Local Sky)**; matches `Sun`, `Moon`, `Viewing Conditions`, and `Sky Watch` card geometry (`~600-720 px` desktop, `100%` mobile); pairs into **3 balanced rows** once Plan 5 `card-pws-outdoor` lands (`Sun`\|`Moon`, `Viewing`\|`Radar & Sat`, `Sky Watch`\|`PWS Outdoor`). |
| **Option 2: Always Full-Width Banner** | `section: 'panorama'` (`w-full`, 1 per row alongside `Sky Panorama`). | Gives a permanent side-by-side split (Slippy Radar+IR Map left + NOAA GOES-19/18 Sector GeoColor/IR right), at the cost of extra vertical scroll even when collapsed or unused. |

---

## 4. Architecture (Symmetric MVC, Zero New Dependencies)

### A. Pure Data & Tile Math Model (`src/models/swm-model-radar.js`, `< 350` LOC)
- **Web Mercator Tile Viewport Math:** `latLonToTileViewport(lat, lon, zoom, gridSize = 3)` converts `store.state.location` into `(tx, ty)` center tile + `3x3` tile coordinates (`768x768` logical map cropped seamlessly to fit card) + exact `(pctX, pctY)` pixel-accurate site crosshair position -- zero Leaflet/Mapbox runtime dependency.
- **GOES Sector Resolver:** `selectGoesSector(lat, lon)` picks satellite (`GOES19` East vs `GOES18` West) and closest regional sector (`ne`, `se`, `umv`, `nr`, `sp`, `pnw`, `psw`, `can`, or `conus` fallback).
- **RainViewer Manifest Fetch (`SWMRadarModel.updateData()`):** Polls `https://api.rainviewer.com/public/weather-maps.json` via `fetchWithTimeout()` every `10 m` (`CONFIG.REFRESH_RATES.RADAR_SAT = 600000`), parsing valid `radar.past` timestamps/paths and handling failures cleanly (`isStale` without breaking the UI; IEM NEXRAD/GOES + CartoDB work even if RainViewer JSON fails).

### B. Interactive Flight Deck View (`src/views/swm-view-radar.js`, `< 450` LOC)
- **Controls (Zero Inline Handlers -- `addEventListener` only):**
  - Layer mode tabs: **`Radar`** | **`GOES IR`** | **`Radar + IR`** | **`GOES Sector`**.
  - Zoom steps: **`Wide (z=5)`** | **`Regional (z=6)`** | **`Local (z=7)`** (or `-` / `+` clamp `z=4..7` to stay within RainViewer free-tier tile zoom).
  - Playback bar (Radar & Radar+IR): **`Play / Pause`** button (`450 ms` frame step, automatically pauses on `document.hidden` and stops in TEST/SIM mode), frame timestamp label (TZ-aware via `store.state.timezone`), and layer **Opacity** toggle/slider (`65%` default).
  - **`Expand [Expand]` Width Toggle** (if Option 1 chosen), persisted in `safeStorage` (`swm_radar_prefs_v1`).
- **Site Marker & Telemetry Strip:** Pulsing cyan crosshair (`YOUR SITE`) accurately positioned via Web Mercator math, plus compact source/timestamp/status footer (`#ts-radar-sat`) gated on `ok` (`F-5` compliant).
- **TEST / SIM Mode Symmetry:** Displays a clear `"LIVE RADAR / SATELLITE PAUSED IN SIM MODE"` overlay badge rather than overlaying current weather onto historical storm simulations.

### C. Registry, CSP & Service Worker Updates
- **`src/core/card-registry.js` & `index.html`:** Add `radar-sat` card container (`category: 'local-weather'`, enabled by default in `aurora-chase` and `local-sky` presets).
- **`index.html` CSP:**
  - `connect-src`: add `https://api.rainviewer.com`.
  - `img-src`: add `https://server.arcgisonline.com https://tilecache.rainviewer.com https://mesonet.agron.iastate.edu https://cdn.star.nesdis.noaa.gov`.
- **`public/sw.js`:** Add `'api.rainviewer.com'` to `API_HOSTS` (with short timeout/network-first behavior), and intentionally keep external map/tile CDN images network-only pass-through so Cache Storage is never flooded with hundreds of expiring tiles.
- **`src/config/swm-config.js`:** Add `RADAR_CONFIG`, `CONFIG.REFRESH_RATES.RADAR_SAT = 600000`, and register `radar-model` + `radar-view` in `MODULE_MANIFEST`.

---

## 5. Phased Execution & Verification Gates

### Wave A -- Core Weather Radar & GOES Satellite Card (`v8.18.0` -- Complete)
1. Implement `src/models/swm-model-radar.js`, `src/views/swm-view-radar.js`, `card-radar-sat` DOM container, `card-registry.js` entry, `main.js` poller/dirty-flag (`'radar'`), and `index.html` CSP updates.
2. **Automated Verification Gate (`tests/plan6-radar-sat.test.js`):**
   - Web Mercator tile coordinate & sub-tile crosshair percentage accuracy tests across US/global coords + antimeridian/clamp guards.
   - GOES-19/18 sector resolver tests (Northeast US, Pacific Northwest, non-US fallback).
   - RainViewer manifest fixture parsing (`tests/fixtures/rainviewer_sample.json`), error/staleness fallback, CSP & `MODULE_MANIFEST` assertions, `Radar` / `GOES IR` / `Radar + IR` / `GOES Sector` rendering, TEST-mode suppression, and `escapeHtml` safety.
   - Run `npm run verify`: `0` ESLint errors/warnings, all tests passing, Vite production build clean, `check_secrets.py` & `verify_docs.py` passing.
3. Live visual smoke verification against live CartoDB, RainViewer, IEM GOES IR, and NOAA STAR GOES-19 endpoints.

### Wave B -- Animated GOES IR Loops & Click-to-Inspect METAR Pins (`v8.21.0` -- Complete)
- Added keyless multi-frame **UW-Madison SSEC RealEarth** GOES-19/18 Band 13 IR tile loops (`G19-ABI-CONUS-BAND13` / `G18-ABI-CONUS-BAND13`, 12 frames at ~10-min intervals across ~2 hours) animating both standalone **`GOES IR`** playback and synchronized **`Radar + IR`** playback, with automatic static IEM GOES IR fallback.
- Added pixel-accurate Web Mercator airport **METAR station pins** (`src/views/swm-view-radar-metar.js`, up to 3 nearby US NWS/METAR stations) with color-coded sky badges, a persisted **`METAR`** toggle pill, and click-to-inspect popovers (station ID/name, distance, sky/ceiling, temperature, visibility, present weather, and age).
