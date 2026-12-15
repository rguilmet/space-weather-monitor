# Critical Design Review (CDR) `v3.0.0` & Project Retrospective -- Space Weather Monitor (SWM)

**Document Version:** `v3.0.0`  
**Application Baseline:** `Space Weather Monitor v8.20.7` (`main @ 2bd260b`, `69` commits, `30` annotated SemVer tags `v8.1.0`-`v8.20.7`)  
**Companion Baselines:** [`critical_design_review.md`](critical_design_review.md) (`v1.0.0`, `v7.11.0 @ d2237c4`) | [`critical_design_review_v2.md`](critical_design_review_v2.md) (`v2.0.0`, `v8.12.0 @ 334af47`)  
**Review Date:** December 6, 2026  
**Status:** Complete -- **Production-Ready & Feature-Complete (`0` P0, `0` P1, `0` P2; `4` low-priority `P3`/future notes)**

---

## 1. Executive Summary & Three-Era Scorecard (`v7.11.0` -> `v8.12.0` -> `v8.20.7`)

Across `69` commits (`v8.0.0`-`v8.20.7`), **Space Weather Monitor (SWM)** completed all six engineering plans ([`Plans 1-6`](../plans/archive/README.md)), resolved **every critical (`5/5` P0), high (`10/10` P1), security (`6/6`), and CDR `v2.0.0` (`8/8` `F-1`-`F-8`)** defect, integrated keyless Weather Radar & GOES Satellite imagery, integrated full Ecowitt HP2560 personal weather station telemetry, added an accessible Aurora Science Primer (`USER_GUIDE.md` / `USER_GUIDE.pdf`) with an in-app dark/Night-Vision-safe Quick Guide modal, and archived all legacy `v7`-era documents.

| Dimension | `v7.11.0` (`d2237c4`) | `v8.12.0` (`334af47`) | `v8.20.7` (`2bd260b`) | Verified Evidence at `v8.20.7` |
| :--- | :---: | :---: | :---: | :--- |
| **Operational Readiness** | **BROKEN** (`5` P0, `10` P1) | **PRODUCTION-READY** (`3` P1, `5` P2) | **FEATURE-COMPLETE** (`0` P0, `0` P1, `0` P2) | All `8/8` CDR `v2.0.0` items closed; live NOAA, NASA, Open-Meteo, METAR, Radar/GOES & PWS verified |
| **Architecture & Build** | `15` global scripts + CDN | `30` `src/` files (`9,030` LOC), `16` cards | **`41` `src/` files (`12,419` LOC + `440` `index.html`), `21` cards, `3` presets, `40`-entry `MODULE_MANIFEST`** | Vite `6.4.6` bundle: `318.71 kB` JS (`99.52 kB` gz), `74.54 kB` CSS (`13.74 kB` gz), `40.60 kB` HTML (`8.92 kB` gz), on-demand `dist/USER_GUIDE.pdf` (`3.16 MB`) |
| **Security & Privacy** | **FAIL** (`6` findings) | **PASS** (Strong) | **PASS (Hardened)** | `0` inline `on*=` handlers, `0` DOM/`localStorage` calls in `src/models/`, `100%` of app `fetch()` via `fetchWithTimeout()`, `toSafeCacheKey()` SW scrubbing, `0` `npm audit` vulns, `148` files scanned clean |
| **Verification Gate** | **FAIL** (`0` tests) | **PASS** (`75/75` tests) | **PASS (`117/117` tests + ESLint 10)** | `17` Vitest 5 test files (`4,219` LOC), ESLint `10.16.0` (`0` errors/`0` warnings), `vite build`, `check_secrets.py v1.1.0`, `verify_docs.py v1.2.0` (`157` links) |
| **CI / Deployment** | None | GitHub Actions -> Pages | **GitHub Actions + Tag Discipline** | `npm run verify` gates every push/PR; `30` annotated SemVer tags (`v8.1.0`-`v8.20.7`) |
| **Docs & Onboarding** | Drifted `v7` PDFs | Needs Sync | **COMPLETE** | Rewritten [`README.md`](../README.md) + `images/v8/` gallery, plain-English [`USER_GUIDE.md`](USER_GUIDE.md) + [`USER_GUIDE.pdf`](USER_GUIDE.pdf), in-app `?` Quick Guide modal, reusable [`../scripts/md_to_pdf.py`](../scripts/md_to_pdf.py) CLI |

---

