# Session Handoff & Context Baseline

**Last Updated:** December 6, 2026  
**Release Baseline:** `SWM v8.21.0` (annotated SemVer tags `v8.1.0`-`v8.21.0`; Plans 1-6 **Complete & Archived**, including Plan 6 Wave B animated GOES IR loops & METAR pins; CDR `v3.0.0` complete with `0` P0/P1/P2 findings; `0` `npm audit` vulnerabilities; `17` test files / `118` tests passing, ESLint 10 `0` errors/`0` warnings, Vite 6.4+ build clean with `dist/USER_GUIDE.pdf`, zero secrets, all relative Markdown links verified)  
**Scripts & Tooling:** `scripts/verify.mjs` (`DEP0190` fixed), `scripts/check_secrets.py v1.1.0`, `scripts/verify_docs.py v1.2.0`, `scripts/build_horizon_panorama.py v1.0.0`  
**Shell / Runtime:** Windows PowerShell 5.1 (use `;`, never `&&`/`||`), Node.js v26 LTS (prepend `C:\Program Files\nodejs;` to `$env:Path`), Python 3  
**Tracking Policy:** Option A -- sanitized `.agents/` tracked in Git and gated by `scripts/check_secrets.py` (zero local user paths, API keys, or personal coordinates)

---

## 1. Completed Verification Milestones

1. **Plans 1-3 (`v8.0.0`-`v8.12.0`):** Vite 6 + Tailwind v4 ES-module migration, closed all `21/21` CDR `v1.0.0` items, shipped `17`-card Card Registry, HPI & OVATION oval, Sun/Moon arcs, full-width Sky Panorama + Auto Day/Night photo lighting & horizon CLI, CME plasma shell radar + bullseye bridge, Option C LIVE CME list scoping, Viewing Conditions with 4-model 15m consensus + egg timer, and Tactical HUD calibration.
2. **Plan 4 (`v8.13.0`-`v8.16.0` -- Complete & Archived):** Closed CDR `v2.0.0` findings `F-1`-`F-7`, tracked sanitized `.agents/` + 3 skills, scrubbed sensitive query params in `public/sw.js` (`toSafeCacheKey()`), eliminated Node `DEP0190`, silenced jsdom `localStorage` test noise (`tests/setup.js`), added US NWS/METAR (`api.weather.gov`) ground truth + 2h manual `"Report Local Sky"` override, extracted `swm-view-hud.js` & `swm-view-sky-editor.js`, and wired ESLint into `npm run verify` + CI.
3. **Kp Index UTC-Midnight Gap Resilience (`v8.16.1`):** Fixed missing Kp bar chart slots during NOAA JSON rollover gaps by anchoring `generateKpBarChartSVG()` to 3-hour UTC buckets (`.kp-bar-gap` placeholders + `"No NOAA data"` tooltips) and adding `parseKp3DayForecastText()` / `mergeKpGapBackfill()` against NOAA's 3-day text forecast (`tests/kp-gap-resilience.test.js`).
4. **Cleanup, Tooling Upgrades, Refactors & Plan 5 (`v8.17.0`):** Fixed `F-8`, upgraded ESLint 10 + Vitest 5 (`0` `npm audit` vulns), split `swm-model-nws.js`, `cme-radar-svg.js`, `swm-model-kp.js`, archived Plans 1-4, authored Plan 5.
5. **Plan 6 Wave A -- Weather Radar & GOES Satellite Card (`v8.18.0` -> `v8.18.2`):** Added keyless `card-radar-sat` in `astro` (`lg:grid-cols-2`) with Option 1 `Expand [Expand]`, Esri Dark Gray Base + World Boundaries overlay, RainViewer (`Z4-Z7`) + IEM NEXRAD/GOES-IR + NOAA STAR GOES-19/18 sectors, and `Opac %` / `Z` controls.
6. **Plan 5 -- Ecowitt HP2560 PWS Integration (`v8.19.0` Wave A -> `v8.20.0` Waves B & C Complete):**
   - **Wave A (`v8.19.0`):** Pure `src/models/swm-model-pws.js` (Option A Direct Cloud API v3 + Option B Custom HTTPS Relay), Settings -> PWS tab with live **Test Connection** discovery, `60 s` polling, CSP/SW cache-key scrubbing, and `check_secrets.py v1.1.0`.
   - **Waves B & C (`v8.20.0`), Astro Polish (`v8.20.1`) & AQIN / Ordering / Power Telemetry (`v8.20.2`-`v8.20.6`):** Fused fresh WS90/WH40 readings into *Viewing Conditions* & *Tactical HUD*, shipped 3 toggleable PWS cards (`pws-outdoor` with WS90/Cap/Rain voltage + WH57 5-bar battery strip, `pws-zones` renamed **"Property Sensors (PWS)"** with per-channel WH31E/`temperature_sensor_ch*` WH34/Soil batteries + 4-column layout for 7-8 WH34 probes, and `pws-aqin` with full 6-block WH46 combo parsing + ` DC` / 5-bar indicator in `#astro-grid` + `schemaVersion: 2` order migration alongside symmetric `9`-card `#card-grid`), and refined Sun/Moon cards to a fixed `0 deg-90 deg` Az/El grid with Highest/Equinox/Lowest solar reference arcs.

