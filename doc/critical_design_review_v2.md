# Critical Design Review (CDR) `v2.0.0` -- Space Weather Monitor (SWM)

**Document Version:** `v2.0.0`  
**Application Baseline:** `Space Weather Monitor v8.12.0` (`main @ 334af47`)  
**Companion / Historical Baseline:** [`critical_design_review.md`](critical_design_review.md) (`v1.0.0`, `v7.11.0 @ d2237c4`)  
**Review Date:** December 5, 2026  
**Status:** Complete -- Production-Ready (`0` P0); Follow-Up Improvements Scoped as Plan 4 Candidates

---

## 1. Executive Summary & Headline Verdict

Since [CDR `v1.0.0`](critical_design_review.md), **Space Weather Monitor (SWM)** completed `28` engineering commits (`41` total commits on `main`) transitioning from a broken, manually uploaded `v7.11.0` bundle to a Vite-built, CI-deployed **16-card Sky & Space Weather Observatory** (`suncalc` as the single runtime dependency).

| Dimension | `v7.11.0` (`d2237c4`) | `v8.12.0` (`334af47`) | Notes |
| :--- | :---: | :---: | :--- |
| **Operational Readiness** | **BROKEN** (5 P0, 10 P1) | **PRODUCTION-READY** (`0` P0, `3` P1 / `5` P2) | Live telemetry, solar, aurora, weather, and sky subsystems operational |
| **Architecture & Build** | Legacy globals + CDN scripts | **Vite 6 + Tailwind v4 + ES Modules + PWA** | `30` files in `src/` (`9,030` lines); `dist/` JS `223.6 kB`, CSS `59.8 kB`, HTML `26.7 kB`, SW `2.1 kB` |
| **Security & Privacy** | **FAIL** (6 findings) | **PASS (Strong)** | `check_secrets.py`, strict CSP (`script-src 'self'`), `escapeHtml()`, `safeExternalUrl()`, `safeStorage` |
| **Automated Verification** | **FAIL** (`0` tests) | **PASS** (`75/75` tests) | `5` Vitest files (`2,213` lines) + `8` API fixtures + Vite build + secret scan + doc link check |
| **CI / Deployment** | None | **GitHub Actions -> Pages** | `.github/workflows/ci.yml` gates push/PR with `npm run verify` |
| **Docs & Repo Hygiene** | Drifted | **Needs Sync** | Code & tests outpaced [`README.md`](../README.md), [`plans/README.md`](../plans/README.md), and `FLIGHT MANUAL [v2].pdf` |

**Headline Assessment:** Every **P0 (`5/5`)**, **P1 (`10/10`)**, and **Security (`6/6`)** defect recorded in CDR `v1.0.0` is resolved. Remaining items are localized bugs from the rapid `v8.8`-`v8.12` feature sprint (`F-1`-`F-8`), weather NWP vs. live sky truth constraints (`F-3`), view file regrowth past `800` lines, and top-level doc lag.

---

## 2. CDR `v1.0.0` Closure Verification

All `21` tracked defects from CDR `v1.0.0` were re-verified against `src/` at `334af47`:

- **Critical (`P0-1`-`P0-5`) -- `5/5` Closed:**
  - `P0-1` (`swm-model.js`): Dual parser handles both array-of-objects and array-of-arrays NOAA Kp payloads.
  - `P0-2` (`src/utils/time.js`): `parseUtcTimestamp()` normalizes ISO-8601 `...Z`, offset, and space-separated timestamps without double-`ZZ`.
  - `P0-3` (`src/core/store.js`, `src/models/swm-model-weather.js`): Unified generic `USER_DEFAULTS` (`45.0, -70.0`) with `Number.isFinite()` checks.
  - `P0-4` (`src/models/swm-model-weather.js`): Nullish check replaces `cloud_cover || 100`, keeping `0%` skies green.
  - `P0-5` (`src/views/swm-view-telemetry.js`): HUD reads populated `data.celestial.isNight`.
