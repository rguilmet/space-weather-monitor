I first want to start with a deep code review of all files for compliance against the manifesto, which is the applications DNA of 
key architectural and application decisions, as well as an application session log where we collect key information about the 
session when necessary. We use industry standard and best software engineering coding and design practices. We use design patterns. 
We value code fidelity and stability over quick and dirty. If there is ambiguity, we stop and clarify before preceding.


Google Gemini Pro Plan Limits $199/year
Prompts (3.0 Pro): ~100 per day.
Context Window: 1 million tokens (for large document analysis).
Agent: 0
Image Generation: ~1,000 per day.
Deep Research Reports: ~20 per day (using 3.0 Pro).
Deep Think: 0
Audio Overviews: ~20 per day.
Video Generation (Veo 3.1 Fast): ~3 per day. 


Google Gemini Ultra Plan Limits $249/month
Prompts (3.0 Pro): ~500 per day.
Context Window: 1 million tokens (for large document analysis).
Agent: ~200 Agent reqquests
Image Generation: ~1,000 per day.
Deep Research Reports: ~200 per day (using 3.0 Pro).
Deep Think: 10 prompts/day,192,000 context tokens
Audio Overviews: ~20 per day.
Video Generation (Veo 3.1 Preview): ~5 per day. 


**PROMPT [Operation DRY Refactor]** | **STEP 1 of 3** | **Template Ver: v5.3**
**START:** swm-view-utils.js [v1.4.0]
**TARGET:** swm-view-utils.js [v1.5.0]
**DEPENDENCY:** swm-config.js (VISUAL_LANGUAGE_CONFIG)
**CONTEXT:** Centralize Kp Index threshold logic.
**INSTRUCTIONS:**
1. Refactor `getKpInformation(kp)` to remove hardcoded `if/else` threshold checks.
2. Instead, access `VISUAL_LANGUAGE_CONFIG["Kp Index"].states` dynamically to find the matching state for the provided `kp` value.
3. Ensure the function returns the standard object `{ gScale, activityLevel, colorConstantName }` derived from the Config's `label` and `colorKey`.
4. Maintain fallback logic in case Config is missing.
5. Update file version to v1.5.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Operation DRY Refactor]** | **STEP 2 of 3** | **Template Ver: v5.3**
**START:** cme-view.js [v6.9.0]
**TARGET:** cme-view.js [v6.10.0]
**DEPENDENCY:** swm-view-utils.js [v1.5.0]
**CONTEXT:** Remove redundant logic and implement Utility dependency.
**INSTRUCTIONS:**
1. Remove the internal helper function `_getKpConfig(kpValue)`.
2. In the `render` function, replace the call to `_getKpConfig` with `SWMViewUtils.getKpInformation(kpVal)`.
3. Map the result: `colorConstantName` from Utils becomes the `colorKey` needed for `KPI_COLOR_MAP`.
4. Update file version to v6.10.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Operation DRY Refactor]** | **STEP 3 of 3** | **Template Ver: v5.3**
**START:** swm-view-scope.js [v6.2.0]
**TARGET:** swm-view-scope.js [v6.3.0]
**DEPENDENCY:** swm-view-utils.js [v1.5.0]
**CONTEXT:** Remove redundant logic and implement Utility dependency.
**INSTRUCTIONS:**
1. Remove the internal helper function `_getKpConfig(kpValue)`.
2. In the `render` function, replace the call to `_getKpConfig` with `SWMViewUtils.getKpInformation(kp)`.
3. Map the result: `colorConstantName` from Utils becomes the `colorKey` needed for `KPI_COLOR_MAP`.
4. Update file version to v6.3.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

REGRESSION **TARGET:** swm-view-scope.js [v6.3.0]

