import SunCalc from 'suncalc';
import {
  API_ENDPOINTS,
  CELESTIAL_CONFIG,
  INITIAL_DATA_STATE,
  PHYSICS_CONSTANTS,
  SOLAR_WIND_BACKGROUND_MODEL,
  VISUAL_LANGUAGE_CONFIG,
} from '../config/swm-config.js';
import { formatTimeLocal, formatTimeUTC, parseUtcTimestamp } from '../utils/time.js';

export { parseUtcTimestamp };

export function calculateGeomagneticLatitude(lat, lon) {
  const MLAT = PHYSICS_CONSTANTS.MAG_POLE_LAT * (Math.PI / 180);
  const MLON = PHYSICS_CONSTANTS.MAG_POLE_LON * (Math.PI / 180);
  const GLAT = lat * (Math.PI / 180);
  const GLON = lon * (Math.PI / 180);
  const sinMLAT = Math.sin(GLAT) * Math.sin(MLAT) + Math.cos(GLAT) * Math.cos(MLAT) * Math.cos(GLON - MLON);
  return Math.asin(Math.max(-1, Math.min(1, sinMLAT))) * (180 / Math.PI);
}

export function calculateDynamicPressure(density, speed) {
  const d = Math.max(0.1, parseFloat(density) || 0.1);
  const v = Math.max(0, parseFloat(speed) || 0);
  return 1.6726 * 1e-6 * d * Math.pow(v, 2);
}

export function calculateMagnetopauseDistance(bz, pdyn) {
  const safePdyn = Math.max(0.01, pdyn);
  const safeBz = parseFloat(bz) || 0;
  const termA = 10.22 + 1.29 * Math.tanh(0.184 * (safeBz + 8.14));
  const termB = Math.pow(safePdyn, -1 / 6.6);
  return termA * termB;
}

export function parseKpPayload(data) {
  if (!Array.isArray(data) || data.length === 0) return [];
  let parsed = [];
  if (Array.isArray(data[0])) {
    const header = data[0].map((h) => String(h).trim().toLowerCase());
    const kpIdx = header.indexOf('kp');
    const timeIdx = header.indexOf('time_tag');
    const obsIdx = header.indexOf('observed');
    if (kpIdx === -1 || timeIdx === -1) return [];
    parsed = data.slice(1).map((row) => ({
      time: parseUtcTimestamp(row[timeIdx]),
      kp: parseFloat(row[kpIdx]) || 0,
      observed: obsIdx !== -1 && row[obsIdx] ? row[obsIdx] : 'observed',
    }));
  } else if (typeof data[0] === 'object' && data[0] !== null) {
    parsed = data.map((row) => ({
      time: parseUtcTimestamp(row.time_tag),
      kp: parseFloat(row.kp) || 0,
      observed: row.observed || 'observed',
    }));
  }
  return parsed
    .filter((d) => d.time instanceof Date && !isNaN(d.time.getTime()))
    .sort((a, b) => a.time.getTime() - b.time.getTime());
}

export function parseSolarWindPayload(data) {
  if (!Array.isArray(data) || data.length < 2 || !Array.isArray(data[0])) {
    return null;
  }
  const h = data[0].map((s) => String(s).trim().toLowerCase());
  const idx = {
    speed: h.indexOf('speed'),
    bz: h.indexOf('bz'),
    bt: h.indexOf('bt'),
    density: h.indexOf('density'),
    temp: h.indexOf('temperature'),
    time: h.indexOf('time_tag'),
    propagatedTime: h.indexOf('propagated_time_tag'),
  };
  if (idx.time === -1 || idx.speed === -1 || idx.bz === -1) return null;
  const rows = data.slice(1);
  if (rows.length === 0) return null;
  return { idx, rows };
}

