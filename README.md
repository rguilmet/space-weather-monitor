# **Space Weather Monitor**

**A self-contained, real-time dashboard for aurora chasers and space weather enthusiasts.**

## **📖 About The Project**

**Space Weather Monitor** is a modular Vite + Tailwind CSS progressive web application designed to help users track real-time space weather conditions and predict Aurora Borealis visibility.

Originally developed to monitor conditions from **Standish, Maine**, the project has evolved into a comprehensive "Flight Deck" for space weather. It aggregates complex data from NOAA SWPC, NASA DONKI, 4-model Open-Meteo sky forecasts, and celestial calculations into a customizable tactical dashboard.

It allows users to answer the ultimate question: *"Is there an aurora right now, is the sky clear, and is it dark enough to see it?"*

### **Current Release (`v8.20.1`)**

Modernized on **Symmetric MVC** with a reconfigurable 21-card workspace and PWA support (`dist/sw.js`):

1. **The Core Monitor & Tactical HUD:** Real-time solar wind/IMF tracking, HPI/OVATION auroral oval, dynamic `°M` aurora reach, and calibrated verdict states.
2. **The CME Radar:** A Dual-View (Ecliptic/Meridional) visualization of NASA's Enlil spiral with moving plasma shell, hit-cone bullseye, and Plan 3 LIVE threat prioritization.
3. **Viewing Conditions, Weather Radar, Backyard PWS & Sky Panorama:** 4-model (`GFS/HRRR`, `ECMWF`, `ICON`, `GEM`) 15-minute `minutely_15=` sky consensus + 15-pip egg timer, nearest **NWS/METAR (`api.weather.gov`)** airport ground truth + 2-hour manual `"Report Local Sky"` override, optional **Ecowitt HP2560 PWS** live surface/rain fusion + 3 toggleable PWS cards (**Backyard Weather**, **Indoor AQIN**, and customizable **Property & Soil Zones**), keyless **Weather Radar & GOES Satellite** card (`RainViewer` + `IEM NEXRAD/GOES IR` + `NOAA STAR GOES-19/18`), fixed-scale `0°–90°` Az/El diurnal Sun/Moon arcs with solstice/equinox solar overlays, custom horizon mask, and Auto Day/Night panorama photo lighting.
4. **The Flight Recorder & Time Machine:** Diagnostics CSV/bundle exports alongside temporal replay/planning using the Inverse Physics Engine.

## **📚 Documentation**

* [**Flight Manual (v2)**](doc/FLIGHT%20MANUAL%20%5Bv2%5D.pdf) — Detailed user guide, science primers, and troubleshooting tips.
* [**Critical Design Review (v2.0.0)**](doc/critical_design_review_v2.md) — Updated engineering audit of `v8.12.0` (`main @ 334af47`), CDR `v1.0.0` closure verification, and Plan 4 closure (`8/8` findings resolved at `v8.17.0`).
* [**Critical Design Review (v1.0.0)**](doc/critical_design_review.md) — Historical baseline audit of `v7.11.0` and modernization roadmap.
* [**Engineering Plans**](plans/README.md) — Active roadmap ([**Plan 6**](plans/plan_6_weather_radar_and_satellite.md): Weather Radar & Satellite Wave A; [**Plan 5**](plans/plan_5_ecowitt_pws_integration.md): Ecowitt PWS integration complete at `v8.20.0`; archived [**Plans 1–4**](plans/archive/README.md) complete across `v8.0.0`–`v8.16.0`).
* [**Engineering Charter**](AGENTS.md) & [**Changelog**](CHANGELOG.md) — Repository architecture rules, tiered docs discipline, and SemVer release history.

## **✨ Key Features**

### **📡 Real-Time Telemetry & Tactics**

