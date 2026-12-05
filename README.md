# **Space Weather Monitor**

**A self-contained, real-time dashboard for aurora chasers and space weather enthusiasts.**

## **📖 About The Project**

**Space Weather Monitor** is a professional-grade, zero-dependency web application designed to help users track real-time space weather conditions and predict Aurora Borealis visibility.

Originally developed to monitor conditions from **Standish, Maine**, the project has evolved into a comprehensive "Flight Deck" for space weather. It aggregates complex data from NOAA, NASA, local weather sources, and celestial calculations into a clean, tactical interface.

It allows users to answer the ultimate question: *"Is there an aurora right now, is the sky clear, and is it dark enough to see it?"*

### **The Evolution (v7.11.0)**

This version marks a significant milestone, converging distinct monitoring tracks into a unified **Symmetric MVC** application:

1. **The Core Monitor:** Real-time solar wind/IMF tracking.  
2. **The CME Radar:** A Dual-View (Ecliptic/Meridional) visualization of NASA's Enlil spiral.  
3. **The Flight Recorder:** A diagnostics module for exporting telemetry data.  
4. **The Time Machine:** A temporal engine for simulating historical or future events.

## **📚 Documentation**

* [**Flight Manual (v2)**](doc/FLIGHT%20MANUAL%20%5Bv2%5D.pdf) — Detailed user guide, science primers, and troubleshooting tips.
* [**Critical Design Review (v2.0.0)**](doc/critical_design_review_v2.md) — Updated engineering audit of `v8.12.0` (`main @ 334af47`), `v1.0.0` closure status, and Plan 4 recommendations.
* [**Critical Design Review (v1.0.0)**](doc/critical_design_review.md) — Historical baseline audit of `v7.11.0` and modernization roadmap.
* [**Engineering Plans**](plans/plan_1_swm_hardening_and_modernization.md) — Active roadmap toward `v8.0.0` (Vite + Tailwind + reconfigurable card dashboard + GitHub Pages).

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

* **Core:** HTML5, CSS3, Vanilla JavaScript (ES6+).  
* **Architecture:** **Symmetric MVC** (Model-View-Controller).  
  * *Models* handle physics and data parsing.  
  * *Views* handle the "Flight Deck" visualization.  
  * *Controller* manages the Time Bridge between Live and Simulated states.  
* **Data Sources:**  
  * [**NOAA SWPC**](https://www.swpc.noaa.gov/)**:** Real-time solar wind/magnetic field.  
  * [**NASA DONKI**](https://kauai.ccmc.gsfc.nasa.gov/DONKI/)**:** CME and Enlil Simulation data.  
  * [**Open-Meteo**](https://open-meteo.com/)**:** Local weather/cloud cover.  
  * [**SunCalc**](https://github.com/mourner/suncalc)**:** Celestial calculations.

## **🔮 Roadmap (Future Vectors)**

The **Space Weather Monitor** is evolving per [`plans/plan_1_swm_hardening_and_modernization.md`](plans/plan_1_swm_hardening_and_modernization.md) toward a **Personal Weather Station & Sky Observatory Dashboard** (`v8.0.0+`):

* **Reconfigurable Card Dashboard:** Selectable cards across Local Weather / PWS hardware, Space Weather, and Astronomical Events with saved workspace profiles (standalone mobile/GitHub Pages + PC dashboard).
* **Hemispheric Power Index (HPI) & OVATION:** Real-time auroral oval energy deposition and viewing probability.
* **The Long Watch (Solar Cycles):** Strategic tracking of the 11-year solar cycle, sunspots, and flare trends.
* **Sky Watch & AI Brief:** Dark-sky astronomical events (meteor showers, eclipses, planetary alignments) plus an opt-in AI Sky & Aurora Brief summarizing viewing likelihood.

## **🤝 Development History & AI Collaboration**

This project utilizes a unique **"Flight Director"** development workflow between the Human Architect and **Gemini** (Google AI).

### **The Collaboration Protocol**

We operate under a strict **"Golden Session" Protocol**:

1. **Forward Baseline Strategy:** Version numbers are immutable. We never "patch" a file; we iterate forward (e.g., v7.10 \-\> v7.11).  
2. **Context Preservation:** We utilize a "Startup Prompt" that acts as a handshake, establishing the AI's role as "Lead Engineer" and the Human's role as "Flight Director."

### **"Application DNA" (Manifesto.js)**

To solve the "Context Window" problem, the application carries its own history:

* **The Manifesto:** A specialized file (manifesto.js) embedded in the app.  
* It contains the **Architectural Constitution** (Design Patterns, CSS Rules, Physics Profiles).  
* This allows the AI to "read the mind" of the application instantly at the start of any new session, ensuring architectural consistency across months of development.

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



