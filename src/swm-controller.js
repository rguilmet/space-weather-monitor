/**
 * ==========================================================================================
 * MODULE: SWM CONTROLLER
 * @file swm-controller.js
 * @version v6.15.2
 * @role Orchestrator. Manages Time, State Reconciliation, and Init.
 * @dependencies swm-config.js, swm-model.js, cme-model.js, swm-model-weather.js, swm-diagnostics.js, views...
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - TIME AUTHORITY: Drives the application clock (1Hz).
 * - BRIDGE: Connects SWM, CME, and Weather subsystems.
 * - IRONCLAD: Explicitly injects state (Location, SimMode) into Models.
 * - MODIFIED: Integrated Solar Cycle Model (SWMSolarModel) [v6.9.0].
 * - MODIFIED: Fixed "Ghost Module" by wiring Solar View render loop [v6.9.1].
 * - MODIFIED: Redirected Solar Render to Telemetry View [v6.10.0].
 * - MODIFIED: Wired Solar Data Stream to UI Timestamp [v6.11.0].
 * - MODIFIED: Added Raw Data Tab to Close Button Logic [v6.12.0].
 * - MODIFIED: Dynamic Injection of API Keys & Location into Raw Data Links [v6.13.0].
 * - FIXED: Removed invalid moon parameters from Open-Meteo URL [v6.14.0].
 * - MODIFIED: Added Force Download logic for Raw Data sources [v6.15.0].
 * - MODIFIED: Refactored renderTacticalHUD call to inject geomagnetic latitude explicitly [v6.15.1].
 * - MODIFIED: Refactored renderScope call to inject geographic location explicitly [v6.15.2].
 * ==========================================================================================
 */

const SWM_CONTROLLER_VERSION = "v6.15.2";
const SWM_CONTROLLER_BUILD_DT = "2025-12-16T17:00:00-05:00";

console.log("[INIT] swm-controller.js " + SWM_CONTROLLER_VERSION + " (" + SWM_CONTROLLER_BUILD_DT + ")");

// --- GLOBAL STATE (Controller Level Truth) ---
var isSimulationMode = false;
var simulatedTimeOffset = 0;

// --- SAFE STORAGE HELPER ---
const safeStorage = {
    get: function(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            console.warn(`[SWM Controller] Storage Read Blocked for ${key}`, e);
            return null;
        }
    },
    set: function(key, val) {
        try {
            localStorage.setItem(key, val);
        } catch (e) {
            console.warn(`[SWM Controller] Storage Write Blocked for ${key}`, e);
        }
    }
};

