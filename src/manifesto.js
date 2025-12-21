/**
 * ==========================================================================================
 * SPACE WEATHER MONITOR - MANIFESTO MODULE
 * @file manifesto.js
 * @version v14.9.0
 * @description The architectural constitution of the application. Defines Symmetric MVC & Aurora Chaser Protocols.
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - MODIFIED: Logged Utility Stabilization & Protocol Hardening [v14.9.0].
 * ==========================================================================================
 */

const MANIFESTO_VERSION = "v14.9.0";
const MANIFESTO_BUILD_DT = "2025-12-15T19:30:00-05:00";

console.log("[INIT] manifesto.js " + MANIFESTO_VERSION + " (" + MANIFESTO_BUILD_DT + ")");

const PROJECT_MANIFESTO = `
/**
 * ==========================================================================================
 * SPACE WEATHER MONITOR - ARCHITECTURAL MANIFESTO
 * @manifesto_version 14.9.0
 * @applies_to v7.1.0+
 * @status FLIGHT DIRECTOR EDITION
 * ==========================================================================================
 *
 * [0.0] GUIDING PRINCIPLES (THE PRIME DIRECTIVES)
 * 1. ZERO COMPRESSION: The codebase is the source of truth. Never summarize.
 * 2. ALWAYS FORWARD: We utilize a strict "Forward Baseline" strategy.
 * 3. ATOMIC MODULARITY: The system is composed of interdependent organs.
 * 4. HIGH FIDELITY UI: Pixel-perfect "Flight Deck" visualization.
 * 5. IMMUTABLE MANIFESTO: This comment block is the project's memory.
 * 6. DETERMINISTIC TRUTH: Physics determines the data; the data determines the view.
 * 7. TEMPORAL SYMMETRY: Live Data and Simulation Data must flow through the same Time Filter.
 * 8. IRONCLAD INTERFACES: Models must receive dependencies via arguments, not global scope.
 *
 * [0.1] IDENTITY: "L1 Space Weather Monitor" (SWM).
 * [0.2] FILE ARCHITECTURE (MODULAR SYSTEM):
 * 1. Manifesto: manifesto.js (The Constitution)
 * 2. Config: swm-config.js (Unified State & Physics Profiles)
 * 3. Utils: swm-view-utils.js (Shared View Logic & Helpers)
 * 4. Diagnostics: swm-diagnostics.js (Flight Recorder & CSV Export)
 * 5. Tactical Model: swm-model.js (Data Fetchers & Physics Engine)
 * 6. Weather Model: swm-model-weather.js (Local Conditions Logic)
 * 7. Strategic Model: cme-model.js (Single-Stream Nested Parser)
 * 8. Telemetry View: swm-view-telemetry.js (Cards & Sparklines)
 * 9. Astro View: swm-view-astro.js (Sun & Moon Cards)
 * 10. Scope View: swm-view-scope.js (Horizon Widget)
 * 11. Weather View: swm-view-weather.js (Local Conditions Card)
 * 12. Strategic View: cme-view.js (Radar & Countdown)
 * 13. Controller: swm-controller.js (Orchestrator & Time Master)
 * 14. Chassis: Space Weather Monitor.html (The Container)
 * 15. Chrome View: swm-view-chrome.js (App Shell & Settings)
 *
 * [0.3] VERSION CONTROL STRATEGY:
 * - Modules (*.js): Use Industry Standard SemVer \`[major].[minor].[patch]\`.
 * - Chassis (*.html): Use \`[major].[minor].[patch].[build]\`.
 *
 * [0.4] IDENTITY & FOOTER:
 * - Title: STRICTLY 'Space Weather Monitor'.
 * - Footer: Must display full version and Build Date.
 *
 * [1.0] HOLISTIC INTEGRITY
 * [1.1] STATE-FIRST, RENDER-SECOND: Renderers never fetch data or modify state.
 * [1.2] ROBUSTNESS: All renderers internally wrapped in try/catch.
 * [1.3] TEMPORAL CONSISTENCY (THE TIME BRIDGE): Controller is Time Master.
 * [1.4] SCOPE SAFETY: Global State variables must be hoisted and namespaced.
 * [1.5] STATE HYGIENE: Renderers must call \`resetCardState\` before drawing.
 * [1.6] SAFE PERSISTENCE: All client-side storage interactions must be wrapped in error boundaries (safeStorage). The application must function in stateless environments.
 *
 * [2.0] VISUAL LANGUAGE & FIDELITY
 * [2.1] VISUAL CONFIG: Driven by \`VISUAL_LANGUAGE_CONFIG\`.
 * [2.2] OTHER CONFIG: Driven by \`APP_CONFIG\`. No magic numbers.
 * [2.3] COLOR MAP: Strict adherence to \`KPI_COLOR_MAP\`.
 * [2.4] DATA STATES: Live (Green) | Test (Purple) | Stale (Yellow/Red).
 * [2.5] THE PHYSICS ENGINE RULE:
 * - Random sine wave simulations are deprecated.
 * - Simulation data must follow **Physics Profiles** (Base -> Shock -> Storm).
 * [2.6] INTERNAL ICONOGRAPHY:
 * - Do not rely on external asset URLs. Use internal SVG paths or standard Unicode Emojis to ensure offline robustness and visual consistency.
 *
 * [3.0] COMPONENT SPECIFICS
 * [3.1] SPARKLINES: Colored background bands, clamped data.
 * [3.2] NORTH-SCOPE WIDGET: Fixed height (450px), Gradient Veil, Physics-based.
 * [3.3] CELESTIAL ARCS: Time-only display (No Dates).
 * [3.4] SOLAR COMPASS (CME): Rectangular projection, Ecliptic view, Earth-Right alignment. Celestial bodies (Sun) must render above telemetry vectors.
 * [3.5] AI CONSOLE: Fixed height (260px) with vertical scrolling enabled.
 *
 * [4.0] AI CONTEXT (THE FLIGHT DIRECTOR PROTOCOL)
 * [4.1] REALITY ANCHORS: Explicit status summaries required.
 * [4.2] SIMULATION AUTHORITY: \`isSimulationMode\` is absolute truth.
 * [4.3] CHASER OUTLOOK: Prioritize Immediate Window and 3-Day Forecast.
 * [4.4] OUTPUT SANITIZATION: Raw HTML Fragments only.
 *
 * [5.0] SEPARATION OF CONCERNS (MODULARITY)
 * [5.1] FORWARD BASELINE: Move forward linearly.
 * [5.2] LOAD ORDER: Manifesto -> Config -> Models -> Views -> Controller -> Chassis.
 * [5.3] GLOBAL SCOPE SAFETY: Explicit \`var\` declaration for window access.
 *
 * [6.0] SYMMETRIC MVC ARCHITECTURE
 * [6.1] LAYER SEPARATION: Models (Data), Views (Lens), Controller (Brain).
 * [6.2] SYMMETRY: Applies to BOTH SWM and CME systems.
 *
 * [7.0] TACTICAL DISPLAY PROTOCOLS
 * [7.1] FLIGHT DECK LAYOUT: Responsive Flow (Synced Stacking Breakpoints).
 * [7.2] UPSTREAM TREND LOGIC: Calculated based on Upstream/Future data.
 * [7.3] NIGHT IMPACT: CME Arrival during "Twilight" is PRIME IMPACT.
 * [7.4] UNIFIED TEST MODE: CME Test Cycling locked to Global Simulation Mode.
 * [7.5] THE "MEGA-TELEMETRY" STANDARD (AURORA CHASER PROTOCOL):
 * - Context: Correlate Solar Physics, L1 Telemetry, and Local Conditions.
 * [7.6] THE TIME MACHINE PRINCIPLE:
 * - Test Mode is a Historical Simulation Engine. It grants access to the full raw data history (~30 days).
 * - Live Mode applies a Tactical Filter (Active Threats Only).
 * - The Simulation Clock is the single source of truth for all Physics Engines (SWM & CME) when active.
 *
 * [8.0] STRATEGIC MODULE (CME)
 * [8.1] GHOST DATA POLICY: Purge simulation data on exit.
 * [8.2] VISUAL STATES: Test Mode = Purple Dashed Border.
 * [8.3] THREAT-LOGIC TIMER: Red (Direct), Orange (Glancing), Yellow (Pending).
 * [8.4] THE THREAT DATA HIERARCHY: Single-Stream Nested Parsing (v6.0+).
 * - Raw -> Analysis -> Enlil -> Impact.
 * [8.5] UNIFIED DATA SOURCE: The application uses a Single Stream of data for both Live and Test modes. Do not re-fetch to simulate; widen the aperture and shift the clock.
 *
 * [9.0] AI CO-PILOT PROTOCOLS
 * [9.1] EXECUTION RULE: Refer to the **Active Collaborator Protocol** for the
 * Standard Prompt Template and Execution Workflow.
 * [9.2] CHASSIS LIFECYCLE: On every Chassis build, update \`BUILD_DATE_TIME\` to ensure traceability.
 * [9.3] DEPENDENCY VERIFICATION: When modifying modules, respect external configurations. Do not generate generic fallback logic.
 *
 * [10.0] ARCHITECTURAL CHRONOLOGY (THE SHIP'S LOG)
 * - 2025-11-16 | Project Origin: "Solar Storm Watcher" Concept.
 * - 2025-12-01 | v5.1.x: "Platinum Master" (Aurora Chaser Edition).
 * - 2025-12-03 | v5.0.5.8: "Physics Engine Pivot" (Solved Moon Jump & Double-Cycle).
 * - 2025-12-05 | v11.0.x: "Universal Architecture Refactor" (Manifesto decoupled from Process).
 * - 2025-12-05 | v11.1.0: "Unified CME Tracker Integration" (Feature Complete).
 * - 2025-12-06 | v6.0.0: "The Great Collapse" (Single Stream Nested Parsing).
 * - 2025-12-06 | v5.0.8: "Flight Deck Overhaul" (Wide Radar, Tabbed Settings, Sticky Labels).
 * - 2025-12-06 | v12.0.0: "Diamond Master" (Temporal Symmetry & Visual Polish).
 * - 2025-12-09 | v5.4.1.0: "Diamond Master Polish" (Time Machine, Safe Storage, Zenith Fix, Unified Source).
 * - 2025-12-09 | v5.4.5.1: "Diamond Master Polish II" (CME Intel Panel, Scope Restoration, Bow Shock Physics, Secure Links).
 * - 2025-12-12 | v5.12.0: "Physics Engine Stabilization" (3h Epoch Alignment, Max-Peak Kp, Minute-Gated Loop).
 * - 2025-12-12 | v6.5.1: "Strategic Command Upgrade" (Impact > Time Prioritization, Non-Intrusive Auto-Select).
 * - 2025-12-12 | v5.5.3: "Cockpit Controls" (Smart Toggle, Shift-Precision, Solar Wind Temp Module).
 * - 2025-12-14 | v14.0.0: "Ironclad Interface Refactor" (Explicit Dependency Injection).
 * - 2025-12-14 | v14.1.0: "Internal Iconography" (WMO Emojis).
 * - 2025-12-14 | v14.3.0: "Constitutional Amendment" (Recognized Weather Modules & Utilities in Architecture).
 * - 2025-12-14 | v14.4.0: "Mobile Flight Deck" (Unified Grid, Compressed HUD, Manifest V2).
 * - 2025-12-15 | v14.5.0: "Wide-Screen Command Center" (Dynamic 95% Width, 4-Col Telemetry Grid).
 * - 2025-12-15 | v14.5.1: "Responsive Flow" (Implemented 1-2-3-4 Column Stepping).
 * - 2025-12-15 | v14.5.2: "Visual Alignment" (Synced Astro Row stacking breakpoint with Flight Deck).
 * - 2025-12-15 | v14.6.0: "Flight Recorder" (CSV Data Export & Diagnostics Module).
 * - 2025-12-15 | v14.7.0: "Operation Clean Sweep" (Standardized Timestamps & Logging).
 * - 2025-12-15 | v1.2.0: "Utility Unification" (Time Engine Centralization).
 * - 2025-12-15 | v6.6.0: "Chrome Extraction" (Controller Slimming & View Delegation).
 * - 2025-12-15 | v1.4.0: "Utility Stabilization" (Restored Config-Driven Logic & Added Timestamp Formatter).
 * - 2025-12-15 | v2.0.3: "Protocol Hardening" (Added Dependency Verification Rule).
 *
 * [11.0] FUTURE VECTORS (ON DECK)
 * [11.1] THE LONG WATCH (SOLAR CYCLES):
 * - Module to track the 11-year solar cycle, sunspot progression, and historical Kp trends for strategic context.
 * [11.2] SKY WATCH (ASTRONOMICAL EVENTS):
 * - "Dark Sky" correlation module. Predicts meteor showers, planetary alignments, and other visual astronomical events alongside aurora data.
 * [11.3] SYSTEM HARDENING:
 * - Deep clean of \`swm-model.js\` for calculation efficiency and edge-case verification of Time Machine logic.
 * ==========================================================================================
 */
`;