function calculateTacticalTrend(current, future, metricKey) {
  const diff = future - current;
  const config = VISUAL_LANGUAGE_CONFIG[metricKey];
  if (!config || !config.trendVocabulary) return 'STEADY';

  const vocab = config.trendVocabulary;
  let threshold = 0.5;
  if (metricKey === 'Solar Wind Speed' || metricKey.includes('Speed')) threshold = 10.0;
  else if (metricKey === 'Solar Wind Density') threshold = 2.0;
  else if (metricKey === 'Solar Wind Temperature') threshold = 5000.0;
  else if (metricKey === 'Bz (IMF)' || metricKey === 'Bt (Total IMF)') threshold = 1.0;
  else if (metricKey === 'Predicted Arrival Time') threshold = 1.0;

  if (diff > threshold) return vocab.rising;
  if (diff < -threshold) return vocab.falling;
  return vocab.steady;
}

function calculateNightlyPeak(forecastArray, currentKp, currentTime) {
  if (!forecastArray || forecastArray.length === 0) return null;
  const now = currentTime || new Date();
  const dawn = new Date(now.getTime() + 12 * 3600000);
  const windowData = forecastArray.filter((d) => {
    const t = new Date(d.time);
    return t >= now && t <= dawn;
  });
  if (windowData.length === 0) return null;

  const maxEntry = windowData.reduce((prev, cur) => (prev.kp > cur.kp ? prev : cur));
  let label = 'PEAKING';
  if (maxEntry.kp > currentKp + 0.6) label = 'BUILDING';
  else if (maxEntry.kp < currentKp - 0.6) label = 'SUBSIDING';

  return { maxKp: maxEntry.kp, time: maxEntry.time, label };
}

function _findLastValid(rows, valIdx, timeIdx) {
  if (valIdx === -1 || timeIdx === -1) return null;
  for (let i = rows.length - 1; i >= 0; i--) {
    const val = parseFloat(rows[i][valIdx]);
    if (!isNaN(val)) {
      return { val, time: parseUtcTimestamp(rows[i][timeIdx]) };
    }
  }
  return null;
}

function _getMoonPhaseName(phase) {
  if (phase < 0.03 || phase > 0.97) return 'New Moon';
  if (phase < 0.25) return 'Waxing Crescent';
  if (phase < 0.28) return 'First Quarter';
  if (phase < 0.5) return 'Waxing Gibbous';
  if (phase < 0.53) return 'Full Moon';
  if (phase < 0.75) return 'Waning Gibbous';
  if (phase < 0.78) return 'Last Quarter';
  return 'Waning Crescent';
}

function _getMoonPhaseIcon(phase, lat) {
  const isNorth = lat >= 0;
  if (phase < 0.03 || phase > 0.97) return '🌑';
  if (phase < 0.25) return isNorth ? '🌒' : '🌘';
  if (phase < 0.28) return isNorth ? '🌓' : '🌗';
  if (phase < 0.5) return isNorth ? '🌔' : '🌖';
  if (phase < 0.53) return '🌕';
  if (phase < 0.75) return isNorth ? '🌖' : '🌔';
  if (phase < 0.78) return isNorth ? '🌗' : '🌓';
  return isNorth ? '🌘' : '🌒';
}

export function hashStringToSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || 'SWM_DEFAULT_SEED');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _randomNormal(mean, sigma, rng = Math.random) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * sigma;
}

function _getStochasticValue(paramKey, rng = Math.random) {
  const p = SOLAR_WIND_BACKGROUND_MODEL.parameters[paramKey];
  if (!p) return 0;
  const sigma = (p.mean - p.typical_range_1sigma_min + (p.typical_range_1sigma_max - p.mean)) / 2;
  const val = _randomNormal(p.mean, sigma, rng);
  return Math.max(p.min_non_storm, Math.min(p.max_non_storm, val));
}