## 2. CDR `v2.0.0` Closure & Milestones Delivered Since `v8.12.0`

Every finding (`8/8`) raised in [CDR `v2.0.0`](critical_design_review_v2.md) was resolved and verified with automated tests:

1. **Plan 4 Remediation & `F-8` Closure (`v8.13.0`-`v8.17.0`):**
   - `F-1`-`F-7` closed in `v8.13.0` (`minutely_15=` 4-model nowcast, HUD clearing pill, restored `tick(false)` dirty rendering, rounded `generateChaserRating()` `%`, failure-gated footer timestamps, `30 m` fallback polling cut from `16x/hr`, `15 s` `fetchWithTimeout()`).
   - `F-8` double weather fetch on Settings save closed in `v8.17.0`.
   - Added US **NWS/METAR (`api.weather.gov`)** airport ground-truth verification + 2h manual **"Report Local Sky"** override (`v8.15.0`).
   - Extracted `swm-view-hud.js`, `swm-view-sky-editor.js`, `swm-model-nws.js`, `cme-radar-svg.js`, and `swm-model-kp.js`, resolving all monolithic file regrowth noted in CDR `v2.0.0`.
   - Upgraded to **ESLint 10 + Vitest 5 + Vite 6.4** (`0` `npm audit` vulnerabilities).
2. **Kp UTC-Midnight Rollover Resilience (`v8.16.1`):** Fixed missing bars across UTC rollover windows with 3h-anchored slots and automatic backfill from NOAA's `3-day-geomag-forecast.txt`.
3. **Plan 6 Wave A -- Weather Radar & GOES Satellite (`v8.18.0`-`v8.18.2`):** Keyless half-width `radar-sat` card with 1-click `Expand [Expand]`, Esri Dark Gray Canvas + Boundaries overlay, RainViewer 2h precipitation loop (`Z4-Z7`), IEM NEXRAD/GOES-IR, and NOAA STAR GOES-19/18 sector quick-views.
4. **Plan 5 -- Ecowitt HP2560 PWS Integration (`v8.19.0`-`v8.20.6`):**
   - Direct Cloud API v3 (`network-only` default) + optional HTTPS relay configured in Settings -> PWS with live **Test Connection** sensor discovery.
   - Strict surface fusion priority **`Manual` > `PWS Rain` > `NWS METAR` > `Open-Meteo`** with TEST/SIM suppression.
   - Three toggleable cards: **Backyard Weather (`pws-outdoor`)**, **Property Sensors (`pws-zones`)** (`8x WH31E`, `6-8x WH34`, `Soil`), and **Indoor Air Quality (`pws-aqin`)** (full 6-block WH46 combo + ` DC`/bars telemetry + WH34 `temperature_sensor_ch*` voltage badges).
   - `LAYOUT_SCHEMA_VERSION = 2` migration preserving **Sun Data** & **Moon Data** first in `#astro-grid` (`8` cards) above symmetric `#card-grid` (`9` cards).
5. **Observatory Polish, Documentation & Quick Guide (`v8.20.1`, `v8.20.7`):**
   - Fixed `0 deg-90 deg` Azimuth/Elevation grid + seasonal **Highest Solstice / Equinox / Lowest Solstice** reference arcs on **Sun Data** / **Moon Data**.
   - Rebuilt repo docs for `v8` (`README.md`, `images/v8/` screenshots, archived Plans 1-6 and 7 `v7` PDFs), added plain-English [`USER_GUIDE.md`](USER_GUIDE.md) + [`USER_GUIDE.pdf`](USER_GUIDE.pdf), extracted general-purpose [`../scripts/md_to_pdf.py`](../scripts/md_to_pdf.py), and shipped the dark/Night-Vision-safe **Aurora Quick Guide** modal (`?` button beside Settings) in `v8.20.7`.

---

## 3. Architecture, Module Health & Boundary Audit (`v8.20.7`)

An automated audit across all `41` files under `src/` (`12,419` LOC) and `index.html` (`440` LOC) confirmed clean separation of concerns:

