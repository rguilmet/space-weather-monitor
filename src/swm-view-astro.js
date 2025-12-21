/**
 * ==========================================================================================
 * MODULE: SWM ASTRO VIEW
 * @file swm-view-astro.js
 * @version v5.3.0
 * @role Presentation Layer. Renders Celestial (Sun/Moon) Data Cards.
 * @dependencies swm-config.js, swm-view-utils.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - NO STATE MUTATION: Receives data, returns DOM updates.
 * - PURE RENDERING: No physics calculations (e.g. Moon Phase) allowed here.
 * - MODIFIED: Refactored to use SWMViewUtils for Time/Date formatting [v5.3.0].
 * - MODIFIED: Added Standardized Build Timestamp & Logging [v5.3.0].
 * ==========================================================================================
 */

const SWM_VIEW_ASTRO_VERSION = "v5.3.0";
const SWM_VIEW_ASTRO_BUILD_DT = "2025-12-15T15:40:00-05:00";

console.log("[INIT] swm-view-astro.js " + SWM_VIEW_ASTRO_VERSION + " (" + SWM_VIEW_ASTRO_BUILD_DT + ")");

const SWMViewAstro = (function() {

    // --- 1. FORMATTING & HELPERS ---

    // [v5.3.0] Time formatting helpers moved to SWMViewUtils.
    // Removed: getLocalTimezoneLabel, formatTimeUTC, formatTimeLocal, formatCelestialTime.

    /**
     * Calculates XY Coordinates for Celestial Arcs (Sun/Moon).
     * Uses robust "Visible Window Shift" logic to handle midnight crossovers and simulation drifts.
     */
    function getArcPosition(now, rise, set, pos) {
        if (!pos) return { svgX: 50, svgY: 50, arcRadius: 48 };

        const ARC_RADIUS = 48;
        const ARC_CENTER = 50;

        // Validation: If times are missing, fallback based on Altitude
        if (!(rise instanceof Date) || isNaN(rise.getTime()) || !(set instanceof Date) || isNaN(set.getTime())) {
            // If UP, show at zenith (or calculate from alt if possible, but safe default is Top)
            // If DOWN, show at Horizon/Bottom
            const y = pos.altitude > 0 ? (ARC_CENTER - ARC_RADIUS) : 55;
            return { svgX: ARC_CENTER, svgY: y, arcRadius: ARC_RADIUS };
        }

        let tRise = rise.getTime();
        let tSet = set.getTime();
        const tNow = now.getTime();

        // 1. Normalize Cycle: Ensure Set is after Rise for the current diurnal window
        // If set time is earlier than rise time (e.g. Rise 20:00, Set 06:00), 
        // it means set is the next day.
        if (tSet < tRise) {
            tSet += 86400000; // Add 24h
        }

        // 2. Handle Midnight Crossover & Simulation Drift
        // If the object is physically UP (Altitude > 0), we MUST find a window that contains 'Now'.
        if (pos.altitude > 0) {
            // If Now is before Rise, it means the Rise event happened 'Yesterday' relative to Now.
            // Shift the entire window back 24h.
            if (tNow < tRise) {
                tRise -= 86400000;
                tSet -= 86400000;
            }
            // Note: If Now is huge (e.g. +72h) and model hasn't updated Rise/Set, tNow > tSet.
            // The clamping logic below handles this to prevent looping.
        } 
        
        // 3. Calculate Progress (0.0 = Rise, 1.0 = Set)
        const duration = tSet - tRise;
        const elapsed = tNow - tRise;
        let prog = 0;

        if (duration > 0) {
            prog = elapsed / duration;
        }

        // 4. Visual State Logic & Clamping (Instruction 2 & 3)
        if (pos.altitude > 0) {
            // INSTRUCTION 3: Safety Clamp for "Up" state
            // Strictly clamp between 0.0 (Rise) and 1.0 (Set) to keep icon on the arc.
            // This prevents the icon from jumping to center or looping if times are desynced.
            prog = Math.max(0.0, Math.min(1.0, prog));
        } else {
            // INSTRUCTION 2: Handle Simulation Drifts for "Down" state
            // If we are past set (elapsed > duration), force to Set position (1.0).
            // If we are before rise (elapsed < 0), force to Rise position (0.0).
            if (prog > 1.0) prog = 1.0;
            else if (prog < 0.0) prog = 0.0;
        }

        // 5. Coordinates Calculation
        // Map 0..1 to PI..0 radians (Left to Right)
        const angleRad = Math.PI * (1 - prog); 
        const svgX = ARC_CENTER + (ARC_RADIUS * Math.cos(angleRad));
        const svgY = ARC_CENTER - (ARC_RADIUS * Math.sin(angleRad));

        return { svgX, svgY, arcRadius: ARC_RADIUS };
    }

    // --- 2. RENDERERS ---

    /**
     * Renders the Sun Data Card.
     * @param {Object} data - The full application state (containing .celestial).
     * @param {string} status - 'live', 'test', or 'fallback'.
     * @param {Date} simTime - Optional simulated time override.
     */
    function renderSunCard(data, status = 'live', simTime = null) {
        const container = document.getElementById('sun-container');
        if (!container) return;

        const celestial = data.celestial || {};
        const times = celestial.times || {};
        const { sunrise, sunset, dawn, dusk } = times;
        
        let durText = 'N/A';
        if (sunset && sunrise) {
            const diff = sunset - sunrise;
            if (diff > 0) {
                const hrs = Math.floor(diff / 3600000);
                const mins = Math.floor((diff % 3600000) / 60000);
                durText = `${hrs}h ${mins}m`;
            }
        }

        const now = simTime || new Date(); 
        
        const pos = { altitude: celestial.sunAltitude || 0 };
        const { svgX, svgY, arcRadius } = getArcPosition(now, sunrise, sunset, pos);
        
        const altitude = pos.altitude;
        
        // Failsafe Visual Check: If altitude > 0, we consider it UP regardless of time math.
        const isUp = (altitude > -0.1);

        const pathColor = isUp ? '#facc15' : '#3b82f6';
        const iconColor = isUp ? '#facc15' : '#60a5fa';

        // [v5.3.0] Using SWMViewUtils for time formatting
        let riseText = sunrise ? SWMViewUtils.formatCelestialTime(sunrise) : 'N/A';
        let setText = sunset ? SWMViewUtils.formatCelestialTime(sunset) : 'N/A';
        let dawnText = dawn ? `Dawn: ${SWMViewUtils.formatCelestialTime(dawn)}` : '';
        let duskText = dusk ? `Dusk: ${SWMViewUtils.formatCelestialTime(dusk)}` : '';

        const startX = 50 - arcRadius;
        const endX = 50 + arcRadius;
        const pathY = 50;
        const arcPath = `M ${startX} ${pathY} A ${arcRadius} ${arcRadius} 0 0 1 ${endX} ${pathY}`;
        const viewBox = `0 -10 100 60`;
        const safeAlt = isNaN(altitude) ? "N/A" : altitude.toFixed(1);

        const celestialArcHTML = `
                <div class="celestial-arc-container" style="width: 100%; max-width: 100%; margin-left: auto; margin-right: auto;">
                    <svg class="celestial-arc-svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
                        <path d="${arcPath}" class="celestial-arc-path" stroke="${pathColor}" stroke-opacity="${isUp ? 1 : 0.5}"/>
                        <line x1="0" y1="50" x2="100" y2="50" class="celestial-arc-horizon"/>
                        <text x="${startX}" y="54" text-anchor="start" fill="#6b7280" font-size="6">E</text>
                        <text x="50" y="54" text-anchor="middle" fill="#6b7280" font-size="6">S</text>
                        <text x="${endX}" y="54" text-anchor="end" fill="#6b7280" font-size="6">W</text>
                        <text x="${svgX}" y="${svgY}" class="celestial-icon" opacity="${isUp?1:0.6}" style="font-size:16px; fill:${iconColor};">☀️</text>
                        <text x="${svgX}" y="${svgY+14}" text-anchor="middle" fill="#9ca3af" font-size="8">${safeAlt}°</text>
                    </svg>
                </div>
            `;

        const gridContent = `
                <div class="celestial-grid pt-2" style="padding-left: 0.5rem; padding-right: 0.5rem;">
                    <div class="text-center">
                        <p class="celestial-grid-label">Sunrise</p>
                        <p class="celestial-grid-value">${riseText}</p>
                        <div class="celestial-grid-sub-value" style="white-space: nowrap; color: #cbd5e1;">${dawnText}</div>
                    </div>
                    <div class="text-center">
                        <p class="celestial-grid-label">Total Daylight</p>
                        <p class="celestial-grid-value">${durText}</p>
                    </div>
                    <div class="text-center">
                        <p class="celestial-grid-label">Sunset</p>
                        <p class="celestial-grid-value">${setText}</p>
                        <div class="celestial-grid-sub-value" style="white-space: nowrap; color: #cbd5e1;">${duskText}</div>
                    </div>
                </div>
            `;

        const containerEl = container.querySelector('.metric-card');
        if(containerEl) SWMViewUtils.resetCardState(containerEl);

        const isSim = (typeof window.isSimulationMode !== 'undefined') ? window.isSimulationMode : false;
        const cardClass = (isSim) ? 'card-test' : ((status === 'fallback') ? 'card-fallback' : `card-${status}`);

        container.innerHTML = `
                <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg h-full flex flex-col justify-start min-h-card">
                    <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
                        <h3 class="text-xl font-semibold text-gray-200">☀️ Sun Data (Aurora Viewing)</h3>
                    </div>
                    <div class="flex-grow flex flex-col justify-center items-center">
                        ${celestialArcHTML}
                        ${gridContent}
                    </div>
                </div>
            `;
    }

    /**
     * Renders the Moon Data Card.
     * @param {Object} data - The full application state (containing .celestial).
     * @param {string} status - 'live', 'test', or 'fallback'.
     * @param {Date} simTime - Optional simulated time override.
     */
    function renderMoonCard(data, status = 'live', simTime = null) {
        const container = document.getElementById('moon-container');
        if (!container) return;

        const celestial = data.celestial || {};
        const times = celestial.times || {};
        const { moonrise, moonset } = times;
        
        // Use Simulated Time if provided, else Real Time
        const now = simTime || new Date();
        
        const pos = { altitude: celestial.moonAltitude || 0 };
        const { svgX, svgY } = getArcPosition(now, moonrise, moonset, pos);
        
        const altitude = pos.altitude;
        // Failsafe Visual Check
        const isUp = (altitude > -0.1);
        const pathColor = isUp ? '#9ca3af' : '#3b82f6';

        // [v5.3.0] Using SWMViewUtils for time formatting
        let riseText = moonrise ? SWMViewUtils.formatCelestialTime(moonrise) : 'N/A';
        let setText = moonset ? SWMViewUtils.formatCelestialTime(moonset) : 'N/A';
        
        const phaseText = celestial.moonPhaseName || "Calculating...";
        const icon = celestial.moonPhaseIcon || "🌑";
        const illum = (celestial.moonIllumination * 100).toFixed(0);

        const startX = 50 - 48;
        const endX = 50 + 48;
        const pathY = 50;
        const arcPath = `M ${startX} ${pathY} A 48 48 0 0 1 ${endX} ${pathY}`;
        const viewBox = `0 -10 100 60`;
        const safeAlt = isNaN(altitude) ? "N/A" : altitude.toFixed(1);

        const celestialArcHTML = `
                <div class="celestial-arc-container" style="width: 100%; max-width: 100%; margin-left: auto; margin-right: auto;">
                    <svg class="celestial-arc-svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
                        <path d="${arcPath}" class="celestial-arc-path" stroke="${pathColor}" stroke-opacity="${isUp ? 1 : 0.5}"/>
                        <line x1="0" y1="50" x2="100" y2="50" class="celestial-arc-horizon"/>
                        <text x="${startX}" y="54" text-anchor="start" fill="#6b7280" font-size="6">E</text>
                        <text x="50" y="54" text-anchor="middle" fill="#6b7280" font-size="6">S</text>
                        <text x="${endX}" y="54" text-anchor="end" fill="#6b7280" font-size="6">W</text>
                        <text x="${svgX}" y="${svgY}" class="celestial-icon" opacity="${isUp?1:0.6}" style="font-size:16px; fill:#e5e7eb;">${icon}</text>
                        <text x="${svgX}" y="${svgY+14}" text-anchor="middle" fill="#9ca3af" font-size="8">${safeAlt}°</text>
                    </svg>
                </div>
            `;

        const gridContent = `
                <div class="celestial-grid pt-2" style="padding-left: 0.5rem; padding-right: 0.5rem;">
                    <div class="text-center">
                        <p class="celestial-grid-label">Moonrise</p>
                        <p class="celestial-grid-value">${riseText}</p>
                        <div class="celestial-grid-sub-value invisible-placeholder">Dawn</div>
                    </div>
                    <div class="text-center">
                        <p class="celestial-grid-label">Phase</p>
                        <p class="celestial-grid-value"><span class="moon-phase-name">${phaseText}</span></p>
                        <div class="celestial-grid-sub-value" style="color: #cbd5e1;"><span class="moon-phase-illum">${illum}% Illum.</span></div>
                    </div>
                    <div class="text-center">
                        <p class="celestial-grid-label">Moonset</p>
                        <p class="celestial-grid-value">${setText}</p>
                        <div class="celestial-grid-sub-value invisible-placeholder">Dusk</div>
                    </div>
                </div>
            `;

        const containerEl = container.querySelector('.metric-card');
        if(containerEl) SWMViewUtils.resetCardState(containerEl);

        const isSim = (typeof window.isSimulationMode !== 'undefined') ? window.isSimulationMode : false;
        const cardClass = (isSim) ? 'card-test' : ((status === 'fallback') ? 'card-fallback' : `card-${status}`);

        container.innerHTML = `
                <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg h-full flex flex-col justify-start min-h-card">
                    <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
                        <h3 class="text-xl font-semibold text-gray-200">🌘 Moon Data (Interference)</h3>
                    </div>
                    <div class="flex-grow flex flex-col justify-center items-center">
                        ${celestialArcHTML}
                        ${gridContent}
                    </div>
                </div>
            `;
    }

    return {
        renderSunCard,
        renderMoonCard
    };

})();