import SunCalc from 'suncalc';
import { azimuthToCardinal, computePlanetPositions } from './swm-model-sky.js';

export const MAJOR_METEOR_SHOWERS = [
  { name: 'Quadrantids', start: [1, 1], peak: [1, 4], end: [1, 6], zhr: 80, radiant: 'Bootes' },
  { name: 'Lyrids', start: [4, 16], peak: [4, 22], end: [4, 25], zhr: 18, radiant: 'Lyra' },
  { name: 'Eta Aquariids', start: [4, 19], peak: [5, 6], end: [5, 28], zhr: 50, radiant: 'Aquarius' },
  { name: 'Perseids', start: [7, 17], peak: [8, 12], end: [8, 24], zhr: 100, radiant: 'Perseus' },
  { name: 'Orionids', start: [10, 2], peak: [10, 21], end: [11, 7], zhr: 20, radiant: 'Orion' },
  { name: 'Leonids', start: [11, 6], peak: [11, 17], end: [11, 30], zhr: 15, radiant: 'Leo' },
  { name: 'Geminids', start: [12, 4], peak: [12, 14], end: [12, 17], zhr: 120, radiant: 'Gemini' },
  { name: 'Ursids', start: [12, 17], peak: [12, 22], end: [12, 26], zhr: 10, radiant: 'Ursa Minor' },
];

function _utcDate(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day, 4, 0, 0));
}

function _moonRating(illumFraction) {
  if (illumFraction < 0.25) return 'Prime Dark Sky';
  if (illumFraction < 0.6) return 'Good';
  return 'Moon Interference';
}

function _findNextMoonExtremes(now) {
  const startMs = now.getTime();
  const stepMs = 12 * 3600000;
  let bestNew = { time: null, dist: Infinity };
  let bestFull = { time: null, dist: Infinity };

  for (let i = 0; i <= 62; i++) {
    const dt = new Date(startMs + i * stepMs);
    const phase = SunCalc.getMoonIllumination(dt).phase;
    const newDist = Math.min(phase, 1 - phase);
    const fullDist = Math.abs(phase - 0.5);
    if (newDist < bestNew.dist) bestNew = { time: dt, dist: newDist };
    if (fullDist < bestFull.dist) bestFull = { time: dt, dist: fullDist };
  }
  return { nextNewMoon: bestNew.time, nextFullMoon: bestFull.time };
}

export function computeSkyWatchEvents(now = new Date(), location = null) {
  const year = now.getUTCFullYear();
  const nowMs = now.getTime();
  const candidates = [];

  for (const yr of [year, year + 1]) {
    for (const s of MAJOR_METEOR_SHOWERS) {
      const startDt = _utcDate(yr, s.start[0], s.start[1]);
      const peakDt = _utcDate(yr, s.peak[0], s.peak[1]);
      const endDt = new Date(_utcDate(yr, s.end[0], s.end[1]).getTime() + 20 * 3600000);
      if (endDt.getTime() < nowMs) continue;

      const isActive = nowMs >= startDt.getTime() && nowMs <= endDt.getTime();
      const daysToPeak = Math.ceil((peakDt.getTime() - nowMs) / 86400000);
      const peakMoonFrac = SunCalc.getMoonIllumination(peakDt).fraction;

      candidates.push({
        name: s.name,
        zhr: s.zhr,
        radiant: s.radiant,
        peakDate: peakDt,
        status: isActive ? 'ACTIVE NOW' : `IN ${Math.max(1, Math.ceil((startDt.getTime() - nowMs) / 86400000))}d`,
        daysToPeak,
        isActive,
        moonPct: Math.round(peakMoonFrac * 100),
        viewingRating: _moonRating(peakMoonFrac),
      });
    }
  }

  candidates.sort((a, b) => a.peakDate.getTime() - b.peakDate.getTime());
  const showers = candidates.slice(0, 3);
  const { nextNewMoon, nextFullMoon } = _findNextMoonExtremes(now);

  let darkWindow = { start: null, end: null };
  let topPlanet = null;
  if (location && Number.isFinite(location.latitude) && Number.isFinite(location.longitude)) {
    const todayTimes = SunCalc.getTimes(now, location.latitude, location.longitude);
    const tomorrow = new Date(now.getTime() + 86400000);
    const tomorrowTimes = SunCalc.getTimes(tomorrow, location.latitude, location.longitude);
    darkWindow = {
      start: todayTimes.night || null,
      end: tomorrowTimes.nightEnd || null,
    };

    const darkMid =
      darkWindow.start && darkWindow.end && darkWindow.end > darkWindow.start
        ? new Date((darkWindow.start.getTime() + darkWindow.end.getTime()) / 2)
        : now;
    const nakedEyeIds = new Set(['mercury', 'venus', 'mars', 'jupiter', 'saturn']);
    const candidatesPlanet = computePlanetPositions(darkMid, location)
      .filter((p) => nakedEyeIds.has(p.id) && p.altitude > 5)
      .sort((a, b) => {
        const scoreA = (a.altitude >= 15 ? 20 : 0) - a.mag * 3 + a.altitude * 0.25;
        const scoreB = (b.altitude >= 15 ? 20 : 0) - b.mag * 3 + b.altitude * 0.25;
        return scoreB - scoreA;
      });
    if (candidatesPlanet.length > 0) {
      const p = candidatesPlanet[0];
      topPlanet = {
        id: p.id,
        name: p.name,
        symbol: p.symbol,
        color: p.color,
        altitude: p.altitude,
        azimuth: p.azimuth,
        cardinal: azimuthToCardinal(p.azimuth),
        time: darkMid,
      };
    }
  }

  return { showers, nextNewMoon, nextFullMoon, darkWindow, topPlanet };
}
