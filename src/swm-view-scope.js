/**
 * ==========================================================================================
 * MODULE: SWM SCOPE VIEW
 * @file swm-view-scope.js
 * @version v6.4.2
 * @role Presentation Layer. Renders the Horizon Scope (North-Scope) Widget.
 * @dependencies swm-config.js, swm-view-utils.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - NO STATE MUTATION: Receives data, returns DOM updates.
 * - LAYERED DOM: Uses CSS transitions instead of SVG redraws.
 * - MODIFIED: Consumes auroraReachLat physics from Model [v6.4.0].
 * - MODIFIED: Refactored to accept explicit userGeoLocation argument [v6.4.1].
 * - FIXED: Restored Starfield & Grid Generation Logic dropped in previous refactor [v6.4.2].
 * ==========================================================================================
 */

const SWM_VIEW_SCOPE_VERSION = "v6.4.2";
const SWM_VIEW_SCOPE_BUILD_DT = "2025-12-16T17:10:00-05:00";

console.log("[INIT] swm-view-scope.js " + SWM_VIEW_SCOPE_VERSION + " (" + SWM_VIEW_SCOPE_BUILD_DT + ")");

const SWMViewScope = (function() {

    // --- INTERNAL STATE ---
    // (State is minimized; we rely on DOM inspection for robustness)
    
    // Constants from Reference Visuals
    const MAX_MOON_ALTITUDE_INTERP = 60; // Max altitude for interpolation

    // --- CONFIG HELPER ---
    const getScopeConfig = () => {
        if (typeof SCOPE_CONFIG !== 'undefined') {
            return SCOPE_CONFIG;
        }
        // Safe Fallback if Config not loaded
        return { HORIZON_START_LAT: 90, HORIZON_END_LAT: 20 };
    };

    // --- 1. DOM GENERATORS (RESTORED v6.4.2) ---

    /**
     * Checks if the widget needs initialization (stars/grid) and runs it.
     * Called on every render to ensure robustness against DOM updates.
     */
    function _ensureInitialized() {
        const starContainer = document.getElementById('stars-horizon');
        const gridContainer = document.getElementById('horizon-grid');

        if (starContainer && !starContainer.hasChildNodes()) {
            _generateStarField(starContainer, 50);
        }

        if (gridContainer && !gridContainer.hasChildNodes()) {
            _generateHorizonGrid(gridContainer);
        }
    }

    function _generateStarField(container, count) {
        container.innerHTML = ''; 
        for(let i=0; i<count; i++) {
            const star = document.createElement('div');
            star.className = 'star';
            const size = Math.random() * 2 + 0.5;
            star.style.width = `${size}px`;
            star.style.height = `${size}px`;
            star.style.left = `${Math.random() * 100}%`;
            star.style.top = `${Math.random() * 100}%`;
            star.style.opacity = Math.random() * 0.7 + 0.3;
            container.appendChild(star);
        }
    }

    function _generateHorizonGrid(container) {
        container.innerHTML = ''; 
        
        const conf = getScopeConfig();
        const startLat = conf.HORIZON_START_LAT;
        const endLat = conf.HORIZON_END_LAT;
        const range = startLat - endLat;

        for (let lat = startLat; lat >= endLat; lat -= 5) {
            const isMajor = lat % 10 === 0;
            const pct = ((startLat - lat) / range) * 100;
            
            const line = document.createElement('div');
            line.className = isMajor ? 'grid-line' : 'grid-line minor';
            line.style.top = `${pct}%`;
            
            if (isMajor) {
                const label = document.createElement('div');
                label.className = 'grid-label';
                label.textContent = `${lat}°`;
                // [POLISH] High contrast override (Gray-400 equivalent)
                label.style.color = 'rgba(255,255,255,0.6)'; 
                line.appendChild(label);
            }
            container.appendChild(line);
        }
    }

    // --- 2. HELPERS ---

    // [v6.3.0] Removed _getKpConfig (DRY Refactor - Logic moved to SWMViewUtils)

    /**
     * Calculates opacity 0.0 to 1.0 based on Solar Altitude.
     * Dark < 0 deg. Full Day > 6 deg.
     */
    function _calculateDaylightOpacity(sunAlt) {
        if (sunAlt <= 0) return 0; // Strictly zero opacity if sun is at or below horizon
        if (sunAlt >= 6) return 1; // Full day (using Civil Twilight angle)
        
        // Interpolate between 0 and 6 degrees (Civil Twilight)
        return sunAlt / 6;
    }

    // --- 3. MAIN RENDERER ---

    /**
     * Renders the Horizon Scope Widget.
     * @param {Object} data - The full application state (SWMModel.getData()).
     * @param {Object} userGeoLocation - Explicit geographic location for the "YOU" marker.
     */
    function render(data, userGeoLocation) {
        // 1. Robust Init (Self-Healing)
        _ensureInitialized();

        // 2. DOM Elements
        const curtain = document.getElementById('ui-curtain');
        const moonVeil = document.getElementById('ui-moon-veil');
        const dayVeil = document.getElementById('ui-daylight-veil');
        const marker = document.getElementById('ui-you-marker');
        const headerEl = document.getElementById('north-scope-header');
        const uiViewLabel = document.getElementById('ui-view-label');
        
        if (!curtain) return; // Guard clause if DOM not ready

        // 3. Extract Data
        const kp = parseFloat(data.kpIndex) || 0;
        const celestial = data.celestial || {};
        const sunAlt = celestial.sunAltitude || -90;
        const moonIllum = celestial.moonIllumination || 0; // 0.0 to 1.0
        const moonAlt = celestial.moonAltitude || -90; // Defined locally for clarity
        
        // 4. Update Header Status (Visual Polish)
        if (headerEl) {
            let statusText = "DARK SKY";
            // [POLISH] Update default dark status to Gray-400 for consistency
            let statusColor = "text-gray-400";
            
            // Determine Twilight/Daylight Status
            if (sunAlt > 6) { 
                statusText = "DAYLIGHT"; statusColor = "text-yellow-400";
            } else if (sunAlt > -6) {
                // Civil Twilight (Dawn/Dusk)
                statusText = "TWILIGHT"; statusColor = "text-orange-300";
            }
            
            // Overwrite status for MOONLIGHT ONLY if the moon is UP AND bright
            if (statusText === "DARK SKY" || statusText === "TWILIGHT") {
                if (moonAlt > 0 && moonIllum > 0.5) {
                    statusText = "MOONLIGHT"; statusColor = "text-blue-200";
                }
            }
            
            headerEl.textContent = statusText;
            // Floating Label Style
            headerEl.className = `scope-label top-label ${statusColor}`;
        }

        // 5. Render Aurora Curtain
        const conf = getScopeConfig();
        const startLat = conf.HORIZON_START_LAT;
        const endLat = conf.HORIZON_END_LAT;
        const range = startLat - endLat;

        // Logic: Physics moved to Model [v6.4.0]
        const reachLat = data.auroraReachLat || 66.5;

        const distFromTop = startLat - reachLat;
        let heightPct = (distFromTop / range) * 100;
        heightPct = Math.max(0, Math.min(100, heightPct));
        
        // [v6.3.0] DRY Refactor: Use SWMViewUtils for Color Logic
        const kpInfo = (typeof SWMViewUtils !== 'undefined') 
            ? SWMViewUtils.getKpInformation(kp) 
            : { colorConstantName: "COLOR_UNDEFINED_MEDIUM_GRAY" };

        const colorKey = kpInfo.colorConstantName || "COLOR_UNDEFINED_MEDIUM_GRAY";
        const baseColor = (typeof KPI_COLOR_MAP !== 'undefined') ? KPI_COLOR_MAP[colorKey] : "rgb(34, 197, 94)";

        curtain.style.height = `${heightPct}%`;
        curtain.style.background = `linear-gradient(to bottom, ${baseColor}, rgba(0,0,0,0))`;

        // 6. Render Veils (Atmosphere)
        
        // Moon Veil Logic (Interpolated Opacity)
        const isMoonUp = (moonAlt > 0);
        const isSignificantIllum = (moonIllum > 0.05);

        let moonOpacity = 0;
        if (isMoonUp && isSignificantIllum) {
            // Altitude Factor: Interpolate from 0 to 1 between 0 and 60 degrees.
            const altFactor = Math.min(1, moonAlt / MAX_MOON_ALTITUDE_INTERP);

            // Base Illumination Opacity (Max 0.7)
            const baseIllumOpacity = moonIllum * 0.7;
            
            // Final Opacity is modulated by altitude
            moonOpacity = baseIllumOpacity * altFactor;
        }

        if (moonVeil) moonVeil.style.opacity = moonOpacity;

        // Sun: Driven by Altitude
        const dayOpacity = _calculateDaylightOpacity(sunAlt);
        if (dayVeil) dayVeil.style.opacity = dayOpacity;

        // 7. Update Star Visibility
        // Stars fade out as sun or moon gets bright
        let starVis = 1.0;
        if (dayOpacity > 0) starVis -= dayOpacity; // Sun overpowers everything
        if (moonOpacity > 0) starVis -= (moonOpacity * 0.8);
        starVis = Math.max(0, starVis);
        
        const starEl = document.getElementById('stars-horizon');
        if (starEl) starEl.style.opacity = starVis;

        // 8. Update You Marker (RESTORED Ironclad Logic v6.4.2)
        // [IRONCLAD] Use explicit userGeoLocation argument instead of global
        if (userGeoLocation && userGeoLocation.latitude !== undefined && marker) {
            // Show marker
            marker.style.display = 'block';
            
            // NOTE: marker uses Geographic Latitude vs Aurora uses Geomagnetic Reach
            // We compare them on the same visual scale (Latitude degrees) to show proximity.
            const userLat = Math.abs(userGeoLocation.latitude);
            const clampedLat = Math.max(endLat, Math.min(startLat, userLat));
            const markerPct = ((startLat - clampedLat) / range) * 100;
            
            marker.style.top = `${markerPct}%`;
            marker.textContent = `YOU (${userLat.toFixed(1)}°${userGeoLocation.latitude >= 0 ? 'N' : 'S'})`;
        } else if (marker) {
            // Hide marker if no location provided
            marker.style.display = 'none';
        }

        // 9. Update View Label (Dynamic)
        if (uiViewLabel) {
            const orient = (userGeoLocation && userGeoLocation.latitude >= 0) ? "NORTH" : "SOUTH";
            uiViewLabel.textContent = `${orient} VIEW`;
            uiViewLabel.className = 'scope-label bottom-label';
            uiViewLabel.removeAttribute('style'); // Clear legacy styles
        }
    }

    return {
        render
    };

})();