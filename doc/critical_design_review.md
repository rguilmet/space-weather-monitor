# Critical Design Review (CDR) - Space Weather Monitor (SWM)

**Document Version:** `v1.0.0`  
**Application Baseline:** `Space Weather Monitor v7.11.0` (`src/Solar Weather Monitor-v7.11.0.html`, Build `2025-12-16T13:30:00-05:00`, GitHub `main @ d2237c4`)  
**Reference Engineering Benchmark:** `RTK-Rover v0.14.6` | `Magnetic_Field_Scanner v6.0.1` | `Field_Instrument_Core v1.2.5` | `RTK-Rover-Mobile v0.5.16`  
**Review Date:** December 5, 2026  
**Status:** Initial CDR Complete -- Remediated in [`plans/archive/plan_1_swm_hardening_and_modernization.md`](../plans/archive/plan_1_swm_hardening_and_modernization.md)  
**Author:** Engineering Team (Flight Director & Antigravity Pair Review)

---

## 1. Executive Summary

**Space Weather Monitor (SWM)** is a client-side HTML5/JavaScript tactical dashboard built to answer a single question for aurora chasers: *"Is there an aurora right now, is the sky clear, and is it dark enough to see it?"* It aggregates real-time space-weather telemetry from **NOAA SWPC**, coronal mass ejection (CME) catalogs and WSA-Enlil simulations from **NASA DONKI**, local cloud/weather forecasts from **Open-Meteo**, and solar/lunar ephemeris calculations via **SunCalc**.

Chronologically, SWM (`v7.11.0`, December 2025) represents the user's foundational **"Zero-to-One" web-chat AI collaboration** project. Nearly a year later, the user's subsequent hardware/software instrument programs--**Magnetic Field Scanner (`MFS`)**, **RTK Rover (`RTK-Rover` + `RTK-Rover-Mobile`)**, and the shared **`Field_Instrument_Core`** library--established substantially higher engineering standards across software architecture, automated verification, privacy/security hygiene, Git discipline, and structured planning.

### Headline CDR Verdict

* **Conceptual Architecture & Domain UX: Strong.** The **Symmetric MVC** split, **Single-Stream Time Machine** (reusing one 30-day DONKI stream across Live and Simulation modes), Shue (1998) magnetopause standoff model, dual Ecliptic/Meridional CME radar, and Flight Recorder CSV export are well-conceived and genuinely tailored to aurora chasing.
* **Current Live Operational Readiness: BROKEN (5 P0 Failures, 10 P1 Bugs).** Live Mode fails immediately in the browser today because two upstream NOAA SWPC JSON endpoints changed formats since December 2025 (`noaa-planetary-k-index-forecast.json` migrated from array-of-arrays to array-of-objects; `propagated-solar-wind.json` `time_tag` now returns ISO-8601 `...T...Z` timestamps), compounded by three latent P0 bugs (`APP_DEFAULTS` vs `USER_DEFAULTS`, `cloud_cover || 100`, and unpopulated `celestialTimes.isNightTime`).
* **Security, Privacy & Engineering Process: Needs Modernization.** Exact 14-decimal GPS coordinates are hardcoded in public source, no `check_secrets.py` / pre-push hooks exist, unescaped external API strings flow into `innerHTML`, unpinned CDN dependencies lack SRI/CSP, automated tests are absent, and legacy web-chat copy-paste prompt rituals (`Golden Session` / `manifesto.js`) should be replaced with modern repo-native engineering workflows.

---

## 2. Technical System Architecture & Module Inventory

### 2.1 Runtime Data & Control Flow (`v7.11.0`)