**PROMPT [Operation DRY Refactor]** | **STEP 3 of 3** | **Template Ver: v5.3**
**START:** swm-view-scope.js [v6.2.0]
**TARGET:** swm-view-scope.js [v6.3.0]
**DEPENDENCY:** swm-view-utils.js [v1.5.0]
**CONTEXT:** Remove redundant logic and implement Utility dependency, while STRICTLY preserving v6.2.0 physics and rendering logic.
**INSTRUCTIONS:**
1. Start with the exact v6.2.0 code provided.
2. Remove the internal helper function `_getKpConfig(kpValue)`.
3. In the `render` function, replace the call to `_getKpConfig` with `SWMViewUtils.getKpInformation(kp)`.
4. Map the result: `colorConstantName` from Utils becomes the `colorKey` needed for `KPI_COLOR_MAP`.
5. Update file version to v6.3.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

PROTOCOL VIOLATION REUSED v6.3.0 and jumped to code generation.

**PROMPT [Operation Physics Transfer]** | **STEP 1 of 2** | **Template Ver: v5.3**
**START:** swm-model.js [v5.15.0]
**TARGET:** swm-model.js [v5.16.0]
**DEPENDENCY:** None (Internal Logic)
**CONTEXT:** Move physics calculation (Aurora Reach Latitude) into the Model.
**INSTRUCTIONS:**
1. Locate the `reconcileState` function.
2. After cloning the source data (Live or Sim) into `activeViewData`, calculate the "Aurora Reach" physics.
3. Formula: `activeViewData.auroraReachLat = 66.5 - (2.2 * (activeViewData.kpIndex || 0));`
4. Ensure `auroraReachLat` is included in the returned state object.
5. Update file version to v5.16.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

**PROMPT [Operation Physics Transfer]** | **STEP 2 of 2** | **Template Ver: v5.3**
**START:** swm-view-scope.js [v6.3.0]
**TARGET:** swm-view-scope.js [v6.4.0]
**DEPENDENCY:** swm-model.js [v5.16.0]
**CONTEXT:** Consume pre-calculated physics data from the Model.
**INSTRUCTIONS:**
1. Locate the `render` function where `reachLat` is currently calculated.
2. Remove the formula: `const reachLat = 66.5 - (2.2 * kp);`
3. Replace it with the injected data: `const reachLat = data.auroraReachLat || 66.5;` (Maintain default fallback just in case).
4. Update file version to v6.4.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

REGRESSION -- **TARGET:** swm-model.js [v5.16.0]

**PROMPT [Operation Physics Transfer]** | **STEP 1 of 2** | **Template Ver: v5.3**
**START:** swm-model.js [v5.15.0]
**TARGET:** swm-model.js [v5.16.1]
**DEPENDENCY:** None (Internal Logic)
**CONTEXT:** Restore full v5.15.0 fidelity and apply Aurora Reach Physics calculation.
**INSTRUCTIONS:**
1. Start with the EXACT v5.15.0 content provided by the user (preserving Inverse Physics Engine, Geomagnetic Calculators, and Tape Generator).
2. Navigate to `reconcileState(isSimulationMode)`.
3. After cloning the data into `activeViewData`, inject the physics formula:
   `activeViewData.auroraReachLat = 66.5 - (2.2 * (activeViewData.kpIndex || 0));`
4. Update version to v5.16.1 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

--------------

**PROMPT [Operation Solar Cycle]** | **STEP 1 of 4** | **Template Ver: v5.3**
**START:** swm-config.js [v5.6.0]
**TARGET:** swm-config.js [v5.7.0]
**DEPENDENCY:** None
**CONTEXT:** Add Solar Data Endpoints and Thresholds.
**INSTRUCTIONS:**
1. Add `SOLAR` section to `API_ENDPOINTS` containing NOAA SWPC URLs for:
   - X-Ray Flux (primary 1-minute data).
   - Sunspot Regions (daily summary).
   - Radio Flux (daily F10.7).
2. Add `SOLAR_THRESHOLDS` to `CONFIG` defining the X-Ray classes (A, B, C, M, X) and their associated colors/labels.
3. Update file version to v5.7.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

REGRESSION **TARGET:** swm-config.js [v5.7.0], compressed

