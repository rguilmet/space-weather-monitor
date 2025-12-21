/**
 * ==========================================================================================
 * MODULE: SWM WEATHER VIEW
 * @file swm-view-weather.js
 * @version v1.4.0
 * @role Presentation Layer. Renders the Local Conditions (Weather) Card.
 * @dependencies swm-config.js, swm-view-utils.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - CARD CONSISTENCY: Must adhere to standard metric-card structure and coloring.
 * - MODIFIED: Implemented WMO Integration, Sticky Units, and Visual Polish [v1.3.0].
 * - MODIFIED: Added Standardized Build Timestamp & Logging [v1.4.0].
 * ==========================================================================================
 */

const SWM_VIEW_WEATHER_VERSION = "v1.4.0";
const SWM_VIEW_WEATHER_BUILD_DT = "2025-12-15T09:30:00-05:00";

console.log("[INIT] swm-view-weather.js " + SWM_VIEW_WEATHER_VERSION + " (" + SWM_VIEW_WEATHER_BUILD_DT + ")");

const SWMViewWeather = (function() {
    
    // --- INTERNAL STATE ---
    // Initialize from LocalStorage (Default to Metric/True if missing or 'metric')
    let isMetric = (localStorage.getItem('swm_weather_units') !== 'imperial'); 
    let lastRenderData = null; // Cache for re-rendering on toggle

    // --- HELPERS ---

    function _celsiusToFahrenheit(c) {
        if (c === null || isNaN(c)) return 'N/A';
        return (c * 9 / 5) + 32;
    }

    function _kmhToMph(kmh) {
        if (kmh === null || isNaN(kmh)) return 'N/A';
        return kmh * 0.621371;
    }
    
    function _getWmoDescription(code) {
        // [IRONCLAD] Lookup from Global Config
        const wmoData = (typeof WEATHER_CONFIG !== 'undefined' && WEATHER_CONFIG.WMO_CODES) 
            ? WEATHER_CONFIG.WMO_CODES[code] 
            : null;

        if (!wmoData) return { description: 'Unknown', icon: '❓' };

        // Basic Day/Night Logic: Since we don't have easy access to precise celestial times here
        // without coupling, we default to the Config's static icon.
        // Future refinement: Pass isNight from Controller into renderWeatherCard.
        return { 
            description: wmoData.description, 
            icon: wmoData.icon 
        };
    }

    /**
     * Smart Precipitation Label using WMO Type Inference.
     */
    function _getPrecipLabel(code, prob) {
        if (prob <= 0) return `No Precipitation`;

        // [IRONCLAD] Lookup Type from Global Config
        const wmoData = (typeof WEATHER_CONFIG !== 'undefined' && WEATHER_CONFIG.WMO_CODES) 
            ? WEATHER_CONFIG.WMO_CODES[code] 
            : null;
            
        const type = (wmoData && wmoData.type) ? wmoData.type : "Precipitation";

        return `${type}: ${prob}%`;
    }

    function _formatWeatherTime(dateObj) {
        if (!dateObj) return 'N/A';
        
        const isUTC = (typeof window.currentTimezone !== 'undefined' && window.currentTimezone === 'UTC');
        
        if (isUTC) {
            return dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false }) + " UTC";
        } else {
            // SWMViewUtils should be available, otherwise fallback to simple local
            const tzLabel = (typeof SWMViewTelemetry !== 'undefined') ? SWMViewTelemetry.getLocalTimezoneLabel() : "";
            return dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) + " " + tzLabel;
        }
    }

    // --- PUBLIC ACTIONS ---

    function toggleUnits() {
        isMetric = !isMetric;
        // Persist preference
        localStorage.setItem('swm_weather_units', isMetric ? 'metric' : 'imperial');
        
        if (lastRenderData) {
            renderWeatherCard(lastRenderData);
        }
    }

    /**
     * Renders the Local Conditions card using meteorological data.
     * @param {Object} weatherData - State object from SWMWeatherModel.getState().
     */
    function renderWeatherCard(weatherData) {
        const container = document.getElementById('local-conditions-container');
        if (!container) return;

        // Cache data for toggle operations
        lastRenderData = weatherData;

        // --- 1. Data and Status Acquisition ---
        const data = weatherData.currentWeather;
        const rating = weatherData.rating;
        const isFallback = weatherData.isStale || !data;
        
        // Use SWMViewUtils to clean card state
        SWMViewUtils.resetCardState(container.querySelector('.metric-card'));
        
        // Handle no data scenario
        if (isFallback) {
            SWMViewUtils.renderSkeletonCard('local-conditions-container', 'Local Conditions', 'Forecast Unavailable');
            return;
        }

        // --- 2. Data Formatting (Unit Logic) ---
        const tempC = data.temperature_2m;
        const windKmh = data.wind_speed_10m;
        
        let tempDisplay, tempUnit, windDisplay, windUnit;
        let altTempDisplay, altTempUnit, altWindDisplay, altWindUnit; // For sub-labels

        if (isMetric) {
            tempDisplay = tempC.toFixed(1);
            tempUnit = "°C";
            windDisplay = windKmh.toFixed(0);
            windUnit = "km/h";
            
            // Sub-values (Imperial)
            altTempDisplay = _celsiusToFahrenheit(tempC).toFixed(0);
            altTempUnit = "°F";
            altWindDisplay = _kmhToMph(windKmh).toFixed(1);
            altWindUnit = "mph";
        } else {
            tempDisplay = _celsiusToFahrenheit(tempC).toFixed(0);
            tempUnit = "°F";
            windDisplay = _kmhToMph(windKmh).toFixed(1);
            windUnit = "mph";

            // Sub-values (Metric)
            altTempDisplay = tempC.toFixed(1);
            altTempUnit = "°C";
            altWindDisplay = windKmh.toFixed(0);
            altWindUnit = "km/h";
        }

        const cloudCover = Math.round(data.cloud_cover);
        const precipProb = Math.round(data.precipitation_probability);
        const wmoInfo = _getWmoDescription(data.weather_code);
        const timeString = _formatWeatherTime(data.time);
        
        // Smart Precipitation Label (e.g. "Snow: 45%")
        const precipLabel = _getPrecipLabel(data.weather_code, precipProb);
        
        // --- 3. Card Visual Logic ---
        const status = rating.status; // 'green', 'yellow', 'orange', 'red', 'fallback'
        const colorConfig = STATUS_COLORS[status] || STATUS_COLORS.slate;
        
        let borderClass = 'card-live';
        let statusCircleColor = colorConfig.bg;
        
        if (status === 'red' || status === 'orange') {
            borderClass = `border-2 border-red-500 bg-red-900/10 shadow-[0_0_10px_rgba(239,68,68,0.2)]`;
        } else if (status === 'fallback') {
            borderClass = 'card-fallback';
            statusCircleColor = STATUS_COLORS.slate.bg;
        } else if (status === 'yellow') {
             borderClass = 'card-backfill-yellow';
        } else {
             borderClass = 'card-live';
        }
        
        let cardClasses = `metric-card p-5 rounded-xl shadow-lg flex flex-col h-full transition-all ${borderClass}`;

        // --- 4. HTML Construction ---

        container.innerHTML = `
            <div class="${cardClasses}">
                <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
                    <h3 class="text-xl font-semibold text-gray-200">Local Conditions</h3>
                    <div class="flex items-center">
                         <span class="text-sm font-medium text-gray-400 mr-2">${wmoInfo.icon} ${wmoInfo.description}</span>
                         <span class="status-circle ${statusCircleColor} ml-2"></span>
                    </div>
                </div>
                <div class="flex-grow flex flex-col justify-start gap-4">
                    
                    <div class="flex items-start justify-between">
                        <div class="flex flex-col">
                            <p class="text-xs-caps text-blue-400">Visibility Status</p>
                            <p class="text-3xl font-extrabold leading-none mt-1 ${colorConfig.text}">${cloudCover}% Obscured</p>
                            <p class="text-sm text-gray-400 mt-1">${precipLabel}</p>
                        </div>
                        <div class="text-right">
                            <p class="text-xs-caps text-gray-400">Forecast Time</p>
                            <p class="text-sm font-mono text-gray-200 mt-1">${timeString}</p>
                        </div>
                    </div>

                    <div class="grid grid-cols-2 gap-4 border-t border-gray-800 pt-3">
                        <div class="flex flex-col cursor-pointer group" onclick="SWMViewWeather.toggleUnits()" title="Click to swap Units">
                            <p class="text-xs-caps text-gray-400 group-hover:text-blue-400 transition-colors">Temperature ⇄</p>
                            <p class="text-2xl font-bold text-white">${tempDisplay}${tempUnit}</p>
                            <p class="text-xs text-gray-400">(${altTempDisplay}${altTempUnit})</p>
                        </div>
                        <div class="flex flex-col cursor-pointer group" onclick="SWMViewWeather.toggleUnits()" title="Click to swap Units">
                            <p class="text-xs-caps text-gray-400 group-hover:text-blue-400 transition-colors">Wind Speed ⇄</p>
                            <p class="text-2xl font-bold text-white">${windDisplay} ${windUnit}</p>
                            <p class="text-xs text-gray-400">(${altWindDisplay} ${altWindUnit})</p>
                        </div>
                    </div>
                </div>
                
                <p class="mt-4 text-sm font-medium text-white p-2 rounded-md ${colorConfig.bg.replace('bg-', 'bg-')}/30 border ${colorConfig.bg.replace('bg-', 'border-')}/50">
                    ${rating.description}
                </p>
            </div>
        `;
    }

    // --- EXPORT INTERFACE ---

    return {
        renderWeatherCard,
        toggleUnits
    };

})();