/**
 * ==========================================================================================
 * MODULE: CME DATA MODEL
 * @file cme-model.js
 * @version v6.9.0
 * @role Aggregates NASA DONKI Data, performs geometric analysis, and manages event selection.
 * @dependencies swm-config.js
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - NO DOM ACCESS: Pure logic only.
 * - IRONCLAD: No hidden global state dependencies (isSimulationMode).
 * - MODIFIED: Fixed Reset Logic to accept explicit mode override [v6.9.0].
 * - MODIFIED: Added Standardized Build Timestamp & Logging [v6.9.0].
 * ==========================================================================================
 */

const CME_MODEL_VERSION = "v6.9.0";
const CME_MODEL_BUILD_DT = "2025-12-15T17:45:00-05:00";

console.log("[INIT] cme-model.js " + CME_MODEL_VERSION + " (" + CME_MODEL_BUILD_DT + ")");

const CMEModel = (function() {
    // Ensure Config is loaded
    if (typeof CME_CONFIG === 'undefined') {
        console.error("CME Model: Config not loaded.");
        return null;
    }

    const C = CME_CONFIG;

    // --- INTERNAL STATE ---
    const state = {
        currentRecord: null,    // The Primary Threat (Displayed)
        activeThreats: [],      // Currently visible threats (Filtered by Time/Type)
        unifiedMasterList: [],  // The Database: Holds ALL fetched Live Data
        targetDate: null,
        isStale: false,
        isTestMode: false,
        isRateLimited: false,
        dataAgeHours: 0
    };
    
    // Test Mode State (internal tracking)
    var scenarioStartTime = null;

    // --- PUBLIC INTERFACE ---

    /**
     * Fetches live data from SINGLE NASA API (Deep Nested Stream).
     * Parses the Tree: Raw -> Analysis -> Enlil -> Impact.
     * @param {string} apiKey - The NASA API Key (Injected by Controller).
     * @returns {Promise<Object>} The updated state.
     */
    async function updateData(apiKey) {
        // Persistence Rule: In Test Mode, we stop fetching to preserve state.
        if (state.isTestMode) return state;

        state.isRateLimited = false;

        try {
            // [1.0] SINGLE STREAM FETCH (Pure - Key passed in)
            const rawData = await _fetchJson(API_ENDPOINTS.NASA_CME_RAW, C.CONSTANTS.LOOKBACK_DAYS_RAW || 30, apiKey);

            // [2.0] NESTED PARSING (The "Golden Path" with Cascading Logic)
            const unifiedThreats = _parseNestedStream(rawData);

            // [3.0] UPDATE MASTER LIST
            state.unifiedMasterList = unifiedThreats;
            console.log(`[CME Model] Master List size: ${state.unifiedMasterList.length}`);

            // [4.0] TRIGGER REFRESH
            // Initialize view state using Wall Clock.
            // IRONCLAD: Pass current internal mode explicitly.
            refreshSimulation(new Date(), state.isTestMode);

            // Check freshness based on latest event time
            _checkDataFreshness(unifiedThreats);

        } catch (e) {
            console.error("CME Model: Data Refresh Failed", e);
        }

        return state;
    }

    /**
     * Cycles the current event selection based on mode.
     * @param {number} direction - +1 for Next, -1 for Prev.
     * @param {Date} referenceTime - The current 'Now' (Not used for selection, but passed for consistency).
     * @returns {Object} The updated state.
     */
    function cycleEvent(direction, referenceTime = null) {
        // Cycles through the 'activeThreats' list.
        if (!state.activeThreats || state.activeThreats.length === 0) return state;

        // Find current index
        let currentIdx = -1;
        if (state.currentRecord) {
            currentIdx = state.activeThreats.findIndex(t => t.activityID === state.currentRecord.activityID);
        }

        // Calculate new index
        let newIndex = currentIdx + direction;
        
        // Wrap logic
        if (newIndex >= state.activeThreats.length) newIndex = 0;
        if (newIndex < 0) newIndex = state.activeThreats.length - 1;

        // Set new selection (User action forces Test Mode via selectEvent logic)
        selectEvent(state.activeThreats[newIndex].activityID, true);

        return state;
    }

    /**
     * Force resets the selection to the "Headline Threat" (Auto-Logic).
     * Used by the RST button/Status Label in the UI (Event Navigation).
     * @param {Date} simulatedNow - The current time.
     * @param {boolean|null} explicitMode - [v6.9.0] Force specific mode (Live/Sim) to override internal state.
     */
    function resetAutoSelection(simulatedNow, explicitMode = null) {
        // Clear manual selection
        state.currentRecord = null;
        
        // Determine target mode: Explicit > Internal
        const targetMode = (explicitMode !== null) ? explicitMode : state.isTestMode;

        // Triggering refresh with null currentRecord forces autoSelectPriorityEvent to run
        refreshSimulation(simulatedNow || new Date(), targetMode);
        
        return state;
    }

    /**
     * Refreshes the active threat list based on the new "Simulated Now".
     * Supports Time Travel for both Live and Test data.
     * @param {Date} simulatedNow - The current time in the system (Real or Sim).
     * @param {boolean|null} isSimModeExplicit - [IRONCLAD] Explicitly set the simulation mode.
     */
    function refreshSimulation(simulatedNow, isSimModeExplicit = null) {
        // [IRONCLAD] Sync Internal Mode with Explicit Argument (if provided)
        if (isSimModeExplicit !== null) {
            state.isTestMode = isSimModeExplicit;
        }

        // [Refinement 1] UNIFIED SOURCE RULE
        const sourceList = state.unifiedMasterList;

        if (!sourceList || sourceList.length === 0) {
            state.activeThreats = [];
            state.currentRecord = null;
            state.targetDate = null;
            return;
        }

        // 1. FILTER LOGIC
        let activeList = sourceList.filter(t => {
            if (!t.activityID) return false;
            
            if (state.isTestMode) {
                // TEST / TIME MACHINE: Show Everything (incl. MISS)
                return true;
            } else {
                // LIVE: Strict Filtering (Reduce Noise)
                const type = t.impactType || "MISS";
                return (type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT'));
            }
        });
        
        // 2. Sort by Arrival (Chronological: Oldest -> Newest)
        activeList.sort((a,b) => {
             if (!a.arrivalTime && !b.arrivalTime) return new Date(b.startTime) - new Date(a.startTime);
             if (!a.arrivalTime) return 1;
             if (!b.arrivalTime) return -1;
             return a.arrivalTime - b.arrivalTime;
        });

        // 3. Update State
        state.activeThreats = activeList;

        // 4. Selection Stability & Auto-Selection Logic
        let isSelectionValid = false;
        if (state.currentRecord) {
            isSelectionValid = state.activeThreats.some(t => t.activityID === state.currentRecord.activityID);
        }

        if (!isSelectionValid) {
            // Auto-selection prefers upcoming/recent events with High Threat logic
            autoSelectPriorityEvent(simulatedNow);
        }
        
        // Sync target date for Physics Engine
        state.targetDate = state.currentRecord ? state.currentRecord.arrivalTime : null;
    }

    /**
     * Generates the "Flight Director" Context string for the AI.
     */
    function generateRichContext(currentTime) {
        if (state.isRateLimited) return "STATUS: DATA UNAVAILABLE (API LIMIT REACHED).";

        const mode = state.isTestMode ? "[SIMULATION / HISTORY MODE]" : "[LIVE DATA]";
        
        // Filter for actual threats for the AI context to avoid noise
        const threatsOnly = state.activeThreats.filter(t => t.impactType !== 'MISS');

        if (threatsOnly.length > 0) {
             const descriptions = threatsOnly.map((t, i) => {
                 const now = currentTime || new Date();
                 const hours = t.arrivalTime ? (t.arrivalTime - now) / (1000 * 60 * 60) : "Unknown";
                 const timeStr = (typeof hours === 'number') ? `${hours.toFixed(1)}h` : "Pending";
                 return `Threat ${i+1}: ${t.impactType} (${t.status}), Speed ${t.speed}km/s, Impact in ${timeStr}.`;
             }).join(" ");
             return `${mode} WARNING: ${threatsOnly.length} Inbound CMEs Detected. ${descriptions}`;
        }

        return `${mode} STATUS: ALL CLEAR. No Earth-directed CMEs detected in active window.`;
    }

    // --- SELECTION LOGIC (v6.5.1) ---

    /**
     * Selects an event by ID and updates model state.
     * @param {string} id - The ActivityID of the CME.
     * @param {boolean} forceTest - Whether to force the system into Test Mode (default: true).
     */
    function selectEvent(id, forceTest = true) {
        // We look in unifiedMasterList to ensure we can select even if filtered out of active
        const evt = state.unifiedMasterList.find(e => e.activityID === id);
        
        if (evt) {
            state.currentRecord = evt;
            scenarioStartTime = evt.startTime;
            
            // If forcing test mode (manual selection), set internal flag
            if (forceTest) {
                state.isTestMode = true;
                // IRONCLAD: Do NOT set window.isSimulationMode here.
                // The Controller calls cycle/select and reads the returned state to update itself.
            }
        }
    }

    /**
     * Priority Selection Algorithm
     * Rule: Impact Severity (Direct/Glancing) > Timing (Soonest).
     * @param {Date} simTime - The current "Now" (Live or Sim).
     */
    function autoSelectPriorityEvent(simTime) {
        // Use activeThreats if populated, else master list
        const source = (state.activeThreats.length > 0) ? state.activeThreats : state.unifiedMasterList;
        if (!source || source.length === 0) return;

        const tNow = simTime.getTime();

        // 1. Filter: Future Events Only (Arrival > Now)
        const futureEvents = source.filter(e => {
            if (!e.arrivalTime) return false;
            return new Date(e.arrivalTime).getTime() > tNow;
        });

        let selected = null;

        if (futureEvents.length > 0) {
            // 2. Sort Logic
            futureEvents.sort((a, b) => {
                // Primary Key: Impact Score (High to Low)
                const getScore = (e) => {
                    const type = (e.impactType || "").toUpperCase();
                    if (type.includes("DIRECT") || type.includes("HIT")) return 2;
                    if (type.includes("GLANCING")) return 1;
                    return 0; // MISS
                };
                
                const scoreA = getScore(a);
                const scoreB = getScore(b);
                
                if (scoreB !== scoreA) {
                    return scoreB - scoreA; // Descending Score (Prioritize Impacts)
                }
                
                // Secondary Key: Arrival Time (Soonest First)
                const timeA = new Date(a.arrivalTime).getTime();
                const timeB = new Date(b.arrivalTime).getTime();
                return timeA - timeB; // Ascending Time
            });

            // 3. Selection: Winner is index 0
            selected = futureEvents[0];
        } else {
            // 4. Fallback: No future events? Pick the most recent past event.
            // Assuming the source list is generally chronological or we just pick the last one.
            // Better to re-sort by time to be safe for the fallback.
            const sortedByTime = [...source].sort((a,b) => {
                 const tA = a.arrivalTime ? new Date(a.arrivalTime).getTime() : 0;
                 const tB = b.arrivalTime ? new Date(b.arrivalTime).getTime() : 0;
                 return tA - tB;
            });
            selected = sortedByTime[sortedByTime.length - 1];
        }

        if (selected) {
            // Select without forcing Test Mode (keeps Live updates running)
            selectEvent(selected.activityID, false);
        }
    }

    // --- INTERNAL HELPERS ---

    function _estimateKp(speed) {
        if (!speed) return 0;
        if (speed > 800) return 7;
        if (speed > 700) return 5;
        if (speed > 500) return 3;
        return 1;
    }

    function _parseNestedStream(rawList) {
        if (!Array.isArray(rawList)) return [];
        const futureFallbackMs = new Date().getTime() + (30 * 24 * 3600000); 

        return rawList.map(cme => {
            let record = {
                activityID: cme.activityID,
                startTime: cme.startTime,
                note: cme.note || "",
                status: "DETECTED",
                refinementLevel: 1,
                impactType: "MISS", 
                speed: null,
                geometry: null,
                arrivalTime: null,
                completionTime: null,
                forecast: { kpMin: 0, kpMax: 0, isMiss: true },
                sources: { rawId: cme.activityID },
                link: cme.link,
                sourceLocation: cme.sourceLocation || "Unknown"
            };

            const startMs = record.startTime ? new Date(record.startTime).getTime() : NaN;

            if (cme.cmeAnalyses && cme.cmeAnalyses.length > 0) {
                const analysis = cme.cmeAnalyses.find(a => a.isMostAccurate) || cme.cmeAnalyses[cme.cmeAnalyses.length - 1];

                record.status = "ANALYZED";
                record.refinementLevel = 2;
                record.speed = analysis.speed;
                record.geometry = {
                    latitude: analysis.latitude,
                    longitude: analysis.longitude,
                    halfAngle: analysis.halfAngle
                };
                
                // [MODIFIED] Use Centralized Constant
                const travelSeconds = (record.speed > 0) ? C.CONSTANTS.AU_KM / record.speed : 0;
                const ballisticArrival = (travelSeconds > 0 && !isNaN(startMs)) ? new Date(startMs + (travelSeconds * 1000)) : null;

                const isGeoHit = (Math.abs(analysis.latitude) < analysis.halfAngle) && 
                                 (Math.abs(analysis.longitude) < analysis.halfAngle);

                let earthImpact = null;
                let earthSim = null;

                if (analysis.enlilList && analysis.enlilList.length > 0) {
                    for (const sim of analysis.enlilList) {
                        if (sim.impactList) {
                            const impact = sim.impactList.find(i => i.location === 'Earth');
                            if (impact) {
                                earthSim = sim;
                                earthImpact = impact;
                                break; 
                            }
                        }
                        if (!earthSim) earthSim = sim;
                    }
                }

                if (earthImpact) {
                    record.status = "MODELED";
                    record.refinementLevel = 3;
                    record.impactType = earthImpact.isGlancingBlow ? 'GLANCING' : 'DIRECT';
                    record.arrivalTime = new Date(earthImpact.arrivalTime);
                    record.forecast = {
                        kpMin: earthSim.kp_18 || 0,
                        kpMax: earthSim.kp_90 || earthSim.kp_18 || 0,
                        isMiss: false
                    };
                } else if (isGeoHit) {
                    record.arrivalTime = ballisticArrival;
                    const estKp = _estimateKp(record.speed);
                    
                    if (earthSim) {
                        record.status = "MODELED (OVERRIDE)";
                        record.impactType = "GEOMETRIC HIT (MODEL MISS)";
                        record.forecast = {
                            kpMin: earthSim.kp_18 || 0,
                            kpMax: earthSim.kp_90 || estKp, 
                            isMiss: false
                        };
                    } else {
                        record.status = "ANALYZED";
                        record.impactType = "POTENTIAL HIT (ANALYSIS)";
                        record.forecast = {
                            kpMin: 0,
                            kpMax: estKp,
                            isMiss: false
                        };
                    }
                } else {
                    record.impactType = "MISS";
                    record.arrivalTime = ballisticArrival; 
                    if (earthSim) {
                        record.status = "MODELED";
                        record.forecast = {
                            kpMax: earthSim.kp_18 || 0,
                            kpMin: 0,
                            isMiss: true
                        };
                    }
                }
                
                if (record.arrivalTime) {
                    const duration = (record.impactType === 'MISS') ? 4 : 18; 
                    record.completionTime = new Date(record.arrivalTime.getTime() + (duration * 3600000));
                } else if (!isNaN(startMs)) {
                    record.completionTime = new Date(startMs + (96 * 3600000));
                } else {
                    record.completionTime = new Date(futureFallbackMs);
                }
            } else {
                if (!isNaN(startMs)) {
                    record.completionTime = new Date(startMs + (96 * 3600000)); 
                } else {
                    record.completionTime = new Date(futureFallbackMs);
                }
            }
            return record;
        });
    }

    function _determineHeadlineThreat(threats, now) {
        // Legacy support function - logic moved to autoSelectPriorityEvent
        // Kept for code stability if referenced elsewhere
        if (!threats || threats.length === 0) return null;
        const PASS_WINDOW_MS = 4 * 3600000; 
        for (const t of threats) {
            if (!t.arrivalTime) continue;
            const arrivalMs = t.arrivalTime.getTime();
            const nowMs = now.getTime();
            if (arrivalMs > (nowMs - PASS_WINDOW_MS)) return t;
        }
        return threats[threats.length - 1];
    }

    function _checkDataFreshness(list) {
        if (!list || list.length === 0) { 
            state.dataAgeHours = 999; 
            state.isStale = true; 
            return; 
        }
        const latestStr = list.reduce((max, cur) => {
            return (cur.startTime > max) ? cur.startTime : max;
        }, "2000-01-01");
        
        const latestTime = new Date(latestStr).getTime();
        const now = new Date().getTime();
        state.dataAgeHours = (now - latestTime) / (1000 * 60 * 60);
        state.isStale = state.dataAgeHours > 48;
    }

    // [v6.8.0] Refactored: Removed LocalStorage & Secrets access. Uses injected Key.
    async function _fetchJson(baseUrl, daysBack, apiKey) {
        const today = new Date();
        const past = new Date();
        const fetchDays = daysBack || 30; 
        past.setDate(today.getDate() - fetchDays);
        const fmt = d => d.toISOString().split('T')[0];
        
        // Use injected key or fallback to safe default
        const key = apiKey || 'DEMO_KEY';
        
        console.log(`CME Model: Fetching using provided NASA API Key for ${fetchDays} days`);

        let params = `startDate=${fmt(past)}&endDate=${fmt(today)}&api_key=${key}`;

        const url = `${baseUrl}?${params}`;
        const res = await fetch(url); 
        
        if (res.status === 429) {
            console.warn("CME Model: NASA API Rate Limit Exceeded");
            state.isRateLimited = true;
            throw new Error("RATE_LIMIT_EXCEEDED");
        }
        
        if (!res.ok) throw new Error(`API Error ${res.status}`);
        return await res.json(); 
    }

    // --- INTERFACE ---

    // EXPORTED: Retrieves the full state object for Views
    function getState() {
        let vIndex = 0;
        let vTotal = state.activeThreats.length; 

        if (state.currentRecord && vTotal > 0) {
            vIndex = state.activeThreats.findIndex(t => t.activityID === state.currentRecord.activityID);
            if (vIndex === -1) vIndex = 0; 
        }

        return {
            ...state,
            visualIndex: vIndex,
            visualTotal: vTotal,
            scenarioStartTime: scenarioStartTime
        };
    }

    return {
        updateData,
        cycleEvent,
        refreshSimulation,
        resetAutoSelection,
        generateRichContext,
        selectEvent,
        autoSelectPriorityEvent,
        getState
    };

})();