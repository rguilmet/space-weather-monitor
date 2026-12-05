Please acknowledge your understanding of the rules that will guide this session.

Okay,  first step is a deep critical design review of the code for compliance against the manifesto.js file, which is the applications DNA and session log. It contains key architectural and design pattern decisions  for the application development from session to session. Also perform an ambiguity check  of our collaboration protocol  and the manifesto. 


**PROMPT IRONCLAD-REFACTOR** | **STEP 1 of 2** | **Template Ver: v5.3**
**START:** swm-view-telemetry.js [v5.13.0]
**TARGET:** swm-view-telemetry.js [v5.13.1]
**DEPENDENCY:** swm-config.js, swm-view-utils.js
**CONTEXT:** Remove hidden global dependency. Refactor Tactical HUD to accept Geomagnetic Latitude as an explicit argument.
**INSTRUCTIONS:**
1. Update `renderTacticalHUD` signature to `(data, cmeData, geomagneticLat)`.
2. Inside `renderTacticalHUD`, pass the new `geomagneticLat` argument to `getPersonalizedAuroraStatus` instead of reading the global `userGeomagneticLatitude`.
3. Update the "MAG LAT" row in the HUD grid to use the `geomagneticLat` argument.
4. Maintain all other rendering logic, including the Solar Card and Sparklines, exactly as is.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

**PROMPT IRONCLAD-REFACTOR** | **STEP 2 of 2** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.15.0]
**TARGET:** swm-controller.js [v6.15.1]
**DEPENDENCY:** swm-view-telemetry.js
**CONTEXT:** Inject Geomagnetic Latitude into Telemetry View during the render tick.
**INSTRUCTIONS:**
1. Locate the `tick` function inside `TimeManager`.
2. Find the call to `SWMViewTelemetry.renderTacticalHUD`.
3. Update the call to pass `userGeomagneticLatitude` as the 3rd argument: `renderTacticalHUD(viewData, cmeState.currentRecord, userGeomagneticLatitude)`.
4. Ensure no other logic is altered.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT SCOPE-SEAL** | **STEP 1 of 2** | **Template Ver: v5.3**
**START:** swm-view-scope.js [v6.4.0]
**TARGET:** swm-view-scope.js [v6.4.1]
**DEPENDENCY:** swm-config.js, swm-view-utils.js
**CONTEXT:** Remove "Magic Global" dependency. Refactor Horizon Scope to accept explicit location argument.
**INSTRUCTIONS:**
1. Update `render` function signature to `render(data, userGeoLocation)`.
2. Replace all internal references to `window.userLocation` or `userLocation` with the new `userGeoLocation` argument.
3. Add explicit comments in the "Update You Marker" section clarifying that we are using **Geographic Latitude** for the visual marker, while the Aurora Arc uses the **Geomagnetic** `auroraReachLat` provided in `data`.
4. Ensure the "YOU" marker logic handles the case where `userGeoLocation` might be null (hide marker).
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.


**PROMPT SCOPE-SEAL** | **STEP 2 of 2** | **Template Ver: v5.3**
**START:** swm-controller.js [v6.15.1]
**TARGET:** swm-controller.js [v6.15.2]
**DEPENDENCY:** swm-view-scope.js
**CONTEXT:** Inject Geographic Location into Scope View during the render tick.
**INSTRUCTIONS:**
1. Locate the `tick` function inside `TimeManager`.
2. Find the call to `SWMViewScope.render(viewData)`.
3. Update the call to pass `window.userLocation` as the 2nd argument: `SWMViewScope.render(viewData, window.userLocation)`.
4. Ensure no other logic is altered.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.

REGRESSION **TARGET:** swm-view-scope.js [v6.4.1], stripped the starfields and grids

**PROMPT SCOPE-RESTORE** | **STEP 1 of 1** | **Template Ver: v5.3**
**START:** swm-view-scope.js [v6.4.1]
**TARGET:** swm-view-scope.js [v6.4.2]
**DEPENDENCY:** swm-config.js, swm-view-utils.js
**CONTEXT:** RESTORATION OF MISSING LOGIC. Merge v6.4.0 DOM generation with v6.4.1 Interface Refactor.
**INSTRUCTIONS:**
1. Restore `_ensureInitialized`, `_generateStarField`, and `_generateHorizonGrid` functions immediately after the config helper.
2. Ensure `render` calls `_ensureInitialized()`.
3. Maintain the `render(data, userGeoLocation)` signature (from v6.4.1).
4. Use `userGeoLocation` for the "YOU" marker logic (from v6.4.1).
5. Ensure full fidelity of the starfield and grid generation algorithms.
**CONSTRAINT:** High Fidelity. Zero Compression. Full File Output inside Code Block.
