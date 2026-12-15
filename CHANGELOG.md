# Changelog

All notable changes to **Space Weather Monitor (SWM)** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [8.21.2] - 2026-12-06

### Improved
- **Weather Radar & GOES Satellite Visual Polish (`src/views/swm-view-radar.js`, `src/views/swm-view-radar-metar.js`, `src/styles/main.css`):**
  - **Full-Height Map Viewport:** Converted `#radar-viewport` and its card content wrapper to flex-grow (`flex-1 min-h-[270px]`), eliminating the blank vertical gap below the playback bar when paired beside taller neighbor cards.
  - **METAR Anti-Collision & Leader Lines:** Added deterministic `layoutMetarPins()` placement that fans nearby airport pills outward away from the user's site crosshair `(0, 0)` and away from each other, renders exact-coordinate airport dots (`.radar-metar-dot`) connected by responsive SVG leader lines (`.radar-metar-leaders`), and raises `.radar-crosshair` to `z-index: 20` so the user's location dot is never obscured.
  - **Seamless Map Tiles & Crisp Borders:** Eliminated subpixel dark tile seams along state borders under fractional DPI scaling (`125%`/`150%`) by overlapping base tiles by `1px` (`.radar-base-tile`), matching the viewport backdrop (`#2b2c2e`), and raising reference boundary overlay opacity to `0.95`.

## [8.21.1] - 2026-12-06

### Improved
- **Mobile Portrait Sky Panorama Polish (`src/views/swm-view-sky.js`):**
  - Split the Sky Panorama controls into two clean non-wrapping groups (`Compass` + `Actions`) on narrow mobile viewports (`< sm`) so buttons no longer wrap raggedly across multiple lines.
  - Enabled horizontal touch swiping (`overflow-x-auto sm:overflow-hidden`, `min-w-[680px] sm:min-w-0`, and `touch-pan-x touch-pan-y` outside horizon-edit mode) so the panorama remains legible (~180 px tall) in phone portrait orientation while staying unchanged in landscape and desktop views.

## [8.21.0] - 2026-12-06

### Added
- **Plan 6 Wave B -- Animated GOES Band 13 IR Loops & Click-to-Inspect METAR Pins (`src/models/swm-model-radar.js`, `src/models/swm-model-nws.js`, `src/models/swm-model-weather.js`, `src/views/swm-view-radar.js`, `src/views/swm-view-radar-metar.js`, `src/main.js`, `index.html`):**
  - Added keyless multi-frame **UW-Madison SSEC RealEarth** GOES-19/18 Band 13 IR tile loops (`G19-ABI-CONUS-BAND13` / `G18-ABI-CONUS-BAND13`, 12 frames at ~10-min intervals across ~2 hours), enabling Play/Pause & timeline scrubbing in standalone **`GOES IR`** mode and time-synchronized cloud + precip playback in **`Radar + IR`** mode (with automatic static IEM GOES IR fallback).
  - Upgraded [`src/models/swm-model-nws.js`](src/models/swm-model-nws.js) to preserve station coordinates (`lat`, `lon`) and fetch up to 3 nearby US NWS/METAR stations in parallel (`observedStations`).
  - Added pixel-accurate Web Mercator airport **METAR station pins** (`src/views/swm-view-radar-metar.js`) on `#radar-viewport` with color-coded sky badges, a persisted **`METAR`** toggle pill (`swm_radar_prefs_v1.showMetar`), and click-to-inspect popovers (station ID/name, distance, sky/ceiling, temperature, visibility, present weather, and age).
  - Updated `index.html` CSP (`connect-src` & `img-src` for `https://realearth.ssec.wisc.edu`), registered `radar-metar-view` in `MODULE_MANIFEST` (`41` entries), added sanitized fixture `tests/fixtures/realearth_goes_times_sample.json` and Wave B regression coverage in [`tests/plan6-radar-sat.test.js`](tests/plan6-radar-sat.test.js), and refreshed [`doc/USER_GUIDE.md`](doc/USER_GUIDE.md) / [`doc/USER_GUIDE.pdf`](doc/USER_GUIDE.pdf).

### Documentation
- **CDR `v3.0.0` & Project Retrospective ([`doc/critical_design_review_v3.md`](doc/critical_design_review_v3.md)):** completed end-of-cycle Critical Design Review & Retrospective across `v7.11.0 -> v8.12.0 -> v8.20.7` (`0` P0/P1/P2 findings, `0` MVC/network/audit issues, Plans 1-6 archived) and synced [`README.md`](README.md), [`plans/README.md`](plans/README.md), [`scripts/verify_docs.py`](scripts/verify_docs.py), and `.agents/` handoff context.

## [8.20.7] - 2026-12-06

### Added
- **In-App Aurora Quick Guide Modal & PDF Bundling (`index.html`, `src/main.js`, `vite.config.js`, `tests/phase3-physics-and-cards.test.js`):**
  - Added a `?` Help button (`#btn-open-guide`) beside Settings in `#flight-deck-footer` that opens a dark, Night-Vision-safe `<dialog id="guide-modal">` outside `#app-chassis` featuring a 60-second Go/No-Go checklist, core instrument cheat sheet (`Bz`, `Bt`, `Kp`, `HPI/OVATION`, `L1 ETA`, `CME Radar` / `SOURCE: UNKNOWN`), quick field tips, and 1-click links to open the full illustrated [`./USER_GUIDE.pdf`](doc/USER_GUIDE.pdf) or the mobile-friendly GitHub [`doc/USER_GUIDE.md`](doc/USER_GUIDE.md).
  - Updated [`vite.config.js`](vite.config.js) to serve `/USER_GUIDE.pdf` in dev mode and copy [`doc/USER_GUIDE.pdf`](doc/USER_GUIDE.pdf) into `dist/USER_GUIDE.pdf` during production builds without duplicating the binary in Git.

### Documentation
- **README, plans & contributor docs refreshed for `v8.20.6`:** rewrote [`README.md`](README.md) (21-card workspace, Weather Radar/GOES, Sun & Moon Az/El arcs, optional Ecowitt PWS, updated Settings tabs, data sources, credits, and roadmap) and replaced the `v7` screenshot gallery with the new `images/v8/` set (previous captures preserved in `images/v7/`). Updated [`plans/archive/plan_5_ecowitt_pws_integration.md`](plans/archive/plan_5_ecowitt_pws_integration.md) (real card IDs, Property Sensors rename, device battery model, `v8.20.2`-`v8.20.6` refinements), [`plans/archive/plan_6_weather_radar_and_satellite.md`](plans/archive/plan_6_weather_radar_and_satellite.md), [`plans/README.md`](plans/README.md), [`AGENTS.md`](AGENTS.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md) (`npm run verify`, screenshot privacy rule), and the `.agents/` handoff/anchor.
- **Completed plans & `v7` PDFs archived (`plans/archive/`, `doc/archive/v7/`):** moved completed Plans 5 & 6 into [`plans/archive/`](plans/archive/README.md), archived all 7 superseded `v7`-era PDFs (including `FLIGHT MANUAL [v2].pdf`, now replaced by the updated [`README.md`](README.md)) into `doc/archive/v7/` with [`doc/archive/README.md`](doc/archive/README.md), and updated cross-references and `scripts/verify_docs.py`.
- **User Guide & Aurora Science Primer ([`doc/USER_GUIDE.md`](doc/USER_GUIDE.md) / [`doc/USER_GUIDE.pdf`](doc/USER_GUIDE.pdf)):** added a plain-English, high-school science-teacher-level aurora primer and card-by-card dashboard guide with Mermaid/SVG flowcharts, `v8` screenshots, thresholds, field tips, and glossary; added reusable general-purpose PDF CLI [`scripts/md_to_pdf.py`](scripts/md_to_pdf.py) and SWM wrapper [`scripts/build_user_guide_pdf.py`](scripts/build_user_guide_pdf.py), linked both formats from [`README.md`](README.md), and checked via [`scripts/verify_docs.py`](scripts/verify_docs.py).

## [8.20.6] - 2026-12-06

### Fixed
- **WH34 Battery Key Mapping (`src/models/swm-model-pws.js`, `tests/fixtures/ecowitt_hp2560_sample.json`):**
  - Added Ecowitt Cloud API v3's exact `data.battery.temperature_sensor_ch1..8` key lookup first inside `_parseZones()` so WH34 temperature probes display their battery voltage badges (`1.54V`, low `< 1.25V`) alongside WH31E and Soil channels.

## [8.20.5] - 2026-12-06

