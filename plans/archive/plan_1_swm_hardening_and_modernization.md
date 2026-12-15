# Plan 1: Space Weather Monitor Hardening, Live API Recovery & Modernization

> [!NOTE]
> **Status:** Active Execution Plan (`v1.1.0` -- All 5 Decisions Approved)  
> **Baseline:** `Space Weather Monitor v7.11.0` (`main @ d2237c4`)  
> **Source Audit:** [`../../doc/critical_design_review.md`](../../doc/critical_design_review.md) (`v1.0.0`, December 5, 2026)  
> **Target Release:** `v8.0.0` (Vite + Compiled Tailwind + Vitest + Reconfigurable Card Architecture + GitHub Pages)

---

## 1. Objectives & Traceability

This plan resolves every verified **P0**, **P1**, **Security**, and **Collaboration/Process** finding from the December 5, 2026 Critical Design Review while preserving SWM's strongest architectural assets: Symmetric MVC separation, Single-Stream Time Machine, Shue (1998) magnetopause standoff modeling, dual CME radar, and Flight Recorder CSV export.

**Long-Term Product Direction:** Evolve SWM toward a **Personal Weather Station (PWS) & Sky Observatory Dashboard** combining Local Weather, Space Weather Monitoring, and Active/Upcoming Astronomical Events through a **reconfigurable collection of selectable cards** usable both standalone (mobile/GitHub Pages) and as a dedicated PC dashboard.

---

## 2. Phased Execution Roadmap

### Phase 0 -- Repository Hygiene, Security Gates & Collaboration Baseline
**Addresses:** CDR Sections 5 & 6 (Git/docs drift, Google Drive `.git` hazard, missing secrets scanner, public GPS coordinates, legacy web-chat protocol debt)

1. **Relocate Active Working Clone (Approved):**
   * Keep the `<Google-Drive-archive>` copy strictly for backups/exports, and develop from a fast local NTFS workspace (`<local-dev-dir>/space-weather-monitor`) to eliminate Google Drive Desktop `.git/index.lock` and sync-conflict hazards.
2. **Repository Standards & Documentation:**
   * Update `.gitignore` (Windows, Node/Python test caches, `.secrets.local`, `playwright-report/`, local overrides) and add `.gitattributes` (consistent LF normalization for source/scripts/markdown).
   * Add `CHANGELOG.md` (backfilling `v7.11.0` baseline), `CONTRIBUTING.md`, and `AGENTS.md` (distilling the timeless architectural principles from `src/manifesto.js` and `protocol/Golden Session Startup Prompt-v2.0.3.md`).
   * Retain `protocol/` and `examples/` in an archive or clearly mark them as historical December 2025 artifacts.
   * Fix [`README.md`](../../README.md): replace broken `google.com/search?q=...` links with relative links to `doc/FLIGHT MANUAL [v2].pdf` and `LICENSE`, fix installation instructions (`src/` multi-file or GitHub Pages URL), update copyright/roadmap, and fix the `Diagnstics.png` image typo (renaming `images/Solar Weather Monitor - Settings - Diagnstics.png` -> `Diagnostics.png`).
3. **Secrets & Privacy Gate (Ported from `RTK-Rover` / `Field_Instrument_Core`):**
   * Add `scripts/check_secrets.py`, `scripts/install_git_hooks.py`, and `sample.secrets.local`, tuned to catch Gemini/NASA API keys, private coordinates, Windows `C:\Users\...` paths, and `file:///` URIs before push.
   * Scrub exact 14-decimal coordinates and location label from `src/swm-config.js` (`USER_DEFAULTS`), replacing them with a generic regional/educational placeholder (e.g., `0.0, 0.0` or `"Observatory Default (Set Location)"` + optional Browser Geolocation / `localStorage` persistence).

* **Verification Gate 0:**
  * `python scripts/check_secrets.py` passes with exit code `0`.
  * `pre-push` git hook installed and verified.
  * `README.md` has zero broken local links.

---

### Phase 1 -- Emergency Stabilization & Live API Schema Resilience
**Addresses:** `P0-1..P0-5`, `P1-1..P1-4`, `P1-7`, `P1-8`, `P1-10` (solar stale flag, manifest omission, duplicate init)

1. **NOAA SWPC Parser Hardening (`src/swm-model.js`):**
   * **`P0-1` (Kp Forecast):** Support both current NOAA object-array format (`[{time_tag, kp, observed, noaa_scale}]`) and legacy header-row array-of-arrays format behind a clean normalizer helper.
   * **`P0-2` (Solar Wind Timestamps):** Replace fragile `.replace(' ', 'T') + 'Z'` with a dedicated `parseUtcTimestamp()` helper that handles ISO-8601 strings already ending in `Z` or offsets as well as legacy space-separated timestamps.
