import { API_ENDPOINTS } from '../config/swm-config.js';
import { fetchWithTimeout } from '../utils/network.js';
import { parseUtcTimestamp } from '../utils/time.js';

export function calculateFlareClass(flux) {
  if (!flux || flux <= 0) return 'A0.0';
  if (flux >= 1e-4) return `X${(flux / 1e-4).toFixed(1)}`;
  if (flux >= 1e-5) return `M${(flux / 1e-5).toFixed(1)}`;
  if (flux >= 1e-6) return `C${(flux / 1e-6).toFixed(1)}`;
  if (flux >= 1e-7) return `B${(flux / 1e-7).toFixed(1)}`;
  return `A${(flux / 1e-8).toFixed(1)}`;
}

export function parseXrayData(rawData) {
  if (!Array.isArray(rawData) || rawData.length === 0) return null;

  const bandFiltered = rawData.some((d) => d && d.energy)
    ? rawData.filter((d) => d && d.energy === '0.1-0.8nm')
    : rawData;

  const validPoints = bandFiltered
    .map((d) => ({
      time: parseUtcTimestamp(d.time_tag),
      val: parseFloat(d.flux),
    }))
    .filter((d) => !isNaN(d.time.getTime()) && Number.isFinite(d.val) && d.val > 0)
    .sort((a, b) => a.time.getTime() - b.time.getTime());

  if (validPoints.length === 0) return null;

  const history = validPoints.slice(-1440);
  const latest = history[history.length - 1];
  const targetTs = latest.time.getTime() - 3600000;
  let baseline = history[0];
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].time.getTime() <= targetTs) {
      baseline = history[i];
      break;
    }
  }

  const prevFlux = baseline ? baseline.val : latest.val;
  let trend = 'STEADY';
  if (latest.val > prevFlux * 1.1) trend = 'RISING';
  else if (latest.val < prevFlux * 0.9) trend = 'FALLING';

  return {
    currentFlux: latest.val,
    class: calculateFlareClass(latest.val),
    trend,
    timestamp: latest.time,
    history,
  };
}

export function parseRegionData(rawData) {
  if (!Array.isArray(rawData) || rawData.length === 0) return null;

  let latestRows = rawData;
  const dates = rawData
    .map((r) => r && r.observed_date)
    .filter((d) => typeof d === 'string' && d.length > 0)
    .sort();
  if (dates.length > 0) {
    const latestDate = dates[dates.length - 1];
    latestRows = rawData.filter((r) => r && r.observed_date === latestDate);
  }

  const active = latestRows
    .filter((r) => (parseInt(r.number_spots, 10) || 0) > 0)
    .sort((a, b) => (b.area || 0) - (a.area || 0));

  const count = active.reduce((acc, r) => acc + (parseInt(r.number_spots, 10) || 0), 0);
  const regions = active.slice(0, 5).map((r) => ({
    id: r.region || 'Unnamed',
    location: r.location || `${r.latitude}${r.longitude}`,
    spots: r.number_spots,
    class: r.mag_class || 'Beta',
    area: r.area || 0,
  }));

  return { count, regions, timestamp: new Date() };
}

export function parseRadioData(rawData) {
  if (!Array.isArray(rawData) || rawData.length === 0) return null;
  let latest = null;
  let latestTs = -Infinity;
  for (const item of rawData) {
    if (!item || !item.time_tag) continue;
    const dt = parseUtcTimestamp(item.time_tag);
    const ts = dt.getTime();
    const flux = parseFloat(item.flux);
    if (!isNaN(ts) && Number.isFinite(flux) && ts > latestTs) {
      latestTs = ts;
      latest = { flux, timestamp: dt };
    }
  }
  return latest;
}

export const SWMSolarModel = (() => {
  const state = {
    xray: { currentFlux: 0, class: 'A0.0', trend: 'STEADY', timestamp: null, history: [] },
    sunspots: { count: 0, regions: [], timestamp: null },
    radio: { flux: 0, timestamp: null },
    lastUpdate: null,
    isStale: true,
  };

  const flightRecorder = { rawXray: [], rawRegions: [], rawRadio: [] };

  async function _fetchJson(url) {
    try {
      const res = await fetchWithTimeout(url);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      return await res.json();
    } catch (e) {
      console.warn(`SWM Solar Model: Fetch failed for ${url}`, e);
      return null;
    }
  }

  async function updateSolarData() {
    try {
      const [xrayData, regionData, radioData] = await Promise.all([
        _fetchJson(API_ENDPOINTS.SOLAR.XRAY_1M),
        _fetchJson(API_ENDPOINTS.SOLAR.REGIONS),
        _fetchJson(API_ENDPOINTS.SOLAR.RADIO_FLUX),
      ]);

      if (xrayData) {
        flightRecorder.rawXray = xrayData;
        const parsedXray = parseXrayData(xrayData);
        if (parsedXray) state.xray = parsedXray;
      }
      if (regionData) {
        flightRecorder.rawRegions = regionData;
        const parsedRegions = parseRegionData(regionData);
        if (parsedRegions) state.sunspots = parsedRegions;
      }
      if (radioData) {
        flightRecorder.rawRadio = radioData;
        const parsedRadio = parseRadioData(radioData);
        if (parsedRadio) state.radio = parsedRadio;
      }

      if (xrayData || regionData || radioData) {
        state.lastUpdate = new Date();
        state.isStale = false;
        return true;
      } else {
        state.isStale = true;
        return false;
      }
    } catch (e) {
      console.error('SWM Solar Model: Update Failed', e);
      state.isStale = true;
      return false;
    }
  }

  return {
    init() {
      console.log('SWM Solar Model: Initialized.');
    },
    updateSolarData,
    getState: () => structuredClone(state),
    getDiagnosticData: () => ({
      xray: flightRecorder.rawXray,
      regions: flightRecorder.rawRegions,
      radio: flightRecorder.rawRadio,
      timestamp: new Date(),
    }),
  };
})();