function _calculateInversePhysics(timestamp, driverCME, previousState, rng = Math.random) {
  let impactType = 'MISS';
  let peakSpeed = 400;
  let maxKp = 2;
  let arrivalTimeMs = 0;
  let durationMs = 24 * 3600000;

  if (driverCME && driverCME.arrivalTime) {
    impactType = driverCME.impactType || 'MISS';
    peakSpeed = driverCME.speed || 400;
    if (driverCME.forecast) maxKp = driverCME.forecast.kpMax || driverCME.forecast.kpMin || 2;
    arrivalTimeMs = new Date(driverCME.arrivalTime).getTime();
    if (driverCME.completionTime) {
      durationMs = new Date(driverCME.completionTime).getTime() - arrivalTimeMs;
    }
  }

  let hoursFromShock = -999;
  let hoursFromEnd = 999;
  if (arrivalTimeMs > 0) {
    hoursFromShock = (timestamp - arrivalTimeMs) / 3600000;
    hoursFromEnd = (timestamp - (arrivalTimeMs + durationMs)) / 3600000;
  }

  const isHit = impactType !== 'MISS';
  const isBackground = !isHit || hoursFromShock < -1 || hoursFromEnd > 0;
  const intensity = impactType === 'DIRECT' || impactType.includes('DIRECT') ? 1.0 : 0.6;

  let speed;
  let density;
  let bz;
  let bt;
  let kp;
  let temp;

  if (isBackground) {
    const rawSpeed = _getStochasticValue('speed', rng);
    const rawDensity = _getStochasticValue('density', rng);
    const rawBt = _getStochasticValue('bt', rng);
    const rawBz = _getStochasticValue('bz', rng);
    const rawKp = _getStochasticValue('kp_index', rng);
    const rawTemp = _getStochasticValue('temperature', rng);

    if (previousState) {
      const alpha = 0.2;
      speed = alpha * rawSpeed + (1 - alpha) * previousState.speed;
      density = alpha * rawDensity + (1 - alpha) * previousState.density;
      bt = alpha * rawBt + (1 - alpha) * previousState.bt;
      bz = alpha * rawBz + (1 - alpha) * previousState.bz;
      kp = alpha * rawKp + (1 - alpha) * previousState.kp;
      temp = alpha * rawTemp + (1 - alpha) * previousState.temp;
    } else {
      speed = rawSpeed;
      density = rawDensity;
      bt = rawBt;
      bz = rawBz;
      kp = rawKp;
      temp = rawTemp;
    }
  } else {
    const stormProgress = Math.max(0, hoursFromShock);
    const speedJump = (peakSpeed - 350) * intensity;
    if (hoursFromShock < 0) {
      speed = 350 + speedJump * (1 + hoursFromShock);
    } else {
      speed = 350 + speedJump * Math.exp(-stormProgress / 12) + rng() * 20;
    }

    if (hoursFromShock > -0.5 && hoursFromShock < 2) {
      density = 15 + rng() * 10 + 20 * intensity;
    } else if (hoursFromShock >= 2 && hoursFromShock < 10) {
      density = 3 + rng();
    } else {
      density = 5 + rng();
    }

    if (hoursFromShock > 1 && hoursFromShock < 15) {
      const phase = (hoursFromShock - 1) / 14;
      bz = -1 * maxKp * 3 * intensity * Math.sin(phase * Math.PI) + (rng() * 4 - 2);
    } else {
      bz = (rng() - 0.5) * 5;
    }

    bt = Math.abs(bz) + 5 + rng() * 2;
    let calculatedKp = 1;
    if (bz < -5) calculatedKp += 2.5;
    if (bz < -10) calculatedKp += 2.5;
    if (bz < -20) calculatedKp += 3.0;
    if (speed > 500) calculatedKp += 0.5;
    if (speed > 700) calculatedKp += 0.5;
    kp = Math.min(9.5, Math.max(0, calculatedKp + (rng() - 0.5) * 0.5));

    // Realistic CME thermal signature: hot shock sheath followed by cold magnetic cloud ejecta
    if (hoursFromShock < 2) {
      temp = 320000 + 200000 * intensity + rng() * 50000;
    } else if (hoursFromShock >= 2 && hoursFromShock < 15) {
      temp = 40000 + rng() * 30000;
    } else {
      temp = (speed / 400) * 100000;
    }
  }

  return {
    speed: Math.max(250, speed),
    density: Math.max(0.1, density),
    bz,
    bt,
    kp: Math.max(0, kp),
    temp,
  };
}