### Added
- **Full Device Power & Battery Indicators (`src/models/swm-model-pws.js`, `src/views/swm-view-pws.js`):**
  - Added unified `_formatBattery()` and `batteries.devices` normalization in `src/models/swm-model-pws.js` (remaining strictly `< 440` LOC) covering **WS90 Haptic Array Battery** (`< 2.4V` low), **WS90 Supercapacitor** (`< 1.8V` low), **WH40 Rainfall Sensor** (`V` / bars), **WH57 Lightning Sensor** (`0-5` signal/battery bars), **AQIN / AQI Combo Sensor** (detects external ` DC` power or `0-5` battery bars), plus extra WH34/Soil fallback keys (`soil_temp_sensor_ch*`, `soil_sensor_ch*`).
  - Added a live power/battery strip on **Backyard Weather (`pws-outdoor`)** showing `WS90`, `Cap`, `Rain`, and `WH57` with a 5-segment micro-meter, replaced static status text in **Indoor Air Quality (`pws-aqin`)** with live ` DC` or `0-5` bar indicators, and expanded fixtures & tests in `tests/plan5-wave-a-pws.test.js` and `tests/plan5-waves-bc-pws-ui.test.js`.

## [8.20.4] - 2026-12-06

### Changed & Added
- **Property Sensors Rename, Per-Sensor Batteries & 8-Probe WH34 Grid (`src/models/swm-model-pws.js`, `src/views/swm-view-pws-zones.js`, `src/core/card-registry.js`):**
  - Renamed the `pws-zones` card from *"Property & Soil Zones (PWS)"* to **"Property Sensors (PWS)"** across the card header, Cards Manager, and docs.
  - Added `_resolveZoneBattery()` in `src/models/swm-model-pws.js` mapping Ecowitt Cloud API v3 per-channel battery keys (`temp_humidity_sensor_ch1..8`, `temp_sensor_ch1..8`, `soilmoisture_sensor_ch1..8` and legacy/inline fallbacks) into normalized voltage (`1.54V`, low `< 1.25V`), binary (`OK`/`LOW`), or scaled status badges rendered on every WH31E, WH34, and Soil tile plus a header low-battery count pill.
  - Auto-switches the WH34 grid from 3 columns (`<= 6` probes) to 4 columns when 7-8 WH34 probes are connected; verified full 8-probe WH34 parsing and per-sensor battery UI rendering across `tests/plan5-wave-a-pws.test.js` and `tests/plan5-waves-bc-pws-ui.test.js`.

## [8.20.3] - 2026-12-06

### Fixed
- **Default `#astro-grid` Order & Layout Migration (`index.html`, `src/core/card-registry.js`, `tests/`):**
  - Placed **Indoor Air Quality (`pws-aqin`)** directly after **Property & Soil Zones (`pws-zones`)** in `#astro-grid`, `DEFAULT_CARDS`, and the `local-sky` preset so **Sun Data** and **Moon Data** stay first in the 2-column grid (`sun`, `moon`, `local-weather`, `radar-sat`, `sky-watch`, `pws-outdoor`, `pws-zones`, `pws-aqin`).
  - Added `schemaVersion: 2` normalization in `src/core/card-registry.js` to automatically migrate browsers with a cached `v8.20.0` layout order (`pws-aqin` sorted before `sun`) into the corrected order, covered by a regression test in `tests/plan5-waves-bc-pws-ui.test.js`.

## [8.20.2] - 2026-12-06

### Changed & Improved
- **AQIN 1/2-Width Weather Layout & Full WH46 AQI Combo Support (`index.html`, `src/core/card-registry.js`, `src/models/swm-model-pws.js`, `src/views/swm-view-pws.js`):**
  - Relocated `pws-aqin` out of the 3-column Solar/Space Weather grid (`#card-grid`, back to symmetric `9` cards) into the 2-column Weather & Astro grid (`#astro-grid`, `8` cards, positioned cleanly between `pws-outdoor` and `pws-zones`).
  - Expanded `_parseAqin()` in `swm-model-pws.js` (while refactoring `_emptyState` to remain cleanly `< 440` LOC) to normalize all 6 Ecowitt Cloud API v3 combo blocks (`co2_aqi_combo`, `pm1_aqi_combo`, `pm25_aqi_combo`, `pm4_aqi_combo`, `pm10_aqi_combo`, `t_rh_aqi_combo`) plus nested relay and legacy `indoor_co2` fallbacks, extracting real-time concentration, real-time AQI, and 24-hour AQI / average per band.
  - Upgraded `renderPwsAqinCard()` to a 1/2-width 3x2 tile grid showing **CO2** (with 24h avg + rating pill), **PM2.5**, **PM1.0**, **PM4.0**, **PM10** (each with `ug/m^3`, real-time AQI + rating badge, and `24h AQI`), and **T&RH Indoor** (with synced Metric/Imperial toggle), plus updated fixtures & test assertions across `tests/phase3-physics-and-cards.test.js`, `tests/plan5-wave-a-pws.test.js`, and `tests/plan5-waves-bc-pws-ui.test.js`.

## [8.20.1] - 2026-12-06

### Improved
- **Sun & Moon Diurnal Arc Polish (`src/views/swm-view-astro.js`, `tests/phase3-physics-and-cards.test.js`):**
  - Switched both **Sun Data** and **Moon Data** charts to a fixed `0 deg-90 deg` vertical elevation scale plotted against true compass azimuth (`N / NE / E / SE / S / SW / W / NW / N` for Northern Hemisphere; flipped `S / SE / E / NE / N / NW / W / SW / S` for Southern Hemisphere) with clean wrap-around segment breaks.
  - Added a faint-but-detectable `9 x 6` Azimuth/Elevation reference grid (`15 deg` elevation intervals labeled at `30 deg, 60 deg, 90 deg`, plus `45 deg` azimuth intervals) behind both curves.
  - Added memoized **Highest Solstice**, **Equinox (Spring / Fall)**, and **Lowest Solstice** background reference arcs (`buildSolarSeasonalArcs()`) with non-overlapping micro-tags on the **Sun Data** card.

## [8.20.0] - 2026-12-06

### Added
- **Plan 5 Waves B & C -- PWS Weather/HUD Fusion & 3 Toggleable PWS Cards (`pws-outdoor`, `pws-aqin`, `pws-zones`):**
  - Added pure `extractPwsSurfaceObservation()` in [`src/models/swm-model-nws.js`](src/models/swm-model-nws.js) and fused fresh live PWS surface telemetry into [`src/models/swm-model-weather.js`](src/models/swm-model-weather.js), [`src/views/swm-view-weather.js`](src/views/swm-view-weather.js), and [`src/views/swm-view-hud.js`](src/views/swm-view-hud.js) with strict priority **`Manual` > `PWS Rain` > `NWS METAR` > `Open-Meteo`** and TEST/SIM-mode suppression.
  - Added [`src/views/swm-view-pws.js`](src/views/swm-view-pws.js) delivering **`pws-outdoor`** (`Backyard Weather (PWS)` in `#astro-grid`: WS90 temp/feels/dew + dew/frost risk, wind/gust/compass, barometer + 3h trend, solar/UV, dual WS90 piezo + WH40 bucket rain, WH57 lightning strikes/distance, low-battery/age alerts) and **`pws-aqin`** (`Indoor Air Quality (AQIN)` in `#card-grid`: CO2 ppm + 24h average, PM2.5/PM10 + AQI, indoor temp/RH comfort), plus bidirectional Metric/Imperial unit sync across Weather and PWS cards.
  - Added [`src/views/swm-view-pws-zones.js`](src/views/swm-view-pws-zones.js) delivering **`pws-zones`** (`Property & Soil Zones (PWS)` in `#astro-grid`: compact tiles for `8x WH31E`, `6x WH34`, and `1x Soil Probe` with XSS-safe inline **Edit Labels & Visibility** persisted exclusively in `safeStorage` under `swm_pws_labels_v1`).
  - Registered `pws-aqin`, `pws-outdoor`, and `pws-zones` in [`src/core/card-registry.js`](src/core/card-registry.js) (`21` total cards, included in `local-sky` preset), [`index.html`](index.html), `MODULE_MANIFEST` (`40` entries in [`src/config/swm-config.js`](src/config/swm-config.js)), `public/sw.js` (`swm-v8.20.0`), and wired `SWMViewPws` / `SWMViewPwsZones` into [`src/main.js`](src/main.js).
  - Updated `tests/phase3-physics-and-cards.test.js` (`10` telemetry grid cards, `7` astro grid cards) and added `tests/plan5-waves-bc-pws-ui.test.js` (`4` unit/DOM suites).

