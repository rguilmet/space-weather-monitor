import { API_ENDPOINTS, PWS_CONFIG } from '../config/swm-config.js';
import { fetchWithTimeout } from '../utils/network.js';

const VALID_MODES = new Set(['disabled', 'ecowitt-v3', 'relay']);
const SENSITIVE_QUERY_PARAMS = new Set(['application_key', 'api_key', 'apikey', 'mac', 'key', 'token']);

function _num(raw) {
  if (raw === null || raw === undefined) return null;
  const val = typeof raw === 'object' && 'value' in raw ? raw.value : raw;
  if (val === null || val === undefined || val === '' || val === '-') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function _unit(raw) {
  return typeof raw === 'object' && raw !== null && typeof raw.unit === 'string'
    ? raw.unit.trim().toLowerCase()
    : '';
}

const _round = (v, d = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

function _readTempC(raw) {
  const v = _num(raw);
  if (v === null) return null;
  const u = _unit(raw);
  return u.includes('f') || u.includes('℉') ? _round(((v - 32) * 5) / 9) : _round(v);
}

function _readScaled(raw, rules, decimals = 1) {
  const v = _num(raw);
  if (v === null) return null;
  const u = _unit(raw);
  for (const [needle, factor] of rules) {
    if (u.includes(needle)) return _round(v * factor, decimals);
  }
  return _round(v, decimals);
}

const _readSpeedKmh = (r) => _readScaled(r, [['mph', 1.609344], ['m/s', 3.6], ['kn', 1.852], ['kt', 1.852]]);
const _readPressureHpa = (r) => _readScaled(r, [['inhg', 33.8638866667], ['mmhg', 1.33322]]);
const _readRainMm = (r) => _readScaled(r, [['in', 25.4]], 2);
const _readDistanceKm = (r) => _readScaled(r, [['mi', 1.609344]]);

function _estimateDewPointC(tempC, rh) {
  if (!Number.isFinite(tempC) || !Number.isFinite(rh) || rh <= 0) return null;
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(Math.min(100, Math.max(1, rh)) / 100) + (a * tempC) / (b + tempC);
  return _round((b * alpha) / (a - alpha));
}

function _parseEpochTime(raw) {
  const n = _num(raw);
  if (n === null || n <= 0) return null;
  const ms = n > 1e12 ? n : n * 1000;
  const d = new Date(ms);
  return isNaN(d.getTime()) ? null : d;
}

export function normalizePwsConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return { mode: 'disabled', applicationKey: '', apiKey: '', mac: '', relayUrl: '' };
  }
  const mode = VALID_MODES.has(raw.mode) ? raw.mode : 'disabled';
  const applicationKey = typeof raw.applicationKey === 'string' ? raw.applicationKey.trim() : '';
  const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '';
  const mac = typeof raw.mac === 'string' ? raw.mac.trim().toUpperCase() : '';
  let relayUrl = '';
  if (typeof raw.relayUrl === 'string' && raw.relayUrl.trim()) {
    try {
      const parsed = new URL(raw.relayUrl.trim());
      if (parsed.protocol === 'https:') relayUrl = parsed.toString();
    } catch {
      relayUrl = '';
    }
  }
  return { mode, applicationKey, apiKey, mac, relayUrl };
}

export function isPwsConfigured(rawCfg) {
  const cfg = normalizePwsConfig(rawCfg);
  if (cfg.mode === 'ecowitt-v3') {
    return Boolean(cfg.applicationKey && cfg.apiKey && cfg.mac);
  }
  if (cfg.mode === 'relay') {
    return Boolean(cfg.relayUrl);
  }
  return false;
}

export function buildPwsRequestUrl(rawCfg) {
  const cfg = normalizePwsConfig(rawCfg);
  if (!isPwsConfigured(cfg)) return null;
  if (cfg.mode === 'relay') return cfg.relayUrl;
  const auth = `application_key=${encodeURIComponent(cfg.applicationKey)}&api_key=${encodeURIComponent(cfg.apiKey)}&mac=${encodeURIComponent(cfg.mac)}`;
  return `${API_ENDPOINTS.ECOWITT_V3_REALTIME}?${auth}&${PWS_CONFIG.UNIT_PARAMS}`;
}

export function redactPwsUrl(urlStr) {
  if (typeof urlStr !== 'string' || !urlStr.trim()) return '';
  try {
    const parsed = new URL(urlStr.trim());
    for (const key of [...parsed.searchParams.keys()]) {
      if (SENSITIVE_QUERY_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.set(key, 'REDACTED');
      }
    }
    return parsed.toString();
  } catch {
    return '[REDACTED URL]';
  }
}