2. **Location, Weather & Night Gate Fixes (`src/swm-controller.js`, `src/swm-model-weather.js`, `src/swm-view-telemetry.js`):**
   * **`P0-3`:** Fix `APP_DEFAULTS` -> `USER_DEFAULTS` reference in `_hydrateLocation()`, and replace truthiness checks (`!lat || !lon`) in `swm-model-weather.js` with `Number.isFinite()` checks so `0 deg` Equator/Prime Meridian coordinates work properly.
   * **`P0-4`:** Change `current.cloud_cover || 100` to `current.cloud_cover ?? 100` (and guard `wind_speed_10m ?? 0`).
   * **`P0-5`:** Pass `Boolean(data.celestial?.isNight)` into `getPersonalizedAuroraStatus()` instead of unused `celestialTimes.isNightTime`, and remove dead `celestialTimes` global from `swm-config.js`.
3. **Solar Cycle Model Fixes (`src/swm-model-solar.js`, `src/swm-view-chrome.js`, HTML):**
   * **`P1-1`:** Filter GOES `xrays-1-day.json` strictly to `energy === '0.1-0.8nm'`, ignore/null-guard `flux <= 0` eclipse dropouts (falling back to last positive reading for current flare class while keeping gap awareness), and compute 1-hour trend by actual timestamp delta (`>= 3600000 ms`) rather than index `-60`.
   * **`P1-2`:** Filter `solar_regions.json` to the most recent `observed_date` before summing active sunspots and ranking top active regions.
   * **`P1-3`:** Sort `f107_cm_flux.json` chronologically by `time_tag` (or select max timestamp) rather than assuming `[length - 1]` is newest.
   * **`P1-10`:** Set `state.isStale = true` unless at least one solar stream succeeds; add `swm-model-solar.js` to the Manifest modal and `SWMViewChrome.renderManifest()`.
4. **Open-Meteo Timezone & Controller Lifecycle (`src/swm-config.js`, `src/swm-model-weather.js`, `src/swm-controller.js`, HTML):**
   * **`P1-4`:** Add `timezone=GMT` to `WEATHER_CONFIG.PARAMETERS` and parse Open-Meteo timestamps explicitly as UTC (`Z`) so hourly matching is timezone-independent.
   * **`P1-7`:** Track active `setInterval` IDs in `TimeManager` and clear them before restarting fetchers in `saveSettings()`; allow clearing API keys when inputs are emptied; remove duplicate startup calls in `SWMSolarModel.init()` and `SWMWeatherModel.startFetchLoop()`.
   * **`P1-8`:** Fix `updateOffsetDisplay()` -> `SWMViewChrome.updateOffsetDisplay(TimeManager.offset)` inside `handleCycle()`.
   * **`P1-10` (Init Race):** Remove duplicate `<body onload>` and `window.addEventListener('load')` wrappers; standardize on a single `DOMContentLoaded` bootstrap.

* **Verification Gate 1:**
  * Saved live JSON snapshots (`tests/fixtures/*.json`) from NOAA Kp, Solar Wind, GOES X-ray, Regions, F10.7, DONKI, and Open-Meteo pass all parser assertions.
  * `0%` cloud cover evaluates to `'green'` (`Optimal Sky: Clear & Calm.`).
  * Nighttime SunCalc state evaluates HUD status as night (`UNLIKELY` / `ACTIVE` without `(Day)`).
  * Saving settings 5 times does not multiply network polling timers.

---

### Phase 2 -- Security, Vite + Tailwind Build, Reconfigurable Card Architecture & Rendering Modernization
**Addresses:** CDR Section 5 (XSS, key leakage, CSV injection, CDN/SRI/CSP, `localStorage` boundary), `P1-9` (1 Hz DOM thrashing + shockwave reset), `P1-10` (dead AI removal, dead chrome selectors, versioned filename), **Decisions 2-4**

1. **Vite + Compiled Tailwind CSS + Card Registry Architecture (Decision 3 -- Option B):**
   * Scaffold `package.json`, `vite.config.js` (relative `./` base so the same `dist/` bundle runs on GitHub Pages AND local PC/LAN servers), Tailwind CSS compilation into `src/styles/main.css` (removing `cdn.tailwindcss.com`), and `vitest` configuration.
   * Rename `src/Solar Weather Monitor-v7.11.0.html` -> root `index.html` and migrate all modules from global `var`/IIFE namespaces to native **ES Modules** (`src/`), eliminating implicit globals (`window.userLocation`, `isSimulationMode`, `currentTimezone`) in favor of explicit reactive state store subscriptions.
   * Introduce a **Card Registry + Layout Profile** system: each widget registers with `{ id, category, title, defaultSize, render() }` across categories (`Space Weather`, `Local Weather / PWS`, `Astronomical Events`, and future `AI Summary`), allowing users to toggle/reorder cards and save named workspace profiles (*Aurora Chase*, *Daily Weather*, *Sky Watch*, *Kiosk*) in `localStorage` with JSON export/import.