## [8.19.0] - 2026-12-06

### Added
- **Plan 5 Wave A -- Ecowitt HP2560 PWS Model, Dual Transport (A/B), Settings UI & Security Hardening:**
  - Added pure model [`src/models/swm-model-pws.js`](src/models/swm-model-pws.js) supporting **Option A (Default: Direct Ecowitt Cloud API v3)** and **Option B (Optional: Custom HTTPS Relay URL)**, full normalization for **HP2560 + WS90 piezo rain + WH40 tipping bucket + WH57 lightning + AQIN + 8x WH31E + 6x WH34 + Soil Probe**, automatic imperial-to-metric conversion, 30-minute staleness gating, 3-hour barometric trend calculation, and credential redaction (`redactPwsUrl()`).
  - Added the **PWS** tab inside `#settings-modal` ([`index.html`](index.html), [`src/ui/settings-controller.js`](src/ui/settings-controller.js)) with masked keys, Option A/B selector, live **Test Connection** sensor discovery readout, **Clear PWS Credentials**, and wired `60 s` PWS polling inside [`src/main.js`](src/main.js).
  - Added `https://api.ecowitt.net` to CSP `connect-src`, registered `pws-model` in `MODULE_MANIFEST` (`38` entries), hardened `public/sw.js` with `NETWORK_ONLY_HOSTS = ['api.ecowitt.net']` + `application_key`/`mac` cache-key scrubbing, and upgraded `scripts/check_secrets.py` (`v1.1.0`) to detect Ecowitt keys and station MACs.
  - Added sanitized HP2560 fixture `tests/fixtures/ecowitt_hp2560_sample.json` and `5` regression tests in `tests/plan5-wave-a-pws.test.js`.

## [8.18.2] - 2026-12-06

### Fixed
- **Weather Radar Max Zoom & Control Clarity (`src/config/swm-config.js`, `src/views/swm-view-radar.js`):**
  - Capped `RADAR_CONFIG.MAX_ZOOM` at `7` (`Z4-Z7`) so zooming in does not hit RainViewer's free-tier `Z8` `"Zoom Level Not Supported"` tile watermark.
  - Relabeled the weather overlay opacity button (`Opac 72%`) and placed the live zoom level badge (`Z6`) directly between `-` and `+` with clear disabled states at `Z4` / `Z7`.

## [8.18.1] - 2026-12-06

### Fixed
- **Weather Radar Basemap Watermark Removal (`src/config/swm-config.js`, `src/models/swm-model-radar.js`, `src/views/swm-view-radar.js`, `index.html`):**
  - Replaced CartoDB Dark Matter basemap tiles (which started returning an `"API KEY REQUIRED"` watermark image for browser `Referer` headers) with **Esri ArcGIS `World_Dark_Gray_Base`** plus **Esri `World_Boundaries_and_Places`** rendered above GOES IR & RainViewer overlays so coastlines, state lines, and city labels stay crisp and watermark-free with zero API keys.
  - Updated `index.html` CSP `img-src` (`https://server.arcgisonline.com`) and regression assertions in `tests/plan6-radar-sat.test.js`.

## [8.18.0] - 2026-12-06

### Added
- **Plan 6 Wave A -- Keyless Weather Radar & GOES Cloud Satellite Card (`card-radar-sat`):**
  - Added [`src/models/swm-model-radar.js`](src/models/swm-model-radar.js) (`latLonToTileViewport()` Web Mercator math, `selectGoesSector()` auto-mapping `GOES19`/`GOES18` sectors & East/West IR layers, `parseRainViewerPayload()` with strict HTTPS host allowlist, CartoDB/RainViewer/IEM NEXRAD & GOES tile builders, and `SWMRadarModel` polling every `10 m` with IEM NEXRAD fallback).
  - Added [`src/views/swm-view-radar.js`](src/views/swm-view-radar.js) (`Radar + IR` default overlay, `Radar`, `GOES IR`, `GOES Sector` modes, `Play/Pause` loop scrubber auto-paused in background tabs & SIM mode, `Z4..Z8` zoom controls, overlay opacity cycle, opt-in `.gif` loop button in GOES Sector mode, and Option 1 header **`Expand [Expand]`** (`lg:col-span-2`) toggle persisted via `swm_radar_prefs_v1`).
  - Wired `radar-sat` into `index.html`, `src/core/card-registry.js` (`18` cards, `local-sky` preset), `src/core/store.js`, `src/main.js`, `src/ui/settings-controller.js` (`Raw Data` RainViewer download), `src/config/swm-config.js` (`MODULE_MANIFEST` now `37` entries), and `src/styles/main.css`.
  - Updated `index.html` CSP `connect-src` (`api.rainviewer.com`) and `img-src` (`*.basemaps.cartocdn.com`, `tilecache.rainviewer.com`, `mesonet.agron.iastate.edu`, `cdn.star.nesdis.noaa.gov`) and `public/sw.js` (`API_HOSTS` + pass-through external CDN tiles).
  - Added sanitized RainViewer fixture `tests/fixtures/rainviewer_sample.json` and `5` regression tests in `tests/plan6-radar-sat.test.js` (`15` test files / `107` tests passing).

## [8.17.0] - 2026-12-06

### Added
- **Modular Source Splits (`src/models/swm-model-nws.js`, `src/views/cme-radar-svg.js`, `src/models/swm-model-kp.js`):**
  - Extracted NWS/METAR ground-truth parsing, discrepancy checks, and manual sky overrides into [`src/models/swm-model-nws.js`](src/models/swm-model-nws.js) while preserving full backwards-compatible re-exports on [`src/models/swm-model-weather.js`](src/models/swm-model-weather.js).
  - Extracted CME SVG radar drawing primitives into [`src/views/cme-radar-svg.js`](src/views/cme-radar-svg.js) from [`src/views/cme-view.js`](src/views/cme-view.js).
  - Extracted Kp payload/3-day forecast parsing, gap backfill, and nightly peak helpers into [`src/models/swm-model-kp.js`](src/models/swm-model-kp.js) with full re-exports on [`src/models/swm-model.js`](src/models/swm-model.js).
  - Registered all three modules in `MODULE_MANIFEST` (`35` entries) and added regression coverage in `tests/v8-17-maintenance.test.js`.
- **Plan 5 & Archive Lifecycle ([`plans/archive/plan_5_ecowitt_pws_integration.md`](plans/archive/plan_5_ecowitt_pws_integration.md)):**
  - Authored Plan 5 for personal **Ecowitt PWS** integration (CORS-verified Cloud API v3 primary transport + optional relay/LAN proxy, Local Sky & HUD surface fusion, optional `card-pws` telemetry card, and SW/CSP/secrets hardening).
  - Archived completed Plans 1-4 into [`plans/archive/`](plans/archive/README.md) and updated all repo-wide Markdown links and `scripts/verify_docs.py` (`v1.2.0`).

### Fixed
- **Settings Save Double Weather Fetch (`F-8` -- `src/ui/settings-controller.js`, `src/main.js`):** Skipped weather refetches on location-name-only edits and passed `{ skipWeather: true }` to `startFetchers()` when coordinates were already fetched while the Settings modal was open -- closing `8/8` findings in CDR `v2.0.0`.
- **ESLint 10 Static Analysis Cleanup (`src/views/swm-charts.js`, `src/views/swm-view-astro.js`):** Cleared pre-existing `no-useless-assignment` initializers surfaced by ESLint 10 (`0` errors, `0` warnings).

### Changed
- **Dev Tooling & Security Maintenance (`package.json`, `package-lock.json`):** Upgraded `eslint` + `@eslint/js` to `10.x`, `vite` to `^6.4.1`, and `vitest` to `^5.1.2`, resolving all `3` dev-only `npm audit` vulnerabilities (`0` vulnerabilities).

## [8.16.1] - 2026-12-05

### Fixed
- **Kp Index 3-Day Bar Chart Missing Data During NOAA Rollover Gaps (`src/views/swm-charts.js`, `src/models/swm-model.js`, `src/views/swm-view-telemetry.js`):**
  - Anchored `generateKpBarChartSVG()` to uniform 3-hour UTC buckets rather than array indices so upstream NOAA JSON gaps no longer jump the `NOW` cursor 3 days forward or collapse the 24-slot timeline; renders dashed placeholder bars (`.kp-bar-gap`) with clean `"No NOAA data * ..."` tooltips when any slot remains unpopulated.
  - Added `parseKp3DayForecastText()` and `mergeKpGapBackfill()` (`API_ENDPOINTS.NOAA_KP_3DAY_TEXT`) inside `SWMModel.updateKpStream()` to backfill missing 3-hour forecast buckets automatically from NOAA's companion 3-day text forecast whenever the primary JSON feed has a gap, while preserving recent observed/estimated `kpIndex` values cleanly (`tests/kp-gap-resilience.test.js`).

