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

function _finiteOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function _median(values) {
  const vals = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (vals.length === 0) return null;
  const mid = Math.floor(vals.length / 2);
  return vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
}

/**
 * Collects one hourly variable across every forecast model (`<base>_<model>` keys from a multi-model
 * Open-Meteo response) or falls back to the plain `<base>` array for single-model payloads.
 */
function _hourlyEnsemble(hourly, base, idx) {
  const models = WEATHER_CONFIG.MODELS || [];
  const labels = WEATHER_CONFIG.MODEL_LABELS || {};
  const perModel = [];
  for (const model of models) {
    const arr = hourly[`${base}_${model}`];
    if (!Array.isArray(arr)) continue;
    const value = _finiteOrNull(arr[idx]);
    if (value !== null) perModel.push({ model, label: labels[model] || model, value });
  }
  if (perModel.length === 0 && Array.isArray(hourly[base])) {
    const value = _finiteOrNull(hourly[base][idx]);
    if (value !== null) perModel.push({ model: 'default', label: 'Default', value });
  }
  const values = perModel.map((p) => p.value);
  const med = _median(values);
  return {
    perModel,
    count: values.length,
    median: med === null ? null : Math.round(med * 10) / 10,
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
  };
}

function _consensusWeatherCode(codes, cloudMedian) {
  const valid = codes.filter((c) => Number.isFinite(c));
  if (valid.length === 0) return null;
  const half = valid.length / 2;
  const precip = valid.filter((c) => c >= 51);
  if (precip.length > 0 && precip.length >= half) return Math.max(...precip);
  const fog = valid.filter((c) => c === 45 || c === 48);
  if (fog.length > 0 && fog.length >= half) return Math.max(...fog);
  if (!Number.isFinite(cloudMedian)) return _median(valid) !== null ? Math.round(_median(valid)) : null;
  if (cloudMedian <= 10) return 0;
  if (cloudMedian <= 30) return 1;
  if (cloudMedian <= 65) return 2;
  return 3;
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

  const precipCode = Number(current.weather_code);
  if (Number.isFinite(precipCode) && precipCode >= 51 && status.status !== 'red') {
    const wmoLabel = WEATHER_CONFIG.WMO_CODES?.[precipCode]?.description || 'Precipitation';
    status.status = 'red';
    status.description = `Obscured: ${wmoLabel}.`;
  }

  if (current.models_disagree && status.status === 'green') {
    status.status = 'yellow';
    status.description = `Uncertain Sky: forecast models disagree (${Math.round(current.cloud_cover_min)}–${Math.round(current.cloud_cover_max)}% cloud).`;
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
  const idx0 = closestIndex;
  const cloudEns = _hourlyEnsemble(hourly, 'cloud_cover', idx0);
  const lowEns = _hourlyEnsemble(hourly, 'cloud_cover_low', idx0);
  const midEns = _hourlyEnsemble(hourly, 'cloud_cover_mid', idx0);
  const highEns = _hourlyEnsemble(hourly, 'cloud_cover_high', idx0);
  const codeEns = _hourlyEnsemble(hourly, 'weather_code', idx0);
  const precipEns = _hourlyEnsemble(hourly, 'precipitation_probability', idx0);
  const useEnsemble = cloudEns.count >= 2;

  const pick = (ens, curKey) => {
    if (useEnsemble && ens.median !== null) return ens.median;
    if (cur && Number.isFinite(cur[curKey])) return cur[curKey];
    return ens.median;
  };

  const cloudMedian = useEnsemble
    ? cloudEns.median
    : cur && Number.isFinite(cur.cloud_cover)
      ? cur.cloud_cover
      : cloudEns.median;
  const cloudMin = useEnsemble ? cloudEns.min : cloudMedian;
  const cloudMax = useEnsemble ? cloudEns.max : cloudMedian;
  const spreadLimit = WEATHER_CONFIG.THRESHOLDS.MODEL_DISAGREE_SPREAD ?? 30;
  const modelsDisagree = useEnsemble && cloudMax - cloudMin >= spreadLimit;

  const curCode = cur && Number.isFinite(cur.weather_code) ? cur.weather_code : null;
  const weatherCode = useEnsemble && codeEns.count >= 2
    ? _consensusWeatherCode(codeEns.perModel.map((p) => p.value), cloudMedian)
    : curCode ?? _optNum(hourly.weather_code, closestIndex);

  const tempC = cur && Number.isFinite(cur.temperature_2m) ? cur.temperature_2m : _hourlyEnsemble(hourly, 'temperature_2m', idx0).median;
  const relHum =
    cur && Number.isFinite(cur.relative_humidity_2m)
      ? cur.relative_humidity_2m
      : _hourlyEnsemble(hourly, 'relative_humidity_2m', idx0).median;
  const rawDew =
    cur && Number.isFinite(cur.dew_point_2m) ? cur.dew_point_2m : _hourlyEnsemble(hourly, 'dew_point_2m', idx0).median;
  const dewPointC = Number.isFinite(rawDew) ? rawDew : _estimateDewPointC(tempC, relHum);

  const currentWeather = {
    time: cur ? parseUtcTimestamp(cur.time) : parseUtcTimestamp(hourly.time[closestIndex]),
    isLiveNowcast: Boolean(cur),
    temperature_2m: tempC,
    apparent_temperature: cur && Number.isFinite(cur.apparent_temperature) ? cur.apparent_temperature : null,
    relative_humidity_2m: relHum,
    dew_point_2m: dewPointC,
    wind_speed_10m:
      cur && Number.isFinite(cur.wind_speed_10m) ? cur.wind_speed_10m : _hourlyEnsemble(hourly, 'wind_speed_10m', idx0).median,
    wind_direction_10m:
      cur && Number.isFinite(cur.wind_direction_10m)
        ? cur.wind_direction_10m
        : _hourlyEnsemble(hourly, 'wind_direction_10m', idx0).median,
    wind_gusts_10m:
      cur && Number.isFinite(cur.wind_gusts_10m) ? cur.wind_gusts_10m : _hourlyEnsemble(hourly, 'wind_gusts_10m', idx0).median,
    weather_code: weatherCode,
    precipitation_probability: precipEns.count > 0 ? precipEns.max : 0,
    cloud_cover: cloudMedian,
    cloud_cover_min: cloudMin,
    cloud_cover_max: cloudMax,
    model_count: useEnsemble ? cloudEns.count : 1,
    model_clouds: useEnsemble ? cloudEns.perModel.map((p) => ({ model: p.model, label: p.label, cloud_cover: p.value })) : [],
    models_disagree: modelsDisagree,
    cloud_cover_low: pick(lowEns, 'cloud_cover_low'),
    cloud_cover_mid: pick(midEns, 'cloud_cover_mid'),
    cloud_cover_high: pick(highEns, 'cloud_cover_high'),
    visibility:
      cur && Number.isFinite(cur.visibility) ? cur.visibility : _hourlyEnsemble(hourly, 'visibility', idx0).median,
  };

  const forecastArray = times.map((t, i) => ({
    time: parseUtcTimestamp(t),
    cloud_cover: _hourlyEnsemble(hourly, 'cloud_cover', i).median,
  }));

  const next12hClouds = times.slice(closestIndex, closestIndex + 12).map((t, offset) => {
    const idx = closestIndex + offset;
    const c = _hourlyEnsemble(hourly, 'cloud_cover', idx);
    return {
      time: parseUtcTimestamp(t),
      cloud_cover: c.median,
      cloud_cover_min: c.min,
      cloud_cover_max: c.max,
      cloud_cover_low: _hourlyEnsemble(hourly, 'cloud_cover_low', idx).median,
      cloud_cover_mid: _hourlyEnsemble(hourly, 'cloud_cover_mid', idx).median,
      cloud_cover_high: _hourlyEnsemble(hourly, 'cloud_cover_high', idx).median,
      precipitation_probability: _hourlyEnsemble(hourly, 'precipitation_probability', idx).max,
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