function _parseRainGroup(group) {
  if (!group || typeof group !== 'object') return null;
  const rateMmHr = _readRainMm(group.rain_rate);
  const eventMm = _readRainMm(group.event);
  const hourlyMm = _readRainMm(group.hourly);
  const dailyMm = _readRainMm(group.daily);
  const weeklyMm = _readRainMm(group.weekly);
  const monthlyMm = _readRainMm(group.monthly);
  const yearlyMm = _readRainMm(group.yearly);
  if ([rateMmHr, eventMm, hourlyMm, dailyMm].every((v) => v === null)) return null;
  return { rateMmHr, eventMm, hourlyMm, dailyMm, weeklyMm, monthlyMm, yearlyMm };
}

function _formatBattery(val, unit, mode) {
  if (val === null) return null;
  const fmtV = (low, kind = 'voltage') => ({ value: val, unit: 'v', isLow: val < low, label: `${Number(val.toFixed(2))}V`, kind });
  if (mode === 'ws90') return fmtV(2.4);
  if (mode === 'cap') return fmtV(1.8, 'capacitor');
  if (unit === 'v' || (mode === 'volt' && val > 1 && val < 6 && !Number.isInteger(val))) return fmtV(1.25);
  if (mode === 'binary') return { value: val, unit: '', isLow: val === 1, label: val === 1 ? 'LOW' : 'OK', kind: 'binary' };
  if (mode === 'dc-bars' && val >= 6) return { value: val, unit: '', isLow: false, isDc: true, label: 'DC', kind: 'dc' };
  const bars = Math.max(0, Math.min(5, Math.round(val)));
  return { value: val, unit: '', isLow: bars <= 1, bars, label: `${bars}/5`, kind: 'bars' };
}

function _parseBatteries(rawData) {
  const src = { ...(rawData.battery && typeof rawData.battery === 'object' ? rawData.battery : rawData.batt && typeof rawData.batt === 'object' ? rawData.batt : {}) };
  for (const k of ['haptic_array_battery', 'haptic_array_capacitor', 'rainfall_sensor', 'lightning_sensor', 'aqi_combo_sensor']) {
    if (rawData[k] !== undefined && src[k] === undefined) src[k] = rawData[k];
  }
  const map = {};
  const lowBatteryKeys = [];
  for (const [k, raw] of Object.entries(src)) {
    const val = _num(raw);
    if (val === null) continue;
    const u = _unit(raw);
    map[k] = { value: val, unit: u };
    const isLow = /haptic.*batt|ws90/i.test(k) ? val < 2.4 : /cap/i.test(k) ? val < 1.8 : u === 'v' ? val < 1.25 : /wh57|lightning|soil|pm25|co2|aqi/i.test(k) ? (val < 6 && val <= 1) : val === 1;
    if (isLow) lowBatteryKeys.push(k);
  }
  const pick = (keys, mode) => {
    for (const k of keys) if (map[k]) return _formatBattery(map[k].value, map[k].unit, mode);
    return null;
  };
  return {
    map,
    lowBatteryKeys,
    devices: {
      ws90Battery: pick(['haptic_array_battery', 'ws90_sensor', 'ws90_battery'], 'ws90'),
      ws90Capacitor: pick(['haptic_array_capacitor', 'ws90_capacitor'], 'cap'),
      rain: pick(['rainfall_sensor', 'rain_gauge', 'wh40_sensor'], 'volt'),
      lightning: pick(['lightning_sensor', 'lightning', 'wh57_sensor'], 'bars'),
      aqin: pick(['aqi_combo_sensor', 't_rh_p_aqi_combo', 'co2_aqi_combo', 'pm25_aqi_combo', 'aqi_combo', 'aqin', 'wh46', 'wh45'], 'dc-bars'),
    },
  };
}

function _parsePmBand(block, valueKeys) {
  if (!block || typeof block !== 'object') return null;
  let ugM3 = null;
  for (const k of valueKeys) {
    ugM3 = _num(block[k]);
    if (ugM3 !== null) break;
  }
  const aqi = _num(block.real_time_aqi) ?? _num(block.aqi);
  const aqi24h = _num(block['24_hours_aqi']) ?? _num(block['24h_aqi']);
  const avg24hUgM3 = _num(block['24_hours_average']) ?? _num(block['24h_average']);
  return [ugM3, aqi, aqi24h, avg24hUgM3].every((v) => v === null) ? null : { ugM3, aqi, aqi24h, avg24hUgM3 };
}

