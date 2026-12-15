# **Space Weather Monitor -- User Guide & Aurora Science Primer**

Welcome aboard! At first glance, **Space Weather Monitor (SWM)** can look like NASA Mission Control -- lots of numbers, graphs, and acronyms updating in real time.

Here is the secret: **you do not need a physics degree to chase the Northern (or Southern) Lights.** Beneath all those dials, the aurora story comes down to **three straightforward questions**:

1. **Is the Sun sending energy our way?** *(Solar wind, flares, CMEs, and coronal holes)*
2. **Is Earth's magnetic "door" open to let it in?** *(IMF `Bz` direction, `Bt` strength, L1 early warning, HPI & OVATION)*
3. **Is my local sky dark and clear enough to see it?** *(Astronomical darkness, moonlight, and clouds)*

This guide walks through the science first -- in plain English -- and then shows you how to read every instrument on the dashboard so those numbers click right into place.

---

## **Table of Contents**

* [Part 1 -- The Aurora Story: From the Sun to Your Backyard](#part-1--the-aurora-story-from-the-sun-to-your-backyard)
  * [1.1 The Solar Wind (And Two Ways the Sun Turns Up the Dial)](#11-the-solar-wind-and-two-ways-the-sun-turns-up-the-dial)
  * [1.2 Earth's Magnetic Shield & The "Secret Door" (Bz)](#12-earths-magnetic-shield--the-secret-door-bz)
  * [1.3 Why the Sky Glows (Nature's Giant Neon Sign)](#13-why-the-sky-glows-natures-giant-neon-sign)
  * [1.4 Geographic vs. Magnetic Latitude ( degM)](#14-geographic-vs-magnetic-latitude-m)
* [Part 2 -- Your 60-Second Quick-Start ("Should I Go Outside Tonight?")](#part-2--your-60-second-quick-start-should-i-go-outside-tonight)
* [Part 3 -- How to Read Every Instrument (Card-by-Card Guide)](#part-3--how-to-read-every-instrument-card-by-card-guide)
  * [3.1 Hero Flight Deck](#31-hero-flight-deck)
  * [3.2 Space Weather Telemetry Grid ("The Engine Room")](#32-space-weather-telemetry-grid-the-engine-room)
  * [3.3 Celestial, Local Sky & Observatory Cards](#33-celestial-local-sky--observatory-cards)
  * [3.4 Optional Backyard Weather Station (Ecowitt PWS)](#34-optional-backyard-weather-station-ecowitt-pws)
* [Part 4 -- Flight Deck Controls, Practice Mode & Privacy](#part-4--flight-deck-controls-practice-mode--privacy)
* [Part 5 -- Field Tips for First-Time Chasers & Quick Glossary](#part-5--field-tips-for-first-time-chasers--quick-glossary)

---

## **Part 1 -- The Aurora Story: From the Sun to Your Backyard**

Think of an aurora as a giant circuit connecting the Sun, space around Earth, and the very top of our atmosphere. Here is how each step works.

### **1.1 The Solar Wind (And Two Ways the Sun Turns Up the Dial)**

Space between the Sun and Earth is not completely empty. The Sun constantly breathes out a thin, electrically charged gas called **plasma** (mostly protons and electrons). This steady stream is the **solar wind**.

* **Normal, quiet solar wind** breezes past Earth at roughly **350-450 km/s** (about a million miles per hour!). That keeps a gentle halo of aurora glowing way up near the Arctic Circle, even on boring nights.

To push the aurora farther south so people at mid-latitudes can see it, the Sun has to turn up the dial in one of two ways:

1. **Coronal Mass Ejections (CMEs) -- The Cannonball:**
   Every so often, tangled magnetic fields on the Sun snap and launch a massive, magnetized bubble of billions of tons of plasma into space (often alongside a bright solar flare).
   * **Speed & timing:** Slow CMEs drift to Earth in **3-4 days**; powerful CMEs (`> 700 km/s`) can cross the `150 million km` (`1 AU`) gap in **1-2 days**.
   * **What matters:** A CME must actually be aimed toward Earth (an "Earth-directed" or halo/partial-halo CME) -- a huge eruption aimed away from us puts on no show here.
2. **Coronal Hole High-Speed Streams (CH HSS) -- The Garden Sprinkler:**
   A **coronal hole** is an open magnetic window in the Sun's outer atmosphere where fast solar wind escapes unimpeded (`500-800 km/s`) and runs much *hotter* (`> 600,000 K`) than normal wind.
   * Because the Sun spins roughly once every 27 days, a coronal hole sweeps fast wind past Earth like a rotating lawn sprinkler -- often giving us multi-night aurora watches without needing a big solar flare.

### **1.2 Earth's Magnetic Shield & The "Secret Door" (`Bz`)**

Thankfully, Earth has a built-in magnetic force field -- the **magnetosphere** -- generated deep in our planet's outer core. Like a boulder sitting in a rushing river, our magnetic field pushes most of the solar wind safely around us (`~10 Earth radii` upwind).

So how does solar energy ever sneak inside? Through **magnetic direction**:

* Embedded inside the solar wind is the Sun's own stretched-out magnetic field, called the **Interplanetary Magnetic Field (IMF)**.
* SWM measures two key numbers for this field in **nanoteslas (`nT`)**:
  * **`Bt` (Total Strength):** How big the overall magnetic punch is. Think of `Bt` as the size of the battery.
  * **`Bz` (North-South Direction):** Whether that magnetic field tilts **North (`+`)** or **South (`-`)**.

Earth's outer magnetic shield points **North** on the sunward side. Just like holding two bar magnets together:

* **Positive (`+`, Northward) `Bz`:** Like poles push apart. Earth's magnetic door **stays closed** -- even fast solar wind mostly slides right past us.
* **Negative (`-`, Southward) `Bz`:** Opposite magnetic fields lock together and snap open in a process called **magnetic reconnection**. **The door swings wide open**, funneling solar particles and electrical energy down magnetic field lines toward Earth's North and South poles.

> **Why L1 Is Your Best Early Warning (`20-60` minutes):**
> NOAA operates spacecraft (`DSCOVR` and `ACE`) parked at **Lagrange Point 1 (L1)**, a gravitational balance point `1.5 million km` (~1% of the way to the Sun) directly upstream of Earth. Every CME and fast stream hits L1 first, giving SWM a live **20-60 minute heads-up** (depending on solar wind speed) before that exact gust and `Bz` tilt reach Earth!

### **1.3 Why the Sky Glows (Nature's Giant Neon Sign)**

Once energy pours down Earth's magnetic field lines, high-speed electrons slam into atoms and molecules `80 to 300+ km` above your head -- far higher than airplanes (`~10 km`) or weather clouds (`< 15 km`).

Just like electricity lighting up gas inside a neon sign, different atmospheric gases glow in different colors when excited:

* **Green (`~100-150 km` altitude):** Excited **oxygen** atoms. Our eyes are most sensitive to green light, so this is the classic color of active aurora arcs and curtains.
* **Red (`~200-300+ km` altitude):** High-altitude **oxygen**, glowing slowly in thin air. From mid-latitudes (like the northern US or southern Canada), we often look *over* the horizon at the tall upper tops of distant northern auroras -- so faint **red** pillars or diffuse glow are frequently the very first sign on camera!
* **Purple, Pink & Blue (`~80-100 km` altitude):** Energetic particles diving deeper into **nitrogen** molecules, tinting the fast-moving lower fringe of intense curtains pink or violet.

### **1.4 Geographic vs. Magnetic Latitude (` degM`)**

Because Earth's magnetic North Pole does not sit at the geographic North Pole -- it sits tilted toward northern Canada (`~80.3 degN, 72.6 degW`) -- **aurora visibility follows magnetic latitude (` degM`), not map latitude!**

* An observer in **Maine or Michigan (~44 deg-45 degN geographic)** actually sits around **53 deg-55 degM** magnetic latitude -- much closer to the auroral zone than someone at the same geographic latitude in central Europe.
* The **Auroral Oval** is a ring of glowing sky encircling each magnetic pole. On quiet nights (`Kp 1-2`), the ring sits high over Canada/Alaska/Scandinavia (`>= 64 degM`). During a storm (`Kp 5-7`), the ring expands southward toward `50 degM`, `45 degM`, and beyond.

```mermaid
flowchart LR
    SUN["1. Sun (CMEs & Coronal Holes)"] --> L1["2. L1 Satellite Buoy (20-60 min Warning)"]
    L1 --> DOOR["3. Earth Magnetosphere (Bz < 0 Opens Door)"]
    DOOR --> OVAL["4. Auroral Oval Swells (Kp, HPI, OVATION)"]
    OVAL --> SKY["5. Your Backyard Sky (Darkness, Moon, Clouds)"]
```

---

## **Part 2 -- Your 60-Second Quick-Start ("Should I Go Outside Tonight?")**

You do not need to study all 21 cards before your first night out. Here is the fast 60-second routine:

```mermaid
flowchart TD
    Q1{"1. Is the Sun below -18 deg (Astronomical Night)?"}
    Q1 -->|No| WAIT["Wait for Dark Window (Check Sun Data / HUD)"]
    Q1 -->|Yes| Q2{"2. Can I see stars / cloud breaks?"}
    Q2 -->|Solid Overcast| STAY["Stay Inside (Check Radar & 12h Clearing)"]
    Q2 -->|Clear or Partly Clear| Q3{"3. Is Bz <= -5 nT, HPI >= 30 GW, or Kp >= My  degM Need?"}
    Q3 -->|No| WATCH["Set Watch / Wait for L1 Trigger"]
    Q3 -->|Yes!| GO["GO OUTSIDE! Look North & Test with Phone Night Mode"]
```

### **First-Time Setup (2 Minutes)**

1. **Tell SWM where you live:** Click the **Settings** gear icon (bottom-right) -> **Location**, search or type your coordinates, or click **Use Browser GPS**, then **Save**. SWM automatically calculates your exact **Magnetic Latitude (` degM`)**, local twilight/moon times, 4-model cloud forecast, nearest airport weather station, and weather radar.

   ![Settings -- Location tab for setting your observing site.](../images/v8/Settings_Location.png)

2. **Start with a cleaner view if 21 cards feels like a lot:** Open **Settings -> Cards** and switch the preset to **Compact Tactical** (`8` essential cards: HUD, Horizon Scope, CME Radar, Kp, Bz, Solar Wind Speed, Viewing Conditions, Sky Watch). Once comfortable, switch back to **Aurora Chase (Full Flight Deck)** anytime.

   ![Settings -- Cards tab for choosing layout presets and toggling individual cards.](../images/v8/Settings_Cards.png)

3. **Check the top Tactical HUD & Horizon Scope first:** That top banner already fuses your location, solar wind, darkness, and sky into one plain-English verdict.

   ![Tactical HUD, Horizon Aurora Scope, and Dual-View CME Radar.](../images/v8/Live_001.png)

4. **Check the "Big 3" live triggers:**
   * **`Bz`:** Negative (`-5 nT` or lower, ideally `-8` to `-15 nT`) and staying negative for 20+ minutes.
   * **Solar Wind Speed & Density:** Rising fast (`> 500 km/s`) or a density spike (`> 10-20 p/cc`).
   * **HPI & OVATION:** Power rising past `30-50 GW` and horizon probability climbing above `10%-30%`.
5. **Confirm Darkness, Moon & Clouds:** Sun below `-18 deg`, Moon dim or below the horizon, and clear sky breaks on **Viewing Conditions** and **Weather Radar & GOES Satellite**.

---

## **Part 3 -- How to Read Every Instrument (Card-by-Card Guide)**

### **3.1 Hero Flight Deck**

Refer back to the top capture above ([`Live_001.png`](../images/v8/Live_001.png)) for these three hero panels:

#### **1. Tactical HUD & CME Summary (`aurora-status-card`)**
This is your one-glance dashboard verdict, calibrated specifically to your **Mag. Lat (` degM`)**:

| HUD Verdict | What It Means |
| :--- | :--- |
| **`STORM ACTIVE`** | Severe storm conditions (`Kp >= 5` meeting your latitude, or `Bz <= -15 nT` with speed `>= 450 km/s`, or `Bz <= -12 nT` with speed `>= 550 km/s`). **Go look outside if dark and clear!** |
| **`ACTIVE`** | Auroral coupling is favorable for your magnetic latitude right now (`Kp` at threshold, or strong `Bz <= -7 nT` + speed `>= 450 km/s`). Worth stepping out with a camera. |
| **`CHARGING`** | Current Kp isn't at threshold yet, *but* NOAA's upcoming forecast hits your required `Kp` tonight. Keep gear ready. |
| **`BUILDING`** | Solar wind is ramping up (`Bz <= -5 nT` or speed `>= 600 km/s` with `Bz < -2 nT`) -- watch closely over the next 30-90 minutes. |
| **`WATCH`** | Current `Kp` is within `1.0` unit of your threshold. Close enough to monitor. |
| **`DAYLIGHT` / `UNLIKELY`** | Quiet solar conditions; if it says `(Day)` on an active status (e.g., `STORM (Day)`), storming is happening right now while it is still daytime at your location -- watch for dusk! |

**Quick read on the Tactical HUD pills:**
* **`Kp Index / G-Scale`:** Current planetary Kp + NOAA storm scale (`G0`-`G5`) + `PK` tonight's forecast peak.
* **`Bz / Bt`:** South/North tilt (`nT`) over total magnetic field (`nT`). Watch for cyan/orange/red `SHIFTING SOUTH`.
* **`Wind Speed / Density`:** Upstream flow speed (`km/s`) and particle density (`p/cc`).
* **`Aurora Reach`:** How far south the oval extends right now (`OVERHEAD`, `HORIZON`, or `+X.X deg N/S` away from you).
* **`L1 Transit ETA`:** Exact minutes (`~35 min`) until the wind passing the L1 satellite right now hits Earth.
* **`HPI & OVATION`:** Live Hemispheric Power (`GW`) + OVATION probability at your horizon.
* **`Dark Window` & `Sky`:** Time until true darkness (or dawn), plus fused sky status (`Clear`, `METAR`, `PWS`, or `Manual`).
* **`Next CME`:** Next prioritized Earth-directed CME countdown (`T-HH:MM` before arrival, `T+HH:MM` after arrival).

#### **2. Horizon Aurora Scope (`north-scope`)**
Think of this as a cross-section slice of sky from the pole (`90 degM`) down to `20 degM`:
* **The `YOU` marker** sits at your Magnetic Latitude (` degM`).
* **The glowing green/amber/red curtain** drops down from the top (`90 degM`) as activity increases. If its lower edge reaches within a few degrees north of `YOU`, look just above your northern horizon! If it reaches past `YOU`, aurora can be overhead.
* **Header status & veils:** Shows `DARK SKY`, `TWILIGHT`, `DAYLIGHT`, or **`MOONLIGHT`** (a blue **Moon Veil** automatically appears when the Moon is above the horizon and `> 50%` lit, showing how much moonlight washes out faint glow).

#### **3. Dual-View CME Radar (`cme-radar`)**
Shows NASA DONKI Coronal Mass Ejections in two synchronized views -- Sun on the left, Earth (`1 AU` with the blue bowshock) on the right:
* **Ecliptic (Top Down):** Are we looking straight down onto Earth's orbit? Shows if a CME is aimed East (`-Lon`), West (`+Lon`), or straight toward Earth (`Lon ~0 deg`).
* **Meridional (Side View):** Looking from the side. Shows if the CME is sliding **North (`+Lat`)** above Earth, **South (`-Lat`)** below Earth, or hitting Earth's orbital plane.
* **Hit Cone Bullseye (`Sun -> Earth`):** Imagine looking down the barrel from the Sun toward Earth (Earth is the blue dot in the center). If the colored circle covers the blue dot, Earth is inside the modeled cone!
* **Status badges & Analyst Log:** `IN TRANSIT (T-XX.Xh)` counts down to modeled arrival; `IMPACTING NOW` shows active passage; `PASSING 1 AU (MISS)` tracks nearby off-axis CMEs; faint dashed arcs show other background CMEs.

> **Why does a CME card sometimes say `SOURCE: UNKNOWN`?**
> NASA analysts only fill in the structured `sourceLocation` coordinate (like `S16W30`) when they are sure which sunspot region launched the eruption. On faint, narrow, or back-sided CMEs, analysts may mention a *possible* origin in the free-text **Analyst Log** (e.g., *"might be a post-outflow after... AR 14589"*) while leaving the official `sourceLocation` field blank. SWM faithfully displays `UNKNOWN` instead of guessing!

---

### **3.2 Space Weather Telemetry Grid ("The Engine Room")**

![Kp index, Bz, and Bt telemetry cards.](../images/v8/Live_002.png)

#### **1. Planetary Kp Index (`0-9` & `G1-G5`)**
Kp measures global disturbance in Earth's magnetic field averaged over **3-hour windows**. Notice the dashed yellow reference line drawn right across the bar chart at **your personal Kp threshold**!

| If your Magnetic Latitude is... | You typically need at least... | NOAA Storm Scale |
| :--- | :---: | :--- |
| **`64 degM+`** *(Alaska, N. Canada, N. Scandinavia)* | **`Kp 1-2`** | Quiet / Active (`G0`) |
| **`60 degM`** *(Anchorage, Edmonton, Oslo)* | **`Kp 3`** | Unsettled (`G0`) |
| **`55 degM`** *(S. Canada, Maine, Upper Michigan)* | **`Kp 4`** | Active (`G0`) |
| **`50 degM`** *(Seattle, Minneapolis, New York)* | **`Kp 5`** | Minor Storm (`G1`) |
| **`45 degM`** *(Denver, Chicago, Central Europe)* | **`Kp 6`** | Moderate Storm (`G2`) |
| **`40 degM`** *(N. California, Kansas, Rome)* | **`Kp 7`** | Strong Storm (`G3`) |
| **`< 40 degM`** *(Southern US / Low Latitudes)* | **`Kp 8-9`** | Severe / Extreme (`G4-G5`) |

> **#1 Beginner Trap:** Never wait *only* for `Kp` to turn red! Because `Kp` averages 3 hours of data, **a bright substorm can erupt overhead at `Kp 3` when `Bz` dives to `-10 nT` and HPI jumps to `50 GW`**. Always read `Bz`, Wind Speed, and HPI/OVATION together!

#### **2. `Bz` (IMF Direction -- The Door Handle)**
The 24-hour sparkline uses a green/orange/red background band so you can spot southward plunges instantly:
* **`> 0 nT` (Northward -- Slate):** Magnetic door **closed**.
* **`0 to -3 nT` (Quiet -- Green):** Barely cracked open.
* **`-3 to -5 nT` (Active -- Yellow):** Door ajar -- good at high latitudes or with fast solar wind.
* **`-5 to -10 nT` (Storm -- Orange):** Door open -- prime conditions if sustained 20-45 minutes.
* **`< -10 nT` (Severe -- Red):** Wide open! Rapidly charges the magnetosphere for dramatic aurora displays.

#### **3. `Bt` (Total IMF Strength -- Size of the Battery)**
Measured in `nT`: `< 5` Weak, `5-10` Moderate, `10-20` Strong, `> 20 nT` Extreme. High `Bt` (`15+ nT`) means a strong magnetic rope is sweeping over Earth -- even if `Bz` is currently `+` (North), watch closely because magnetic ropes often rotate and flip `Bz` sharply south!

---

![Solar wind density, speed, and temperature cards.](../images/v8/Live_003.png)

#### **4. Solar Wind Density (`p/cc` -- Protons per Cubic Centimeter)**
* `< 4` Low, `4-10` Nominal, `10-20` Elevated, `> 20 p/cc` High Density Shock.
* **How to read it:** A sudden jump in Density (alongside `Bt` and Speed) marks a **shock front** hitting L1 -- like the compressed wall of snow in front of a snowplow! Even high density followed by moderate speed squeezes Earth's magnetic field and kicks off bright displays.

#### **5. Solar Wind Speed (`km/s`)**
* `< 350` Slow, `350-500` Normal, `500-700` Fast Stream, `> 700 km/s` Solar Storm Speed.
* **Why speed multiplies everything:** Doubling solar wind speed quadruples the energy transfer rate when `Bz` is negative -- *and* reduces L1 warning time (`~25-30 min` at `800 km/s` vs `~60 min` at `400 km/s`).

#### **6. Solar Wind Temperature (`K` -- Kelvin)**
This card is a fantastic detective clue:
* **Very Hot (`> 600,000 K`, Red):** Usually a **Coronal Hole High-Speed Stream**.
* **Unusually Cool (`~10,000-100,000 K`, Green) *paired with* high `Bt`:** Classic signature of an **expanding CME magnetic cloud** passing over Earth!

---

![Solar cycle, HPI and OVATION, and L1 transit cards.](../images/v8/Live_004.png)

#### **7. Solar Cycle (X-Ray Flares / Sunspots / F10.7)**
* **GOES X-Ray Flux (`A`, `B`, `C`, `M`, `X`):** Measures sudden solar flare brightness in `W/m^2`. Each letter is **10x stronger** than the one before (`M1` is 10x stronger than `C1`; `X1` is 10x stronger than `M1`).
* **Important science check:** X-ray light travels at the speed of light (`8 minutes`), causing daytime radio blackouts -- **flares themselves do NOT cause auroras!** Instead, watch `M`- and `X`-class flares to see if they launch a **CME** (check the CME Radar a few hours later for a 1-3 day arrival forecast).
* **Sunspot Number (SSN) & `F10.7` Radio Flux:** Show how busy the Sun's ~11-year cycle is right now. Higher values (`F10.7 > 150`) mean more active regions and better odds of CMEs.

#### **8. Hemispheric Power (`HPI`) & `OVATION`**
Two of the most useful **nowcast** (right-now) instruments on the whole dashboard:
* **HPI (Gigawatts, `GW`):** Total electrical power currently pouring into your hemisphere's auroral oval:
  * `< 30 GW` = Quiet (`5-20 GW` is everyday background)
  * `30-50 GW` = **Active**
  * `>= 50 GW` = **Storm** (`100+ GW` = major mid-latitude event!)
* **OVATION Model:** NOAA's 30-40 minute nowcast giving your exact **Overhead %** and **Poleward Horizon (`+4 deg` toward the pole) %**. From mid-latitudes, `Horizon %` rising past `10%-30%` is often your green light before Kp reacts.

#### **9. L1 to Earth Transit**
Divides the `1.5 million km` distance from the L1 spacecraft to Earth by live solar wind speed. Shows **exactly how many minutes** until the solar wind measurements shown in `Bz`, `Bt`, Speed, and Density arrive at Earth's bowshock (`< 35 min` fast storm, `35-45 min` elevated, `45-60+ min` calm).

---

### **3.3 Celestial, Local Sky & Observatory Cards**

Even a `G5` storm is invisible through thick overcast or noon daylight! These cards tell you what your local sky is doing.

![Sun and Moon Az/El arc cards.](../images/v8/Live_005.png)

#### **10. Sun Data (`sun`)**
* Plots the Sun's elevation (`0 deg` horizon up to `90 deg` zenith) across compass directions (`N -> E -> S -> W -> N`).
* **Why `-18 deg` matters:** Sunrise/sunset (`0 deg`) isn't dark enough for auroras. **Civil twilight** ends at `-6 deg`, **Nautical twilight** at `-12 deg`, and **Astronomical Darkness (True Dark)** starts when the Sun drops below **`-18 deg`**!
* The three background curves (**Highest Solstice**, **Equinox**, **Lowest Solstice**) let you see at a glance how high or low the Sun travels today compared to the rest of the year.

#### **11. Moon Data (`moon`)**
* Shows Moon phase, illumination `%`, rise/set times, and altitude arc.
* **How much Moon is too much?** A thin crescent (`< 25%`) barely affects aurora viewing. Above **`50%-75%` illumination** high in the sky, moonlight acts like natural light pollution -- bright green/red storms still punch right through, but subtle faint arcs become much harder to spot. Watch the **Moon-Free Dark** pill for the best contrast window!

---

![Viewing Conditions and Weather Radar and GOES Satellite cards.](../images/v8/Live_006.png)

#### **12. Viewing Conditions (`local-weather`)**
Combines **four global weather models** (`GFS/HRRR`, `ECMWF`, `ICON`, `GEM`) updated on a 15-minute consensus cycle:
* **15-pip "Egg Timer" bar:** Shows progress through the current 15-minute weather window.
* **Cloud Breakdown (`Low / Mid / High`):** Not all clouds are equal! **Low clouds** (`stratus/fog`) block everything; wispy **High clouds** (`cirrus`) still let strong green and red auroras shine through!
* **Airport Ground Truth (`METAR`):** For US locations, SWM automatically checks the nearest airport weather station (`api.weather.gov`) and flags if the models say "Clear" while the airport reports "Overcast."
* **"Report Local Sky" Override:** Looking out your own window beats any forecast! Tap **Report Local Sky** (`Clear`, `Partly`, `Cloudy`, `Precip`) to override the models for 2 hours right across this card and the Tactical HUD.

#### **13. Weather Radar & GOES Satellite (`radar-sat`)**
* **Radar (`RainViewer`):** 2-hour animated precipitation loop (`Play/Pause`) to spot approaching rain or snow squalls.
* **GOES IR (`GOES-19/18 Band 13`):** Infrared satellite measures *cloud-top heat*, so **it works 24 hours a day in pitch darkness!** Press **Play** to animate the ~2-hour infrared cloud loop (via UW-Madison SSEC RealEarth, with IEM static backup) and watch cloud decks break up from the west.
* **Radar + IR & GOES Sector:** Animates precipitation and infrared cloud tops together in sync, or switches to NOAA's high-res regional **GOES GeoColor/IR Sector** view. Tap **`Expand [Expand]`** anytime for a full-width look.
* **Airport METAR Pins (`METAR` toggle):** For US sites, click any color-coded airport pin (`KPWM`, etc.) directly on the map to inspect real-time cloud cover, ceiling, temperature, visibility, and weather right at that airport!

---

![Sky Watch and Backyard Weather cards.](../images/v8/Live_007.png)

#### **14. Sky Watch (`sky-watch`)**
Tracks active/upcoming meteor showers, tonight's **moon-free dark window**, and seasonal observing highlights so clear-sky nights never go to waste even when the Sun is quiet.

![Sky Panorama card with planets, stars, constellations, and horizon mask.](../images/v8/Live_009.png)

#### **15. Sky Panorama (`sky-panorama`)**
An interactive all-sky horizon strip showing bright stars, planets, optional constellation lines, solar/lunar paths, and your own custom treeline/rooftop silhouette mask (**Edit Horizon** / Auto Day & Night photo lighting). Use it to see *exactly* which gap between the trees faces North (and which constellations sit above your northern horizon tonight!).

---

### **3.4 Optional Backyard Weather Station (Ecowitt PWS)**

![Property Sensors and Indoor Air Quality cards.](../images/v8/Live_008.png)

If you own an **Ecowitt HP2560** (configured under **Settings -> PWS**), SWM adds three optional local cards -- **Backyard Weather (`pws-outdoor`)**, **Property Sensors (`pws-zones`)**, and **Indoor Air Quality (`pws-aqin`)** -- complete with device/probe battery indicators and Metric/Imperial toggles.

When fresh (`<= 15 min`), your station's live rain onset, temperature, wind, and pressure automatically fuse into **Viewing Conditions** and the **Tactical HUD** (`Manual Override > PWS Rain > Airport METAR > Model Consensus`).

*Don't own a weather station? No problem!* You can hide all three cards cleanly in two seconds via **Settings -> Cards**.

---

## **Part 4 -- Flight Deck Controls, Practice Mode & Privacy**

![Space Weather Monitor in TEST (Simulation) Mode.](../images/v8/Test_001.png)

Look along the bottom **Flight Deck** footer bar for three everyday tools:

1. **Night Vision (Red Filter):** Turns the whole dashboard deep red so glancing at your phone or laptop outside doesn't ruin your night-adapted eyes (human eyes take 15-20 minutes to build full night sensitivity, and one blast of bright white light resets the clock!).
2. **`LIVE / TEST` Switch (The Time Machine -- Great for Learning!):**
   * **Practice on real storms:** Switch to **`TEST`** mode and use the `<` / `>` controls or date/time scrubber to jump to a historical CME or storm in the 30-day archive. Watch how `Bz` drops, density spikes, the L1 ETA shrinks, and the Horizon Scope lights up!
   * **Plan ahead:** Scrub forward tonight or next week to check exact **Astronomical Dark** and **Moon-Free** windows.
   * Switch back to **`LIVE`** anytime to snap right back to real-time Earth conditions.
3. **Settings (``), Raw Data & Privacy:**
   * **NASA API Key (`Settings -> System`):** Optional -- `DEMO_KEY` works out of the box, though getting a free personal key from `api.nasa.gov` prevents occasional shared rate limits.
   * **CSV / JSON Exports (`Settings -> Diagnostics` & `Raw Data`):** Download solar wind history, Kp forecasts, or raw upstream JSON if you like keeping storm logs.
   * **100% Browser Privacy:** SWM has no backend server. Your coordinates, custom horizon mask, optional NASA/Ecowitt keys, and card layouts stay strictly in your own browser's `localStorage`.

---

## **Part 5 -- Field Tips for First-Time Chasers & Quick Glossary**

### **Five Field Tips That Make a Huge Difference**

1. **Use your phone camera as an "aurora detector."**
   Modern phone Night Mode (3-5 second exposure, propped steady or on a tripod) is *far* more sensitive to dim reds and greens than human eyes in city glow. If the northern sky looks like a weird faint gray cloud, take a 4-second photo: clouds stay gray/orange; **aurora turns green, pink, or red!**
2. **Escape northern light domes and check your horizon.**
   Look toward the pole (North in the Northern Hemisphere; South in the Southern Hemisphere) over a lake, field, ridge, or beach with dark skies -- driving just 15-20 minutes north of town lights often triples what you can see.
3. **Expect waves ("substorms"), not a steady light switch.**
   Aurora rarely stays bright all night. Energy charges quietly in Earth's magnetic tail for 20-60 minutes, then snaps loose in a **substorm** -- 10 to 20 minutes of fast-moving curtains, rays, and bright greens before fading and recharging for the next wave.
4. **Know why forecasts change last-minute.**
   Scientists can spot a CME leaving the Sun days ahead, with roughly **+/-6-12 hours** arrival uncertainty -- **but nobody knows whether its `Bz` magnet points North or South until it hits L1** ~40 minutes before reaching Earth! That is why an expected storm can fizzle if `Bz` stays `+`, or surprise everyone if a "weak" stream brings steady `-10 nT` `Bz`.
5. **Dress warmer than the forecast says.**
   Clear nights lose ground heat fast, and standing still by a field or shore feels 10-15 degF colder than walking around. Bring hot tea, spare phone battery/power bank (cold drains batteries quickly), and keep headlights/phone brightness dimmed.

---

### **Quick Reference Glossary**

| Term | Plain-English Meaning |
| :--- | :--- |
| **`AU` (Astronomical Unit)** | Average Sun-to-Earth distance (`~150 million km` / `93 million miles`). |
| **`Bt`** | Total strength of the solar wind's magnetic field (`nT`). Larger `Bt` = bigger magnetic "battery." |
| **`Bz`** | North (`+`) / South (`-`) tilt of the solar wind's magnetic field (`nT`). **Negative (`-`) `Bz` opens Earth's magnetic shield.** |
| **`CH HSS`** | Coronal Hole High-Speed Stream -- fast (`500-800 km/s`), hot (`> 600,000 K`) solar wind from open magnetic regions on the Sun. |
| **`CME`** | Coronal Mass Ejection -- a giant bubble of magnetized plasma erupted from the Sun (`1-4 day` travel to Earth). |
| **`F10.7`** | Solar `10.7 cm` radio flux -- a standard daily scorecard of how active the Sun's ~11-year cycle is. |
| **`G-Scale` (`G1-G5`)** | NOAA's 1-to-5 Geomagnetic Storm scale (`G1 Minor` = `Kp 5` up to `G5 Extreme` = `Kp 9`). |
| **`GW` / `HPI`** | Hemispheric Power Index in **Gigawatts (`GW`)** -- real-time power pouring into one hemisphere's auroral oval (`30+ GW` active, `50+ GW` storm). |
| **`IMF`** | Interplanetary Magnetic Field -- the Sun's magnetic field carried outward by the solar wind. |
| **`Kp Index`** | Planetary `0-9` geomagnetic activity index measured in 3-hour blocks (lags live `Bz`/`HPI` by 30-180 min). |
| **`L1`** | Lagrange Point 1 (`1.5 million km` upwind of Earth) -- where solar wind monitors (`DSCOVR`/`ACE`) sit to give `~20-60 min` warning. |
| **`METAR`** | Real hourly surface weather observation reported by airport weather stations. |
| **` degM` (Magnetic Latitude)** | Your latitude relative to Earth's magnetic pole rather than geographic North -- determines what `Kp` reaches your sky. |
| **`nT` (nanotesla)** | Unit measuring magnetic field strength for `Bt` and `Bz`. |
| **`OVATION`** | NOAA's ~30-40 minute aurora probability model (gives both overhead `%` and poleward-horizon `%`). |
| **`p/cc`** | Protons per cubic centimeter -- measures how dense/packed the solar wind is. |
| **`Substorm`** | A sudden release of stored energy in Earth's magnetotail that triggers bright, dancing aurora bursts (`~10-30 min`). |

---

*Have questions or suggestions for making this guide clearer? Return to the project overview in [`../README.md`](../README.md).*