const TimeManager = {
    now: new Date(),
    mode: 'LIVE', // 'LIVE' or 'SIM'
    offset: 0,    // Offset in milliseconds
    initialized: false, // Singleton Lock

    init: function() {
        // [SINGLETON LOCK] Prevent Double-Initialization (Race Condition)
        if (this.initialized) { 
            console.warn("SWM Controller: Init blocked (Already Active)"); 
            return; 
        }
        this.initialized = true;

        // 1. Setup Event Bindings
        this.setup();

        // 2. Hydrate Logic (Keys, Location)
        this.hydrateKeys();
        this._hydrateLocation();
        
        // 3. Setup Chrome (UI Shell)
        if (typeof SWMViewChrome !== 'undefined') {
            SWMViewChrome.setupFooterLinks();
            SWMViewChrome.renderManifest();
        }

        // 4. Setup Views
        if (typeof CMEView !== 'undefined') {
            CMEView.setup({
                onToggleTime: window.toggleTimezone
            });
        }

        // 5. IRONCLAD: Initialize Models with Explicit Dependency Injection
        if (typeof SWMModel !== 'undefined') {
            SWMModel.init(window.userLocation); 
        }

        if (typeof SWMWeatherModel !== 'undefined') {
            SWMWeatherModel.startFetchLoop(window.userLocation);
        }

        // [NEW v6.9.0] Initialize Solar Model
        if (typeof SWMSolarModel !== 'undefined') {
            SWMSolarModel.init();
        }

        // 6. Start Heartbeat
        setInterval(() => this.tick(), 1000);
        
        // 7. Start Other Data Fetch Loops
        this.startFetchers();

        // 8. Initial UI Sync
        if (typeof SWMViewChrome !== 'undefined') {
            SWMViewChrome.updateHeaderUI(isSimulationMode);
        }
        
        // Initialize Timezone Button Text
        const savedTz = safeStorage.get('auroraAppTimezone') || 'UTC';
        toggleTimezone(savedTz);
    },

    setup: function() {
        // Programmatic Event Binding (Preparing for HTML cleanup)
        window.addEventListener('load', () => {
            const simToggle = document.getElementById('sim-toggle');
            if (simToggle) {
                // Clear inline handlers if they exist to prevent double-firing during transition
                simToggle.onclick = null; 
                simToggle.addEventListener('click', toggleSimulationMode);
            }

            const btnUtc = document.getElementById('btn-utc');
            if (btnUtc) {
                btnUtc.onclick = null;
                btnUtc.addEventListener('click', () => toggleTimezone('UTC'));
            }

            const btnLocal = document.getElementById('btn-local');
            if (btnLocal) {
                btnLocal.onclick = null;
                btnLocal.addEventListener('click', () => toggleTimezone('Local'));
            }

            // --- TIME MACHINE CONTROLS (Refined v5.5.1) ---
            // Binding helper to handle optional shift key logic
            const bindTimeBtn = (id, hours, allowShift = false) => {
                const el = document.getElementById(id);
                if (el) {
                    el.onclick = null; // Clear inline
                    el.addEventListener('click', (e) => {
                        let delta = hours;
                        if (allowShift && e.shiftKey) {
                            // Shift Key = 1 Minute jump (1/60 hours)
                            delta = (hours > 0 ? 1 : -1) / 60;
                        }
                        adjustSimTime(delta);
                    });
                }
            };

            // Outer (12h)
            bindTimeBtn('btn-minus-12', -12);
            bindTimeBtn('btn-plus-12', 12);
            
            // Middle (1h)
            bindTimeBtn('btn-minus-1', -1);
            bindTimeBtn('btn-plus-1', 1);
            
            // Inner (15m / 1m)
            bindTimeBtn('btn-minus-15', -0.25, true);
            bindTimeBtn('btn-plus-15', 0.25, true);

            // [UPDATED] Smart Toggle Display (NOW <-> T-0)
            const timeDisplay = document.getElementById('sim-time-display');
            if (timeDisplay) {
                timeDisplay.onclick = null;
                timeDisplay.addEventListener('click', () => {
                    // Smart Logic: If at NOW (offset 0), jump to Start. Else, reset to NOW.
                    if (Math.abs(TimeManager.offset) < 1000) {
                        const state = (typeof CMEModel !== 'undefined') ? CMEModel.getState() : {};
                        if (state.scenarioStartTime) {
                            TimeManager.syncSimTime(state.scenarioStartTime, 0);
                            if (typeof SWMViewChrome !== 'undefined') {
                                SWMViewChrome.updateOffsetDisplay(TimeManager.offset);
                            }
                            TimeManager.tick();
                        }
                    } else {
                        adjustSimTime(0);
                    }
                });
            }

            // --- EVENT NAVIGATION CONTROLS ---
            const cmdPrev = document.getElementById('cmd-prev');
            const cmdNext = document.getElementById('cmd-next');
            // cmd-rst Removed in v5.5.3 (Merged into Status)
            const cmdStatus = document.getElementById('cmd-status');

            const handleCycle = (direction) => {
                if (typeof CMEModel !== 'undefined') {
                    // 1. Cycle Event
                    CMEModel.cycleEvent(direction, this.getCurrentTime());
                    
                    // 2. Time Machine Check
                    const newState = CMEModel.getState();
                    
                    // Sync to T-0 (Start Time) for the full transit experience
                    if (newState.isTestMode && newState.scenarioStartTime) {
                        this.syncSimTime(newState.scenarioStartTime, 0);
                        updateOffsetDisplay();
                    }
                    
                    // 3. Force Tick
                    this.tick(); 
                }
            };

            if (cmdPrev) {
                cmdPrev.addEventListener('click', () => handleCycle(-1));
            }

            if (cmdNext) {
                cmdNext.addEventListener('click', () => handleCycle(1));
            }

            // Status Click Reset
            if (cmdStatus) {
                cmdStatus.addEventListener('click', () => {
                    if (typeof CMEModel !== 'undefined') {
                        // Reset to Auto-Selection (Headline Threat)
                        // [v6.8.0] FIX: Explicitly pass global Sim Mode to override temporary cycle mode
                        CMEModel.resetAutoSelection(this.getCurrentTime(), isSimulationMode);
                        this.tick();
                    }
                });
            }

            // --- DIAGNOSTICS EXPORT CONTROLS (v6.3.1) ---
            const btnExportWind = document.getElementById('btn-export-wind');
            const btnExportKp = document.getElementById('btn-export-kp');

            const handleExport = (type) => {
                if (typeof SWMModel === 'undefined' || typeof SWMDiagnostics === 'undefined') {
                    console.error("Diagnostics modules not loaded");
                    return;
                }
                const payload = SWMModel.getDiagnosticData(isSimulationMode);
                if (type === 'wind') {
                    // [FIX] Explicitly map payload properties to expected structure
                    SWMDiagnostics.exportSolarWind({ data: payload.solarWind, mode: payload.mode });
                } else if (type === 'kp') {
                    // [FIX] Explicitly map payload properties to expected structure
                    SWMDiagnostics.exportKp({ data: payload.kp, mode: payload.mode });
                }
            };

            if (btnExportWind) btnExportWind.addEventListener('click', () => handleExport('wind'));
            if (btnExportKp) btnExportKp.addEventListener('click', () => handleExport('kp'));
        });
    },

    hydrateKeys: function() {
        const storedGemini = safeStorage.get('gemini_api_key');
        const storedNasa = safeStorage.get('nasa_api_key');
        const storedModel = safeStorage.get('gemini_model');

        if (storedGemini) SECRETS.GEMINI_API_KEY = storedGemini;
        if (storedNasa) SECRETS.NASA_API_KEY = storedNasa;
        if (storedModel) CONFIG.GEMINI_MODEL = storedModel;

        // Populate Settings UI if available
        const modelSelect = document.getElementById('input-gemini-model');
        if (modelSelect && CONFIG.GEMINI_MODEL_OPTIONS) {
            modelSelect.innerHTML = CONFIG.GEMINI_MODEL_OPTIONS.map(m => 
                `<option value="${m.value}" ${m.value === CONFIG.GEMINI_MODEL ? 'selected' : ''}>${m.label}</option>`
            ).join('');
        }
    },

    _hydrateLocation: function() {
        // Defaults from Config (Namespaced)
        const defLat = (typeof APP_DEFAULTS !== 'undefined') ? APP_DEFAULTS.LAT : 0;
        const defLon = (typeof APP_DEFAULTS !== 'undefined') ? APP_DEFAULTS.LON : 0;
        const defAddr = (typeof APP_DEFAULTS !== 'undefined') ? APP_DEFAULTS.ADDRESS : "Unknown";

        // Load from LocalStorage or Default
        const lat = parseFloat(safeStorage.get('userLat')) || defLat;
        const lon = parseFloat(safeStorage.get('userLon')) || defLon;
        const name = safeStorage.get('userLocationName') || defAddr;

        // [IRONCLAD] Maintain the Master Record here in the Controller
        // We also sync to window.userLocation for Views (Read-Only)
        if (typeof window.userLocation !== 'undefined') {
            window.userLocation.latitude = lat;
            window.userLocation.longitude = lon;
            window.userLocation.name = name;
        } else {
            // Fallback if global not defined (should not happen with v5.4.0 config)
            window.userLocation = { latitude: lat, longitude: lon, name: name };
        }

        // [IRONCLAD] Explicitly update SWMModel and get returned Mag Lat
        if (typeof SWMModel !== 'undefined') {
            userGeomagneticLatitude = SWMModel.updateLocationData(lat, lon);
        } else {
            // Fallback Calculation if Model missing (Unlikely)
            userGeomagneticLatitude = calculateGeomagneticLatitude(lat, lon);
        }

        // Update DOM inputs
        const latInput = document.getElementById('user-latitude-input');
        const lonInput = document.getElementById('user-longitude-input');
        const nameInput = document.getElementById('user-location-name');

        if (latInput) latInput.value = lat;
        if (lonInput) lonInput.value = lon;
        if (nameInput) nameInput.value = name;
        
        // Update display if needed
        const mlatDisplay = document.getElementById('mlat-display');
        if(mlatDisplay) mlatDisplay.textContent = `Mag. Lat: ${userGeomagneticLatitude.toFixed(1)}°`;
    },

    startFetchers: function() {
        // Wrap fetchers to update footer status upon completion
        const updateFooter = (id) => {
            if (typeof SWMViewChrome !== 'undefined') SWMViewChrome.updateFooterTimestamp(id);
        };

        const runKp = () => SWMModel.updateKpStream().then(() => updateFooter('ts-kp'));
        const runWind = () => SWMModel.updateSolarWindStream().then(() => updateFooter('ts-wind'));
        
        // [v6.7.0] Run CME Data with Injected API Key (Model Purity)
        const runCme = () => {
            // Retrieve key from SECRETS (hydrated in init) or fallback string
            const apiKey = (typeof SECRETS !== 'undefined' && SECRETS.NASA_API_KEY) ? SECRETS.NASA_API_KEY : 'DEMO_KEY';
            
            CMEModel.updateData(apiKey).then(() => {
                updateFooter('ts-cme-sim');
                updateFooter('ts-cme-raw');
                updateFooter('ts-cme-analysis');
            });
        };
        
        // [NEW v6.9.0] Solar Cycle Data Fetcher (Guarded)
        const runSolar = () => {
            // Solar Model assumes 5m update rate for X-Ray, so we run this loop at 5m
            // We do not fetch if in Sim mode to avoid polluting the timeline
            if (typeof SWMSolarModel !== 'undefined' && !isSimulationMode) {
                // [MODIFIED v6.11.0] Added timestamp update
                SWMSolarModel.updateSolarData().then(() => updateFooter('ts-solar'));
            }
        };

        // [IRONCLAD] Weather Fetcher
        if (typeof SWMWeatherModel !== 'undefined') {
            SWMWeatherModel.updateData(window.userLocation).then(() => updateFooter('ts-weather'));
        }
        
        // Initial Fetch
        runKp();
        runWind();
        runCme();
        runSolar();

        // Timers
        setInterval(runWind, CONFIG.REFRESH_RATES.SOLAR_WIND);
        setInterval(runKp, CONFIG.REFRESH_RATES.KP_INDEX);
        setInterval(runCme, CONFIG.REFRESH_RATES.CME_DATA);
        
        // [NEW v6.9.0] Solar Update Loop (5 mins)
        setInterval(runSolar, 300000); 
    },

    tick: function() {
        const realNow = new Date();
        
        // 1. Update Time State
        if (this.mode === 'LIVE') {
            this.now = realNow;
            this.offset = 0;
        } else {
            this.now = new Date(realNow.getTime() + this.offset);
            
            // In Sim Mode, we drive the SWM Model's Physics Engine
            
            // [IRONCLAD] Refresh CME Model State with new simulated time AND explicit mode
            if (typeof CMEModel !== 'undefined') {
                CMEModel.refreshSimulation(this.now, true); // true = Explicit Sim Mode
            }
            
            // Get the current CME State (The Driver)
            const cmeState = (typeof CMEModel !== 'undefined') ? CMEModel.getState() : { currentRecord: null };
            
            // THE BRIDGE: Pass the Real CME Record (Driver) to the Procedural Physics Engine
            if (typeof SWMModel !== 'undefined') {
                SWMModel.updateSimulatedData(this.now, cmeState.currentRecord);
            }
        }

        // Sync Globals for Views (Read-Only access for legacy View logic)
        isSimulationMode = (this.mode === 'SIM');
        simulatedTimeOffset = Math.round(this.offset / 3600000);

        // 2. [IRONCLAD] Update Celestial State (Sun/Moon Physics) with Explicit Location
        const celestialData = SWMModel.updateCelestial(this.now, window.userLocation);
        
        // 3. Reconcile State (Select Live vs Sim Store)
        const viewData = SWMModel.reconcileState(isSimulationMode);
        
        // Inject Celestial Data into the View Snapshot (Dynamic Overlay)
        viewData.celestial = celestialData;

        // 4. CME Bridge (Time Sync & Timezone Preference)
        const cmeState = (typeof CMEModel !== 'undefined') ? CMEModel.getState() : { currentRecord: null };
        
        // Ensure CME View knows the correct time (Live vs Sim)
        cmeState.overrideTime = this.now;
        
        // [FIX] Inject UI Preference for Timezone Display into CME State
        cmeState.isLocalTime = (typeof currentTimezone !== 'undefined' && currentTimezone !== 'UTC');
        
        // [v6.6.0] Use SWMViewUtils for Timezone Label (via global if available)
        cmeState.localZoneName = (typeof SWMViewUtils !== 'undefined') ? SWMViewUtils.getLocalTimezoneLabel() : 'Local';

        // 5. Render Loop (The "V" in MVC)
        const fallback = viewData.latestValid || {}; // Safe access helper

        // [MODIFIED v6.15.1] Explicitly pass userGeomagneticLatitude to satisfy Ironclad Interface
        if (typeof SWMViewTelemetry !== 'undefined') SWMViewTelemetry.renderTacticalHUD(viewData, cmeState.currentRecord, userGeomagneticLatitude);
        if (typeof SWMViewTelemetry !== 'undefined') SWMViewTelemetry.renderKpCard(viewData.kpIndex, viewData.kpAllData, isSimulationMode ? 'test' : 'live', this.now, viewData.tacticalPeak);
        
        // UPDATED CALLS: Injecting status argument ('test'/'live') for Border Logic and Fallback Data
        if (typeof SWMViewTelemetry !== 'undefined') SWMViewTelemetry.renderBzCard(viewData.bz, viewData.bzHistory, isSimulationMode ? 'test' : 'live', this.now, viewData.bzTrendText, fallback.bz);
        if (typeof SWMViewTelemetry !== 'undefined') SWMViewTelemetry.renderBtCard(viewData.bt, viewData.btHistory, isSimulationMode ? 'test' : 'live', this.now, viewData.btTrendText, fallback.bt);
        if (typeof SWMViewTelemetry !== 'undefined') SWMViewTelemetry.renderDensityCard(viewData.windDensity, viewData.densityHistory, isSimulationMode ? 'test' : 'live', this.now, viewData.densityTrendText, fallback.density);
        if (typeof SWMViewTelemetry !== 'undefined') SWMViewTelemetry.renderSpeedCard(viewData.windSpeed, viewData.speedHistory, isSimulationMode ? 'test' : 'live', this.now, viewData.speedTrendText, fallback.speed);
        
        // [NEW] Temperature Card Wiring (v5.5.0)
        if (typeof SWMViewTelemetry !== 'undefined') SWMViewTelemetry.renderTempCard(viewData.windTemp, viewData.tempHistory, isSimulationMode ? 'test' : 'live', this.now, viewData.tempTrendText, fallback.temp);

        // UPDATED CALL: Passing viewData.propagationDelay explicitly
        if (typeof SWMViewTelemetry !== 'undefined') SWMViewTelemetry.renderArrivalCard(viewData.predictedArrivalTime, viewData.transitDelayHistory, isSimulationMode ? 'test' : 'live', this.now, viewData.arrivalTrendText, viewData.propagationDelay);
        
        // UPDATED CALLS: Injecting simulated time for visual arc synchronization
        if (typeof SWMViewAstro !== 'undefined') SWMViewAstro.renderSunCard(viewData, isSimulationMode ? 'test' : 'live', this.now);
        if (typeof SWMViewAstro !== 'undefined') SWMViewAstro.renderMoonCard(viewData, isSimulationMode ? 'test' : 'live', this.now);
        
        // [FIXED v6.15.2] Updated to use .render() which accepts full data object AND explicit geographic location
        if (typeof SWMViewScope !== 'undefined') {
            SWMViewScope.render(viewData, window.userLocation);
        }
        
        // [PHYSICS BRIDGE] Pass viewData (containing magnetopauseDist) to Radar View
        if (typeof CMEView !== 'undefined') CMEView.render(cmeState, viewData);

        // [FEATURE A] Weather View Render
        if (typeof SWMWeatherModel !== 'undefined' && typeof SWMViewWeather !== 'undefined') {
            const weatherData = SWMWeatherModel.getState();
            SWMViewWeather.renderWeatherCard(weatherData);
        }

        // [FIX v6.10.0] Consolidated Solar View Render Call
        if (typeof SWMViewTelemetry !== 'undefined' && typeof SWMSolarModel !== 'undefined') {
            SWMViewTelemetry.renderSolarCard(SWMSolarModel.getState());
        }

        // 6. Update UI Clocks (Delegated to Chrome View)
        if (typeof SWMViewChrome !== 'undefined') {
            SWMViewChrome.updateClock(this.now);
            SWMViewChrome.updateNavigationUI(cmeState);
        }
    },

    // [Instruction 1] Smart Offset Management with Format Display
    jump: function(hours) {
        this.mode = 'SIM';
        // Handle reset case
        if (hours === 0) {
            this.offset = 0;
        } else {
            // Allows offset to grow/shrink arbitrarily (hours param can be fractional)
            this.offset += (hours * 3600000);
        }
        this.tick(); 
    },
    
    // [Refinement 4] Helper to Sync Sim Time to a specific anchor
    syncSimTime: function(isoTimeString, offsetHours = 0) {
        if (!isoTimeString) return;
        
        const targetTime = new Date(isoTimeString);
        if (isNaN(targetTime.getTime())) return;
        
        // Add offsetHours
        targetTime.setHours(targetTime.getHours() + offsetHours);
        
        const realNow = new Date();
        this.offset = targetTime.getTime() - realNow.getTime();
    },

    goLive: function() {
        this.mode = 'LIVE';
        isSimulationMode = false; 
        this.offset = 0; 
        
        // [IRONCLAD] Explicitly reset CME Model state
        if (typeof CMEModel !== 'undefined') {
            // We pass false to force LIVE mode update immediately
            CMEModel.refreshSimulation(new Date(), false);
        }
        
        if (typeof SWMViewChrome !== 'undefined') {
            SWMViewChrome.updateHeaderUI(false);
        }
        this.tick(); 
    },
    
    getCurrentTime: function() { return this.now; }
};