* **Symmetric MVC Separation (`0` Violations):** `Select-String` across `src/models/*.js` (`12` files) confirmed **zero** references to `document.`, `window.`, or `localStorage`.
* **Single Network Boundary (`100%` Coverage):** Every application `fetch()` routes exclusively through `fetchWithTimeout()` in [`src/utils/network.js`](../src/utils/network.js) (`15 s` timeout + caller `AbortSignal` propagation). Only [`public/sw.js`](../public/sw.js) uses browser Service Worker `fetch()`.
* **Single Runtime Dependency:** [`package.json`](../package.json) declares only `suncalc` (`^1.9.0`) in `dependencies`; `npm audit` reports **`0` vulnerabilities** across all severity tiers (`info`, `low`, `moderate`, `high`, `critical`).
* **Module Size Profile:** The `790-868` LOC monoliths flagged in CDR `v2.0.0` are now well-scoped (`swm-view-telemetry.js` `453`, `swm-view-sky.js` `480`, `cme-view.js` `310`, `swm-model-pws.js` `434`). The three largest source files (`swm-view-astro.js` `616` LOC, `swm-view-weather.js` `595` LOC, `src/main.js` `583` LOC) are cohesive and below concern thresholds.

---

## 4. Security, CSP & Privacy Posture (`v8.20.7`)

* **Strict CSP (`index.html:7`):** Enforces `default-src 'self'`, `script-src 'self'`, and explicit `connect-src` / `img-src` host allowlists (`services.swpc.noaa.gov`, `api.nasa.gov`, `api.open-meteo.com`, `api.weather.gov`, `api.rainviewer.com`, `api.ecowitt.net`, `server.arcgisonline.com`, `tilecache.rainviewer.com`, `mesonet.agron.iastate.edu`, `cdn.star.nesdis.noaa.gov`).
* **DOM & XSS Hygiene:** `0` inline `on*=` event handlers across `index.html` and `src/`; `escapeHtml()`, `escapeXml()`, and `safeExternalUrl()` (`src/utils/sanitize.js`) wrap external API data across all `36` `.innerHTML` render sites; external `target="_blank"` links enforce `rel="noopener noreferrer"`; CSV diagnostics (`src/diagnostics/swm-diagnostics.js`) neutralize spreadsheet formula prefixes.
* **Credentials & Cache Storage (`public/sw.js`):** Ecowitt (`api.ecowitt.net`) is strictly `NETWORK_ONLY_HOSTS`; `toSafeCacheKey()` strips sensitive query parameters (`api_key`, `apikey`, `application_key`, `mac`, `key`, `token`) before Service Worker caching; all user state stays isolated inside `safeStorage` (`src/utils/storage.js`).
* **Repository Hygiene:** `.git/hooks/pre-push` enforces `scripts/check_secrets.py v1.1.0` (`148` tracked files clean), private yard captures stay gitignored under `images/panorama/`, and Settings screenshots were manually audited (console MAC blurred).

---

## 5. Residual Low-Priority Observations (`R-1`-`R-4`, All `P3` / Non-Blocking)

| ID | Priority | Component | Observation & Disposition |
| :--- | :---: | :--- | :--- |
| **`R-1`** | `P3` | `index.html:7` (`connect-src`) | **Intentional Tradeoff (Option B Relay CSP):** Explicit CSP allows `https://api.ecowitt.net` (Option A zero-setup default) but blocks arbitrary third-party Option B relay origins in browser CSP. Acceptable and documented: Option B users host a same-origin worker or fork CSP for their domain. |
| **`R-2`** | `P3` | `swm-view-astro.js` (`616`), `swm-view-weather.js` (`595`), `src/main.js` (`583`) | **Module Size Watchlist:** All three files remain readable and well-tested; only extract helper modules (e.g., `swm-astro-svg.js`) if substantial new features are added later. |
| **`R-3`** | `P3` | Responsive Mobile / E2E | **Deferred Live Validation:** Visual/touch QA on a physical phone against GitHub Pages (`#card-radar-sat` touch pan/zoom, 3 PWS cards) and optional headless Playwright smoke checks remain deferred per project preference. |
| **`R-4`** | `P3` | Future Enhancements | **Strictly Optional Roadmap:** Browser notifications / subtle chime when `Bz <= -10 nT` or HUD enters `ACTIVE`/`STORM ACTIVE` at night, and optional genericization of the historical Standish, Maine sentence in `README.md`. *(Update `v8.21.0`: **Plan 6 Wave B** -- animated RealEarth GOES Band 13 IR loops & click-to-inspect airport METAR pins -- is now shipped!)* |

---

## 6. Project Retrospective (`v7.11.0` -> `v8.20.7`)

### Evolution at a Glance

