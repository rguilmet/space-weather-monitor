# **Space Weather Monitor**

**A self-contained, real-time dashboard for aurora chasers and space weather enthusiasts.**

![Space Weather Monitor v8 -- Live Mode Flight Deck](images/v8/Live_001.png)

## **About The Project**

**Space Weather Monitor** is a modular Vite + Tailwind CSS progressive web application designed to help users track real-time space weather conditions and predict Aurora Borealis visibility.

Originally developed to monitor conditions from **Standish, Maine**, the project has evolved into a comprehensive "Flight Deck" for space weather. It aggregates complex data from NOAA SWPC, NASA DONKI, 4-model Open-Meteo sky forecasts, live weather radar / GOES satellite imagery, an optional personal weather station, and celestial calculations into a customizable tactical dashboard.

It allows users to answer the ultimate question: *"Is there an aurora right now, is the sky clear, and is it dark enough to see it?"*

### **Current Release (`v8.21.2`)**

Modernized on **Symmetric MVC** with a reconfigurable **21-card** workspace (3 layout presets), dark/Night-Vision-safe **Quick Guide** modal (`?` beside Settings), and PWA support (`dist/sw.js`):

1. **The Core Monitor & Tactical HUD:** Real-time solar wind/IMF tracking, HPI/OVATION auroral oval, dynamic ` degM` aurora reach, and calibrated verdict states.
2. **The CME Radar:** A Dual-View (Ecliptic/Meridional) visualization of NASA's Enlil spiral with moving plasma shell, hit-cone bullseye, and LIVE threat prioritization.
3. **Local Sky & Observatory:**
   * 4-model (`GFS/HRRR`, `ECMWF`, `ICON`, `GEM`) 15-minute `minutely_15=` sky consensus with a 15-pip egg timer, nearest **NWS/METAR (`api.weather.gov`)** airport ground truth, and a 2-hour manual **"Report Local Sky"** override.
   * Keyless **Weather Radar & GOES Satellite** card (`RainViewer` + `IEM NEXRAD/GOES IR` + `NOAA STAR GOES-19/18` sectors on an Esri Dark Gray basemap).
   * Fixed-scale `0 deg-90 deg` **Sun & Moon Az/El arcs** with a faint azimuth/elevation grid, plus highest-solstice / equinox / lowest-solstice solar reference arcs.
   * **Sky Watch** (meteor showers & dark windows) and a full-width **Sky Panorama** (planets, stars, constellations, custom horizon mask, Auto Day/Night photo lighting).
4. **Optional Backyard Weather Station (Ecowitt):** Connect an **Ecowitt HP2560** console (Cloud API v3 *or* your own HTTPS relay) for three toggleable cards -- **Backyard Weather** (WS90 / WH40 dual rain / WH57 lightning with device batteries), **Property Sensors** (8x WH31E, 6-8x WH34, soil probes with editable labels and per-sensor battery), and **Indoor Air Quality** (AQIN CO2, PM1.0/2.5/4.0/10, T&RH). Fresh live readings also fuse into **Viewing Conditions** and the **Tactical HUD** (`Manual` > `PWS Rain` > `NWS METAR` > `Open-Meteo`).
5. **The Flight Recorder & Time Machine:** Diagnostics CSV exports alongside temporal replay/planning using the Inverse Physics Engine (TEST mode).

## **Documentation**

