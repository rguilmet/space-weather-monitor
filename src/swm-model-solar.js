/**
 * ==========================================================================================
 * MODULE: SWM SOLAR MODEL
 * @file swm-model-solar.js
 * @version v1.0.0
 * @role Data Authority for Solar Cycle Metrics (X-Ray Flux, Sunspots, Radio Flux).
 * @dependencies swm-config.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - IRONCLAD: Independent State Management.
 * - SINGLE RESPONSIBILITY: Focus strictly on Solar Phenomenon (not Solar Wind).
 * - FIXED: GOES 0.1-0.8nm band filter + eclipse guard, latest region date, newest F10.7, stale check [v1.1.0].
 * ==========================================================================================
 */

const SWM_SOLAR_MODEL_VERSION = "v1.1.0";
const SWM_SOLAR_MODEL_BUILD_DT = "2026-12-05T08:00:00-05:00";

console.log("[INIT] swm-model-solar.js " + SWM_SOLAR_MODEL_VERSION + " (" + SWM_SOLAR_MODEL_BUILD_DT + ")");

const SWMSolarModel = (function() {

    // Ensure Config is loaded
    if (typeof API_ENDPOINTS === 'undefined' || typeof CONFIG === 'undefined') {
        console.error("SWM Solar Model: Config not loaded.");
        return null;
    }

    // --- INTERNAL STATE ---
    const state = {
        // X-Ray Flux (GOES Primary)
        xray: {
            currentFlux: 0,
            class: "A0.0", // A, B, C, M, X
            trend: "STEADY",
            timestamp: null,
            history: [] // Last 24h for sparkline
        },
        // Sunspots & Active Regions
        sunspots: {
            count: 0, // Estimated or parsed SSN
            regions: [], // Top active regions
            timestamp: null
        },
        // Radio Flux (F10.7)
        radio: {
            flux: 0,
            timestamp: null
        },
        // Meta
        lastUpdate: null,
        isStale: true
    };

    // [DIAGNOSTICS] Flight Recorder Buffer
    const flightRecorder = {
        rawXray: [],
        rawRegions: [],
        rawRadio: []
    };

    // --- HELPERS ---

    async function _fetchJson(url) {
        try {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`Status ${res.status}`);
            return await res.json();
        } catch (e) {
            console.warn(`SWM Solar Model: Fetch failed for ${url}`, e);
            return null;
        }
    }

    /**
     * Calculates the Flare Class (e.g., M1.5, X2.1) from flux in Watts/m^2.
     */
    function _calculateFlareClass(flux) {
        if (!flux || flux <= 0) return "A0.0";
        
        let letter = "A";
        let num = 0;

        if (flux >= 1e-4) {
            letter = "X";
            num = flux / 1e-4;
        } else if (flux >= 1e-5) {
            letter = "M";
            num = flux / 1e-5;
        } else if (flux >= 1e-6) {
            letter = "C";
            num = flux / 1e-6;
        } else if (flux >= 1e-7) {
            letter = "B";
            num = flux / 1e-7;
        } else {
            letter = "A";
            num = flux / 1e-8; // A-class is really small, just scaling for display
        }

        return `${letter}${num.toFixed(1)}`;
    }

    function _parseUtc(str) {
        if (typeof str !== 'string') return new Date(NaN);
        let s = str.trim();
        if (!s) return new Date(NaN);
        if (s.includes(' ') && !s.includes('T')) s = s.replace(' ', 'T');
        if (!/[zZ]$/.test(s) && !/[+-]\d{2}:?\d{2}$/.test(s)) s += 'Z';
        return new Date(s);
    }

    function _parseXrayData(rawData) {
        if (!rawData || !Array.isArray(rawData) || rawData.length === 0) return;

        // 1. Store Raw for Diagnostics
        flightRecorder.rawXray = rawData;

        // 2. Filter to standard 0.1-0.8nm GOES flare band when energy channel is provided
        const bandFiltered = rawData.some(d => d && d.energy)
            ? rawData.filter(d => d && d.energy === '0.1-0.8nm')
            : rawData;

        // 3. Parse valid positive readings (skipping 0.0 eclipse dropouts) & sort ascending
        const validPoints = bandFiltered
            .map(d => ({
                time: _parseUtc(d.time_tag),
                val: parseFloat(d.flux)
            }))
            .filter(d => !isNaN(d.time.getTime()) && Number.isFinite(d.val) && d.val > 0)
            .sort((a, b) => a.time.getTime() - b.time.getTime());

        if (validPoints.length === 0) return;

        // 4. Extract last ~1440 points (24h @ 1m cadence)
        state.xray.history = validPoints.slice(-1440);

        // 5. Current State (Latest valid reading)
        const latest = state.xray.history[state.xray.history.length - 1];
        if (latest) {
            const flux = latest.val;
            state.xray.currentFlux = flux;
            state.xray.class = _calculateFlareClass(flux);
            state.xray.timestamp = latest.time;

            // 1-hour trend by actual timestamp delta (>= 60 min ago)
            const targetTs = latest.time.getTime() - 3600000;
            let baseline = state.xray.history[0];
            for (let i = state.xray.history.length - 1; i >= 0; i--) {
                if (state.xray.history[i].time.getTime() <= targetTs) {
                    baseline = state.xray.history[i];
                    break;
                }
            }
            const prevFlux = baseline ? baseline.val : flux;

            if (flux > prevFlux * 1.1) state.xray.trend = "RISING";
            else if (flux < prevFlux * 0.9) state.xray.trend = "FALLING";
            else state.xray.trend = "STEADY";
        }
    }

    function _parseRegionData(rawData) {
        if (!rawData || !Array.isArray(rawData) || rawData.length === 0) return;

        // NOAA format: [{ observed_date, region, latitude, longitude, area, number_spots, ... }]
        flightRecorder.rawRegions = rawData;

        // Filter to the latest observed_date snapshot so 30 days of historical rows are not summed
        let latestRows = rawData;
        const dates = rawData
            .map(r => r && r.observed_date)
            .filter(d => typeof d === 'string' && d.length > 0)
            .sort();
        if (dates.length > 0) {
            const latestDate = dates[dates.length - 1];
            latestRows = rawData.filter(r => r && r.observed_date === latestDate);
        }

        // 1. Filter active regions (those with spots)
        const active = latestRows.filter(r => (parseInt(r.number_spots, 10) || 0) > 0);

        // 2. Sort by complexity/area
        active.sort((a, b) => (b.area || 0) - (a.area || 0));

        // 3. Sum spots for latest day
        const totalSpots = active.reduce((acc, r) => acc + (parseInt(r.number_spots, 10) || 0), 0);

        // 4. Update State
        state.sunspots.count = totalSpots;
        state.sunspots.regions = active.slice(0, 5).map(r => ({
            id: r.region || "Unnamed",
            location: r.location || `${r.latitude}${r.longitude}`,
            spots: r.number_spots,
            class: r.mag_class || "Beta",
            area: r.area || 0
        }));

        state.sunspots.timestamp = new Date();
    }

    function _parseRadioData(rawData) {
        if (!rawData || !Array.isArray(rawData) || rawData.length === 0) return;

        // NOAA f107_cm_flux.json is reverse-chronological; select entry with newest timestamp
        flightRecorder.rawRadio = rawData;

        let latest = null;
        let latestTs = -Infinity;
        for (const item of rawData) {
            if (!item || !item.time_tag) continue;
            const dt = _parseUtc(item.time_tag);
            const ts = dt.getTime();
            const flux = parseFloat(item.flux);
            if (!isNaN(ts) && Number.isFinite(flux) && ts > latestTs) {
                latestTs = ts;
                latest = { flux, time: dt };
            }
        }

        if (latest) {
            state.radio.flux = latest.flux;
            state.radio.timestamp = latest.time;
        }
    }

    // --- PUBLIC INTERFACE ---

    function init() {
        console.log("SWM Solar Model: Initialized (orchestrated by Controller).");
    }

    async function updateSolarData() {
        try {
            // [1] Parallel Fetch
            const [xrayData, regionData, radioData] = await Promise.all([
                _fetchJson(API_ENDPOINTS.SOLAR.XRAY_1M),
                _fetchJson(API_ENDPOINTS.SOLAR.REGIONS),
                _fetchJson(API_ENDPOINTS.SOLAR.RADIO_FLUX)
            ]);

            // [2] Parse
            if (xrayData) _parseXrayData(xrayData);
            if (regionData) _parseRegionData(regionData);
            if (radioData) _parseRadioData(radioData);

            // [3] Finalize only if at least one stream succeeded
            if (xrayData || regionData || radioData) {
                state.lastUpdate = new Date();
                state.isStale = false;
                console.log(`SWM Solar Model: Updated. X-Ray: ${state.xray.class}, Regions: ${state.sunspots.regions.length}`);
            } else {
                state.isStale = true;
            }

        } catch (e) {
            console.error("SWM Solar Model: Update Failed", e);
            state.isStale = true;
        }
    }

    function getState() {
        // Return a safe copy
        return JSON.parse(JSON.stringify(state));
    }

    function getDiagnosticData() {
        return {
            xray: flightRecorder.rawXray,
            regions: flightRecorder.rawRegions,
            radio: flightRecorder.rawRadio,
            timestamp: new Date()
        };
    }

    return {
        init,
        updateSolarData,
        getState,
        getDiagnosticData
    };

})();