/**
 * ==========================================================================================
 * MODULE: SWM WEATHER MODEL
 * @file swm-model-weather.js
 * @version v1.3.0
 * @role Data Model Layer. Manages fetching, parsing, and state for local meteorological data.
 * @dependencies swm-config.js (GLOBAL: CONFIG, WEATHER_CONFIG)
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - SINGLE RESPONSIBILITY: Focus only on weather data processing.
 * - IRONCLAD: No hidden global location dependencies.
 * - MODIFIED: Implemented "Ironclad" explicit dependency injection [v1.2.0].
 * - MODIFIED: Added Standardized Build Timestamp & Logging [v1.3.0].
 * - FIXED: 0% cloud cover falsy bug, 0-coord check, UTC Open-Meteo parsing, loop dedup [v1.4.0].
 * ==========================================================================================
 */

const SWM_WEATHER_MODEL_VERSION = "v1.4.0";
const SWM_WEATHER_MODEL_BUILD_DT = "2026-12-05T08:00:00-05:00";

console.log("[INIT] swm-model-weather.js " + SWM_WEATHER_MODEL_VERSION + " (" + SWM_WEATHER_MODEL_BUILD_DT + ")");

const SWMWeatherModel = (function() {

    const state = {
        currentWeather: null,
        forecastArray: [],
        lastFetch: null,
        isStale: true
    };
    
    // Private internal location state (set via updateData or init)
    let _internalLocation = null;
    let _pollTimer = null;

    function _parseOpenMeteoUtc(timeStr) {
        if (typeof timeStr !== 'string') return new Date(NaN);
        let s = timeStr.trim();
        if (!/[zZ]$/.test(s) && !/[+-]\d{2}:?\d{2}$/.test(s)) {
            s += 'Z';
        }
        return new Date(s);
    }

    /**
     * Helper to determine the consolidated Aurora Chaser rating (Green, Yellow, Red).
     * The rating is based on the worst-case scenario between cloud cover and wind speed.
     * @param {Object} current - The single hourly forecast object.
     * @returns {Object} { status: 'green'|'yellow'|'red'|'orange', description: string }
     */
    function generateChaserRating(current) {
        if (!current) {
            return { status: 'fallback', description: "N/A: Weather Data Unavailable" };
        }

        const clouds = (current.cloud_cover !== null && current.cloud_cover !== undefined) ? current.cloud_cover : 100; // Preserve 0% clear sky
        const wind = (current.wind_speed_10m !== null && current.wind_speed_10m !== undefined) ? current.wind_speed_10m : 0;
        
        const thresholds = WEATHER_CONFIG.THRESHOLDS;
        const status = { status: 'green', description: 'Optimal Sky: Clear & Calm.' };

        // 1. VISIBILITY CHECK (Clouds)
        if (clouds >= thresholds.CLOUDS_OBSCURE_RISK) {
            status.status = 'red';
            status.description = `Obscured: ${clouds}% Cloud Cover.`;
        } else if (clouds > thresholds.CLOUDS_GOOD_PCT) {
            status.status = 'yellow';
            status.description = `Partial View Risk: ${clouds}% Cloud Cover.`;
        }
        
        // 2. COMFORT CHECK (Wind Chill/Speed)
        // If the status is not already RED due to clouds, check wind chill for an ORANGE/YELLOW warning.
        if (wind >= thresholds.WIND_CHILL_KPH && status.status !== 'red') {
            status.status = 'orange'; // Use 'orange' for comfort to differentiate from cloud risk 'yellow'
            status.description = `Cold Comfort Risk: High Wind (${wind.toFixed(0)} km/h).`;
        }

        return status;
    }

    /**
     * Makes the API call to Open-Meteo and returns the raw JSON data.
     * IRONCLAD: Uses _internalLocation, does not touch window.userLocation.
     */
    async function _fetchJson() {
        if (!_internalLocation || !Number.isFinite(_internalLocation.latitude) || !Number.isFinite(_internalLocation.longitude)) {
            console.warn("WeatherModel: Internal location not set. Skipping fetch.");
            return null;
        }

        const url = `${WEATHER_CONFIG.ENDPOINT}?latitude=${_internalLocation.latitude}&longitude=${_internalLocation.longitude}&${WEATHER_CONFIG.PARAMETERS}`;

        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Open-Meteo API status ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error("WeatherModel: Fetch failed:", error);
            return null;
        }
    }

    /**
     * Fetches new data, parses it, finds the most relevant hourly forecast,
     * and updates the model state.
     * @param {Object} overrideLocation - Optional object { latitude, longitude }. If provided, updates internal state.
     */
    async function updateData(overrideLocation = null) {
        if (overrideLocation) {
            _internalLocation = overrideLocation;
        }

        console.log("WeatherModel: Fetching new local weather forecast.");
        const rawData = await _fetchJson();

        if (!rawData || !rawData.hourly) {
            state.isStale = true;
            return; // Data fetch failed or structure is invalid
        }
        
        const now = new Date();
        const hourly = rawData.hourly;
        const times = hourly.time || [];
        
        let closestIndex = -1;
        let minDiff = Infinity;

        // 1. Find the hourly data point closest to or immediately after 'now'
        for (let i = 0; i < times.length; i++) {
            const forecastTime = _parseOpenMeteoUtc(times[i]);
            // We want the current hour block if we are within the current hour,
            // or the next hour block if we are past it.
            // Using a tolerance of -59 minutes to select the current/next hour block.
            const diff = forecastTime.getTime() - now.getTime();
            
            if (diff >= -3540000 && diff < minDiff) { 
                minDiff = diff;
                closestIndex = i;
            }
        }
        
        if (closestIndex === -1) {
            console.warn("WeatherModel: Could not find relevant hourly forecast data.");
            state.isStale = true;
            return;
        }

        // 2. Extract the data for the closest point
        const currentDataPoint = {
            time: _parseOpenMeteoUtc(hourly.time[closestIndex]),
            temperature_2m: hourly.temperature_2m[closestIndex],
            relative_humidity_2m: hourly.relative_humidity_2m[closestIndex],
            wind_speed_10m: hourly.wind_speed_10m[closestIndex],
            wind_direction_10m: hourly.wind_direction_10m[closestIndex],
            weather_code: hourly.weather_code[closestIndex],
            precipitation_probability: hourly.precipitation_probability[closestIndex],
            cloud_cover: hourly.cloud_cover[closestIndex]
        };

        // 3. Update State
        state.currentWeather = currentDataPoint;
        state.forecastArray = hourly.time.map((t, i) => ({ 
            time: _parseOpenMeteoUtc(t), 
            cloud_cover: hourly.cloud_cover[i] 
        }));
        state.lastFetch = new Date();
        state.isStale = false;
    }

    /**
     * Starts the recurring data fetch loop.
     * @param {Object} initialLocation - Optional object { latitude, longitude } to seed the model.
     */
    function startFetchLoop(initialLocation = null) {
        if (initialLocation) {
            _internalLocation = initialLocation;
        }
        if (_pollTimer !== null) {
            clearInterval(_pollTimer);
        }
        // Initial fetch
        updateData();
        // Set up recurrence
        _pollTimer = setInterval(() => updateData(), CONFIG.REFRESH_RATES.LOCAL_WEATHER);
    }

    /**
     * Returns the current state of the weather model.
     */
    function getState() {
        return {
            ...state,
            rating: generateChaserRating(state.currentWeather)
        };
    }

    // --- EXPORT INTERFACE ---

    return {
        updateData,
        getState,
        startFetchLoop
    };

})();