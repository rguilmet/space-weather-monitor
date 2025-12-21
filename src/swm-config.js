/**
 * ==========================================================================================
 * MODULE: SWM CONFIGURATION
 * @file swm-config.js
 * @version v5.7.0
 * @role Central Source of Truth for Constants, Endpoints, and Initial State.
 * @dependencies None (Pure Data)
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - MODIFIED: Added Standardized Build Timestamp & Logging [v5.6.0].
 * - MODIFIED: Added Solar Cycle Endpoints and Thresholds [v5.7.0].
 * ==========================================================================================
 */

const SWM_CONFIG_VERSION = "v5.7.0";
const SWM_CONFIG_BUILD_DT = "2025-12-16T09:30:00-05:00";

console.log("[INIT] swm-config.js " + SWM_CONFIG_VERSION + " (" + SWM_CONFIG_BUILD_DT + ")");


// --- 1. API SECRETS & LIMITS ---

const SECRETS = {
    GEMINI_API_KEY: "", // Hydrated from LocalStorage in Controller
    NASA_API_KEY: "DEMO_KEY" // Default, overwritten by LocalStorage
};

const CONFIG = {
    // Default Model (Overridden by LocalStorage)
    GEMINI_MODEL: "gemini-2.0-flash-lite",
    
    // Available Models for Settings Dialog
    GEMINI_MODEL_OPTIONS: [
        { value: "gemini-2.0-flash-lite", label: "Gemini 2.0 Flash-Lite (Fast)" },
        { value: "gemini-1.5-flash", label: "Gemini 1.5 Flash (Balanced)" },
        { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro (Reasoning)" }
    ],

    API_LIMITS: {
        DAILY_QUOTA: 1500,
        MAX_TOKENS: 350
    },
    REFRESH_RATES: {
        SOLAR_WIND: 60000,     // 1 min
        KP_INDEX: 900000,      // 15 mins
        CME_DATA: 3600000,     // 1 hour
        AI_ANALYSIS: 600000,   // 10 mins (Auto-Update)
        LOCAL_WEATHER: 300000  // 5 mins
    },
    THRESHOLDS: {
        KP_LATITUDE: [
            { lat: 64, kp: 1 },
            { lat: 60, kp: 3 },
            { lat: 55, kp: 4 },
            { lat: 50, kp: 5 },
            { lat: 45, kp: 6 }
        ],
        BZ_SEVERE: -15,
        BZ_ACTIVE: -5,
        WIND_FAST: 600,
        KP_STORM_BUFFER: 2,
        KP_WATCH_BUFFER: 1
    },
    // [NEW v5.7.0] Solar X-Ray Flux Classifications
    SOLAR_THRESHOLDS: {
        CLASSES: [
            { id: 'A', label: 'A-Class', min: 0, color: '#3b82f6', desc: 'Background' },
            { id: 'B', label: 'B-Class', min: 1e-7, color: '#60a5fa', desc: 'Quiet' },
            { id: 'C', label: 'C-Class', min: 1e-6, color: '#fbbf24', desc: 'Active' },
            { id: 'M', label: 'M-Class', min: 1e-5, color: '#f97316', desc: 'Flare Warning' },
            { id: 'X', label: 'X-Class', min: 1e-4, color: '#ef4444', desc: 'Solar Storm' }
        ],
        SCALE_MAX: 1e-3 // X10 equivalent for graph scaling
    }
};

// --- 2. CELESTIAL CONFIGURATION ---
const CELESTIAL_CONFIG = {
    TWILIGHT_ANGLE: -6,  // Civil Twilight
    DARKNESS_ANGLE: -18, // Astronomical Twilight
    MOON_IMPACT_THRESHOLD: 0.75 // >75% Illumination affects viewing
};

// --- 3. DATA SOURCE URLS ---

const API_ENDPOINTS = {
    NOAA_KP: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json',
    NOAA_WIND: 'https://services.swpc.noaa.gov/products/geospace/propagated-solar-wind.json',
    NASA_DONKI_WEB: 'https://kauai.ccmc.gsfc.nasa.gov/DONKI/',
    NASA_CME_SIM: 'https://api.nasa.gov/DONKI/WSAEnlilSimulations',
    NASA_CME_RAW: 'https://api.nasa.gov/DONKI/CME',
    NASA_CME_ANALYSIS: 'https://api.nasa.gov/DONKI/CMEAnalysis',
    OPEN_METEO_BASE: 'https://api.open-meteo.com/v1/forecast',
    // Base URL - Model is appended dynamically in Controller
    GEMINI_BASE: 'https://generativelanguage.googleapis.com/v1beta/models/',
    
    // [NEW v5.7.0] Solar Cycle Data
    SOLAR: {
        XRAY_1M: "https://services.swpc.noaa.gov/json/goes/primary/xrays-1-day.json",
        REGIONS: "https://services.swpc.noaa.gov/json/solar_regions.json",
        RADIO_FLUX: "https://services.swpc.noaa.gov/json/f107_cm_flux.json"
    }
};

// --- 4. PHYSICS & GEOGRAPHY ---

const PHYSICS_CONSTANTS = {
    AU_KM: 149597871,
    SUN_RADIUS_KM: 695700,
    L1_DISTANCE_KM: 1500000,
    EARTH_RADIUS_KM: 6371,
    MAG_POLE_LAT: 80.3,
    MAG_POLE_LON: -72.6,
    EARTH_LAT: 0,
    EARTH_LON: 0
};

// Application Defaults
const USER_DEFAULTS = {
    LAT: 43.77157710230111, 
    LON: -70.50461946207763,
    ADDRESS: "Sebago Lake Scenic Overlook"
};

// [NEW] SCOPE SENSITIVE GLOBAL STATE
// This variable is hoisted to window scope so all Models (SWM, Weather) and Controller can access it.
var userLocation = { 
    latitude: USER_DEFAULTS.LAT, 
    longitude: USER_DEFAULTS.LON, 
    name: USER_DEFAULTS.ADDRESS 
};

// Scope Widget Configuration
const SCOPE_CONFIG = {
    HORIZON_START_LAT: 90,
    HORIZON_END_LAT: 20
};

// --- 5. LOCAL WEATHER CONFIGURATION (Open-Meteo) ---

const WEATHER_CONFIG = {
    ENDPOINT: API_ENDPOINTS.OPEN_METEO_BASE,
    PARAMETERS: 'hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code,precipitation_probability,cloud_cover&forecast_days=1',
    THRESHOLDS: {
        CLOUDS_OBSCURE_RISK: 50, // >50% cloud cover is high risk (RED)
        CLOUDS_GOOD_PCT: 10,     // <10% cloud cover is optimal (GREEN)
        WIND_CHILL_KPH: 30       // >30 km/h wind speed for comfort warning
    },
    // Complete WMO Code Database (Internal Iconography)
    WMO_CODES: {
        0: { description: "Clear Sky", icon: "☀️", type: "Clear" },
        1: { description: "Mainly Clear", icon: "🌤️", type: "Clear" },
        2: { description: "Partly Cloudy", icon: "⛅", type: "Cloud" },
        3: { description: "Overcast", icon: "☁️", type: "Cloud" },
        45: { description: "Fog", icon: "🌫️", type: "Fog" },
        48: { description: "Depositing Rime Fog", icon: "🌫️", type: "Fog" },
        51: { description: "Light Drizzle", icon: "🌧️", type: "Rain" },
        53: { description: "Moderate Drizzle", icon: "🌧️", type: "Rain" },
        55: { description: "Dense Drizzle", icon: "🌧️", type: "Rain" },
        56: { description: "Light Freezing Drizzle", icon: "🌧️", type: "Freezing" },
        57: { description: "Dense Freezing Drizzle", icon: "🌧️", type: "Freezing" },
        61: { description: "Slight Rain", icon: "🌧️", type: "Rain" },
        63: { description: "Moderate Rain", icon: "🌧️", type: "Rain" },
        65: { description: "Heavy Rain", icon: "🌧️", type: "Rain" },
        66: { description: "Light Freezing Rain", icon: "🌧️", type: "Freezing" },
        67: { description: "Heavy Freezing Rain", icon: "🌧️", type: "Freezing" },
        71: { description: "Slight Snow Fall", icon: "🌨️", type: "Snow" },
        73: { description: "Moderate Snow Fall", icon: "🌨️", type: "Snow" },
        75: { description: "Heavy Snow Fall", icon: "🌨️", type: "Snow" },
        77: { description: "Snow Grains", icon: "🌨️", type: "Snow" },
        80: { description: "Slight Rain Showers", icon: "🌦️", type: "Rain" },
        81: { description: "Moderate Rain Showers", icon: "🌦️", type: "Rain" },
        82: { description: "Violent Rain Showers", icon: "🌦️", type: "Rain" },
        85: { description: "Slight Snow Showers", icon: "🌨️", type: "Snow" },
        86: { description: "Heavy Snow Showers", icon: "🌨️", type: "Snow" },
        95: { description: "Thunderstorm", icon: "⛈️", type: "Storm" },
        96: { description: "Thunderstorm with Slight Hail", icon: "⛈️", type: "Storm" },
        99: { description: "Thunderstorm with Heavy Hail", icon: "⛈️", type: "Storm" }
    }
};

// --- 6. VISUAL VOCABULARY ---

const STATUS_COLORS = {
    green: { bg: 'bg-green-600', text: 'text-green-400', hex: '#4ade80', glow: '' },
    blue: { bg: 'bg-blue-600', text: 'text-blue-400', hex: '#60a5fa', glow: '' },
    yellow: { bg: 'bg-yellow-500', text: 'text-yellow-300', hex: '#fcd34d', glow: 'glowing-yellow' },
    red: { bg: 'bg-red-600', text: 'text-red-400', hex: '#f87171', glow: 'glowing-red' },
    orange: { bg: 'bg-orange-500', text: 'text-orange-400', hex: '#fb923c', glow: 'glowing-yellow' },
    darkred: { bg: 'bg-red-900', text: 'text-red-600', hex: '#7f1d1d', glow: 'glowing-red' },
    purple: { bg: 'bg-purple-600', text: 'text-purple-400', hex: '#c084fc', glow: 'glowing-red' },
    slate: { bg: 'bg-slate-600', text: 'text-slate-400', hex: '#94a3b8', glow: '' }
};

const KPI_COLOR_MAP = {
    COLOR_G5_EXTREME_DARK_RED: "rgb(200, 0, 0)",
    COLOR_G4_SEVERE_RED: "rgb(255, 0, 0)",
    COLOR_G3_STRONG_DARK_ORANGE: "rgb(255, 150, 0)",
    COLOR_G2_MODERATE_ORANGE: "rgb(255, 200, 0)",
    COLOR_G1_MINOR_YELLOW: "rgb(246, 235, 20)",
    COLOR_G0_ACTIVE_DARK_GREEN: "rgb(91, 153, 22)",
    COLOR_G0_UNSETTLED_MEDIUM_GREEN: "rgb(146, 208, 80)",
    COLOR_G0_QUIET_LIGHT_GREEN: "rgb(203, 255, 134)",
    COLOR_UNDEFINED_MEDIUM_GRAY: "rgb(156, 163, 175)"
};

const SPARKLINE_CONFIG = {
    "Bz (IMF)": {
        min: -25, max: 25,
        bands: [
            { min: -25, max: -10, color: STATUS_COLORS.red.hex, opacity: 0.2 },
            { min: -10, max: -5, color: STATUS_COLORS.orange.hex, opacity: 0.15 },
            { min: -5, max: 25, color: STATUS_COLORS.green.hex, opacity: 0.05 }
        ],
        threshold: -10
    },
    "Bt (Total IMF)": {
        min: 0, max: 45,
        bands: [
            { min: 20, max: 45, color: STATUS_COLORS.red.hex, opacity: 0.2 },
            { min: 10, max: 20, color: STATUS_COLORS.yellow.hex, opacity: 0.15 },
            { min: 0, max: 10, color: STATUS_COLORS.green.hex, opacity: 0.05 }
        ]
    },
    "Solar Wind Density": {
        min: 0, max: 30,
        bands: [
            { min: 20, max: 30, color: STATUS_COLORS.red.hex, opacity: 0.2 },
            { min: 10, max: 20, color: STATUS_COLORS.yellow.hex, opacity: 0.15 },
            { min: 0, max: 10, color: STATUS_COLORS.green.hex, opacity: 0.05 }
        ]
    },
    "Solar Wind Speed": {
        min: 200, max: 1000,
        bands: [
            { min: 700, max: 1000, color: STATUS_COLORS.red.hex, opacity: 0.2 },
            { min: 500, max: 700, color: STATUS_COLORS.yellow.hex, opacity: 0.15 },
            { min: 200, max: 500, color: STATUS_COLORS.green.hex, opacity: 0.05 }
        ]
    },
    "Solar Wind Temperature": {
        min: 10000, max: 800000,
        bands: [
            { min: 600000, max: 1000000, color: STATUS_COLORS.red.hex, opacity: 0.2 },
            { min: 250000, max: 600000, color: STATUS_COLORS.yellow.hex, opacity: 0.15 },
            { min: 0, max: 250000, color: STATUS_COLORS.green.hex, opacity: 0.05 }
        ]
    },
    "Predicted Arrival Time": {
        min: 20, max: 80,
        bands: [
            { min: 20, max: 35, color: STATUS_COLORS.red.hex, opacity: 0.2 },
            { min: 35, max: 45, color: STATUS_COLORS.orange.hex, opacity: 0.15 },
            { min: 45, max: 80, color: STATUS_COLORS.green.hex, opacity: 0.05 }
        ]
    }
};

const VISUAL_LANGUAGE_CONFIG = {
    "Aurora Status": {
        states: [
            { id: "STORM_ACTIVE", color: "red", glow: "glowing-red", label: "STORM ACTIVE", detail: "Severe conditions currently active!" },
            { id: "ACTIVE", color: "orange", glow: "glowing-yellow", label: "ACTIVE", detail: "Conditions favorable right now." },
            { id: "CHARGING", color: "orange", glow: "", label: "CHARGING", detail: "Forecast hits high activity tonight. Prepare." },
            { id: "BUILDING", color: "yellow", glow: "", label: "BUILDING", detail: "Solar wind rising. Conditions improving." },
            { id: "WATCH", color: "blue", glow: "", label: "WATCH", detail: "Kp close to threshold." },
            { id: "DAYLIGHT", color: "slate", glow: "", label: "DAYLIGHT", detail: "Solar conditions quiet." },
            { id: "UNLIKELY", color: "green", glow: "", label: "UNLIKELY", detail: "Activity low." }
        ]
    },
    "Bz (IMF)": {
        unit: "nT",
        trendVocabulary: { rising: "SHIFTING NORTH", falling: "SHIFTING SOUTH", steady: "STEADY" },
        states: [
            { max: -10, color: "red", label: "Southward (Severe)" },
            { max: -5, color: "orange", label: "Southward (Storm)" },
            { max: -3, color: "yellow", label: "Southward (Active)" },
            { max: 0, color: "green", label: "Southward (Quiet)" },
            { max: 999, color: "slate", label: "Northward (Inactive)" }
        ]
    },
    "Solar Wind Speed": {
        unit: "km/s",
        trendVocabulary: { rising: "ACCELERATING", falling: "SLOWING", steady: "STEADY" },
        states: [
            { min: 700, color: "red", label: "Solar Storm Speed" },
            { min: 500, color: "yellow", label: "Fast Stream" },
            { min: 350, color: "green", label: "Normal Flow" },
            { min: -1, color: "slate", label: "Slow Regime" }
        ]
    },
    "Solar Wind Density": {
        unit: "p/cc",
        trendVocabulary: { rising: "DENSIFYING", falling: "THINNING", steady: "STEADY" },
        states: [
            { min: 20, color: "red", label: "High Density Shock" },
            { min: 10, color: "yellow", label: "Elevated Density" },
            { min: 4, color: "green", label: "Nominal" },
            { min: -1, color: "slate", label: "Low Density" }
        ]
    },
    "Solar Wind Temperature": {
        unit: "Kelvin",
        trendVocabulary: { rising: "HEATING", falling: "COOLING", steady: "STEADY" },
        states: [
            { min: 600000, color: "red", label: "Coronal Hole / Fast Stream" },
            { min: 250000, color: "yellow", label: "Elevated" },
            { min: 0, color: "green", label: "Nominal / CME Cold" },
            { min: -1, color: "slate", label: "Unknown" }
        ]
    },
    "Bt (Total IMF)": {
        unit: "nT",
        trendVocabulary: { rising: "INTENSIFYING", falling: "WEAKENING", steady: "STABLE" },
        states: [
            { min: 20, color: "red", label: "Extreme Field" },
            { min: 10, color: "yellow", label: "Strong Field" },
            { min: 5, color: "green", label: "Moderate Field" },
            { min: -1, color: "slate", label: "Weak Field" }
        ]
    },
    "Kp Index": {
        unit: "0-9",
        trendVocabulary: { rising: "BUILDING", falling: "SUBSIDING", steady: "STABLE" },
        states: [
            { min: 9.00, colorKey: "COLOR_G5_EXTREME_DARK_RED", label: "G5 Extreme (Kp 9)" },
            { min: 7.67, colorKey: "COLOR_G4_SEVERE_RED", label: "G4 Severe (Kp 8+)" },
            { min: 6.67, colorKey: "COLOR_G3_STRONG_DARK_ORANGE", label: "G3 Strong (Kp 7)" },
            { min: 5.67, colorKey: "COLOR_G2_MODERATE_ORANGE", label: "G2 Moderate (Kp 6)" },
            { min: 4.67, colorKey: "COLOR_G1_MINOR_YELLOW", label: "G1 Minor (Kp 5)" },
            { min: 3.67, colorKey: "COLOR_G0_ACTIVE_DARK_GREEN", label: "Active (Kp 4)" },
            { min: 2.67, colorKey: "COLOR_G0_UNSETTLED_MEDIUM_GREEN", label: "Unsettled (Kp 3)" },
            { min: 0.00, colorKey: "COLOR_G0_QUIET_LIGHT_GREEN", label: "Quiet (Kp 0-2)" },
            { min: -999, colorKey: "COLOR_UNDEFINED_MEDIUM_GRAY", label: "Data Unavailable" }
        ]
    },
    "Predicted Arrival Time": {
        unit: "min delay",
        trendVocabulary: { rising: "DELAYING", falling: "ACCELERATING", steady: "STEADY FLOW" },
        states: [
            { max: 35, color: "red", label: "Rapid Transit (<35m)" },
            { max: 45, color: "orange", label: "Fast Transit (<45m)" },
            { max: 60, color: "green", label: "Normal Transit" },
            { max: 999, color: "slate", label: "Slow Solar Wind" }
        ]
    }
};

// --- 7. PROCEDURAL PHYSICS ENGINE CONFIGURATION ---

const SOLAR_WIND_BACKGROUND_MODEL = {
    parameters: {
        kp_index: { 
            mean: 1.5, 
            typical_range_1sigma_min: 0, 
            typical_range_1sigma_max: 3, 
            min_non_storm: 0, 
            max_non_storm: 4 
        },
        bz: { 
            mean: 0, 
            typical_range_1sigma_min: -2, 
            typical_range_1sigma_max: 2, 
            min_non_storm: -5, 
            max_non_storm: 30 
        },
        bt: { 
            mean: 6.0, 
            typical_range_1sigma_min: 3, 
            typical_range_1sigma_max: 9, 
            min_non_storm: 1, 
            max_non_storm: 15 
        },
        density: { 
            mean: 7.0, 
            typical_range_1sigma_min: 3, 
            typical_range_1sigma_max: 10, 
            min_non_storm: 0.1, 
            max_non_storm: 25 
        },
        speed: { 
            mean: 420, 
            typical_range_1sigma_min: 350, 
            typical_range_1sigma_max: 500, 
            min_non_storm: 250, 
            max_non_storm: 700 
        },
        temperature: { 
            mean: 120000, 
            typical_range_1sigma_min: 50000, 
            typical_range_1sigma_max: 200000, 
            min_non_storm: 10000, 
            max_non_storm: 300000 
        }
    }
};

// --- 8. CME MONITOR CONFIGURATION ---

const CME_CONFIG = {
    CONSTANTS: {
        AU_KM: 149597871, 
        REFRESH_RATE_MS: 1000,
        LOOKBACK_DAYS_SIM: 7,
        LOOKBACK_DAYS_RAW: 30,
        LOOKBACK_DAYS_ANALYSIS: 30,
        STALE_THRESHOLD_HOURS: 12,
        RADAR_GEOMETRY: {
            SUN_X: 65,
            EARTH_X: 750,
            ECLIPTIC_CENTER_Y: 150,
            MERIDIONAL_CENTER_Y: 75,
            SUN_RADIUS_PX: 25,
            MAX_DIST_PX: 900
        },
        IMPACT_THRESHOLDS: {
            DIRECT_RATIO: 0.5,
            GLANCING_RATIO: 1.0
        }
    },
    DOM_IDS: {
        CONTAINER: 'cme-monitor-container',
        TIMER: 'cme-timer',
        STATUS_LABEL: 'cme-status-label',
        ARRIVAL_TIME: 'cme-arrival-time',
        METRICS_PANEL: 'cme-metrics-panel',
        COMPASS_CONTAINER: 'cme-compass-container',
        COMPASS_CANVAS: 'cme-compass-canvas',
        KP_VALUE: 'cme-kp-value',
        SPEED_VALUE: 'cme-speed-value',
        TYPE_VALUE: 'cme-type-value',
        SOURCE_VALUE: 'cme-source-value',
        UTC_TOGGLE: 'cme-utc-toggle',
        TEST_BTN: 'cme-test-btn'
    },
    STYLES: {
        LOADING: 'loading',
        HIDDEN: 'hidden',
        ACTIVE_BTN: 'active',
        STATE_ALERT: 'alert-color',
        STATE_WARN: 'warn-color',
        STATE_PENDING: 'pending-color',
        STATE_SAFE: 'safe-color',
        STATE_STALE: 'stale-color',
        STATE_TEST_CONTAINER: 'test-mode',
        COMPASS_GRID: '#334155',
        COMPASS_EARTH: '#3b82f6',
        COMPASS_SOURCE: '#ef4444',
        COMPASS_CLOUD: 'rgba(239, 68, 68, 0.2)'
    },
    MESSAGES: {
        OFFLINE: "OFFLINE",
        SYSTEM_FAILURE: "SYSTEM FAILURE",
        IMPACT_ARRIVED: "IMPACT ARRIVED",
        LOADING: "INITIALIZING SYSTEM...",
        ALL_CLEAR: "ALL CLEAR",
        NO_THREATS: "NO INCOMING THREATS",
        NO_DATA_DESC: "No CME impacts predicted in current data.",
        STALE_WARNING: "DATA OUTDATED",
        SYSTEM_WARNING: "SYSTEM WARNING",
        RATE_LIMIT: "API LIMIT REACHED"
    },
};

// --- 9. GLOBAL STATE TEMPLATES ---

const INITIAL_DATA_STATE = {
    kpIndex: 0.0,
    bz: 0.0,
    bt: 0.0,
    windSpeed: 0,
    windDensity: 0.0,
    windTemp: 0,
    propagationDelay: 0,
    predictedArrivalTime: { utc: "...", local: "..." },
    speedHistory: [],
    btHistory: [],
    densityHistory: [],
    bzHistory: [],
    tempHistory: [],
    transitDelayHistory: [],
    kpHistory: [],
    kpForecast: [],
    windTrend: "STEADY",
    kpAllData: [],
    forecastPeakKp: 0,
    solarTimestamp: null,
    isNight: false,
    moonPhase: 0,
    sunPosition: { altitude: 0, azimuth: 0 }
};

var userGeomagneticLatitude = 60.0;
var currentTimezone = 'UTC';
var celestialTimes = {};
var currentAuroraStatus = "Initializing...";

// --- 10. BRIDGE POLYFILL ---
if (typeof window.CMEMonitor === 'undefined') { window.CMEMonitor = {}; }
window.CMEMonitor.Config = CME_CONFIG;