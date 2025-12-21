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

For a detailed user guide, science primers, and troubleshooting tips, please refer to the [**Flight Manual**](https://www.google.com/search?q=FLIGHT_MANUAL.md).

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

The **Space Weather Monitor** is an evolving platform. Based on the Architectural Manifesto, here are the capabilities targeted for future updates:

* **Hemispheric Power Index (HPI):** A dedicated gauge for HPI (Gigawatts), providing a gross measure of total energy deposition into the upper atmosphere.  
* **The Long Watch (Solar Cycles):** A strategic module to track the 11-year sunspot cycle, providing historical context to current events.  
* **Sky Watch:** A correlation module for "Dark Sky" events, predicting meteor showers and planetary alignments alongside aurora data.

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

* A modern web browser (Chrome, Firefox, Edge, Safari).  
* An active internet connection.

### **Installation**

1. Download SpaceWeatherMonitor.html.  
2. Double-click to open in your browser.  
3. **Allow Location Access** for accurate local weather/celestial timing.  
4. *(Optional)* Enter a NASA API Key in settings for CME predictions.

## **📜 License & Credits**

**© 2025 Roland Guilmet and project contributors** (Collab: w/ Gemini).

Licensed under the [MIT License](https://www.google.com/search?q=LICENSE).

* Data courtesy of **NOAA Space Weather Prediction Center**.  
* CME Data courtesy of **NASA / CCMC (DONKI)**.  
* Weather Data courtesy of **Open-Meteo**.  
* Celestial Calculations powered by **SunCalc**.

## **Images**

![Solar Weather Monitor -  Live Mode.](https://github.com/rguilmet/space-weather-monitor/blob/main/images/Solar%20Weather%20Monitor%20-%20LIVE%20Mode.png)

![Solar Weather Monitor -  Test Mode.](https://github.com/rguilmet/space-weather-monitor/blob/main/images/Solar%20Weather%20Monitor%20-%20TEST%20Mode.png)

![Solar Weather Monitor -  Settings Location.](https://github.com/rguilmet/space-weather-monitor/blob/main/images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Location.png)

![Solar Weather Monitor -  Settings Secrets.](https://github.com/rguilmet/space-weather-monitor/blob/main/images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Secrets.png)

![Solar Weather Monitor -  Settings Raw Data.](https://github.com/rguilmet/space-weather-monitor/blob/main/images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Raw%20Data.png)

![Solar Weather Monitor -  Settings Diagnistics.](https://github.com/rguilmet/space-weather-monitor/blob/main/images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Diagnstics.png}

![Solar Weather Monitor -  Settings Manifest.](https://github.com/rguilmet/space-weather-monitor/blob/main/images/Solar%20Weather%20Monitor%20-%20Settings%20-%20Manifest.png)