```text
+---------------------------------------------------------------------------------------------------+
|                     SPACE WEATHER MONITOR - CLIENT-SIDE SYMMETRIC MVC (v7.11.0)                   |
+-------------------------------------------------+-------------------------------------------------+
| DATA MODELS (Pure Fetch & Physics Logic)        | PRESENTATION VIEWS (DOM & SVG Renderers)        |
|                                                 |                                                 |
| [NOAA SWPC] --+--> swm-model.js (v5.16.1)       |  swm-view-telemetry.js (v5.13.1)                |
|  - Kp Forecast|     LIVE_DATA_STORE             |   - Tactical HUD + CME Readout                  |
|  - Solar Wind |     SIM_DATA_STORE              |   - Kp / Bz / Bt / Speed / Density / Temp / L1  |
|  - SunCalc    |     Scenario Tape + Physics     |   - Solar Cycle Card + Flare Dial               |
|               |                                 |                                                 |
| [NOAA GOES] --+--> swm-model-solar.js (v1.0.0)  |  cme-view.js (v6.10.0)                          |
|  - X-Ray 1m   |     X-ray / Regions / F10.7     |   - Dual SVG Radar (Ecliptic & Meridional)      |
|  - Regions    |                                 |   - Bowshock / Magnetotail / Shockwave / Intel  |
|  - F10.7      |                                 |                                                 |
|               |                                 |  swm-view-astro.js (v5.3.0)                     |
| [NASA DONKI] -+--> cme-model.js (v6.9.0)        |   - Sun & Moon Elevation Arcs                   |
|  - CME Nested |     30d Single-Stream Parser    |                                                 |
|               |                                 |  swm-view-scope.js (v6.4.2)                     |
| [Open-Meteo] -+--> swm-model-weather.js (v1.3.0)|   - North/South Horizon Aurora Curtain & Veils  |
|  - Hourly Wx  |     Chaser Go/No-Go Rating      |                                                 |
|                                                 |  swm-view-weather.js (v1.4.0)                   |
| [Export]     ----> swm-diagnostics.js (v1.1.0)  |   - Local Conditions Card (Metric/Imperial)     |
|                     Flight Recorder CSV         |                                                 |
|                                                 |  swm-view-chrome.js (v1.4.0)                    |
|                                                 |   - Footer Clock, Time Machine, Settings,       |
|                                                 |     Manifest Table                              |
+-------------------------^-----------------------+-------------------------^-----------------------+
                          |                                                 |
                          +--------+-------------------------------+--------+
                                   |                               |
                          swm-controller.js (v6.15.2)        swm-config.js (v5.7.0)
                          TimeManager (1 Hz tick,            swm-view-utils.js (v1.5.0)
                          fetch loops, settings,             manifesto.js (v14.9.0)
                          global state hydration)            Solar Weather Monitor-v7.11.0.html
```

### 2.2 Complete `src/` Module Inventory

All 16 source files in `src/` were inspected directly and verified byte-for-byte against GitHub `main @ d2237c4`:

| Load Order | File | Declared Version | Build Timestamp (`BUILD_DT`) | Role & Observed Structural Notes |
| :---: | :--- | :---: | :---: | :--- |
| 1 | `src/manifesto.js` | `v14.9.0` | `2025-12-15T19:30:00-05:00` | Embeds 10.5 KB `PROJECT_MANIFESTO` template literal; omits `swm-model-solar.js`. |
| 2 | `src/swm-config.js` | `v5.7.0` | `2025-12-16T09:30:00-05:00` | Constants, API URLs, thresholds, visual config, `USER_DEFAULTS`, global `var` state. |
| 3 | `src/swm-view-utils.js` | `v1.5.0` | `2025-12-16T07:35:00-05:00` | Shared UTC/Local date formatters, Kp G-scale lookup, lag thresholds, DOM card reset. |
| 4 | `src/swm-diagnostics.js` | `v1.1.0` | `2025-12-15T09:30:00-05:00` | Flight Recorder CSV export for Solar Wind and Kp (`LIVE` or `SIM` tape). |
| 5 | `src/swm-model-weather.js` | `v1.3.0` | `2025-12-15T09:30:00-05:00` | Open-Meteo hourly weather fetcher and chaser cloud/wind rating. |
| 6 | `src/swm-model.js` | `v5.16.1` | `2025-12-16T08:20:00-05:00` | NOAA Kp & L1 Solar Wind fetchers, SunCalc celestial physics, Inverse Physics Tape. |
| 7 | `src/cme-model.js` | `v6.9.0` | `2025-12-15T17:45:00-05:00` | NASA DONKI CME nested parser (`Raw -> Analysis -> Enlil -> Impact`), priority selector. |
| 8 | `src/swm-model-solar.js` | `v1.0.0` | `2025-12-16T09:40:00-05:00` | GOES X-ray 1m flux, active sunspot regions, F10.7 radio flux. **Missing from Manifest UI.** |
| 9 | `src/swm-view-telemetry.js` | `v5.13.1` | `2025-12-16T16:30:00-05:00` | Tactical HUD, 7 telemetry cards, Solar Cycle card, sparklines, Kp bar chart, dead `parseSmartText`. |
| 10 | `src/swm-view-astro.js` | `v5.3.0` | `2025-12-15T15:40:00-05:00` | Sun & Moon diurnal elevation arcs (`getArcPosition`) with midnight-crossover logic. |
| 11 | `src/swm-view-scope.js` | `v6.4.2` | `2025-12-16T17:10:00-05:00` | North/South Horizon Scope with aurora curtain, daylight/moonlight veils, star fade. |
| 12 | `src/cme-view.js` | `v6.10.0` | `2025-12-16T07:38:00-05:00` | Dual SVG CME radar, transit wavefront + label clamping, bowshock, magnetotail, intel card. |
| 13 | `src/swm-view-weather.js` | `v1.4.0` | `2025-12-15T09:30:00-05:00` | Local Conditions card with Metric/Imperial toggle persisted in `localStorage`. |
| 14 | `src/swm-view-chrome.js` | `v1.4.0` | `2025-12-15T19:05:00-05:00` | Footer clock, simulation bar, navigation counter, Settings Manifest table (calls HTML `'Space Weather Monitor.html'`). |
| 15 | `src/swm-controller.js` | `v6.15.2` | `2025-12-16T17:00:00-05:00` | `TimeManager` 1 Hz loop, fetch schedulers, settings modal, raw data download helpers. |
| 16 | `src/Solar Weather Monitor-v7.11.0.html` | `v7.11.0` | `2025-12-16T13:30:00-05:00` | App chassis, inline CSS, Settings `<dialog>`, flight-deck footer, 3x bootstrap triggers. |

---

## 3. The Good (Architectural & Domain Strengths to Preserve)

1. **Clear Symmetric MVC Separation:**
   Models (`swm-model.js`, `cme-model.js`, `swm-model-solar.js`, `swm-model-weather.js`) avoid DOM manipulation, Views remain largely declarative renderers, and `swm-controller.js` explicitly injects `userLocation`, `NASA_API_KEY`, `geomagneticLat`, and `isSimulationMode` (the "Ironclad Interface" pattern).
2. **Unified Single-Stream Time Machine:**
   Rather than maintaining disconnected synthetic mock generators, `cme-model.js` fetches one 30-day DONKI stream and widens/narrows the aperture (`MISS` events hidden in Live, exposed in Test). Selecting any historical CME shifts `TimeManager` to `T-0` (`scenarioStartTime`) and generates a 3-hour epoch-aligned `SIM_SCENARIO_TAPE` (`swm-model.js:581-622`), while purple dashed `.card-test` borders unambiguously separate Test Mode from Live Mode.