* **Tactical HUD:** A "Heads-Up Display" consolidating all metrics into an instant "Go/No-Go" status.  
* **Solar Wind:** Live streams of Speed ($km/s$), Density ($p/cm^3$), and Temperature.  
* **Mag Field (IMF):** Real-time $Bt$ (Strength) and $Bz$ (Direction) with "Stoplight" indicators.  
* **L1 Propagation Delay:** A countdown timer calculating exactly when a shockwave detected at the L1 satellite will hit Earth.  
* **Solar Cycle:** Monitors **F10.7 Radio Flux** and **X-Ray Flares** for background activity levels.

### **☄️ Dual-View CME Radar**

* **Ecliptic View:** A top-down look at the solar system, tracking CMEs as they travel from the Sun to Earth.  
* **Meridional View:** A side-profile view to determine if a CME is traveling above or below the Earth's orbital plane.  
* **Impact Prediction:** Automatic countdowns to predicted impact times based on NASA DONKI data.

### **🔭 Celestial & Local Conditions**

* **SunCalc Integration:** Accurate calculation of Astronomical Twilight (True Dark) and Moon Phases.  
* **Moon Veil:** Visualizes how moon illumination (\>50%) washes out aurora visibility.  
* **Cloud Cover:** Real-time "Go/No-Go" weather data via **Open-Meteo**.

### **💾 The Flight Recorder**

* **Data Export:** Download raw CSV logs of Solar Wind history and Kp Forecasts for personal analysis.  
* **Privacy-First:** All data processing happens in your browser. API Keys are stored in localStorage and never sent to our servers.

### **⏱️ The Time Machine**

* **Simulation Mode:** Detach the dashboard from "Now."  
* **Planning:** Scroll forward to check future moon/twilight alignments.  
* **Review:** Scroll back to replay past storms using the **Inverse Physics Engine**.

## **🛠 Technology Stack**

* **Core & Build:** HTML5, Vanilla ES6+ modules, **Vite 6**, **Tailwind CSS v4**, PWA Service Worker (`public/sw.js`).
* **Testing & Quality:** **ESLint 10** (`eslint.config.js`), **Vitest 5** (`jsdom` + `tests/setup.js`), offline API fixtures, `scripts/check_secrets.py`, `scripts/verify_docs.py`.
* **Architecture:** **Symmetric MVC** (Model-View-Controller) with dirty-flag selective rendering (`src/core/store.js`).
  * *Models* (`src/models/`) handle fetching (`fetchWithTimeout`), normalization, and physics.
  * *Views* (`src/views/`) handle the "Flight Deck" DOM & SVG visualization.
  * *Controller / Registry* (`src/main.js`, `src/core/card-registry.js`, `src/ui/settings-controller.js`) manages timers, Time Bridge, and layout presets.
