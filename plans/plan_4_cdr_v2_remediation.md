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

- **Cross-Project `.agents/` & Skills Support (aligned with `RTK_Rover`):**
  - Add `.agents/hyper-context-anchor.md` *(hyphens, ~25–35 lines, no YAML frontmatter)* mirroring `RTK_Rover`'s ultra-dense single-page layout: `# Hyper-Context Anchor: Space Weather Monitor (`vX.Y.Z`)` followed by 4 tight bullet groups:
    1. **Core Stack, APIs & Cadences** (Symmetric MVC data flows, NASA DONKI, NOAA SWPC solar wind / HPI / OVATION, Open-Meteo 4-model `minutely_15=`/`hourly=` consensus, poll intervals).
    2. **UI, Card Deck & Config Architecture** (`card-registry.js`, `store.js` dirty flags, `safeStorage` keys, `swm-config.js` single-source thresholds).
    3. **Hard Roadblocks (Zero-Tolerance):** numbered invariants (strict CSP / no inline `on*=`, `escapeHtml()` + `safeExternalUrl()`, CSV formula neutralization, model/view separation, `safeStorage` boundary, no secrets/personal coordinates/user paths).
    4. **Build, Verification & Git Gates:** exact PowerShell 5.1 verification commands (`npm run verify`, `check_secrets.py`, `verify_docs.py`), repo ownership, and active plan links.
  - Add `.agents/session_handoff.md` *(underscore — matches `RTK_Rover`, ~45–60 lines, no YAML frontmatter)* with `# Session Handoff & Context Baseline`, key-value metadata block (`Last Updated`, `Baseline` version/`HEAD`/test count/build status, script versions, shell note), and 4 sections:
    1. `## 1. Completed Verification Milestones`
    2. `## 2. Active Workspace State & Cleanups (`YYYY-MM-DD`)`
    3. `## 3. Immediate Next Priorities`
    4. `## 4. Authoritative Reference Links` (relative links to `CHANGELOG.md`, active/archived `plans/`, `doc/`, `AGENTS.md`, `hyper-context-anchor.md`).
  - Reserve `.agents/archive/` for retiring historical one-off prompts or reviews out of active context (matches `RTK_Rover/.agents/archive/`).
  - Add repo-local `.agents/skills/<skill-name>/SKILL.md` runbooks *(YAML frontmatter `name` + `description`, imperative numbered sections, optional `scripts/` subfolder; mirrors `Arduino/.agents/skills/` inside this standalone repo for automatic workspace discovery)*:
    - `swm-release-verify` — version bump (`package.json`), MVC/CSP/XSS/storage pre-flight audit, `npm run verify` gate, tiered doc sync, annotated SemVer Git tag & push.
    - `swm-horizon-panorama` — end-to-end horizon silhouette and 360° panorama photo workflow via `scripts/build_horizon_panorama.py` (keeping personal photos under `.gitignore`'d `images/panorama/`).
    - `swm-api-diagnostics` *(optional)* — live feed triage and offline fixture verification for NASA DONKI, NOAA SWPC, and Open-Meteo 4-model `minutely_15=` consensus.
  - Update `AGENTS.md` with cross-project rules distilled from `RTK_Rover`:
    - Session start/wrap-up references to `.agents/hyper-context-anchor.md` and `.agents/session_handoff.md`.
    - **Tiered Documentation Sync Cadence:** routine patch (`vX.Y.Z`) updates `CHANGELOG.md`, `README.md` version badge, and only directly affected domain docs (skip `.agents/*.md`); minor (`vX.Y.0`) / architectural updates also sync `README.md`, `doc/`, `plans/`, and `MODULE_MANIFEST`; update `.agents/*.md` only at milestone boundaries or session handoffs — **never duplicate `CHANGELOG.md` inside `.agents/`**.
    - **Model-Transition Rule Audit** (prune obsolete model-specific workarounds; promote recurring multi-step workflows into `.agents/skills/`), **Code Preservation & Chat Token Discipline** (zero `// ...` truncation placeholders in edits, preserve inline comments), and **Escalation Gate** (return to Plan Mode if `npm run verify` fails twice on the same issue or an unexpected architectural conflict arises).
  - **Git-Tracking Policy *(confirm before Wave B execution)*:** `RTK_Rover` lists `.agents/` in `.gitignore` (local-only, allowing machine-specific paths/ports), whereas SWM tracks `AGENTS.md` in Git. Choose: **(A, Recommended)** track sanitized `.agents/` (zero user paths, keys, or personal coordinates, gated by `scripts/check_secrets.py`), **(B)** `.gitignore` `.agents/` to match `RTK_Rover`, or **(C)** hybrid (track `.agents/skills/` + `hyper-context-anchor.md`, ignore `session_handoff.md` + `archive/`).
- Expand `scripts/verify_docs.py` `MD_FILES` (currently hardcoded to 6 files, omitting `doc/critical_design_review_v2.md`, `plans/plan_2_*.md`, `plans/plan_3_*.md`, `plans/plan_4_*.md`, and any tracked `.agents/*.md`) so all active relative Markdown links are checked.
- Sync `README.md`, `plans/README.md` (`Plan 1` completion status), and `src/config/swm-config.js` `MODULE_MANIFEST`.
- Strip dead `.btn-ai` / `.dynamic-time` CSS from `src/styles/main.css`.
- Strip `api_key` query parameters from `public/sw.js` cache keys; resolve Node `DEP0190` in `scripts/verify.mjs`; silence jsdom `localStorage` test stderr spam with Vitest `setupFiles`; un-nest/split `tests/plan2-card-ux.test.js`; create annotated SemVer Git tags.

### Wave C — Optional Observed Sky Ground Truth *(Planned)*

- Add nearest **NWS/METAR (`api.weather.gov`)** airport observation line on Viewing Conditions (real ceilometer clouds & active drizzle/rain missed by NWP models) and/or a manual `"Report Local Sky"` override.

### Wave D — Structural Refactor *(Planned)*

- Split `src/views/swm-view-telemetry.js` (`868` LOC → extract HUD module) and `src/views/swm-view-sky.js` (`865` LOC → extract editor/photo module); add ESLint to `npm run verify`.