2. **Decoupled Render Loop (`P1-9`):**
   * Separate the **1 Hz Clock/Countdown ticker** (updates only `#header-clock`, CME `T-xx:xx` text, and time-sensitive arcs) from **Data-Dirty Renders** (re-renders telemetry cards, sparklines, and CME radar geometry only when model revisions, mode, sim time, or settings change).
   * Preserve `<circle class="shockwave-ring">` elements across ticks (toggling visibility/attributes rather than destroying DOM nodes) so 2-second shockwave animations play smoothly.
3. **Security & Safe Persistence Hardening:**
   * Create `src/utils/sanitize.js` with `escapeHtml()` and `safeExternalUrl()` (`https:` allowlist); apply to every dynamic string rendered into `innerHTML` (especially NASA DONKI `note`, `activityID`, `sourceLocation`, `link` with `rel="noopener noreferrer"`).
   * Replace inline `onclick="..."` HTML attributes with delegated/programmatic event listeners so a strict **Content Security Policy (`CSP`)** (`script-src 'self'`, no `'unsafe-inline'`) can be enforced.
   * Remove NASA API key injection from DOM `<a href>` attributes (`updateRawDataLinks()` / `setupFooterLinks()`); fetch raw payloads on demand via `fetch()` or link to key-free documentation/endpoints.
   * Harden `swm-diagnostics.js`: prefix spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) with `'` before CSV quoting, and call `URL.revokeObjectURL(url)` after triggering downloads.
   * Route `swm-view-weather.js` unit persistence through `safeStorage`.
   * Bundle `suncalc` locally via `npm` so core celestial math works 100% offline.
4. **Dead Gemini AI Baseline Removal + Future Plug-In Card Spec (`P1-10`, Decision 2 -- Option A):**
   * Remove dead Gemini key/model/UI plumbing and `marked.min.js` cleanly in Phase 1/2 (`Option A`).
   * Reserve a plug-in **"AI Sky & Aurora Brief" Card** specification for Phase 3/5: an opt-in, button-triggered summary card that synthesizes active **Local Weather** (cloud cover, wind, visibility), **Space Weather** ($K_p$, $B_z$, solar wind, inbound CMEs), and **Astronomical Events** (twilight, Moon Veil, upcoming celestial events) into a viewing-likelihood brief, sanitized with `DOMPurify` (using either BYOK Gemini or a future local PWS/PC hub proxy).
5. **GitHub Pages Static Deployment (Decision 4 -- Option A):**
   * Configure `.github/workflows/ci.yml` to build `dist/` with Vite and deploy to `https://rguilmet.github.io/space-weather-monitor/` via `actions/deploy-pages` on pushes to `main`.

* **Verification Gate 2:**
  * `npm run build` succeeds cleanly with zero warnings; `dist/` works identically via `vite preview` and GitHub Pages.
  * Strict CSP header/meta tag passes with zero browser console CSP violations.
  * XSS payload test string in mock DONKI `note` renders as literal text, never executable HTML.
  * CSV export test verifies formula-injection neutralization (`=CMD|...` -> `'=CMD|...`).
  * Shockwave animation runs continuously without 1 Hz reset.

---

### Phase 3 -- Space Physics, Visual Accuracy & Offline Field Readiness -- Complete (v8.1.0)
**Addresses:** `P1-5`, `P1-6`, remaining `P1-10` visual/physics items, and field usability

- **Status:** Implemented, verified with Phase 3 Vitest suite (`tests/phase3-physics-and-cards.test.js`), production build (`dist/`), and secret/doc gates on `v8.1.0`.

1. **Visual & Physics Precision Fixes:**
   * **`P1-5`:** Replace `Math.max(...slice)` sparkline downsampling with min-max envelope buckets (or signed extrema) so negative southward $B_z$ spikes are never masked.
   * **`P1-6`:** Plot North Scope `YOU` marker using **geomagnetic latitude** (matching `auroraReachLat`), and fix `.you-marker` `display: flex` override.
   * Fix `generateFlareDialSVG()` semicircle math (`180 deg -> 0 deg` left-to-right) and render the dial indicator needle.
   * Fix `@keyframes glow` CSS variable mismatch (`--status-color` vs `--card-color`).
   * Fix Kp night-strip colors so `Night` is darker than `Astro Twilight` (`#090d16` vs `#1e293b`).
   * Make Sun/Moon horizon labels hemisphere-aware (`E/S/W` in North, `E/N/W` in South), fix ` degK` -> `K`, apply Test Mode styling to Local Conditions card, add seeded PRNG to `_generateScenarioTape()` for deterministic scenario replay, and surface `propagated_time_tag` directly from NOAA's propagated solar wind feed alongside raw L1 transit estimates.
