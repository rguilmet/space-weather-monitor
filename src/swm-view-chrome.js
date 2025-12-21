/**
 * ==========================================================================================
 * MODULE: SWM CHROME VIEW
 * @file swm-view-chrome.js
 * @version v1.4.0
 * @role Presentation Layer. Manages the Application Shell (Header, Footer, Settings, Clock).
 * @dependencies swm-config.js, swm-view-utils.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - DOM AUTHORITY: Owns the "Chrome" elements (outside the specific data cards).
 * - PURE RENDERER: Receives state from Controller, does not hold state.
 * - MODIFIED: Synced with baseline restored Utility library v1.4.0 [v1.4.0].
 * ==========================================================================================
 */

const SWM_VIEW_CHROME_VERSION = "v1.4.0";
const SWM_VIEW_CHROME_BUILD_DT = "2025-12-15T19:05:00-05:00";

console.log("[INIT] swm-view-chrome.js " + SWM_VIEW_CHROME_VERSION + " (" + SWM_VIEW_CHROME_BUILD_DT + ")");

const SWMViewChrome = (function() {

    // --- 1. HEADER & CLOCK ---

    /**
     * Updates the main header clock.
     * @param {Date} now - The current time (Real or Simulated) to display.
     */
    function updateClock(now) {
        const el = document.getElementById('header-clock');
        if (!el || !now) return;
        
        // Determine Timezone context
        const isUTC = (typeof currentTimezone !== 'undefined' && currentTimezone === 'UTC');
        // Use Utils for label consistency
        const tzName = isUTC ? 'UTC' : (typeof SWMViewUtils !== 'undefined' ? SWMViewUtils.getLocalTimezoneLabel() : 'Local');
        
        const options = {
            weekday: 'short',
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
            timeZone: isUTC ? 'UTC' : undefined
        };

        try {
            // Extract Parts
            const parts = new Intl.DateTimeFormat('en-US', options).formatToParts(now);
            const getPart = (type) => parts.find(p => p.type === type)?.value;
            
            const weekday = getPart('weekday');
            const month = getPart('month');
            const day = getPart('day');
            const year = getPart('year');
            const hour = getPart('hour');
            const minute = getPart('minute');
            const second = getPart('second');

            // Assembly: "ddd mmm/dd/yyyy HH:MM:SS TDD"
            const timeString = `${weekday} ${month} ${day}, ${year} ${hour}:${minute}:${second} ${tzName}`;
            
            el.textContent = timeString;
            el.className = "font-mono text-lg font-bold text-blue-300 tracking-wide text-center md:text-left";
            
        } catch (e) {
            console.error("Clock render error", e);
            el.textContent = now.toString();
        }
    }

    /**
     * Updates the visuals of the Sim/Live toggle and Time/Nav controls.
     * @param {boolean} isSimulationMode 
     */
    function updateHeaderUI(isSimulationMode) {
        const btn = document.getElementById('sim-toggle');
        const simTimeControls = document.getElementById('sim-time-controls');
        const eventNavControls = document.getElementById('event-nav-controls');
        const timeBox = document.getElementById('time-command-center');

        if (btn) {
            btn.textContent = isSimulationMode ? "[ 🧪 TEST ]" : "[ ● LIVE ]";
            btn.className = isSimulationMode ? "px-4 py-1 rounded-lg font-bold text-xs uppercase tracking-wider transition-all btn-test" : "px-4 py-1 rounded-lg font-bold text-xs uppercase tracking-wider transition-all btn-live";
        }
        
        // 1. Manage Time Controls (Only in Sim)
        if (simTimeControls) {
            if (isSimulationMode) {
                simTimeControls.classList.remove('hidden'); 
                simTimeControls.classList.add('flex');
            } else {
                simTimeControls.classList.add('hidden');
                simTimeControls.classList.remove('flex');
            }
        }

        // 2. Manage Event Navigation (Always Visible)
        if (eventNavControls) {
            eventNavControls.classList.remove('hidden');
            eventNavControls.classList.add('flex');
        }

        if (timeBox) {
            if (isSimulationMode) { timeBox.classList.add('card-test'); timeBox.classList.remove('border-gray-700'); }
            else { timeBox.classList.remove('card-test'); timeBox.classList.add('border-gray-700'); }
        }
    }

    /**
     * Updates the Time Machine Offset Display (e.g., "+1h 15m").
     * @param {number} offsetMs - The current simulation offset in milliseconds.
     */
    function updateOffsetDisplay(offsetMs) {
        const display = document.getElementById('sim-time-display');
        
        if(display) {
            const totalMins = Math.round(offsetMs / 60000);
            const absMins = Math.abs(totalMins);
            
            if (totalMins === 0) {
                display.textContent = "NOW";
                // Purple for Test Mode Theme
                display.style.color = "#c084fc"; 
                display.title = "Click to Jump to Event Start (T-0)";
            } else {
                const sign = totalMins > 0 ? "+" : "-";
                display.style.color = "#e2e8f0"; // Neutral White/Grey for Offset
                display.title = "Click to Reset to NOW";
                
                if (absMins < 60) {
                    // Show Minutes: +45m
                    display.textContent = `${sign}${absMins}m`;
                } else {
                    // Show Hours + Minutes: +1h 15m
                    const h = Math.floor(absMins / 60);
                    const m = absMins % 60;
                    display.textContent = `${sign}${h}h ${m}m`;
                }
            }
        }
    }

    /**
     * Updates the Timezone Toggle Buttons (UTC vs LOC).
     * @param {string} currentTz - 'UTC' or 'Local'.
     */
    function updateTimezoneUI(currentTz) {
        const btnUtc = document.getElementById('btn-utc');
        const btnLocal = document.getElementById('btn-local');
        
        if (btnUtc && btnLocal) {
            // ALWAYS update the text to the specific timezone (e.g. EST)
            // Use Utils for consistency
            btnLocal.textContent = (typeof SWMViewUtils !== 'undefined') ? SWMViewUtils.getLocalTimezoneLabel() : 'Local';

            if (currentTz === 'UTC') {
                btnUtc.classList.remove('tz-inactive'); btnUtc.classList.add('tz-active');
                btnLocal.classList.remove('tz-active'); btnLocal.classList.add('tz-inactive');
            } else {
                btnUtc.classList.remove('tz-active'); btnUtc.classList.add('tz-inactive');
                btnLocal.classList.remove('tz-inactive'); btnLocal.classList.add('tz-active');
            }
        }
    }

    /**
     * Updates any element with class .dynamic-time to the current format.
     * @param {string} currentTz - 'UTC' or 'Local'.
     */
    function updateDynamicTimes(currentTz) {
        const els = document.querySelectorAll('.dynamic-time');
        const optionsUTC = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false };
        const optionsLocal = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false };

        els.forEach(el => {
            const ts = el.getAttribute('data-ts');
            if (!ts) return;
            const date = new Date(ts);
            if (isNaN(date.getTime())) return;
            
            let timeStr = "";
            if (currentTz === 'UTC') {
                timeStr = date.toLocaleString('en-US', optionsUTC) + " UTC";
            } else {
                const label = (typeof SWMViewUtils !== 'undefined') ? SWMViewUtils.getLocalTimezoneLabel() : 'Local';
                timeStr = date.toLocaleString('en-US', optionsLocal) + " " + label;
            }
            el.textContent = timeStr;
        });
    }

    /**
     * Updates the Event Navigation Status (e.g., "1/4").
     * @param {Object} cmeState - The state object from CMEModel.
     */
    function updateNavigationUI(cmeState) {
        const statusEl = document.getElementById('cmd-status');
        const prevBtn = document.getElementById('cmd-prev');
        const nextBtn = document.getElementById('cmd-next');
        
        if (!statusEl) return;

        if (!cmeState) {
            statusEl.textContent = "--/--";
            return;
        }

        const idx = (cmeState.visualIndex !== undefined) ? cmeState.visualIndex + 1 : 0;
        const total = cmeState.visualTotal || 0;

        // Display "1/4" or "0/0"
        statusEl.textContent = `${idx}/${total}`;
        
        // Style update for Mode context
        if (cmeState.isTestMode) {
            statusEl.style.color = '#c084fc'; // Purple for Test
        } else {
            statusEl.style.color = '#4ade80'; // Green for Live
        }
        
        // Interactive Styling
        statusEl.className = "text-[10px] font-mono w-16 text-center cursor-pointer hover:text-white transition-colors";
        statusEl.title = "Click to Auto-Select Priority Threat";

        // Visual disable for Prev/Next if at bounds (Live Mode Only)
        if (!cmeState.isTestMode) {
            if (prevBtn) prevBtn.style.opacity = (idx <= 1) ? '0.5' : '1';
            if (nextBtn) nextBtn.style.opacity = (idx >= total) ? '0.5' : '1';
        } else {
            if (prevBtn) prevBtn.style.opacity = '1';
            if (nextBtn) nextBtn.style.opacity = '1';
        }
    }

    // --- 2. FOOTER & SETTINGS ---

    /**
     * Populates the System Manifest table in Settings.
     */
    function renderManifest() {
        const updateRow = (key, filename, version, timestamp) => {
            const modEl = document.getElementById(`mod-${key}`);
            const tsEl = document.getElementById(`ts-${key}`);
            
            if (modEl) {
                const safeVer = (version && version !== 'undefined') ? version : 'N/A';
                modEl.textContent = `${filename} (${safeVer})`;
                modEl.title = `${filename} (${safeVer})`;
            }
            if (tsEl) {
                // [v1.4.0] Uses the baseline restored Utils safely
                tsEl.textContent = (typeof SWMViewUtils !== 'undefined' && typeof SWMViewUtils.formatBuildTimestamp === 'function') 
                    ? SWMViewUtils.formatBuildTimestamp(timestamp) 
                    : (timestamp || '');
            }
        };

        // 1. Manifesto
        updateRow('manifesto', 'manifesto.js', 
			typeof MANIFESTO_VERSION !== 'undefined' ? MANIFESTO_VERSION : 'N/A',
			typeof MANIFESTO_BUILD_DT !== 'undefined' ? MANIFESTO_BUILD_DT : '');
        
        // 2. Config & Utils
		updateRow('swm-config', 'swm-config.js', 
			typeof SWM_CONFIG_VERSION !== 'undefined' ? SWM_CONFIG_VERSION : 'N/A', 
			typeof SWM_CONFIG_BUILD_DT !== 'undefined' ? SWM_CONFIG_BUILD_DT : '');

        updateRow('swm-utils', 'swm-view-utils.js', 
			typeof SWM_VIEW_UTILS_VERSION !== 'undefined' ? SWM_VIEW_UTILS_VERSION : 'N/A', 
			typeof SWM_VIEW_UTILS_BUILD_DT !== 'undefined' ? SWM_VIEW_UTILS_BUILD_DT : '');
			
        updateRow('swm-diagnostics', 'swm-diagnostics.js', 
			typeof SWM_DIAGNOSTICS_VERSION !== 'undefined' ? SWM_DIAGNOSTICS_VERSION : 'N/A', 
			typeof SWM_DIAGNOSTICS_BUILD_DT !== 'undefined' ? SWM_DIAGNOSTICS_BUILD_DT : '');

        // 3. Models
        updateRow('swm-model', 'swm-model.js', 
			typeof SWM_MODEL_VERSION !== 'undefined' ? SWM_MODEL_VERSION : 'N/A', 
			typeof SWM_MODEL_BUILD_DT !== 'undefined' ? SWM_MODEL_BUILD_DT : '');
			
        updateRow('weather-model', 'swm-model-weather.js', 
			typeof SWM_WEATHER_MODEL_VERSION !== 'undefined' ? SWM_WEATHER_MODEL_VERSION : 'N/A', 
			typeof SWM_WEATHER_MODEL_BUILD_DT !== 'undefined' ? SWM_WEATHER_MODEL_BUILD_DT : '');
		
        updateRow('cme-model', 'cme-model.js', 
			typeof CME_MODEL_VERSION !== 'undefined' ? CME_MODEL_VERSION : 'N/A', 
			typeof CME_MODEL_BUILD_DT !== 'undefined' ? CME_MODEL_BUILD_DT : '');

        // 4. Views
        updateRow('swm-telemetry', 'swm-view-telemetry.js', 
			typeof SWM_VIEW_TELEMETRY_VERSION !== 'undefined' ? SWM_VIEW_TELEMETRY_VERSION : 'N/A', 
			typeof SWM_VIEW_TELEMETRY_BUILD_DT !== 'undefined' ? SWM_VIEW_TELEMETRY_BUILD_DT : '');
		
        updateRow('swm-astro', 'swm-view-astro.js', 
			typeof SWM_VIEW_ASTRO_VERSION !== 'undefined' ? SWM_VIEW_ASTRO_VERSION : 'N/A', 
			typeof SWM_VIEW_ASTRO_BUILD_DT !== 'undefined' ? SWM_VIEW_ASTRO_BUILD_DT : '');
        
		updateRow('swm-weather', 'swm-view-weather.js', 
			typeof SWM_VIEW_WEATHER_VERSION !== 'undefined' ? SWM_VIEW_WEATHER_VERSION : 'N/A', 
			typeof SWM_VIEW_WEATHER_BUILD_DT !== 'undefined' ? SWM_VIEW_WEATHER_BUILD_DT : '');
		
        updateRow('swm-scope', 'swm-view-scope.js', 
			typeof SWM_VIEW_SCOPE_VERSION !== 'undefined' ? SWM_VIEW_SCOPE_VERSION : 'N/A', 
			typeof SWM_VIEW_SCOPE_BUILD_DT !== 'undefined' ? SWM_VIEW_SCOPE_BUILD_DT : '');
			
        updateRow('cme-view', 'cme-view.js', 
			typeof CME_VIEW_VERSION !== 'undefined' ? CME_VIEW_VERSION : 'N/A', 
			typeof CME_VIEW_BUILD_DT !== 'undefined' ? CME_VIEW_BUILD_DT : '');

        // [v1.2.0 Reordering] Chrome View placed after Data Views, before Controller
        updateRow('swm-chrome', 'swm-view-chrome.js', 
			typeof SWM_VIEW_CHROME_VERSION !== 'undefined' ? SWM_VIEW_CHROME_VERSION : 'N/A', 
			typeof SWM_VIEW_CHROME_BUILD_DT !== 'undefined' ? SWM_VIEW_CHROME_BUILD_DT : '');

        // 5. Controller
        updateRow('swm-control', 'swm-controller.js', 
			typeof SWM_CONTROLLER_VERSION !== 'undefined' ? SWM_CONTROLLER_VERSION : 'N/A', 
			typeof SWM_CONTROLLER_BUILD_DT !== 'undefined' ? SWM_CONTROLLER_BUILD_DT : '');

        // 6. Chassis (HTML)
        updateRow('chassis', 'Space Weather Monitor.html', 
			typeof SWM_CHASSIS_VERSION !== 'undefined' ? SWM_CHASSIS_VERSION : 'N/A', 
			typeof SWM_CHASSIS_BUILD_DT !== 'undefined' ? SWM_CHASSIS_BUILD_DT : '');
    }

    /**
     * Sets up the footer links with JIT security injection.
     */
    function setupFooterLinks() {
        if (typeof API_ENDPOINTS === 'undefined') return;
        
        const links = {
            'link-source-kp': API_ENDPOINTS.NOAA_KP,
            'link-source-wind': API_ENDPOINTS.NOAA_WIND,
            'link-source-cme-sim': API_ENDPOINTS.NASA_CME_SIM,
            'link-source-cme-raw': API_ENDPOINTS.NASA_CME_RAW,
            'link-source-cmeanalysis': API_ENDPOINTS.NASA_CME_ANALYSIS,
            'link-source-weather': API_ENDPOINTS.OPEN_METEO_BASE
        };

        for (const [id, url] of Object.entries(links)) {
            const el = document.getElementById(id);
            if (el && url) {
                // Security Hardening: Show Base URL on hover (UX), inject key on click (Security)
                el.href = url; // Shows raw URL (without key) on hover
                el.style.cursor = "pointer";
                
                // Add click listener for JIT injection
                // Cloning removes potential duplicates
                const newEl = el.cloneNode(true);
                el.parentNode.replaceChild(newEl, el);
                
                newEl.addEventListener('click', (e) => {
                    e.preventDefault(); 
                    let finalUrl = url;
                    
                    // Just-in-Time Key Injection
                    if (url.includes('api.nasa.gov')) {
                        const separator = url.includes('?') ? '&' : '?';
                        const key = (typeof SECRETS !== 'undefined' && SECRETS.NASA_API_KEY) ? SECRETS.NASA_API_KEY : 'DEMO_KEY';
                        finalUrl = `${url}${separator}api_key=${key}`;
                    } else if (url.includes('open-meteo')) {
                        // Weather API - Construct full query
                        if (typeof window.userLocation !== 'undefined') {
                            finalUrl = `${WEATHER_CONFIG.ENDPOINT}?latitude=${window.userLocation.latitude}&longitude=${window.userLocation.longitude}&${WEATHER_CONFIG.PARAMETERS}`;
                        }
                    }
                    
                    window.open(finalUrl, '_blank');
                });
            }
        }
    }

    /**
     * Updates a specific footer timestamp to green to indicate activity.
     */
    function updateFooterTimestamp(elementId) {
        const el = document.getElementById(elementId);
        if (el) {
            const now = new Date();
            // Use simple local time for the footer status
            el.textContent = now.toLocaleTimeString('en-US', { hour12: false });
            el.classList.remove('text-gray-400');
            el.classList.remove('text-green-500/70'); 
            el.classList.add('text-green-500');
        }
    }

    return {
        updateClock,
        updateHeaderUI,
        updateOffsetDisplay,
        updateTimezoneUI,
        updateDynamicTimes,
        updateNavigationUI,
        renderManifest,
        setupFooterLinks,
        updateFooterTimestamp
    };

})();