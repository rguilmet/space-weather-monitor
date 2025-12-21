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
 * ==========================================================================================
 */

const SWM_SOLAR_MODEL_VERSION = "v1.0.0";
const SWM_SOLAR_MODEL_BUILD_DT = "2025-12-16T09:40:00-05:00";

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

    function _parseXrayData(rawData) {
        if (!rawData || !Array.isArray(rawData) || rawData.length === 0) return;

        // NOAA format: [{ time_tag, flux, energy }, ...]
        // 1. Store Raw for Diagnostics
        flightRecorder.rawXray = rawData;

        // 2. Sort by Time (Ascending) to build history
        rawData.sort((a, b) => new Date(a.time_tag) - new Date(b.time_tag));

        // 3. Extract History (Flux values only for sparkline)
        // Taking last ~1440 points (24h) if available
        state.xray.history = rawData.slice(-1440).map(d => ({
            time: new Date(d.time_tag),
            val: parseFloat(d.flux)
        }));

        // 4. Current State (Latest)
        const latest = rawData[rawData.length - 1];
        if (latest) {
            const flux = parseFloat(latest.flux);
            state.xray.currentFlux = flux;
            state.xray.class = _calculateFlareClass(flux);
            state.xray.timestamp = new Date(latest.time_tag);

            // Simple Trend (Current vs 1h ago)
            const oneHourAgoIdx = Math.max(0, rawData.length - 60);
            const prevFlux = parseFloat(rawData[oneHourAgoIdx].flux);
            
            if (flux > prevFlux * 1.1) state.xray.trend = "RISING";
            else if (flux < prevFlux * 0.9) state.xray.trend = "FALLING";
            else state.xray.trend = "STEADY";
        }
    }

    function _parseRegionData(rawData) {
        if (!rawData || !Array.isArray(rawData)) return;

        // NOAA format: [{ region, latitude, longitude, area, number_spots, ... }]
        flightRecorder.rawRegions = rawData;

        // 1. Filter active regions (those with spots)
        const active = rawData.filter(r => r.number_spots > 0);

        // 2. Sort by complexity/area (Area is a good proxy for threat)
        active.sort((a, b) => b.area - a.area);

        // 3. Estimate Total Spots (Simple Sum, not official SSN formula but good for tactical)
        const totalSpots = active.reduce((acc, r) => acc + parseInt(r.number_spots || 0), 0);

        // 4. Update State
        state.sunspots.count = totalSpots;
        state.sunspots.regions = active.slice(0, 5).map(r => ({
            id: r.region || "Unnamed",
            location: `${r.latitude}${r.longitude}`, // e.g. N12E34
            spots: r.number_spots,
            class: r.mag_class || "Beta", // Magnetic classification if available
            area: r.area
        }));
        
        // Timestamp is usually implicit in the daily file, use Now
        state.sunspots.timestamp = new Date();
    }

    function _parseRadioData(rawData) {
        if (!rawData || !Array.isArray(rawData) || rawData.length === 0) return;
        
        // NOAA format: [{ time_tag, flux, ... }]
        flightRecorder.rawRadio = rawData;

        const latest = rawData[rawData.length - 1];
        if (latest) {
            state.radio.flux = parseFloat(latest.flux);
            state.radio.timestamp = new Date(latest.time_tag);
        }
    }

    // --- PUBLIC INTERFACE ---

    function init() {
        console.log("SWM Solar Model: Initializing...");
        // Initial Fetch
        updateSolarData();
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

            // [3] Finalize
            state.lastUpdate = new Date();
            state.isStale = false;
            
            console.log(`SWM Solar Model: Updated. X-Ray: ${state.xray.class}, Regions: ${state.sunspots.regions.length}`);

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