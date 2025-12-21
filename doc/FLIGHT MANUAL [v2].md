# **Space Weather Monitor \- Flight Manual**

**Mission Guide for Version v7.11.0**

## **👨‍🚀 Welcome to the Flight Deck**

The **Space Weather Monitor** is more than just a data viewer; it is a tactical dashboard designed to help you make "Go/No-Go" decisions for Aurora chasing.

This manual covers the advanced features of the system, including the **Tactical HUD**, **Dual-View Radar**, **Inverse Physics Engine**, and the scientific principles behind the **Stoplight Logic**.

## **1\. Mission Prep: Privacy & Setup**

### **Privacy First Architecture**

This application follows a **"Zero-Trust"** data policy.

* **Local Storage Only:** Your settings and API keys are stored exclusively in your browser's local storage (localStorage).  
* **No Telemetry:** We do not track your usage, location, or keys. The app talks directly to NASA, NOAA, and Open-Meteo from your browser.

### **Configuring API Keys**

While the core solar wind data (NOAA) works out of the box, the **CME Prediction System** requires a NASA API Key.

1. Click the **Settings** (Gear Icon) in the bottom-right control bar.  
2. Navigate to the **System** tab.  
3. **NASA API Key:** Enter your key (Get a free one at [api.nasa.gov](https://api.nasa.gov/)).  
4. **Save & Reload.**

## **2\. The Tactical HUD (Heads-Up Display)**

Located at the top-left of the dashboard, the **Tactical HUD** acts as your "Executive Summary." Instead of forcing you to scan every gauge individually, it consolidates the most critical data into a single status readout.

* **Condition Status:** A simplified "Go/No-Go" text (e.g., **STORM**, **ACTIVE**, **UNSETTLED**, **QUIET**).  
* **Trend Indicators:** Arrows indicating if conditions are improving (Rapid intensification) or degrading (Substorm recovery).  
* **Usage:** Check this first. If it says **QUIET**, you can likely relax. If it says **STORM**, check the specific instruments below.

## **3\. Science Primer: Reading the Instruments**

The dashboard uses a **"Stoplight" System** (Red/Yellow/Green) to interpret complex physics data instantly.

### **The Big Three Metrics**

To see an Aurora, you generally need three things to align:

#### **1\. Bz (Interplanetary Magnetic Field)**

* **What it is:** The direction of the solar wind's magnetic field.  
* **The Goal:** You want **Negative** numbers (Southward).  
* **Why:** Think of Earth as a magnet with "North" facing up. If the solar wind is also "North" (Positive Bz), they repel each other like two positive magnets. If the solar wind is "South" (Negative Bz), they snap together, opening a door for energy to pour into the atmosphere.  
* **Indicators:**  
  * 🟢 **Green:** \-10nT or lower (Excellent).  
  * 🔴 **Red:** Positive values (Blocked).

#### **2\. Solar Wind Speed**

* **What it is:** How fast the particles are hitting Earth.  
* **The Goal:** **\> 500 km/s**.  
* **Why:** Faster wind delivers more energy and pushes the aurora further south (towards the equator).  
* **Indicators:**  
  * 🟢 **Green:** \> 600 km/s.  
  * 🟡 **Yellow:** 400-600 km/s.

#### **3\. Density**

* **What it is:** The thickness of the solar wind cloud.  
* **The Goal:** **\> 10 p/cm³**.  
* **Why:** High density usually indicates the arrival of a shockwave (the leading edge of a CME). It causes a sudden brightness spike (a "Substorm").

### **Advanced Metrics (The Hidden Multipliers)**

#### **4\. Bt (Total Field Strength)**

While **Bz** is the direction (the "Key" to the door), **Bt** is the strength (how wide the door opens).

* **Rule of Thumb:** If **Bt** \> 15nT and **Bz** is South (-15nT), prepare for a major show. High Bt can sustain a storm even if Speed is moderate.

#### **5\. Solar Flux (F10.7) & X-Rays**

Located in the "Solar Cycle" widget.

* **F10.7 Radio Flux:** A proxy for solar activity. Higher numbers (\>150 sfu) mean a more ionized upper atmosphere. This creates a brighter "canvas" for the aurora but can also increase drag on satellites.  
* **X-Ray Flares:** Monitors for **M-Class** or **X-Class** flares. These travel at the speed of light (8 minutes to Earth) and cause radio blackouts, but *do not* cause auroras themselves. They are often the "muzzle flash" indicating a CME might be on the way.

#### **6\. L1 Propagation Delay (The "Early Warning")**

The satellites (DSCOVR/ACE) sit at the L1 Lagrange point, about 1 million miles upstream.

* **The Gauge:** Shows the time offset (e.g., **\~45 min**).  
* **Usage:** This is your countdown. When you see a massive spike on the gauges, that shockwave is still traveling from the satellite to Earth. You have exactly that many minutes to get your camera ready before the sky explodes.  
* **Physics:** Faster wind \= Shorter warning time.

#### **7\. Kp Index vs. Real-Time Data**

New chasers often obsess over the Kp Index. The dashboard de-emphasizes it for a reason:

* **Kp is History:** The Kp index is a 3-hour average. It tells you what *happened*, not what is *happening*.  
* **Solar Wind is Now:** The speed and magnetic gauges on this dashboard are "Nowcasts." If the dashboard is Green but Kp is low, **trust the dashboard**.

### **Visual Guide: The Physics of Color**

The colors you see depend on which gas particles are being hit and at what altitude:

* **Green (Most Common):** Oxygen atoms at lower altitudes (\~100km-150km).  
* **Red (Rare):** Oxygen atoms at very high altitudes (\>200km). Usually only seen during intense storms (Kp 7+).  
* **Purple/Pink:** Nitrogen molecules at the lowest altitudes (\<100km). Often seen at the rapidly moving bottom edge of an aurora curtain during a "Substorm Breakup."

### **The Substorm Cycle**

Auroras are not static; they breathe in cycles.

1. **Growth Phase:** Quiet, steady arcs. The magnetosphere is loading up with energy.  
2. **Breakup Phase (Expansion):** The "Explosion." The sky lights up, bands move rapidly, and colors may shift to pink/purple. This is the peak viewing time.  
3. **Recovery Phase:** The bands break apart into pulsating patches of light that drift like clouds.

## **4\. Navigation: The Dual-View Radar**

The CME Monitor uses a sophisticated **Dual-View** system to visualize Coronal Mass Ejections (CMEs) tracked by NASA's Enlil model.

### **View A: The Ecliptic (Top-Down)**

* **Perspective:** Looking down on the Solar System from above the Sun's North Pole.  
* **What to watch:** Look for the CME "cloud" moving from the Sun (Center) towards Earth (Blue Dot on the right).  
* **Critical:** If the cloud hits the Earth dot directly, it is a **Direct Hit**. If it glances the side, the impact will be weaker.

### **View B: The Meridional (Side-View)**

* **Perspective:** Looking at the Solar System from the "Side" (cutting through the plane).  
* **Why it matters:** A CME might look like a "Direct Hit" on the Top-Down view, but the Side-View might show it passing **way above** or **way below** Earth.  
* **Verdict:** You need the CME to intersect Earth on **BOTH** views for a confirmed impact.

## **5\. The Time Machine & Simulation**

The **Time Manager** (bottom control bar) allows you to detach the dashboard from "Now."

### **Live Mode vs. Simulation Mode**

* $$ ● LIVE $$  
  : The dashboard is synced to UTC Real-Time. Data is fresh from NOAA.  
* $$ ⟳ SIM $$  
  : The dashboard is disconnected from reality. You are now in a "Sandbox."

### **The Inverse Physics Engine**

In Simulation Mode, the app activates the **Inverse Physics Engine**. This allows you to test the app's response to theoretical scenarios.

* **Testing:** We use this to verify the "Stoplight Logic." We feed the system fake data (e.g., "Imagine Speed is 800km/s and Bz is \-30nT") to ensure the alarms trigger correctly.  
* **Historical Replay:** You can input parameters from famous storms (like the May 2024 G5 storm) to see how the dashboard would have looked.

### **Precision Controls**

* **Standard Click:** Jumps by the labeled amount (e.g., \+1h, \-12h).  
* **Shift \+ Click:** Activates **Precision Mode**.  
  * Shift \+ \+/- 15m button \= **\+/- 1 Minute**.  
  * Use this to fine-tune the clock to check exact sunset/sunrise times or moonrise windows.

## **6\. Troubleshooting**

**"Status: Stale Data"**

* NOAA data feeds sometimes lag. If the "Data Age" counter turns Red, the app is failing to fetch fresh JSON.  
* **Fix:** Refresh the page. If it persists, the NOAA SWPC servers may be down (common during massive storms due to heavy traffic).

**"CME Radar is Empty"**

* This usually means your NASA API Key is missing or invalid, or there are no active CMEs in the simulation window.  
* **Fix:** Check **Settings \> System** to verify your key.

## **7\. Advanced Data Access & Diagnostics**

For researchers and developers, the application provides detailed transparency and access to its data streams via the **Settings** menu.

### **Raw Data (Source JSON)**

Navigate to Settings \> Raw Data.  
Here you will find direct links to the live JSON endpoints currently being polled. This allows you to inspect the original source material from NOAA, NASA, and Open-Meteo to verify if a display issue is due to the app or the source itself.

### **Internal Data (Flight Recorder)**

Navigate to Settings \> Diagnostics.  
You can export the application's internal processed state to CSV format for external analysis (e.g., in Excel or Python).

* **Export Solar Wind Data:** Contains the full history of Speed, Density, and Mag Field currently held in memory.  
* **Export Kp Forecast:** Contains the observed and predicted Planetary K-Index.

### **Application Manifest**

Navigate to Settings \> Manifest.  
This tab provides a real-time inventory of every loaded module (manifesto.js, swm-model.js, etc.) and its specific semantic version.

## **8\. Future Vectors (Roadmap)**

The **Space Weather Monitor** is an evolving platform. Based on the Architectural Manifesto, here are the capabilities targeted for future "Forward Baseline" updates:

* **Hemispheric Power Index (HPI):** A dedicated gauge for HPI (Gigawatts), providing a gross measure of total energy deposition into the upper atmosphere.  
* **The Long Watch (Solar Cycles):** A strategic module to track the 11-year sunspot cycle, providing historical context to current events.  
* **Sky Watch:** A correlation module for "Dark Sky" events, predicting meteor showers and planetary alignments alongside aurora data.

**© 2025 Roland Guilmet and project contributors** (Collab: w/ Gemini). Licensed under MIT.