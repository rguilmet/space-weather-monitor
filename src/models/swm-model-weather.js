import { WEATHER_CONFIG } from '../config/swm-config.js';
import { parseUtcTimestamp } from '../utils/time.js';

function _estimateDewPointC(tempC, rh) {
  if (!Number.isFinite(tempC) || !Number.isFinite(rh) || rh <= 0) return NaN;
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(Math.min(100, Math.max(1, rh)) / 100) + (a * tempC) / (b + tempC);
  return (b * alpha) / (a - alpha);
}

function _optNum(arr, idx) {
  if (!Array.isArray(arr) || idx < 0 || idx >= arr.length) return null;
  const n = Number(arr[idx]);
  return Number.isFinite(n) ? n : null;
}

export function computeClearingSummary(current, next12hClouds = []) {
  if (!current || !Array.isArray(next12hClouds) || next12hClouds.length === 0) {
    return null;
  }
  const curClouds = Number(current.cloud_cover);
  if (!Number.isFinite(curClouds)) return null;

  if (curClouds > 20) {
    const clearIdx = next12hClouds.findIndex((pt, idx) => idx >= 1 && Number.isFinite(pt?.cloud_cover) && pt.cloud_cover <= 20);
    if (clearIdx === -1) return { status: 'CLOUDY' };
    let clearHours = 0;
    for (let j = clearIdx; j < next12hClouds.length; j++) {
      if (Number(next12hClouds[j]?.cloud_cover) <= 20) clearHours++;
      else break;
    }
    return {
      status: 'CLEARING',
      clearTime: next12hClouds[clearIdx].time,
      clearHours,
    };
  }

  let clearHours = 0;
  let untilTime = null;
  for (let i = 0; i < next12hClouds.length; i++) {
    const c = Number(next12hClouds[i]?.cloud_cover);
    if (Number.isFinite(c) && c >= 50) {
      untilTime = next12hClouds[i].time;
      break;
    }
    clearHours++;
  }
  if (!untilTime) {
    return { status: 'ALL_CLEAR', clearHours };
  }
  return { status: 'CLEAR_UNTIL', untilTime, clearHours };
}

export function generateChaserRating(current) {
  if (!current) {
    return { status: 'fallback', description: 'N/A: Weather Data Unavailable' };
  }

  const clouds = current.cloud_cover !== null && current.cloud_cover !== undefined ? current.cloud_cover : 100;
  const wind = current.wind_speed_10m !== null && current.wind_speed_10m !== undefined ? current.wind_speed_10m : 0;

  const thresholds = WEATHER_CONFIG.THRESHOLDS;
  const status = { status: 'green', description: 'Optimal Sky: Clear & Calm.' };

  const lowC = Number.isFinite(current.cloud_cover_low) ? current.cloud_cover_low : null;
  const midC = Number.isFinite(current.cloud_cover_mid) ? current.cloud_cover_mid : null;
  const highC = Number.isFinite(current.cloud_cover_high) ? current.cloud_cover_high : null;
  const isThinHighCirrus =
    clouds >= thresholds.CLOUDS_OBSCURE_RISK &&
    highC !== null &&
    highC >= 50 &&
    (lowC === null || lowC < 20) &&
    (midC === null || midC < 25);

  if (isThinHighCirrus) {
    status.status = 'yellow';
    status.description = `Thin High Cirrus (${Math.round(clouds)}%): Bright aurora/planets may show.`;
  } else if (clouds >= thresholds.CLOUDS_OBSCURE_RISK) {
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
  let minAbsDiff = Infinity;
  let minSignedDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const forecastTime = parseUtcTimestamp(times[i]);
    const diff = forecastTime.getTime() - now.getTime();
    const absDiff = Math.abs(diff);
    if (absDiff < minAbsDiff || (absDiff === minAbsDiff && diff > minSignedDiff)) {
      minAbsDiff = absDiff;
      minSignedDiff = diff;
      closestIndex = i;
    }
  }
  if (closestIndex === -1) return null;

  const cur = rawData.current && rawData.current.time ? rawData.current : null;
  const tempC = cur && Number.isFinite(cur.temperature_2m) ? cur.temperature_2m : hourly.temperature_2m[closestIndex];
  const relHum =
    cur && Number.isFinite(cur.relative_humidity_2m) ? cur.relative_humidity_2m : hourly.relative_humidity_2m[closestIndex];
  const rawDew =
    cur && Number.isFinite(cur.dew_point_2m) ? cur.dew_point_2m : _optNum(hourly.dew_point_2m, closestIndex);
  const dewPointC = Number.isFinite(rawDew) ? rawDew : _estimateDewPointC(tempC, relHum);

  const currentWeather = {
    time: cur ? parseUtcTimestamp(cur.time) : parseUtcTimestamp(hourly.time[closestIndex]),
    isLiveNowcast: Boolean(cur),
    temperature_2m: tempC,
    apparent_temperature: cur && Number.isFinite(cur.apparent_temperature) ? cur.apparent_temperature : null,
    relative_humidity_2m: relHum,
    dew_point_2m: dewPointC,
    wind_speed_10m: cur && Number.isFinite(cur.wind_speed_10m) ? cur.wind_speed_10m : hourly.wind_speed_10m[closestIndex],
    wind_direction_10m:
      cur && Number.isFinite(cur.wind_direction_10m)
        ? cur.wind_direction_10m
        : _optNum(hourly.wind_direction_10m, closestIndex),
    wind_gusts_10m:
      cur && Number.isFinite(cur.wind_gusts_10m) ? cur.wind_gusts_10m : _optNum(hourly.wind_gusts_10m, closestIndex),
    weather_code: cur && Number.isFinite(cur.weather_code) ? cur.weather_code : hourly.weather_code[closestIndex],
    precipitation_probability: _optNum(hourly.precipitation_probability, closestIndex) ?? 0,
    cloud_cover: cur && Number.isFinite(cur.cloud_cover) ? cur.cloud_cover : hourly.cloud_cover[closestIndex],
    cloud_cover_low:
      cur && Number.isFinite(cur.cloud_cover_low) ? cur.cloud_cover_low : _optNum(hourly.cloud_cover_low, closestIndex),
    cloud_cover_mid:
      cur && Number.isFinite(cur.cloud_cover_mid) ? cur.cloud_cover_mid : _optNum(hourly.cloud_cover_mid, closestIndex),
    cloud_cover_high:
      cur && Number.isFinite(cur.cloud_cover_high) ? cur.cloud_cover_high : _optNum(hourly.cloud_cover_high, closestIndex),
    visibility: cur && Number.isFinite(cur.visibility) ? cur.visibility : _optNum(hourly.visibility, closestIndex),
  };

  const forecastArray = times.map((t, i) => ({
    time: parseUtcTimestamp(t),
    cloud_cover: hourly.cloud_cover[i],
  }));

  const next12hClouds = times.slice(closestIndex, closestIndex + 12).map((t, offset) => {
    const idx = closestIndex + offset;
    return {
      time: parseUtcTimestamp(t),
      cloud_cover: hourly.cloud_cover[idx],
      cloud_cover_low: _optNum(hourly.cloud_cover_low, idx),
      cloud_cover_mid: _optNum(hourly.cloud_cover_mid, idx),
      cloud_cover_high: _optNum(hourly.cloud_cover_high, idx),
      precipitation_probability: _optNum(hourly.precipitation_probability, idx),
    };
  });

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
      clearing: computeClearingSummary(state.currentWeather, state.next12hClouds),
    }),
  };
})();
