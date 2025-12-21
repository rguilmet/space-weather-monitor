/**
 * ==========================================================================================
 * MODULE: CME STRATEGIC VIEW
 * @file cme-view.js
 * @version v6.10.0
 * @role Presentation Layer. Renders the Strategic Radar (Dual SVG) & Shockwave Physics.
 * @dependencies swm-config.js, swm-model.js, swm-view-utils.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - PURE VISUALS: No text data rendering (moved to Telemetry View).
 * - SVG ARCHITECTURE: Uses SVG paths for Wedges, Bow Shocks, and SMIL for Shockwaves.
 * - MODIFIED: Refactored Kp Color Logic to use SWMViewUtils [v6.10.0].
 * ==========================================================================================
 */

const CME_VIEW_VERSION = "v6.10.0";
const CME_VIEW_BUILD_DT = "2025-12-16T07:38:00-05:00";

console.log("[INIT] cme-view.js " + CME_VIEW_VERSION + " (" + CME_VIEW_BUILD_DT + ")");

const CMEView = (function() {
    
    // --- INTERNAL STATE ---
    let isInitialized = false;

    // --- CONFIG SHORTCUTS ---
    // Safely access geometry from config or fallback if missing
    const getGeo = () => {
        if (typeof CME_CONFIG !== 'undefined' && CME_CONFIG.CONSTANTS && CME_CONFIG.CONSTANTS.RADAR_GEOMETRY) {
            return CME_CONFIG.CONSTANTS.RADAR_GEOMETRY;
        }
        return { 
            SUN_X: 65, 
            EARTH_X: 750, 
            ECLIPTIC_CENTER_Y: 150, 
            MERIDIONAL_CENTER_Y: 75,
            SUN_RADIUS_PX: 25,
            MAX_DIST_PX: 900
        };
    };

    // --- 1. SETUP & INIT ---

    function setup(eventHandlers) {
        if (isInitialized) return;

        // Generate Starfields for Radar Backgrounds
        const eclipticStars = document.getElementById('stars-ecliptic');
        const meridionalStars = document.getElementById('stars-meridional');
        if (eclipticStars) _generateStars(eclipticStars, 30);
        if (meridionalStars) _generateStars(meridionalStars, 20);

        isInitialized = true;
    }

    function _generateStars(container, count) {
        container.innerHTML = '';
        for(let i=0; i<count; i++) {
            const star = document.createElement('div');
            star.className = 'star';
            const size = Math.random() * 2 + 0.5;
            star.style.width = `${size}px`;
            star.style.height = `${size}px`;
            star.style.left = `${Math.random() * 100}%`;
            star.style.top = `${Math.random() * 100}%`;
            // Increased opacity range for brighter stars (0.5 - 1.0)
            star.style.opacity = Math.random() * 0.5 + 0.5;
            container.appendChild(star);
        }
    }

    // --- 2. HELPERS ---

    function _rgbToRgba(rgb, alpha) {
        if (!rgb) return `rgba(156, 163, 184, ${alpha})`;
        if (rgb.startsWith('#')) {
            const r = parseInt(rgb.slice(1, 3), 16);
            const g = parseInt(rgb.slice(3, 5), 16);
            const b = parseInt(rgb.slice(5, 7), 16);
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
        return rgb.replace("rgb", "rgba").replace(")", `, ${alpha})`);
    }

    // Helper to force Sun Elements to top of Z-Index
    function _raiseSunElements(svgId) {
        const svg = document.getElementById(svgId);
        if (!svg) return;

        // Select specific Sun elements by their unique attributes used in Chassis
        const sunGlow = svg.querySelector('circle[filter*="sunGlow"]');
        const sunBody = svg.querySelector('circle[fill*="gradSun"]');
        
        // Appending them to the SVG moves them to the end of the child list,
        // causing them to be rendered LAST (on top of wedges).
        if (sunGlow) svg.appendChild(sunGlow);
        if (sunBody) svg.appendChild(sunBody);
    }

    // --- 3. MAIN RENDERER ---

    /**
     * Renders the CME Radar Visuals.
     * @param {Object} state - The CME Model State.
     * @param {Object} physicsData - Optional physics snapshot (contains magnetopauseDist).
     */
    function render(state, physicsData) {
        if (!isInitialized) setup();

        const record = state.currentRecord;
        const GEO = getGeo();
        
        // --- 2. PHYSICS PRE-CALCULATION (Magnetopause Standoff) ---
        // Prefer injected physicsData, fallback to model poll, then default
        let distRe = 10;
        if (physicsData && physicsData.magnetopauseDist) {
            distRe = physicsData.magnetopauseDist;
        } else if (typeof SWMModel !== 'undefined') {
            const swmData = SWMModel.getData();
            distRe = swmData.magnetopauseDist || 10;
        }
        
        // Calculate Pixel Offset for Bow Shock (Matching _drawBowshock scaling)
        const offsetPx = Math.max(5, distRe * 3.0); 
        const bowShockX = GEO.EARTH_X - offsetPx;

        // --- 3. VISUAL IMPACT CALIBRATION (v6.7.2) ---
        // Mapping: Time (Start->Arrival) = Visual (Surface->BowShock)
        const SUN_RADIUS_PX = GEO.SUN_RADIUS_PX || 25; // Centralized Config
        const visualSunSurfaceX = GEO.SUN_X + SUN_RADIUS_PX;
        const totalVisualDistance = bowShockX - visualSunSurfaceX;

        // --- 4. VISUAL RENDER LOGIC ---
        if (!record) {
            _renderEmptyState(distRe);
            _renderIntelCard(null); // Clear Intel Panel
            return;
        }

        // Render Intel Panel
        _renderIntelCard(record);

        // Determine Color based on Forecast Kp
        let kpVal = 0;
        if (record.forecast) {
            kpVal = record.forecast.kpMax || record.forecast.kpMin || 0;
        }
        
        // [v6.10.0] DRY Refactor: Use SWMViewUtils for Color Logic
        const kpInfo = (typeof SWMViewUtils !== 'undefined') 
            ? SWMViewUtils.getKpInformation(kpVal) 
            : { colorConstantName: "COLOR_UNDEFINED_MEDIUM_GRAY" };

        const colorKey = kpInfo.colorConstantName || "COLOR_UNDEFINED_MEDIUM_GRAY";
        const colorStr = (typeof KPI_COLOR_MAP !== 'undefined') ? KPI_COLOR_MAP[colorKey] : "#9ca3af";

        // Pre-calculate Transit Progress
        let transitProgress = 0;
        let bowShockArrivalTime = record.arrivalTime; // Default to record arrival

        if (record.startTime && record.arrivalTime) {
            const start = new Date(record.startTime).getTime();
            const arr = new Date(record.arrivalTime).getTime();
            const now = (state.overrideTime || new Date()).getTime();
            
            // Raw progress calculation (0 to 1 over full duration)
            // Note: Data Model calculates duration from Surface to Magnetopause Impact.
            // Visuals now map this 0-1 directly to Surface -> Visual Magnetopause.
            transitProgress = (now - start) / (arr - start);
            
            // Label Target is effectively Earth Arrival now (which aligns with Bow Shock Impact)
            bowShockArrivalTime = record.arrivalTime;
        }

        // Draw Radar Wedges
        if (record.geometry) {
            _drawWedge('svg-ecliptic', record.geometry, false, colorStr);
            _drawWedge('svg-meridional', record.geometry, true, colorStr);
            _updateShadows(record.geometry);
            
            // Draw Transit Arcs (Wavefronts)
            const simTime = state.overrideTime || new Date();
            
            // Pass totalVisualDistance to scale the radius correctly
            // Pass bowShockX for label clamping logic
            _drawTransitArc('svg-ecliptic', record, GEO.SUN_X, GEO.ECLIPTIC_CENTER_Y, GEO.EARTH_X, simTime, false, colorStr, bowShockArrivalTime, totalVisualDistance, bowShockX);
            _drawTransitArc('svg-meridional', record, GEO.SUN_X, GEO.MERIDIONAL_CENTER_Y, GEO.EARTH_X, simTime, true, colorStr, bowShockArrivalTime, totalVisualDistance, bowShockX);

        } else {
            _clearWedges();
        }

        // Draw Physics Overlays (Bow Shock & Magnetotail)
        _drawBowshock('bowshock-ecliptic', distRe, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
        _drawBowshock('bowshock-meridional', distRe, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
        
        _drawMagnetotail('magnetotail-ecliptic', GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
        _drawMagnetotail('magnetotail-meridional', GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);

        // --- 5. SHOCKWAVE TRIGGER LOGIC (v6.7.2) ---
        // Trigger visual impact when progress reaches 1.0 (Arrival Time = Bow Shock Hit)
        const type = record.impactType || "MISS";
        const isHit = type.includes("DIRECT") || type.includes("GLANCING") || type.includes("HIT");
        
        if (isHit && transitProgress >= 1.0) {
            // Draw rings originating from EARTH CENTER (visual origin of shock response)
            // Note: Visuals aligned to look best at Earth X, but mathematically triggered by Bow Shock time
            _drawShockwave('svg-ecliptic', record, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
            _drawShockwave('svg-meridional', record, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
        } else {
            _clearShockwaves();
        }
        
        // --- 6. Z-INDEX CORRECTION ---
        // Force Sun to stay on top of the newly drawn wedges
        _raiseSunElements('svg-ecliptic');
        _raiseSunElements('svg-meridional');
        
        // --- 7. LEGACY INFO CARD COLOR UPDATE ---
        const typeEl = document.getElementById('ui-type');
        if (typeEl) {
            typeEl.textContent = type;
            if (type === 'DIRECT') typeEl.style.color = "var(--accent-red)";
            else if (type === 'GLANCING') typeEl.style.color = "var(--accent-orange)";
            else if (type.includes("GEOMETRIC") || type.includes("POTENTIAL")) typeEl.style.color = "var(--accent-yellow)";
            else typeEl.style.color = "var(--text-muted)";
        }
    }

    function _renderEmptyState(distRe = 10) {
        const GEO = getGeo();
        _clearWedges();
        _drawBowshock('bowshock-ecliptic', distRe, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
        _drawBowshock('bowshock-meridional', distRe, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
        _clearShockwaves();
        
        // Maintain Z-Index even in empty state
        _raiseSunElements('svg-ecliptic');
        _raiseSunElements('svg-meridional');
    }

    // --- INTEL PANEL RENDERER ---
    function _renderIntelCard(record) {
        const container = document.getElementById('cme-intel-panel');
        if (!container) return;

        if (!record) {
            // [POLISH] High contrast gray-400
            container.innerHTML = '<div class="text-xs text-gray-400 italic text-center py-2 h-full flex items-center justify-center">No Target Selected</div>';
            return;
        }

        const id = record.activityID || "UNKNOWN_ID";
        const link = record.link || "#";
        const source = record.sourceLocation || "Unknown Source";
        const note = record.note || "No analyst notes available.";

        // [POLISH] Labels text-gray-400, Values text-gray-300
        container.innerHTML = `
            <div class="flex justify-between items-center border-b border-gray-800 pb-2 mb-1">
                <div class="flex items-center gap-3">
                    <a href="${link}" target="_blank" class="px-2 py-1 bg-blue-900/30 border border-blue-800 text-blue-400 text-xs font-mono rounded hover:bg-blue-800 hover:text-white transition-colors flex items-center gap-1" title="Open NASA DONKI Data">
                        ${id} <span class="opacity-50">↗</span>
                    </a>
                    <span class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">SOURCE: <span class="text-gray-300 font-mono">${source}</span></span>
                </div>
                <div class="text-[9px] text-gray-400 font-mono uppercase tracking-widest">ANALYST LOG</div>
            </div>
            <div class="text-[10px] font-mono text-gray-300 leading-snug overflow-y-auto max-h-[60px] p-2 bg-black/20 rounded border border-white/5 shadow-inner">
                ${note}
            </div>
        `;
    }

    // --- 4. SVG DRAWING LOGIC ---

    function _clearWedges() {
        document.querySelectorAll('.wedge-path, .wedge-line, .transit-arc, .transit-label, .transit-tether').forEach(el => el.remove());
    }

    function _clearShockwaves() {
        document.querySelectorAll('.shockwave-ring').forEach(el => el.remove());
    }

    function _drawWedge(svgId, geo, isMeridional, colorStr) {
        const svg = document.getElementById(svgId);
        if (!svg) return;

        // Clean previous specific to this SVG
        const existing = svg.querySelectorAll('.wedge-path, .wedge-line');
        existing.forEach(e => e.remove());

        const GEO = getGeo();
        const sunX = GEO.SUN_X; 
        const centerY = isMeridional ? GEO.MERIDIONAL_CENTER_Y : GEO.ECLIPTIC_CENTER_Y;
        const maxDist = GEO.MAX_DIST_PX || 900; // Centralized Config
        
        const angle = geo.halfAngle;
        const offsetDeg = isMeridional ? -geo.latitude : -geo.longitude; 
        
        const radius = maxDist - sunX; 
        
        const startAngleRad = (offsetDeg - angle) * (Math.PI / 180);
        const endAngleRad = (offsetDeg + angle) * (Math.PI / 180);
        const centerAngleRad = offsetDeg * (Math.PI / 180);

        const x1 = sunX + radius * Math.cos(startAngleRad);
        const y1 = centerY + radius * Math.sin(startAngleRad);
        const x2 = sunX + radius * Math.cos(endAngleRad);
        const y2 = centerY + radius * Math.sin(endAngleRad);
        const xc = sunX + radius * Math.cos(centerAngleRad);
        const yc = centerY + radius * Math.sin(centerAngleRad);

        const d = `M ${sunX} ${centerY} L ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2} Z`;

        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("class", "wedge-path");
        path.setAttribute("d", d);
        path.setAttribute("fill", _rgbToRgba(colorStr, 0.35));
        path.setAttribute("stroke", "none");
        
        const ref = isMeridional ? document.getElementById('magnetotail-meridional') : document.getElementById('magnetotail-ecliptic');
        svg.insertBefore(path, ref); 

        // Dashed Center Line
        const lineC = document.createElementNS("http://www.w3.org/2000/svg", "line");
        lineC.setAttribute("x1", sunX); lineC.setAttribute("y1", centerY);
        lineC.setAttribute("x2", xc); lineC.setAttribute("y2", yc);
        lineC.setAttribute("class", "wedge-line center");
        svg.insertBefore(lineC, ref);

        // Boundary Lines
        const line1 = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line1.setAttribute("x1", sunX); line1.setAttribute("y1", centerY);
        line1.setAttribute("x2", x1); line1.setAttribute("y2", y1);
        line1.setAttribute("class", "wedge-line");
        svg.insertBefore(line1, ref);

        const line2 = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line2.setAttribute("x1", sunX); line2.setAttribute("y1", centerY);
        line2.setAttribute("x2", x2); line2.setAttribute("y2", y2);
        line2.setAttribute("class", "wedge-line");
        svg.insertBefore(line2, ref);
    }

    /**
     * Draws the Transit Arc (Wavefront) and Label.
     * Updated v6.7.4: Dynamic Label (Lead/Trail), Removed Tether, Fixed Visibility & Impact Clamping.
     */
    function _drawTransitArc(svgId, record, sunX, centerY, earthX, simTime, isMeridional, colorStr, targetImpactTime, totalVisualDistance, bowShockX) {
        const svg = document.getElementById(svgId);
        if (!svg) return;

        const existing = svg.querySelectorAll('.transit-arc, .transit-label, .transit-tether');
        existing.forEach(e => e.remove());

        if (!record.startTime || !record.arrivalTime) return;

        const start = new Date(record.startTime).getTime();
        const arr = new Date(record.arrivalTime).getTime();
        const now = simTime.getTime();

        if (now < start) return; 

        let progress = (now - start) / (arr - start);
        if (progress > 1.2) return; 
        
        // --- CALIBRATED RADIUS LOGIC ---
        const GEO = getGeo();
        const SUN_RADIUS_PX = GEO.SUN_RADIUS_PX || 25; // Centralized Config
        
        let currentRadius = Math.max(SUN_RADIUS_PX, SUN_RADIUS_PX + (totalVisualDistance * progress));
        if (currentRadius < SUN_RADIUS_PX) currentRadius = SUN_RADIUS_PX;

        const geo = record.geometry;
        const angle = geo.halfAngle;
        const offsetDeg = isMeridional ? -geo.latitude : -geo.longitude;
        const centerAngleRad = offsetDeg * (Math.PI / 180);

        const startAngleRad = (offsetDeg - angle) * (Math.PI / 180);
        const endAngleRad = (offsetDeg + angle) * (Math.PI / 180);

        const x1 = sunX + currentRadius * Math.cos(startAngleRad);
        const y1 = centerY + currentRadius * Math.sin(startAngleRad);
        const x2 = sunX + currentRadius * Math.cos(endAngleRad);
        const y2 = centerY + currentRadius * Math.sin(endAngleRad);

        // Arc Path
        const d = `M ${x1} ${y1} A ${currentRadius} ${currentRadius} 0 0 1 ${x2} ${y2}`;

        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("class", "transit-arc");
        path.setAttribute("d", d);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", _rgbToRgba(colorStr, 0.9)); 
        path.setAttribute("stroke-width", "2");
        path.setAttribute("stroke-linecap", "round");
        path.style.filter = `drop-shadow(0 0 4px ${colorStr})`;

        const ref = isMeridional ? document.getElementById('magnetotail-meridional') : document.getElementById('magnetotail-ecliptic');
        svg.insertBefore(path, ref);

        // --- DYNAMIC LABEL LOGIC (v6.7.4) ---
        
        // 1. Calculate Geometric Nose
        const dx = Math.cos(centerAngleRad);
        const dy = Math.sin(centerAngleRad);
        const noseX = sunX + currentRadius * dx;
        const noseY = centerY + currentRadius * dy;

        // 2. Identify Threat Status
        const type = record.impactType || "MISS";
        const isThreat = type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT');

        let lx, ly, anchor;

        if (isThreat) {
            // SNAP TO CENTER AXIS (Sun-Earth Line)
            ly = centerY; // Center Y is the axis
            
            // LEAD vs TRAIL Logic based on distance from Sun
            // Threshold = 80px (enough room for text)
            if (currentRadius < 80) {
                // LEAD: In front of the wave
                lx = noseX + 10;
                anchor = 'start';
            } else {
                // TRAIL: Behind the wave (Clamps naturally at Bow Shock)
                lx = noseX - 10;
                anchor = 'end';
                
                // [FIX 2] Hard Clamp at Bow Shock
                // Prevent label from crossing into magnetosphere
                if (bowShockX) {
                    const labelLimitX = bowShockX - 15;
                    lx = Math.min(lx, labelLimitX);
                }
            }
        } else {
            // MISS: Retain Off-Axis Logic (Corner Exclusion)
            const padX = 40; 
            const padY = 15; 
            const viewW = 800;
            const viewH = centerY * 2; 

            let tMax = 9999;
            if (dx > 0.001) tMax = Math.min(tMax, (viewW - padX - sunX) / dx);
            if (Math.abs(dy) > 0.001) {
                if (dy > 0) tMax = Math.min(tMax, (viewH - padY - centerY) / dy);
                else tMax = Math.min(tMax, (padY - centerY) / dy);
            }

            // Corner Exclusion
            const BADGE_LEFT_X = 650;
            const BADGE_BOTTOM_Y = 40;
            const tentativeX = sunX + tMax * dx;
            const tentativeY = centerY + tMax * dy;

            if (tentativeX > BADGE_LEFT_X && tentativeY < BADGE_BOTTOM_Y) {
                let tLeft = 9999;
                if (dx > 0.001) tLeft = (BADGE_LEFT_X - sunX) / dx;
                let tBottom = 9999;
                if (dy < -0.001) tBottom = (BADGE_BOTTOM_Y - centerY) / dy;
                const tCorner = Math.min(tLeft, tBottom);
                if (tCorner > 0) tMax = Math.min(tMax, tCorner);
            }

            const idealLabelR = currentRadius - 15; 
            let labelR = Math.min(idealLabelR, tMax);
            labelR = Math.max(sunX + 25, labelR);

            lx = sunX + labelR * dx;
            ly = centerY + labelR * dy;
            anchor = 'middle'; // Default for off-axis
        }

        // 3. Draw Label
        // [FIX 1] Always draw if arc exists (removed >30 check)
        // Calculate Time Left
        const impactTime = targetImpactTime ? new Date(targetImpactTime).getTime() : arr;
        const hoursLeft = (impactTime - now) / 36e5;
        const sign = hoursLeft >= 0 ? '-' : '+';
        const labelText = `T${sign}${Math.abs(hoursLeft).toFixed(1)}`;

        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("x", lx);
        text.setAttribute("y", ly);
        text.setAttribute("class", "transit-label");
        text.setAttribute("text-anchor", anchor);
        text.setAttribute("dominant-baseline", "middle");
        text.setAttribute("fill", "#ffffff");
        text.setAttribute("font-size", "14"); 
        text.setAttribute("font-weight", "900");
        text.setAttribute("font-family", "monospace");
        text.style.textShadow = "0px 0px 4px rgba(0,0,0,0.8)";
        
        text.textContent = labelText;
        svg.appendChild(text);
    }

    function _updateShadows(geo) {
        const hitEcliptic = Math.abs(geo.longitude) < geo.halfAngle;
        const hitMeridional = Math.abs(geo.latitude) < geo.halfAngle;
        const showShadow = hitEcliptic && hitMeridional;

        const tailE = document.getElementById('magnetotail-ecliptic');
        const tailM = document.getElementById('magnetotail-meridional');
        
        if (tailE) tailE.style.opacity = showShadow ? 1 : 0;
        if (tailM) tailM.style.opacity = showShadow ? 1 : 0;
    }

    function _drawBowshock(id, distRe, earthX, centerY) {
        const pathEl = document.getElementById(id);
        if(!pathEl) return;
        
        const offsetPx = Math.max(5, distRe * 3.0); 
        const bowX = earthX - offsetPx;
        const spread = 25;
        
        const d = `M ${earthX} ${centerY - spread} Q ${bowX} ${centerY} ${earthX} ${centerY + spread}`;
        pathEl.setAttribute("d", d);
        
        if(distRe < 6.6) pathEl.classList.add('breach');
        else pathEl.classList.remove('breach');
    }

    function _drawMagnetotail(id, earthX, centerY) {
        const pathEl = document.getElementById(id);
        if(!pathEl) return;
        const tailLen = 100;
        const spread = 12; 
        
        const d = `M ${earthX} ${centerY - spread} L ${earthX + tailLen} ${centerY - spread * 1.5} L ${earthX + tailLen} ${centerY + spread * 1.5} L ${earthX} ${centerY + spread} Z`;
        pathEl.setAttribute("d", d);
    }

    function _drawShockwave(svgId, record, earthX, centerY) {
        const svg = document.getElementById(svgId);
        if (!svg) return;

        const existing = svg.querySelectorAll('.shockwave-ring');
        existing.forEach(e => e.remove());

        const type = record.impactType;
        let color = '#94a3b8'; // default
        if (type === 'DIRECT') color = '#ef4444';
        else if (type === 'GLANCING') color = '#f97316';
        else if (type.includes("HIT")) color = '#facc15';

        const shockX = earthX;
        const earthY = centerY;

        for (let i = 0; i < 3; i++) {
            const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            circle.setAttribute("cx", shockX);
            circle.setAttribute("cy", earthY);
            circle.setAttribute("r", "10");
            circle.setAttribute("fill", "none");
            circle.setAttribute("stroke", color);
            circle.setAttribute("stroke-width", "2");
            circle.setAttribute("class", "shockwave-ring");
            
            const animR = document.createElementNS("http://www.w3.org/2000/svg", "animate");
            animR.setAttribute("attributeName", "r");
            animR.setAttribute("from", "10");
            animR.setAttribute("to", "60");
            animR.setAttribute("dur", "2s");
            animR.setAttribute("begin", `${i * 0.5}s`);
            animR.setAttribute("repeatCount", "indefinite");
            
            const animOp = document.createElementNS("http://www.w3.org/2000/svg", "animate");
            animOp.setAttribute("attributeName", "opacity");
            animOp.setAttribute("from", "1");
            animOp.setAttribute("to", "0");
            animOp.setAttribute("dur", "2s");
            animOp.setAttribute("begin", `${i * 0.5}s`);
            animOp.setAttribute("repeatCount", "indefinite");

            circle.appendChild(animR);
            circle.appendChild(animOp);
            
            const ref = svg.querySelector('.bowshock-path');
            svg.insertBefore(circle, ref);
        }
    }

    return { 
        setup, 
        render 
    };
})();