/**
 * Central configuration, endpoints, visual vocabulary, and physics profiles.
 */

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'v8.21.0';
export const APP_BUILD_DT = typeof __APP_BUILD_DT__ !== 'undefined' ? __APP_BUILD_DT__ : '2026-12-06T13:30:00-05:00';

export const MODULE_MANIFEST = [
  { key: 'swm-config', file: 'src/config/swm-config.js', version: APP_VERSION },
  { key: 'card-registry', file: 'src/core/card-registry.js', version: APP_VERSION },
  { key: 'store', file: 'src/core/store.js', version: APP_VERSION },
  { key: 'network', file: 'src/utils/network.js', version: APP_VERSION },
  { key: 'sanitize', file: 'src/utils/sanitize.js', version: APP_VERSION },
  { key: 'storage', file: 'src/utils/storage.js', version: APP_VERSION },
  { key: 'time', file: 'src/utils/time.js', version: APP_VERSION },
  { key: 'swm-utils', file: 'src/views/swm-view-utils.js', version: APP_VERSION },
  { key: 'swm-charts', file: 'src/views/swm-charts.js', version: APP_VERSION },
  { key: 'swm-diagnostics', file: 'src/diagnostics/swm-diagnostics.js', version: APP_VERSION },
  { key: 'swm-model', file: 'src/models/swm-model.js', version: APP_VERSION },
  { key: 'kp-model', file: 'src/models/swm-model-kp.js', version: APP_VERSION },
  { key: 'swm-simulator', file: 'src/models/swm-simulator.js', version: APP_VERSION },
  { key: 'aurora-model', file: 'src/models/swm-model-aurora.js', version: APP_VERSION },
  { key: 'astro-events-model', file: 'src/models/swm-model-astro-events.js', version: APP_VERSION },
  { key: 'weather-model', file: 'src/models/swm-model-weather.js', version: APP_VERSION },
  { key: 'nws-model', file: 'src/models/swm-model-nws.js', version: APP_VERSION },
  { key: 'radar-model', file: 'src/models/swm-model-radar.js', version: APP_VERSION },
  { key: 'pws-model', file: 'src/models/swm-model-pws.js', version: APP_VERSION },
  { key: 'cme-model', file: 'src/models/cme-model.js', version: APP_VERSION },
  { key: 'solar-model', file: 'src/models/swm-model-solar.js', version: APP_VERSION },
  { key: 'sky-model', file: 'src/models/swm-model-sky.js', version: APP_VERSION },
  { key: 'star-catalog', file: 'src/models/swm-star-catalog.js', version: APP_VERSION },
  { key: 'swm-telemetry', file: 'src/views/swm-view-telemetry.js', version: APP_VERSION },
  { key: 'hud-view', file: 'src/views/swm-view-hud.js', version: APP_VERSION },
  { key: 'aurora-view', file: 'src/views/swm-view-aurora.js', version: APP_VERSION },
  { key: 'swm-astro', file: 'src/views/swm-view-astro.js', version: APP_VERSION },
  { key: 'astro-events-view', file: 'src/views/swm-view-astro-events.js', version: APP_VERSION },
  { key: 'sky-view', file: 'src/views/swm-view-sky.js', version: APP_VERSION },
  { key: 'sky-editor-view', file: 'src/views/swm-view-sky-editor.js', version: APP_VERSION },
  { key: 'swm-weather', file: 'src/views/swm-view-weather.js', version: APP_VERSION },
  { key: 'radar-view', file: 'src/views/swm-view-radar.js', version: APP_VERSION },
  { key: 'radar-metar-view', file: 'src/views/swm-view-radar-metar.js', version: APP_VERSION },
  { key: 'pws-view', file: 'src/views/swm-view-pws.js', version: APP_VERSION },
  { key: 'pws-zones-view', file: 'src/views/swm-view-pws-zones.js', version: APP_VERSION },
  { key: 'swm-scope', file: 'src/views/swm-view-scope.js', version: APP_VERSION },
  { key: 'cme-view', file: 'src/views/cme-view.js', version: APP_VERSION },
  { key: 'cme-radar-svg', file: 'src/views/cme-radar-svg.js', version: APP_VERSION },
  { key: 'swm-chrome', file: 'src/views/swm-view-chrome.js', version: APP_VERSION },
  { key: 'settings-ctrl', file: 'src/ui/settings-controller.js', version: APP_VERSION },
  { key: 'chassis', file: 'index.html + src/main.js', version: APP_VERSION },
];