## [8.16.0] - 2026-12-05

### Added
- **Plan 4 Wave D -- Structural View Splits & ESLint 9 Gate:**
  - Extracted [`src/views/swm-view-hud.js`](src/views/swm-view-hud.js) (`443` LOC) from [`src/views/swm-view-telemetry.js`](src/views/swm-view-telemetry.js) (`450` LOC) and [`src/views/swm-view-sky-editor.js`](src/views/swm-view-sky-editor.js) (`476` LOC) from [`src/views/swm-view-sky.js`](src/views/swm-view-sky.js) (`479` LOC) with 100% backwards-compatible re-exports.
  - Installed **ESLint 9** (`eslint`, `@eslint/js`, `globals`), added [`eslint.config.js`](eslint.config.js) (`sourceType: 'script'` enforced for `public/sw.js`), added `"lint": "eslint ."` to `package.json`, and wired `ESLint Static Analysis` first inside `scripts/verify.mjs` and CI.
  - Registered `hud-view` and `sky-editor-view` in `MODULE_MANIFEST` (`32` entries) and added `tests/plan4-wave-d.test.js` (`3` structural/export tests).

### Fixed
- **Static Analysis Hygiene (`src/views/cme-view.js`, `src/models/swm-model-sky.js`):** Removed unused `viewH` local in `_drawRadarGuides()` and switched `upper` to `const` in `parseHorizonProfileText()`, bringing ESLint to `0` errors and `0` warnings.

## [8.15.0] - 2026-12-05

### Added
- **Plan 4 Wave C -- NWS/METAR Observed Ground Truth (`src/models/swm-model-weather.js`, `src/views/swm-view-weather.js`):** Added automatic nearest US NWS/METAR (`api.weather.gov`) airport observation lookup (`/points` -> `/stations?limit=3` -> `/observations/latest` with 3-station empty-AWOS fallback, per-location caching, and non-US HTTP `404` suppression), `parseNwsObservation()` / `evaluateNwsDiscrepancy()`, and a compact live `METAR` telemetry row with ceilometer cloud layers, relative age, and model divergence indicators.
- **2-Hour Manual `"Report Local Sky"` Override (`src/views/swm-view-weather.js`, `src/main.js`, `src/config/swm-config.js`):** Added a quick `Report Sky` preset picker (`Clear`, `Partly`, `Cloudy`, `Precip`, `Auto`) persisted in `swm_manual_sky_v1` with automatic 2-hour TTL expiry and clean fallback in `generateChaserRating()` (`manual` > fresh nearby `METAR` > NWP).
- **Tactical HUD Ground-Truth Integration (`src/views/swm-view-telemetry.js`):** Surfaced manual sky reports (`Sky: <Label> (Manual)`) and diverging nearby METAR alerts (`* KXXX: OVC` / `Precip`) on the HUD sky pill.
- **CSP, Service Worker & Test Coverage (`index.html`, `public/sw.js`, `tests/plan4-wave-c.test.js`):** Added `api.weather.gov` to CSP `connect-src` and `API_HOSTS`, plus `8` regression tests covering METAR parsing, discrepancy detection, verdict escalation, station caching, manual TTL, UI escaping, and HUD pills.

## [8.14.0] - 2026-12-05

### Added
- **Cross-Project `.agents/` Context & Skills:** Added tracked, secret-scanned `.agents/hyper-context-anchor.md`, `.agents/session_handoff.md`, `.agents/archive/README.md`, and 3 runbook skills under `.agents/skills/` (`swm-release-verify`, `swm-horizon-panorama`, `swm-api-diagnostics`), and updated `AGENTS.md` with tiered documentation sync, model-transition rule audit, code preservation, and escalation discipline.
- **Test Setup & Split Coverage (`tests/setup.js`, `tests/plan4-wave-b.test.js`):** Added deterministic in-memory `localStorage` Vitest setup (eliminating jsdom `[Storage]` stderr warnings), split `tests/plan2-card-ux.test.js` into 4 focused suites (`plan2-card-ux`, `weather-viewing-conditions`, `hud-and-plan3-cme`, `sky-photo-lighting`), and added regression tests for `public/sw.js` key scrubbing and `MODULE_MANIFEST` coverage.

### Changed
- **Documentation, Manifest & Release Sync:** Updated `README.md` (`v8.14.0` baseline and repo-native workflow), `plans/README.md` (`Plan 1` marked Complete), `src/config/swm-config.js` `MODULE_MANIFEST` (`30` modules aligned to `APP_VERSION`), and expanded `scripts/verify_docs.py` (`v1.1.0`) to check `16` active Markdown documents; cut annotated SemVer Git tags `v8.1.0`-`v8.14.0`.

### Removed
- **Dead CSS (`src/styles/main.css`):** Removed unused `.btn-ai` and `.dynamic-time` rules.

### Fixed
- **Runner Warning (`scripts/verify.mjs`):** Replaced `{ shell: true }` invocation with `process.env.npm_execpath` / Windows `cmd.exe` fallback to eliminate Node `DEP0190` deprecation warnings.

### Security
- **Service Worker Cache Key Scrub (`public/sw.js`):** Added `toSafeCacheKey()` to strip `api_key`, `apikey`, `key`, and `token` query parameters before writing or matching entries in Cache Storage while keeping outbound API requests intact.

## [8.13.0] - 2026-12-05

### Added
- **Plan 4 Wave A (`F-3`, `F-7`):** Added shared `fetchWithTimeout()` (`src/utils/network.js`, 15 s default `AbortController` timeout) across all 8 `fetch()` call sites, and upgraded Open-Meteo requests (`src/config/swm-config.js`, `src/models/swm-model-weather.js`) to include 4-model `minutely_15=` consensus (`forecast_minutely_15=4`) with circular-mean wind direction, precipitation drizzle bump, and monotonic sequence guard (`nowcastCadence: '15m'` shown in hover tooltip).

### Fixed
- **HUD Clearing Pill, Dirty-Flag Rendering, Verdict Rounding & Polling (`F-1`, `F-2`, `F-4`, `F-5`, `F-6`):** Fixed `renderTacticalHUD()` (`src/views/swm-view-telemetry.js`) to use `weatherState.clearing` / `next12hClouds` instead of nonexistent `hourlyData`; switched background fetcher callbacks (`src/main.js`) and `updateLocation()` (`src/ui/settings-controller.js`) from `tick(true)` to `tick(false)`; rounded half-integer cloud percentages in `generateChaserRating()`; gated `ts-cme-raw`, `ts-solar`, and `ts-weather` footer timestamps on successful fetches; and relaxed redundant `LOCAL_WEATHER` interval polling from 5m to 30m alongside 15m rollover sync.

## [8.12.0] - 2026-12-05

### Fixed
- **Viewing Conditions reported 0% cloud while other sources showed partly cloudy (`src/config/swm-config.js`, `src/models/swm-model-weather.js`)**: Open-Meteo's default `best_match` model (GFS/HRRR) returned exactly 0% cloud in every layer while ECMWF, ICON, and GEM showed 5-35% for the same hour. The card now requests `gfs_seamless`, `ecmwf_ifs025`, `icon_seamless`, and `gem_seamless` together and uses the **median** across models for total/low/mid/high cloud, the 12h trend, and the weather code.

### Added
- **Model Disagreement Indicator (`src/views/swm-view-weather.js`)**: New `Models: min-max% (n)` badge with a per-model tooltip; turns amber as `Models disagree` when the spread is `>= 30` points, and the verdict becomes `Uncertain Sky` instead of `Optimal Sky` when the median is clear but models disagree.
- **Precipitation Consensus**: If at least half of the models report drizzle/rain/snow/storm, the card reports that weather code and rates the sky `Obscured` instead of `Clear`.

## [8.11.0] - 2026-12-05

### Added
- **Auto Day/Night Panorama Photo Lighting (`src/views/swm-view-sky.js`, `src/models/swm-model-sky.js`)**: Exported `computePhotoLighting()` and added `moon.illumination` to `computeSkySnapshot()` so uploaded horizon panorama photos smoothly adjust brightness, saturation, contrast, golden-hour warmth, and moonlight lift across solar and lunar elevation.
- **Upper-Sky Night Fade Mask & Editor Toggle (`src/views/swm-view-sky.js`)**: Added `#skyPhotoNightMask` to fade the upper daytime sky of uploaded photos deep into the night dome while keeping the local treeline visible, plus an **Auto Day/Night** toggle (`#sky-photo-auto-lighting`) and live lighting mode badge (`Day` / `Twilight` / `Moonlit` / `Night` / `Raw`) inside the Horizon Editor drawer.

