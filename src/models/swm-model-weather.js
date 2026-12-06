import { WEATHER_CONFIG } from '../config/swm-config.js';
import { fetchWithTimeout } from '../utils/network.js';
import { parseUtcTimestamp } from '../utils/time.js';
import {
  evaluateNwsDiscrepancy,
  extractPwsSurfaceObservation,
  fetchNwsObservation,
  normalizeManualSkyReport,
} from './swm-model-nws.js';

export { evaluateNwsDiscrepancy, normalizeManualSkyReport, parseNwsObservation } from './swm-model-nws.js';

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

function _circularMeanDeg(angles) {
  const valid = angles.filter((a) => Number.isFinite(a));
  if (valid.length === 0) return null;
  let sinSum = 0;
  let cosSum = 0;
  for (const deg of valid) {
    const rad = (deg * Math.PI) / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
  }
  if (Math.hypot(sinSum, cosSum) < 1e-6) return valid[0];
  return (((Math.atan2(sinSum, cosSum) * 180) / Math.PI) % 360 + 360) % 360;
}

function _findActiveSlotIndex(times, now) {
  if (!Array.isArray(times) || times.length === 0) return -1;
  const nowMs = now.getTime();
  let activeIdx = -1;
  let activeTs = -Infinity;
  let firstValidIdx = -1;
  for (let i = 0; i < times.length; i++) {
    const dt = parseUtcTimestamp(times[i]);
    const ts = dt.getTime();
    if (isNaN(ts)) continue;
    if (firstValidIdx === -1) firstValidIdx = i;
    if (ts <= nowMs && ts >= activeTs) {
      activeTs = ts;
      activeIdx = i;
    }
  }
  return activeIdx !== -1 ? activeIdx : firstValidIdx;
}

/**
 * Collects one series variable across every forecast model (`<base>_<model>` keys from a multi-model
 * Open-Meteo response) or falls back to the plain `<base>` array for single-model payloads.
 */