// [v6.6.0] Chrome Management Logic Removed.
// Delegated to SWMViewChrome.js

// [Instruction 1] Updated Adjust Time to use Helper
function adjustSimTime(hoursDelta) {
    TimeManager.jump(hoursDelta);
    if (typeof SWMViewChrome !== 'undefined') {
        SWMViewChrome.updateOffsetDisplay(TimeManager.offset);
    }
}

function toggleTimezone(tz) {
    currentTimezone = tz;
    safeStorage.set('auroraAppTimezone', tz);
    
    if (typeof SWMViewChrome !== 'undefined') {
        SWMViewChrome.updateTimezoneUI(tz);
        SWMViewChrome.updateDynamicTimes(tz);
    }
    
    // Render loop will catch the rest on next tick
    TimeManager.tick();
}

function calculateGeomagneticLatitude(glat, glon) {
    const toRad = (d) => d * (Math.PI / 180);
    const toDeg = (r) => r * (180 / Math.PI);
    const L = toRad(glat);
    const P = toRad(glon);
    const L0 = toRad(PHYSICS_CONSTANTS.MAG_POLE_LAT); 
    const P0 = toRad(PHYSICS_CONSTANTS.MAG_POLE_LON); 
    const sinMLAT = Math.sin(L) * Math.sin(L0) + Math.cos(L) * Math.cos(L0) * Math.cos(P - P0);
    return toDeg(Math.asin(sinMLAT));
}