```mermaid
flowchart LR
    V7["v7.11.0 Baseline (Broken Globals, 0 Tests)"] --> P13["Plans 1-3 (v8.0-v8.12: Vite, Symmetric MVC, Hero HUD, Panorama)"]
    P13 --> P4["Plan 4 & Audit (v8.13-v8.17: 8/8 CDR v2 Fixes, ESLint 10, Vitest 5)"]
    P4 --> P56["Plans 5-6 (v8.18-v8.20.6: GOES/Radar, Full Ecowitt PWS, Az/El Grid)"]
    P56 --> UG["v8.20.7 (Science Primer, PDF CLI, Dark-Safe In-App Quick Guide)"]
```

### What Worked Well

1. **Empirical API Probing Before Writing Code:** Testing live Open-Meteo `minutely_15=`, catching CartoDB's browser watermark early (switching cleanly to Esri Dark Gray), and verifying Ecowitt's exact `temperature_sensor_ch*` / `aqi_combo_sensor = 6` payloads saved multiple rework cycles.
2. **Wave-Gated Plans + Mandatory `npm run verify`:** Pairing small incremental plans with a fast (<15 s) local verify gate (`ESLint` + `Vitest` + `vite build` + `check_secrets.py` + `verify_docs.py`) allowed `30` rapid SemVer releases without breaking core telemetry or leaking secrets.
3. **Symmetric MVC + `safeStorage` Discipline:** Strictly keeping DOM/storage out of `src/models/` made offline fixture testing (`117` tests across `17` files) fast, deterministic, and immune to circular UI dependencies even as the dashboard doubled from `10` to `21` cards.
4. **Repo-Native Collaboration Over Heavy Prose:** Replacing bulky runtime `manifesto.js` prompts with concise [`AGENTS.md`](../AGENTS.md), tiered `.agents/` handoff notes, and reusable skills kept context tight and portable across sessions.
5. **Closing the Usability Loop:** Night Vision containment, `Compact Tactical` presets, plain-English [`USER_GUIDE.md`](USER_GUIDE.md) / [`USER_GUIDE.pdf`](USER_GUIDE.pdf), the dark-safe `?` Quick Guide modal, and extracting [`../scripts/md_to_pdf.py`](../scripts/md_to_pdf.py) turned an engineer's cockpit into a tool curious friends can pick up in minutes.

### What We Would Do Even Earlier Next Time

1. **Wire ESLint, `tests/setup.js` polyfills, and SemVer tags on Day 1 (`v8.0.0`):** Adding them earlier prevents accumulated noise (`no-useless-assignment`, jsdom storage stderr traces) and preserves clean release archaeology.
2. **Split View Renderers Around `450` LOC Proactively:** Extracting SVG geometry (`cme-radar-svg.js`) and overlay editors (`swm-view-sky-editor.js`) once rather than after crossing `800` LOC keeps diffs smaller.
3. **Save Real Vendor Payloads Immediately as Sanitized Fixtures:** Every time a real JSON sample (Ecowitt HP2560, RainViewer, NOAA Kp rollover) entered `tests/fixtures/`, regressions vanished permanently.

### Final Verdict

**Feature-Complete & Ready to Chase Auroras.** There are **zero** blocking defects (`0` P0, `0` P1, `0` P2), zero outstanding security issues, zero unarchived plans, and complete documentation in both human-friendly (`USER_GUIDE.md` / `USER_GUIDE.pdf`) and engineering (`CDR v1-v3`, `CHANGELOG.md`, `AGENTS.md`) layers. Unless a physical-phone field outing surfaces a real usability snag or you later want an opt-in night alert chime, **SWM `v8.20.7` needs no more code additions -- it is ready to enjoy.**

---

## 7. Cross-References

- [`critical_design_review_v2.md`](critical_design_review_v2.md) -- Mid-Cycle CDR `v2.0.0` (`v8.12.0` -> `v8.17.0` closure)
- [`critical_design_review.md`](critical_design_review.md) -- Baseline CDR `v1.0.0` (`v7.11.0`)
- [`USER_GUIDE.md`](USER_GUIDE.md) / [`USER_GUIDE.pdf`](USER_GUIDE.pdf) -- Plain-English User Guide & Aurora Science Primer (`../scripts/md_to_pdf.py`)
- [`../plans/README.md`](../plans/README.md) & [`../plans/archive/README.md`](../plans/archive/README.md) -- Archived Plans 1-6 (`v8.0.0`-`v8.20.7`)
- [`../README.md`](../README.md) | [`../AGENTS.md`](../AGENTS.md) | [`../CHANGELOG.md`](../CHANGELOG.md)
