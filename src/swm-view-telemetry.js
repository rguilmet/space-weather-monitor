/**
 * ==========================================================================================
 * MODULE: SWM TELEMETRY VIEW
 * @file swm-view-telemetry.js
 * @version v5.13.1
 * @role Presentation Layer. Renders Tactical HUD, Data Cards, Sparklines, and AI Text.
 * @dependencies swm-config.js, marked.min.js (optional), swm-view-utils.js (New)
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - NO STATE MUTATION: Receives data, returns DOM updates.
 * - HIGH FIDELITY: Maintains compressed 2-column grid for mobile density.
 * - MODIFIED: Refactored to use SWMViewUtils for Time/Date formatting [v5.12.0].
 * - MODIFIED: Added Standardized Build Timestamp & Logging [v5.12.0].
 * - MODIFIED: Consolidated Solar Card Logic for visual consistency [v5.13.0].
 * - MODIFIED: Refactored renderTacticalHUD to accept explicit geomagneticLat argument [v5.13.1].
 * ==========================================================================================
 */

const SWM_VIEW_TELEMETRY_VERSION = "v5.13.1";
const SWM_VIEW_TELEMETRY_BUILD_DT = "2025-12-16T16:30:00-05:00";

console.log("[INIT] swm-view-telemetry.js " + SWM_VIEW_TELEMETRY_VERSION + " (" + SWM_VIEW_TELEMETRY_BUILD_DT + ")");