// [Refinement 4] Updated Toggle with Time Machine Logic
function toggleSimulationMode() {
    if (TimeManager.mode === 'LIVE') {
        // Switching TO Test Mode
        TimeManager.mode = 'SIM';
        isSimulationMode = true; 
        
        if (typeof CMEModel !== 'undefined') {
             // Jump to Start Time (T-0) based on current record if available
             const newState = CMEModel.getState();
             if (newState.scenarioStartTime) {
                 TimeManager.syncSimTime(newState.scenarioStartTime, 0);
                 if (typeof SWMViewChrome !== 'undefined') {
                     SWMViewChrome.updateOffsetDisplay(TimeManager.offset);
                 }
             } else {
                 TimeManager.jump(0); // Fallback to Now
                 if (typeof SWMViewChrome !== 'undefined') {
                     SWMViewChrome.updateOffsetDisplay(TimeManager.offset);
                 }
             }
        } else {
            TimeManager.jump(0);
            if (typeof SWMViewChrome !== 'undefined') {
                SWMViewChrome.updateOffsetDisplay(TimeManager.offset);
            }
        }
    } else {
        // Switching TO Live Mode
        isSimulationMode = false; 
        TimeManager.goLive();
    }
    
    if (typeof SWMViewChrome !== 'undefined') {
        SWMViewChrome.updateHeaderUI(isSimulationMode);
    }
    TimeManager.tick();
}

