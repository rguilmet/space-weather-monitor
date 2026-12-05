import { WEATHER_CONFIG } from '../config/swm-config.js';
import { parseUtcTimestamp } from '../utils/time.js';

function _estimateDewPointC(tempC, rh) {
  if (!Number.isFinite(tempC) || !Number.isFinite(rh) || rh <= 0) return NaN;
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(Math.min(100, Math.max(1, rh)) / 100) + (a * tempC) / (b + tempC);
  return (b * alpha) / (a - alpha);
}

export function generateChaserRating(current) {
  if (!current) {
    return { status: 'fallback', description: 'N/A: Weather Data Unavailable' };
  }

  const clouds = current.cloud_cover !== null && current.cloud_cover !== undefined ? current.cloud_cover : 100;
  const wind = current.wind_speed_10m !== null && current.wind_speed_10m !== undefined ? current.wind_speed_10m : 0;

  const thresholds = WEATHER_CONFIG.THRESHOLDS;
  const status = { status: 'green', description: 'Optimal Sky: Clear & Calm.' };

  if (clouds >= thresholds.CLOUDS_OBSCURE_RISK) {
    status.status = 'red';
    status.description = `Obscured: ${clouds}% Cloud Cover.`;
  } else if (clouds > thresholds.CLOUDS_GOOD_PCT) {
    status.status = 'yellow';
    status.description = `Partial View Risk: ${clouds}% Cloud Cover.`;
  }

  if (wind >= thresholds.WIND_CHILL_KPH && status.status !== 'red') {
    status.status = 'orange';
    status.description = `Cold Comfort Risk: High Wind (${wind.toFixed(0)} km/h).`;
  }

  return status;
}

export function parseOpenMeteoResponse(rawData, now = new Date()) {
  if (!rawData || !rawData.hourly || !Array.isArray(rawData.hourly.time)) return null;
  const hourly = rawData.hourly;
  const times = hourly.time;

  let closestIndex = -1;
  let minDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const forecastTime = parseUtcTimestamp(times[i]);
    const diff = forecastTime.getTime() - now.getTime();
    if (diff >= -3540000 && diff < minDiff) {
      minDiff = diff;
      closestIndex = i;
    }
  }
  if (closestIndex === -1) return null;

  const tempC = hourly.temperature_2m[closestIndex];
  const relHum = hourly.relative_humidity_2m[closestIndex];
  const rawDew = Array.isArray(hourly.dew_point_2m) ? hourly.dew_point_2m[closestIndex] : NaN;
  const dewPointC = Number.isFinite(rawDew) ? rawDew : _estimateDewPointC(tempC, relHum);

  const currentWeather = {
    time: parseUtcTimestamp(hourly.time[closestIndex]),
    temperature_2m: tempC,
    relative_humidity_2m: relHum,
    dew_point_2m: dewPointC,
    wind_speed_10m: hourly.wind_speed_10m[closestIndex],
    wind_direction_10m: hourly.wind_direction_10m[closestIndex],
    weather_code: hourly.weather_code[closestIndex],
    precipitation_probability: hourly.precipitation_probability[closestIndex],
    cloud_cover: hourly.cloud_cover[closestIndex],
  };

  const forecastArray = times.map((t, i) => ({
    time: parseUtcTimestamp(t),
    cloud_cover: hourly.cloud_cover[i],
  }));

  const next12hClouds = times.slice(closestIndex, closestIndex + 12).map((t, offset) => ({
    time: parseUtcTimestamp(t),
    cloud_cover: hourly.cloud_cover[closestIndex + offset],
  }));

  return { currentWeather, forecastArray, next12hClouds };
}

export const SWMWeatherModel = (() => {
  const state = {
    currentWeather: null,
    forecastArray: [],
    next12hClouds: [],
    lastFetch: null,
    isStale: true,
  };

  let _internalLocation = null;

  async function _fetchJson() {
    if (!_internalLocation || !Number.isFinite(_internalLocation.latitude) || !Number.isFinite(_internalLocation.longitude)) {
      return null;
    }
    const url = `${WEATHER_CONFIG.ENDPOINT}?latitude=${_internalLocation.latitude}&longitude=${_internalLocation.longitude}&${WEATHER_CONFIG.PARAMETERS}`;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Open-Meteo API status ${response.status}`);
      return await response.json();
    } catch (error) {
      console.error('WeatherModel: Fetch failed:', error);
      return null;
    }
  }

  async function updateData(overrideLocation = null) {
    if (overrideLocation) _internalLocation = overrideLocation;
    const rawData = await _fetchJson();
    const parsed = parseOpenMeteoResponse(rawData);
    if (!parsed) {
      state.isStale = true;
      return false;
    }
    state.currentWeather = parsed.currentWeather;
    state.forecastArray = parsed.forecastArray;
    state.next12hClouds = parsed.next12hClouds;
    state.lastFetch = new Date();
    state.isStale = false;
    return true;
  }

  return {
    updateData,
    getState: () => ({
      ...state,
      rating: generateChaserRating(state.currentWeather),
    }),
  };
})();