- **High-Severity (`P1-1`-`P1-10`) -- `10/10` Closed:**
  - GOES `0.1-0.8nm` energy filtering + eclipse `> 0` guard (`swm-model-solar.js`); latest `observed_date` sunspots; newest-first F10.7 lookup; Open-Meteo `timezone=GMT`; `downsampleMinMax()` preserving negative southward `Bz` excursions; geomagnetic ` degM` axis alignment + `display: flex` on North Scope; `clearFetchIntervals()` + clearable NASA key; `SWMViewChrome.updateOffsetDisplay()`; persistent SVG `.shockwave-ring` animation (`cme-view.js`); removal of dead Gemini AI / `marked` / runtime `manifesto.js`; fixed `@keyframes glow` `--status-color` CSS; seeded deterministic simulator (`swm-simulator.js`); Kelvin units (`K`) & hemisphere-aware astro labels.
- **Security & Privacy (`S1`-`S6`) -- `6/6` Closed:**
  - Hardcoded personal coordinates scrubbed (`USER_DEFAULTS` `45.0, -70.0`), `escapeHtml()` / `safeExternalUrl()` / `rel="noopener noreferrer"` on external DONKI sinks, NASA API key removed from `<a>` `href` attributes, strict `<meta http-equiv="Content-Security-Policy">` (`index.html`), CSV formula neutralization + `URL.revokeObjectURL()` (`swm-diagnostics.js`), and `localStorage` isolated strictly behind `safeStorage` (`src/utils/storage.js`).
  - Active clone relocated out of cloud-synced storage onto local disk with active `.git/hooks/pre-push` secret scanning (`check_secrets.py`).

---

## 3. Architecture & Module Inventory Summary (`v8.12.0`)

SWM follows **Symmetric MVC** wired from `src/main.js` and `src/core/store.js` into a **16-card layout** managed by `src/core/card-registry.js` (`hero` + `grid` 3x3 + `astro` 2x2 + full-width `sky-panorama`):

- **Data Models (`src/models/`):** `swm-model.js` (`552` LOC), `cme-model.js` (`487` LOC), `swm-star-catalog.js` (`343` LOC), `swm-model-sky.js` (`300` LOC), `swm-model-weather.js` (`294` LOC), `swm-simulator.js` (`155` LOC), `swm-model-solar.js` (`151` LOC), `swm-model-aurora.js` (`108` LOC), `swm-model-astro-events.js` (`102` LOC).
- **Views (`src/views/`):** `swm-view-telemetry.js` (`868` LOC), `swm-view-sky.js` (`865` LOC), `cme-view.js` (`790` LOC), `swm-view-astro.js` (`479` LOC), `swm-view-weather.js` (`410` LOC), `swm-charts.js` (`256` LOC), `swm-view-chrome.js` (`220` LOC), `swm-view-scope.js` (`123` LOC), `swm-view-utils.js` (`123` LOC), `swm-view-aurora.js` (`103` LOC), `swm-view-astro-events.js` (`81` LOC).
- **Core, Controllers & Tooling:** `src/main.js` (`481` LOC), `src/config/swm-config.js` (`376` LOC), `src/core/card-registry.js` (`264` LOC), `src/ui/settings-controller.js` (`249` LOC), `src/core/store.js` (`51` LOC), `src/diagnostics/swm-diagnostics.js` (`62` LOC), `src/utils/{time,sanitize,storage}.js`, `scripts/build_horizon_panorama.py`.

---

## 4. The Good (Architectural Strengths Preserved & Extended)

