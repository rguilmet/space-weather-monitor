# Changelog

All notable changes to **Space Weather Monitor (SWM)** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [8.0.0] - 2026-12-05

### Added
- **Vite + Compiled Tailwind CSS v4 + Vitest (`package.json`, `vite.config.js`, `index.html`, `src/styles/main.css`):** Replaced runtime CDN Tailwind/SunCalc/Marked scripts with a strict-CSP, offline-ready static bundle (`dist/` with `base: './'`).
- **Reconfigurable Card Registry & Workspace Profiles (`src/core/card-registry.js`):** Added selectable/reorderable cards across Space Weather, Local Weather, and Astronomical Events with saved presets (`Aurora Chase`, `Compact Tactical`, `Local Sky & PWS Foundation`) and JSON layout export/import.
- **GitHub Actions CI & GitHub Pages Workflow (`.github/workflows/ci.yml`):** Automated `check_secrets.py`, `verify_docs.py`, `npm test`, `npm run build`, and `actions/deploy-pages` deployment.
- **Vitest Suite (`tests/sanitize.test.js`, `tests/parsers.test.js`, `tests/views-and-cards.test.js`):** Automated unit & JSDOM tests for API parsers, XSS/CSV security, shockwave animation stability, and Card Registry.
- `doc/critical_design_review.md` (`v1.0.0`) — Comprehensive Critical Design Review benchmarking `SWM v7.11.0` against `RTK-Rover` and `Magnetic_Field_Scanner` standards.
- `plans/README.md` and `plans/plan_1_swm_hardening_and_modernization.md` (`v1.1.0`) — Gated roadmap toward `v8.0.0+`.
- `AGENTS.md`, `CONTRIBUTING.md`, `.gitattributes`, `sample.secrets.local`, `scripts/check_secrets.py`, `scripts/install_git_hooks.py`, `scripts/verify_docs.py`, and `tests/fixtures/`.

### Changed
- Migrated all `src/` modules from legacy global scripts + versioned HTML (`Solar Weather Monitor-v7.11.0.html`, `manifesto.js`) into structured ES modules (`src/{config,core,diagnostics,models,styles,utils,views,main.js}`).
- Separated 1 Hz clock & CME countdown updates from dirty-flagged full card renders (`P1-9`), eliminating 1 Hz DOM thrashing.
- Scrubbed exact 14-decimal coordinates from `src/config/swm-config.js` `USER_DEFAULTS` and added optional Browser GPS geolocation button.
- Renamed `images/Solar Weather Monitor - Settings - Diagnstics.png` -> `Diagnostics.png` and fixed broken links in `README.md`.
- Removed dead Gemini AI key/model/UI plumbing (`Option A`) ahead of future opt-in "AI Sky & Aurora Brief" card design.
- Hardened raw data downloads so NASA API keys are never injected into DOM `href` attributes.

### Fixed
- **P0-1 (`src/models/swm-model.js`):** Added dual-schema `parseKpPayload()` supporting NOAA SWPC's object-array JSON format alongside legacy array-of-arrays.
- **P0-2 (`src/utils/time.js`, `src/models/swm-model.js`):** Added `parseUtcTimestamp()` to prevent double-`ZZ` `Invalid Date` errors on ISO-8601 `time_tag` values in `propagated-solar-wind.json`.
- **P0-3 (`src/main.js`, `src/models/swm-model-weather.js`):** Fixed `APP_DEFAULTS` -> `USER_DEFAULTS` typo and replaced truthiness location checks with `Number.isFinite()`.
- **P0-4 (`src/models/swm-model-weather.js`):** Fixed `cloud_cover || 100` turning `0%` clear skies into `100% Obscured (RED)`.
- **P0-5 (`src/views/swm-view-telemetry.js`):** Fixed `renderTacticalHUD()` to use `data.celestial?.isNight` instead of unpopulated `celestialTimes.isNightTime`.
- **P1-1..P1-4 (`src/models/swm-model-solar.js`, `src/models/swm-model-weather.js`):** Filtered GOES X-ray to `0.1-0.8nm` with `0.0` eclipse guard, filtered `solar_regions.json` to latest `observed_date`, selected newest `f107_cm_flux.json` entry, requested `timezone=GMT` from Open-Meteo, and fixed `isStale`.
- **P1-7..P1-10 & Security:** Fixed `startFetchers()` timer leaks, NASA key clearing, `SWMViewChrome.updateOffsetDisplay()`, single `DOMContentLoaded` bootstrap, CSS `--status-color` glow animation, `.you-marker` `display: flex`, `safeStorage` in weather view, XSS escaping (`escapeHtml` / `safeExternalUrl`), CSV formula neutralization (`sanitizeCsvCell`), `URL.revokeObjectURL`, and `CMEView` shockwave DOM node preservation (`P1-9`).

## [7.11.0] - 2025-12-16

### Added
- Initial GitHub baseline (`d2237c4`) converging Core Solar Wind/Kp Monitor, Dual-View CME Radar, Sun/Moon Celestial Cards, North-Scope Horizon Widget, Solar Cycle (`swm-model-solar.js`), Flight Recorder CSV Export (`swm-diagnostics.js`), and Time Machine (`SIM_SCENARIO_TAPE`).