function _parseAqin(data) {
  const nested = data.aqin && typeof data.aqin === 'object' ? data.aqin : {};
  const co2Block = data.co2_aqi_combo || nested.co2_aqi_combo || data.indoor_co2 || data.pm25_co2 || null;
  const legacyAq = data.indoor_co2 || data.aqi_combo || data.pm25_co2 || null;
  const trBlock = data.t_rh_aqi_combo || data.t_rh_p_aqi_combo || nested.t_rh_aqi_combo || legacyAq || data.indoor || null;

  const co2Ppm = _num(co2Block?.co2) ?? _num(co2Block?.value);
  const co2Avg24hPpm = _num(co2Block?.['24_hours_average']) ?? _num(co2Block?.['24h_average']) ?? _num(legacyAq?.['24h_average']);
  const pm1 = _parsePmBand(data.pm1_aqi_combo || data.pm1_0_aqi_combo || nested.pm1_aqi_combo, ['pm1', 'pm1_0', 'value']) || _parsePmBand(legacyAq, ['pm1', 'pm1_0']);
  const pm25 = _parsePmBand(data.pm25_aqi_combo || nested.pm25_aqi_combo, ['pm25', 'value']) || _parsePmBand(data.pm25_ch1 || legacyAq, ['pm25']);
  const pm4 = _parsePmBand(data.pm4_aqi_combo || data.pm4_0_aqi_combo || nested.pm4_aqi_combo, ['pm4', 'pm4_0', 'value']) || _parsePmBand(legacyAq, ['pm4', 'pm4_0']);
  const pm10 = _parsePmBand(data.pm10_aqi_combo || nested.pm10_aqi_combo, ['pm10', 'value']) || _parsePmBand(legacyAq, ['pm10']);
  const tempC = _readTempC(trBlock?.temperature) ?? _readTempC(data.indoor?.temperature);
  const humidityPct = _num(trBlock?.humidity) ?? _num(data.indoor?.humidity);

  if ([co2Ppm, pm1, pm25, pm4, pm10, tempC, humidityPct].every((v) => v === null)) return null;
  return {
    co2Ppm, co2Avg24hPpm, pm1, pm25, pm4, pm10,
    pm1UgM3: pm1?.ugM3 ?? null, pm25UgM3: pm25?.ugM3 ?? null, pm4UgM3: pm4?.ugM3 ?? null, pm10UgM3: pm10?.ugM3 ?? null,
    aqi: pm25?.aqi ?? pm10?.aqi ?? pm4?.aqi ?? pm1?.aqi ?? _num(legacyAq?.aqi) ?? _num(co2Block?.aqi) ?? null,
    tempC, humidityPct,
  };
}

function _resolveZoneBattery(sensorRaw, keys, battMap, isBinary) {
  let val = _num(sensorRaw);
  let unit = _unit(sensorRaw);
  if (val === null) {
    const found = battMap[keys.find((k) => battMap[k] !== undefined)];
    if (found) ({ value: val, unit } = found);
  }
  return _formatBattery(val, unit, isBinary ? 'binary' : 'volt');
}

function _parseZones(data, battMap) {
  const wh31e = [];
  const wh34 = [];
  const soil = [];

  for (let ch = 1; ch <= 8; ch++) {
    const k31 = `temp_and_humidity_ch${ch}`;
    const s31 = data[k31];
    if (s31 && typeof s31 === 'object') {
      const tempC = _readTempC(s31.temperature);
      const humidityPct = _num(s31.humidity);
      if (tempC !== null || humidityPct !== null) {
        wh31e.push({ id: `wh31e_ch${ch}`, channel: ch, tempC, humidityPct, battery: _resolveZoneBattery(s31.battery, [`temp_humidity_sensor_ch${ch}`, k31], battMap, true) });
      }
    }

    const k34 = `temp_ch${ch}`;
    const s34 = data[k34];
    if (s34 && typeof s34 === 'object') {
      const tempC = _readTempC(s34.temperature);
      if (tempC !== null) {
        wh34.push({ id: `wh34_ch${ch}`, channel: ch, tempC, battery: _resolveZoneBattery(s34.battery, [`temperature_sensor_ch${ch}`, `temp_sensor_ch${ch}`, k34, `wn34_ch${ch}`], battMap, false) });
      }
    }

    const kSoil = `soil_ch${ch}`;
    const sSoil = data[kSoil];
    if (sSoil && typeof sSoil === 'object') {
      const moisturePct = _num(sSoil.soilmoisture);
      const ad = _num(sSoil.ad);
      if (moisturePct !== null || ad !== null) {
        soil.push({ id: `soil_ch${ch}`, channel: ch, moisturePct, ad, battery: _resolveZoneBattery(sSoil.battery, [`soilmoisture_sensor_ch${ch}`, kSoil, `soil_moisture_ch${ch}`, `soil_sensor_ch${ch}`], battMap, false) });
      }
    }
  }

  return { wh31e, wh34, soil };
}