function updateLocation() {
    const latInput = document.getElementById('user-latitude-input');
    const lonInput = document.getElementById('user-longitude-input');
    const locNameInput = document.getElementById('user-location-name');
    
    if (!latInput || !lonInput) return;

    const lat = parseFloat(latInput.value);
    const lon = parseFloat(lonInput.value);
    const locName = locNameInput ? locNameInput.value : '';

    if (!isNaN(lat) && lat >= -90 && lat <= 90) { 
        // [IRONCLAD] Global State Update for Views/Legacy
        if (typeof window.userLocation !== 'undefined') {
            window.userLocation.latitude = lat;
        }
        safeStorage.set('userLat', lat); 
    } else { 
        latInput.value = (typeof window.userLocation !== 'undefined') ? window.userLocation.latitude : 0; 
    }

    if (!isNaN(lon) && lon >= -180 && lon <= 180) { 
        // [IRONCLAD] Global State Update for Views/Legacy
        if (typeof window.userLocation !== 'undefined') {
            window.userLocation.longitude = lon;
        }
        safeStorage.set('userLon', lon); 
    } else { 
        lonInput.value = (typeof window.userLocation !== 'undefined') ? window.userLocation.longitude : 0;
    }
    
    if (locName) {
        if (typeof window.userLocation !== 'undefined') window.userLocation.name = locName;
        safeStorage.set('userLocationName', locName);
    }
    
    // [IRONCLAD] Explicitly update Models
    if (typeof SWMModel !== 'undefined') {
        userGeomagneticLatitude = SWMModel.updateLocationData(lat, lon);
    } else {
        userGeomagneticLatitude = calculateGeomagneticLatitude(lat, lon);
    }
    
    // [IRONCLAD] Trigger Weather Model Update explicitly with new location
    if (typeof SWMWeatherModel !== 'undefined') {
        // We pass the new location object explicitly
        SWMWeatherModel.updateData({ latitude: lat, longitude: lon });
    }

    const mlatDisplay = document.getElementById('mlat-display');
    if(mlatDisplay) mlatDisplay.textContent = `Mag. Lat: ${userGeomagneticLatitude.toFixed(1)}°`;
    
    TimeManager.tick();
}