## [8.10.1] - 2026-12-05

### Changed
- **Nowcast Egg-Timer Spent Pip Color (`src/views/swm-view-weather.js`)**: Updated consumed pips from dark `bg-slate-800/90` to visible warm-amber `bg-amber-700/55` and lifted active pip contrast (`bg-sky-400/90` / `bg-amber-400/95`) so left-to-right countdown progress reads clearly against the dark pill container.

## [8.10.0] - 2026-12-05

### Added
- **LIVE-Mode CME List Scoping (`src/models/cme-model.js`)**: Implemented Plan 3 Option C via `buildLiveCmeList()`, sorting active Earth-directed impacts closest-first (`IMPACTING` nearest to arrival -> soonest inbound `DIRECT`/`GLANCING`/`HIT`), followed by live in-transit `MISS` eruptions, falling back to recent 7-day Earth-directed history (or single most recent event when quiet). Exposed `activeThreatCount`, `inTransitMissCount`, `listMode`, `priorityId`, and `isAtPriority` on `CMEModel.getState()`.

### Changed
- **Flight Deck Segmented Button Polish (`index.html`, `src/views/swm-view-chrome.js`, `src/main.js`)**: Converted `#cmd-status` and `#sim-time-display` into semantic `<button type="button">` controls inside a segmented `< | idx/total | >` group with state-aware surface/border styling (`emerald` for active threats, `sky` for in-transit misses, neutral `slate` for 7-day recent history, `purple` for TEST archive), dynamic hover tooltips, and a `[Reset]` reset cue when navigated away from the priority/closest CME.

## [8.9.0] - 2026-12-05

### Added
- **Decoupled Strategic CME Selector (`src/models/cme-model.js`)**: Added `selectStrategicHudCme()` and `CMEModel.getStrategicHudCme()` so the HUD's `CME WATCH` section tracks only active/inbound Earth-directed threats (`PRE_ERUPTION`, `IN_TRANSIT`, `IMPACTING`) independently of historical CME card browsing in LIVE mode.
- **Forward-Looking HUD Context & Rows (`src/views/swm-view-telemetry.js`, `src/main.js`)**: Added daylight/darkness countdown (`Dark in Xh Ym` / `Dark Now`), clearing forecast integration on the sky pill, high-illumination moon pill, dynamic `AURORA MLAT` reach row (`58.4 degM` shifting southward with Kp), Kp peak tag (`PK`), `L1 -> EARTH` propagation ETA row, and live `AURORA OVAL` (NOAA HPI GW + OVATION horizon %) row wired to HPI/OVATION fetch updates.

### Changed
- **Calibrated Verdict & Unified Color Grammar (`src/views/swm-view-telemetry.js`)**: Tightened `getPersonalizedAuroraStatus()` so brief/thin-wind southward Bz dips report `BUILDING` instead of false-alarm amber `ACTIVE`; standardized quiet/nominal values to neutral `text-slate-200`, directional/favorable tags to `text-cyan-300`, and collapsed inactive `CME WATCH` readouts to a calm `NO INBOUND` summary with a muted `Last Earth-directed` reference.

## [8.8.1] - 2026-12-05

### Added
- **15-Pip Nowcast Egg Timer**: Added a 15-segment countdown indicator directly below the `Live Nowcast` / `Forecast Time` timestamp on the **Viewing Conditions (Local Sky)** card that starts at 15 active pips on each 15-minute slot and drains left-to-right by 1 pip per minute (amber warning at `<= 2` pips remaining; amber border when overdue).
- **15-Minute Rollover Sync & Click Refresh**: Added rollover synchronization in `src/main.js` (~15s past `:00 / :15 / :30 / :45`) and per-minute timer updates, plus native hover tooltips (`Next nowcast ~HH:MM TZ (Xm left) * Click to refresh`) and clickable weather refresh on the timer control.

## [8.8.0] - 2026-12-05

### Added
- **15-Minute Open-Meteo Nowcast & Astronomy Sky Variables (`src/config/swm-config.js`, `src/models/swm-model-weather.js`, `src/views/swm-view-weather.js`):** Added Open-Meteo `current=` block plus `cloud_cover_low`, `cloud_cover_mid`, `cloud_cover_high`, `visibility`, `wind_gusts_10m`, and `apparent_temperature`.
- **Cloud Layer Breakdown, Visibility & Wind Direction/Gusts (`src/views/swm-view-weather.js`, `src/models/swm-model-weather.js`):** Surfaced `Layers: L / M / H` (distinguishing `Thin High Cirrus` as yellow warning instead of hard red), unit-toggleable Visibility (`Crisp` / `Good` / `Hazy`), 16-point wind compass + gusts, Feels-Like temperature, and dew-point spread.
- **Clearing Forecast & 12h Bar Hover Tooltips (`src/models/swm-model-weather.js`, `src/views/swm-view-weather.js`, `src/styles/main.css`):** Added `computeClearingSummary()` (`Clears ~HH:MM` callout in trend header & bottom verdict) and interactive `.weather-bar-hit` hover tooltips inside a framed dark-slate plot container.

### Changed
- **Card Title & Leading Weather Icon (`src/views/swm-view-weather.js`, `src/core/card-registry.js`):** Renamed `Local Conditions` to `<icon> Viewing Conditions (Local Sky)`.
- **Nearest-Hour Hourly Selection (`src/models/swm-model-weather.js`):** Matched `hourly` cursor to nearest hour rather than lagging up to 59 minutes behind wall-clock time.

### Fixed
- **Confusing `"Cloud: X%"` Precip Label (`src/views/swm-view-weather.js`):** Fixed `_getPrecipLabel()` so `precipitation_probability` under non-precip WMO codes (e.g., `Partly Cloudy`) renders as `Precip Chance: 1%` rather than `Cloud: 1%`.

## [8.7.2] - 2026-12-05

### Added
- **Option A Bullseye Medallion (`index.html`, `src/views/cme-view.js`):** Enlarged `#cme-target-bullseye` into a circular `116 px` instrument bezel (`110x110` SVG) anchored on the left of the slim `#cme-radar-bridge` directly between the two Suns, adding clipped `30 deg`/`60 deg` rings, an inner `10 deg` Earth zone, external `N / S / E / W` labels so cones never cover text, an Earth-to-cone radial vector line, and consistent verdict colors (`DIRECT` red, `GLANCING` orange, `HIT` yellow, `MISS` sky-blue) matched with `#cme-radar-hud`.

### Changed
- **Aligned Top & Side Radar Views + Higher Guide Contrast (`index.html`, `src/styles/main.css`, `src/views/cme-view.js`):** Normalized both Ecliptic (`viewBox="0 65 800 170"`) and Meridional (`viewBox="0 -10 800 170"`) SVGs and equalized box sizing (`flex: 1; min-height: 122px;`) so the Sun, `0.25/0.50/0.75 AU` arcs, `L1` sentinel, and Earth align vertically column-for-column across every viewport width, while lifting contrast on Parker spirals (`#475569 @ 0.65`), AU arcs (`#334155 @ 0.85`), and limb/AU labels (`#94a3b8`, `10px`).

## [8.7.1] - 2026-12-05

### Added
- **Kp Bar Hover Tooltip & Scale Lines (`src/views/swm-charts.js`, `src/views/swm-view-telemetry.js`, `src/styles/main.css`):** Added interactive `.kp-bar-hit` targets across all 24 three-hour slots with native `<title>` fallback and a floating `.kp-bar-tooltip` popup (`Kp X.XX (GX) * Date * Observed/Predicted`) plus bar highlight on hover and subtle `Kp 3 / 6 / 9` horizontal reference lines.
- **Framed Full-Height Sparklines with Y-Axis Scale Ticks (`src/views/swm-charts.js`, `src/views/swm-view-aurora.js`, `src/styles/main.css`):** Wrapped all telemetry, solar cycle, transit, and HPI sparklines in a faint dark-slate `.sparkline-plot-frame` matching the Kp card plot height, added dashed horizontal reference gridlines, subtle translucent area fill beneath the curve, and right-aligned scale labels (`45 / 20 / 10 / 0` nT on `Bt`, etc.) so fixed-range graphical bounds read clearly without unused card space.

