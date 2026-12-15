# Plan 2: Card UX, Telemetry Integrity & Observatory Polish

**Status:** Complete (`v8.7.0`)  
**Target Releases:** `v8.5.0` (Wave A) -> `v8.6.0` (Wave B) -> `v8.7.0` (Wave C)  
**Baseline:** `main @ f5b7b5b` (`v8.4.1`)

---

## Overview & Motivation

Following the Phase 3 observatory upgrades (`v8.1.0`-`v8.4.1`), a full card-by-card functional and visual audit identified:

1. **Above-the-Fold Hero Height & Hit-Cone Scale:** The Hero section slightly exceeded standard laptop viewport height, while the centered `Sun -> Earth Hit Cone` bullseye (`56x56`) in `#cme-radar-bridge` was undersized.
2. **Real Telemetry Bugs:**
   - `main.js` passed current wall-clock `now` instead of `viewData.solarTimestamp` into the L1 solar wind & transit card renderers, masking real NOAA stream lag/staleness detection (`getLagStatus`).
   - Tactical HUD (`swm-view-telemetry.js`) always labeled CMEs `INBOUND CME` with a red timer even for past events, and omitted required `Kp` and local sky cloud status.
   - `Sky Watch` footer evaluated `"Today"` with `new Date()` rather than simulated time in `TEST` mode.
   - `North Scope` grid lines lacked ` degM` units and did not label current `OVAL` reach latitude.
3. **Unused Already-Fetched Telemetry:** Magnetopause standoff ($R_E$) & dynamic pressure (`nPa`), `NOAA Propagated` vs `L1 Ballistic` source, 24h Peak Flare & Active Region count, dual-hemisphere HPI GW, Kp required-threshold reference line, status-colored sparklines with 24h Min/Max bounds, Open-Meteo 12h cloud trend & dew point, `-18 deg` Astronomical Night zone & Moon-Free Dark window, Sky Watch top planet, and Panorama North aurora horizon glow.

---

## Execution Waves

### Wave A (`v8.5.0`) -- Hero Compactness, Larger Hit Cone & Telemetry Fixes

- **Hero Viewport & Hit Cone (`index.html`, `src/styles/main.css`, `src/views/cme-view.js`):**
  - Compact top chassis/header/hero spacing and radar minimum heights (`#radar-ecliptic` `118px`, `#radar-meridional` `92px`, `.horizon-widget` `310px`, `#cme-intel-panel` scroll note `46px`) while preserving the unobstructed `#cme-radar-bridge`.
  - Enlarge `#cme-target-bullseye` SVG to `84x84` (`viewBox="-64 -64 128 128"`) with `N / S / E / W` limb labels and a `30 deg` ring marker.
- **L1 Lag Detection (`src/main.js`):**
  - Pass `windTs = isSim ? now : viewData.solarTimestamp` into `renderBzCard`, `renderBtCard`, `renderDensityCard`, `renderSpeedCard`, `renderTempCard`, and `renderArrivalCard`.
- **Tactical HUD Lifecycle & Viewing Verdict (`src/views/swm-view-telemetry.js`, `src/main.js`):**
  - Derive CME lifecycle via `computeCmeRadarState()` to display `INBOUND CME`, `IMPACTING NOW`, `PASSING CME`, `UPCOMING CME`, or `PAST CME` (with dimmed `T+` timer on past events).
  - Add `Need Kp >= X` badge and live Local Sky cloud status pill fed from `SWMWeatherModel.getState()`.
- **North Scope & Sky Watch Fixes (`src/views/swm-view-scope.js`, `src/views/swm-view-astro-events.js`, `src/main.js`):**
  - Label North Scope grid lines in ` degM` and display live `OVAL XX.X degM` reach indicator on `#ui-curtain`.
  - Pass effective `now` into `SWMViewAstroEvents.renderSkyWatchCard` so `TEST` mode dates match simulation time.
- **Gate:** Automated tests (`tests/plan2-card-ux.test.js`), `npm run verify`, `v8.5.0` release.

---

### Wave B (`v8.6.0`) -- Telemetry & Forecast Depth (9-Card Grid)

- **Dynamic Status-Colored Sparklines & 24h Min/Max (`src/views/swm-charts.js`, `src/views/swm-view-telemetry.js`, `src/config/swm-config.js`):**
  - Color solar wind & transit sparklines dynamically using each metric's live severity hex rather than hardcoded green.
  - Display `Min X / Max Y` 24h extrema on sparkline headers and standardize Temperature unit `'Kelvin'` -> `'K'`.
- **Kp Threshold Line & Twilight Legend (`src/views/swm-charts.js`, `src/views/swm-view-telemetry.js`, `src/main.js`):**
  - Draw dashed `REQ Kp X` line on the 3-day Kp bar chart using `geomagneticLat` and render a compact `Day * Twil * Night` legend beneath the twilight strip.
- **L1 Transit, Solar Cycle & HPI/OVATION Depth (`src/views/swm-view-telemetry.js`, `src/views/swm-view-aurora.js`, `src/main.js`):**
  - Surface `NOAA Propagated` / `L1 Ballistic` source pill, `Rmp X.X R_E` (red `GEO BREACH` alert below `6.6 R_E`), and `Pdyn` (`nPa`) on L1 Transit.
  - Surface `24h Peak` flare class (derived from `xray.history`) and `Active Regions` count on Solar Cycle.
  - Surface both `N` and `S` hemispheric power (`GW`) and `Min-Max GW` scale on HPI & OVATION.
- **Gate:** Automated tests (`tests/plan2-card-ux.test.js`), `npm run verify`, `v8.6.0` release.

---

### Wave C (`v8.7.0`) -- Wide Sky & Local Observatory Polish

- **Local Conditions Forecast Depth (`src/config/swm-config.js`, `src/models/swm-model-weather.js`, `src/views/swm-view-weather.js`):**
  - Fetch `dew_point_2m` and `forecast_days=2` from Open-Meteo (with Magnus fallback when absent), extract `next12hClouds`, and render a **12h Cloud Cover Trend** chart alongside **Dew Point / Fog Risk** readout.
- **Sun & Moon Darkness Insights (`src/views/swm-view-astro.js`):**
  - Shade the `-18 deg` Astronomical Night zone below the horizon on the Sun diurnal arc.
  - Compute and display tonight's **Moon-Free Dark** window (`Sun < -18 deg` and `Moon < 0 deg`) on the Moon Data card.
- **Sky Watch & Sky Panorama Polish (`src/models/swm-model-astro-events.js`, `src/views/swm-view-astro-events.js`, `src/views/swm-view-sky.js`, `src/main.js`):**
  - Highlight **Top Planet Tonight** in Sky Watch using `computePlanetPositions()`.
  - Render a poleward **Aurora Horizon Glow** gradient behind Sky Panorama stars/horizon when auroral reach/KP/OVATION approaches the observer's horizon, plus a live **`Az deg / Alt deg`** cursor readout in Horizon Editor mode.
- **Gate:** Automated tests (`tests/plan2-card-ux.test.js`), `npm run verify`, mark Plan 2 Complete, `v8.7.0` release.

---

## References

- [Plans Index](../README.md)
- [Critical Design Review](../../doc/critical_design_review.md)
- [Plan 1: Hardening & Modernization](plan_1_swm_hardening_and_modernization.md)