* [**User Guide & Aurora Science Primer**](doc/USER_GUIDE.md) ([**PDF**](doc/USER_GUIDE.pdf)) -- Plain-English guide to how the solar wind creates the aurora, a 60-second "Should I Go Outside Tonight?" checklist, and a card-by-card walkthrough of every instrument.
* [**Historical Archive**](doc/archive/README.md) -- Superseded `v7` Flight Manual (`FLIGHT MANUAL [v2].pdf`), early development reports, and December 2025 collaboration prompts. *(This `README.md` and [`CHANGELOG.md`](CHANGELOG.md) now serve as the up-to-date `v8` guide.)*
* [**Critical Design Review (v3.0.0) & Retrospective**](doc/critical_design_review_v3.md) -- Current architecture, security, and retrospective audit at `v8.20.7` (`0` P0/P1/P2 findings; `117/117` tests; Plans 1-6 archived).
* [**Critical Design Review (v2.0.0)**](doc/critical_design_review_v2.md) -- Mid-cycle engineering audit of `v8.12.0` (`main @ 334af47`) and Plan 4 closure (`8/8` findings resolved at `v8.17.0`).
* [**Critical Design Review (v1.0.0)**](doc/critical_design_review.md) -- Historical baseline audit of `v7.11.0` and modernization roadmap.
* [**Engineering Plans**](plans/README.md) -- Completed **Plans 1-6** (`v8.0.0`-`v8.20.6`, including [**Plan 5**](plans/archive/plan_5_ecowitt_pws_integration.md) Ecowitt PWS and [**Plan 6**](plans/archive/plan_6_weather_radar_and_satellite.md) Weather Radar & GOES Satellite) are archived under [`plans/archive/`](plans/archive/README.md).
* [**Engineering Charter**](AGENTS.md) & [**Changelog**](CHANGELOG.md) -- Repository architecture rules, tiered docs discipline, and SemVer release history.
* [**Screenshots**](#screenshots-v8) -- Current `v8` captures live in `images/v8/`; the previous `v7` set is preserved in `images/v7/`.

## **Key Features**

### **Real-Time Telemetry & Tactics**

* **Tactical HUD:** A "Heads-Up Display" consolidating all metrics into an instant "Go/No-Go" status.  
* **Solar Wind:** Live streams of Speed ($km/s$), Density ($p/cm^3$), and Temperature.  
* **Mag Field (IMF):** Real-time $Bt$ (Strength) and $Bz$ (Direction) with "Stoplight" indicators.  
* **L1 Propagation Delay:** A countdown timer calculating exactly when a shockwave detected at the L1 satellite will hit Earth.  
* **Solar Cycle:** Monitors **F10.7 Radio Flux** and **X-Ray Flares** for background activity levels.  
* **Aurora Oval:** NOAA **Hemispheric Power (HPI)** and **OVATION** horizon probability.

### **Dual-View CME Radar**

* **Ecliptic View:** A top-down look at the solar system, tracking CMEs as they travel from the Sun to Earth.  
* **Meridional View:** A side-profile view to determine if a CME is traveling above or below the Earth's orbital plane.  
* **Impact Prediction:** Automatic countdowns to predicted impact times based on NASA DONKI data.

### **Celestial & Local Conditions**

* **SunCalc Integration:** Accurate calculation of Astronomical Twilight (True Dark) and Moon Phases.  
* **Sun & Moon Arcs:** Azimuth-vs-elevation arcs on a fixed `0 deg-90 deg` grid, with a `-18 deg` astronomical-night band and a Moon-Free Dark window.  
* **Moon Veil:** Visualizes how moon illumination (>50%) washes out aurora visibility.  
* **Cloud Cover:** Real-time "Go/No-Go" sky data via **Open-Meteo** 4-model consensus, cross-checked against nearest airport **METAR** and your own **manual sky report**.  
* **Radar & Satellite:** Animated precipitation radar and GOES cloud imagery, with a one-click `Expand [Expand]` full-width mode.

### **Backyard Weather Station (Optional)**

* **Ecowitt HP2560 support:** Direct Cloud API v3 (default) or a custom HTTPS relay, configured in **Settings -> PWS** with a live **Test Connection** sensor-discovery readout.  
* **Three toggleable cards:** Backyard Weather, Property Sensors, and Indoor Air Quality, each with metric/imperial toggle and device battery/power indicators.  
* **Privacy-first:** Credentials stay in this browser's `localStorage`, bypass Service Worker Cache Storage, and are never sent to SWM servers.

### **The Flight Recorder**

* **Data Export:** Download raw CSV logs of Solar Wind history and Kp Forecasts for personal analysis.  
* **Privacy-First:** All data processing happens in your browser. API Keys are stored in localStorage and never sent to our servers.

### **The Time Machine**

* **Simulation Mode:** Detach the dashboard from "Now."  
* **Planning:** Scroll forward to check future moon/twilight alignments.  
* **Review:** Scroll back to replay past storms using the **Inverse Physics Engine**.

## **Technology Stack**

* **Core & Build:** HTML5, Vanilla ES6+ modules, **Vite 6**, **Tailwind CSS v4**, PWA Service Worker (`public/sw.js`).
* **Testing & Quality:** **ESLint 10** (`eslint.config.js`), **Vitest 5** (`jsdom` + `tests/setup.js`, 17 test files / 118 tests), offline API fixtures, `scripts/check_secrets.py`, `scripts/verify_docs.py`.
* **Architecture:** **Symmetric MVC** (Model-View-Controller) with dirty-flag selective rendering (`src/core/store.js`).
  * *Models* (`src/models/`) handle fetching (`fetchWithTimeout`), normalization, and physics.
  * *Views* (`src/views/`) handle the "Flight Deck" DOM & SVG visualization.
  * *Controller / Registry* (`src/main.js`, `src/core/card-registry.js`, `src/ui/settings-controller.js`) manages timers, Time Bridge, and layout presets.
* **Data Sources:**  
  * [**NOAA SWPC**](https://www.swpc.noaa.gov/)**:** Real-time solar wind/IMF, Kp forecast, GOES X-ray, HPI, and OVATION aurora oval.
  * [**NASA DONKI**](https://kauai.ccmc.gsfc.nasa.gov/DONKI/)**:** CME and WSA-Enlil Simulation data.
  * [**Open-Meteo**](https://open-meteo.com/)**:** 4-model (`gfs_seamless`, `ecmwf_ifs025`, `icon_seamless`, `gem_seamless`) 15-minute/hourly sky consensus.
  * [**NOAA NWS (`api.weather.gov`)**](https://www.weather.gov/documentation/services-web-api)**:** Nearest US airport METAR ceilometer & precipitation ground truth (plus 2-hour manual sky override).
  * [**Esri Dark Gray / RainViewer / SSEC RealEarth / IEM / NOAA STAR GOES**](https://www.rainviewer.com/)**:** Keyless dark-sky basemap & border labels, animated precipitation radar, animated GOES-19/18 Band 13 IR cloud loops, and regional sector imagery.
  * [**Ecowitt Cloud API v3**](https://api.ecowitt.net/)**:** *(Optional, user-supplied keys)* personal weather station telemetry -- WS90, WH40, WH57, AQIN, WH31E, WH34, and soil probes.
  * [**SunCalc**](https://github.com/mourner/suncalc)**:** Celestial twilight, solar/lunar arcs, and illumination calculations.

## **Roadmap (Plans 1-6 Complete & Archived)**

Completed roadmaps (**Plans 1-6**, `v8.0.0`-`v8.20.6`) are archived under [`plans/archive/`](plans/archive/README.md) and indexed in [`plans/README.md`](plans/README.md):

* **Completed Foundations (`v8.0.0`-`v8.21.0`):** Vite/Tailwind modularization, 21-card Card Registry, HPI & OVATION oval, Sky Watch events, Sky Panorama + Auto Day/Night photo lighting & horizon CLI, 4-model 15-minute weather consensus, LIVE CME prioritization, CDR `v2.0.0` `8/8` remediation, ESLint 10 + Vitest 5 (`0` `npm audit` vulns), **Weather Radar & GOES Satellite** card ([Plan 6 Waves A & B](plans/archive/plan_6_weather_radar_and_satellite.md): animated RainViewer radar, animated GOES-19/18 Band 13 IR cloud loops via RealEarth, and click-to-inspect airport METAR pins), fixed-scale Az/El Sun & Moon arcs, full **Ecowitt HP2560 PWS integration** ([Plan 5](plans/archive/plan_5_ecowitt_pws_integration.md)), plain-English [`USER_GUIDE.md`](doc/USER_GUIDE.md) / [`USER_GUIDE.pdf`](doc/USER_GUIDE.pdf), and dark-safe in-app Quick Guide modal.
* **Deferred:** Live validation of the responsive layout on a physical phone / GitHub Pages.

## **Development Workflow & AI Collaboration**

SWM uses a repository-native engineering workflow defined in [`AGENTS.md`](AGENTS.md):

* **Architectural Charter & Context:** [`AGENTS.md`](AGENTS.md), `.agents/hyper-context-anchor.md`, and `.agents/session_handoff.md` provide a compact architectural baseline and rolling handoff state without bloating the production bundle.
* **On-Demand Skills & Quality Gates:** `.agents/skills/` houses standard runbooks (`swm-release-verify`, `swm-horizon-panorama`, `swm-api-diagnostics`), backed by `npm run verify` (ESLint, Vitest, Vite build, secret scan, and doc link verification).
* **Historical Origin:** The original December 2025 "Golden Session" web-chat prompts and `manifesto.js` workflow are preserved for reference under [`doc/archive/protocol/`](doc/archive/protocol/).

## **Getting Started**

### **Prerequisites**

* A modern web browser (Chrome, Firefox, Edge, Safari) or the hosted GitHub Pages app: `https://rguilmet.github.io/space-weather-monitor/`
* **Node.js LTS** (for local Vite dev/build & Vitest testing)

### **Installation & Running Locally**

1. Clone the repository:
   ```bash
   git clone https://github.com/rguilmet/space-weather-monitor.git
   cd space-weather-monitor
   ```
2. Install dependencies and start the Vite development server:
   ```bash
   npm install
   npm run dev
   ```
3. Or build the static production bundle (`dist/`) and preview locally:
   ```bash
   npm run build
   npm run preview
   ```
4. Open **Settings** (gear icon, bottom-right) and configure:
   * **Location** -- your observing latitude/longitude (or *Use Browser GPS*).
   * **Cards** -- preset profiles, per-card visibility/order, and Export/Import Layout JSON.
   * **System** -- *(optional)* a NASA API key for higher DONKI rate limits.
   * **PWS** -- *(optional)* your Ecowitt Cloud v3 `application_key` / `api_key` / console MAC (or a custom HTTPS relay URL), then **Test Connection**.
   * **Raw Data / Diagnostics / Manifest** -- raw JSON downloads, CSV exports, and the loaded-module version manifest.

*(See [CONTRIBUTING.md](CONTRIBUTING.md) for local security hook setup, `npm run verify`, and CI/GitHub Pages details.)*

## **License & Credits**

* **Application Source (`src/`, `scripts/`, `tests/`):** Licensed under the [MIT License](LICENSE) -- Copyright (c) 2025-2026 Roland Guilmet (`rguilmet`) and project contributors (Collab: w/ Gemini).
* **Authored Documentation (`doc/`, `README.md`):** Licensed under [Creative Commons Attribution 4.0 International (CC-BY-4.0)](https://creativecommons.org/licenses/by/4.0/).
* **Author Attribution:** Roland Guilmet (`rguilmet`) -- see [`CITATION.cff`](CITATION.cff).

* Data courtesy of **NOAA Space Weather Prediction Center**.  
* CME Data courtesy of **NASA / CCMC (DONKI)**.  
* Weather Data courtesy of **Open-Meteo** and the **NOAA National Weather Service**.  
* Radar & Satellite imagery courtesy of **RainViewer**, **Iowa Environmental Mesonet (IEM)**, **NOAA NESDIS STAR (GOES-19/18)**, and the **Esri** Dark Gray basemap.  
* Celestial Calculations powered by **SunCalc**.

## **Screenshots (v8)**

*Captured from `v8.20.6`. Dashboard scroll captures run top-to-bottom; the previous `v7` set is archived in [`images/v7/`](images/v7/).*

### **Dashboard -- Live Mode**

**Tactical HUD, aurora scope & dual-view CME radar**

![Tactical HUD, aurora scope, and dual-view CME radar.](images/v8/Live_001.png)

**Kp index, Bz and Bt (IMF) with 24-hour history**

![Kp index, Bz, and Bt telemetry cards.](images/v8/Live_002.png)

**Solar wind density, speed, and temperature**

![Solar wind density, speed, and temperature cards.](images/v8/Live_003.png)

**Solar cycle, HPI & OVATION, and L1-to-Earth transit**

![Solar cycle, HPI and OVATION, and L1 transit cards.](images/v8/Live_004.png)

**Sun & Moon azimuth/elevation arcs with solstice/equinox reference arcs**

![Sun and Moon data cards with Az/El grid and seasonal solar arcs.](images/v8/Live_005.png)

**Viewing Conditions (with METAR and PWS) beside Weather Radar & GOES Satellite**

![Viewing Conditions and Weather Radar and GOES Satellite cards.](images/v8/Live_006.png)

**Sky Watch and Backyard Weather (PWS)**

![Sky Watch and Backyard Weather cards.](images/v8/Live_007.png)

**Property Sensors (PWS) and Indoor Air Quality (AQIN)**

![Property Sensors and Indoor Air Quality cards.](images/v8/Live_008.png)

**Sky Panorama (planets, stars, constellations, and local horizon)**

![Sky Panorama card with planets, stars, and horizon mask.](images/v8/Live_009.png)

### **Dashboard -- Test (Simulation) Mode**

![Space Weather Monitor in TEST (simulation) mode.](images/v8/Test_001.png)

### **Settings (Application Details)**

**Location**

![Settings -- Location.](images/v8/Settings_Location.png)

**Cards (presets, visibility, order, Export/Import Layout JSON)**

![Settings -- Cards.](images/v8/Settings_Cards.png)

**System (NASA API key)**

![Settings -- System.](images/v8/Setting_System.png)

**PWS (Ecowitt credentials -- keys masked, console MAC blurred)**

![Settings -- PWS.](images/v8/Setting_PWS.png)

**Raw Data**

![Settings -- Raw Data.](images/v8/Setting_Raw_Data.png)

**Diagnostics**

![Settings -- Diagnostics.](images/v8/Setting_Diagnostics.png)

**Manifest**

![Settings -- Manifest.](images/v8/Settings_Manifest.png)