### Fixed
- **Kp Twilight Legend Overlap (`src/views/swm-charts.js`):** Moved the `Day * Twil * Night` legend inline into the `3-Day Trend (Forecast View)` header bar and tightened the Kp chart `viewBox` (`300x132`) so it never collides with the bottom status pill.

## [8.7.0] - 2026-12-05

### Added
- **Local Conditions 12h Cloud Trend & Fog Risk (`src/config/swm-config.js`, `src/models/swm-model-weather.js`, `src/views/swm-view-weather.js`):** Expanded Open-Meteo fetch to 2-day hourly `dew_point_2m` (with Magnus estimate fallback) and extracted `next12hClouds`, adding a 12-hour Cloud Cover Trend chart with 10%/50% threshold guides plus a Dew Point / `Fog Risk` readout column.
- **Astronomical Night Shading & Moon-Free Dark Window (`src/views/swm-view-astro.js`):** Shaded the `-18 deg` Astronomical Night zone below the horizon on the Sun diurnal arc and added `computeMoonFreeDarkWindow()` to surface tonight's uninterrupted moon-free dark window (`Moon-Free Dark`) on the Moon card.
- **Sky Watch Top Planet Highlight (`src/models/swm-model-astro-events.js`, `src/views/swm-view-astro-events.js`):** Ranked naked-eye planets across tonight's dark midpoint via `computePlanetPositions()` and displayed a **Top Planet Tonight** banner strip with peak altitude and cardinal heading.
- **Sky Panorama Aurora Horizon Glow & Editor Cursor Readout (`src/views/swm-view-sky.js`, `src/main.js`):** Rendered a soft poleward **Aurora Horizon Glow** gradient behind Sky Panorama stars/horizon when geomagnetic reach, Kp, or OVATION horizon probability rises, plus a live `Az deg / Alt deg` cursor readout while hovering in `Edit Horizon` mode.

### Fixed
- **Weather Unit Toggle Delegation (`src/views/swm-view-weather.js`):** Replaced module-global `bound` boolean with container-identity tracking (`boundContainer === container`) so unit toggling persists reliably across DOM remounts.

## [8.6.0] - 2026-12-05

### Added
- **Kp Required Threshold & Twilight Legend (`src/views/swm-charts.js`, `src/views/swm-view-telemetry.js`, `src/main.js`):** Exported `getRequiredKpForMlat()`, drew a dashed `REQ Kp X` reference line across the 3-day Kp bar chart at the user's geomagnetic latitude threshold, and added a compact `Day * Twil * Night` legend under the twilight bar.
- **Solar Wind 24h Min/Max & Dynamic Severity Colors (`src/views/swm-charts.js`, `src/views/swm-view-telemetry.js`):** Colored solar wind and L1 transit sparklines dynamically from each metric's live severity status instead of static green, and surfaced `Min / Max` 24h extrema on sparkline headers.
- **L1 Magnetopause Standoff & Source Pills (`src/views/swm-view-telemetry.js`, `src/main.js`):** Surfaced `NOAA Propagated` / `L1 Ballistic` source badges, Shue magnetopause standoff `Rmp X.X R_E` (with red `GEO BREACH` alert below `6.6 R_E`), and solar wind dynamic pressure (`nPa`) on the L1 Transit card.
- **Solar Cycle 24h Peak & HPI Dual-Hemisphere Summary (`src/views/swm-view-telemetry.js`, `src/views/swm-view-aurora.js`):** Surfaced `24h Peak` X-ray flare class and `Active Regions` count on the Solar Cycle card, plus dual `N / S` hemispheric power (`GW`) and `Min-Max GW` sparkline bounds on HPI & OVATION.

### Changed
- **Temperature Unit Consistency (`src/views/swm-view-telemetry.js`, `src/config/swm-config.js`):** Standardized Solar Wind Temperature unit label from `Kelvin` to `K` to match the Tactical HUD.

## [8.5.0] - 2026-12-05

### Added
- **Tactical HUD Viewing Verdict (`src/views/swm-view-telemetry.js`, `src/main.js`):** Added `Need Kp >= X` threshold badge and live Open-Meteo `Sky` cloud-cover status pill directly under the aurora status headline.
- **North Scope Magnetic Labels & Oval Reach Indicator (`src/views/swm-view-scope.js`):** Labeled elevation grid lines in geomagnetic degrees (` degM`) and added an `OVAL XX.X degM` bottom-edge readout on the auroral curtain.

### Changed
- **Above-the-Fold Hero Compactness & Larger Hit Cone (`index.html`, `src/styles/main.css`, `src/views/cme-view.js`):** Tightened header/hero vertical padding and radar minimum heights to recover ~85-100 px above the fold, while enlarging the centered `Sun -> Earth Hit Cone` bullseye SVG to `84x84` with `N / S / E / W` limb labels and a `30 deg` reference ring.
- **Phase-Aware Tactical CME Header (`src/views/swm-view-telemetry.js`):** Replaced static `INBOUND CME` header with lifecycle-aware `INBOUND CME` / `IMPACTING NOW` / `PASSING CME` / `UPCOMING CME` / `PAST CME` headings and dimmed `T+` timer on historical CMEs.

### Fixed
- **Real NOAA Solar Wind Lag/Staleness Detection (`src/main.js`):** Passed actual `viewData.solarTimestamp` (instead of wall-clock `now`) into live solar wind and L1 transit cards so `getLagStatus()` accurately flags delayed or stale NOAA packets.
- **Sky Watch Simulation Timestamp (`src/views/swm-view-astro-events.js`, `src/main.js`):** Passed effective simulation/wall-clock `now` into `renderSkyWatchCard()` so the footer date reflects `TEST` mode dates.

## [8.4.1] - 2026-12-05

### Fixed
- **Unobstructed Radar Views via Centered Bridge (`index.html`, `src/views/cme-view.js`):** Moved `#cme-target-bullseye`, `#cme-radar-hud`, and `#cme-radar-geo` out of `#radar-ecliptic` into a dedicated `#cme-radar-bridge` row centered between the Ecliptic and Meridional radar views so the Sun and `ECLIPTIC (TOP DOWN)` label never get covered.

## [8.4.0] - 2026-12-05

### Added
- **CME Radar Lifecycle Engine, Plasma Shell & Spatial Landmarks (`src/views/cme-view.js`, `index.html`):**
  - Added `computeCmeRadarState()` classifying events into `PRE_ERUPTION`, `IN_TRANSIT`, `IMPACTING`, `PASSING`, or `PASSED`.
  - Replaced the uniform floodlight wedge with a subtle trajectory corridor, finite-thickness propagating plasma crescent shell (`.cme-shell-path`), leading shock-front arc, and translucent +/-6h ENLIL arrival uncertainty band (`.cme-uncertainty-band`).
  - Added `0.25 / 0.50 / 0.75 AU` range ticks, upstream **`L1`** diamond marker, Ecliptic/Meridional limb axis labels, and dynamic Parker spiral IMF lines scaled by live solar wind speed.
  - Added `#cme-radar-hud` lifecycle/geometry badge, `#cme-target-bullseye` Sun-to-Earth cone cross-section inset, and dashed `.ghost-transit-arc` overlays for concurrent in-transit Earth-directed CMEs.
- **3-Stop TEST Mode Time Jump (`src/main.js`, `src/views/swm-view-chrome.js`):** Clicking `#sim-time-display` now cycles smoothly across `Launch` -> `Impact` -> `Now` for rapid TEST mode storm rehearsal.

### Fixed
- **Historical CME False Shockwaves (`src/views/cme-view.js`):** Restricted pulsing Earth shockwave rings strictly to the active `[arrivalTime, completionTime]` impact window (`phase === 'IMPACTING'`), preventing past events from pulsing weeks after passage.

## [8.3.2] - 2026-12-05

### Added
- **18-Constellation Star Catalog & Centroid Labels (`src/models/swm-star-catalog.js`, `src/models/swm-model-sky.js`, `src/views/swm-view-sky.js`):**
  - Expanded star catalog to 90+ J2000 stars across all 24 hours of Right Ascension covering 18 major constellations (`Ursa Major`, `Ursa Minor`, `Cassiopeia`, `Orion`, `Taurus`, `Gemini`, `Canis Major`, `Auriga`, `Leo`, `Bootes`, `Virgo`, `Cygnus`, `Lyra`, `Aquila`, `Scorpius`, `Sagittarius`, `Pegasus`, `Crux`).
  - Added subtle uppercase constellation labels positioned dynamically at each visible constellation's centroid plus a `* Constellations` header toggle pill persisted via `safeStorage` (`swm_sky_constellations`).

