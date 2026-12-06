import { PHYSICS_CONSTANTS, WEATHER_CONFIG } from '../config/swm-config.js';
import { fetchWithTimeout } from '../utils/network.js';
import { parseUtcTimestamp } from '../utils/time.js';

const METAR_CLOUD_PCT = {
  CLR: 0,
  SKC: 0,
  NSC: 0,
  NCD: 0,
  FEW: 18,
  SCT: 44,
  BKN: 75,
  OVC: 100,
  VV: 100,
};

const METAR_CLOUD_LABELS = {
  CLR: 'Clear',
  SKC: 'Clear',
  NSC: 'Clear',
  NCD: 'Clear',
  FEW: 'Mostly Clear',
  SCT: 'Partly Cloudy',
  BKN: 'Mostly Cloudy',
  OVC: 'Overcast',
  VV: 'Obscured',
};

function _finiteOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function _haversineKm(lat1, lon1, lat2, lon2) {
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * PHYSICS_CONSTANTS.EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

function _toMeters(qty) {
  const val = _finiteOrNull(qty?.value);
  if (val === null) return null;
  const unit = String(qty?.unitCode || '').toLowerCase();
  if (unit.includes('km')) return val * 1000;
  if (unit.includes('ft') || unit.includes('foot')) return val * 0.3048;
  return val;
}

function _titleWords(str) {
  return String(str || '')
    .trim()
    .replaceAll('_', ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function _formatPresentWeatherItem(item) {
  if (!item) return '';
  if (typeof item === 'string') return item.trim();
  const parts = [_titleWords(item.intensity), _titleWords(item.modifier), _titleWords(item.weather)].filter(Boolean);
  if (parts.length > 0) return parts.join(' ');
  return typeof item.rawString === 'string' ? item.rawString.trim() : '';
}

export function parseNwsObservation(rawObs, stationMeta = {}, now = new Date()) {
  const props = rawObs?.properties && typeof rawObs.properties === 'object' ? rawObs.properties : rawObs;
  if (!props || typeof props !== 'object') return null;

  const timestamp = parseUtcTimestamp(props.timestamp);
  if (isNaN(timestamp.getTime())) return null;
  const maxAgeMin = WEATHER_CONFIG.NWS_MAX_OBS_AGE_MIN ?? 180;
  const rawAgeMin = (now.getTime() - timestamp.getTime()) / 60000;
  if (rawAgeMin > maxAgeMin) return null;
  const ageMin = Math.max(0, Math.round(rawAgeMin));

  const cloudLayers = [];
  for (const layer of Array.isArray(props.cloudLayers) ? props.cloudLayers : []) {
    const amount = typeof layer?.amount === 'string' ? layer.amount.trim().toUpperCase() : '';
    if (!(amount in METAR_CLOUD_PCT)) continue;
    cloudLayers.push({
      amount,
      pct: METAR_CLOUD_PCT[amount],
      baseM: _toMeters(layer.base),
    });
  }

  let cloudCode = null;
  let cloudCoverPct = null;
  let ceilingM = null;
  if (cloudLayers.length > 0) {
    let highestPct = -1;
    for (const layer of cloudLayers) {
      if (layer.pct > highestPct) {
        highestPct = layer.pct;
        cloudCode = layer.amount;
      }
      if ((layer.amount === 'BKN' || layer.amount === 'OVC' || layer.amount === 'VV') && Number.isFinite(layer.baseM)) {
        ceilingM = ceilingM === null ? layer.baseM : Math.min(ceilingM, layer.baseM);
      }
    }
    cloudCoverPct = highestPct;
  }

  const rawText = typeof props.textDescription === 'string' ? props.textDescription.trim() : '';
  const rawWx = Array.isArray(props.presentWeather) ? props.presentWeather : [];
  const wxLabels = [];
  const seenWx = new Set();
  let hasPrecip = false;
  let hasFog = false;

  for (const item of rawWx) {
    const label = _formatPresentWeatherItem(item);
    if (label && !seenWx.has(label.toLowerCase())) {
      seenWx.add(label.toLowerCase());
      wxLabels.push(label);
    }
    const wxWord = typeof item === 'string' ? item : `${item?.modifier || ''} ${item?.weather || ''}`;
    const rawStr = typeof item === 'object' ? String(item?.rawString || '') : '';
    if (/drizzle|rain|snow|thunder|hail|pellet|shower|sleet|squall/i.test(wxWord) || /DZ|RA|SN|SG|IC|PL|GR|GS|TS|SH|UP/.test(rawStr)) {
      hasPrecip = true;
    }
    if (/fog|mist|haze/i.test(wxWord) || /FG|BR|HZ/.test(rawStr)) {
      hasFog = true;
    }
  }

  if (/\b(drizzle|rain|shower|snow|sleet|flurr|freezing|thunder|storm|hail|pellet|sprinkle)\b/i.test(rawText)) {
    hasPrecip = true;
  }
  if (/\b(fog|mist|haze)\b/i.test(rawText)) {
    hasFog = true;
  }

  if (cloudLayers.length === 0 && !rawText && wxLabels.length === 0) {
    return null;
  }

  const textDescription = rawText || wxLabels[0] || (cloudCode ? METAR_CLOUD_LABELS[cloudCode] : '');

  if (cloudCoverPct === null && textDescription) {
    if (/\bmostly cloudy\b/i.test(textDescription)) cloudCoverPct = 75;
    else if (/\bpartly\b/i.test(textDescription)) cloudCoverPct = 40;
    else if (/\b(overcast|cloudy)\b/i.test(textDescription)) cloudCoverPct = 90;
    else if (/\b(mostly clear|mostly sunny|few)\b/i.test(textDescription)) cloudCoverPct = 18;
    else if (/\b(clear|fair|sunny)\b/i.test(textDescription)) cloudCoverPct = 0;
  }

  return {
    stationId: String(stationMeta.stationId || props.stationId || '').trim().toUpperCase(),
    stationName: String(stationMeta.stationName || props.stationName || stationMeta.stationId || '').trim(),
    lat: _finiteOrNull(stationMeta.lat),
    lon: _finiteOrNull(stationMeta.lon),
    distanceKm: Number.isFinite(stationMeta.distanceKm) ? Math.round(stationMeta.distanceKm * 10) / 10 : null,
    timestamp,
    ageMin,
    isAged: ageMin >= (WEATHER_CONFIG.NWS_AGED_OBS_MIN ?? 75),
    textDescription,
    cloudCode,
    cloudCoverPct,
    ceilingM,
    cloudLayers,
    presentWeather: wxLabels,
    hasPrecip,
    hasFog,
    visibilityM: _toMeters(props.visibility),
    tempC: _finiteOrNull(props.temperature?.value),
    rawMessage: typeof props.rawMessage === 'string' ? props.rawMessage.trim() : '',
  };
}

export function extractPwsSurfaceObservation(pwsState) {
  const r = pwsState?.reading;
  if (!r || pwsState.isStale || r.isStale) return null;
  return {
    timestamp: r.timestamp,
    ageMin: r.ageMin,
    tempC: r.outdoor?.tempC ?? null,
    feelsLikeC: r.outdoor?.feelsLikeC ?? null,
    dewPointC: r.outdoor?.dewPointC ?? null,
    humidityPct: r.outdoor?.humidityPct ?? null,
    windSpeedKmh: r.wind?.speedKmh ?? null,
    windGustKmh: r.wind?.gustKmh ?? null,
    windDirDeg: r.wind?.dirDeg ?? null,
    pressureHpa: r.pressure?.relativeHpa ?? null,
    pressureTrend: pwsState.pressureTrend || null,
    rain: r.rain || null,
    lightning: r.lightning || null,
    isRaining: Boolean(r.rain?.isRaining),
  };
}

export function evaluateNwsDiscrepancy(currentWeather, observedStation) {
  if (!currentWeather || !observedStation) {
    return { diverges: false, reason: null };
  }
  const mCloud = _finiteOrNull(currentWeather.cloud_cover);
  const mPrecip = Number(currentWeather.weather_code) >= 51;
  if (observedStation.hasPrecip && !mPrecip) {
    return { diverges: true, reason: 'Airport reporting precipitation not shown in forecast' };
  }
  const spread = WEATHER_CONFIG.NWS_DISCREPANCY_SPREAD ?? 35;
  if (Number.isFinite(observedStation.cloudCoverPct) && mCloud !== null && Math.abs(observedStation.cloudCoverPct - mCloud) >= spread) {
    return {
      diverges: true,
      reason:
        observedStation.cloudCoverPct > mCloud
          ? 'Airport reports heavier clouds than forecast'
          : 'Airport reports clearer sky than forecast',
    };
  }
  return { diverges: false, reason: null };
}

export function normalizeManualSkyReport(raw, now = new Date()) {
  if (!raw || typeof raw !== 'object') return null;
  const presets = WEATHER_CONFIG.MANUAL_SKY_PRESETS || {};
  const preset = presets[raw.presetId];
  if (!preset) return null;
  const reportedAt = parseUtcTimestamp(raw.reportedAt);
  const expiresAt = parseUtcTimestamp(raw.expiresAt);
  if (isNaN(reportedAt.getTime()) || isNaN(expiresAt.getTime())) return null;
  const remainingMs = expiresAt.getTime() - now.getTime();
  if (remainingMs <= 0) return null;
  return {
    ...preset,
    presetId: preset.id,
    reportedAt,
    expiresAt,
    remainingMin: Math.max(1, Math.ceil(remainingMs / 60000)),
  };
}

export async function fetchNwsObservation(loc, stationCache) {
  if (!loc || !Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude) || !WEATHER_CONFIG.NWS_BASE) {
    return { status: 'unavailable', observation: null };
  }
  const locKey = `${loc.latitude.toFixed(3)},${loc.longitude.toFixed(3)}`;
  const reqOpts = { headers: { Accept: 'application/geo+json' } };

  try {
    let cached = stationCache.get(locKey);
    if (!cached) {
      const ptUrl = `${WEATHER_CONFIG.NWS_BASE}/points/${loc.latitude.toFixed(4)},${loc.longitude.toFixed(4)}`;
      const ptRes = await fetchWithTimeout(ptUrl, reqOpts);
      if (ptRes.status === 404) {
        stationCache.set(locKey, { unsupported: true, stations: [] });
        return { status: 'unsupported', observation: null };
      }
      if (!ptRes.ok) return { status: 'unavailable', observation: null };
      const ptJson = await ptRes.json();
      const stationsUrl = ptJson?.properties?.observationStations;
      if (!stationsUrl) {
        stationCache.set(locKey, { unsupported: true, stations: [] });
        return { status: 'unsupported', observation: null };
      }

      const stUrl = stationsUrl.includes('?') ? `${stationsUrl}&limit=3` : `${stationsUrl}?limit=3`;
      const stRes = await fetchWithTimeout(stUrl, reqOpts);
      if (!stRes.ok) return { status: 'unavailable', observation: null };
      const stJson = await stRes.json();
      const stations = (Array.isArray(stJson?.features) ? stJson.features : []).slice(0, 3).map((feat) => {
        const props = feat?.properties || {};
        const coords = Array.isArray(feat?.geometry?.coordinates) ? feat.geometry.coordinates : null;
        const stLon = coords ? _finiteOrNull(coords[0]) : null;
        const stLat = coords ? _finiteOrNull(coords[1]) : null;
        return {
          stationId: props.stationIdentifier || '',
          stationName: props.name || props.stationIdentifier || '',
          lat: stLat,
          lon: stLon,
          distanceKm: stLat !== null && stLon !== null ? _haversineKm(loc.latitude, loc.longitude, stLat, stLon) : null,
        };
      }).filter((s) => s.stationId);

      cached = { unsupported: false, stations };
      stationCache.set(locKey, cached);
    }

    if (cached.unsupported) {
      return { status: 'unsupported', observation: null, nearbyObservations: [] };
    }

    const settled = await Promise.allSettled(
      cached.stations.map(async (st) => {
        const obsUrl = `${WEATHER_CONFIG.NWS_BASE}/stations/${encodeURIComponent(st.stationId)}/observations/latest`;
        const obsRes = await fetchWithTimeout(obsUrl, reqOpts);
        if (!obsRes.ok) return null;
        const obsJson = await obsRes.json();
        return parseNwsObservation(obsJson, st);
      })
    );
    const nearbyObservations = settled
      .filter((r) => r.status === 'fulfilled' && r.value)
      .map((r) => r.value)
      .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));

    if (nearbyObservations.length > 0) {
      return { status: 'ok', observation: nearbyObservations[0], nearbyObservations };
    }

    return { status: 'unavailable', observation: null, nearbyObservations: [] };
  } catch {
    return { status: 'unavailable', observation: null, nearbyObservations: [] };
  }
}
