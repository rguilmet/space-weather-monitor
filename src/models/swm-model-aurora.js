import { API_ENDPOINTS } from '../config/swm-config.js';
import { fetchWithTimeout } from '../utils/network.js';
import { parseUtcTimestamp } from '../utils/time.js';

function _parseHpiStamp(raw) {
  if (typeof raw !== 'string') return new Date(NaN);
  return parseUtcTimestamp(raw.replace('_', 'T'));
}

export function parseHpiText(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  const history = [];
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 4) continue;
    const obsTime = _parseHpiStamp(parts[0]);
    const forecastTime = _parseHpiStamp(parts[1]);
    const northGw = parseFloat(parts[2]);
    const southGw = parseFloat(parts[3]);
    if (isNaN(obsTime.getTime()) || !Number.isFinite(northGw) || !Number.isFinite(southGw)) continue;
    history.push({ obsTime, forecastTime, northGw, southGw });
  }
  if (history.length === 0) return null;
  return {
    latest: history[history.length - 1],
    history,
  };
}

export function extractOvationProbability(ovationJson, lat, lon) {
  if (!ovationJson || !Array.isArray(ovationJson.coordinates) || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }

  const targetLat = Math.max(-90, Math.min(90, Math.round(lat)));
  const targetLon = ((Math.round(lon) % 360) + 360) % 360;
  const horizonLat = Math.max(-90, Math.min(90, targetLat + (lat >= 0 ? 4 : -4)));

  let overheadPct = null;
  let horizonPct = null;

  for (const pt of ovationJson.coordinates) {
    if (!Array.isArray(pt) || pt.length < 3) continue;
    const [pLon, pLat, prob] = pt;
    if (pLon === targetLon && pLat === targetLat) overheadPct = Number(prob) || 0;
    if (pLon === targetLon && pLat === horizonLat) horizonPct = Number(prob) || 0;
    if (overheadPct !== null && horizonPct !== null) break;
  }

  return {
    overheadPct: overheadPct ?? 0,
    horizonPct: horizonPct ?? 0,
    obsTime: ovationJson['Observation Time'] ? parseUtcTimestamp(ovationJson['Observation Time']) : null,
    forecastTime: ovationJson['Forecast Time'] ? parseUtcTimestamp(ovationJson['Forecast Time']) : null,
  };
}

export const SWMAuroraModel = (() => {
  const state = {
    hpi: null,
    ovation: null,
    rawOvation: null,
    isStale: true,
    lastUpdate: null,
  };

  async function updateHpi() {
    try {
      const res = await fetchWithTimeout(API_ENDPOINTS.NOAA_HPI);
      if (!res.ok) throw new Error(`HPI HTTP ${res.status}`);
      const txt = await res.text();
      const parsed = parseHpiText(txt);
      if (!parsed) throw new Error('HPI parsed empty');
      state.hpi = parsed;
      state.isStale = false;
      state.lastUpdate = new Date();
      return true;
    } catch (e) {
      console.warn('SWMAuroraModel: HPI fetch failed', e);
      return false;
    }
  }

  async function updateOvation(location) {
    try {
      const res = await fetchWithTimeout(API_ENDPOINTS.NOAA_OVATION);
      if (!res.ok) throw new Error(`OVATION HTTP ${res.status}`);
      const json = await res.json();
      state.rawOvation = json;
      if (location) {
        state.ovation = extractOvationProbability(json, location.latitude, location.longitude);
      }
      state.isStale = false;
      state.lastUpdate = new Date();
      return true;
    } catch (e) {
      console.warn('SWMAuroraModel: OVATION fetch failed', e);
      return false;
    }
  }

  function recomputeLocation(location) {
    if (state.rawOvation && location) {
      state.ovation = extractOvationProbability(state.rawOvation, location.latitude, location.longitude);
    }
  }

  return {
    updateHpi,
    updateOvation,
    recomputeLocation,
    getState: () => ({
      hpi: state.hpi,
      ovation: state.ovation,
      isStale: state.isStale,
      lastUpdate: state.lastUpdate,
    }),
  };
})();
