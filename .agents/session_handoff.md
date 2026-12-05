# Session Handoff & Context Baseline

**Last Updated:** December 5, 2026  
**Release Baseline:** `SWM v8.16.0` (annotated SemVer tags `v8.1.0`–`v8.16.0`; Plan 4 **Complete** across Waves A–D; `12` test files / `95` tests passing, ESLint `0` errors/`0` warnings, Vite production build clean, zero secrets, all relative Markdown links verified)  
**Scripts & Tooling:** `scripts/verify.mjs` (`DEP0190` fixed), `scripts/check_secrets.py v1.0.0`, `scripts/verify_docs.py v1.1.0`, `scripts/build_horizon_panorama.py v1.0.0`  
**Shell / Runtime:** Windows PowerShell 5.1 (use `;`, never `&&`/`||`), Node.js v26 LTS (prepend `C:\Program Files\nodejs;` to `$env:Path`), Python 3  
**Tracking Policy:** Option A — sanitized `.agents/` tracked in Git and gated by `scripts/check_secrets.py` (zero local user paths, API keys, or personal coordinates)

---

## 1. Completed Verification Milestones

1. **Plan 1 Modernization & Core (`v8.0.0`–`v8.2.0`):** Migrated SWM to Vite 6 + Tailwind v4 + ES modules + Vitest, closed CDR `v1.0.0` P0/P1/Security findings (`21/21`), added single-source `__APP_VERSION__` stamping, Card Registry (`17` cards, `3` presets), and PWA Service Worker.
2. **Plan 2 Observatory UX (`v8.3.0`–`v8.7.2`):** Shipped Sun/Moon diurnal sky arcs, full-width interactive Sky Panorama (`sky-view`), CME plasma shell radar + bullseye bridge, Kp threshold & hover tooltips, framed sparklines, and solar-calibrated `build_horizon_panorama.py v1.0.0`.
3. **Viewing Conditions, HUD & Plan 3 (`v8.8.0`–`v8.12.0`):** Added Viewing Conditions (Local Sky) with 15-pip egg timer + rollover sync, Tactical HUD calibration (`BUILDING` vs `ACTIVE`, dynamic `MLAT`, HPI/OVATION oval, strategic CME watch), Plan 3 Option C LIVE CME list & segmented controls, Auto Day/Night panorama photo lighting, and 4-model Open-Meteo median consensus + disagreement indicator.
4. **Plan 4 Wave A (`v8.13.0`):** Closed CDR `v2.0.0` findings `F-1`–`F-7` (`fetchWithTimeout()` across all 8 `fetch()` sites, Open-Meteo 4-model `minutely_15=` nowcast sync, HUD clearing fix, `tick(false)` dirty-flag rendering, timestamp gating, verdict rounding, `30 m` polling fallback).
5. **Plan 4 Wave B (`v8.14.0`):** Scrubbed sensitive query params from `public/sw.js` cache keys (`toSafeCacheKey()`), eliminated Node `DEP0190` (`scripts/verify.mjs`), silenced jsdom `safeStorage` test warnings (`tests/setup.js`), split `plan2-card-ux.test.js` into 4 focused suites + `tests/plan4-wave-b.test.js`, removed dead CSS, synced `MODULE_MANIFEST` (`30` entries) & docs, added tracked `.agents/` + 3 skills, and tagged `v8.1.0`–`v8.14.0`.
6. **Plan 4 Wave C (`v8.15.0`):** Added US NWS/METAR (`api.weather.gov`) airport ground-truth observation row & divergence escalation, 2-hour manual `"Report Local Sky"` override (`swm_manual_sky_v1`), Tactical HUD sky ground-truth integration, CSP + SW host allowlist, and `tests/plan4-wave-c.test.js` (`8` tests).
7. **Plan 4 Wave D (`v8.16.0` — Plan 4 Complete):** Split `swm-view-telemetry.js` (`450` LOC) + `swm-view-hud.js` (`443` LOC) and `swm-view-sky.js` (`479` LOC) + `swm-view-sky-editor.js` (`476` LOC) cleanly under `550` LOC, integrated **ESLint 9** (`eslint.config.js`) into `npm run verify` + CI with `0` errors/`0` warnings, synced `MODULE_MANIFEST` (`32` entries), and added `tests/plan4-wave-d.test.js` (`3` tests).

---

## 2. Active Workspace State & Cleanups (`2026-12-05`)

* **Repository Sync & Tags:** `main...origin/main` cleanly synced at `v8.16.0` with annotated SemVer tags `v8.1.0` through `v8.16.0`.
* **Deferred Minor Finding (`F-8`):** Changing coordinates in Settings triggers `updateLocation()` and clicking **Save & Refresh** immediately calls `startFetchers()`, causing a harmless double-fetch on coordinate save.
* **Private Capture Boundary:** Personal yard photos and generated skylines stay solely inside `.gitignore`'d `images/panorama/` and are never committed.

---

## 3. Immediate Next Priorities

1. **Archive Completed Plan 4 (optional housekeeping) & Field Validation:** Exercise NWS/METAR airport fallback, 2h manual sky overrides, and Auto Day/Night panorama lighting in live browser use (`npm run dev` / GitHub Pages).
2. **Deferred Minor Finding (`F-8`):** Optional polish to deduplicate the back-to-back weather fetch when changing coordinates in Settings then immediately clicking **Save & Refresh**.
3. **Milestone Handoff Discipline:** Update this file only at milestone boundaries or session wrap-ups (skip on routine patch bumps per `AGENTS.md`).

---

## 4. Authoritative Reference Links

* **Overview & Charter:** [`../README.md`](../README.md) | [`../AGENTS.md`](../AGENTS.md) | [`../CHANGELOG.md`](../CHANGELOG.md) | [`../CONTRIBUTING.md`](../CONTRIBUTING.md)
* **Roadmaps & CDR Audits:** [`../plans/README.md`](../plans/README.md) | [`../plans/plan_4_cdr_v2_remediation.md`](../plans/plan_4_cdr_v2_remediation.md) | [`../plans/plan_3_cme_list_and_flight_deck_polish.md`](../plans/plan_3_cme_list_and_flight_deck_polish.md) | [`../plans/plan_2_card_ux_and_observatory_polish.md`](../plans/plan_2_card_ux_and_observatory_polish.md) | [`../doc/critical_design_review_v2.md`](../doc/critical_design_review_v2.md) | [`../doc/critical_design_review.md`](../doc/critical_design_review.md)
* **Anchor, Archive & Skills:** [`hyper-context-anchor.md`](hyper-context-anchor.md) | [`archive/README.md`](archive/README.md) | [`skills/swm-release-verify/SKILL.md`](skills/swm-release-verify/SKILL.md) | [`skills/swm-horizon-panorama/SKILL.md`](skills/swm-horizon-panorama/SKILL.md) | [`skills/swm-api-diagnostics/SKILL.md`](skills/swm-api-diagnostics/SKILL.md)