function _findObsTimestamp(raw, data, now) {
  const top = _parseEpochTime(raw.time);
  if (top) return top;
  const firstEpoch = _num(data?.outdoor?.temperature?.time) ?? _num(data?.wind?.wind_speed?.time);
  return _parseEpochTime(firstEpoch) || now;
}

export function parseEcowittPayload(raw, now = new Date()) {
  if (!raw || typeof raw !== 'object') return null;
  if ('code' in raw && Number(raw.code) !== 0) return null;
  const data = raw.data && typeof raw.data === 'object' ? raw.data : raw;
  if (!data || typeof data !== 'object') return null;

  const timestamp = _findObsTimestamp(raw, data, now);
  const rawAgeMin = (now.getTime() - timestamp.getTime()) / 60000;
  const ageMin = Math.max(0, Math.round(rawAgeMin));
  const isStale = rawAgeMin > PWS_CONFIG.MAX_AGE_MIN;

  const outSrc = data.outdoor || {};
  const tempC = _readTempC(outSrc.temperature);
  const humidityPct = _num(outSrc.humidity);
  const feelsLikeC = _readTempC(outSrc.feels_like);
  const dewPointC = _readTempC(outSrc.dew_point) ?? _estimateDewPointC(tempC, humidityPct);
  const outdoor = [tempC, humidityPct, feelsLikeC, dewPointC].some((v) => v !== null)
    ? { tempC, feelsLikeC, dewPointC, humidityPct }
    : null;

  const windSrc = data.wind || {};
  const speedKmh = _readSpeedKmh(windSrc.wind_speed);
  const gustKmh = _readSpeedKmh(windSrc.wind_gust);
  const dirDeg = _num(windSrc.wind_direction);
  const wind = [speedKmh, gustKmh, dirDeg].some((v) => v !== null) ? { speedKmh, gustKmh, dirDeg } : null;

  const presSrc = data.pressure || {};
  const relativeHpa = _readPressureHpa(presSrc.relative);
  const absoluteHpa = _readPressureHpa(presSrc.absolute);
  const pressure = relativeHpa !== null || absoluteHpa !== null ? { relativeHpa, absoluteHpa } : null;

  const solSrc = data.solar_and_uvi || {};
  const irradianceWm2 = _num(solSrc.solar);
  const uvi = _num(solSrc.uvi);
  const solar = irradianceWm2 !== null || uvi !== null ? { irradianceWm2, uvi } : null;

  const piezo = _parseRainGroup(data.rainfall_piezo);
  const bucket = _parseRainGroup(data.rainfall);
  const rain = piezo || bucket
    ? { piezo, bucket, isRaining: Boolean((piezo?.rateMmHr ?? 0) > 0 || (bucket?.rateMmHr ?? 0) > 0) }
    : null;

  const ltSrc = data.lightning || null;
  const lastStrikeTime = _parseEpochTime(ltSrc?.time);
  const distanceKm = _readDistanceKm(ltSrc?.distance);
  const dailyStrikes = _num(ltSrc?.daily_strikes) ?? _num(ltSrc?.count);
  const lightning = ltSrc && [distanceKm, dailyStrikes, lastStrikeTime].some((v) => v !== null)
    ? { distanceKm, dailyStrikes, lastStrikeTime, lastStrikeAgeMin: lastStrikeTime ? Math.max(0, Math.round((now.getTime() - lastStrikeTime.getTime()) / 60000)) : null }
    : null;

  const aqin = _parseAqin(data);

  const batteries = _parseBatteries(data);
  const zones = _parseZones(data, batteries.map);

  const summary = {
    hasOutdoor: Boolean(outdoor), hasPiezoRain: Boolean(piezo), hasBucketRain: Boolean(bucket),
    hasLightning: Boolean(lightning), hasAqin: Boolean(aqin),
    wh31eCount: zones.wh31e.length, wh34Count: zones.wh34.length, soilCount: zones.soil.length,
  };
  summary.totalDetectedSensors = (summary.hasOutdoor ? 1 : 0) + (summary.hasBucketRain ? 1 : 0) + (summary.hasLightning ? 1 : 0) + (summary.hasAqin ? 1 : 0) + summary.wh31eCount + summary.wh34Count + summary.soilCount;

  if (summary.totalDetectedSensors === 0 && !wind && !pressure && !solar) return null;
  return { timestamp, ageMin, isStale, outdoor, wind, pressure, solar, rain, lightning, aqin, zones, batteries, summary };
}