export const SECRETS = {
  NASA_API_KEY: 'DEMO_KEY',
};

export const CONFIG = {
  REFRESH_RATES: {
    SOLAR_WIND: 60000,
    KP_INDEX: 900000,
    CME_DATA: 3600000,
    SOLAR_CYCLE: 300000,
    LOCAL_WEATHER: 1800000,
    RADAR_SAT: 600000,
    PWS: 60000,
    HPI: 300000,
    OVATION: 600000,
  },
  THRESHOLDS: {
    KP_LATITUDE: [
      { lat: 64, kp: 1 },
      { lat: 60, kp: 3 },
      { lat: 55, kp: 4 },
      { lat: 50, kp: 5 },
      { lat: 45, kp: 6 },
    ],
    BZ_SEVERE: -15,
    BZ_ACTIVE: -5,
    WIND_FAST: 600,
    KP_STORM_BUFFER: 2,
    KP_WATCH_BUFFER: 1,
  },
  SOLAR_THRESHOLDS: {
    CLASSES: [
      { id: 'A', label: 'A-Class', min: 0, color: '#3b82f6', desc: 'Background' },
      { id: 'B', label: 'B-Class', min: 1e-7, color: '#60a5fa', desc: 'Quiet' },
      { id: 'C', label: 'C-Class', min: 1e-6, color: '#fbbf24', desc: 'Active' },
      { id: 'M', label: 'M-Class', min: 1e-5, color: '#f97316', desc: 'Flare Warning' },
      { id: 'X', label: 'X-Class', min: 1e-4, color: '#ef4444', desc: 'Solar Storm' },
    ],
    SCALE_MAX: 1e-3,
  },
};

export const CELESTIAL_CONFIG = {
  TWILIGHT_ANGLE: -6,
  DARKNESS_ANGLE: -18,
  MOON_IMPACT_THRESHOLD: 0.75,
};

export const API_ENDPOINTS = {
  NOAA_KP: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json',
  NOAA_KP_3DAY_TEXT: 'https://services.swpc.noaa.gov/text/3-day-geomag-forecast.txt',
  NOAA_WIND: 'https://services.swpc.noaa.gov/products/geospace/propagated-solar-wind.json',
  NOAA_HPI: 'https://services.swpc.noaa.gov/text/aurora-nowcast-hemi-power.txt',
  NOAA_OVATION: 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',
  NASA_DONKI_WEB: 'https://kauai.ccmc.gsfc.nasa.gov/DONKI/',
  NASA_CME_SIM: 'https://api.nasa.gov/DONKI/WSAEnlilSimulations',
  NASA_CME_RAW: 'https://api.nasa.gov/DONKI/CME',
  NASA_CME_ANALYSIS: 'https://api.nasa.gov/DONKI/CMEAnalysis',
  OPEN_METEO_BASE: 'https://api.open-meteo.com/v1/forecast',
  NWS_BASE: 'https://api.weather.gov',
  RAINVIEWER_MAPS: 'https://api.rainviewer.com/public/weather-maps.json',
  REALEARTH_TIMES: 'https://realearth.ssec.wisc.edu/api/times',
  ECOWITT_V3_REALTIME: 'https://api.ecowitt.net/api/v3/device/real_time',
  SOLAR: {
    XRAY_1M: 'https://services.swpc.noaa.gov/json/goes/primary/xrays-1-day.json',
    REGIONS: 'https://services.swpc.noaa.gov/json/solar_regions.json',
    RADIO_FLUX: 'https://services.swpc.noaa.gov/json/f107_cm_flux.json',
  },
};