**PROMPT [Operation Solar Cycle]** | **STEP 1 of 4** | **Template Ver: v5.3**
**START:** swm-config.js [v5.6.0]
**TARGET:** swm-config.js [v5.7.0]
**DEPENDENCY:** None
**CONTEXT:** Add Solar Data Endpoints and Thresholds.
**INSTRUCTIONS:**
1. Start with the EXACT v5.6.0 content provided.
2. Add `SOLAR` section to `API_ENDPOINTS`.
3. Add `SOLAR_THRESHOLDS` to `CONFIG`.
4. Update file version to v5.7.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

REGRESSION **TARGET:** swm-config.js [v5.7.0], provided reference file.

**PROMPT [Operation Solar Cycle]** | **STEP 1 of 4** | **Template Ver: v5.3**
**START:** REFERENCE swm-config-v5.6.0.js [v5.6.0]
**TARGET:** swm-config.js [v5.7.0]
**DEPENDENCY:** None
**CONTEXT:** Add Solar Data Endpoints and Thresholds while strictly preserving Reference baseline.
**INSTRUCTIONS:**
1. Start with the exact content of `REFERENCE swm-config-v5.6.0.js`.
2. Update `SWM_CONFIG_VERSION` to "v5.7.0".
3. Add `SOLAR_THRESHOLDS` to the `CONFIG` object.
4. Add `SOLAR` endpoints to the `API_ENDPOINTS` object.
5. Output every line of the original file including `VISUAL_LANGUAGE_CONFIG`, `CME_CONFIG`, and `SOLAR_WIND_BACKGROUND_MODEL`.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Operation Solar Cycle]** | **STEP 2 of 4** | **Template Ver: v5.3**
**START:** New File
**TARGET:** swm-model-solar.js [v1.0.0]
**DEPENDENCY:** swm-config.js [v5.7.0]
**CONTEXT:** Create the Data Model for Solar Weather.
**INSTRUCTIONS:**
1. Create a new module `SWMSolarModel` following the "Ironclad" pattern (IIFE, Singleton).
2. Implement `init()` and `updateSolarData()` methods.
3. Fetch and parse the X-Ray Flux (extract latest flux and class).
4. Fetch and parse Sunspot Data (extract daily SSN and top active regions).
5. Implement `getState()` to return a normalized object for the View.
6. Include "Flight Recorder" diagnostics buffering (similar to swm-model).
7. Add standard header/version logging.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

Created a reference file so there was no ambuguity

**PROMPT [Operation Solar Cycle]** | **STEP 3 of 4** | **Template Ver: v5.3**
**START:** REFERENCE swm-controller-v6.8.0.js [v6.8.0]
**TARGET:** swm-controller.js [v6.9.0]
**DEPENDENCY:** swm-model-solar.js [v1.0.0]
**CONTEXT:** Integrate Solar Model into the main Application Loop.
**INSTRUCTIONS:**
1. Import/Initialize `SWMSolarModel` in the `init` sequence.
2. Add `SWMSolarModel.updateSolarData()` to the `startDataStreams` interval (refresh every 5 minutes for X-Ray, 1 hour for Sunspots).
3. Ensure Sim Mode (if active) pauses live fetching (we can add sim data generation later, for now just basic integration).
4. Update file version to v6.9.0 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.