3. **Practical Space Physics & Aurora-Chaser Synthesis:**
   - Centered-dipole geomagnetic latitude conversion (`swm-model.js:58-76`).
   - Shue (1998) magnetopause standoff distance $R_{mp}$ driven by $B_z$ and solar wind dynamic pressure $P_{dyn}$ (`swm-model.js:135-147`), visually reflected on the dual CME radar bowshock (`< 6.6 R_E` geosynchronous breach highlight in `cme-view.js:524`).
   - Day/twilight/night solar-altitude strip embedded directly under the 3-day Kp forecast bar chart (`swm-view-telemetry.js:231-265`), immediately revealing whether a predicted Kp peak occurs during local darkness.
   - `_findLastValid()` backtracking (`swm-model.js:150-164`) so momentary L1 DSCOVR/ACE dropouts degrade gracefully to `BACKFILL` / `STALE` age badges rather than blanking the dashboard.
4. **Pioneering AI Collaboration Foundations:**
   Before modern repo-native agent tooling (`AGENTS.md`, `plans/`, automated test harnesses), the user invented `manifesto.js` (architectural constitution), `protocol/Golden Session Startup Prompt-v2.0.3.md` (explicit roles, dependency checks before editing), and `protocol/Diagnostic Prompts.md` (context drift & confidence checks). Those instincts map directly onto today's structured `AGENTS.md` + `plans/` + Verification Gate workflow.

---

## 4. The Bad (Verified Defects & Breakages)

All findings below were verified directly in the `src/` code and against live NOAA SWPC API responses queried on **December 5, 2026**.

### 4.1 Critical Failures (P0 -- Live Mode Broken Today)