export const PHYSICS_CONSTANTS = {
  AU_KM: 149597871,
  SUN_RADIUS_KM: 695700,
  L1_DISTANCE_KM: 1500000,
  EARTH_RADIUS_KM: 6371,
  MAG_POLE_LAT: 80.3,
  MAG_POLE_LON: -72.6,
};

export const USER_DEFAULTS = {
  LAT: 45.0,
  LON: -70.0,
  ADDRESS: 'Observatory Default (Set in Settings)',
};

export const SCOPE_CONFIG = {
  HORIZON_START_LAT: 90,
  HORIZON_END_LAT: 20,
};

export const WEATHER_CONFIG = {
  ENDPOINT: API_ENDPOINTS.OPEN_METEO_BASE,
  NWS_BASE: API_ENDPOINTS.NWS_BASE,
  NWS_MAX_OBS_AGE_MIN: 180,
  NWS_AGED_OBS_MIN: 75,
  NWS_OVERRIDE_MAX_DIST_KM: 100,
  NWS_DISCREPANCY_SPREAD: 35,
  MANUAL_SKY_TTL_MS: 2 * 60 * 60 * 1000,
  MANUAL_SKY_PRESETS: {
    clear: { id: 'clear', label: 'Clear', shortLabel: 'Clear', cloudPct: 0, weatherCode: 0, status: 'green', icon: '✨', description: 'Manual Report: Clear Sky.' },
    partly: { id: 'partly', label: 'Partly Cloudy', shortLabel: 'Partly', cloudPct: 40, weatherCode: 2, status: 'yellow', icon: '⛅', description: 'Manual Report: Partly Cloudy.' },
    cloudy: { id: 'cloudy', label: 'Overcast', shortLabel: 'Cloudy', cloudPct: 95, weatherCode: 3, status: 'red', icon: '☁️', description: 'Manual Report: Overcast Sky.' },
    precip: { id: 'precip', label: 'Precipitation', shortLabel: 'Precip', cloudPct: 100, weatherCode: 51, status: 'red', icon: '🌧️', description: 'Manual Report: Drizzle / Precipitation.' },
  },
  PARAMETERS:
    'current=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility&minutely_15=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,precipitation&forecast_minutely_15=4&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,precipitation_probability,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility&forecast_days=2&timezone=GMT&models=gfs_seamless,ecmwf_ifs025,icon_seamless,gem_seamless',
  MODELS: ['gfs_seamless', 'ecmwf_ifs025', 'icon_seamless', 'gem_seamless'],
  MODEL_LABELS: { gfs_seamless: 'GFS/HRRR', ecmwf_ifs025: 'ECMWF', icon_seamless: 'ICON', gem_seamless: 'GEM' },
  THRESHOLDS: {
    CLOUDS_OBSCURE_RISK: 50,
    CLOUDS_GOOD_PCT: 10,
    WIND_CHILL_KPH: 30,
    MODEL_DISAGREE_SPREAD: 30,
  },
  WMO_CODES: {
    0: { description: 'Clear Sky', icon: '☀️', type: 'Clear' },
    1: { description: 'Mainly Clear', icon: '🌤️', type: 'Clear' },
    2: { description: 'Partly Cloudy', icon: '⛅', type: 'Cloud' },
    3: { description: 'Overcast', icon: '☁️', type: 'Cloud' },
    45: { description: 'Fog', icon: '🌫️', type: 'Fog' },
    48: { description: 'Depositing Rime Fog', icon: '🌫️', type: 'Fog' },
    51: { description: 'Light Drizzle', icon: '🌧️', type: 'Rain' },
    53: { description: 'Moderate Drizzle', icon: '🌧️', type: 'Rain' },
    55: { description: 'Dense Drizzle', icon: '🌧️', type: 'Rain' },
    56: { description: 'Light Freezing Drizzle', icon: '🌧️', type: 'Freezing' },
    57: { description: 'Dense Freezing Drizzle', icon: '🌧️', type: 'Freezing' },
    61: { description: 'Slight Rain', icon: '🌧️', type: 'Rain' },
    63: { description: 'Moderate Rain', icon: '🌧️', type: 'Rain' },
    65: { description: 'Heavy Rain', icon: '🌧️', type: 'Rain' },
    66: { description: 'Light Freezing Rain', icon: '🌧️', type: 'Freezing' },
    67: { description: 'Heavy Freezing Rain', icon: '🌧️', type: 'Freezing' },
    71: { description: 'Slight Snow Fall', icon: '🌨️', type: 'Snow' },
    73: { description: 'Moderate Snow Fall', icon: '🌨️', type: 'Snow' },
    75: { description: 'Heavy Snow Fall', icon: '🌨️', type: 'Snow' },
    77: { description: 'Snow Grains', icon: '🌨️', type: 'Snow' },
    80: { description: 'Slight Rain Showers', icon: '🌦️', type: 'Rain' },
    81: { description: 'Moderate Rain Showers', icon: '🌦️', type: 'Rain' },
    82: { description: 'Violent Rain Showers', icon: '🌦️', type: 'Rain' },
    85: { description: 'Slight Snow Showers', icon: '🌨️', type: 'Snow' },
    86: { description: 'Heavy Snow Showers', icon: '🌨️', type: 'Snow' },
    95: { description: 'Thunderstorm', icon: '⛈️', type: 'Storm' },
    96: { description: 'Thunderstorm with Slight Hail', icon: '⛈️', type: 'Storm' },
    99: { description: 'Thunderstorm with Heavy Hail', icon: '⛈️', type: 'Storm' },
  },
};