**PROMPT [Operation Solar Cycle]** | **STEP 4 of 4** | **Template Ver: v5.3**
**START:** New File
**TARGET:** swm-view-solar.js [v1.0.0]
**DEPENDENCY:** swm-model-solar.js, swm-view-utils.js
**CONTEXT:** Create the Solar Status Card Visuals.
**INSTRUCTIONS:**
1. Create `SWMViewSolar` module.
2. Implement `render(data)` function.
3. Create the "Flare Dial" using CSS/SVG (Logarithmic representation of Flux).
4. Render the "Active Regions" list (Top 3 by area/complexity).
5. Include a Sparkline for the 24h X-Ray Trend if data permits (or just current status).
6. Use `SWMViewUtils` for formatting and color consistency.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Operation Solar Cycle]** | **STEP 5 of 5** | **Template Ver: v5.3**
**START:** Space Weather Monitor-v7.4.0.html [v7.5.0]
**TARGET:** Space Weather Monitor-v7.6.0.html [v7.6.0]
**DEPENDENCY:** swm-model-solar.js, swm-view-solar.js
**CONTEXT:** Wire up the Solar Cycle Module in the HTML Chassis.
**INSTRUCTIONS:**
1. Update `SWM_CHASSIS_VERSION` to "v7.6.0" and timestamp.
2. In the `<head>`, add script references for `swm-model-solar.js` and `swm-view-solar.js`. Place them **before** `swm-controller.js` to ensure they are loaded when the controller initializes.
3. In the main grid (`grid-cols-1 ...`), insert the new container:
   `<div id="solar-container" class="h-full min-h-card"></div>`
   *Placement Recommendation:* Add it after `solar-wind-temp-container` and before `propagation-container` to group it with solar physics data, or append it to the end. (Let's place it **after** `solar-wind-temp-container` to keep solar data grouped).
4. Verify all other existing containers and scripts remain intact.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

**PROMPT [Operation Solar Cycle]** | **STEP 5 of 5** | **Template Ver: v5.3**
**START:** Space Weather Monitor-v7.4.0.html [v7.5.0]
**TARGET:** Space Weather Monitor-v7.6.0.html [v7.6.0]
**DEPENDENCY:** swm-model-solar.js, swm-view-solar.js
**CONTEXT:** Wire up the Solar Cycle Module in the HTML Chassis.
**INSTRUCTIONS:**
1. Update `SWM_CHASSIS_VERSION` to "v7.6.0" and timestamp.
2. In the `<head>`, add script references for `swm-model-solar.js` and `swm-view-solar.js`. Place them **before** `swm-controller.js` to ensure they are loaded when the controller initializes.
3. In the main grid (`grid-cols-1 ...`), insert the new container:
   `<div id="solar-container" class="h-full min-h-card"></div>`
   *Placement Recommendation:* Add it after `solar-wind-temp-container`.
4. Verify all other existing containers and scripts remain intact.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

REGRESSSION: **TARGET:** Space Weather Monitor-v7.6.0.html [v7.6.0], complete rewritten, garbage

**PROMPT [Operation Solar Cycle]** | **STEP 5 of 5** | **Template Ver: v5.3**
**START:** Space Weather Monitor-v7.4.0.html [v7.5.0]
**TARGET:** Space Weather Monitor.html [v7.6.0]
**DEPENDENCY:** swm-model-solar.js, swm-view-solar.js
**CONTEXT:** Wire up the Solar Cycle Module in the HTML Chassis (Strict Fidelity).
**INSTRUCTIONS:**
1. Start with the EXACT content of the user-provided `Space Weather Monitor-v7.4.0.html`.
2. Update `SWM_CHASSIS_VERSION` to "v7.6.0" and timestamp.
3. Add `<script src="swm-model-solar.js"></script>` and `<script src="swm-view-solar.js"></script>` in the scripts section (before controller).
4. Add `<div id="solar-container" class="h-full min-h-card"></div>` immediately after `<div id="solar-wind-temp-container"...>`.
5. CHANGE NOTHING ELSE.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

--------------------

I need to understand the health of this session. Please complete the following commands			
**Command:** [DIAGNOSTIC: CONTEXT AUDIT]
**Command:** [DIAGNOSTIC: AMBIGUITY SCAN]
**Command:** [DIAGNOSTIC: VERIFY & CONFIDENCE]
**Command:** [DIAGNOSTIC: SESSION LOAD]

Current Forward Baseline (The "Truth"):
swm-config.js v5.7.0
swm-model-solar.js v1.0.0
swm-controller.js v6.9.0
swm-view-solar.js v1.0.0
Space Weather Monitor.html v7.6.0

-------------------

**PROMPT [Defect Resolution]** | **STEP 1 of 1** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.9.0]
**TARGET:** swm-controller.js [v6.9.1]
**DEPENDENCY:** swm-model-solar.js, swm-view-solar.js
**CONTEXT:** Fix "Ghost Module" defect by wiring the Solar View into the main Render Loop.
**INSTRUCTIONS:**
1. Locate the `tick()` function.
2. In the "5. Render Loop" section, add the missing bridge logic:
   ```javascript
   if (typeof SWMViewSolar !== 'undefined' && typeof SWMSolarModel !== 'undefined') {
       SWMViewSolar.render(SWMSolarModel.getState());
   }
   ```
