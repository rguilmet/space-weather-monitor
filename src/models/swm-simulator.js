import { SOLAR_WIND_BACKGROUND_MODEL } from '../config/swm-config.js';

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

export function calculateInversePhysics(timestamp, driverCME, previousState, rng = Math.random) {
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
    const physics = calculateInversePhysics(t, driverCME, currentState, rng);
    tape.push({ timestamp: t, data: physics });
    currentState = physics;
  }
  return tape;
}