export const STATUS_COLORS = {
  green: { bg: 'bg-green-600', text: 'text-green-400', hex: '#4ade80', glow: '' },
  blue: { bg: 'bg-blue-600', text: 'text-blue-400', hex: '#60a5fa', glow: '' },
  yellow: { bg: 'bg-yellow-500', text: 'text-yellow-300', hex: '#fcd34d', glow: 'glowing-yellow' },
  red: { bg: 'bg-red-600', text: 'text-red-400', hex: '#f87171', glow: 'glowing-red' },
  orange: { bg: 'bg-orange-500', text: 'text-orange-400', hex: '#fb923c', glow: 'glowing-yellow' },
  darkred: { bg: 'bg-red-900', text: 'text-red-600', hex: '#7f1d1d', glow: 'glowing-red' },
  purple: { bg: 'bg-purple-600', text: 'text-purple-400', hex: '#c084fc', glow: 'glowing-red' },
  slate: { bg: 'bg-slate-600', text: 'text-slate-400', hex: '#94a3b8', glow: '' },
};

export const KPI_COLOR_MAP = {
  COLOR_G5_EXTREME_DARK_RED: 'rgb(200, 0, 0)',
  COLOR_G4_SEVERE_RED: 'rgb(255, 0, 0)',
  COLOR_G3_STRONG_DARK_ORANGE: 'rgb(255, 150, 0)',
  COLOR_G2_MODERATE_ORANGE: 'rgb(255, 200, 0)',
  COLOR_G1_MINOR_YELLOW: 'rgb(246, 235, 20)',
  COLOR_G0_ACTIVE_DARK_GREEN: 'rgb(91, 153, 22)',
  COLOR_G0_UNSETTLED_MEDIUM_GREEN: 'rgb(146, 208, 80)',
  COLOR_G0_QUIET_LIGHT_GREEN: 'rgb(203, 255, 134)',
  COLOR_UNDEFINED_MEDIUM_GRAY: 'rgb(156, 163, 175)',
};

