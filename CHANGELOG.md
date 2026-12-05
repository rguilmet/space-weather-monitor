# Changelog

All notable changes to **Space Weather Monitor (SWM)** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- `doc/critical_design_review.md` (`v1.0.0`) — Comprehensive Critical Design Review benchmarking `SWM v7.11.0` against `RTK-Rover` and `Magnetic_Field_Scanner` standards.
- `plans/README.md` and `plans/plan_1_swm_hardening_and_modernization.md` (`v1.1.0`) — Gated roadmap toward `v8.0.0` (Vite + compiled Tailwind + Vitest, reconfigurable card dashboard, GitHub Pages, PWS + Astro readiness).
- `AGENTS.md`, `CONTRIBUTING.md`, `.gitattributes`, `sample.secrets.local`, `scripts/check_secrets.py`, and `scripts/install_git_hooks.py`.
- `tests/fixtures/` anonymized NOAA/weather JSON fixtures and `scripts/verify_phase1.py` offline verification suite.

### Changed
- Scrubbed exact 14-decimal coordinates from `src/swm-config.js` `USER_DEFAULTS` in favor of generic placeholder defaults.
- Renamed `images/Solar Weather Monitor - Settings - Diagnstics.png` -> `Diagnostics.png` and fixed broken links in `README.md`.
- Removed dead Gemini AI key/model/UI plumbing (`Option A`) ahead of future opt-in "AI Sky & Aurora Brief" card design.
- Hardened `src/swm-controller.js` (`USER_DEFAULTS`, timer cleanup in `startFetchers()`, key clearing on save, single `DOMContentLoaded` bootstrap, `SWMViewChrome.updateOffsetDisplay()` fix).

### Fixed
- **P0-1 (`src/swm-model.js`):** Added dual-schema parser in `updateKpStream()` supporting NOAA SWPC's object-array JSON format alongside legacy array-of-arrays.
- **P0-2 (`src/swm-model.js`):** Added `parseUtcTimestamp()` to prevent double-`ZZ` `Invalid Date` errors on ISO-8601 `time_tag` values in `propagated-solar-wind.json`.
- **P0-3 (`src/swm-controller.js`, `src/swm-model-weather.js`):** Fixed `APP_DEFAULTS` -> `USER_DEFAULTS` typo and replaced truthiness location checks with `Number.isFinite()`.
- **P0-4 (`src/swm-model-weather.js`):** Fixed `cloud_cover || 100` turning `0%` clear skies into `100% Obscured (RED)`.
- **P0-5 (`src/swm-view-telemetry.js`):** Fixed `renderTacticalHUD()` to use `data.celestial?.isNight` instead of unpopulated `celestialTimes.isNightTime`.
- **P1-1 (`src/swm-model-solar.js`):** Filtered GOES X-ray stream to `0.1-0.8nm`, guarded `0.0` eclipse dropouts, and computed 1-hour trend by actual timestamp delta.
- **P1-2 (`src/swm-model-solar.js`):** Filtered `solar_regions.json` to the latest `observed_date` before summing active sunspots.
- **P1-3 (`src/swm-model-solar.js`):** Selected newest `time_tag` in reverse-chronological `f107_cm_flux.json`.
- **P1-4 (`src/swm-config.js`, `src/swm-model-weather.js`):** Requested `timezone=GMT` from Open-Meteo and parsed timestamps explicitly as UTC.
- **P1-10 (`src/swm-model-solar.js`, `src/swm-view-chrome.js`, HTML):** Fixed `isStale` detection when solar fetches fail and added `swm-model-solar.js` to the Settings Manifest modal.

## [7.11.0] - 2025-12-16

### Added
- Initial GitHub baseline (`d2237c4`) converging Core Solar Wind/Kp Monitor, Dual-View CME Radar, Sun/Moon Celestial Cards, North-Scope Horizon Widget, Solar Cycle (`swm-model-solar.js`), Flight Recorder CSV Export (`swm-diagnostics.js`), and Time Machine (`SIM_SCENARIO_TAPE`).