1. **Zero Inline JS & Clean Symmetric MVC:** `0` inline `on*=` HTML event handlers across `index.html` and `src/`; `localStorage` accessed only via `src/utils/storage.js`; all external URLs checked via `safeExternalUrl()`.
2. **Observatory Feature Depth:**
   - **Tactical HUD (`v8.9.0`):** Calibrated verdict ladder (`BUILDING`, `CHARGING`, `ACTIVE`, `STORM ACTIVE`), forward-looking darkness/sky/moon pills, dynamic `AURORA MLAT` oval reach (` degM`), `L1 -> EARTH` ETA, live `AURORA OVAL` (NOAA HPI GW + OVATION horizon %), and decoupled `selectStrategicHudCme()` `CME WATCH`.
   - **CME Radar & Flight Deck (`v8.7.2`, `v8.10.0`):** `110x110` `Sun -> Earth Hit Cone` bullseye medallion, aligned Ecliptic/Meridional Suns, Option C LIVE-mode scoping (Earth-directed closest impact first + in-transit `MISS`es + 7-day fallback), and semantic segmented Flight Deck buttons with `[Reset]` snap-to-priority cue.
   - **Sky Panorama (`v8.3`-`v8.11.0`):** 18 constellations, interactive 72-bin horizon painter/importer, offline dual-fisheye solar-calibrated panorama CLI (`scripts/build_horizon_panorama.py`), automatic solar/lunar photo lighting grading (`computePhotoLighting`), and upper-sky night fade mask (`#skyPhotoNightMask`).
   - **Weather (`v8.8`-`v8.12.0`):** 4-model Open-Meteo cloud/weather consensus (`GFS/HRRR`, `ECMWF`, `ICON`, `GEM`), model disagreement badge, L/M/H cloud layers, visibility, wind compass/gusts, 12h bar tooltips, and clickable 15-pip egg timer synced to `:00/:15/:30/:45`.
3. **Lean Single-Dependency Supply Chain & Automated Gate:** Only `suncalc` in runtime `dependencies`; every push/PR runs `npm run verify` in GitHub Actions.

---

## 5. Verified Findings in `v8.12.0` (`F-1`-`F-8`)

| ID | Sev | Location | Verified Root Cause & Impact |
| :--- | :---: | :--- | :--- |
| **F-1** | **P1** | `src/views/swm-view-telemetry.js:495-496` | **Dead Clearing Forecast on HUD Sky Pill:** `renderTacticalHUD()` checks `Array.isArray(weatherState.hourlyData)` and calls `computeClearingSummary(weatherState.hourlyData, now)`. `SWMWeatherModel.getState()` exposes `next12hClouds` and pre-computed `clearing` -- never `hourlyData` -- and `computeClearingSummary(current, next12hClouds)` expects two arguments. HUD `* Clears ~HH:MM` / `* til ~HH:MM` never renders. |
| **F-2** | **P1** | `src/main.js:217-276` | **Dirty-Flag Bypass in All 7 Fetchers:** Every fetcher (`runKp`, `runWind`, `runCme`, `runSolar`, `runWeather`, `runHpi`, `runOvation`) calls `store.markDirty(...)` for affected slices, then immediately calls **`tick(true)`** (`forceFull = true`), bypassing `store.consumeDirty()` and forcing a full 16-card DOM + ephemeris + SVG rebuild every 60 s. Changing those calls to `tick(false)` restores selective updates. |
| **F-3** | **P1** | `src/models/swm-model-weather.js:201-253`, `src/config/swm-config.js:122-124` | **Cloud Cover Cadence & Mixed Timebase (*Both* Design Issue & Weather-Source Constraint):** See detailed empirical breakdown below. |
| **F-4** | **P2** | `src/models/swm-model-weather.js` (`generateChaserRating`) | **Unrounded Half-Integer Median in Verdict:** With 4 models, the median can be `X.5%` (e.g., `11.5%`, `2.5%`). The card headline rounds via `Math.round()` (`12% Cloud Cover`), while `generateChaserRating()` prints unrounded `${clouds}%`. |
| **F-5** | **P2** | `src/main.js:236-248`, `src/ui/settings-controller.js:47-51` | **False-Green Footer Timestamps on Failure:** `runCme`, `runSolar`, and `updateLocation()` call `updateFooterTimestamp()` unconditionally even if fetches fail or hit HTTP `429`. |
| **F-6** | **P2** | `src/config/swm-config.js:47`, `src/main.js:280-290` | **Over-Polling Open-Meteo (16x/hr):** Both a 5-min `setInterval` (`LOCAL_WEATHER: 300000`) and 15-min `scheduleWeatherRollover()` run concurrently, firing `4` four-model requests every 15 minutes (`16/hr` instead of `4/hr`). |
| **F-7** | **P2** | All 8 `fetch()` call sites | **Zero Request Timeouts / Cancellation:** No `AbortSignal.timeout()` or `AbortController`. Stalled sockets hang indefinitely, and rapid location edits risk out-of-order overwrites. |
| **F-8** | **P3** | `src/ui/settings-controller.js`, `src/main.js` | **Resolved (`v8.17.0`):** *Previously:* changing coordinates triggered `change` -> `updateLocation()` (fetches weather), and clicking **Save & Refresh** immediately called `startFetchers()` (re-fetching weather). Fixed by skipping weather fetches on name-only edits and passing `{ skipWeather: true }` to `startFetchers()` when coordinates already fetched while the modal was open -- closing `8/8` findings. |