export function generateScenarioTape(driverCME) {
  const tape = [];
  if (!driverCME || !driverCME.startTime) return tape;

  const rng = createSeededRng(hashStringToSeed(driverCME.activityID || driverCME.startTime));
  const BIN_SIZE = 3 * 3600000;
  const rawStart = new Date(driverCME.startTime).getTime() - 24 * 3600000;
  const alignedStart = Math.floor(rawStart / BIN_SIZE) * BIN_SIZE;
  const arrivalMs = driverCME.arrivalTime
    ? new Date(driverCME.arrivalTime).getTime()
    : alignedStart + 96 * 3600000;
  const rawEnd = arrivalMs + 72 * 3600000;
  const alignedEnd = Math.ceil(rawEnd / BIN_SIZE) * BIN_SIZE;

  let currentState = null;
  for (let t = alignedStart; t <= alignedEnd; t += 60000) {
    const physics = _calculateInversePhysics(t, driverCME, currentState, rng);
    tape.push({ timestamp: t, data: physics });
    currentState = physics;
  }
  return tape;
}

export const SWMModel = (() => {
  const LIVE_DATA_STORE = structuredClone(INITIAL_DATA_STATE);
  const SIM_DATA_STORE = structuredClone(INITIAL_DATA_STATE);
  let activeViewData = structuredClone(INITIAL_DATA_STATE);

  LIVE_DATA_STORE.latestValid = {};
  SIM_DATA_STORE.latestValid = {};
  LIVE_DATA_STORE.debugBuffer = { solarWind: [], kp: [] };

  let SIM_SCENARIO_TAPE = [];
  let currentScenarioID = null;
  let lastSimLoopMinute = -1;

  async function updateKpStream() {
    try {
      const res = await fetch(API_ENDPOINTS.NOAA_KP);
      if (!res.ok) throw new Error(`Kp API failed: ${res.status}`);
      const data = await res.json();
      const allData = parseKpPayload(data);
      if (allData.length === 0) throw new Error('Kp API parsed zero valid records');

      LIVE_DATA_STORE.debugBuffer.kp = allData;
      const now = new Date();
      const history = allData.filter((d) => d.time <= now);
      const forecast = allData.filter((d) => d.time > now);
      const currentObj = history.length > 0 ? history[history.length - 1] : allData[0];

      LIVE_DATA_STORE.kpForecast = forecast;
      LIVE_DATA_STORE.kpAllData = allData;
      LIVE_DATA_STORE.kpIndex = currentObj.kp;
      LIVE_DATA_STORE.tacticalPeak = calculateNightlyPeak(forecast, currentObj.kp, now);
      if (LIVE_DATA_STORE.tacticalPeak) {
        LIVE_DATA_STORE.forecastPeakKp = LIVE_DATA_STORE.tacticalPeak.maxKp;
      }
      return true;
    } catch (e) {
      console.error('SWM Model: Kp Fetch Failed', e);
      return false;
    }
  }

  async function updateSolarWindStream() {
    try {
      const res = await fetch(API_ENDPOINTS.NOAA_WIND);
      if (!res.ok) throw new Error(`Wind API failed: ${res.status}`);
      const data = await res.json();
      const parsed = parseSolarWindPayload(data);
      if (!parsed) throw new Error('Wind API returned invalid payload');

      const { idx, rows } = parsed;

      LIVE_DATA_STORE.debugBuffer.solarWind = rows.map((r) => ({
        time_tag: r[idx.time],
        speed: parseFloat(r[idx.speed]),
        density: parseFloat(r[idx.density]),
        bz: parseFloat(r[idx.bz]),
        bt: parseFloat(r[idx.bt]),
        temp: parseFloat(r[idx.temp]),
      }));

      const lastValidRow = rows[rows.length - 1];
      const validSpeed = _findLastValid(rows, idx.speed, idx.time);
      const validDensity = _findLastValid(rows, idx.density, idx.time);
      const validBz = _findLastValid(rows, idx.bz, idx.time);
      const validBt = _findLastValid(rows, idx.bt, idx.time);
      const validTemp = _findLastValid(rows, idx.temp, idx.time);

      LIVE_DATA_STORE.latestValid = {
        speed: validSpeed,
        density: validDensity,
        bz: validBz,
        bt: validBt,
        temp: validTemp,
      };

      const sHist = [];
      const bzHist = [];
      const btHist = [];
      const dHist = [];
      const tHist = [];
      const startIdx = Math.max(0, rows.length - 1440);

      for (let i = startIdx; i < rows.length; i++) {
        const r = rows[i];
        const s = parseFloat(r[idx.speed]);
        const bz = parseFloat(r[idx.bz]);
        const bt = parseFloat(r[idx.bt]);
        const d = parseFloat(r[idx.density]);
        const temp = parseFloat(r[idx.temp]);
        if (!isNaN(s)) sHist.push(s);
        if (!isNaN(bz)) bzHist.push(bz);
        if (!isNaN(bt)) btHist.push(bt);
        if (!isNaN(d)) dHist.push(d);
        if (!isNaN(temp)) tHist.push(temp);
      }

      const currentSpeed = parseFloat(lastValidRow[idx.speed]);
      const currentDensity = parseFloat(lastValidRow[idx.density]);
      const currentBz = parseFloat(lastValidRow[idx.bz]);
      const currentBt = parseFloat(lastValidRow[idx.bt]);
      const currentTemp = parseFloat(lastValidRow[idx.temp]);

      const calcSpeed = !isNaN(currentSpeed) ? currentSpeed : validSpeed ? validSpeed.val : 400;
      const safeCurrentSpeed = calcSpeed > 10 && calcSpeed < 2000 ? calcSpeed : 400;
      const avgHistorySpeed = sHist.slice(-60).reduce((a, b) => a + b, 0) / (sHist.slice(-60).length || 1);

      const calcDensity = !isNaN(currentDensity) ? currentDensity : validDensity ? validDensity.val : 5.0;
      const calcBz = !isNaN(currentBz) ? currentBz : validBz ? validBz.val : 0.0;
      const pdyn = calculateDynamicPressure(calcDensity, safeCurrentSpeed);
      const magnetopauseDist = calculateMagnetopauseDistance(calcBz, pdyn);

      LIVE_DATA_STORE.bz = currentBz;
      LIVE_DATA_STORE.windSpeed = currentSpeed;
      LIVE_DATA_STORE.windDensity = currentDensity;
      LIVE_DATA_STORE.bt = currentBt;
      LIVE_DATA_STORE.windTemp = currentTemp;

      const solarTs = parseUtcTimestamp(lastValidRow[idx.time]);
      LIVE_DATA_STORE.solarTimestamp = solarTs;
      LIVE_DATA_STORE.pdyn = pdyn;
      LIVE_DATA_STORE.magnetopauseDist = magnetopauseDist;

      LIVE_DATA_STORE.speedTrendText = calculateTacticalTrend(avgHistorySpeed, safeCurrentSpeed, 'Solar Wind Speed');
      LIVE_DATA_STORE.densityTrendText = calculateTacticalTrend(dHist.slice(-10)[0] || 0, currentDensity, 'Solar Wind Density');
      LIVE_DATA_STORE.bzTrendText = calculateTacticalTrend(bzHist.slice(-10)[0] || 0, currentBz, 'Bz (IMF)');
      LIVE_DATA_STORE.btTrendText = calculateTacticalTrend(btHist.slice(-10)[0] || 0, currentBt, 'Bt (Total IMF)');
      LIVE_DATA_STORE.tempTrendText = calculateTacticalTrend(tHist.slice(-10)[0] || 0, currentTemp, 'Solar Wind Temperature');

      const shieldOffsetKm = magnetopauseDist * PHYSICS_CONSTANTS.EARTH_RADIUS_KM;
      const effectiveDistance = PHYSICS_CONSTANTS.L1_DISTANCE_KM - shieldOffsetKm;
      let delay = effectiveDistance / safeCurrentSpeed / 60;
      let arrivalTime = new Date(Date.now() + delay * 60000);
      let arrivalSource = 'L1 Ballistic';

      if (idx.propagatedTime !== -1 && lastValidRow[idx.propagatedTime]) {
        const propTime = parseUtcTimestamp(lastValidRow[idx.propagatedTime]);
        if (!isNaN(propTime.getTime()) && !isNaN(solarTs.getTime())) {
          const propDelay = (propTime.getTime() - solarTs.getTime()) / 60000;
          if (Number.isFinite(propDelay) && propDelay >= 10 && propDelay <= 120) {
            delay = propDelay;
            arrivalTime = propTime;
            arrivalSource = 'NOAA Propagated';
          }
        }
      }

      LIVE_DATA_STORE.propagationDelay = delay;
      LIVE_DATA_STORE.arrivalSource = arrivalSource;
      LIVE_DATA_STORE.predictedArrivalTime = {
        utc: formatTimeUTC(arrivalTime),
        local: formatTimeLocal(arrivalTime),
        obj: arrivalTime,
      };
      const prevDelay = PHYSICS_CONSTANTS.L1_DISTANCE_KM / (avgHistorySpeed > 10 ? avgHistorySpeed : 400) / 60;
      LIVE_DATA_STORE.arrivalTrendText = calculateTacticalTrend(prevDelay, delay, 'Predicted Arrival Time');

      LIVE_DATA_STORE.speedHistory = sHist;
      LIVE_DATA_STORE.bzHistory = bzHist;
      LIVE_DATA_STORE.btHistory = btHist;
      LIVE_DATA_STORE.densityHistory = dHist;
      LIVE_DATA_STORE.tempHistory = tHist;
      LIVE_DATA_STORE.transitDelayHistory = sHist.map((s) => PHYSICS_CONSTANTS.L1_DISTANCE_KM / (s > 10 && s < 2000 ? s : 400) / 60);

      return true;
    } catch (e) {
      console.error('SWM Model: Wind Fetch Failed', e);
      return false;
    }
  }

  function updateCelestial(targetDate, location) {
    if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
      return { isNight: false, moonPhase: 0, moonIllumination: 0, error: 'Invalid Location' };
    }

    const sunPos = SunCalc.getPosition(targetDate, location.latitude, location.longitude);
    const sunAltDeg = sunPos.altitude * (180 / Math.PI);
    const isNight = sunAltDeg < CELESTIAL_CONFIG.TWILIGHT_ANGLE;

    const moonInfo = SunCalc.getMoonIllumination(targetDate);
    const moonPos = SunCalc.getMoonPosition(targetDate, location.latitude, location.longitude);
    const moonAltDeg = moonPos.altitude * (180 / Math.PI);

    let sunTimes = SunCalc.getTimes(targetDate, location.latitude, location.longitude);
    let moonTimes = SunCalc.getMoonTimes(targetDate, location.latitude, location.longitude);

    if (sunAltDeg > 0 && (!sunTimes.sunrise || isNaN(sunTimes.sunrise) || targetDate < sunTimes.sunrise)) {
      const yesterday = new Date(targetDate);
      yesterday.setDate(targetDate.getDate() - 1);
      sunTimes = SunCalc.getTimes(yesterday, location.latitude, location.longitude);
    }

    if (moonAltDeg > 0 && (!moonTimes.rise || isNaN(moonTimes.rise) || targetDate < moonTimes.rise)) {
      const yesterday = new Date(targetDate);
      yesterday.setDate(targetDate.getDate() - 1);
      moonTimes = SunCalc.getMoonTimes(yesterday, location.latitude, location.longitude);
    }

    return {
      isNight,
      sunAltitude: sunAltDeg,
      sunAzimuth: sunPos.azimuth * (180 / Math.PI),
      moonAltitude: moonAltDeg,
      moonAzimuth: moonPos.azimuth * (180 / Math.PI),
      moonPhase: moonInfo.phase,
      moonIllumination: moonInfo.fraction,
      moonPhaseName: _getMoonPhaseName(moonInfo.phase),
      moonPhaseIcon: _getMoonPhaseIcon(moonInfo.phase, location.latitude),
      times: {
        sunrise: sunTimes.sunrise,
        sunset: sunTimes.sunset,
        dawn: sunTimes.nauticalDawn,
        dusk: sunTimes.nauticalDusk,
        moonrise: moonTimes.rise,
        moonset: moonTimes.set,
      },
    };
  }

  function _generateScenarioTape(driverCME) {
    SIM_SCENARIO_TAPE = generateScenarioTape(driverCME);
    currentScenarioID = driverCME ? driverCME.activityID : null;
  }

  function updateSimulatedData(simTime, driverCME) {
    if (!driverCME) return false;
    const tNow = simTime.getTime();
    const simMinute = Math.floor(tNow / 60000);
    if (simMinute === lastSimLoopMinute && driverCME.activityID === currentScenarioID) {
      return false;
    }
    lastSimLoopMinute = simMinute;

    if (driverCME.activityID !== currentScenarioID || SIM_SCENARIO_TAPE.length === 0) {
      _generateScenarioTape(driverCME);
    }

    let tapeIndex = -1;
    if (SIM_SCENARIO_TAPE.length > 0) {
      tapeIndex = Math.floor((tNow - SIM_SCENARIO_TAPE[0].timestamp) / 60000);
    }

    const cur =
      tapeIndex >= 0 && tapeIndex < SIM_SCENARIO_TAPE.length
        ? SIM_SCENARIO_TAPE[tapeIndex].data
        : _calculateInversePhysics(tNow, null, null);

    const pdyn = calculateDynamicPressure(cur.density, cur.speed);
    const magnetopauseDist = calculateMagnetopauseDistance(cur.bz, pdyn);

    const sHist = [];
    const bzHist = [];
    const btHist = [];
    const dHist = [];
    const tHist = [];
    const delayHist = [];
    for (let i = 1439; i >= 0; i--) {
      const idx = tapeIndex - i;
      const hData = idx >= 0 && idx < SIM_SCENARIO_TAPE.length ? SIM_SCENARIO_TAPE[idx].data : cur;
      sHist.push(hData.speed);
      bzHist.push(hData.bz);
      btHist.push(hData.bt);
      dHist.push(hData.density);
      tHist.push(hData.temp);
      delayHist.push(PHYSICS_CONSTANTS.L1_DISTANCE_KM / hData.speed / 60);
    }

    const futureIdx = tapeIndex + 60;
    const fut = futureIdx < SIM_SCENARIO_TAPE.length && futureIdx >= 0 ? SIM_SCENARIO_TAPE[futureIdx].data : cur;

    SIM_DATA_STORE.windSpeed = cur.speed;
    SIM_DATA_STORE.windDensity = cur.density;
    SIM_DATA_STORE.bz = cur.bz;
    SIM_DATA_STORE.bt = cur.bt;
    SIM_DATA_STORE.windTemp = cur.temp;
    SIM_DATA_STORE.kpIndex = cur.kp;
    SIM_DATA_STORE.solarTimestamp = simTime;
    SIM_DATA_STORE.pdyn = pdyn;
    SIM_DATA_STORE.magnetopauseDist = magnetopauseDist;

    SIM_DATA_STORE.speedHistory = sHist;
    SIM_DATA_STORE.bzHistory = bzHist;
    SIM_DATA_STORE.btHistory = btHist;
    SIM_DATA_STORE.densityHistory = dHist;
    SIM_DATA_STORE.tempHistory = tHist;
    SIM_DATA_STORE.transitDelayHistory = delayHist;

    SIM_DATA_STORE.speedTrendText = calculateTacticalTrend(cur.speed, fut.speed, 'Solar Wind Speed');
    SIM_DATA_STORE.densityTrendText = calculateTacticalTrend(cur.density, fut.density, 'Solar Wind Density');
    SIM_DATA_STORE.bzTrendText = calculateTacticalTrend(cur.bz, fut.bz, 'Bz (IMF)');
    SIM_DATA_STORE.btTrendText = calculateTacticalTrend(cur.bt, fut.bt, 'Bt (Total IMF)');
    SIM_DATA_STORE.tempTrendText = calculateTacticalTrend(cur.temp, fut.temp, 'Solar Wind Temperature');

    const shieldOffsetKm = magnetopauseDist * PHYSICS_CONSTANTS.EARTH_RADIUS_KM;
    const effectiveDistance = PHYSICS_CONSTANTS.L1_DISTANCE_KM - shieldOffsetKm;
    const delay = effectiveDistance / cur.speed / 60;
    const arrivalTime = new Date(tNow + delay * 60000);

    SIM_DATA_STORE.propagationDelay = delay;
    SIM_DATA_STORE.predictedArrivalTime = {
      utc: formatTimeUTC(arrivalTime),
      local: formatTimeLocal(arrivalTime),
      obj: arrivalTime,
    };
    const nextDelay = PHYSICS_CONSTANTS.L1_DISTANCE_KM / fut.speed / 60;
    SIM_DATA_STORE.arrivalTrendText = calculateTacticalTrend(delay, nextDelay, 'Predicted Arrival Time');

    const kpHist = [];
    const bucketSize = 3 * 3600000;
    const bucketStartTime = new Date(Math.floor(tNow / bucketSize) * bucketSize);
    for (let i = -8; i < 16; i++) {
      const barTime = new Date(bucketStartTime.getTime() + i * bucketSize);
      const binStartMs = barTime.getTime();
      const binEndMs = binStartMs + bucketSize;
      let maxBinKp = 0;

      if (SIM_SCENARIO_TAPE.length > 0) {
        const tapeStart = SIM_SCENARIO_TAPE[0].timestamp;
        const startIdx = Math.floor((binStartMs - tapeStart) / 60000);
        const endIdx = Math.floor((binEndMs - tapeStart) / 60000);
        let hasData = false;
        for (let k = startIdx; k < endIdx; k++) {
          if (k >= 0 && k < SIM_SCENARIO_TAPE.length) {
            if (SIM_SCENARIO_TAPE[k].data.kp > maxBinKp) maxBinKp = SIM_SCENARIO_TAPE[k].data.kp;
            hasData = true;
          }
        }
        if (!hasData) {
          maxBinKp = Math.max(
            _calculateInversePhysics(binStartMs, null, null).kp,
            _calculateInversePhysics(binStartMs + bucketSize / 2, null, null).kp,
            _calculateInversePhysics(binEndMs, null, null).kp
          );
        }
      } else {
        maxBinKp = Math.max(
          _calculateInversePhysics(binStartMs, null, null).kp,
          _calculateInversePhysics(binStartMs + bucketSize / 2, null, null).kp
        );
      }

      kpHist.push({
        time: barTime,
        kp: maxBinKp,
        observed: i <= 0 ? 'observed' : 'estimated',
      });
    }
    SIM_DATA_STORE.kpAllData = kpHist;
    SIM_DATA_STORE.kpForecast = kpHist.filter((k) => k.time > simTime);
    SIM_DATA_STORE.tacticalPeak = calculateNightlyPeak(SIM_DATA_STORE.kpForecast, cur.kp, simTime);
    if (SIM_DATA_STORE.tacticalPeak) SIM_DATA_STORE.forecastPeakKp = SIM_DATA_STORE.tacticalPeak.maxKp;
    return true;
  }

  function init(initialLocation) {
    const loc = initialLocation || { latitude: 0, longitude: 0 };
    return updateCelestial(new Date(), loc);
  }

  function updateLocationData(lat, lon) {
    return calculateGeomagneticLatitude(lat, lon);
  }

  function getDiagnosticData(isSimulationMode) {
    if (isSimulationMode) {
      return {
        solarWind: SIM_SCENARIO_TAPE,
        kp: SIM_DATA_STORE.kpAllData,
        mode: 'SIM',
      };
    }
    return {
      solarWind: LIVE_DATA_STORE.debugBuffer.solarWind,
      kp: LIVE_DATA_STORE.debugBuffer.kp,
      mode: 'LIVE',
    };
  }

  function reconcileState(isSimulationMode) {
    const source = isSimulationMode ? SIM_DATA_STORE : LIVE_DATA_STORE;
    activeViewData = structuredClone(source);
    activeViewData.auroraReachLat = 66.5 - 2.2 * (activeViewData.kpIndex || 0);
    return activeViewData;
  }

  return {
    init,
    updateLocationData,
    updateKpStream,
    updateSolarWindStream,
    updateSimulatedData,
    updateCelestial,
    reconcileState,
    getData: () => activeViewData,
    getDiagnosticData,
    getSimStore: () => SIM_DATA_STORE,
    getLiveStore: () => LIVE_DATA_STORE,
  };
})();