### Changed
- **Daylight Star & Constellation Visibility (`src/views/swm-view-sky.js`):** Boosted daylight star opacity scaling from `0.15` -> `0.50` (`0.72` twilight, `1.0` dark sky) and raised constellation line contrast (`#93c5fd`) so stars and constellations remain legible during daytime previews while preserving darker night contrast.

## [8.3.1] - 2026-12-05

### Added
- **Solar Noon Readout (`src/models/swm-model.js`, `src/views/swm-view-astro.js`):** Added `solarNoon` to `updateCelestial()` and rendered `Noon: HH:MM TZ` directly beneath Total Daylight on the Sun Data card.
- **Sun & Moon in Sky Panorama Strip (`src/models/swm-model-sky.js`, `src/views/swm-view-sky.js`):** Added clickable Sun and Moon visibility badges (`altitude deg dir CLEAR/OBSTRUCTED`) to the `ABOVE HORIZON:` strip below the Sky Panorama chart.

### Changed
- **Full-Width Panorama Framing & Label Clamping (`src/views/swm-view-sky.js`):** Expanded panorama geometry to `1100x270` (`w-full h-auto max-h-72`) so it fills the full card width without side letterboxing, and clamped body label coordinates near `+/-90 deg` edges so labels like `Jupiter` stay unclipped.

## [8.3.0] - 2026-12-05

### Added
- **Full-Width Sky Panorama Card (`src/models/swm-model-sky.js`, `src/views/swm-view-sky.js`, `#panorama-section`, `sky-panorama`):**
  - Client-side JPL Standish J2000-2050 planetary ephemeris (`Mercury` through `Neptune`), ~52 J2000 bright stars, constellation lines (Orion, Big Dipper, Cassiopeia, Summer Triangle, Southern Cross), ecliptic arc, Sun, and Moon projected onto an interactive 180 deg azimuth panorama (`viewBox="0 0 900 260"`).
  - Interactive compass direction controls (`N`, `E`, `S`, `W`), `<` / `>` (`+/-30 deg`) panning, click-to-pan visible planet badges (`CLEAR` vs `OBSTRUCTED`), and persisted viewing heading (`swm_sky_azimuth`).
  - **Custom Local Horizon Obstruction Editor:** Preset masks (`Open 0 deg`, `Suburban`, `Backyard`), click/drag painting directly on the 360 deg horizon silhouette (`72` x 5 deg bins persisted in `swm_horizon_profile_v1`), Stellarium `.txt` / JSON horizon import/export, and optional downscaled local panoramic background photo upload (`swm_horizon_photo_v1`) with azimuth offset & opacity sliders.

### Changed
- **Sun & Moon Card Height Utilization & Header Peak Pill (`src/views/swm-view-astro.js`, `src/styles/main.css`):** Expanded the astronomical SVG canvas to `420x155` inside a `195px` container with dynamic seasonal vertical scaling (`45 deg`-`90 deg`) so low winter arcs fill the available space, and moved `Peak <deg> deg` out of the SVG into the right side of the card header to prevent overlapping altitude labels.
- **Registry Section Support (`src/core/card-registry.js`):** Added dedicated non-reorderable `panorama` section (`Full-Width Observatory Banner (1 per row)`) toggling `#panorama-section` visibility cleanly.

## [8.2.1] - 2026-12-05

### Changed
- **Real Astronomical Diurnal Sky Arcs (`src/views/swm-view-astro.js`, `src/styles/main.css`):** Replaced the fixed `A 48 48` semicircles on the Sun and Moon cards with real SunCalc-computed diurnal elevation paths (`buildCelestialArcGeometry`) centered on solar noon / lunar transit:
  - Scales true seasonal elevation (`0 deg`-`90 deg` above horizon, `-90 deg`-`0 deg` below horizon) with subtle `30 deg`/`60 deg` elevation guides and peak altitude annotation.
  - Splits paths cleanly at exact horizon crossings with a soft gradient glow above the horizon and a dashed arc below the horizon.
  - Positions the Sun/Moon indicator smoothly along its actual below- or above-horizon elevation instead of pinning nighttime markers near the horizon.
- **Regression Coverage (`tests/phase3-physics-and-cards.test.js`):** Added tests for winter vs summer Sun elevation, below-horizon nighttime placement, Moon diurnal geometry, and rendered `viewBox="0 0 260 115"` SVGs.

## [8.2.0] - 2026-12-05

### Added
- **Single-Source Versioning (`vite.config.js`, `package.json`, `index.html`, `public/sw.js`, `src/config/swm-config.js`):** Injected `__APP_VERSION__`, `__APP_BUILD_DT__`, `%APP_VERSION%` HTML substitution, and `dist/sw.js` cache stamp directly from `package.json` at build time.
- **One-Command Verification Pipeline (`scripts/verify.mjs`, `package.json`, `.github/workflows/ci.yml`):** Added `npm run verify` executing Vitest, Vite build, `scripts/check_secrets.py`, and `scripts/verify_docs.py` sequentially for identical local and CI verification.
- **Sectioned Card Manager UI (`src/views/swm-view-chrome.js`, `src/core/card-registry.js`):** Grouped **Customize Cards** under Hero (`hero`), Space Weather Telemetry Grid (`grid`), and Wide Celestial & Local Row (`astro`) headers, omitting move arrows on Hero cards and disabling out-of-bounds `^` / `v` buttons.
- **AI Collaboration Charter & Token Hygiene (`AGENTS.md`, `doc/archive/`):** Archived legacy December 2025 `protocol/` and `examples/` folders into `doc/archive/`, updated `AGENTS.md` architecture references (`src/main.js`, `src/core/store.js`, `src/ui/settings-controller.js`, `src/utils/time.js`), and documented skip-reading targets (`package-lock.json`, `dist/`, `doc/archive/`, `doc/*.pdf`).

### Changed
- **Balanced 3x3 Telemetry Grid & 2x2 Wide Celestial/Local Row (`index.html`, `src/core/card-registry.js`):**
  - Locked `#card-grid` to `grid-cols-1 md:grid-cols-2 lg:grid-cols-3` (9 space weather cards = 3 full rows x 3 columns, eliminating the orphaned 10th-card gap at desktop widths).
  - Moved `local-weather` (`#local-conditions-container`) into `#astro-grid` alongside `sun`, `moon`, and `sky-watch`, locked to `grid-cols-1 lg:grid-cols-2` (2 wider cards per row on desktop, stacking 1-wide on mobile).
- **Modular Source Decomposition:** Extracted `src/models/swm-simulator.js` from `src/models/swm-model.js`, `src/views/swm-charts.js` from `src/views/swm-view-telemetry.js`, and `src/ui/settings-controller.js` from `src/main.js` with full backward-compatible re-exports.

### Fixed
- **Card Reordering Jumps (`src/core/card-registry.js`):** Fixed `_normalizeLayout()` appending new/migrated cards at the end of `order` across section boundaries; saved layouts now normalize into strictly contiguous `hero -> grid -> astro` buckets so `^` / `v` moves swap adjacent cards predictably within their section.

## [8.1.2] - 2026-12-05

### Fixed
- **Locked Bottom Controls in Night Vision Mode (`index.html`, `src/styles/main.css`):** Moved `#flight-deck-footer` and `#settings-modal` outside `#app-chassis` so `filter` on `#app-chassis` no longer overrides the viewport containing block for `position: fixed`, keeping the bottom control bar locked and preventing double-filtering on `#settings-modal`. Applies the red scotopic filter separately to `#app-chassis` and `#flight-deck-footer`.

## [8.1.1] - 2026-12-05

### Added
- **On-Screen Version Indicator (`index.html`, `src/views/swm-view-chrome.js`, `src/main.js`):** Added `#app-version-badge` pill next to the main header title and `#footer-version` in the footer, dynamically synced to `APP_VERSION` (`v8.1.1`) with build timestamp tooltips via `SWMViewChrome.renderVersion()`.
- **v8.1.1 Regression Tests (`tests/phase3-physics-and-cards.test.js`):** Added tests for LIVE-mode CME cycling, `v8.0.0 -> v8.1.x` saved card layout migration and opt-out persistence, and version indicator rendering.

### Changed
- **Saved Card Layout Migration (`src/core/card-registry.js`):** Updated `_normalizeLayout()` and `createCardRegistry()` so existing users with a saved `v8.0.0` `swm_card_layout_v1` in `localStorage` automatically receive newly added `defaultEnabled: true` cards (`aurora-power`, `sky-watch`) while preserving subsequent manual toggles.
- **Service Worker HTML Navigation (`public/sw.js`):** Switched same-origin HTML navigation requests (`request.mode === 'navigate'`) to network-first with offline cache fallback (`swm-v8.1.1`) so deployments take effect immediately on reload.