### Deep Dive on `F-3`: Why Cloud Cover Updates Hourly Today (Design vs. Weather Source)

Live API verification against Open-Meteo `/v1/forecast` on December 5, 2026 confirmed **both** an application-design cause (fixable within Open-Meteo) and a physical weather-source limitation:

1. **Design Issue (Fixable in 1 Open-Meteo Call):**
   - When queried with a single model (`?models=ecmwf_ifs025`), Open-Meteo returns `current.interval = 900` (15-minute steps) for all models.
   - However, when queried with **multiple models** (`models=gfs_seamless,ecmwf_ifs025,icon_seamless,gem_seamless`), Open-Meteo omits per-model suffixes in `current=` and returns **only the first model (`gfs_seamless`)**.
   - To obtain 4-model consensus in `v8.12.0`, `parseOpenMeteoResponse()` fell back to `hourly=` (`cloud_cover_<model>`), pinning multi-model `cloud_cover`, `L/M/H` layers, and `weather_code` to **60-minute steps**, while `current.time`, temp, wind, and the 15-pip egg timer still stepped every **15 minutes** (`Mixed Timebase`).
   - **Empirical Fix:** Live probing confirmed Open-Meteo's **`minutely_15=`** parameter **does** return per-model suffixed **15-minute arrays** across `gfs_seamless`, `ecmwf_ifs025`, `icon_seamless`, and `gem_seamless` for `cloud_cover`, `cloud_cover_low`, `cloud_cover_mid`, `cloud_cover_high`, `weather_code`, and `precipitation` (`visibility` is populated on `gfs_seamless`). For example, a live `45.0, -70.0` `minutely_15` check showed `gfs_seamless=14%` low cloud vs. `ecmwf_ifs025=95%`, `icon_seamless=96%`, and `gem_seamless=100%` -- demonstrating how `minutely_15=` preserves 15-minute cadence *without* losing multi-model consensus.
2. **Weather-Source Constraint (Model Interpolation vs. Real Sky Observations):**
   - **Cadence vs. Model Refresh:** Among the 4 models, only **NOAA HRRR** (inside `gfs_seamless` over CONUS) outputs native 15-minute steps and re-runs hourly. Global NWP models (**ECMWF IFS 0.25 deg**, **ICON**, **GEM**) run natively on 1-3 hour outputs updated every ~6 hours (`00Z/06Z/12Z/18Z`); Open-Meteo temporally interpolates their `minutely_15=` series between hourly points.
   - **Forecast vs. Observed Truth:** As seen live on December 5, NWP forecasts can miss localized drizzle or thin overcast even across all 4 models. Choosing the right sky source depends on the use case:

| Source | Cadence / Latency | Strengths | Constraints |
| :--- | :--- | :--- | :--- |
| **Open-Meteo `minutely_15=` (4-Model Consensus)** | 15-min steps (HRRR native CONUS; global models interpolated from 1-6h runs) | Global coverage, zero API key, 12h clearing trend, exposes model spread | NWP forecast, not live sky sensor; can miss local stratus/drizzle |
| **NWS / METAR Stations (`api.weather.gov`)** | Real laser ceilometer + present weather (`SPECI` immediate updates on changes, routine 5-60 min) | Ground-truth cloud bases (`FEW`/`SCT`/`BKN`/`OVC`) and active drizzle/rain | US focus (`api.weather.gov`); requires CSP + SW allowlist; airport-specific vs. backyard |
| **Satellite IR / GOES Cloud Products** | 5-10 min real top-down radiance | Sees actual cloud decks between airports | Image/tile processing complexity; thin cirrus & warm low fog caveats |

---

## 6. Security & Privacy Notes