export const SPARKLINE_CONFIG = {
  'Bz (IMF)': {
    min: -25,
    max: 25,
    bands: [
      { min: -25, max: -10, color: STATUS_COLORS.red.hex, opacity: 0.2 },
      { min: -10, max: -5, color: STATUS_COLORS.orange.hex, opacity: 0.15 },
      { min: -5, max: 25, color: STATUS_COLORS.green.hex, opacity: 0.05 },
    ],
    threshold: -10,
  },
  'Bt (Total IMF)': {
    min: 0,
    max: 45,
    bands: [
      { min: 20, max: 45, color: STATUS_COLORS.red.hex, opacity: 0.2 },
      { min: 10, max: 20, color: STATUS_COLORS.yellow.hex, opacity: 0.15 },
      { min: 0, max: 10, color: STATUS_COLORS.green.hex, opacity: 0.05 },
    ],
  },
  'Solar Wind Density': {
    min: 0,
    max: 30,
    bands: [
      { min: 20, max: 30, color: STATUS_COLORS.red.hex, opacity: 0.2 },
      { min: 10, max: 20, color: STATUS_COLORS.yellow.hex, opacity: 0.15 },
      { min: 0, max: 10, color: STATUS_COLORS.green.hex, opacity: 0.05 },
    ],
  },
  'Solar Wind Speed': {
    min: 200,
    max: 1000,
    bands: [
      { min: 700, max: 1000, color: STATUS_COLORS.red.hex, opacity: 0.2 },
      { min: 500, max: 700, color: STATUS_COLORS.yellow.hex, opacity: 0.15 },
      { min: 200, max: 500, color: STATUS_COLORS.green.hex, opacity: 0.05 },
    ],
  },
  'Solar Wind Temperature': {
    min: 10000,
    max: 800000,
    bands: [
      { min: 600000, max: 1000000, color: STATUS_COLORS.red.hex, opacity: 0.2 },
      { min: 250000, max: 600000, color: STATUS_COLORS.yellow.hex, opacity: 0.15 },
      { min: 0, max: 250000, color: STATUS_COLORS.green.hex, opacity: 0.05 },
    ],
  },
  'Predicted Arrival Time': {
    min: 20,
    max: 80,
    bands: [
      { min: 20, max: 35, color: STATUS_COLORS.red.hex, opacity: 0.2 },
      { min: 35, max: 45, color: STATUS_COLORS.orange.hex, opacity: 0.15 },
      { min: 45, max: 80, color: STATUS_COLORS.green.hex, opacity: 0.05 },
    ],
  },
};