// --- INIT EXPORT ---

window.openSettings = function() {
    const modal = document.getElementById('settings-modal');
    if (!modal) return;

    // Pre-populate inputs from storage (Masked by default due to type="password" in HTML)
    const gInput = document.getElementById('input-gemini-key');
    const nInput = document.getElementById('input-nasa-key');
    const gKey = safeStorage.get('gemini_api_key');
    const nKey = safeStorage.get('nasa_api_key');

    if (gInput && gKey) gInput.value = gKey;
    if (nInput && nKey) nInput.value = nKey;

    // [v5.9.3] Update Manifest on Open
    if (typeof SWMViewChrome !== 'undefined') {
        SWMViewChrome.renderManifest();
    }

    modal.showModal();
};

window.toggleSecret = function(inputId, iconId) {
    const input = document.getElementById(inputId);
    const icon = document.getElementById(iconId);
    if (!input || !icon) return;

    if (input.type === "password") {
        input.type = "text";
        icon.classList.remove("text-gray-400");
        icon.classList.add("text-blue-400"); // Active/Visible state
    } else {
        input.type = "password";
        icon.classList.remove("text-blue-400");
        icon.classList.add("text-gray-400"); // Inactive/Hidden state
    }
};

window.closeSettings = function() { document.getElementById('settings-modal')?.close(); };
window.saveSettings = function() { 
    const gKey = document.getElementById('input-gemini-key').value.trim();
    const nKey = document.getElementById('input-nasa-key').value.trim();
    const modelSelect = document.getElementById('input-gemini-model');
    
    if (modelSelect) {
        CONFIG.GEMINI_MODEL = modelSelect.value;
        safeStorage.set('gemini_model', modelSelect.value);
    }
    if(gKey) { safeStorage.set('gemini_api_key', gKey); SECRETS.GEMINI_API_KEY = gKey; }
    if(nKey) { safeStorage.set('nasa_api_key', nKey); SECRETS.NASA_API_KEY = nKey; }

    document.getElementById('settings-modal')?.close();
    // [POLISH-02] Removed alert
    TimeManager.startFetchers(); 
};