- **Low -- API Key in Service Worker Cache Key (`public/sw.js:28-41`):** Responses for `api.nasa.gov` are cached under the full URL (which includes `?api_key=...`). Skip SW caching when a non-demo `api_key` is present or strip the key query parameter from cache keys.
- **Accepted -- Inline Style CSP (`index.html:7`):** `style-src 'self' 'unsafe-inline'` supports dynamic telemetry hex styles, tooltip `left:` positioning, and panorama CSS filters while keeping `script-src 'self'` strict.
- **Low -- Named Origin Town (`README.md:9`):** References a specific Maine town as origin history; safe and non-GPS, though worth making generic if strict privacy uniformity is preferred across all docs.

---

## 7. Architecture, Testing & Documentation Debt

1. **Monolithic View Regrowth:** `swm-view-telemetry.js` (`868` LOC), `swm-view-sky.js` (`865` LOC), and `cme-view.js` (`790` LOC) exceed ideal single-responsibility module size (`< 500` LOC).
2. **Test Suite Organization & Noise (`tests/plan2-card-ux.test.js`):** Grown to `1,084` lines with `v8.8.1`-`v8.12.0` `describe` blocks nested inside `v8.8.0`; top-level `swm-view-sky.js` storage reads emit `~20 KB` of jsdom stderr trace noise per run without a test `setupFiles` localStorage polyfill; no ESLint/coverage/Playwright headless smoke test in CI.
3. **Node Deprecation Warning (`scripts/verify.mjs:16-17`):** `spawnSync(..., { shell: true })` triggers Node `DEP0190`.
4. **Documentation & Manifest Drift:**
   - [`README.md`](../README.md) still highlights `v7.11.0`, references deleted `manifesto.js` & `Golden Session` protocol, and links pre-`v8` screenshots / `FLIGHT MANUAL [v2].pdf`.
   - [`plans/README.md`](../plans/README.md) still had [`plan_1_swm_hardening_and_modernization.md`](../plans/archive/plan_1_swm_hardening_and_modernization.md) marked **`Draft / Awaiting Sign-Off`** despite completion through Phase 3.
   - `src/config/swm-config.js` `MODULE_MANIFEST` hardcodes stale module versions (`v8.0.0`-`v8.1.1`) and omits `src/utils/`; `src/styles/main.css:78-81` retains dead `.btn-ai` / `.dynamic-time` CSS; `0` annotated SemVer Git tags exist.

---

## 8. Quantitative Scorecard (`v7.11.0` -> `v8.12.0`)

| Subsystem | `v7.11.0` | `v8.12.0` | Key Next Action |
| :--- | :---: | :---: | :--- |
| **Core Live Telemetry (Kp / Wind)** | FAIL (`0/2`) | **PASS** | Add fetch timeouts (`F-7`); fix `tick(true)` (`F-2`) |
| **Solar Cycle (`swm-model-solar.js`)** | FAIL (`0/3`) | **PASS** | Return success boolean to gate footer stamp (`F-5`) |
| **Weather & HUD Viewing Gate** | FAIL | **PARTIAL-PASS** | Switch nowcast to multi-model `minutely_15=` (`F-3`), fix HUD clearing (`F-1`), round `%` (`F-4`), cut polling (`F-6`) |
| **CME Radar & Flight Deck** | PARTIAL | **PASS** | Option C scoping + segmented controls shipped |
| **Sky Panorama & Astro Cards** | N/A | **PASS** | Auto day/night lighting + horizon CLI shipped |
| **Security & Privacy Hygiene** | FAIL | **PASS** | Strip `api_key` from SW cache keys |
| **Testing & CI Automation** | FAIL (`0`) | **PASS** (`75/75`) | Clean jsdom storage noise, split `plan2-card-ux.test.js`, fix `DEP0190` |
| **Docs & Release Hygiene** | IMPROVING | **DRIFTED** | Sync `README.md`, `plans/README.md`, `MODULE_MANIFEST`, tag releases |

---

## 9. Suggested Next Roadmap (`Plan 4` Candidates)

