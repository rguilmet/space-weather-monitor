/**
 * ==========================================================================================
 * MODULE: SWM TACTICAL MODEL
 * @file swm-model.js
 * @version v5.16.1
 * @role Data Authority. Fetches NOAA & Celestial Data. Performs Simulation Math (Physics Engine).
 * @dependencies swm-config.js, suncalc.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - NO DOM ACCESS: Pure logic only. No document.getElementById().
 * - EXPORTS: Exposes `activeViewData`, `init`, and update methods to the Controller.
 * - MODIFIED: Added Diagnostic Data Buffers (Flight Recorder) [v5.14.0].
 * - MODIFIED: Restored Full Fidelity & Added Aurora Reach Physics [v5.16.1].
 * - FIXED: NOAA Kp object-array schema, ISO-8601 UTC wind timestamps, NaN pressure guard [v5.17.0].
 * ==========================================================================================
 */

const SWM_MODEL_VERSION = "v5.17.0";
const SWM_MODEL_BUILD_DT = "2026-12-05T08:00:00-05:00";

console.log("[INIT] swm-model.js " + SWM_MODEL_VERSION + " (" + SWM_MODEL_BUILD_DT + ")");

const SWMModel = (function() {
    // Ensure Config is loaded
    if (typeof INITIAL_DATA_STATE === 'undefined') {
        console.error("SWM Model: Config not loaded.");
        return null;
    }

    // --- STATE CONTAINERS ---
    var LIVE_DATA_STORE = JSON.parse(JSON.stringify(INITIAL_DATA_STATE));
    var SIM_DATA_STORE = JSON.parse(JSON.stringify(INITIAL_DATA_STATE));
    var activeViewData = JSON.parse(JSON.stringify(INITIAL_DATA_STATE));

    // Initialize latestValid container dynamically (since absent in Config)
    LIVE_DATA_STORE.latestValid = {};
    SIM_DATA_STORE.latestValid = {}; 

    // [DIAGNOSTICS] Initialize Debug Buffers
    LIVE_DATA_STORE.debugBuffer = { solarWind: [], kp: [] };

    // Physics Engine State
    var SIM_SCENARIO_TAPE = [];
    var currentScenarioID = null;
    
    // Simulation Loop Gate
    var lastSimLoopMinute = -1;

    // --- HELPERS: CALCULATORS ---
    
    /**
     * Calculates the corrected Geomagnetic Latitude based on the Dipole Model.
     * Uses fixed constants for the magnetic north pole position from PHYSICS_CONSTANTS.
     * Formula derived from IGRF 13 coefficients for a centered dipole approximation.
     * @param {number} lat - User's geographic latitude (degrees).
     * @param {number} lon - User's geographic longitude (degrees).
     * @returns {number} Geomagnetic Latitude (degrees).
     */
    function calculateGeomagneticLatitude(lat, lon) {
        if (!PHYSICS_CONSTANTS || typeof PHYSICS_CONSTANTS.MAG_POLE_LAT === 'undefined') {
             console.warn("SWM Model: Magnetic pole constants missing. Defaulting to geographic latitude.");
             return lat;
        }

        const MLAT = PHYSICS_CONSTANTS.MAG_POLE_LAT * (Math.PI / 180); // Magnetic Pole Latitude (radians)
        const MLON = PHYSICS_CONSTANTS.MAG_POLE_LON * (Math.PI / 180); // Magnetic Pole Longitude (radians)
        const GLAT = lat * (Math.PI / 180); // Geographic Latitude (radians)
        const GLON = lon * (Math.PI / 180); // Geographic Longitude (radians)
        
        // Geomagnetic Latitude formula
        const M_LAT_RAD = Math.asin(
            Math.sin(GLAT) * Math.sin(MLAT) +
            Math.cos(GLAT) * Math.cos(MLAT) * Math.cos(GLON - MLON)
        );

        return M_LAT_RAD * (180 / Math.PI); // Convert back to degrees
    }


    function calculateTacticalTrend(current, future, metricKey) {
        const diff = future - current;
        const config = (typeof VISUAL_LANGUAGE_CONFIG !== 'undefined') ? VISUAL_LANGUAGE_CONFIG[metricKey] : null;
        if (!config || !config.trendVocabulary) return "STEADY";

        const vocab = config.trendVocabulary;
        let threshold = 0.5;

        if (metricKey === "Solar Wind Speed" || metricKey.includes("Speed")) threshold = 10.0;
        else if (metricKey === "Solar Wind Density") threshold = 2.0;
        else if (metricKey === "Solar Wind Temperature") threshold = 5000.0;
        else if (metricKey === "Bz (IMF)" || metricKey === "Bt (Total IMF)") threshold = 1.0;
        else if (metricKey === "Predicted Arrival Time") threshold = 1.0;

        if (diff > threshold) return vocab.rising;
        if (diff < -threshold) return vocab.falling;
        return vocab.steady;
    }

    function calculateNightlyPeak(forecastArray, currentKp, currentTime) {
        if (!forecastArray || forecastArray.length === 0) return null;
        
        const now = currentTime || new Date();
        const dawn = new Date(now.getTime() + 12 * 3600000); 
        
        const windowData = forecastArray.filter(d => {
            const t = new Date(d.time);
            return t >= now && t <= dawn;
        });
        
        if (windowData.length === 0) return null;
        
        const maxEntry = windowData.reduce((prev, current) => (prev.kp > current.kp) ? prev : current);
        
        let label = "STEADY";
        if (maxEntry.kp > (currentKp + 0.6)) label = "BUILDING";
        else if (maxEntry.kp < (currentKp - 0.6)) label = "SUBSIDING";
        else label = "PEAKING";
        
        return {
            maxKp: maxEntry.kp,
            time: maxEntry.time,
            label: label
        };
    }

    function formatTimeUTC(date) {
        if (!date || isNaN(date)) return "N/A";
        return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false }) + " UTC";
    }

    function formatTimeLocal(date) {
        if (!date || isNaN(date)) return "N/A";
        return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    }

    function calculateDynamicPressure(density, speed) {
        const d = Math.max(0.1, parseFloat(density) || 0.1);
        const v = Math.max(0, parseFloat(speed) || 0);
        return 1.6726 * Math.pow(10, -6) * d * Math.pow(v, 2);
    }

    function calculateMagnetopauseDistance(bz, pdyn) {
        const safePdyn = Math.max(0.01, pdyn);
        const safeBz = parseFloat(bz) || 0;
        const termA = 10.22 + 1.29 * Math.tanh(0.184 * (safeBz + 8.14));
        const termB = Math.pow(safePdyn, -1 / 6.6);
        return termA * termB;
    }

    /**
     * Parses NOAA UTC timestamp strings safely (both legacy "YYYY-MM-DD HH:MM:SS"
     * and ISO-8601 "YYYY-MM-DDTHH:MM:SSZ").
     */
    function parseUtcTimestamp(raw) {
        if (raw instanceof Date) return raw;
        if (typeof raw !== 'string') return new Date(NaN);
        let str = raw.trim();
        if (!str) return new Date(NaN);
        if (str.includes(' ') && !str.includes('T')) {
            str = str.replace(' ', 'T');
        }
        if (!/[zZ]$/.test(str) && !/[+-]\d{2}:?\d{2}$/.test(str)) {
            str += 'Z';
        }
        return new Date(str);
    }

    // [NEW] Helper for Data Continuity
    function _findLastValid(rows, valIdx, timeIdx) {
        // Iterate backwards from the end of the array
        for (let i = rows.length - 1; i >= 0; i--) {
            const val = parseFloat(rows[i][valIdx]);
            if (!isNaN(val)) {
                return { 
                    val: val, 
                    time: parseUtcTimestamp(rows[i][timeIdx])
                };
            }
        }
        return null; // No valid data found in buffer
    }

    // --- LIVE DATA FETCHERS ---

    async function updateKpStream() {
        try {
            const res = await fetch(API_ENDPOINTS.NOAA_KP);
            if (!res.ok) throw new Error(`Kp API failed: ${res.status}`);
            const data = await res.json();

            if (!Array.isArray(data) || data.length === 0) {
                throw new Error("Kp API returned empty payload");
            }

            let allData = [];
            if (Array.isArray(data[0])) {
                // Legacy NOAA array-of-arrays format (header row + data rows)
                const header = data[0].map(h => String(h).trim().toLowerCase());
                const kpIdx = header.indexOf('kp');
                const timeIdx = header.indexOf('time_tag');
                const obsIdx = header.indexOf('observed');

                allData = data.slice(1).map(row => ({
                    time: parseUtcTimestamp(row[timeIdx]),
                    kp: parseFloat(row[kpIdx]) || 0,
                    observed: (obsIdx !== -1 && row[obsIdx]) ? row[obsIdx] : 'observed'
                }));
            } else if (typeof data[0] === 'object' && data[0] !== null) {
                // Current NOAA object-array format ([{ time_tag, kp, observed, noaa_scale }, ...])
                allData = data.map(row => ({
                    time: parseUtcTimestamp(row.time_tag),
                    kp: parseFloat(row.kp) || 0,
                    observed: row.observed || 'observed'
                }));
            }

            allData = allData
                .filter(d => d.time instanceof Date && !isNaN(d.time.getTime()))
                .sort((a, b) => a.time.getTime() - b.time.getTime());

            if (allData.length === 0) {
                throw new Error("Kp API parsed zero valid records");
            }

            // [DIAGNOSTICS] Store Full Buffer
            LIVE_DATA_STORE.debugBuffer.kp = allData;

            const now = new Date(); 
            const history = allData.filter(d => d.time <= now);
            const forecast = allData.filter(d => d.time > now);
            let currentObj = history.length > 0 ? history[history.length-1] : allData[0];

            LIVE_DATA_STORE.kpForecast = forecast;
            LIVE_DATA_STORE.kpAllData = allData;
            LIVE_DATA_STORE.kpIndex = currentObj.kp;
            
            LIVE_DATA_STORE.tacticalPeak = calculateNightlyPeak(forecast, currentObj.kp, now);
            if (LIVE_DATA_STORE.tacticalPeak) {
                LIVE_DATA_STORE.forecastPeakKp = LIVE_DATA_STORE.tacticalPeak.maxKp;
            }
            return true;
        } catch (e) {
            console.error("SWM Model: Kp Fetch Failed", e);
            return false;
        }
    }

    async function updateSolarWindStream() {
        try {
            const res = await fetch(API_ENDPOINTS.NOAA_WIND);
            if (!res.ok) throw new Error(`Wind API failed: ${res.status}`);
            const data = await res.json();

            if (!Array.isArray(data) || data.length < 2 || !Array.isArray(data[0])) {
                throw new Error("Wind API returned invalid payload");
            }
            
            const h = data[0].map(s=>String(s).trim().toLowerCase());
            const sIdx = h.indexOf("speed");
            const bzIdx = h.indexOf("bz");
            const btIdx = h.indexOf("bt");
            const dIdx = h.indexOf("density");
            const tIdx = h.indexOf("temperature");
            const timeIdx = h.indexOf("time_tag");
            
            const rows = data.slice(1);
            if (rows.length === 0) throw new Error("Wind API returned zero data rows");

            // [DIAGNOSTICS] Store Full Buffer (Raw Objects)
            LIVE_DATA_STORE.debugBuffer.solarWind = rows.map(r => ({
                time_tag: r[timeIdx],
                speed: parseFloat(r[sIdx]),
                density: parseFloat(r[dIdx]),
                bz: parseFloat(r[bzIdx]),
                bt: parseFloat(r[btIdx]),
                temp: parseFloat(r[tIdx])
            }));

            const lastValidRow = rows[rows.length-1];

            // [NEW] Determine Last Known Good Values (Backtracking)
            const validSpeed = _findLastValid(rows, sIdx, timeIdx);
            const validDensity = _findLastValid(rows, dIdx, timeIdx);
            const validBz = _findLastValid(rows, bzIdx, timeIdx);
            const validBt = _findLastValid(rows, btIdx, timeIdx);
            const validTemp = _findLastValid(rows, tIdx, timeIdx);

            // Store in container for View Fallback logic
            LIVE_DATA_STORE.latestValid = {
                speed: validSpeed,
                density: validDensity,
                bz: validBz,
                bt: validBt,
                temp: validTemp
            };

            const sHist = [], bzHist = [], btHist = [], dHist = [], tHist = [];
            // FIXED: Look back 1440 records (24h) instead of 300
            const startIdx = Math.max(0, rows.length - 1440);
            
            for(let i=startIdx; i<rows.length; i++) {
                const r = rows[i];
                const s = parseFloat(r[sIdx]), bz = parseFloat(r[bzIdx]), bt = parseFloat(r[btIdx]), d = parseFloat(r[dIdx]), temp = parseFloat(r[tIdx]);
                if(!isNaN(s)) sHist.push(s);
                if(!isNaN(bz)) bzHist.push(bz);
                if(!isNaN(bt)) btHist.push(bt);
                if(!isNaN(d)) dHist.push(d);
                if(!isNaN(temp)) tHist.push(temp);
            }

            const currentSpeed = parseFloat(lastValidRow[sIdx]);
            const currentDensity = parseFloat(lastValidRow[dIdx]);
            const currentBz = parseFloat(lastValidRow[bzIdx]);
            const currentBt = parseFloat(lastValidRow[btIdx]);
            const currentTemp = parseFloat(lastValidRow[tIdx]);
            
            // Safe Speed for propagation ONLY (using fallback logic if current is NaN)
            // Note: We use validSpeed for calculations if current is dead, but we store the raw current in state
            const calcSpeed = (!isNaN(currentSpeed)) ? currentSpeed : (validSpeed ? validSpeed.val : 400);
            const safeCurrentSpeed = (calcSpeed > 10 && calcSpeed < 2000) ? calcSpeed : 400;
            
            const avgHistorySpeed = sHist.slice(-60).reduce((a,b)=>a+b,0) / (sHist.slice(-60).length || 1);
            
            // [MODIFIED] Aligned Key to 'Solar Wind Speed'
            const speedTrend = calculateTacticalTrend(avgHistorySpeed, safeCurrentSpeed, 'Solar Wind Speed');
            const densityTrend = calculateTacticalTrend(dHist.slice(-10)[0] || 0, currentDensity, 'Solar Wind Density');
            const bzTrend = calculateTacticalTrend(bzHist.slice(-10)[0] || 0, currentBz, 'Bz (IMF)');
            const btTrend = calculateTacticalTrend(btHist.slice(-10)[0] || 0, currentBt, 'Bt (Total IMF)');
            const tempTrend = calculateTacticalTrend(tHist.slice(-10)[0] || 0, currentTemp, 'Solar Wind Temperature');

            const calcDensity = (!isNaN(currentDensity)) ? currentDensity : (validDensity ? validDensity.val : 5.0);
            const calcBz = (!isNaN(currentBz)) ? currentBz : (validBz ? validBz.val : 0.0);
            const pdyn = calculateDynamicPressure(calcDensity, safeCurrentSpeed);
            const magnetopauseDist = calculateMagnetopauseDistance(calcBz, pdyn);

            // [CRITICAL] Source of Truth: These variables reflect the EXACT current row (even if NaN)
            LIVE_DATA_STORE.bz = currentBz;
            LIVE_DATA_STORE.windSpeed = currentSpeed;
            LIVE_DATA_STORE.windDensity = currentDensity;
            LIVE_DATA_STORE.bt = currentBt;
            LIVE_DATA_STORE.windTemp = currentTemp;
            
            LIVE_DATA_STORE.solarTimestamp = parseUtcTimestamp(lastValidRow[timeIdx]);
            LIVE_DATA_STORE.pdyn = pdyn;
            LIVE_DATA_STORE.magnetopauseDist = magnetopauseDist;
            
            LIVE_DATA_STORE.speedTrendText = speedTrend;
            LIVE_DATA_STORE.densityTrendText = densityTrend;
            LIVE_DATA_STORE.bzTrendText = bzTrend;
            LIVE_DATA_STORE.btTrendText = btTrend;
            LIVE_DATA_STORE.tempTrendText = tempTrend;
            
            // Propagation Calculation (Magnetopause Impact)
            const shieldOffsetKm = magnetopauseDist * PHYSICS_CONSTANTS.EARTH_RADIUS_KM; 
            const effectiveDistance = PHYSICS_CONSTANTS.L1_DISTANCE_KM - shieldOffsetKm; 
            const delay = effectiveDistance / safeCurrentSpeed / 60; // Minutes
            
            const now = new Date();
            const arrivalTime = new Date(now.getTime() + delay * 60 * 1000);
            
            LIVE_DATA_STORE.propagationDelay = delay;
            LIVE_DATA_STORE.predictedArrivalTime = { utc: formatTimeUTC(arrivalTime), local: formatTimeLocal(arrivalTime), obj: arrivalTime };
            const prevDelay = PHYSICS_CONSTANTS.L1_DISTANCE_KM / ((avgHistorySpeed > 10) ? avgHistorySpeed : 400) / 60; 
            LIVE_DATA_STORE.arrivalTrendText = calculateTacticalTrend(prevDelay, delay, 'Predicted Arrival Time');
            
            LIVE_DATA_STORE.speedHistory = sHist;
            LIVE_DATA_STORE.bzHistory = bzHist;
            LIVE_DATA_STORE.btHistory = btHist;
            LIVE_DATA_STORE.densityHistory = dHist;
            LIVE_DATA_STORE.tempHistory = tHist;
            LIVE_DATA_STORE.transitDelayHistory = sHist.map(s => PHYSICS_CONSTANTS.L1_DISTANCE_KM / ((s > 10 && s < 2000) ? s : 400) / 60); 

            return true;
        } catch (e) {
            console.error("SWM Model: Wind Fetch Failed", e);
            return false;
        }
    }

    // --- CELESTIAL PHYSICS ENGINE ---

    function updateCelestial(targetDate, location) {
        // [IRONCLAD CHECK] Ensure location is valid
        if (!location || typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
            return { isNight: false, moonPhase: 0, moonIllumination: 0, error: "Invalid Location" };
        }

        if (typeof SunCalc === 'undefined') {
            return { isNight: false, moonPhase: 0, moonIllumination: 0 };
        }

        const sunPos = SunCalc.getPosition(targetDate, location.latitude, location.longitude);
        const sunAltDeg = sunPos.altitude * (180 / Math.PI);
        const isNight = sunAltDeg < CELESTIAL_CONFIG.TWILIGHT_ANGLE;
        
        const moonInfo = SunCalc.getMoonIllumination(targetDate);
        const moonPos = SunCalc.getMoonPosition(targetDate, location.latitude, location.longitude);
        const moonAltDeg = moonPos.altitude * (180 / Math.PI);

        let sunTimes = SunCalc.getTimes(targetDate, location.latitude, location.longitude);
        let moonTimes = SunCalc.getMoonTimes(targetDate, location.latitude, location.longitude);

        if (sunAltDeg > 0) {
            if (!sunTimes.sunrise || isNaN(sunTimes.sunrise) || targetDate < sunTimes.sunrise) {
                const yesterday = new Date(targetDate);
                yesterday.setDate(targetDate.getDate() - 1);
                sunTimes = SunCalc.getTimes(yesterday, location.latitude, location.longitude);
            }
        }

        if (moonAltDeg > 0) {
            if (!moonTimes.rise || isNaN(moonTimes.rise) || targetDate < moonTimes.rise) {
                const yesterday = new Date(targetDate);
                yesterday.setDate(targetDate.getDate() - 1);
                moonTimes = SunCalc.getMoonTimes(yesterday, location.latitude, location.longitude);
            }
        }

        const celestialData = {
            isNight: isNight,
            sunAltitude: sunAltDeg,
            sunAzimuth: sunPos.azimuth * (180 / Math.PI),
            moonAltitude: moonAltDeg,
            moonAzimuth: moonPos.azimuth * (180 / Math.PI),
            moonPhase: moonInfo.phase,
            moonIllumination: moonInfo.fraction,
            moonPhaseName: _getMoonPhaseName(moonInfo.phase),
            moonPhaseIcon: _getMoonPhaseIcon(moonInfo.phase, location.latitude),
            times: {
                sunrise: sunTimes.sunrise,
                sunset: sunTimes.sunset,
                dawn: sunTimes.nauticalDawn,
                dusk: sunTimes.nauticalDusk,
                moonrise: moonTimes.rise,
                moonset: moonTimes.set
            }
        };
        return celestialData;
    }

    function _getMoonPhaseName(phase) {
        if (phase < 0.03 || phase > 0.97) return "New Moon";
        if (phase < 0.25) return "Waxing Crescent";
        if (phase < 0.28) return "First Quarter";
        if (phase < 0.50) return "Waxing Gibbous";
        if (phase < 0.53) return "Full Moon";
        if (phase < 0.75) return "Waning Gibbous";
        if (phase < 0.78) return "Last Quarter";
        return "Waning Crescent";
    }

    function _getMoonPhaseIcon(phase, lat) {
        const isNorth = lat >= 0;
        if (phase < 0.03 || phase > 0.97) return '🌑';
        if (phase < 0.25) return isNorth ? '🌒' : '🌘';
        if (phase < 0.28) return isNorth ? '🌓' : '🌗';
        if (phase < 0.50) return isNorth ? '🌔' : '🌖';
        if (phase < 0.53) return '🌕';
        if (phase < 0.75) return isNorth ? '🌖' : '🌔';
        if (phase < 0.78) return isNorth ? '🌗' : '🌓';
        return isNorth ? '🌘' : '🌒';
    }

    // --- INVERSE PHYSICS ENGINE (v5.12.0) ---

    function _randomNormal(mean, sigma) {
        let u = 0, v = 0;
        while(u === 0) u = Math.random(); 
        while(v === 0) v = Math.random();
        const z = Math.sqrt( -2.0 * Math.log( u ) ) * Math.cos( 2.0 * Math.PI * v );
        return mean + (z * sigma);
    }

    function _getStochasticValue(paramKey) {
        // Fallback to safe defaults if Model not loaded
        if (typeof SOLAR_WIND_BACKGROUND_MODEL === 'undefined') return 0;

        const p = SOLAR_WIND_BACKGROUND_MODEL.parameters[paramKey];
        if (!p) return 0;
        
        // Calculate approximate Sigma from the 1-sigma range provided
        const sigmaLower = p.mean - p.typical_range_1sigma_min;
        const sigmaUpper = p.typical_range_1sigma_max - p.mean;
        const sigma = (sigmaLower + sigmaUpper) / 2;
        
        let val = _randomNormal(p.mean, sigma);
        
        // Clamp values
        return Math.max(p.min_non_storm, Math.min(p.max_non_storm, val));
    }

    /**
     * Calculates the physics state for a given timestamp.
     * @param {number} timestamp - The current simulation time (ms).
     * @param {Object} driverCME - The CME record from CMEModel.
     * @param {Object} previousState - The previous frame's data (for smoothing).
     * @returns {Object} The calculated physics state { speed, density, bz, bt, kp, temp }.
     */
    function _calculateInversePhysics(timestamp, driverCME, previousState) {
        // 1. Determine Driver Params
        let impactType = 'MISS';
        let peakSpeed = 400;
        let maxKp = 2;
        let arrivalTimeMs = 0;
        let durationMs = 24 * 3600000; // Default 24h

        if (driverCME && driverCME.arrivalTime) {
            impactType = driverCME.impactType || 'MISS';
            peakSpeed = driverCME.speed || 400;
            // Map forecast Kp
            if (driverCME.forecast) {
                maxKp = driverCME.forecast.kpMax || driverCME.forecast.kpMin || 2;
            }
            arrivalTimeMs = new Date(driverCME.arrivalTime).getTime();
            // Estimate duration or use completionTime
            if (driverCME.completionTime) {
                durationMs = new Date(driverCME.completionTime).getTime() - arrivalTimeMs;
            }
        }

        // 2. Calculate Temporal Deltas
        let hoursFromShock = -999;
        let hoursFromEnd = 999;

        if (arrivalTimeMs > 0) {
            hoursFromShock = (timestamp - arrivalTimeMs) / (3600 * 1000);
            hoursFromEnd = (timestamp - (arrivalTimeMs + durationMs)) / (3600 * 1000);
        }

        // 3. Determine Mode (Background vs Event)
        // Background if: No valid driver OR Before Shock Buffer (-1h) OR After Event End
        const isHit = impactType !== 'MISS';
        const isBackground = !isHit || (hoursFromShock < -1) || (hoursFromEnd > 0);
        
        const intensity = (impactType === 'DIRECT' || impactType.includes('DIRECT')) ? 1.0 : 0.6;

        let speed, density, bz, bt, kp, temp;

        if (isBackground) {
            // BACKGROUND MODE (Stochastic + Low Pass Filter)
            const rawSpeed = _getStochasticValue('speed');
            const rawDensity = _getStochasticValue('density');
            const rawBt = _getStochasticValue('bt');
            const rawBz = _getStochasticValue('bz');
            const rawKp = _getStochasticValue('kp_index');
            const rawTemp = _getStochasticValue('temperature');

            if (previousState) {
                const alpha = 0.2; // Low Pass Filter Factor
                speed = (alpha * rawSpeed) + ((1 - alpha) * previousState.speed);
                density = (alpha * rawDensity) + ((1 - alpha) * previousState.density);
                bt = (alpha * rawBt) + ((1 - alpha) * previousState.bt);
                bz = (alpha * rawBz) + ((1 - alpha) * previousState.bz);
                kp = (alpha * rawKp) + ((1 - alpha) * previousState.kp);
                temp = (alpha * rawTemp) + ((1 - alpha) * previousState.temp);
            } else {
                // No history, use raw
                speed = rawSpeed; density = rawDensity; bt = rawBt; bz = rawBz; kp = rawKp; temp = rawTemp;
            }

        } else {
            // EVENT MODE (Deterministic Physics Curves + Noise)
            const stormProgress = Math.max(0, hoursFromShock);
            
            // SPEED
            const speedJump = (peakSpeed - 350) * intensity;
            if (hoursFromShock < 0) {
                // Ramp up in the hour before shock
                speed = 350 + speedJump * (1 + hoursFromShock); 
            } else {
                // Exponential decay after shock
                const decay = Math.exp(-stormProgress / 12); 
                speed = 350 + (speedJump * decay) + (Math.random() * 20);
            }

            // DENSITY
            if (hoursFromShock > -0.5 && hoursFromShock < 2) {
                // Compression Region
                density = 15 + (Math.random() * 10) + (20 * intensity);
            } else if (hoursFromShock >= 2 && hoursFromShock < 10) {
                density = 3 + Math.random();
            } else {
                density = 5 + Math.random(); 
            }

            // BZ (Magnetic Cloud)
            if (hoursFromShock > 1 && hoursFromShock < 15) {
                const phase = (hoursFromShock - 1) / 14; 
                // Dip depends on maxKp prediction
                const bzDip = -1 * maxKp * 3 * intensity; 
                bz = bzDip * Math.sin(phase * Math.PI) + (Math.random() * 4 - 2);
            } else {
                bz = (Math.random() - 0.5) * 5;
            }

            // BT
            bt = Math.abs(bz) + 5 + Math.random() * 2;

            // KP - Physics Driver Model
            let calculatedKp = 1;
            if (bz < -5) calculatedKp += 2.5;
            if (bz < -10) calculatedKp += 2.5;
            if (bz < -20) calculatedKp += 3.0;
            if (speed > 500) calculatedKp += 0.5;
            if (speed > 700) calculatedKp += 0.5;
            
            // Noise
            let noise = (Math.random() - 0.5) * 0.5;
            kp = Math.min(9.5, Math.max(0, calculatedKp + noise));

            // Temp (Correlation with Speed)
            temp = (speed / 400) * 100000;
        }

        // Safety Clamps
        density = Math.max(0.1, density);
        speed = Math.max(250, speed);
        kp = Math.max(0, kp);

        return { speed, density, bz, bt, kp, temp };
    }

    // --- SCENARIO TAPE GENERATOR (v5.12.0) ---

    function _generateScenarioTape(driverCME) {
        // Reset Tape
        SIM_SCENARIO_TAPE = [];
        
        if (!driverCME || !driverCME.startTime) {
            console.warn("SWM Model: Cannot generate tape. Invalid CME record.");
            return;
        }

        // [MODIFIED] Align tape to 3-hour Kp Epochs to ensure Forecast Bar stability
        const BIN_SIZE = 3 * 3600000;
        
        // 1. Raw Start: 24h before event
        const rawStart = new Date(driverCME.startTime).getTime() - (24 * 3600000);
        // 2. Aligned Start: Floor to previous 3h epoch (guarantees >= 24h buffer)
        const alignedStart = Math.floor(rawStart / BIN_SIZE) * BIN_SIZE;
        
        // 3. Raw End: Arrival + 72h (Forecast Window)
        const arrivalMs = (driverCME.arrivalTime) ? new Date(driverCME.arrivalTime).getTime() : alignedStart + (96 * 3600000);
        const rawEnd = arrivalMs + (72 * 3600000);
        // 4. Aligned End: Ceil to next 3h epoch (guarantees full forecast coverage)
        const alignedEnd = Math.ceil(rawEnd / BIN_SIZE) * BIN_SIZE;

        console.log(`SWM Model: Generating Scenario Tape from ${new Date(alignedStart).toISOString()} to ${new Date(alignedEnd).toISOString()}`);

        let currentState = null; // Filter state for smoothing

        // Resolution: 1 minute
        for (let t = alignedStart; t <= alignedEnd; t += 60000) {
            const physics = _calculateInversePhysics(t, driverCME, currentState);
            
            SIM_SCENARIO_TAPE.push({
                timestamp: t,
                data: physics
            });
            
            currentState = physics; // Carry over for Low Pass Filter
        }
        
        currentScenarioID = driverCME.activityID;
        console.log(`SWM Model: Tape Generation Complete. Frames: ${SIM_SCENARIO_TAPE.length}`);
    }

    /**
     * Main Simulation Update Loop (Sliding Window Reader)
     * @param {Date} simTime - The current simulated "Now".
     * @param {Object} driverCME - The Real CME record driving physics.
     */
    function updateSimulatedData(simTime, driverCME) {
        const tNow = simTime.getTime();
        
        // [OPTIMIZATION GATE] v5.12.0
        // Only re-calculate physics if:
        // 1. The minute has changed (SimClock is 1-minute discrete steps for data).
        // 2. OR The Scenario has changed (Force regeneration).
        const simMinute = Math.floor(tNow / 60000);
        
        if (!driverCME) return; // Guard clause

        if (simMinute === lastSimLoopMinute && driverCME.activityID === currentScenarioID) {
            // Skip redundant processing within the same minute
            return;
        }
        lastSimLoopMinute = simMinute;

        // 1. Check if we need to generate/regenerate the tape
        if (driverCME.activityID !== currentScenarioID || SIM_SCENARIO_TAPE.length === 0) {
            _generateScenarioTape(driverCME);
        }

        let cur = null;
        let tapeIndex = -1;

        // 2. Locate "Now" on the Tape
        if (SIM_SCENARIO_TAPE.length > 0) {
            const startMs = SIM_SCENARIO_TAPE[0].timestamp; // Use aligned start time
            // Floor division for 1-minute Sample & Hold
            tapeIndex = Math.floor((tNow - startMs) / 60000);
        }

        // 3. Read Tape or Fallback
        if (tapeIndex >= 0 && tapeIndex < SIM_SCENARIO_TAPE.length) {
            // ON TAPE
            cur = SIM_SCENARIO_TAPE[tapeIndex].data;
        } else {
            // OFF TAPE (Stochastic Background)
            // Note: The "Minute Gate" above already acts as a Sample & Hold for this fallback,
            // so we don't need complex caching logic here anymore.
            cur = _calculateInversePhysics(tNow, null, null);
        }

        // Derived Metrics
        const pdyn = calculateDynamicPressure(cur.density, cur.speed);
        const magnetopauseDist = calculateMagnetopauseDistance(cur.bz, pdyn);

        // 4. Extract History (Sliding Window)
        // FIXED: 24 Hours of history (1440 mins)
        const sHist = [], bzHist = [], btHist = [], dHist = [], tHist = [], delayHist = [];
        
        for (let i = 1439; i >= 0; i--) {
            const lookbackIdx = tapeIndex - i;
            let hData;
            
            if (lookbackIdx >= 0 && lookbackIdx < SIM_SCENARIO_TAPE.length) {
                hData = SIM_SCENARIO_TAPE[lookbackIdx].data;
            } else {
                // Fallback for pre-tape history (Simplified, no history chain for fallback)
                hData = cur; // Just flatline history if off-tape to prevent noise
            }
            
            sHist.push(hData.speed);
            bzHist.push(hData.bz);
            btHist.push(hData.bt);
            dHist.push(hData.density);
            tHist.push(hData.temp);
            delayHist.push(PHYSICS_CONSTANTS.L1_DISTANCE_KM / hData.speed / 60); 
        }

        // 5. Look Ahead (Next 1 Hour)
        let fut = null;
        const futureIdx = tapeIndex + 60;
        if (futureIdx < SIM_SCENARIO_TAPE.length && futureIdx >= 0) {
            fut = SIM_SCENARIO_TAPE[futureIdx].data;
        } else {
             fut = cur; // Flatline forecast if off-tape
        }
        
        // 6. Update SIM_DATA_STORE
        SIM_DATA_STORE.windSpeed = cur.speed;
        SIM_DATA_STORE.windDensity = cur.density;
        SIM_DATA_STORE.bz = cur.bz;
        SIM_DATA_STORE.bt = cur.bt;
        SIM_DATA_STORE.windTemp = cur.temp;
        SIM_DATA_STORE.kpIndex = cur.kp;
        SIM_DATA_STORE.solarTimestamp = simTime;
        SIM_DATA_STORE.pdyn = pdyn;
        SIM_DATA_STORE.magnetopauseDist = magnetopauseDist;

        SIM_DATA_STORE.speedHistory = sHist;
        SIM_DATA_STORE.bzHistory = bzHist;
        SIM_DATA_STORE.btHistory = btHist;
        SIM_DATA_STORE.densityHistory = dHist;
        SIM_DATA_STORE.tempHistory = tHist;
        SIM_DATA_STORE.transitDelayHistory = delayHist;

        // [MODIFIED] Aligned Key to 'Solar Wind Speed'
        SIM_DATA_STORE.speedTrendText = calculateTacticalTrend(cur.speed, fut.speed, 'Solar Wind Speed');
        SIM_DATA_STORE.densityTrendText = calculateTacticalTrend(cur.density, fut.density, 'Solar Wind Density');
        SIM_DATA_STORE.bzTrendText = calculateTacticalTrend(cur.bz, fut.bz, 'Bz (IMF)');
        SIM_DATA_STORE.btTrendText = calculateTacticalTrend(cur.bt, fut.bt, 'Bt (Total IMF)');
        SIM_DATA_STORE.tempTrendText = calculateTacticalTrend(cur.temp, fut.temp, 'Solar Wind Temperature');

        // Propagation Calculation
        const shieldOffsetKm = magnetopauseDist * PHYSICS_CONSTANTS.EARTH_RADIUS_KM; 
        const effectiveDistance = PHYSICS_CONSTANTS.L1_DISTANCE_KM - shieldOffsetKm; 
        const delay = effectiveDistance / cur.speed / 60; // Minutes

        const arrivalTime = new Date(tNow + delay * 60000);
        SIM_DATA_STORE.propagationDelay = delay;
        SIM_DATA_STORE.predictedArrivalTime = { 
            utc: formatTimeUTC(arrivalTime), 
            local: formatTimeLocal(arrivalTime),
            obj: arrivalTime
        };
        const nextDelay = PHYSICS_CONSTANTS.L1_DISTANCE_KM / fut.speed / 60; 
        SIM_DATA_STORE.arrivalTrendText = calculateTacticalTrend(delay, nextDelay, 'Predicted Arrival Time');

        // 7. Generate Kp Forecast (Refined Max Peak Method v5.10.0)
        const kpHist = [];
        // Show -24h to +48h in 3h buckets (24 slots)
        // We anchor the buckets to 3h epochs to stay clean
        const bucketSize = 3 * 3600000; 
        const bucketEpoch = Math.floor(tNow / bucketSize);
        const bucketStartTime = new Date(bucketEpoch * bucketSize);

        for(let i = -8; i < 16; i++) {
            const barTime = new Date(bucketStartTime.getTime() + (i * bucketSize));
            const binStartMs = barTime.getTime();
            const binEndMs = binStartMs + bucketSize;
            
            let maxBinKp = 0;
            
            // Check if ANY part of this bin is on tape
            if (SIM_SCENARIO_TAPE.length > 0) {
                 const tapeStart = SIM_SCENARIO_TAPE[0].timestamp;
                 
                 // Calculate indices relative to tape start
                 const startIdx = Math.floor((binStartMs - tapeStart) / 60000);
                 const endIdx = Math.floor((binEndMs - tapeStart) / 60000);
                 
                 let hasData = false;
                 
                 // Iterate through the 180 minutes of this bin
                 for(let k = startIdx; k < endIdx; k++) {
                     if (k >= 0 && k < SIM_SCENARIO_TAPE.length) {
                         const val = SIM_SCENARIO_TAPE[k].data.kp;
                         if (val > maxBinKp) maxBinKp = val;
                         hasData = true;
                     }
                 }
                 
                 // Fallback if bin is entirely off tape
                 if (!hasData) {
                     // Sample 3 random points (Start, Center, End) and take max to simulate variability
                     const k1 = _calculateInversePhysics(binStartMs, null, null).kp;
                     const k2 = _calculateInversePhysics(binStartMs + (bucketSize/2), null, null).kp;
                     const k3 = _calculateInversePhysics(binEndMs, null, null).kp;
                     maxBinKp = Math.max(k1, k2, k3);
                 }
            } else {
                // No tape at all, use stochastic max
                const k1 = _calculateInversePhysics(binStartMs, null, null).kp;
                const k2 = _calculateInversePhysics(binStartMs + (bucketSize/2), null, null).kp;
                maxBinKp = Math.max(k1, k2);
            }
            
            kpHist.push({
                time: barTime,
                kp: maxBinKp,
                observed: i <= 0 ? 'observed' : 'estimated'
            });
        }
        SIM_DATA_STORE.kpAllData = kpHist;
        SIM_DATA_STORE.kpForecast = kpHist.filter(k => k.time > simTime);

        // 8. Calculate Peak
        const forecastOnly = kpHist.filter(k => k.time > simTime);
        SIM_DATA_STORE.tacticalPeak = calculateNightlyPeak(forecastOnly, cur.kp, simTime);
        if(SIM_DATA_STORE.tacticalPeak) SIM_DATA_STORE.forecastPeakKp = SIM_DATA_STORE.tacticalPeak.maxKp;
    }

    // --- NEW EXPORTED LOCATION/INIT FUNCTIONS (IRONCLAD) ---

    /**
     * Initializes the model's location-dependent state.
     * IRONCLAD: Accepts explicit initialLocation, returns initial Celestial Data.
     * @param {Object} initialLocation - { latitude, longitude }
     */
    function init(initialLocation) {
        if (!initialLocation) {
             console.warn("SWM Model: Init called without location. Using 0,0 default.");
             initialLocation = { latitude: 0, longitude: 0 };
        }
        // Return initial celestial calculation for controller use
        return updateCelestial(new Date(), initialLocation);
    }
    
    /**
     * Updates all location-dependent data whenever the user changes their coordinates.
     * IRONCLAD: Returns calculated values, does not set globals.
     * @param {number} lat - New geographic latitude.
     * @param {number} lon - New geographic longitude.
     * @returns {number} The calculated Geomagnetic Latitude.
     */
    function updateLocationData(lat, lon) {
        // Calculate Geomagnetic Latitude (required by Aurora Status)
        return calculateGeomagneticLatitude(lat, lon);
    }

    // --- DIAGNOSTICS EXPORT ---
    
    /**
     * Retrieves the raw data buffer for diagnostics export.
     * @param {boolean} isSimulationMode 
     * @returns {Object} { solarWind: Array, kp: Array, mode: 'LIVE'|'SIM' }
     */
    function getDiagnosticData(isSimulationMode) {
        if (isSimulationMode) {
            return {
                solarWind: SIM_SCENARIO_TAPE,
                kp: SIM_DATA_STORE.kpAllData,
                mode: 'SIM'
            };
        } else {
            return {
                solarWind: LIVE_DATA_STORE.debugBuffer.solarWind,
                kp: LIVE_DATA_STORE.debugBuffer.kp,
                mode: 'LIVE'
            };
        }
    }

    // --- EXPORT INTERFACE ---
    
    function reconcileState(isSimulationMode) {
        const source = isSimulationMode ? SIM_DATA_STORE : LIVE_DATA_STORE;
        try {
            // Note: structuredClone not available in all contexts, falling back to JSON deep clone
            // if structuredClone is not available globally. Assuming modern browser for now.
            if (typeof structuredClone !== 'undefined') {
                 activeViewData = structuredClone(source);
            } else {
                 activeViewData = JSON.parse(JSON.stringify(source));
            }
            
            // [PHYSICS v5.16.1] Aurora Reach Latitude (Moved from View to Model)
            // Formula: 66.5 (Polar Circle) - (2.2 deg per Kp unit)
            // This represents the lowest latitude (magnetic) the aurora overhead might reach.
            activeViewData.auroraReachLat = 66.5 - (2.2 * (activeViewData.kpIndex || 0));

        } catch (e) {
            console.error("SWM Model: State Reconciliation Failed", e);
            activeViewData = JSON.parse(JSON.stringify(source));
        }
        return activeViewData;
    }

    function getData() {
        return activeViewData;
    }

    return {
        init, // IRONCLAD: Explicit Injection
        updateLocationData, // IRONCLAD: Returns value
        updateKpStream,
        updateSolarWindStream,
        updateSimulatedData,
        updateCelestial, // IRONCLAD: Explicit Injection
        reconcileState,
        getData,
        getDiagnosticData, // [DIAGNOSTICS] New Export
        getSimStore: () => SIM_DATA_STORE,
        getLiveStore: () => LIVE_DATA_STORE
    };

})();