2. **Dark-Sky Field Enhancements (Optional Roadmap Items):**
   * Integrate NOAA SWPC **Hemispheric Power Index (HPI)** / OVATION Aurora probability feed (already listed on the `README.md` roadmap).
   * Add a lightweight **PWA** (`manifest.webmanifest` + Service Worker caching static assets and last-known telemetry/ephemeris) plus a red-preserving **Night Vision / Dark-Sky Mode** for field aurora photography.

* **Verification Gate 3:**
  * Unit tests verify `Bz` southward extrema preservation, Flare Dial coordinates, geomagnetic scope positioning, Southern Hemisphere arc orientation, and deterministic Scenario Tape output.

---

### Phase 4 -- Automated Testing & CI Pipeline
**Addresses:** CDR Section 6 ("Zero Automated Verification Gates", bringing `RTK-Rover` `-Target All` / `test_rover_core_math.py` discipline to `SWM`)

1. **Unit & Fixture Test Suite (`tests/`):**
   * Capture anonymized live JSON fixtures in `tests/fixtures/` for all NOAA, NASA DONKI, and Open-Meteo endpoints plus edge-case fixtures (eclipse `0.0` X-ray flux, `0%` cloud cover, missing L1 rows, XSS-laced DONKI note).
   * Add fast Node/Python test suite covering parsers, coordinate math, Shue magnetopause formula, flare classification, date formatting, and CSV sanitization.
2. **Headless Browser Smoke Test:**
   * Add Playwright smoke test launching the local static app against mocked fixture routes: verifies Live Mode, Test Mode cycling, time stepping, settings save/reload, CSV download, and **zero uncaught `console.error` / `pageerror` events**.
3. **GitHub Actions CI (`.github/workflows/ci.yml`):**
   * Run `python scripts/check_secrets.py`, unit tests, and Playwright smoke check on every push/PR to `main`.
   * Optional: publish static app automatically to GitHub Pages.

* **Verification Gate 4:**
  * CI workflow green on `main` (`check_secrets.py` + unit tests + headless browser smoke test).

---

### Phase 5 -- Hardware & Ecosystem Synergy (Future Vector)
**Addresses:** Cross-pollination with `Field_Instrument_Core`, `RTK-Rover`, and `Magnetic_Field_Scanner`

1. **Desktop / Field Aurora Beacon (Waveshare ESP32-S3-Touch-LCD-3.5B):**
   * Reuse `Field_Instrument_Core` LVGL v9 UI + Wi-Fi client to display SWM's tactical Go/No-Go aurora status, $K_p$, $B_z$, and cloud cover on a dedicated hardware bedside/dashboard instrument.
2. **Local Magnetometer Substorm Correlation (`MFS` RM3100):**
   * Optional JSON/CSV ingestion or BLE/WebSerial bridge comparing local ground-level magnetic field perturbations ($\Delta B / \Delta t$) from a stationary RM3100 sensor against L1 $B_z$ arrivals for real-time local substorm onset confirmation.

---

## 3. Flight Director Decisions (Signed Off)

All 5 architectural and workflow decisions are now locked in:

| # | Decision | Selected Option | Status |
| :-: | :--- | :--- | :---: |
| **1** | **Active Git Working Copy Location** | **Option A:** Local NTFS workspace (`<local-dev-dir>/space-weather-monitor`), keeping Google Drive for archive/backup | **Approved** |
| **2** | **Orphaned Gemini AI Console** | **Option A:** Remove dead Gemini plumbing now; reserve an opt-in **"AI Sky & Aurora Brief" Card** in the modular Card Registry summarizing Weather + Space Weather + Astronomical Events viewing likelihood | **Approved** |
| **3** | **Build Tooling vs. Pure Static** | **Option B:** Lightweight **Vite + Compiled Tailwind CSS + Vitest** supporting a reconfigurable Card Registry & Layout Profiles (standalone + PC dashboard) | **Approved** |
| **4** | **GitHub Pages Hosting** | **Option A:** Enable GitHub Pages hosting via CI workflow (`dist/` with relative paths so the same app runs on GitHub Pages and local PC/LAN servers) | **Approved** |
| **5** | **Commit & Push CDR + `plans/`** | **Option A:** Committed (`9755d17`) and pushed to `origin/main` | **Approved** |