> [!NOTE]
> **Update (`v8.20.6`):** **Plans 4-6 are Complete & Archived** under [`../plans/archive/`](../plans/archive/README.md) (Plan 4 closed `8/8` CDR `v2.0.0` findings at `v8.17.0`; Plan 5 delivered full Ecowitt PWS integration through `v8.20.6`; Plan 6 Wave A delivered the Weather Radar & GOES Satellite card at `v8.18.2`).

1. **Wave A -- Quick Accuracy, Nowcast & Perf Fix (`v8.13.0` -- Complete):**
   - Switch `SWMWeatherModel` nowcast extraction to Open-Meteo `minutely_15=` multi-model consensus (`forecast_minutely_15=2`) so 4-model cloud cover steps every 15 minutes in sync with the egg timer (`F-3`).
   - Fix `renderTacticalHUD()` clearing pill (`next12hClouds` / `weatherState.clearing`, `F-1`), restore `tick(false)` in fetcher callbacks (`F-2`), round `generateChaserRating()` cloud percentage (`F-4`), gate `updateFooterTimestamp()` on `ok` (`F-5`), stop duplicate 5-min weather polling (`F-6`), and add `AbortSignal.timeout(15000)` (`F-7`).
2. **Wave B -- Repo, Test & Doc Sync (`v8.14.0` -- Complete):** Tracked sanitized `.agents/` (`hyper-context-anchor.md`, `session_handoff.md`, `archive/`) and 3 `.agents/skills/` runbooks, updated `AGENTS.md`, synced `README.md`, `plans/README.md`, `MODULE_MANIFEST`, stripped dead `.btn-ai`/`.dynamic-time` CSS, fixed `verify.mjs` `DEP0190`, expanded `verify_docs.py`, silenced jsdom `localStorage` test spam (`tests/setup.js`), split `plan2-card-ux.test.js`, scrubbed `api_key` params in `public/sw.js`, and tagged `v8.1.0`-`v8.14.0`.
3. **Wave C -- Observed Ground Truth (`v8.15.0` -- Complete):** Added nearest US **NWS/METAR (`api.weather.gov`)** airport observation row & discrepancy alerts on Viewing Conditions/HUD plus an auto-expiring 2-hour manual `"Report Local Sky"` override (`tests/plan4-wave-c.test.js`).
4. **Wave D -- Structural Refactor & Lint Gate (`v8.16.0` -- Complete):** Extracted `swm-view-hud.js` (`443` LOC) from `swm-view-telemetry.js` (`450` LOC) and `swm-view-sky-editor.js` (`476` LOC) from `swm-view-sky.js` (`479` LOC), and wired **ESLint 9** (`eslint.config.js`) into `npm run verify`.

---

## Cross-References

- [`critical_design_review.md`](critical_design_review.md) -- Baseline CDR `v1.0.0` (`v7.11.0`)
- [`../plans/README.md`](../plans/README.md) -- Engineering Plans Index
- [`../plans/plan_1_swm_hardening_and_modernization.md`](../plans/archive/plan_1_swm_hardening_and_modernization.md) -- Hardening & Modernization Plan (Archived)
- [`../plans/plan_2_card_ux_and_observatory_polish.md`](../plans/archive/plan_2_card_ux_and_observatory_polish.md) -- Card UX & Observatory Polish (`v8.5.0`-`v8.7.0`, Archived)
- [`../plans/plan_3_cme_list_and_flight_deck_polish.md`](../plans/archive/plan_3_cme_list_and_flight_deck_polish.md) -- LIVE CME List & Flight Deck Polish (`v8.10.0`, Archived)
- [`../plans/plan_4_cdr_v2_remediation.md`](../plans/archive/plan_4_cdr_v2_remediation.md) -- CDR `v2.0.0` Remediation (`v8.13.0`-`v8.16.0`, Archived)
- [`../plans/archive/plan_5_ecowitt_pws_integration.md`](../plans/archive/plan_5_ecowitt_pws_integration.md) -- Ecowitt PWS Integration (`v8.19.0`-`v8.20.6`, Archived)
- [`../plans/archive/plan_6_weather_radar_and_satellite.md`](../plans/archive/plan_6_weather_radar_and_satellite.md) -- Weather Radar & GOES Satellite (`v8.18.2`, Archived)
- [`../README.md`](../README.md) -- Project Overview