---

## 2. Active Workspace State & Cleanups (`2026-12-06`)

* **Repository Sync & Tags:** `main...origin/main` cleanly synced at `v8.21.0` with annotated SemVer tags `v8.1.0` through `v8.21.0`.
* **Onboarding & Tooling (`v8.20.7`):** [`../doc/USER_GUIDE.md`](../doc/USER_GUIDE.md), [`../doc/USER_GUIDE.pdf`](../doc/USER_GUIDE.pdf), general-purpose [`../scripts/md_to_pdf.py`](../scripts/md_to_pdf.py), dark/Night-Vision-safe `#guide-modal`, and [`../doc/critical_design_review_v3.md`](../doc/critical_design_review_v3.md) all shipped and verified.
* **Deferred Validation:** Mobile live UI validation on physical phone / GitHub Pages was intentionally deferred by user request.
* **Private Capture & Credential Boundary:** Personal yard photos stay strictly under `.gitignore`'d `images/panorama/`, and Ecowitt PWS credentials, MACs, and custom channel labels (`swm_pws_config_v1`, `swm_pws_labels_v1`) stay exclusively inside browser `safeStorage`.

---

## 3. Immediate Next Priorities

1. **Feature-Complete Baseline (`v8.21.0`):** All 6 plans (including Plan 6 Wave B animated RealEarth GOES IR loops & click-to-inspect airport METAR pins), CDR `v3.0.0` retrospective, `USER_GUIDE.md`/`pdf`, and in-app Quick Guide modal are complete and pushed.
2. **Deferred Mobile Live Validation:** Whenever ready on a phone, test GitHub Pages responsive layout, touch pan/zoom on `radar-sat`, NWS/METAR ground truth, 2h manual sky overrides, Auto Day/Night panorama lighting, and the 3 PWS cards.
3. **Strictly Optional Future Ideas (`R-4`):** Opt-in night storm audio/browser alerts if ever wanted.

---

## 4. Authoritative Reference Links

* **Overview & Charter:** [`../README.md`](../README.md) | [`../AGENTS.md`](../AGENTS.md) | [`../CHANGELOG.md`](../CHANGELOG.md) | [`../CONTRIBUTING.md`](../CONTRIBUTING.md)
* **Roadmaps & CDR Audits:** [`../plans/README.md`](../plans/README.md) | [`../plans/archive/plan_6_weather_radar_and_satellite.md`](../plans/archive/plan_6_weather_radar_and_satellite.md) | [`../plans/archive/plan_5_ecowitt_pws_integration.md`](../plans/archive/plan_5_ecowitt_pws_integration.md) | [`../plans/archive/README.md`](../plans/archive/README.md) | [`../doc/critical_design_review_v3.md`](../doc/critical_design_review_v3.md) | [`../doc/critical_design_review_v2.md`](../doc/critical_design_review_v2.md) | [`../doc/critical_design_review.md`](../doc/critical_design_review.md)
* **Anchor, Archive & Skills:** [`hyper-context-anchor.md`](hyper-context-anchor.md) | [`archive/README.md`](archive/README.md) | [`skills/swm-release-verify/SKILL.md`](skills/swm-release-verify/SKILL.md) | [`skills/swm-horizon-panorama/SKILL.md`](skills/swm-horizon-panorama/SKILL.md) | [`skills/swm-api-diagnostics/SKILL.md`](skills/swm-api-diagnostics/SKILL.md)
