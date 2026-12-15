# Plan 4: CDR `v2.0.0` Remediation & Sky Truth Enhancements

**Status:** Complete (`v8.16.0`)  
**Source Audit:** [`../../doc/critical_design_review_v2.md`](../../doc/critical_design_review_v2.md) (`v2.0.0`)  
**Baseline:** `main @ 334af47` (`v8.12.0`)

---

## Execution Waves

### Wave A (`v8.13.0`) -- Quick Accuracy, Nowcast Cadence, Perf & Stability Sweep [PASS] Complete

- **`F-7` Request Timeouts (`src/utils/network.js`, all 8 `fetch()` sites):** Added `fetchWithTimeout()` (`15s` default `AbortController` timeout + caller signal forwarding) across `swm-model.js`, `cme-model.js`, `swm-model-solar.js`, `swm-model-aurora.js`, `swm-model-weather.js`, and `settings-controller.js`.
- **`F-3` 15-Minute Multi-Model Weather Consensus (`src/config/swm-config.js`, `src/models/swm-model-weather.js`, `src/views/swm-view-weather.js`):** Queried Open-Meteo `minutely_15=` alongside `hourly=` so `cloud_cover`, `L/M/H` layers, `weather_code`, wind direction (via circular mean), and precipitation consensus step every 15 minutes (`forecast_minutely_15=4`) in sync with the 15-pip egg timer; added fetch sequence guard against out-of-order location updates and cadence tooltip metadata.
- **`F-4` Verdict Rounding (`src/models/swm-model-weather.js`):** Rounded half-integer ensemble cloud medians cleanly in `generateChaserRating()` (`Obscured` / `Partial View Risk`).
- **`F-1` Tactical HUD Clearing Pill (`src/views/swm-view-telemetry.js`):** Fixed HUD lookup to read `weatherState.clearing` / `weatherState.next12hClouds` (`computeClearingSummary(currentWeather, trendPoints)`) instead of nonexistent `weatherState.hourlyData`.
- **`F-2`, `F-5`, `F-6` Fetch Scheduling & Timestamp Integrity (`src/main.js`, `src/models/swm-model-solar.js`, `src/models/cme-model.js`, `src/ui/settings-controller.js`):** Changed background fetcher callbacks from `tick(true)` to `tick(false)` to restore dirty-flag selective rendering; gated `ts-cme-raw`, `ts-solar`, and location-change `ts-weather` footer timestamps on actual fetch success; increased `CONFIG.REFRESH_RATES.LOCAL_WEATHER` to `1800000` (30m fallback alongside 15m rollover sync).
- **Gate (`v8.13.0`):** `tests/plan4-wave-a.test.js`, full `npm run verify`, and live Open-Meteo `minutely_15` smoke check.

### Wave B (`v8.14.0`) -- Repo, Test & Doc Sync [PASS] Complete

- **Cross-Project `.agents/` & Skills Support (Option A -- tracked sanitized `.agents/`):**
  - Added `.agents/hyper-context-anchor.md` *(hyphens, no YAML frontmatter)* and `.agents/session_handoff.md` *(underscore, no YAML frontmatter)* plus `.agents/archive/README.md` matching `RTK_Rover` conventions, gated cleanly by `scripts/check_secrets.py`.
  - Created all 3 repo-local skills under `.agents/skills/`: `swm-release-verify`, `swm-horizon-panorama`, and `swm-api-diagnostics`.
  - Updated `AGENTS.md` with session start/wrap-up links, `.agents/skills/` index, Tiered Documentation Sync Cadence, Model-Transition Rule Audit, Code Preservation & Chat Token Discipline, and the Escalation Gate.