3. Ensure this is placed alongside other view render calls (e.g., near `SWMViewWeather`).
4. Update file version to v6.9.1 and timestamp to current.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

------------------

**PROMPT [Visual Polish]** | **STEP 1 of 1** | **Template Ver: v5.3**
**START:** swm-view-solar.js [v1.1.0]
**TARGET:** swm-view-solar.js [v1.2.0]
**DEPENDENCY:** None (Internal Style Logic)
**CONTEXT:** Fix contrast, typography, and visual balance of the Solar Card to match adjacent Telemetry cards.
**INSTRUCTIONS:**
1. **Contrast Boost:** Change label colors from `text-gray-600`/`500` to `text-gray-400` (lighter) for better readability on dark backgrounds.
2. **Hero Value:** Ensure the main flux value ("A0.0") uses a brighter color variant (e.g., `text-blue-400` instead of dark blue) or has a white fallback with colored glow.
3. **Metrics Row:** Make the values (`Sunspots`, `Radio`) `text-white` or `text-gray-200` and bold.
4. **Sparkline:** Increase stroke width to `2` and opacity to `0.8`.
5. **Dial:** Slightly increase the Mini Dial size (w-20 instead of w-16) if space permits, or center it better.
6. **Background:** Ensure the card background matches the standard `bg-[#1e293b]` (Slate-800 equivalent) if not already inherited.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

REGRESSION **TARGET:** swm-view-solar.js [v1.2.0]

**PROMPT [Defect Resolution]** | **STEP 1 of 1** | **Template Ver: v5.3**
**START:** swm-view-solar.js [v1.2.0]
**TARGET:** swm-view-solar.js [v1.3.0]
**DEPENDENCY:** None
**CONTEXT:** Fix Date parsing crash and align visual contrast with standard telemetry cards.
**INSTRUCTIONS:**
1. **Fix Sparkline Crash:** In `_renderSparkline`, wrap `d.time` in `new Date(d.time)` to handle JSON string serialization safely.
2. **High Contrast Typography:**
   - Change sub-labels from `text-gray-600`/`500` to `text-gray-400`.
   - Change secondary values (Sunspots/Radio) to `text-gray-200` font-bold.
3. **Brighter Colors:** Update `_getClassColor` and `_getTextColor` to return lighter, more vibrant hex/classes for dark mode readability.
4. **Layout:** Ensure the "GOES-16" label is legible (`text-xs text-gray-500` -> `text-xs text-gray-400`).
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

PIVOT: **TARGET:** swm-view-solar.js [v1.3.0] will be deprecated.

**PROMPT [Solar Consolidation]** | **STEP 1 of 3** | **Template Ver: v5.3**
**START:** swm-view-telemetry.js [v5.12.0]
**TARGET:** swm-view-telemetry.js [v5.13.0]
**DEPENDENCY:** swm-config.js
**CONTEXT:** Migrate Solar Card visualization logic into the main Telemetry View to enforce design consistency.
**INSTRUCTIONS:**
1.  **Add Helpers:** Insert `_fluxToPercent(flux)` and `_getSolarColorInfo(cls)` (returning hex and text class) into the internal helper section.
2.  **Add SVG Generator:** Insert `generateFlareDialSVG(flux, cls)` into the SVG section. Use the logic from the previous `swm-view-solar.js` but adapt it to match the coding style of this file.
3.  **Add Main Renderer:** Create `renderSolarCard(data)`:
    * Accepts the full solar model state.
    * Determine status/border color based on Flare Class (X=Red, M=Orange, C=Yellow, etc.).
    * **Crucial:** Map the X-Ray history values to Log10 values (`Math.log10(val)`) before passing them to `generateSparklineSVG`. Use `fixedMin=-8` and `fixedMax=-3`.
    * Construct the HTML using the **exact** DOM structure and classes found in `renderDataCard` (`metric-card`, `p-5`, `rounded-xl`, `shadow-lg`, etc.).
    * Inject the Flare Dial SVG into the header (replacing the standard status circle or alongside it).
