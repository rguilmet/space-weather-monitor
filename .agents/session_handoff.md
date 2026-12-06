# Session Handoff & Context Baseline

**Last Updated:** December 6, 2026  
**Release Baseline:** `SWM v8.20.6` (annotated SemVer tags `v8.1.0`–`v8.20.6`; Plans 5 & 6 **Complete & Archived**; `8/8` CDR `v2.0.0` findings closed; `0` `npm audit` vulnerabilities; `17` test files / `116` tests passing, ESLint 10 `0` errors/`0` warnings, Vite 6.4+ production build clean, zero secrets, all relative Markdown links verified)  
**Scripts & Tooling:** `scripts/verify.mjs` (`DEP0190` fixed), `scripts/check_secrets.py v1.1.0`, `scripts/verify_docs.py v1.2.0`, `scripts/build_horizon_panorama.py v1.0.0`  
**Shell / Runtime:** Windows PowerShell 5.1 (use `;`, never `&&`/`||`), Node.js v26 LTS (prepend `C:\Program Files\nodejs;` to `$env:Path`), Python 3  
**Tracking Policy:** Option A — sanitized `.agents/` tracked in Git and gated by `scripts/check_secrets.py` (zero local user paths, API keys, or personal coordinates)

---

## 1. Completed Verification Milestones

1. **Plans 1–3 (`v8.0.0`–`v8.12.0`):** Vite 6 + Tailwind v4 ES-module migration, closed all `21/21` CDR `v1.0.0` items, shipped `17`-card Card Registry, HPI & OVATION oval, Sun/Moon arcs, full-width Sky Panorama + Auto Day/Night photo lighting & horizon CLI, CME plasma shell radar + bullseye bridge, Option C LIVE CME list scoping, Viewing Conditions with 4-model 15m consensus + egg timer, and Tactical HUD calibration.
2. **Plan 4 (`v8.13.0`–`v8.16.0` — Complete & Archived):** Closed CDR `v2.0.0` findings `F-1`–`F-7`, tracked sanitized `.agents/` + 3 skills, scrubbed sensitive query params in `public/sw.js` (`toSafeCacheKey()`), eliminated Node `DEP0190`, silenced jsdom `localStorage` test noise (`tests/setup.js`), added US NWS/METAR (`api.weather.gov`) ground truth + 2h manual `"Report Local Sky"` override, extracted `swm-view-hud.js` & `swm-view-sky-editor.js`, and wired ESLint into `npm run verify` + CI.
3. **Kp Index UTC-Midnight Gap Resilience (`v8.16.1`):** Fixed missing Kp bar chart slots during NOAA JSON rollover gaps by anchoring `generateKpBarChartSVG()` to 3-hour UTC buckets (`.kp-bar-gap` placeholders + `"No NOAA data"` tooltips) and adding `parseKp3DayForecastText()` / `mergeKpGapBackfill()` against NOAA's 3-day text forecast (`tests/kp-gap-resilience.test.js`).
4. **Cleanup, Tooling Upgrades, Refactors & Plan 5 (`v8.17.0`):** Fixed `F-8`, upgraded ESLint 10 + Vitest 5 (`0` `npm audit` vulns), split `swm-model-nws.js`, `cme-radar-svg.js`, `swm-model-kp.js`, archived Plans 1–4, authored Plan 5.
5. **Plan 6 Wave A — Weather Radar & GOES Satellite Card (`v8.18.0` → `v8.18.2`):** Added keyless `card-radar-sat` in `astro` (`lg:grid-cols-2`) with Option 1 `Expand ⤢`, Esri Dark Gray Base + World Boundaries overlay, RainViewer (`Z4–Z7`) + IEM NEXRAD/GOES-IR + NOAA STAR GOES-19/18 sectors, and `Opac %` / `Z` controls.
6. **Plan 5 — Ecowitt HP2560 PWS Integration (`v8.19.0` Wave A → `v8.20.0` Waves B & C Complete):**
   - **Wave A (`v8.19.0`):** Pure `src/models/swm-model-pws.js` (Option A Direct Cloud API v3 + Option B Custom HTTPS Relay), Settings → PWS tab with live **Test Connection** discovery, `60 s` polling, CSP/SW cache-key scrubbing, and `check_secrets.py v1.1.0`.
   - **Waves B & C (`v8.20.0`), Astro Polish (`v8.20.1`) & AQIN / Ordering / Power Telemetry (`v8.20.2`–`v8.20.6`):** Fused fresh WS90/WH40 readings into *Viewing Conditions* & *Tactical HUD*, shipped 3 toggleable PWS cards (`pws-outdoor` with WS90/Cap/Rain voltage + WH57 5-bar battery strip, `pws-zones` renamed **"Property Sensors (PWS)"** with per-channel WH31E/`temperature_sensor_ch*` WH34/Soil batteries + 4-column layout for 7–8 WH34 probes, and `pws-aqin` with full 6-block WH46 combo parsing + `⚡ DC` / 5-bar indicator in `#astro-grid` + `schemaVersion: 2` order migration alongside symmetric `9`-card `#card-grid`), and refined Sun/Moon cards to a fixed `0°–90°` Az/El grid with Highest/Equinox/Lowest solar reference arcs.

