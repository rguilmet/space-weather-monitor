# Plan 4: CDR `v2.0.0` Remediation & Sky Truth Enhancements

**Status:** Wave A Complete (`v8.13.0`) • Waves B–D Planned  
**Source Audit:** [`../doc/critical_design_review_v2.md`](../doc/critical_design_review_v2.md) (`v2.0.0`)  
**Baseline:** `main @ 334af47` (`v8.12.0`)

---

## Execution Waves

### Wave A (`v8.13.0`) — Quick Accuracy, Nowcast Cadence, Perf & Stability Sweep ✅ Complete

- **`F-7` Request Timeouts (`src/utils/network.js`, all 8 `fetch()` sites):** Added `fetchWithTimeout()` (`15s` default `AbortController` timeout + caller signal forwarding) across `swm-model.js`, `cme-model.js`, `swm-model-solar.js`, `swm-model-aurora.js`, `swm-model-weather.js`, and `settings-controller.js`.
- **`F-3` 15-Minute Multi-Model Weather Consensus (`src/config/swm-config.js`, `src/models/swm-model-weather.js`, `src/views/swm-view-weather.js`):** Queried Open-Meteo `minutely_15=` alongside `hourly=` so `cloud_cover`, `L/M/H` layers, `weather_code`, wind direction (via circular mean), and precipitation consensus step every 15 minutes (`forecast_minutely_15=4`) in sync with the 15-pip egg timer; added fetch sequence guard against out-of-order location updates and cadence tooltip metadata.
- **`F-4` Verdict Rounding (`src/models/swm-model-weather.js`):** Rounded half-integer ensemble cloud medians cleanly in `generateChaserRating()` (`Obscured` / `Partial View Risk`).
- **`F-1` Tactical HUD Clearing Pill (`src/views/swm-view-telemetry.js`):** Fixed HUD lookup to read `weatherState.clearing` / `weatherState.next12hClouds` (`computeClearingSummary(currentWeather, trendPoints)`) instead of nonexistent `weatherState.hourlyData`.
- **`F-2`, `F-5`, `F-6` Fetch Scheduling & Timestamp Integrity (`src/main.js`, `src/models/swm-model-solar.js`, `src/models/cme-model.js`, `src/ui/settings-controller.js`):** Changed background fetcher callbacks from `tick(true)` to `tick(false)` to restore dirty-flag selective rendering; gated `ts-cme-raw`, `ts-solar`, and location-change `ts-weather` footer timestamps on actual fetch success; increased `CONFIG.REFRESH_RATES.LOCAL_WEATHER` to `1800000` (30m fallback alongside 15m rollover sync).
- **Gate (`v8.13.0`):** `tests/plan4-wave-a.test.js`, full `npm run verify`, and live Open-Meteo `minutely_15` smoke check.

### Wave B — Repo, Test & Doc Sync *(Planned)*

- **Cross-Project `.agents/` Support (from `RTK-Rover`):**
  - Add `.agents/hyper-context-anchor.md`: compact, stable architectural and operational anchor for cold-start sessions (Symmetric MVC data flows, card registry layout, API endpoints/cadences, verification commands, Windows PowerShell 5.1 shell notes, privacy rules, and live invariants).
  - Add `.agents/session-handoff.md`: rolling end-of-session checkpoint tracking current release/commit baseline, recently completed work, active plan wave, open issues/decisions, and next-session pickup prompt (survives usage resets, model switches, and new chats).
  - Update `AGENTS.md` to reference reading `.agents/hyper-context-anchor.md` + `.agents/session-handoff.md` at session start and refreshing `.agents/session-handoff.md` at wrap-up, matching the cross-project layout in `RTK-Rover` (mirror exact headings/frontmatter if the `RTK-Rover/.agents/` template path is provided at execution time).
  - Ensure `.agents/*.md` is tracked cleanly in Git (not excluded by `.gitignore`), scanned by `scripts/check_secrets.py` (zero API keys, personal GPS coordinates, or local filesystem paths), and checked by `scripts/verify_docs.py`.
- Sync `README.md`, `plans/README.md` (`Plan 1` completion status), and `src/config/swm-config.js` `MODULE_MANIFEST`.
- Strip dead `.btn-ai` / `.dynamic-time` CSS from `src/styles/main.css`.
- Strip `api_key` query parameters from `public/sw.js` cache keys; resolve Node `DEP0190` in `scripts/verify.mjs`; silence jsdom `localStorage` test stderr spam with Vitest `setupFiles`; un-nest/split `tests/plan2-card-ux.test.js`; create annotated SemVer Git tags.

### Wave C — Optional Observed Sky Ground Truth *(Planned)*

- Add nearest **NWS/METAR (`api.weather.gov`)** airport observation line on Viewing Conditions (real ceilometer clouds & active drizzle/rain missed by NWP models) and/or a manual `"Report Local Sky"` override.

### Wave D — Structural Refactor *(Planned)*

- Split `src/views/swm-view-telemetry.js` (`868` LOC → extract HUD module) and `src/views/swm-view-sky.js` (`865` LOC → extract editor/photo module); add ESLint to `npm run verify`.