export function computePressureTrend(history = [], now = new Date()) {
  const cutoff = now.getTime() - PWS_CONFIG.PRESSURE_HISTORY_MAX_MS;
  const valid = (Array.isArray(history) ? history : [])
    .filter((pt) => Number.isFinite(pt?.tsMs) && pt.tsMs >= cutoff && Number.isFinite(pt?.hpa))
    .sort((a, b) => a.tsMs - b.tsMs);
  if (valid.length < 2) return { trend: null, deltaHpa3h: null };
  const first = valid[0];
  const last = valid[valid.length - 1];
  if (last.tsMs - first.tsMs < 15 * 60000) return { trend: null, deltaHpa3h: null };
  const delta = _round(last.hpa - first.hpa);
  const thresh = PWS_CONFIG.PRESSURE_TREND_THRESHOLD_HPA;
  const trend = delta >= thresh ? 'Rising' : delta <= -thresh ? 'Falling' : 'Steady';
  return { trend, deltaHpa3h: delta };
}

export const SWMPwsModel = (() => {
  const _emptyState = () => ({ reading: null, pressureHistory: [], pressureTrend: { trend: null, deltaHpa3h: null }, lastFetch: null, isStale: true, lastError: null });
  let _config = normalizePwsConfig(null);
  let _state = _emptyState();

  function configure(rawCfg) {
    const next = normalizePwsConfig(rawCfg);
    const changed = JSON.stringify(next) !== JSON.stringify(_config);
    _config = next;
    if (changed || next.mode === 'disabled') _state = _emptyState();
    return { ..._config };
  }

  async function _fetchFromUrl(url, now = new Date()) {
    const res = await fetchWithTimeout(url, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json && 'code' in json && Number(json.code) !== 0) {
      throw new Error(json.msg ? `Ecowitt error: ${json.msg}` : `Ecowitt code ${json.code}`);
    }
    const parsed = parseEcowittPayload(json, now);
    if (!parsed) throw new Error('No recognized Ecowitt sensor payload');
    return parsed;
  }

  async function testConnection(rawCfg) {
    const url = buildPwsRequestUrl(rawCfg);
    if (!url) {
      return { ok: false, error: 'Complete Option A credentials or provide an HTTPS Option B Relay URL.', reading: null, summary: null };
    }
    try {
      const reading = await _fetchFromUrl(url);
      return { ok: true, error: null, reading, summary: reading.summary };
    } catch (err) {
      return { ok: false, error: err?.message || 'Connection failed', reading: null, summary: null };
    }
  }

  async function updateData(now = new Date()) {
    const url = buildPwsRequestUrl(_config);
    if (!url) {
      _state.isStale = true;
      return false;
    }
    try {
      const parsed = await _fetchFromUrl(url, now);
      const hpa = parsed.pressure?.relativeHpa ?? parsed.pressure?.absoluteHpa;
      const cutoff = now.getTime() - PWS_CONFIG.PRESSURE_HISTORY_MAX_MS;
      const nextHist = _state.pressureHistory.filter((pt) => pt.tsMs >= cutoff);
      if (Number.isFinite(hpa)) nextHist.push({ tsMs: parsed.timestamp.getTime(), hpa });
      _state.reading = parsed;
      _state.pressureHistory = nextHist;
      _state.pressureTrend = computePressureTrend(nextHist, now);
      _state.lastFetch = now;
      _state.isStale = parsed.isStale;
      _state.lastError = null;
      return true;
    } catch (err) {
      console.warn(`SWM PWS Model: Fetch failed (${redactPwsUrl(url)}):`, err?.message || err);
      _state.isStale = true;
      _state.lastError = err?.message || 'Fetch failed';
      return false;
    }
  }

  function getState(now = new Date()) {
    if (!_state.reading) {
      return { ..._state, configured: isPwsConfigured(_config) };
    }
    const rawAgeMin = (now.getTime() - _state.reading.timestamp.getTime()) / 60000;
    const ageMin = Math.max(0, Math.round(rawAgeMin));
    const isStale = Boolean(_state.lastError) || rawAgeMin > PWS_CONFIG.MAX_AGE_MIN;
    return {
      ..._state,
      configured: isPwsConfigured(_config),
      isStale,
      reading: { ..._state.reading, ageMin, isStale: rawAgeMin > PWS_CONFIG.MAX_AGE_MIN },
    };
  }

  return {
    configure,
    getConfig: () => ({ ..._config }),
    testConnection,
    updateData,
    getState,
    resetForTest: () => configure(null),
  };
})();