function _seriesEnsemble(series, base, idx) {
  const models = WEATHER_CONFIG.MODELS || [];
  const labels = WEATHER_CONFIG.MODEL_LABELS || {};
  const perModel = [];
  for (const model of models) {
    const arr = series[`${base}_${model}`];
    if (!Array.isArray(arr)) continue;
    const value = _finiteOrNull(arr[idx]);
    if (value !== null) perModel.push({ model, label: labels[model] || model, value });
  }
  if (perModel.length === 0 && Array.isArray(series[base])) {
    const value = _finiteOrNull(series[base][idx]);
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

export function generateChaserRating(current, options = {}) {
  const { observedStation = null, manualReport = null, pwsObservation = null, now = new Date() } = options || {};
  const activeManual = normalizeManualSkyReport(manualReport, now);
  if (activeManual) {
    return {
      status: activeManual.status,
      description: activeManual.description,
      source: 'manual',
    };
  }

  if (!current) {
    return { status: 'fallback', description: 'N/A: Weather Data Unavailable' };
  }

  const clouds = current.cloud_cover !== null && current.cloud_cover !== undefined ? current.cloud_cover : 100;
  const wind = current.wind_speed_10m !== null && current.wind_speed_10m !== undefined ? current.wind_speed_10m : 0;
  const effectiveWind = Number.isFinite(pwsObservation?.windSpeedKmh) ? pwsObservation.windSpeedKmh : wind;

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

  const roundedClouds = Math.round(clouds);
  if (isThinHighCirrus) {
    status.status = 'yellow';
    status.description = `Thin High Cirrus (${roundedClouds}%): Bright aurora/planets may show.`;
  } else if (clouds >= thresholds.CLOUDS_OBSCURE_RISK) {
    status.status = 'red';
    status.description = `Obscured: ${roundedClouds}% Cloud Cover.`;
  } else if (clouds > thresholds.CLOUDS_GOOD_PCT) {
    status.status = 'yellow';
    status.description = `Partial View Risk: ${roundedClouds}% Cloud Cover.`;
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

  if (pwsObservation?.isRaining && status.status !== 'red') {
    const rateMm = pwsObservation.rain?.piezo?.rateMmHr ?? pwsObservation.rain?.bucket?.rateMmHr;
    const rateSuffix = Number.isFinite(rateMm) && rateMm > 0 ? ` (${rateMm.toFixed(1)} mm/h)` : '';
    status.status = 'red';
    status.description = `Obscured (Backyard PWS): Active rain detected${rateSuffix}.`;
    status.source = 'pws';
  }

  const maxObsDist = WEATHER_CONFIG.NWS_OVERRIDE_MAX_DIST_KM ?? 100;
  if (
    observedStation &&
    !observedStation.isAged &&
    (observedStation.distanceKm === null || observedStation.distanceKm <= maxObsDist)
  ) {
    if (observedStation.hasPrecip && status.status !== 'red') {
      status.status = 'red';
      status.description = `Obscured (${observedStation.stationId} METAR): ${observedStation.textDescription || 'Precipitation observed'}.`;
      status.source = 'metar';
    } else if (Number.isFinite(observedStation.cloudCoverPct) && observedStation.cloudCoverPct >= 75 && status.status === 'green') {
      status.status = 'yellow';
      status.description = `Possible Low Clouds (${observedStation.stationId} reports ${observedStation.cloudCode || `${Math.round(observedStation.cloudCoverPct)}%`}).`;
      status.source = 'metar';
    }
  }

  if (effectiveWind >= thresholds.WIND_CHILL_KPH && status.status !== 'red') {
    status.status = 'orange';
    status.description = `Cold Comfort Risk: High Wind (${effectiveWind.toFixed(0)} km/h).`;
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
  const hrCloudEns = _seriesEnsemble(hourly, 'cloud_cover', idx0);
  const hrLowEns = _seriesEnsemble(hourly, 'cloud_cover_low', idx0);
  const hrMidEns = _seriesEnsemble(hourly, 'cloud_cover_mid', idx0);
  const hrHighEns = _seriesEnsemble(hourly, 'cloud_cover_high', idx0);
  const hrCodeEns = _seriesEnsemble(hourly, 'weather_code', idx0);
  const hrPrecipEns = _seriesEnsemble(hourly, 'precipitation_probability', idx0);

  const m15 = rawData.minutely_15 && Array.isArray(rawData.minutely_15.time) ? rawData.minutely_15 : null;
  const m15Idx = m15 ? _findActiveSlotIndex(m15.time, now) : -1;
  const m15CloudEns = m15 && m15Idx !== -1 ? _seriesEnsemble(m15, 'cloud_cover', m15Idx) : null;
  const useM15Ensemble = Boolean(m15CloudEns && m15CloudEns.count >= 2);
  const useHourlyEnsemble = !useM15Ensemble && hrCloudEns.count >= 2;
  const useEnsemble = useM15Ensemble || useHourlyEnsemble;

  const activeCloudEns = useM15Ensemble ? m15CloudEns : hrCloudEns;
  const activeLowEns = useM15Ensemble ? _seriesEnsemble(m15, 'cloud_cover_low', m15Idx) : hrLowEns;
  const activeMidEns = useM15Ensemble ? _seriesEnsemble(m15, 'cloud_cover_mid', m15Idx) : hrMidEns;
  const activeHighEns = useM15Ensemble ? _seriesEnsemble(m15, 'cloud_cover_high', m15Idx) : hrHighEns;
  const activeCodeEns = useM15Ensemble ? _seriesEnsemble(m15, 'weather_code', m15Idx) : hrCodeEns;

  const pickLayer = (ens, hrFallback, curKey) => {
    if (useEnsemble && ens.median !== null) return ens.median;
    if (useM15Ensemble && hrFallback.median !== null) return hrFallback.median;
    if (cur && Number.isFinite(cur[curKey])) return cur[curKey];
    return ens.median ?? hrFallback.median;
  };

  const pickMetric = (m15Key, hrKey) => {
    if (useM15Ensemble) {
      const m15Val = _seriesEnsemble(m15, m15Key, m15Idx).median;
      if (m15Val !== null) return m15Val;
    }
    if (cur && Number.isFinite(cur[m15Key])) return cur[m15Key];
    return _seriesEnsemble(hourly, hrKey || m15Key, idx0).median;
  };

  const cloudMedian = useEnsemble
    ? activeCloudEns.median
    : cur && Number.isFinite(cur.cloud_cover)
      ? cur.cloud_cover
      : activeCloudEns.median;
  const cloudMin = useEnsemble ? activeCloudEns.min : cloudMedian;
  const cloudMax = useEnsemble ? activeCloudEns.max : cloudMedian;
  const spreadLimit = WEATHER_CONFIG.THRESHOLDS.MODEL_DISAGREE_SPREAD ?? 30;
  const modelsDisagree = useEnsemble && cloudMax - cloudMin >= spreadLimit;

  const curCode = cur && Number.isFinite(cur.weather_code) ? cur.weather_code : null;
  let weatherCode =
    useEnsemble && activeCodeEns.count >= 2
      ? _consensusWeatherCode(activeCodeEns.perModel.map((p) => p.value), cloudMedian)
      : curCode ?? _optNum(hourly.weather_code, closestIndex);

  if (useM15Ensemble) {
    const m15PrecipEns = _seriesEnsemble(m15, 'precipitation', m15Idx);
    if (m15PrecipEns.count > 0) {
      const wetCount = m15PrecipEns.perModel.filter((p) => p.value >= 0.1).length;
      if (wetCount >= m15PrecipEns.count / 2 && (!Number.isFinite(weatherCode) || weatherCode < 51)) {
        weatherCode = 51;
      }
    }
  }

  const tempC = pickMetric('temperature_2m');
  const relHum = pickMetric('relative_humidity_2m');
  const rawDew = pickMetric('dew_point_2m');
  const dewPointC = Number.isFinite(rawDew) ? rawDew : _estimateDewPointC(tempC, relHum);
  const windSpeedKmh = pickMetric('wind_speed_10m');
  const windGustsKmh = pickMetric('wind_gusts_10m');
  const apparentTempC = pickMetric('apparent_temperature');
  const visibilityM = pickMetric('visibility');

  let windDir = null;
  if (useM15Ensemble) {
    const m15DirEns = _seriesEnsemble(m15, 'wind_direction_10m', m15Idx);
    if (m15DirEns.count > 0) {
      windDir = _circularMeanDeg(m15DirEns.perModel.map((p) => p.value));
    }
  }
  if (windDir === null) {
    windDir =
      cur && Number.isFinite(cur.wind_direction_10m)
        ? cur.wind_direction_10m
        : _seriesEnsemble(hourly, 'wind_direction_10m', idx0).median;
  }

  const nowcastCadence = useM15Ensemble ? '15m' : useHourlyEnsemble ? '1h' : cur ? '15m' : '1h';
  const currentWeather = {
    time: useM15Ensemble
      ? parseUtcTimestamp(m15.time[m15Idx])
      : cur
        ? parseUtcTimestamp(cur.time)
        : parseUtcTimestamp(hourly.time[closestIndex]),
    isLiveNowcast: useM15Ensemble || Boolean(cur),
    nowcastCadence,
    temperature_2m: tempC,
    apparent_temperature: Number.isFinite(apparentTempC) ? apparentTempC : null,
    relative_humidity_2m: relHum,
    dew_point_2m: dewPointC,
    wind_speed_10m: windSpeedKmh,
    wind_direction_10m: windDir,
    wind_gusts_10m: windGustsKmh,
    weather_code: weatherCode,
    precipitation_probability: hrPrecipEns.count > 0 ? hrPrecipEns.max : 0,
    cloud_cover: cloudMedian,
    cloud_cover_min: cloudMin,
    cloud_cover_max: cloudMax,
    model_count: useEnsemble ? activeCloudEns.count : 1,
    model_clouds: useEnsemble ? activeCloudEns.perModel.map((p) => ({ model: p.model, label: p.label, cloud_cover: p.value })) : [],
    models_disagree: modelsDisagree,
    cloud_cover_low: pickLayer(activeLowEns, hrLowEns, 'cloud_cover_low'),
    cloud_cover_mid: pickLayer(activeMidEns, hrMidEns, 'cloud_cover_mid'),
    cloud_cover_high: pickLayer(activeHighEns, hrHighEns, 'cloud_cover_high'),
    visibility: visibilityM,
  };

  const forecastArray = times.map((t, i) => ({
    time: parseUtcTimestamp(t),
    cloud_cover: _seriesEnsemble(hourly, 'cloud_cover', i).median,
  }));

  const next12hClouds = times.slice(closestIndex, closestIndex + 12).map((t, offset) => {
    const idx = closestIndex + offset;
    const c = _seriesEnsemble(hourly, 'cloud_cover', idx);
    return {
      time: parseUtcTimestamp(t),
      cloud_cover: c.median,
      cloud_cover_min: c.min,
      cloud_cover_max: c.max,
      cloud_cover_low: _seriesEnsemble(hourly, 'cloud_cover_low', idx).median,
      cloud_cover_mid: _seriesEnsemble(hourly, 'cloud_cover_mid', idx).median,
      cloud_cover_high: _seriesEnsemble(hourly, 'cloud_cover_high', idx).median,
      precipitation_probability: _seriesEnsemble(hourly, 'precipitation_probability', idx).max,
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
    observedStation: null,
    observedStations: [],
    nwsStatus: 'idle',
    manualReport: null,
  };

  let _internalLocation = null;
  let _lastLocKey = null;
  let _fetchSeq = 0;
  const _stationCache = new Map();

  async function _fetchJson() {
    if (!_internalLocation || !Number.isFinite(_internalLocation.latitude) || !Number.isFinite(_internalLocation.longitude)) {
      return null;
    }
    const url = `${WEATHER_CONFIG.ENDPOINT}?latitude=${_internalLocation.latitude}&longitude=${_internalLocation.longitude}&${WEATHER_CONFIG.PARAMETERS}`;
    try {
      const response = await fetchWithTimeout(url);
      if (!response.ok) throw new Error(`Open-Meteo API status ${response.status}`);
      return await response.json();
    } catch (error) {
      console.error('WeatherModel: Fetch failed:', error);
      return null;
    }
  }

  async function updateData(overrideLocation = null) {
    if (overrideLocation) _internalLocation = overrideLocation;
    const locKey =
      _internalLocation && Number.isFinite(_internalLocation.latitude) && Number.isFinite(_internalLocation.longitude)
        ? `${_internalLocation.latitude.toFixed(3)},${_internalLocation.longitude.toFixed(3)}`
        : null;
    if (locKey && locKey !== _lastLocKey) {
      state.observedStation = null;
      state.observedStations = [];
      state.nwsStatus = 'idle';
      _lastLocKey = locKey;
    }

    const seq = ++_fetchSeq;
    const [rawData, nwsResult] = await Promise.all([_fetchJson(), fetchNwsObservation(_internalLocation, _stationCache)]);
    if (seq !== _fetchSeq) return false;

    state.nwsStatus = nwsResult.status;
    if (nwsResult.status === 'ok') {
      state.observedStation = nwsResult.observation;
      state.observedStations = nwsResult.nearbyObservations?.length ? nwsResult.nearbyObservations : [nwsResult.observation];
    } else if (nwsResult.status === 'unsupported') {
      state.observedStation = null;
      state.observedStations = [];
    } else if (state.observedStation?.timestamp) {
      const ageMin = (Date.now() - state.observedStation.timestamp.getTime()) / 60000;
      if (!Number.isFinite(ageMin) || ageMin > (WEATHER_CONFIG.NWS_MAX_OBS_AGE_MIN ?? 180)) {
        state.observedStation = null;
        state.observedStations = [];
      }
    }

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

  function setManualReport(presetId, now = new Date()) {
    const presets = WEATHER_CONFIG.MANUAL_SKY_PRESETS || {};
    if (!presetId || !presets[presetId]) {
      state.manualReport = null;
      return null;
    }
    const ttl = WEATHER_CONFIG.MANUAL_SKY_TTL_MS ?? 2 * 60 * 60 * 1000;
    state.manualReport = {
      presetId,
      reportedAt: now instanceof Date ? now : new Date(now),
      expiresAt: new Date((now instanceof Date ? now : new Date(now)).getTime() + ttl),
    };
    return normalizeManualSkyReport(state.manualReport, now);
  }

  function hydrateManualReport(rawReport, now = new Date()) {
    const normalized = normalizeManualSkyReport(rawReport, now);
    state.manualReport = normalized
      ? { presetId: normalized.presetId, reportedAt: normalized.reportedAt, expiresAt: normalized.expiresAt }
      : null;
    return normalized;
  }

  function clearStationCache() {
    _stationCache.clear();
    _lastLocKey = null;
  }

  function _liveObservedStation(now) {
    const obs = state.observedStation;
    if (!obs?.timestamp) return null;
    const rawAgeMin = (now.getTime() - obs.timestamp.getTime()) / 60000;
    if (!Number.isFinite(rawAgeMin) || rawAgeMin > (WEATHER_CONFIG.NWS_MAX_OBS_AGE_MIN ?? 180)) {
      return null;
    }
    const ageMin = Math.max(0, Math.round(rawAgeMin));
    return {
      ...obs,
      ageMin,
      isAged: ageMin >= (WEATHER_CONFIG.NWS_AGED_OBS_MIN ?? 75),
    };
  }

  return {
    updateData,
    setManualReport,
    hydrateManualReport,
    clearStationCache,
    getState: (now = new Date(), pwsState = null) => {
      const activeObs = _liveObservedStation(now);
      const activeManual = normalizeManualSkyReport(state.manualReport, now);
      if (!activeManual && state.manualReport) {
        state.manualReport = null;
      }
      const pwsObservation = extractPwsSurfaceObservation(pwsState);
      return {
        ...state,
        observedStation: activeObs,
        manualReport: activeManual,
        pwsObservation,
        nwsDiscrepancy: evaluateNwsDiscrepancy(state.currentWeather, activeObs),
        rating: generateChaserRating(state.currentWeather, {
          observedStation: activeObs,
          manualReport: activeManual,
          pwsObservation,
          now,
        }),
        clearing: computeClearingSummary(state.currentWeather, state.next12hClouds),
      };
    },
  };
})();