4.  **Export:** Add `renderSolarCard` to the returned object.
5.  Update version to v5.13.0.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Solar Consolidation]** | **STEP 2 of 3** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.9.1]
**TARGET:** swm-controller.js [v6.10.0]
**DEPENDENCY:** swm-view-telemetry.js [v5.13.0]
**CONTEXT:** Redirect Solar render calls to the consolidated View.
**INSTRUCTIONS:**
1.  Locate the `tick()` function.
2.  Replace the `SWMViewSolar.render(...)` call with `SWMViewTelemetry.renderSolarCard(SWMSolarModel.getState())`.
3.  Update version to v6.10.0.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Solar Consolidation]** | **STEP 3 of 3** | **Template Ver: v5.3**
**START:** Space Weather Monitor.html [v7.6.0]
**TARGET:** Space Weather Monitor.html [v7.7.0]
**DEPENDENCY:** None
**CONTEXT:** Cleanup deprecated scripts.
**INSTRUCTIONS:**
1.  Remove the `<script src="swm-view-solar.js"></script>` line.
2.  Update `SWM_CHASSIS_VERSION` to v7.7.0.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Data Source Reorg]** | **STEP 1 of 2** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.10.0]
**TARGET:** swm-controller.js [v6.11.0]
**DEPENDENCY:** swm-model-solar.js
**CONTEXT:** Wire up the Solar Data stream to trigger a timestamp update in the UI.
**INSTRUCTIONS:**
1.  Locate the `startFetchers` function.
2.  Update the `runSolar` constant. Modify the `SWMSolarModel.updateSolarData()` call to chain a `.then()` callback:
    ```javascript
    SWMSolarModel.updateSolarData().then(() => updateFooter('ts-solar'));
    ```
    *Note: This ensures the UI knows when the solar data was last refreshed.*
3.  Update the file version to **v6.11.0**.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Data Source Reorg]** | **STEP 2 of 2** | **Template Ver: v5.3**
**START:** Space Weather Monitor.html [v7.7.0]
**TARGET:** Space Weather Monitor.html [v7.8.0]
**DEPENDENCY:** None
**CONTEXT:** Move Data Source credits from Footer to a new "Raw Data" Settings Tab.
**INSTRUCTIONS:**
1.  **Footer Cleanup:**
    * Locate `<footer id="flight-deck-footer">`.
    * **Remove** the entire `div` containing the grid of data sources (`grid-cols-1 md:grid-cols-6`).
    * Keep only the Copyright/Version text (centered).
2.  **Settings Modal - Tabs:**
    * Add a new button in the tab bar:
        `<button id="btn-tab-raw" onclick="switchSettingsTab('raw')" ...>RAW DATA</button>`
    * Style it exactly like the existing tabs.
3.  **Settings Modal - Content:**
    * Create a new content container: `<div id="tab-raw" class="settings-tab-content space-y-4 hidden">`.
    * Inside, create a **Data Registry List** (styled list or grid) containing:
        * **NOAA KP Index** (ID: `ts-kp`)
        * **NOAA Solar Wind** (ID: `ts-wind`)
        * **NASA CME Simulations** (ID: `ts-cme-sim`)
        * **NASA CME Observations** (ID: `ts-cme-raw`)
        * **NASA CME Analysis** (ID: `ts-cme-analysis`)
        * **Local Weather** (ID: `ts-weather`)
        * **[NEW] Solar Cycle Data** (Combined X-Ray/Sunspots) -> Assign ID `ts-solar`.
    * Each entry should have the **Source Name**, **Provider Link** (icon or text), and the **Timestamp Span** (moved from the footer).
4.  **Update Version:** Set `SWM_CHASSIS_VERSION` to **v7.8.0**.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.



