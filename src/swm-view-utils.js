/**
 * ==========================================================================================
 * MODULE: SWM VIEW UTILITIES
 * @file swm-view-utils.js
 * @version v1.5.0
 * @role Shared presentation and status helpers, centralizing logic for all View modules.
 * @dependencies swm-config.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - NO DOM ACCESS: Pure logic only, except for resetCardState and renderSkeletonCard.
 * - MODIFIED: Refactored getKpInformation to use VISUAL_LANGUAGE_CONFIG source of truth [v1.5.0].
 * ==========================================================================================
 */

const SWM_VIEW_UTILS_VERSION = "v1.5.0";
const SWM_VIEW_UTILS_BUILD_DT = "2025-12-16T07:35:00-05:00";

console.log("[INIT] swm-view-utils.js " + SWM_VIEW_UTILS_VERSION + " (" + SWM_VIEW_UTILS_BUILD_DT + ")");

const SWMViewUtils = (function() {
    
    // --- TIME & DATE HELPERS (Centralized v1.2.0) ---

    /**
     * Tries to extract a short timezone name (e.g. EST, EDT, GMT) from the browser.
     * Fallback to 'Local'.
     */
    function getLocalTimezoneLabel() {
        try {
            const now = new Date();
            const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(now);
            const tzName = parts.find(p => p.type === 'timeZoneName')?.value;
            
            // Filter out generic GMT/UTC if possible, unless it really is UTC
            if (tzName && !tzName.startsWith('GMT') && !tzName.startsWith('UTC')) { 
                return tzName; 
            }
            
            // Legacy Regex fallback for older browsers
            const dateString = now.toString();
            const match = dateString.match(/\((.+)\)/);
            if (match && match[1]) {
                if (match[1].length > 4 && match[1].includes(' ')) {
                    return match[1].split(' ').map(w => w[0]).join('').toUpperCase();
                }
                return match[1];
            }
            return 'Local';
        } catch (e) { return 'Local'; }
    }

    /**
     * Formats a date as "HH:MM UTC".
     */
    function formatTimeUTC(date) {
        if (!date || isNaN(date)) return "N/A";
        return date.toLocaleTimeString('en-US', { 
            hour: '2-digit', minute: '2-digit', 
            timeZone: 'UTC', hour12: false 
        }) + " UTC";
    }

    /**
     * Formats a date as "HH:MM [LocalTZ]".
     */
    function formatTimeLocal(date) {
        if (!date || isNaN(date)) return "N/A";
        return date.toLocaleTimeString('en-US', { 
            hour: '2-digit', minute: '2-digit', 
            hour12: false 
        }) + " " + getLocalTimezoneLabel();
    }

    /**
     * Smart Switch: Formats time based on global `window.currentTimezone` preference.
     */
    function formatCelestialTime(time) {
        const mode = (typeof window.currentTimezone !== 'undefined') ? window.currentTimezone : 'Local';
        return (mode === 'UTC') ? formatTimeUTC(time) : formatTimeLocal(time);
    }

    /**
     * Compact Date Format for HUD / Lists.
     * Returns "Mon, Jan 01 14:00 [TZ]"
     */
    function formatShortDate(dateObj) {
        if (!dateObj || isNaN(dateObj.getTime())) return "--/-- --:--";
        const mode = (typeof window.currentTimezone !== 'undefined') ? window.currentTimezone : 'Local';
        
        const opts = { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false };
        let timezoneSuffix = "";

        if (mode === 'UTC') {
            opts.timeZone = 'UTC';
            timezoneSuffix = " UTC";
        } else {
            timezoneSuffix = " " + getLocalTimezoneLabel();
        }
        
        // Result: "Dec 08, 14:30" -> Remove comma for tighter fit if desired, 
        // but standard locale string is usually fine.
        let str = dateObj.toLocaleString('en-US', opts).replace(',', '');
        return str + timezoneSuffix;
    }

    /**
     * [NEW v1.4.0] Formats ISO timestamps for System Manifest.
     * Returns "MMM DD, YYYY HH:MM [TZ]" respecting global timezone preference.
     */
    function formatBuildTimestamp(isoStr) {
        if (!isoStr) return "Unknown";
        const date = new Date(isoStr);
        if (isNaN(date.getTime())) return isoStr;

        const mode = (typeof window.currentTimezone !== 'undefined') ? window.currentTimezone : 'Local';
        const isUTC = (mode === 'UTC');
        const label = isUTC ? "UTC" : getLocalTimezoneLabel();

        const options = {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: isUTC ? 'UTC' : undefined
        };

        try {
            const parts = new Intl.DateTimeFormat('en-US', options).formatToParts(date);
            const getPart = (type) => parts.find(p => p.type === type)?.value;
            // Assemble: "Dec 15, 2025 19:00 EST"
            return `${getPart('month')} ${getPart('day')}, ${getPart('year')} ${getPart('hour')}:${getPart('minute')} ${label}`;
        } catch (e) {
            console.warn("Date formatting fallback", e);
            return isoStr;
        }
    }

    // --- STATUS & COLOR LOGIC ---

    /**
     * Centralized Kp Logic (Refactored v1.5.0)
     * Uses VISUAL_LANGUAGE_CONFIG as Source of Truth with backward-compatible fallback.
     */
    function getKpInformation(kp) {
        if (kp === null || isNaN(kp)) { 
            return { gScale: "N/A", activityLevel: "Undefined", colorConstantName: "COLOR_UNDEFINED_MEDIUM_GRAY" }; 
        }

        // [v1.5.0] Dynamic Lookup via Config
        if (typeof VISUAL_LANGUAGE_CONFIG !== 'undefined' && VISUAL_LANGUAGE_CONFIG["Kp Index"]) {
            const states = VISUAL_LANGUAGE_CONFIG["Kp Index"].states;
            // States are usually ordered descending by min, but we find the first match where kp >= min
            const state = states.find(s => kp >= s.min) || states[states.length - 1]; // Fallback to last known state (usually data unavailable or quiet)

            if (state) {
                // Parse G-Scale from label (e.g., "G5 Extreme..." -> "G5", "Active..." -> "G0")
                const match = state.label.match(/^(G\d)/);
                const gScale = match ? match[1] : "G0";
                
                return {
                    gScale: gScale,
                    activityLevel: state.label, // Use full label as description
                    colorConstantName: state.colorKey || "COLOR_UNDEFINED_MEDIUM_GRAY"
                };
            }
        }

        // Fallback Logic (Legacy Hardcoded) if Config is missing
        if (kp >= 9) { return { gScale: "G5", activityLevel: "Extreme Storm", colorConstantName: "COLOR_G5_EXTREME_DARK_RED" }; }
        else if (kp >= 7.67) { return { gScale: "G4", activityLevel: "Severe Storm", colorConstantName: "COLOR_G4_SEVERE_RED" }; }
        else if (kp >= 6.67) { return { gScale: "G3", activityLevel: "Strong Storm", colorConstantName: "COLOR_G3_STRONG_DARK_ORANGE" }; }
        else if (kp >= 5.67) { return { gScale: "G2", activityLevel: "Moderate Storm", colorConstantName: "COLOR_G2_MODERATE_ORANGE" }; }
        else if (kp >= 4.67) { return { gScale: "G1", activityLevel: "Minor Storm", colorConstantName: "COLOR_G1_MINOR_YELLOW" }; }
        else if (kp >= 3.67) { return { gScale: "G0", activityLevel: "Active", colorConstantName: "COLOR_G0_ACTIVE_DARK_GREEN" }; }
        else if (kp >= 2.67) { return { gScale: "G0", activityLevel: "Unsettled", colorConstantName: "COLOR_G0_UNSETTLED_MEDIUM_GREEN" }; }
        else if (kp >= 0) { return { gScale: "G0", activityLevel: "Quiet", colorConstantName: "COLOR_G0_QUIET_LIGHT_GREEN" }; }
        else { return { gScale: "N/A", activityLevel: "Undefined", colorConstantName: "COLOR_UNDEFINED_MEDIUM_GRAY" }; }
    }

    function getGScale(kpValue) {
        // Requires KPI_COLOR_MAP
        const info = getKpInformation(kpValue);
        // Map color name to actual hex value if map exists
        const hex = (typeof KPI_COLOR_MAP !== 'undefined') ? KPI_COLOR_MAP[info.colorConstantName] : "#9ca3af";
        return { scale: `(${info.gScale})`, colorClass: 'text-white', hex: hex };
    }

    function getKpColorRGB(kpValue) {
        // Requires KPI_COLOR_MAP
        const info = getKpInformation(kpValue);
        return (typeof KPI_COLOR_MAP !== 'undefined') ? KPI_COLOR_MAP[info.colorConstantName] : "#9ca3af";
    }

    function getLagStatus(dataTimestamp) {
        if (!dataTimestamp) return { status: 'unknown', diffMins: 0 };
        const now = new Date();
        const diffMins = (now - dataTimestamp) / 60000;
        // Thresholds updated for more accurate Stale/Lag definition
        if (diffMins > 60) return { status: 'stale', diffMins: Math.floor(diffMins) };
        if (diffMins > 20) return { status: 'lag', diffMins: Math.floor(diffMins) };
        return { status: 'live', diffMins: Math.floor(diffMins) };
    }

    function getStatus(metricName, currentValue, previousValue) {
        // Requires STATUS_COLORS, VISUAL_LANGUAGE_CONFIG
        let status = { color: STATUS_COLORS.slate, trend: '→', trendText: 'STEADY', description: 'Initializing...' };
        const currentNum = parseFloat(currentValue); 
        const prevNum = parseFloat(previousValue) || currentNum; 
        const diff = currentNum - prevNum;

        if (VISUAL_LANGUAGE_CONFIG[metricName]) {
            const config = VISUAL_LANGUAGE_CONFIG[metricName];
            if (config.states[0].max !== undefined) {
                const state = config.states.find(s => currentNum <= s.max);
                if (state) { status.color = STATUS_COLORS[state.color] || STATUS_COLORS.slate; status.description = state.label; }
            } else if (config.states[0].min !== undefined) {
                const state = config.states.find(s => currentNum >= s.min);
                if (state) {
                    if (state.colorKey) {
                        status.hex = KPI_COLOR_MAP[state.colorKey];
                        if (state.colorKey.includes("RED")) status.color = STATUS_COLORS.red;
                        else if (state.colorKey.includes("ORANGE")) status.color = STATUS_COLORS.orange;
                        else if (state.colorKey.includes("YELLOW")) status.color = STATUS_COLORS.yellow;
                        else if (state.colorKey.includes("GREEN")) status.color = STATUS_COLORS.green;
                        else status.color = STATUS_COLORS.slate;
                    } else { status.color = STATUS_COLORS[state.color] || STATUS_COLORS.slate; }
                    status.description = state.label;
                }
            }
            const significant = (metricName === 'Solar Wind Speed') ? 10 : 0.5;
            // Also used for Predicted Arrival Time (significant change > 1 minute)
            if (metricName === 'Predicted Arrival Time' && Math.abs(diff) < 0.1) {
                status.trend = '→'; status.trendText = config.trendVocabulary.steady;
            } else if (metricName === 'Solar Wind Temperature' && Math.abs(diff) < 1000) {
                status.trend = '→'; status.trendText = config.trendVocabulary.steady;
            } else if (Math.abs(diff) < significant) { 
                status.trend = '→'; status.trendText = config.trendVocabulary.steady; 
            }
            else if (diff > 0) { status.trend = '↑'; status.trendText = config.trendVocabulary.rising; }
            else { status.trend = '↓'; status.trendText = config.trendVocabulary.falling; }
        } else if (metricName === 'Kp Index') {
            const info = getKpInformation(currentNum);
            status.trendText = info.activityLevel; status.description = info.activityLevel; status.hex = KPI_COLOR_MAP[info.colorConstantName];
            if(info.colorConstantName.includes("RED")) status.color = STATUS_COLORS.red;
            else if(info.colorConstantName.includes("ORANGE")) status.color = STATUS_COLORS.orange;
            else if(info.colorConstantName.includes("YELLOW")) status.color = STATUS_COLORS.yellow;
            else if(info.colorConstantName.includes("GREEN")) status.color = STATUS_COLORS.green;
            else status.color = STATUS_COLORS.slate;
            if (diff > 0.5) { status.trend = '↑'; status.trendText = 'BUILDING'; }
            else if (diff < -0.5) { status.trend = '↓'; status.trendText = 'SUBSIDING'; }
            else { status.trend = '→'; status.trendText = 'STEADY'; }
        }
        return status;
    }
    
    // --- DOM HELPERS ---

    function resetCardState(element) {
        if (!element) return;
        const classesToRemove = [
            'card-live', 'card-test', 'card-fallback',
            'status-card-live', 'status-card-test', 'status-card-fallback',
            'glowing-red', 'glowing-yellow'
        ];
        element.classList.remove(...classesToRemove);
        // Clear manual borders
        element.classList.remove('border-red-500', 'bg-red-900/10', 'border-2', 'card-backfill-yellow');
    }

    function renderSkeletonCard(containerId, metricName, unit) {
        const container = document.getElementById(containerId); if(!container) return;
        
        // This DOM manipulation is intentionally kept minimal and contained
        container.innerHTML = `
                <div class="metric-card card-fallback p-5 rounded-xl shadow-lg flex flex-col h-full">
                    <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
                        <h3 class="text-xl font-semibold text-gray-400">${metricName}</h3>
                        <span class="status-circle bg-gray-600"></span>
                    </div>
                    <div class="flex-grow flex flex-col justify-center items-center">
                        <p class="text-2xl font-bold text-gray-500">N/A</p>
                        <p class="text-sm text-gray-500">${unit}</p>
                        <p class="text-xs-caps text-gray-500 mt-2">Loading...</p>
                    </div>
                </div>
            `;
    }

    // --- EXPORT INTERFACE ---

    return {
        // Time & Date
        getLocalTimezoneLabel,
        formatTimeUTC,
        formatTimeLocal,
        formatCelestialTime,
        formatShortDate,
        formatBuildTimestamp, 
        
        // Status & Color
        getKpInformation,
        getGScale,
        getKpColorRGB,
        getLagStatus,
        getStatus,
        
        // DOM Helpers
        resetCardState,
        renderSkeletonCard
    };

})();