const SWMViewTelemetry = (function() {

    // --- 1. FORMATTING & HELPERS ---

    // [v5.12.0] Time helpers moved to SWMViewUtils. 
    // Internal functions `getLocalTimezoneLabel`, `formatTimeUTC`, `formatTimeLocal`, 
    // `formatCelestialTime`, and `_formatShortDate` have been removed to eliminate duplication.

    /**
     * Smart Abbreviation Helper for CME Types
     * Removes parenthetical details (e.g., "(ANALYSIS)") for display cleanliness.
     */
    function _sanitizeType(rawType) {
        if (!rawType) return "UNKNOWN";
        // Remove content in parenthesis and trim whitespace
        return rawType.replace(/\s*\(.*?\)\s*/g, '').trim();
    }

    /**
     * Parses raw AI text into stylized HTML using Marked (if available) + Custom Regex.
     * Handles Markdown bold, bullets, specific headers, dynamic time tags, and Visual Conditioning.
     * @param {string} rawText - The raw output from the LLM.
     * @returns {string} HTML string.
     */
    function parseSmartText(rawText) {
        if (!rawText) return '<span class="text-gray-400 italic">Waiting for analysis stream...</span>';
        
        let html = rawText;

        // 1. Markdown Processing (Robustness Check)
        if (typeof marked !== 'undefined' && typeof marked.parse === 'function') {
            try {
                html = marked.parse(rawText);
            } catch (e) {
                console.warn("Markdown parsing failed, falling back to raw.", e);
                html = html.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
            }
        } else {
            // Fallback if marked library is missing
            html = html.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
        }

        // 2. Format Headers (STATUS, ASSESSMENT, OUTLOOK)
        const headerClasses = "text-xs-caps font-bold tracking-widest block mt-4 mb-2 border-b border-gray-700 pb-1";
        
        html = html.replace(/(?:<p>)?(?:<strong>)?\s*(STATUS)\s*(?:<\/strong>)?\s*:\s*/gim, 
            `<span class="${headerClasses} text-blue-400">STATUS</span>`);
        
        html = html.replace(/(?:<p>)?(?:<strong>)?\s*(ASSESSMENT)\s*(?:<\/strong>)?\s*:\s*/gim, 
            `<span class="${headerClasses} text-purple-400">ASSESSMENT</span>`);
        
        html = html.replace(/(?:<p>)?(?:<strong>)?\s*(OUTLOOK)\s*(?:<\/strong>)?\s*:\s*/gim, 
            `<span class="${headerClasses} text-green-400">OUTLOOK</span>`);

        // 3. Visual Conditioning (Gamification of Status Keywords)
        const makeSpan = (cls) => `<span class="${cls}">$1</span>`;

        // Green Status
        html = html.replace(/\b(GREEN|QUIET|NOMINAL)\b(?![^<]*>)/gi, 
            makeSpan('text-green-400 font-extrabold text-lg tracking-wider'));
        
        // Yellow/Orange Status
        html = html.replace(/\b(YELLOW|UNSETTLED|ACTIVE)\b(?![^<]*>)/gi, 
            makeSpan('text-yellow-400 font-extrabold text-lg tracking-wider'));
        
        // Red Status
        html = html.replace(/\b(RED|STORM|SEVERE|CRITICAL)\b(?![^<]*>)/gi, 
            makeSpan('text-red-500 font-extrabold text-xl tracking-wider'));

        // 4. Format Dynamic Time Tags ||TIME:ISO||
        html = html.replace(/\|\|\s*TIME\s*:\s*(.*?)\s*\|\|/gi, 
            `<span class="dynamic-time text-blue-300 font-mono border-b border-blue-900 border-dotted cursor-help" data-ts="$1" title="$1">Loading Time...</span>`);

        // 5. Final Cleanup / Manual Bold Fallback
        html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

        return html;
    }

    // [v5.13.0] Solar Helper: Log Scale for Flux
    function _fluxToPercent(flux) {
        if (!flux || flux <= 0) return 0;
        const logVal = Math.log10(flux);
        const minLog = -8; // A
        const maxLog = -3; // X10
        let pct = (logVal - minLog) / (maxLog - minLog) * 100;
        return Math.max(0, Math.min(100, pct));
    }

    // [v5.13.0] Solar Helper: Color Mapping
    function _getSolarColorInfo(cls) {
        if (!cls) return { hex: "#94a3b8", text: "text-gray-400", bg: "bg-gray-500" };
        if (cls.startsWith('X')) return { hex: "#f87171", text: "text-red-400", bg: "bg-red-500" };
        if (cls.startsWith('M')) return { hex: "#fb923c", text: "text-orange-400", bg: "bg-orange-500" };
        if (cls.startsWith('C')) return { hex: "#facc15", text: "text-yellow-400", bg: "bg-yellow-400" };
        if (cls.startsWith('B')) return { hex: "#60a5fa", text: "text-blue-400", bg: "bg-blue-500" };
        return { hex: "#3b82f6", text: "text-blue-500", bg: "bg-blue-500" }; // A Class
    }

    // Attach to window for legacy controller support
    window.parseSmartText = parseSmartText;

    // --- 3. SVG GENERATORS ---

    function generateSparklineSVG(data, color, title, fixedMin = null, fixedMax = null, metricKey = '') {
        if (!Array.isArray(data) || data.length < 2) return '';

        let sampledData = data;
        
        // VISUAL DOWNSAMPLING
        const TARGET_POINTS = 300;
        if (data.length > TARGET_POINTS) {
            sampledData = [];
            const step = data.length / TARGET_POINTS;
            
            for (let i = 0; i < TARGET_POINTS; i++) {
                const startIdx = Math.floor(i * step);
                const endIdx = Math.floor((i + 1) * step);
                const slice = data.slice(startIdx, endIdx);
                
                if (slice.length > 0) {
                    const maxVal = Math.max(...slice);
                    sampledData.push(maxVal);
                } else if (startIdx < data.length) {
                    sampledData.push(data[startIdx]);
                }
            }
        }

        const config = SPARKLINE_CONFIG[metricKey];
        let min = Math.min(...sampledData);
        let max = Math.max(...sampledData);

        if (config) {
            min = config.min;
            max = config.max;
        } else if (fixedMin !== null && fixedMax !== null) {
            min = fixedMin;
            max = fixedMax;
        }

        const range = max - min || 1;
        const viewW = 300;
        const viewH = 100;
        const padding = 10;
        const drawH = viewH - (padding * 2);

        let bandsSVG = '';
        if (config && config.bands) {
            config.bands.forEach(band => {
                const bMax = Math.min(max, band.max);
                const bMin = Math.max(min, band.min);
                if (bMax > bMin) {
                    const y1 = (viewH - padding) - ((bMax - min) / range * drawH);
                    const y2 = (viewH - padding) - ((bMin - min) / range * drawH);
                    const h = Math.abs(y2 - y1);
                    bandsSVG += `<rect x="0" y="${y1}" width="${viewW}" height="${h}" fill="${band.color}" opacity="${band.opacity}" />`;
                }
            });
        }

        const pts = sampledData.map((v,i) => {
            const x = (i / (sampledData.length - 1)) * viewW;
            const clampedV = Math.max(min, Math.min(max, v));
            const norm = (clampedV - min) / range;
            const y = (viewH - padding) - (norm * drawH);
            return `${x},${y}`;
        }).join(' ');

        let thresholdLine = '';
        if (config && config.threshold) {
            const tY = (viewH - padding) - ((config.threshold - min) / range * drawH);
            thresholdLine = `<line x1="0" y1="${tY}" x2="${viewW}" y2="${tY}" stroke="#ffffff" stroke-width="0.5" stroke-dasharray="2,2" opacity="0.5" />`;
        }

        return `<div class="sparkline-container mb-4"><p class="text-xs-caps text-gray-400 mb-1">${title}</p><svg width="100%" height="100%" viewBox="0 0 300 100" preserveAspectRatio="none">${bandsSVG}${thresholdLine}<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts}"/></svg></div>`;
    }

    function generateKpBarChartSVG(historyData, currentTimestamp) {
        if (!Array.isArray(historyData) || historyData.length === 0) return '';

        // 1. Locate "Now" in the data stream
        let nowIdx = -1;
        if(currentTimestamp) {
            nowIdx = historyData.findIndex(d => {
                if (!d || !d.time) return false;
                const start = d.time.getTime();
                const end = start + 3 * 60 * 60 * 1000;
                return currentTimestamp.getTime() >= start && currentTimestamp.getTime() < end;
            });
        }
        if (nowIdx === -1) nowIdx = historyData.length - 1;

        const viewW = 300;
        const viewH = 160;
        const drawH = 100;
        const barSlot = viewW / 24;
        const barW = barSlot - 1;

        let bars = '';
        let strip = '';
        let textLabels = '';

        // Colors for strip
        const colorDay = '#facc15'; const colorGolden = '#fb923c'; const colorCivil = '#94a3b8';
        const colorNautical = '#475569'; const colorAstro = '#1e293b'; const colorNight = '#475569';

        function getStripColor(time) {
            if (typeof SunCalc === 'undefined' || typeof userLocation === 'undefined') return colorNight;
            const sunPos = SunCalc.getPosition(time, userLocation.latitude, userLocation.longitude);
            const altDeg = sunPos.altitude * (180 / Math.PI);
            if (altDeg > 6) return colorDay;
            if (altDeg > 0) return colorGolden;
            if (altDeg > -6) return colorCivil;
            if (altDeg > -12) return colorNautical;
            if (altDeg > -18) return colorAstro;
            return colorNight;
        }

        const fixedNowSlot = 7;

        for (let i = 0; i < 24; i++) {
            const dataIdx = nowIdx - fixedNowSlot + i;
            const d = historyData[dataIdx];

            if (d) {
                const x = i * barSlot;
                const h = (d.kp / 9) * drawH;
                const safeH = Math.max(4, h);
                const y = drawH - safeH;
                const color = SWMViewUtils.getKpColorRGB(d.kp);

                let opacity = 0.5; 
                if (d.observed === 'observed') opacity = 1.0; 
                else if (d.observed === 'estimated') opacity = 0.8;

                bars += `<rect x="${x}" y="${y}" width="${barW}" height="${safeH}" fill="${color}" opacity="${opacity}" />`;

                if (d.time) {
                    const stripColor = getStripColor(d.time);
                    strip += `<rect x="${x}" y="102" width="${barW}" height="6" fill="${stripColor}" />`;
                }

                if (i === 0 && d.time) {
                    // [v5.12.0] Use Utils for short date
                    const label = SWMViewUtils.formatShortDate(d.time);
                    textLabels += `<text x="${x}" y="124" fill="#9ca3af" font-size="8" text-anchor="start">${label}</text>`;
                }
                if (i === 23 && d.time) {
                    // [v5.12.0] Use Utils for short date
                    const label = SWMViewUtils.formatShortDate(d.time);
                    textLabels += `<text x="${x + barW}" y="124" fill="#9ca3af" font-size="8" text-anchor="end">${label}</text>`;
                }
            }
        }

        const mx = (fixedNowSlot * barSlot) + (barW / 2);
        const marker = `<polygon points="${mx},102 ${mx+5},112 ${mx-5},112" fill="#22d3ee" stroke="black" stroke-width="1" />`;
        textLabels += `<text x="${mx}" y="124" fill="#22d3ee" font-size="8" text-anchor="middle" font-weight="bold">NOW</text>`;

        return `<div class="sparkline-container"><p class="text-xs-caps text-gray-400 mb-1">3-Day Trend (Forecast View)</p><svg width="100%" height="100%" viewBox="0 0 300 160" preserveAspectRatio="none">${bars}${strip}${marker}${textLabels}</svg></div>`;
    }

    // [v5.13.0] SVG Generator for Flare Dial
    function generateFlareDialSVG(flux, cls) {
        const width = 80;
        const height = 40;
        const r = 35;
        const cx = 40;
        const cy = 35; // Bottom aligned

        const pct = _fluxToPercent(flux);
        const angle = -90 + (pct / 100 * 180);
        
        // Needle
        const nx = cx + (r - 2) * Math.cos(angle * Math.PI / 180);
        const ny = cy + (r - 2) * Math.sin(angle * Math.PI / 180);

        // Simple Background Arc
        const trackPath = `M ${cx-r} ${cy} A ${r} ${r} 0 0 1 ${cx+r} ${cy}`;
        
        // Active Arc (Colored)
        const activeRad = angle * Math.PI / 180;
        const ax = cx + r * Math.cos(activeRad);
        const ay = cy + r * Math.sin(activeRad);
        const activePath = `M ${cx-r} ${cy} A ${r} ${r} 0 0 1 ${ax} ${ay}`;

        const colorInfo = _getSolarColorInfo(cls);

        return `
            <svg viewBox="0 0 ${width} ${height}" class="w-16 h-8 opacity-90">
                <path d="${trackPath}" fill="none" stroke="#334155" stroke-width="5" stroke-linecap="round" />
                <path d="${activePath}" fill="none" stroke="${colorInfo.hex}" stroke-width="5" stroke-linecap="round" />
                <circle cx="${cx}" cy="${cy}" r="2" fill="#fff" />
            </svg>
        `;
    }

    // --- 4. MAIN RENDERERS ---

    function getPersonalizedAuroraStatus(currentKp, mlat, currentBz, solarSpeed, isNight, forecastPeak, windTrend) {
        const lat = Math.abs(parseFloat(mlat)); const kp = parseFloat(currentKp); const bz = parseFloat(currentBz);
        let requiredKp = 9; 
        const threshold = CONFIG.THRESHOLDS.KP_LATITUDE.find(t => lat >= t.lat);
        if (threshold) { requiredKp = threshold.kp; } else { if (lat >= 40) requiredKp = 7; else requiredKp = 9; }
        const getState = (id) => VISUAL_LANGUAGE_CONFIG["Aurora Status"].states.find(s => s.id === id);
        
        if (kp >= Math.max(requiredKp, 5) || bz < CONFIG.THRESHOLDS.BZ_SEVERE) { const s = getState("STORM_ACTIVE"); return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp }; }
        if (kp >= requiredKp || bz < CONFIG.THRESHOLDS.BZ_ACTIVE) { const s = getState("ACTIVE"); const label = isNight ? s.label : "ACTIVE (Day)"; return { status: label, detail: isNight ? s.detail : "Conditions active (Sunlight interference).", color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp }; }
        if (forecastPeak >= requiredKp) { const s = getState("CHARGING"); return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp }; }
        if (kp >= requiredKp - CONFIG.THRESHOLDS.KP_WATCH_BUFFER) { const s = getState("WATCH"); return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp }; }
        const s = getState(isNight ? "UNLIKELY" : "DAYLIGHT"); return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp };
    }

    function renderDataCard(containerId, metricName, currentValue, unit, historyData, prevDuration, status = 'live', vizHTML = '', timestamp = null, explicitTrend = null, extraBadge = '', fallbackData = null) {
        const container = document.getElementById(containerId); if(!container) return;
        
        let displayValue = currentValue;
        let isFallback = false;
        let fallbackAgeMins = 0;

        // [DATA CONTINUITY LOGIC]
        if (displayValue === null || displayValue === "N/A" || isNaN(parseFloat(displayValue))) {
            if (fallbackData && fallbackData.val !== undefined && fallbackData.val !== null) {
                displayValue = fallbackData.val;
                isFallback = true;
                
                const dataTime = new Date(fallbackData.time);
                if (!isNaN(dataTime.getTime())) {
                    const diff = new Date().getTime() - dataTime.getTime();
                    fallbackAgeMins = Math.floor(diff / 60000);
                }
            } else {
                SWMViewUtils.renderSkeletonCard(containerId, metricName, unit);
                return;
            }
        }

        const safeCurrentValue = parseFloat(displayValue) || 0.0;
        let color, trend, trendText, description;

        // Visual Lag Logic (Live Data Lag)
        const lagInfo = SWMViewUtils.getLagStatus(timestamp);
        let lagBadge = '';
        let statusCircleColor = 'bg-green-500';

        if (!isFallback) {
            if (lagInfo.status === 'stale') {
                status = 'stale'; 
                statusCircleColor = 'bg-red-500';
                lagBadge = `<span class="text-xs font-mono text-red-400 border border-red-800 px-1 rounded ml-2">❌ ${lagInfo.diffMins}m OLD</span>`;
            } else if (lagInfo.status === 'lag') {
                statusCircleColor = 'bg-orange-500';
                lagBadge = `<span class="text-xs font-mono text-orange-400 border border-orange-800 px-1 rounded ml-2">⚠️ ${lagInfo.diffMins}m LAG</span>`;
            }
        }

        // [BACKFILL VISUAL LOGIC]
        if (isFallback) {
            let ageString;
            let ageClassColor = 'text-yellow-500'; 
            
            if (fallbackAgeMins < 60) {
                status = 'backfill-yellow'; 
                statusCircleColor = 'bg-yellow-500';
                ageString = `-${fallbackAgeMins}m`;
                extraBadge += ` <span class="text-[10px] font-mono text-yellow-400 border border-yellow-600 px-1 rounded ml-1 bg-yellow-900/20">BACKFILL</span>`;
                ageClassColor = 'text-yellow-500';
                description = "Active (Cached Data)"; 

            } else {
                status = 'backfill-stale'; 
                statusCircleColor = 'bg-red-500';
                const ageHours = (fallbackAgeMins/60).toFixed(1);
                ageString = `-${ageHours}h`;
                extraBadge += ` <span class="text-[10px] font-mono text-red-400 border border-red-600 px-1 rounded ml-1 bg-red-900/20">STALE</span>`;
                ageClassColor = 'text-red-500';
                description = "Active (Stale Data)"; 
            }

            if (vizHTML) {
                const ageSpan = `<span class="float-right ${ageClassColor} font-mono text-[10px] opacity-80" title="Data Age">${ageString}</span>`;
                vizHTML = vizHTML.replace('</p>', `${ageSpan}</p>`);
            }
        }

        try {
            const s = SWMViewUtils.getStatus(metricName, safeCurrentValue, parseFloat(prevDuration)||0);
            color = s.color; trend = s.trend; description = s.description;
            
            trendText = explicitTrend || s.trendText;

            if (isFallback) {
                // description set above
            } else if (s.description === 'Initializing...') {
                status = 'fallback'; 
            } else {
                 description = s.description;
            }

            const colorClass = s.hex ? '' : color.text;
            const inlineStyle = s.hex ? `style="color: ${s.hex};"` : '';

            let kpSuffixHTML = '';
            if (metricName === 'Kp Index') {
                const kpInfo = SWMViewUtils.getGScale(safeCurrentValue);
                const suffixClass = kpInfo.hex ? '' : kpInfo.colorClass;
                const suffixStyle = kpInfo.hex ? `style="color: ${kpInfo.hex};"` : '';
                kpSuffixHTML = `<span class="text-2xl font-extrabold ml-2 ${suffixClass}" ${suffixStyle}>${kpInfo.scale}</span>`;
            }

            // VALUE FORMATTING
            let valStr;
            if (metricName === 'Solar Wind Temperature') {
                valStr = Math.round(safeCurrentValue).toLocaleString();
            } else if (metricName === 'Solar Wind Density') {
                valStr = safeCurrentValue.toFixed(1);
            } else {
                valStr = safeCurrentValue.toFixed((metricName === 'Solar Wind' || metricName === 'Solar Wind Speed') ? 0 : 2);
            }

            const containerEl = container.querySelector('.metric-card');
            if(containerEl) SWMViewUtils.resetCardState(containerEl);

            const isSim = (typeof window.isSimulationMode !== 'undefined') ? window.isSimulationMode : false;
            let borderClass;
            
            if (isSim) {
                borderClass = 'card-test';
            } else if (status === 'backfill-yellow') { 
                borderClass = 'card-backfill-yellow'; 
            } else if (status === 'backfill-stale') { 
                borderClass = 'border-2 border-red-500 bg-red-900/10 shadow-[0_0_10px_rgba(239,68,68,0.2)]';
            } else if (status === 'stale') { 
                borderClass = 'border-2 border-red-500 bg-red-900/10 shadow-[0_0_10px_rgba(239,68,68,0.2)]';
            } else if (status === 'fallback') { 
                borderClass = 'card-fallback';
            } else {
                borderClass = 'card-live';
            }

            let cardClasses = `metric-card p-5 rounded-xl shadow-lg flex flex-col h-full transition-all ${borderClass}`;

            // [VISUAL POLISH APPLIED HERE]
            container.innerHTML = `
                    <div class="${cardClasses}">
                        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
                            <h3 class="text-xl font-semibold text-gray-200">${metricName}</h3>
                            <div class="flex items-center">
                                 ${lagBadge}
                                 <span class="status-circle ${statusCircleColor} ml-2"></span>
                            </div>
                        </div>
                        <div class="flex-grow flex flex-col justify-start">
                            <div class="flex items-start justify-between">
                                <div class="flex flex-col">
                                    <p class="text-4xl font-extrabold leading-none ${colorClass}" ${inlineStyle}>${valStr}${kpSuffixHTML}</p>
                                    <p class="text-sm text-gray-400 mt-1">${unit}</p>
                                    <div class="mt-1">${extraBadge}</div>
                                </div>
                                <div class="text-right">
                                    <p class="text-3xl font-bold ${color.text}">${trend}</p>
                                    <p class="text-xs-caps text-gray-400">${trendText}</p>
                                </div>
                            </div>
                            ${vizHTML}
                        </div>
                        <p class="mt-1 text-sm font-medium text-white p-2 rounded-md ${color.bg.replace('bg-', 'bg-')}/30 border ${color.bg.replace('bg-', 'border-')}/50">${description}</p>
                    </div>
                `;
        } catch(e) {
            console.error("Render Data Card Error", e);
            SWMViewUtils.renderSkeletonCard(containerId, metricName, unit);
        }
    }

    // [v5.13.1] Updated: Accepts explicit geomagneticLat argument to avoid global state dependency
    function renderTacticalHUD(data, cmeData, geomagneticLat) {
        const container = document.getElementById('tactical-hud-container');
        const mlatDisplay = document.getElementById('mlat-display');
        const cardEl = document.getElementById('aurora-status-card');
        const cmeReadout = document.getElementById('cme-tactical-readout');
        
        const isCurrentValid = (val) => val !== null && !isNaN(val);

        const displayBz = isCurrentValid(data.bz) ? data.bz : (data.latestValid.bz ? data.latestValid.bz.val : 0);
        const displayBt = isCurrentValid(data.bt) ? data.bt : (data.latestValid.bt ? data.latestValid.bt.val : 0);
        const displayDensity = isCurrentValid(data.windDensity) ? data.windDensity : (data.latestValid.density ? data.latestValid.density.val : 0);
        const displaySpeed = isCurrentValid(data.windSpeed) ? data.windSpeed : (data.latestValid.speed ? data.latestValid.speed.val : 400);
        const displayTemp = isCurrentValid(data.windTemp) ? data.windTemp : (data.latestValid.temp ? data.latestValid.temp.val : 0);
        
        // Use injected geomagneticLat instead of global userGeomagneticLatitude
        const pStatus = getPersonalizedAuroraStatus(
            data.kpIndex,
            geomagneticLat, 
            displayBz,
            displaySpeed,
            celestialTimes.isNightTime || false,
            data.forecastPeakKp || 0,
            data.windTrend || "STEADY"
        );

        if(mlatDisplay) mlatDisplay.textContent = `Mag. Lat: ${geomagneticLat.toFixed(1)}°`;
        if(cardEl) {
            SWMViewUtils.resetCardState(cardEl);
            const isSim = (typeof window.isSimulationMode !== 'undefined') ? window.isSimulationMode : false;
            const baseClass = (isSim) ? 'status-card-test' : 'status-card-live';
            cardEl.classList.add(baseClass);
            if (pStatus.glow) cardEl.classList.add(pStatus.glow);
            if (isSim) { cardEl.classList.add('card-test'); } else { cardEl.classList.add('card-live'); }
        }

        const getStatusColor = (metric, val) => { const statusObj = SWMViewUtils.getStatus(metric, val, val); return statusObj.color.text; };
        const getTrendColor = (trendStr, metricType) => {
            if (!trendStr) return 'text-gray-400';
            if (trendStr.includes('SOUTH') || trendStr.includes('INTENS') || trendStr.includes('ACCEL') || trendStr.includes('FASTER') || trendStr.includes('BUILDING') || trendStr.includes('PEAKING') || trendStr.includes('HEATING')) { return 'text-green-400'; }
            if (trendStr.includes('NORTH') || trendStr.includes('WEAK') || trendStr.includes('SLOW') || trendStr.includes('DELAY') || trendStr.includes('SUBSIDING') || trendStr.includes('COOLING')) { return 'text-red-400'; }
            return 'text-gray-400';
        };

        // G-Scale Calculation
        const gScaleRaw = SWMViewUtils.getGScale(data.kpIndex).scale; // Returns "(G0)"
        const gScaleStr = gScaleRaw; // Using full "(G0)" format as requested

        const rows = [
            { label: 'MAG LAT', val: `${geomagneticLat.toFixed(1)}°`, trend: '', valColor: 'text-green-400', trendColor: 'text-green-400' },
            { label: 'KP INDEX', val: `${data.kpIndex.toFixed(2)} ${gScaleStr}`, trend: data.tacticalPeak ? data.tacticalPeak.label : 'STEADY', valColor: getStatusColor('Kp Index', data.kpIndex), trendColor: getTrendColor(data.tacticalPeak ? data.tacticalPeak.label : 'STEADY', 'kp') },
            { label: 'BZ (IMF)', val: `${displayBz.toFixed(2)} nT`, trend: data.bzTrendText || 'STEADY', valColor: getStatusColor('Bz (IMF)', displayBz), trendColor: getTrendColor(data.bzTrendText, 'bz') },
            { label: 'BT (TOT)', val: `${displayBt.toFixed(1)} nT`, trend: data.btTrendText || 'STEADY', valColor: getStatusColor('Bt (Total IMF)', displayBt), trendColor: getTrendColor(data.btTrendText, 'bt') },
            { label: 'SPEED', val: `${displaySpeed.toFixed(0)} km/s`, trend: data.speedTrendText || 'STEADY', valColor: getStatusColor('Solar Wind Speed', displaySpeed), trendColor: getTrendColor(data.speedTrendText, 'speed') },
            { label: 'DENSITY', val: `${displayDensity.toFixed(1)} p/cc`, trend: data.densityTrendText || 'STEADY', valColor: getStatusColor('Solar Wind Density', displayDensity), trendColor: getTrendColor(data.densityTrendText, 'density') },
            { label: 'TEMP', val: `${Math.round(displayTemp).toLocaleString()} °K`, trend: data.tempTrendText || 'STEADY', valColor: getStatusColor('Solar Wind Temperature', displayTemp), trendColor: getTrendColor(data.tempTrendText, 'temp') }
        ];

        // [v5.8.0 REFACTOR] Side-by-Side Mobile Layout
        let gridHTML = rows.map(r => `
            <div class="grid grid-cols-[65%_35%] gap-1 text-sm border-b border-gray-800 py-0.5 last:border-0">
                <div class="font-bold text-gray-400 uppercase text-left truncate">
                    ${r.label} 
                    ${r.trend ? `<span class="${r.trendColor} text-[10px] ml-1 opacity-90">[${r.trend}]</span>` : ''}
                </div>
                <div class="font-mono font-bold ${r.valColor} text-right">${r.val}</div>
            </div>
        `).join('');

        if (container) {
            container.innerHTML = `
                <div class="mb-2">
                    <h1 class="text-2xl font-extrabold ${pStatus.color.text} leading-none">${pStatus.status}</h1>
                    <div class="text-[10px] text-gray-400 mt-1">${pStatus.detail}</div>
                </div>
                <div class="w-full bg-gray-900/40 rounded p-0">
                    <div class="text-xs-caps font-bold text-blue-400 mb-1 border-b border-gray-700 pb-1">L1 CURRENT DATA</div>
                    ${gridHTML}
                </div>
            `;
        }

        // --- CME TACTICAL READOUT ---
        if (cmeReadout) {
            if (!cmeData) {
                cmeReadout.innerHTML = `
                    <div class="text-xs-caps text-gray-400 mb-1 font-bold">STRATEGIC SCAN</div>
                    <div class="text-xs text-gray-600 italic">No inbound threats detected. System monitoring...</div>
                `;
            } else {
                const isSim = (typeof window.isSimulationMode !== 'undefined') ? window.isSimulationMode : false;
                const now = (isSim && data.solarTimestamp) ? new Date(data.solarTimestamp) : new Date();

                // 1. Compact Timer Logic
                let timerHtml = '<span class="text-gray-500">--:--</span>';
                let timerColor = 'text-gray-400';
                
                if (cmeData.arrivalTime) {
                    const arr = new Date(cmeData.arrivalTime);
                    const diffMs = arr.getTime() - now.getTime();
                    const isPast = diffMs < 0;
                    const absMs = Math.abs(diffMs);
                    const hrs = Math.floor(absMs / 3600000);
                    const mins = Math.floor((absMs % 3600000) / 60000);
                    
                    const sign = isPast ? 'T+' : 'T-';
                    const pad = (n) => n.toString().padStart(2, '0');
                    const timeStr = `${sign}${pad(hrs)}:${pad(mins)}`;
                    
                    if (isPast) timerColor = 'text-red-500'; 
                    else if (hrs < 6) timerColor = 'text-orange-400'; 
                    else timerColor = 'text-blue-300';
                    
                    timerHtml = `<span class="${timerColor} font-mono text-xl font-bold tracking-wider">${timeStr}</span>`;
                }

                // [v5.12.0] Use Utils for Short Date
                const arrivalStr = cmeData.arrivalTime ? SWMViewUtils.formatShortDate(new Date(cmeData.arrivalTime)) : "Calculating...";

                const rawType = cmeData.impactType || "UNKNOWN";
                const shortType = _sanitizeType(rawType); // Smart Abbreviation
                
                let typeColor = "text-gray-400";
                if (rawType.includes('DIRECT')) typeColor = "text-red-500";
                else if (rawType.includes('GLANCING')) typeColor = "text-orange-500";
                else if (rawType.includes('MISS')) typeColor = "text-blue-400";
                else if (rawType.includes('HIT')) typeColor = "text-yellow-400";

                const speed = cmeData.speed ? Math.round(cmeData.speed) : "--";
                let kpVal = 0;
                if (cmeData.forecast) kpVal = cmeData.forecast.kpMax || cmeData.forecast.kpMin || 0;
                const gScaleInfo = SWMViewUtils.getGScale(kpVal);
                const kpColor = gScaleInfo.hex ? `style="color:${gScaleInfo.hex}"` : `class="${gScaleInfo.colorClass}"`;

                const kpSpanningValue = `<span ${kpColor}>${kpVal.toFixed(2)} ${gScaleInfo.scale}</span>`;
                
                // [MODIFIED] Type Value with Tooltip and Visual Indicator
                const typeSpanningValue = `<span class="${typeColor} border-b border-gray-600 border-dotted cursor-help" title="${rawType}">${shortType}</span>`;
                
                const speedSpanningValue = `<span class="text-gray-200">${speed} km/s</span>`;

                // [v5.8.0] Compressed Row
                const getSpanningRow = (label, valueHTML, isLast = false) => {
                    const borderClass = isLast ? 'border-b-0' : 'border-b border-gray-800';
                    return `
                        <div class="grid grid-cols-[35%_65%] gap-1 text-sm ${borderClass} py-0.5">
                            <div class="font-bold text-gray-400 uppercase text-left text-sm truncate">${label}</div>
                            <div class="font-mono font-bold text-gray-200 text-right text-sm truncate">${valueHTML}</div>
                        </div>
                    `;
                };

                const cmeHeaderHtml = `
                    <div class="flex justify-between items-end mb-1 border-b border-gray-700 pb-1">
                         <div class="text-xs-caps font-bold text-blue-400">INBOUND CME</div>
                         ${timerHtml}
                    </div>
                `;
                
                let noteHtml = '';
                if (cmeData.note) {
                    noteHtml = `<div class="mt-2 text-[10px] text-gray-400 italic leading-tight border-t border-gray-800 pt-1">${cmeData.note.substring(0, 100)}${cmeData.note.length>100?'...':''}</div>`;
                }

                cmeReadout.innerHTML = cmeHeaderHtml + `
                    <div class="w-full bg-gray-900/40 rounded p-0">
                        ${getSpanningRow('ARRIVE', arrivalStr)}
                        ${getSpanningRow('TYPE', typeSpanningValue)}
                        ${getSpanningRow('SPEED', speedSpanningValue)}
                        ${getSpanningRow('FCST', kpSpanningValue, true)}
                    </div>
                    ${noteHtml}
                `;
            }
        }
    }

    // --- 5. EXPORTED WRAPPERS ---

    function renderKpCard(v, h, s, currentTimestamp, tacticalPeak) {
        let trendOverride = null; let badge = '';
        if (tacticalPeak) { 
            trendOverride = tacticalPeak.label; 
            // [v5.12.0] Use Utils for formatted time in badge
            const timeStr = SWMViewUtils.formatShortDate(new Date(tacticalPeak.time)); 
            badge = `<div class="mt-2 text-[10px] font-mono text-yellow-300 border border-yellow-600/50 rounded px-1 py-0.5 bg-yellow-900/20 inline-block">Peak: Kp${tacticalPeak.maxKp.toFixed(2)} @ ${timeStr}</div>`; 
        }
        const fullDataset = h || [];
        renderDataCard('kp-container', 'Kp Index', v, '0-9 Scale', fullDataset, v, s, generateKpBarChartSVG(fullDataset, currentTimestamp), null, trendOverride, badge);
        
        // [VISUAL POLISH] Update footer labels to text-gray-400 after render
        const container = document.getElementById('kp-container');
        if (container) {
             const footer = container.querySelector('.flex.justify-between.text-\\[9px\\]');
             if (footer) {
                 footer.classList.remove('text-gray-500');
                 footer.classList.add('text-gray-400');
             }
        }
    }

    // [v5.13.0] Consolidated Solar Card Renderer
    function renderSolarCard(data) {
        const containerId = 'solar-container';
        const container = document.getElementById(containerId); 
        if (!container) return;

        // Data Safety
        const xray = data.xray || { currentFlux: 0, class: 'A0.0', history: [] };
        const sunspots = data.sunspots || { count: 0, regions: [] };
        const radio = data.radio || { flux: 0 };

        const colorInfo = _getSolarColorInfo(xray.class);
        let borderClass;
        const isSim = (typeof window.isSimulationMode !== 'undefined') ? window.isSimulationMode : false;

        // Determine Status/Border
        if (isSim) borderClass = 'card-test';
        else if (xray.class.startsWith('X')) borderClass = 'border-2 border-red-500 bg-red-900/10 shadow-[0_0_10px_rgba(239,68,68,0.2)]';
        else if (xray.class.startsWith('M')) borderClass = 'border-2 border-orange-500 bg-orange-900/10';
        else if (xray.class.startsWith('C')) borderClass = 'border-2 border-yellow-500 bg-yellow-900/10';
        else borderClass = 'card-live';

        // Prepare Sparkline Data (Log10 transform)
        const logHistory = xray.history.map(d => ({
            time: new Date(d.time), 
            val: d.val > 0 ? Math.log10(d.val) : -9
        }));
        
        // Fixed Range for Flux: A (-8) to X10 (-3)
        const sparklineHTML = generateSparklineSVG(logHistory.map(d => d.val), colorInfo.hex, '24H FLUX TREND', -8, -3);

        const dialSVG = generateFlareDialSVG(xray.currentFlux, xray.class);

        // Construct HTML using exact card chassis
        container.innerHTML = `
            <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col h-full transition-all ${borderClass}">
                <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
                    <h3 class="text-xl font-semibold text-gray-200">Solar Cycle</h3>
                    <div class="flex items-center gap-2">
                         ${dialSVG}
                         <span class="status-circle ${colorInfo.bg} ml-2"></span>
                    </div>
                </div>
                <div class="flex-grow flex flex-col justify-start">
                    <div class="flex items-start justify-between mb-2">
                        <div class="flex flex-col">
                            <p class="text-4xl font-extrabold leading-none ${colorInfo.text}" style="text-shadow: 0 0 25px ${colorInfo.hex}40;">${xray.class}</p>
                            <p class="text-sm text-gray-400 mt-1">X-Ray Flux (1m)</p>
                        </div>
                        
                        <div class="text-right flex flex-col gap-1">
                            <div>
                                <span class="text-[10px] uppercase text-gray-400 block tracking-wide">Sunspots</span>
                                <span class="text-sm font-mono text-gray-200 font-bold">${sunspots.count}</span>
                            </div>
                            <div>
                                <span class="text-[10px] uppercase text-gray-400 block tracking-wide">Radio F10.7</span>
                                <span class="text-sm font-mono text-gray-200 font-bold">${radio.flux.toFixed(0)}</span>
                            </div>
                        </div>
                    </div>
                    ${sparklineHTML}
                </div>
                <p class="mt-1 text-sm font-medium text-white p-2 rounded-md ${colorInfo.bg.replace('bg-', 'bg-')}/30 border ${colorInfo.bg.replace('bg-', 'border-')}/50">
                    Solar Activity: ${xray.class}
                </p>
            </div>
        `;
    }

    function renderBzCard(v, h, s, ts, trendLabel, fallback) { 
        const prevVal = (Array.isArray(h) && h.length >= 2) ? h[h.length - 2] : v;
        renderDataCard('bz-container', 'Bz (IMF)', v, 'nT', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Bz (IMF)'), ts, trendLabel, '', fallback); 
    }

    function renderBtCard(v, h, s, ts, trendLabel, fallback) { 
        const prevVal = (Array.isArray(h) && h.length >= 2) ? h[h.length - 2] : v;
        renderDataCard('bt-container', 'Bt (Total IMF)', v, 'nT', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Bt (Total IMF)'), ts, trendLabel, '', fallback); 
    }

    function renderDensityCard(v, h, s, ts, trendLabel, fallback) { 
        const prevVal = (Array.isArray(h) && h.length >= 2) ? h[h.length - 2] : v;
        renderDataCard('solar-wind-density-container', 'Solar Wind Density', v, 'p/cc', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Solar Wind Density'), ts, trendLabel, '', fallback); 
    }

    function renderSpeedCard(v, h, s, ts, trendLabel, fallback) { 
        const prevVal = (Array.isArray(h) && h.length >= 2) ? h[h.length - 2] : v;
        renderDataCard('solar-wind-container', 'Solar Wind Speed', v, 'km/s', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Solar Wind Speed'), ts, trendLabel, '', fallback); 
    }

    function renderTempCard(v, h, s, ts, trendLabel, fallback) {
        const prevVal = (Array.isArray(h) && h.length >= 2) ? h[h.length - 2] : v;
        renderDataCard('solar-wind-temp-container', 'Solar Wind Temperature', v, 'Kelvin', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Solar Wind Temperature'), ts, trendLabel, '', fallback); 
    }

    function renderArrivalCard(prediction, history, status = 'live', ts, trendLabel, delayValue) {
        const container = document.getElementById('propagation-container'); if (!container) return;
        
        const lagInfo = SWMViewUtils.getLagStatus(ts);
        let statusCircleColor = 'bg-green-500';
        let lagBadge = '';

        if (lagInfo.status === 'stale') {
            status = 'fallback';
            statusCircleColor = 'bg-red-500';
            lagBadge = `<span class="text-xs font-mono text-red-400 border border-red-800 px-1 rounded ml-2">❌ ${lagInfo.diffMins}m OLD</span>`;
        } else if (lagInfo.status === 'lag') {
            statusCircleColor = 'bg-orange-500';
            lagBadge = `<span class="text-xs font-mono text-orange-400 border border-orange-800 px-1 rounded ml-2">⚠️ ${lagInfo.diffMins}m LAG</span>`;
        }
        
        const isValidDelay = typeof delayValue === 'number' && delayValue > 0;

        if (!isValidDelay) { 
            SWMViewUtils.renderSkeletonCard('propagation-container', 'L1 to Earth Transit', 'UTC'); 
            return; 
        }

        try {
            const validDelay = delayValue; 
            let prevDelay = validDelay;
            if (Array.isArray(history) && history.length >= 2) {
                prevDelay = history[history.length - 2];
            }
            const statusObj = SWMViewUtils.getStatus('Predicted Arrival Time', validDelay, prevDelay);

            const isSim = (typeof window.isSimulationMode !== 'undefined') ? window.isSimulationMode : false;
            const cardClass = (isSim) ? "metric-card card-test p-5 rounded-xl shadow-lg flex flex-col h-full" : "metric-card card-live p-5 rounded-xl shadow-lg flex flex-col h-full";

            let timeString = "N/A";
            // [v5.12.0] Refactored to use SWMViewUtils for smart time formatting
            if (prediction.obj && prediction.obj instanceof Date && !isNaN(prediction.obj)) {
                 timeString = SWMViewUtils.formatCelestialTime(prediction.obj);
            } else {
                 const isUTC = (typeof window.currentTimezone !== 'undefined' && window.currentTimezone === 'UTC');
                 timeString = (isUTC ? prediction.utc : prediction.local) || "N/A";
            }
            
            let valueDisplayHTML = `<p class="text-4xl font-extrabold ${statusObj.color.text} leading-none">${validDelay.toFixed(1)} min</p>`;

            const sparkline = generateSparklineSVG(history, STATUS_COLORS.green.hex, 'Transit Delay Trend', null, null, 'Predicted Arrival Time');

            // [VISUAL POLISH] Title text-gray-200, unit text-gray-400, Arrival Time text-gray-300
            container.innerHTML = `
                    <div class="${cardClass}">
                        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
                            <h3 class="text-xl font-semibold text-gray-200">L1 to Earth Transit</h3>
                            <div class="flex items-center">
                                 ${lagBadge}
                                 <span class="status-circle ${statusCircleColor} ml-2"></span>
                            </div>
                        </div>
                        <div class="flex-grow flex flex-col justify-start">
                            <div class="flex items-start justify-between">
                                <div class="flex flex-col">
                                    ${valueDisplayHTML}
                                    <p class="text-sm font-medium text-gray-400 mt-1">Arrival: ${timeString}</p>
                                </div>
                                <div class="text-right">
                                    <p class="text-3xl font-bold ${statusObj.color.text}">${statusObj.trend}</p>
                                    <p class="text-xs-caps text-gray-400">${trendLabel || "Steady"}</p>
                                </div>
                            </div>
                            ${sparkline}
                        </div>
                        <p class="mt-1 text-sm font-medium text-white p-2 rounded-md ${statusObj.color.bg.replace('bg-', 'bg-')}/30 border ${statusObj.color.bg.replace('bg-', 'border-')}/50">${statusObj.description}</p>
                    </div>
                `;
        } catch(e) { 
            console.error("L1 Transit Card Render Error", e);
            SWMViewUtils.renderSkeletonCard('propagation-container', 'L1 to Earth Transit', 'UTC'); 
        }
    }

    // [v5.12.0] Exported Functions Updated
    return {
        renderTacticalHUD,
        renderKpCard,
        renderSolarCard, // [v5.13.0] New Export
        renderBzCard,
        renderBtCard,
        renderDensityCard,
        renderSpeedCard,
        renderTempCard,
        renderArrivalCard,
        parseSmartText,
        // Re-export shared utils for compatibility if external modules rely on them here (Transition Safety)
        getLocalTimezoneLabel: SWMViewUtils.getLocalTimezoneLabel,
        formatTimeUTC: SWMViewUtils.formatTimeUTC,
        formatTimeLocal: SWMViewUtils.formatTimeLocal
    };

})();