- **Security, Tooling & Test Hygiene:**
  - Scrubbed sensitive query params (`api_key`, `apikey`, `key`, `token`) via `toSafeCacheKey()` in `public/sw.js`.
  - Replaced `{ shell: true }` in `scripts/verify.mjs` to eliminate Node `DEP0190`; expanded `scripts/verify_docs.py` (`v1.1.0`) to check all 16 active Markdown docs, plans, `.agents/`, and skill files.
  - Added `tests/setup.js` in `vite.config.js` to provide in-memory `localStorage` cleanly without Node/jsdom `[Storage]` stderr warnings; un-nested and split `tests/plan2-card-ux.test.js` (`34` tests) across `plan2-card-ux.test.js` (`16`), `weather-viewing-conditions.test.js` (`7`), `hud-and-plan3-cme.test.js` (`8`), and `sky-photo-lighting.test.js` (`3`), plus `tests/plan4-wave-b.test.js` (`3`).
- **Docs, Manifest, CSS & Tags:** Synced `README.md`, `plans/README.md` (`Plan 1` marked Complete), `src/config/swm-config.js` `MODULE_MANIFEST` (`30` modules at `APP_VERSION`), stripped dead `.btn-ai` / `.dynamic-time` rules from `src/styles/main.css`, and cut annotated SemVer tags `v8.1.0`-`v8.14.0`.

### Wave C (`v8.15.0`) -- Observed Sky Ground Truth [PASS] Complete

- **Nearest US NWS/METAR Observation (`src/models/swm-model-weather.js`, `src/views/swm-view-weather.js`):** Queries `api.weather.gov` (`/points/{lat},{lon}` rounded 4 decimals -> `/stations?limit=3` -> `/observations/latest` with CORS-safelisted `Accept: application/geo+json`, 3-station empty-AWOS fallback, per-location cache, and non-US HTTP `404` caching). Parses ceilometer cloud layers, ceiling height, relative age, fog/precipitation, and NWP spread divergence (`>= 35` pts or missed precip) into a compact `METAR` telemetry row and verdict escalation (`<= 100 km`, `< 75 m`).
- **2-Hour Manual `"Report Local Sky"` Override (`src/views/swm-view-weather.js`, `src/main.js`, `src/config/swm-config.js`):** Added `Report Sky` inline preset picker (`Clear`, `Partly`, `Cloudy`, `Precip`, `Auto`) persisted in `swm_manual_sky_v1` with 2-hour TTL auto-expiry and highest verdict precedence.
- **Tactical HUD, CSP, SW & Verification:** Surfaced manual reports and diverging METAR alerts on the Tactical HUD sky pill (`swm-view-telemetry.js`), added `api.weather.gov` to CSP `connect-src` (`index.html`) and `API_HOSTS` (`public/sw.js`), and added `8` unit/DOM tests in `tests/plan4-wave-c.test.js`.

### Wave D (`v8.16.0`) -- Structural Refactor & ESLint Gate [PASS] Complete

- **View Module Splits (`< 500` LOC each, 100% Backwards-Compatible):**
  - Extracted `src/views/swm-view-hud.js` (`443` LOC) from `src/views/swm-view-telemetry.js` (`450` LOC) with re-exports preserving every caller contract.
  - Extracted `src/views/swm-view-sky-editor.js` (`476` LOC) from `src/views/swm-view-sky.js` (`479` LOC), relocating editor state storage, wrapped horizon bin interpolation, photo lighting/downscale, and editor listener bindings cleanly.
  - Registered `hud-view` and `sky-editor-view` in `src/config/swm-config.js` `MODULE_MANIFEST` (`32` total entries at `APP_VERSION`).
- **ESLint 9 Static Analysis Gate (`eslint.config.js`, `scripts/verify.mjs`, `.github/workflows/ci.yml`):** Installed `eslint@^9`, `@eslint/js@^9`, and `globals`; added flat config enforcing classic `sourceType: 'script'` on `public/sw.js`; wired `npm run lint` into `npm run verify` and CI; resolved pre-existing `cme-view.js` (`viewH`) and `swm-model-sky.js` (`upper`) lint findings (`0` errors, `0` warnings).
- **Regression Coverage:** Added `tests/plan4-wave-d.test.js` (`3` tests verifying identity re-exports, wrapped horizon bin painting, photo/editor helpers, `< 550`-LOC structural bounds, and ESLint config/script wiring).
