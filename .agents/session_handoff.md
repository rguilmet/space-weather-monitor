# Session Handoff & Context Baseline

**Last Updated:** December 6, 2026  
**Release Baseline:** `SWM v8.19.0` (annotated SemVer tags `v8.1.0`–`v8.19.0`; Plan 5 Wave A **Complete** & Plan 6 Wave A **Complete**; `8/8` CDR `v2.0.0` findings closed; `0` `npm audit` vulnerabilities; `16` test files / `112` tests passing, ESLint 10 `0` errors/`0` warnings, Vite 6.4+ production build clean, zero secrets, all relative Markdown links verified)  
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
6. **Plan 5 Wave A — Ecowitt PWS Model, Settings & Security (`v8.19.0`):**
   - Added pure `src/models/swm-model-pws.js` supporting **Option A (Direct Cloud API v3, default) + Option B (Custom HTTPS Relay)** for **HP2560 + WS90 + WH40 + WH57 + AQIN + 8× WH31E + 6× WH34 + Soil**, imperial-to-metric normalization, 3h pressure trend, `30 m` staleness, and `redactPwsUrl()`.
   - Added the **PWS** tab inside Settings (live **Test Connection** discovery summary + **Clear PWS Credentials**), `60 s` polling in `src/main.js`, CSP `https://api.ecowitt.net`, `NETWORK_ONLY_HOSTS` + param scrubbing in `public/sw.js`, `check_secrets.py v1.1.0`, `MODULE_MANIFEST` (`38` entries), and `tests/plan5-wave-a-pws.test.js` (`5` tests).

---

## 2. Active Workspace State & Cleanups (`2026-12-06`)

* **Repository Sync & Tags:** `main...origin/main` cleanly synced at `v8.19.0` with annotated SemVer tags `v8.1.0` through `v8.19.0`.
* **Deferred Validation:** Mobile live UI validation on physical phone / GitHub Pages was intentionally deferred by user request.
* **Private Capture & Credential Boundary:** Personal yard photos stay strictly under `.gitignore`'d `images/panorama/`, and future Ecowitt PWS credentials/MACs stay exclusively inside browser `safeStorage`.

---

## 3. Immediate Next Priorities

1. **Plan 5 Wave B (Next Active Build) — Viewing Conditions Fusion & `card-pws-outdoor` (`plans/plan_5_ecowitt_pws_integration.md`):**
   - Fuse live WS90/WH40 surface metrics & rain override into *Viewing Conditions* and *Tactical HUD*, and ship toggleable `card-pws-outdoor` (`src/views/swm-view-pws.js`).
   - Follow with **Wave C**: `card-pws-aqin` (AQIN air quality), `card-pws-zones` (`8× WH31E + 6× WH34 + 1× Soil` with editable channel names), and live validation on the user's HP2560 station.
2. **Plan 6 Wave B (Optional Polish):** Animated GOES IR loops or METAR station pins on the radar map if desired after live use of Wave A.
3. **Deferred Mobile Live Validation:** Whenever ready on a phone, test GitHub Pages responsive layout, NWS/METAR ground truth, 2h manual sky overrides, Auto Day/Night panorama lighting, and `card-radar-sat`.

---

## 4. Authoritative Reference Links

* **Overview & Charter:** [`../README.md`](../README.md) | [`../AGENTS.md`](../AGENTS.md) | [`../CHANGELOG.md`](../CHANGELOG.md) | [`../CONTRIBUTING.md`](../CONTRIBUTING.md)
* **Roadmaps & CDR Audits:** [`../plans/README.md`](../plans/README.md) | [`../plans/plan_6_weather_radar_and_satellite.md`](../plans/plan_6_weather_radar_and_satellite.md) | [`../plans/plan_5_ecowitt_pws_integration.md`](../plans/plan_5_ecowitt_pws_integration.md) | [`../plans/archive/README.md`](../plans/archive/README.md) | [`../doc/critical_design_review_v2.md`](../doc/critical_design_review_v2.md) | [`../doc/critical_design_review.md`](../doc/critical_design_review.md)
* **Anchor, Archive & Skills:** [`hyper-context-anchor.md`](hyper-context-anchor.md) | [`archive/README.md`](archive/README.md) | [`skills/swm-release-verify/SKILL.md`](skills/swm-release-verify/SKILL.md) | [`skills/swm-horizon-panorama/SKILL.md`](skills/swm-horizon-panorama/SKILL.md) | [`skills/swm-api-diagnostics/SKILL.md`](skills/swm-api-diagnostics/SKILL.md)