---

## 2. Active Workspace State & Cleanups (`2026-12-06`)

* **Repository Sync & Tags:** `main...origin/main` cleanly synced at `v8.20.6` with annotated SemVer tags `v8.1.0` through `v8.20.6`.
* **Deferred Validation:** Mobile live UI validation on physical phone / GitHub Pages was intentionally deferred by user request.
* **Private Capture & Credential Boundary:** Personal yard photos stay strictly under `.gitignore`'d `images/panorama/`, and Ecowitt PWS credentials, MACs, and custom channel labels (`swm_pws_config_v1`, `swm_pws_labels_v1`) stay exclusively inside browser `safeStorage`.

---

## 3. Immediate Next Priorities

1. **Documentation, Screenshots & Archive Cleanup (post-`v8.20.6` — Complete):** `README.md`, `plans/`, `AGENTS.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, and `.agents/` synced for `v8.20.6`, `v8` screenshots added under `images/v8/` (old captures in `images/v7/`), completed Plans 5 & 6 moved to `plans/archive/`, and 7 superseded `v7` PDFs (including `FLIGHT MANUAL [v2].pdf`) archived to `doc/archive/v7/`.
2. **Live User Validation (`v8.20.x`):** Reload the live dashboard and confirm **Backyard Weather (`pws-outdoor`)**, **Property Sensors (`pws-zones`)**, **Indoor Air Quality (`pws-aqin`)**, *Viewing Conditions* fusion, and the Sun/Moon Az/El grid + seasonal arcs match the HP2560 console.
3. **Plan 6 Wave B (Optional Polish):** Animated GOES IR loops or METAR station pins on the radar map if desired after live use of Wave A.
4. **Deferred Mobile Live Validation:** Whenever ready on a phone, test GitHub Pages responsive layout, NWS/METAR ground truth, 2h manual sky overrides, Auto Day/Night panorama lighting, `card-radar-sat`, and the 3 PWS cards.

---

## 4. Authoritative Reference Links

* **Overview & Charter:** [`../README.md`](../README.md) | [`../AGENTS.md`](../AGENTS.md) | [`../CHANGELOG.md`](../CHANGELOG.md) | [`../CONTRIBUTING.md`](../CONTRIBUTING.md)
* **Roadmaps & CDR Audits:** [`../plans/README.md`](../plans/README.md) | [`../plans/archive/plan_6_weather_radar_and_satellite.md`](../plans/archive/plan_6_weather_radar_and_satellite.md) | [`../plans/archive/plan_5_ecowitt_pws_integration.md`](../plans/archive/plan_5_ecowitt_pws_integration.md) | [`../plans/archive/README.md`](../plans/archive/README.md) | [`../doc/critical_design_review_v2.md`](../doc/critical_design_review_v2.md) | [`../doc/critical_design_review.md`](../doc/critical_design_review.md)
* **Anchor, Archive & Skills:** [`hyper-context-anchor.md`](hyper-context-anchor.md) | [`archive/README.md`](archive/README.md) | [`skills/swm-release-verify/SKILL.md`](skills/swm-release-verify/SKILL.md) | [`skills/swm-horizon-panorama/SKILL.md`](skills/swm-horizon-panorama/SKILL.md) | [`skills/swm-api-diagnostics/SKILL.md`](skills/swm-api-diagnostics/SKILL.md)