**PROMPT [Polish Raw Data]** | **STEP 1 of 2** | **Template Ver: v5.3**
**START:** Space Weather Monitor.html [v7.8.0]
**TARGET:** Space Weather Monitor.html [v7.9.0]
**DEPENDENCY:** None
**CONTEXT:** Polish the Raw Data tab (Visual Density, Typography, UX).
**INSTRUCTIONS:**
1.  **Update Version:** Set `SWM_CHASSIS_VERSION` to "v7.9.0".
2.  **Refactor `#tab-raw`:**
    * Remove the `<p class="text-xs-caps...">` header.
    * Replace the content div with a dense list container (similar to Manifest).
    * **Row Styling:** Use `flex justify-between items-baseline border-b border-gray-800 py-1 last:border-0`.
    * **Left Side:** Flex column.
        * **Name:** `a` tag, `text-sm font-bold text-blue-400 hover:text-blue-300 transition-colors`, `target="_blank"`. (Remove the separate Link Icon).
        * **Provider:** `span`, `text-[10px] text-gray-500 uppercase tracking-wider`.
    * **Right Side:**
        * **Timestamp:** `span`, `text-sm font-mono text-gray-400`.
    * **Apply to all 7 sources** (Kp, Wind, Cycle, CME Sim, CME Raw, CME Analysis, Weather).
3.  **Verify:** Ensure no `<>` code icons remain; the name itself is the link.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Polish Raw Data]** | **STEP 2 of 2** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.11.0]
**TARGET:** swm-controller.js [v6.12.0]
**DEPENDENCY:** None
**CONTEXT:** Enable "Close" button for the Raw Data tab.
**INSTRUCTIONS:**
1.  Locate `window.switchSettingsTab`.
2.  Update the logic for showing the Close button:
    * Change: `if (tabName === 'manifest' || tabName === 'diagnostics')`
    * To: `if (tabName === 'manifest' || tabName === 'diagnostics' || tabName === 'raw')`
3.  Update version to **v6.12.0**.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.



**PROMPT [Raw Data Polish]** | **STEP 1 of 2** | **Template Ver: v5.3**
**START:** Space Weather Monitor.html [v7.9.0]
**TARGET:** Space Weather Monitor.html [v7.10.0]
**DEPENDENCY:** None
**CONTEXT:** Polish Raw Data tab: Tighten spacing, add IDs for dynamic injection, add Gemini row.
**INSTRUCTIONS:**
1.  **Update Version:** Set `SWM_CHASSIS_VERSION` to "v7.10.0".
2.  **Refactor `#tab-raw` Content:**
    * **Spacing:** Change `py-1` to `py-0.5` for all rows. Add `leading-tight` to the container or rows to reduce vertical whitespace.
    * **IDs:** Add specific IDs to the anchor `<a>` tags so the Controller can target them:
        * `link-raw-kp`, `link-raw-wind`, `link-raw-solar`
        * `link-raw-cme-sim`, `link-raw-cme-raw`, `link-raw-cme-analysis`
        * `link-raw-weather`
    * **Gemini Row:** Add a new row at the bottom for **Google Gemini (AI Analysis)**.
        * Provider: "GOOGLE DEEPMIND"
        * Link ID: `link-raw-gemini` (Href: `https://ai.google.dev/`)
        * Timestamp ID: `ts-gemini` (Placeholder "Ready")
3.  **Verify:** Ensure strict visual consistency (font sizes, colors) with the previous version, just tighter.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Raw Data Polish]** | **STEP 2 of 2** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.12.0]
**TARGET:** swm-controller.js [v6.13.0]
**DEPENDENCY:** swm-config.js
**CONTEXT:** Dynamically inject API Keys and Locations into Raw Data links.
**INSTRUCTIONS:**
1.  **Create Helper:** Add a new function `updateRawDataLinks()` (can be outside TimeManager or attached to window).
    * **CME Links:** Retrieve `SECRETS.NASA_API_KEY`. Select the 3 CME anchors (`link-raw-cme-*`). Update their `href` to append `?api_key=YOUR_KEY`.
    * **Weather Link:** Retrieve `userLocation` (lat/lon) and `WEATHER_CONFIG`. Construct the full URL: `ENDPOINT + "?" + PARAMETERS + "&latitude=" + lat + "&longitude=" + lon`. Update `link-raw-weather`.