| ID | Location | Verified Root Cause | Impact |
| :--- | :--- | :--- | :--- |
| **P0-1** | [`src/swm-model.js:174-186`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-model.js#L174-L186) | **NOAA Kp JSON Schema Migration:** Live `noaa-planetary-k-index-forecast.json` now returns an array of objects (`{"time_tag":"2026-11-28T00:00:00","kp":4.00,"observed":"observed","noaa_scale":null}`), no longer an array-of-arrays with a header row. `data[0].map(...)` throws `TypeError: data[0].map is not a function`. | Live Kp fetch always fails; Kp card stays at `0.0` / skeleton; HUD storm classification broken. |
| **P0-2** | [`src/swm-model.js:156,299`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-model.js#L156) | **Double `Z` on ISO-8601 Wind Timestamps:** Live `propagated-solar-wind.json` now returns `time_tag` as `"2026-12-05T12:17:00Z"`. `row[timeIdx].replace(' ', 'T') + 'Z'` produces `"2026-12-05T12:17:00ZZ"`, creating `Invalid Date` in `solarTimestamp` and `latestValid`. | Solar Wind timestamps break `getLagStatus()`, `formatTimeUTC()`, and backfill age calculation. |
| **P0-3** | [`src/swm-controller.js:279-281`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-controller.js#L279-L281) | **`APP_DEFAULTS` vs `USER_DEFAULTS` Mismatch:** `_hydrateLocation()` checks `typeof APP_DEFAULTS !== 'undefined'`, whereas `swm-config.js:119` defines `USER_DEFAULTS`. Fresh browsers default to `(0, 0)` ("Unknown"). Because `swm-model-weather.js:75` treats `0` as falsy (`!_internalLocation.latitude \|\| !_internalLocation.longitude`), weather fetching is also silently skipped. | First-run users land at Null Island `(0 deg, 0 deg)` with broken Local Conditions weather. |
| **P0-4** | [`src/swm-model-weather.js:45`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-model-weather.js#L45) | **Falsy `0%` Cloud Cover Bug:** `const clouds = current.cloud_cover \|\| 100;` evaluates `0` as falsy and turns a `0%` crystal-clear night sky into `100% Obscured (RED)`. | Clear aurora skies are flagged as completely clouded out. |
| **P0-5** | [`src/swm-view-telemetry.js:521`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-view-telemetry.js#L521) | **Stuck Daytime Flag on Tactical HUD:** `renderTacticalHUD()` reads `celestialTimes.isNightTime \|\| false`, where `celestialTimes` (`swm-config.js:495`) is an empty `{}` never populated anywhere. `data.celestial.isNight` is ignored. | Tactical HUD permanently assumes daytime (`"DAYLIGHT"` instead of `"UNLIKELY"`, `"ACTIVE (Day)"` at midnight). |

### 4.2 High-Severity Bugs (P1 -- Physics, Data Integrity, State & Runtime)

| ID | Location | Verified Root Cause & Impact |
| :--- | :--- | :--- |
| **P1-1** | [`src/swm-model-solar.js:103-135`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-model-solar.js#L103-L135) | **GOES X-Ray Dual-Energy Mixing & Eclipse Dropouts:** Live `xrays-1-day.json` (2,872 records on 2026-12-05) interleaves `"energy": "0.05-0.4nm"` and `"0.1-0.8nm"` at every timestamp, and includes `flux: 0.0` during satellite eclipses. The parser never filters for `"0.1-0.8nm"` (the standard GOES flare classification band), so `slice(-1440)` captures only ~12 hours, `rawData.length - 60` checks ~30 minutes instead of 1 hour, flare class oscillates between bands, and sparklines drop to `-9` on `0.0` readings. |
| **P1-2** | [`src/swm-model-solar.js:138-165`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-model-solar.js#L138-L165) | **30-Day Sunspot Inflation:** Live `solar_regions.json` (216 rows spanning `2026-11-06` to `2026-12-05`) contains ~30 days of historical region snapshots. `_parseRegionData()` sums `number_spots` across the entire array instead of filtering to the latest `observed_date`, inflating sunspot counts by an order of magnitude and listing long-rotated regions. |
| **P1-3** | [`src/swm-model-solar.js:167-178`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-model-solar.js#L167-L178) | **Reverse-Chronological F10.7 Radio Flux:** Live `f107_cm_flux.json` (123 rows) is sorted **newest-first** (`[0]` is `2026-12-04`, `[122]` is `2026-10-25`). `_parseRadioData()` reads `rawData[rawData.length - 1]`, displaying ~6-week-old solar flux. |
| **P1-4** | [`src/swm-model-weather.js:121`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-model-weather.js#L121), [`src/swm-config.js:143`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-config.js#L143) | **Open-Meteo Timezone Offset Skew:** `WEATHER_CONFIG.PARAMETERS` omits `timezone=GMT` (or `auto`). Open-Meteo returns timezone-less GMT strings like `"2026-12-05T12:00"`, which `new Date(times[i])` parses in the browser's *local* timezone--shifting weather selection by e.g. 5 hours in US Eastern time. |
| **P1-5** | [`src/swm-view-telemetry.js:145`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-view-telemetry.js#L145) | **Sparkline Downsampling Erases Southward `Bz`:** Downsampling 1,440 points to 300 buckets takes `Math.max(...slice)`, which preserves positive/northward peaks and hides sharp negative/southward `Bz` excursions (the exact trigger for geomagnetic substorms). |
| **P1-6** | [`src/swm-view-scope.js:234-243`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-view-scope.js#L234-L243) | **Geographic vs. Geomagnetic Axis Mixing & Flex Override:** North Scope plots *geographic* `userGeoLocation.latitude` (`~43.8 degN`) on the same axis as *geomagnetic* `auroraReachLat` (`66.5 - 2.2 * Kp`), creating ~10 deg visual error in Maine (where magnetic latitude is ~53 deg). Also sets `marker.style.display = 'block'`, breaking `.you-marker { display: flex; }` centering. |
| **P1-7** | [`src/swm-controller.js:688-703, 364-369`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-controller.js#L688-L703) | **Timer Leaks & Unclearable Keys:** `saveSettings()` calls `TimeManager.startFetchers()`, stacking duplicate `setInterval` timers on every save; `if (gKey)` / `if (nKey)` prevents clearing saved keys. Additionally, `SWMSolarModel.init()` and `SWMWeatherModel.startFetchLoop()` already trigger fetches/intervals before `startFetchers()` duplicates them. |
| **P1-8** | [`src/swm-controller.js:207`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-controller.js#L207) | **`ReferenceError` on Event Cycle:** `handleCycle()` calls bare `updateOffsetDisplay()`, which is not globally defined (it lives on `SWMViewChrome.updateOffsetDisplay(TimeManager.offset)`). |
| **P1-9** | [`src/swm-controller.js:103, 423-470`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-controller.js#L103), [`src/cme-view.js:538-586`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/cme-view.js#L538-L586) | **1 Hz Full-DOM Rebuild & Broken Shockwave Animation:** `TimeManager.tick()` runs `structuredClone()` and rewrites `innerHTML` of all 12+ cards every second even when data hasn't changed. This drains mobile battery and destroys/recreates `<circle class="shockwave-ring">` every 1 s so its 2 s SMIL `<animate>` rings never finish expanding. |
| **P1-10** | Multiple files | **Dead/Orphaned Subsystems & Minor Logic Bugs:**<br>- **Orphaned Gemini AI Console:** `SECRETS.GEMINI_API_KEY`, deprecated `gemini-1.5-*`/`gemini-2.0-flash-lite` model options (`swm-config.js:30-37`), `marked.min.js`, `parseSmartText()`, and `CMEModel.generateRichContext()` have zero UI container or caller.<br>- **Dead Chrome Hooks:** `swm-view-chrome.js:333-377` (`setupFooterLinks`) queries nonexistent `link-source-*` IDs; `swm-view-chrome.js:83` queries nonexistent `time-command-center`.<br>- **Solar Model Stale Flag & Manifest Omission:** `swm-model-solar.js:204` sets `isStale = false` even if all 3 parallel fetches fail; missing from `#tab-manifest` HTML and `renderManifest()`.<br>- **Flare Dial SVG Bug (`swm-view-telemetry.js:288-320`):** Computes needle `(nx, ny)` never rendered, and draws arc starting from `-90 deg` (top) instead of `180 deg` (left horizon).<br>- **CSS Glow Bug (`Solar Weather Monitor-v7.11.0.html:73-75`):** `@keyframes glow` reads `var(--status-color)` while `.glowing-red`/`.glowing-yellow` define `--card-color`.<br>- **Kp Night-Strip Contrast (`swm-view-telemetry.js:228-229`):** `colorNight` (`#475569`) equals `colorNautical` and is lighter than `colorAstro` (`#1e293b`).<br>- **Miscellaneous:** `swm-view-astro.js:160-162` hardcodes `E/S/W` for Southern Hemisphere; `swm-view-telemetry.js:555` prints ` degK`; `swm-view-weather.js` ignores Test Mode borders; `swm-model.js:310-328` ignores `propagated_time_tag` in `propagated-solar-wind.json` and recomputes ballistic delay from L1 on already-propagated data; `_generateScenarioTape()` uses unseeded `Math.random()` (non-reproducible simulations) and linear `temp = (speed/400)*100000`; HTML runs 3 init hooks (`<body onload>`, inline bottom script, and `window.addEventListener('load')` inside `setup()`). |

---

## 5. Security, Privacy & Supply-Chain Audit

Applying the security standards forged in **`RTK-Rover` (`check_secrets.py v1.1.1`, `F-11` hardening)** and **`Field_Instrument_Core`**:

1. **Exact GPS Coordinates Exposed in Public Source (High / Privacy):**
   [`src/swm-config.js:119-123`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-config.js#L119-L123) commits exact 14-decimal latitude/longitude and a named location (`"Sebago Lake Scenic Overlook"`). While this is a scenic overlook rather than a private residence, there is no `scripts/check_secrets.py`, `.secrets.local`, or `pre-push` git hook preventing personal coordinates or keys from slipping into future commits.
2. **Cross-Site Scripting (XSS) & Unsafe URL Sinks (High):**
   - [`src/cme-view.js:259-272`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/cme-view.js#L259-L272) and [`src/swm-view-telemetry.js:661`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-view-telemetry.js#L661) interpolate external NASA DONKI fields (`note`, `activityID`, `sourceLocation`, `link`) directly into `innerHTML` without HTML escaping or scheme validation (`https:` allowlist) and without `rel="noopener noreferrer"`.
   - `parseSmartText()` (`swm-view-telemetry.js:48-101`) passes text through `marked.parse()` with zero HTML sanitizer (e.g., DOMPurify).
3. **API Key Leakage in DOM & Browser History (Medium):**
   [`src/swm-controller.js:730-745`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-controller.js#L730-L745) injects `SECRETS.NASA_API_KEY` directly into `<a>` `href` attributes (`link-raw-cme-*`), appends duplicates if `api_key=` is missing on first click, and opens the raw URL with key in a new tab on CORS fallback--exposing the key in browser history, screenshots, and `Referrer` headers.
4. **Unpinned Third-Party CDNs Without SRI or CSP (Medium-High):**
   `Solar Weather Monitor-v7.11.0.html:17-22` loads Tailwind's runtime Play CDN (`https://cdn.tailwindcss.com`), unpinned `marked` (`cdn.jsdelivr.net/npm/marked/marked.min.js`), `suncalc@1.9.0`, and Google Fonts with no Subresource Integrity (`integrity=`), no `Content-Security-Policy`, and no offline fallback--contradicting `README.md` claims of `"zero-dependency"` and `"Local Execution Only"`.
5. **CSV Formula Injection & Object URL Leak (Low-Medium):**
   [`src/swm-diagnostics.js:24-31`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-diagnostics.js#L24-L31) quotes strings for commas/quotes (`_formatSafe`) but does not neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters against spreadsheet formula execution. `_downloadFile()` (`swm-diagnostics.js:67-80`) never calls `URL.revokeObjectURL(url)`.
6. **Unguarded `localStorage` Access (Low):**
   [`src/swm-view-weather.js:25,92`](https://github.com/rguilmet/space-weather-monitor/blob/d2237c4/src/swm-view-weather.js#L25) calls `localStorage` directly without `safeStorage`, throwing in sandboxed/private contexts (violating Manifesto `[1.6]`).

---

## 6. The Ugly (Repository, Documentation & AI Collaboration Debt)

1. **Web-Chat Workarounds Are Now Counterproductive:**
   - `protocol/Golden Session Startup Prompt-v2.0.3.md` was engineered for stateless web chat: full-file regeneration (`ZERO COMPRESSION`), burning version numbers on failed attempts, forcing `< 1000 LOC` manual chunking, and manual copy-paste prompt blocks (`examples/Prompt-01.md`).
   - In modern agentic IDEs with native Git, surgical `edit_file` diffs, and automated test runners, full-file regeneration wastes tokens and introduces regressions (as documented in `examples/readme-for-examples.md`), while manual `BUILD_DT` constants and 10.5 KB `manifesto.js` runtime prose create noise without guaranteeing runtime behavior.
2. **Git & Release Hygiene Gaps (Compared to `RTK-Rover` / `MFS`):**
   - Prior commits on GitHub (`Add files via upload`) were uploaded manually via web UI without local Git tracking, `.gitattributes`, `CHANGELOG.md`, or `CONTRIBUTING.md`.
   - Version-embedded HTML filename (`src/Solar Weather Monitor-v7.11.0.html`) breaks bookmarks, diverges from `README.md` (`SpaceWeatherMonitor.html`) and `swm-view-chrome.js` (`Space Weather Monitor.html`), and prevents direct GitHub Pages hosting.
3. **Google Drive Active Repo Hazard:**
   The original working copy resides inside a cloud-synced Google Drive folder. Google Drive Desktop file locking and conflict copies inside `.git/` risk `index.lock` errors and repository corruption during active branch/commit workflows.
4. **Documentation Drift:**
   [`README.md`](../README.md) contains broken links (`https://www.google.com/search?q=FLIGHT_MANUAL.md`, `https://www.google.com/search?q=LICENSE`), inaccurate install instructions (`Download SpaceWeatherMonitor.html` ignores the 15 JS dependencies), and an image filename typo (`Diagnstics.png`, matching the typo in `images/`).
5. **Zero Automated Verification Gates:**
   No unit tests, recorded API fixtures, linter, or CI workflow exist--directly explaining how schema shifts and dormant bugs accumulated undetected.

---

## 7. Quantitative Audit Scorecard

| Subsystem / Dimension | Target Standard | Current SWM (`v7.11.0`) Baseline | Status |
| :--- | :--- | :--- | :---: |
| **Core Live Telemetry (Kp / Wind)** | Parses live NOAA SWPC schemas accurately | **0/2** live NOAA parsers compatible (`P0-1`, `P0-2`) | **FAIL** |
| **Solar Cycle (`swm-model-solar.js`)** | Band-filtered GOES + current regions + latest F10.7 | **0/3** endpoints parsed accurately (`P1-1..P1-3`) | **FAIL** |
| **Weather & HUD Night Gate** | Accurate cloud rating & night/day status | `0%` clouds -> RED (`P0-4`); HUD stuck in Day (`P0-5`); TZ skew (`P1-4`) | **FAIL** |
| **CME Radar & Time Machine** | 30d single-stream, epoch-aligned Test Mode | Strong architecture; 1 Hz tick kills SMIL shockwave (`P1-9`), `ReferenceError` on cycle (`P1-8`) | **PARTIAL** |
| **Security & Privacy Hygiene** | Zero PII, XSS-safe DOM, SRI/CSP, `check_secrets.py` | Public GPS coords, raw `innerHTML` DONKI notes, CDN w/o SRI, no secret scan | **FAIL** |
| **Git, Docs & Repo Structure** | Local Git + `origin`, SemVer, `CHANGELOG.md`, clean paths | Git now linked (`main @ d2237c4`); needs `plans/`, `CHANGELOG`, fixed `README`, non-Drive clone | **IMPROVING** |
| **Automated Testing & CI** | Unit tests + fixture replay + CI gate (`RTK-Rover` bar) | `0` tests, `0` fixtures, `0` CI workflows | **FAIL** |

---

## 8. Lessons Learned: Bringing `RTK-Rover` & `MFS` Standards to `SWM`

| Engineering Practice | Proven in `RTK-Rover` / `MFS` / `Field_Instrument_Core` | Recommended Application to `SWM` |
| :--- | :--- | :--- |
| **Automated Secrets & Privacy Gate** | `scripts/check_secrets.py` + `install_git_hooks.py` + `sample.secrets.local` | Scan for API keys, personal GPS coords, and local paths before every push. |
| **Host Unit Tests & Replay Fixtures** | `test_rover_core_math.py`, `stage2_bench_verify.py`, recorded CSV logs | Save live NOAA/NASA/Open-Meteo JSON fixtures; run automated parser + physics tests on every change. |
| **Structured `plans/` Lifecycle** | `docs/plans/plan_*.md` with Verification Gates & `archive/` | Replace ad-hoc web-chat prompts with `plans/archive/plan_1_swm_hardening_and_modernization.md`. |
| **Repo-Native AI Guardrails** | Concise architectural rules + strict verification rules | Replace `Golden Session` + `manifesto.js` runtime string with a concise `AGENTS.md` + `docs/architecture.md`. |
| **Hardware & Ecosystem Synergy** | Shared `Field_Instrument_Core v1.2.5` (`ESP32-S3 3.5B`, `MFS` RM3100) | Future Phase 5 option: PWA dark-sky mobile mode, Waveshare 3.5B desktop Aurora Monitor, or `MFS` RM3100 local $\Delta B/\Delta t$ magnetometer substorm correlation. |