### Fixed
- **Active CME Scrolling Preserves LIVE Mode (`src/models/cme-model.js`, `src/main.js`, `src/views/swm-view-chrome.js`):** Stopped `CMEModel.selectEvent()`, `CMEModel.cycleEvent()`, and `handleCycle()` from forcing TEST/SIM mode when pressing the CME navigation arrows (`<` / `>`) in LIVE mode.

## [8.1.0] - 2026-12-05

### Added
- **NOAA HPI & OVATION Aurora Power Card (`src/models/swm-model-aurora.js`, `src/views/swm-view-aurora.js`, `aurora-power` card):** Live Northern/Southern Hemispheric Power Index (GW) telemetry plus local overhead and poleward-horizon OVATION aurora viewing probability.
- **Sky Watch Astronomical Events Card (`src/models/swm-model-astro-events.js`, `src/views/swm-view-astro-events.js`, `sky-watch` card):** Client-side meteor shower peak/ZHR tracker with Moon interference rating, next New/Full Moon countdown, and True Dark Window timing.
- **Dark-Sky Red Night Vision Mode (`#btn-night-vision`, `src/styles/main.css`):** Scotopic red-preserving filter persisted via `safeStorage` (`swm_night_vision`).
- **Offline PWA Support (`public/manifest.webmanifest`, `public/sw.js`, `public/icon.svg`, `index.html`):** Installable web app manifest and network-first Service Worker (`swm-v8.1.0`) with static/API cache fallback under strict CSP (`manifest-src 'self'`, `worker-src 'self'`).
- **Phase 3 Unit Test Suite & Live Fixtures (`tests/phase3-physics-and-cards.test.js`, `tests/fixtures/noaa_hpi.txt`, `tests/fixtures/noaa_ovation_sample.json`):** Verified min-max envelope sparklines, Flare Dial coordinates, geomagnetic North Scope positioning, hemisphere-aware astro horizon labels, deterministic CME sheath/ejecta simulation tape, HPI/OVATION parsers, and Sky Watch computations.

### Changed
- **Space Physics & Telemetry Precision (`src/models/swm-model.js`, `src/views/swm-view-telemetry.js`, `src/views/swm-view-scope.js`, `src/views/swm-view-astro.js`):**
  - Replaced sparkline max-only downsampling with min-max envelope buckets (`downsampleMinMax`) so negative southward $B_z$ spikes are never masked (`P1-5`).
  - Plotted North Scope `YOU` marker using geomagnetic latitude (` degM`) with explicit `display: flex` alignment (`P1-6`).
  - Added deterministic seeded PRNG (`hashStringToSeed`, `createSeededRng`) and CME shock-sheath heating / cold magnetic cloud ejecta thermal profile to `generateScenarioTape()`.
  - Extracted `propagated_time_tag` from NOAA solar wind payload (`NOAA Propagated` vs `L1 Ballistic` fallback).
  - Updated Sun/Moon horizon center labels to be hemisphere-aware (`S` in North, `N` in South) and fixed solar wind temperature unit (` degK` -> `K`).

### Fixed
- **Flare Dial & Kp Night Strip Rendering (`src/views/swm-view-telemetry.js`):** Corrected X-ray Flare Dial semicircle orientation (`180 deg -> 0 deg` left-to-right), added dial indicator needle, and darkened Kp `Night (< -18 deg)` strip color to `#090d16` (`P1-10`).

## [8.0.0] - 2026-12-05

### Added
- **Vite + Compiled Tailwind CSS v4 + Vitest (`package.json`, `vite.config.js`, `index.html`, `src/styles/main.css`):** Replaced runtime CDN Tailwind/SunCalc/Marked scripts with a strict-CSP, offline-ready static bundle (`dist/` with `base: './'`).
- **Reconfigurable Card Registry & Workspace Profiles (`src/core/card-registry.js`):** Added selectable/reorderable cards across Space Weather, Local Weather, and Astronomical Events with saved presets (`Aurora Chase`, `Compact Tactical`, `Local Sky & PWS Foundation`) and JSON layout export/import.
- **GitHub Actions CI & GitHub Pages Workflow (`.github/workflows/ci.yml`):** Automated `check_secrets.py`, `verify_docs.py`, `npm test`, `npm run build`, and `actions/deploy-pages` deployment.
- **Vitest Suite (`tests/sanitize.test.js`, `tests/parsers.test.js`, `tests/views-and-cards.test.js`):** Automated unit & JSDOM tests for API parsers, XSS/CSV security, shockwave animation stability, and Card Registry.
- `doc/critical_design_review.md` (`v1.0.0`) -- Comprehensive Critical Design Review benchmarking `SWM v7.11.0` against `RTK-Rover` and `Magnetic_Field_Scanner` standards.
- `plans/README.md` and `plans/plan_1_swm_hardening_and_modernization.md` (`v1.1.0`) -- Gated roadmap toward `v8.0.0+`.
- `AGENTS.md`, `CONTRIBUTING.md`, `.gitattributes`, `sample.secrets.local`, `scripts/check_secrets.py`, `scripts/install_git_hooks.py`, `scripts/verify_docs.py`, and `tests/fixtures/`.

### Changed
- Migrated all `src/` modules from legacy global scripts + versioned HTML (`Solar Weather Monitor-v7.11.0.html`, `manifesto.js`) into structured ES modules (`src/{config,core,diagnostics,models,styles,utils,views,main.js}`).
- Separated 1 Hz clock & CME countdown updates from dirty-flagged full card renders (`P1-9`), eliminating 1 Hz DOM thrashing.
- Scrubbed exact 14-decimal coordinates from `src/config/swm-config.js` `USER_DEFAULTS` and added optional Browser GPS geolocation button.
- Renamed `images/Solar Weather Monitor - Settings - Diagnstics.png` -> `Diagnostics.png` and fixed broken links in `README.md`.
- Removed dead Gemini AI key/model/UI plumbing (`Option A`) ahead of future opt-in "AI Sky & Aurora Brief" card design.
- Hardened raw data downloads so NASA API keys are never injected into DOM `href` attributes.

### Fixed
- **P0-1 (`src/models/swm-model.js`):** Added dual-schema `parseKpPayload()` supporting NOAA SWPC's object-array JSON format alongside legacy array-of-arrays.
- **P0-2 (`src/utils/time.js`, `src/models/swm-model.js`):** Added `parseUtcTimestamp()` to prevent double-`ZZ` `Invalid Date` errors on ISO-8601 `time_tag` values in `propagated-solar-wind.json`.
- **P0-3 (`src/main.js`, `src/models/swm-model-weather.js`):** Fixed `APP_DEFAULTS` -> `USER_DEFAULTS` typo and replaced truthiness location checks with `Number.isFinite()`.
- **P0-4 (`src/models/swm-model-weather.js`):** Fixed `cloud_cover || 100` turning `0%` clear skies into `100% Obscured (RED)`.
- **P0-5 (`src/views/swm-view-telemetry.js`):** Fixed `renderTacticalHUD()` to use `data.celestial?.isNight` instead of unpopulated `celestialTimes.isNightTime`.
- **P1-1..P1-4 (`src/models/swm-model-solar.js`, `src/models/swm-model-weather.js`):** Filtered GOES X-ray to `0.1-0.8nm` with `0.0` eclipse guard, filtered `solar_regions.json` to latest `observed_date`, selected newest `f107_cm_flux.json` entry, requested `timezone=GMT` from Open-Meteo, and fixed `isStale`.
- **P1-7..P1-10 & Security:** Fixed `startFetchers()` timer leaks, NASA key clearing, `SWMViewChrome.updateOffsetDisplay()`, single `DOMContentLoaded` bootstrap, CSS `--status-color` glow animation, `.you-marker` `display: flex`, `safeStorage` in weather view, XSS escaping (`escapeHtml` / `safeExternalUrl`), CSV formula neutralization (`sanitizeCsvCell`), `URL.revokeObjectURL`, and `CMEView` shockwave DOM node preservation (`P1-9`).

## [7.11.0] - 2025-12-16

### Added
- Initial GitHub baseline (`d2237c4`) converging Core Solar Wind/Kp Monitor, Dual-View CME Radar, Sun/Moon Celestial Cards, North-Scope Horizon Widget, Solar Cycle (`swm-model-solar.js`), Flight Recorder CSV Export (`swm-diagnostics.js`), and Time Machine (`SIM_SCENARIO_TAPE`).