2.  **Trigger:** Locate `window.switchSettingsTab`.
    * Inside the function, add: `if (tabName === 'raw') updateRawDataLinks();`
3.  **Update Version:** Set version to **v6.13.0**.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

**PROMPT [Fix Weather Link]** | **STEP 1 of 1** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.13.0]
**TARGET:** swm-controller.js [v6.14.0]
**DEPENDENCY:** None
**CONTEXT:** Remove invalid moon parameters from the Open-Meteo URL generator to fix the "Data corrupted" API error.
**INSTRUCTIONS:**
1.  Locate the `updateRawDataLinks` function.
2.  Update the `params` fallback string:
    * **Remove:** `moonrise,moonset,moon_phase,`
    * **Keep:** `sunrise,sunset,daylight_duration`
    * **Result:** `current=temperature_2m,relative_humidity_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&daily=sunrise,sunset,daylight_duration&timezone=auto`
3.  Update `SWM_CONTROLLER_VERSION` to **v6.14.0**.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.



**PROMPT [Raw Data Compact & Download]** | **STEP 1 of 2** | **Template Ver: v5.3**
**START:** Space Weather Monitor.html [v7.10.0]
**TARGET:** Space Weather Monitor.html [v7.11.0]
**DEPENDENCY:** None
**CONTEXT:** Compact the Raw Data tab rows to single-line and prepare for download logic.
**INSTRUCTIONS:**
1.  **Update Version:** Set `SWM_CHASSIS_VERSION` to "v7.11.0".
2.  **Refactor `#tab-raw` Rows:**
    * Iterate through all 8 entries (Kp, Wind, Solar, CME Sim, CME Raw, CME Analysis, Weather, Gemini).
    * **Structure Change:** Remove the wrapping `<div class="flex flex-col">` from the left side. The `<a>` tag should now be the direct child of the row container.
    * **Merge Label:** Move the Provider text *inside* the `<a>` tag.
    * **Styling:**
        * **Link Text:** `text-sm font-bold text-blue-400 hover:text-blue-300 transition-colors`
        * **Provider Span:** `<span class="text-[10px] text-gray-500 font-normal ml-2 uppercase tracking-wider">(PROVIDER NAME)</span>`
    * **Example Result:**
        ```html
        <div class="flex justify-between items-baseline border-b border-gray-800 py-0.5 last:border-0 leading-tight">
            <a id="link-raw-kp" href="..." target="_blank" class="...">
                Planetary K-Index <span class="..."> (NOAA SWPC)</span>
            </a>
            <span id="ts-kp" class="text-sm font-mono text-gray-400">Waiting...</span>
        </div>
        ```
3.  **Clean Up:** Ensure no vertical flex containers remain in the list items.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT [Raw Data Compact & Download]** | **STEP 2 of 2** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.14.0]
**TARGET:** swm-controller.js [v6.15.0]
**DEPENDENCY:** None
**CONTEXT:** Implement "Force Download" logic for Raw Data links to generate native files.
**INSTRUCTIONS:**
1.  **Add Helper:** Create `async function forceDownload(url, filename)` inside the `updateRawDataLinks` scope (or as a global helper).
    * Logic: `fetch(url)` -> `blob()` -> `URL.createObjectURL` -> Create hidden `<a>` -> Click -> Revoke URL.
    * Error Handling: If fetch fails (CORS), fallback to `window.open(url, '_blank')`.
2.  **Update `updateRawDataLinks`:**
    * Define a map of IDs to Filenames (e.g., `'link-raw-kp': 'noaa_kp_index.json'`).
    * Iterate through the map.
    * For each ID, get the element.
    * **Crucial:** Add an `onclick` event listener:
        ```javascript
        el.onclick = (e) => {
            e.preventDefault();
            forceDownload(el.href, filename);
        };
        ```
    * *Note: Apply this to all JSON sources. Do not apply to Gemini (link-raw-gemini).*
3.  **Update Version:** Set version to **v6.15.0**.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