// [v6.15.0] Force Download Helper
async function forceDownload(url, filename) {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error("Network response was not ok");
        
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
    } catch (e) {
        console.warn("Download fetch failed (likely CORS), falling back to tab open.", e);
        window.open(url, '_blank');
    }
}

// [v6.13.0] Dynamic Raw Data Link Update
// [v6.15.0] Added Download Event Listeners
function updateRawDataLinks() {
    // 1. Inject NASA API Key into CME Links
    const apiKey = (typeof SECRETS !== 'undefined' && SECRETS.NASA_API_KEY) ? SECRETS.NASA_API_KEY : 'DEMO_KEY';
    
    const cmeIds = ['link-raw-cme-sim', 'link-raw-cme-raw', 'link-raw-cme-analysis'];
    cmeIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            let href = el.getAttribute('href');
            // Ensure we don't double-append
            if (href && !href.includes('api_key=')) {
                const separator = href.includes('?') ? '&' : '?';
                el.href = href + separator + 'api_key=' + apiKey;
            }
        }
    });

    // 2. Construct Local Weather Link
    const weatherLink = document.getElementById('link-raw-weather');
    if (weatherLink && typeof window.userLocation !== 'undefined') {
        const lat = window.userLocation.latitude;
        const lon = window.userLocation.longitude;
        
        const endpoint = (typeof WEATHER_CONFIG !== 'undefined' && WEATHER_CONFIG.ENDPOINT) 
            ? WEATHER_CONFIG.ENDPOINT 
            : 'https://api.open-meteo.com/v1/forecast';
            
        // [v6.14.0] FIX: Removed invalid moon parameters
        const params = (typeof WEATHER_CONFIG !== 'undefined' && WEATHER_CONFIG.PARAMS_STRING) 
            ? WEATHER_CONFIG.PARAMS_STRING 
            : 'current=temperature_2m,relative_humidity_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&daily=sunrise,sunset,daylight_duration&timezone=auto';

        weatherLink.href = `${endpoint}?latitude=${lat}&longitude=${lon}&${params}`;
    }

    // 3. [v6.15.0] Attach Force Download Handlers
    const downloadMap = {
        'link-raw-kp': 'noaa_kp_index.json',
        'link-raw-wind': 'noaa_solar_wind.json',
        'link-raw-solar': 'noaa_solar_cycle.json',
        'link-raw-cme-sim': 'nasa_cme_simulation.txt', // WSA-Enlil is typically text/stream
        'link-raw-cme-raw': 'nasa_cme_observations.json',
        'link-raw-cme-analysis': 'nasa_cme_analysis.json',
        'link-raw-weather': 'local_weather_forecast.json'
    };

    for (const [id, filename] of Object.entries(downloadMap)) {
        const el = document.getElementById(id);
        if (el) {
            // Remove old listeners to prevent stacking (by cloning)
            const newEl = el.cloneNode(true);
            el.parentNode.replaceChild(newEl, el);
            
            newEl.onclick = (e) => {
                e.preventDefault();
                // Re-read href in case it was updated by injection logic above
                forceDownload(newEl.href, filename);
            };
        }
    }
}