* **Data Sources:**  
  * [**NOAA SWPC**](https://www.swpc.noaa.gov/)**:** Real-time solar wind/IMF, Kp forecast, GOES X-ray, HPI, and OVATION aurora oval.
  * [**NASA DONKI**](https://kauai.ccmc.gsfc.nasa.gov/DONKI/)**:** CME and WSA-Enlil Simulation data.
  * [**Open-Meteo**](https://open-meteo.com/)**:** 4-model (`gfs_seamless`, `ecmwf_ifs025`, `icon_seamless`, `gem_seamless`) 15-minute/hourly sky consensus.
  * [**NOAA NWS (`api.weather.gov`)**](https://www.weather.gov/documentation/services-web-api)**:** Nearest US airport METAR ceilometer & precipitation ground truth (plus 2-hour manual sky override).
  * [**Esri Dark Gray / RainViewer / IEM NEXRAD & GOES**](https://www.rainviewer.com/)**:** Keyless dark-sky basemap & border labels, animated precipitation radar, and North America GOES-East/West Band 13 IR & sector cloud imagery.
  * [**SunCalc**](https://github.com/mourner/suncalc)**:** Celestial twilight, solar/lunar arcs, and illumination calculations.

## **🔮 Roadmap (Plan 5 Wave A Complete — Wave B Next)**

Active roadmaps live in [`plans/plan_5_ecowitt_pws_integration.md`](plans/plan_5_ecowitt_pws_integration.md) (`Wave A` complete at `v8.19.0`) and [`plans/plan_6_weather_radar_and_satellite.md`](plans/plan_6_weather_radar_and_satellite.md) (`Wave A` complete at `v8.18.2`), while completed Plans 1–4 are archived under [`plans/archive/`](plans/archive/README.md):

* **Completed Foundations (`v8.0.0`–`v8.19.0`):** Vite/Tailwind modularization, 18-card Card Registry, HPI & OVATION oval, Sky Watch events, Sky Panorama + Auto Day/Night photo lighting & horizon CLI, 4-model 15-minute weather consensus, Plan 3 LIVE CME prioritization, CDR `v2.0.0` `8/8` remediation, ESLint 10 + Vitest 5 (`0` `npm audit` vulns), Plan 6 Wave A (**Weather Radar & GOES Satellite** card with Esri Dark Gray base), and **Plan 5 Wave A** (Ecowitt HP2560 PWS model, Option A/B Settings tab + Test Connection, SW `network-only` + secret scanner hardening).
* **Next ([Plan 5 Waves B–C](plans/plan_5_ecowitt_pws_integration.md)):** Fuse live WS90/WH40 telemetry into *Viewing Conditions* & *Tactical HUD*, and add the 3 toggleable PWS cards (`card-pws-outdoor`, `card-pws-aqin`, `card-pws-zones`).

## **🤝 Development Workflow & AI Collaboration**

SWM uses a repository-native engineering workflow defined in [`AGENTS.md`](AGENTS.md):

* **Architectural Charter & Context:** [`AGENTS.md`](AGENTS.md), `.agents/hyper-context-anchor.md`, and `.agents/session_handoff.md` provide a compact architectural baseline and rolling handoff state without bloating the production bundle.
* **On-Demand Skills & Quality Gates:** `.agents/skills/` houses standard runbooks (`swm-release-verify`, `swm-horizon-panorama`, `swm-api-diagnostics`), backed by `npm run verify` (Vitest, Vite build, secret scan, and doc link verification).
* **Historical Origin:** The original December 2025 "Golden Session" web-chat prompts and `manifesto.js` workflow are preserved for reference under [`doc/archive/protocol/`](doc/archive/protocol/).

## **🚀 Getting Started**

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
4. Open **Settings** (`Location` and `Cards`) to configure your observing location, customize visible cards/presets, and *(optional)* set a NASA API Key for higher DONKI rate limits.

*(See [CONTRIBUTING.md](CONTRIBUTING.md) for local security hook setup, `npm test` verification, and CI/GitHub Pages details.)*

## **📜 License & Credits**

**© 2025–2026 Roland Guilmet and project contributors** (Collab: w/ Gemini).

Licensed under the [MIT License](LICENSE).

* Data courtesy of **NOAA Space Weather Prediction Center**.  
* CME Data courtesy of **NASA / CCMC (DONKI)**.  
* Weather Data courtesy of **Open-Meteo**.  
* Celestial Calculations powered by **SunCalc**.

## **Images**

![Solar Weather Monitor - Live Mode.](images/Solar%20Weather%20Monitor%20-%20LIVE%20Mode.png)

![Solar Weather Monitor - Test Mode.](images/Solar%20Weather%20Monitor%20-%20TEST%20Mode.png)

![Solar Weather Monitor - Settings Location.](images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Location.png)

![Solar Weather Monitor - Settings Secrets.](images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Secrets.png)

![Solar Weather Monitor - Settings Raw Data.](images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Raw%20Data.png)

![Solar Weather Monitor - Settings Diagnostics.](images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Diagnostics.png)

![Solar Weather Monitor - Settings Manifest.](images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Manifest.png)