export const VISUAL_LANGUAGE_CONFIG = {
  'Aurora Status': {
    states: [
      { id: 'STORM_ACTIVE', color: 'red', glow: 'glowing-red', label: 'STORM ACTIVE', detail: 'Severe conditions currently active!' },
      { id: 'ACTIVE', color: 'orange', glow: 'glowing-yellow', label: 'ACTIVE', detail: 'Conditions favorable right now.' },
      { id: 'CHARGING', color: 'orange', glow: '', label: 'CHARGING', detail: 'Forecast hits high activity tonight. Prepare.' },
      { id: 'BUILDING', color: 'yellow', glow: '', label: 'BUILDING', detail: 'Solar wind rising. Conditions improving.' },
      { id: 'WATCH', color: 'blue', glow: '', label: 'WATCH', detail: 'Kp close to threshold.' },
      { id: 'DAYLIGHT', color: 'slate', glow: '', label: 'DAYLIGHT', detail: 'Solar conditions quiet.' },
      { id: 'UNLIKELY', color: 'green', glow: '', label: 'UNLIKELY', detail: 'Activity low.' },
    ],
  },
  'Bz (IMF)': {
    unit: 'nT',
    trendVocabulary: { rising: 'SHIFTING NORTH', falling: 'SHIFTING SOUTH', steady: 'STEADY' },
    states: [
      { max: -10, color: 'red', label: 'Southward (Severe)' },
      { max: -5, color: 'orange', label: 'Southward (Storm)' },
      { max: -3, color: 'yellow', label: 'Southward (Active)' },
      { max: 0, color: 'green', label: 'Southward (Quiet)' },
      { max: 999, color: 'slate', label: 'Northward (Inactive)' },
    ],
  },
  'Solar Wind Speed': {
    unit: 'km/s',
    trendVocabulary: { rising: 'ACCELERATING', falling: 'SLOWING', steady: 'STEADY' },
    states: [
      { min: 700, color: 'red', label: 'Solar Storm Speed' },
      { min: 500, color: 'yellow', label: 'Fast Stream' },
      { min: 350, color: 'green', label: 'Normal Flow' },
      { min: -1, color: 'slate', label: 'Slow Regime' },
    ],
  },
  'Solar Wind Density': {
    unit: 'p/cc',
    trendVocabulary: { rising: 'DENSIFYING', falling: 'THINNING', steady: 'STEADY' },
    states: [
      { min: 20, color: 'red', label: 'High Density Shock' },
      { min: 10, color: 'yellow', label: 'Elevated Density' },
      { min: 4, color: 'green', label: 'Nominal' },
      { min: -1, color: 'slate', label: 'Low Density' },
    ],
  },
  'Solar Wind Temperature': {
    unit: 'K',
    trendVocabulary: { rising: 'HEATING', falling: 'COOLING', steady: 'STEADY' },
    states: [
      { min: 600000, color: 'red', label: 'Coronal Hole / Fast Stream' },
      { min: 250000, color: 'yellow', label: 'Elevated' },
      { min: 0, color: 'green', label: 'Nominal / CME Cold' },
      { min: -1, color: 'slate', label: 'Unknown' },
    ],
  },
  'Bt (Total IMF)': {
    unit: 'nT',
    trendVocabulary: { rising: 'INTENSIFYING', falling: 'WEAKENING', steady: 'STABLE' },
    states: [
      { min: 20, color: 'red', label: 'Extreme Field' },
      { min: 10, color: 'yellow', label: 'Strong Field' },
      { min: 5, color: 'green', label: 'Moderate Field' },
      { min: -1, color: 'slate', label: 'Weak Field' },
    ],
  },
  'Kp Index': {
    unit: '0-9',
    trendVocabulary: { rising: 'BUILDING', falling: 'SUBSIDING', steady: 'STABLE' },
    states: [
      { min: 9.0, colorKey: 'COLOR_G5_EXTREME_DARK_RED', label: 'G5 Extreme (Kp 9)' },
      { min: 7.67, colorKey: 'COLOR_G4_SEVERE_RED', label: 'G4 Severe (Kp 8+)' },
      { min: 6.67, colorKey: 'COLOR_G3_STRONG_DARK_ORANGE', label: 'G3 Strong (Kp 7)' },
      { min: 5.67, colorKey: 'COLOR_G2_MODERATE_ORANGE', label: 'G2 Moderate (Kp 6)' },
      { min: 4.67, colorKey: 'COLOR_G1_MINOR_YELLOW', label: 'G1 Minor (Kp 5)' },
      { min: 3.67, colorKey: 'COLOR_G0_ACTIVE_DARK_GREEN', label: 'Active (Kp 4)' },
      { min: 2.67, colorKey: 'COLOR_G0_UNSETTLED_MEDIUM_GREEN', label: 'Unsettled (Kp 3)' },
      { min: 0.0, colorKey: 'COLOR_G0_QUIET_LIGHT_GREEN', label: 'Quiet (Kp 0-2)' },
      { min: -999, colorKey: 'COLOR_UNDEFINED_MEDIUM_GRAY', label: 'Data Unavailable' },
    ],
  },
  'Predicted Arrival Time': {
    unit: 'min delay',
    trendVocabulary: { rising: 'DELAYING', falling: 'ACCELERATING', steady: 'STEADY FLOW' },
    states: [
      { max: 35, color: 'red', label: 'Rapid Transit (<35m)' },
      { max: 45, color: 'orange', label: 'Fast Transit (<45m)' },
      { max: 60, color: 'green', label: 'Normal Transit' },
      { max: 999, color: 'slate', label: 'Slow Solar Wind' },
    ],
  },
};