// [v6.3.0] Logic Update: Handles 'diagnostics' tab
// [v6.12.0] Added 'raw' logic
// [v6.13.0] Added link injection trigger
window.switchSettingsTab = function(tabName) {
    // Hide all contents
    const contents = document.querySelectorAll('.settings-tab-content');
    contents.forEach(el => el.classList.add('hidden'));
    
    // Show target content
    const target = document.getElementById('tab-' + tabName);
    if(target) target.classList.remove('hidden');
    
    // Reset all buttons
    const btns = document.querySelectorAll('.settings-tab-btn');
    btns.forEach(btn => {
        btn.classList.remove('border-blue-500', 'text-blue-400', 'bg-gray-800/30');
        btn.classList.add('border-transparent', 'text-gray-400', 'hover:text-gray-200');
    });
    
    // Activate target button
    const activeBtn = document.getElementById('btn-tab-' + tabName);
    if(activeBtn) {
        activeBtn.classList.remove('border-transparent', 'text-gray-400', 'hover:text-gray-200');
        activeBtn.classList.add('border-blue-500', 'text-blue-400', 'bg-gray-800/30');
    }

    // [v6.13.0] Trigger Dynamic Link Update
    if (tabName === 'raw') updateRawDataLinks();

    // Dynamic Footer Logic
    const btnCancel = document.getElementById('btn-settings-cancel');
    const btnSave = document.getElementById('btn-settings-save');
    const btnClose = document.getElementById('btn-settings-close');

    if (btnCancel && btnSave && btnClose) {
        // [MODIFIED v6.12.0] Added 'raw' to Read-Only tabs
        if (tabName === 'manifest' || tabName === 'diagnostics' || tabName === 'raw') {
            // Read-Only View (or Export View)
            btnCancel.classList.add('hidden');
            btnSave.classList.add('hidden');
            btnClose.classList.remove('hidden');
        } else {
            // Edit View
            btnCancel.classList.remove('hidden');
            btnSave.classList.remove('hidden');
            btnClose.classList.add('hidden');
        }
    }
};

function init() {
    TimeManager.init();
}

window.init = init;