export const SOLAR_WIND_BACKGROUND_MODEL = {
  parameters: {
    kp_index: { mean: 1.5, typical_range_1sigma_min: 0, typical_range_1sigma_max: 3, min_non_storm: 0, max_non_storm: 4 },
    bz: { mean: 0, typical_range_1sigma_min: -2, typical_range_1sigma_max: 2, min_non_storm: -5, max_non_storm: 30 },
    bt: { mean: 6.0, typical_range_1sigma_min: 3, typical_range_1sigma_max: 9, min_non_storm: 1, max_non_storm: 15 },
    density: { mean: 7.0, typical_range_1sigma_min: 3, typical_range_1sigma_max: 10, min_non_storm: 0.1, max_non_storm: 25 },
    speed: { mean: 420, typical_range_1sigma_min: 350, typical_range_1sigma_max: 500, min_non_storm: 250, max_non_storm: 700 },
    temperature: { mean: 120000, typical_range_1sigma_min: 50000, typical_range_1sigma_max: 200000, min_non_storm: 10000, max_non_storm: 300000 },
  },
};

export const CME_CONFIG = {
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
      MAX_DIST_PX: 900,
    },
    IMPACT_THRESHOLDS: {
      DIRECT_RATIO: 0.5,
      GLANCING_RATIO: 1.0,
    },
  },
};

export const INITIAL_DATA_STATE = {
  kpIndex: 0.0,
  bz: 0.0,
  bt: 0.0,
  windSpeed: 0,
  windDensity: 0.0,
  windTemp: 0,
  propagationDelay: 0,
  predictedArrivalTime: { utc: '...', local: '...' },
  speedHistory: [],
  btHistory: [],
  densityHistory: [],
  bzHistory: [],
  tempHistory: [],
  transitDelayHistory: [],
  kpHistory: [],
  kpForecast: [],
  windTrend: 'STEADY',
  kpAllData: [],
  forecastPeakKp: 0,
  solarTimestamp: null,
  isNight: false,
  moonPhase: 0,
  sunPosition: { altitude: 0, azimuth: 0 },
};

export const RADAR_CONFIG = {
  DEFAULT_ZOOM: 6,
  MIN_ZOOM: 4,
  MAX_ZOOM: 7,
  DEFAULT_LAYER: 'radar-ir',
  DEFAULT_OPACITY: 0.72,
  RAINVIEWER_ALLOWED_HOSTS: ['tilecache.rainviewer.com'],
  ESRI_DARK_BASE: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile',
  ESRI_REFERENCE_OVERLAY: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile',
  IEM_TILE_BASE: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0',
  REALEARTH_TILE_BASE: 'https://realearth.ssec.wisc.edu/tiles',
  REALEARTH_EAST_PRODUCT: 'G19-ABI-CONUS-BAND13',
  REALEARTH_WEST_PRODUCT: 'G18-ABI-CONUS-BAND13',
  REALEARTH_MAX_FRAMES: 12,
  REALEARTH_FRAME_STEP: 2,
  GOES_CDN_BASE: 'https://cdn.star.nesdis.noaa.gov',
  NEXRAD_FRAME_OFFSETS: [50, 45, 40, 35, 30, 25, 20, 15, 10, 5, 0],
};

export const PWS_CONFIG = {
  STORAGE_KEY: 'swm_pws_config_v1',
  LABELS_STORAGE_KEY: 'swm_pws_labels_v1',
  MAX_AGE_MIN: 30,
  PRESSURE_HISTORY_MAX_MS: 3 * 60 * 60 * 1000,
  PRESSURE_TREND_THRESHOLD_HPA: 1.0,
  UNIT_PARAMS: 'call_back=all&temp_unitid=1&wind_speed_unitid=7&pressure_unitid=3&rainfall_unitid=12&solar_irradiance_unitid=16',
};
