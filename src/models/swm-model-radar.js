import { API_ENDPOINTS, RADAR_CONFIG } from '../config/swm-config.js';
import { fetchWithTimeout } from '../utils/network.js';

const MAX_MERCATOR_LAT = 85.05112878;
const TILE_PX = 256;

const SECTOR_LABELS = {
  ne: 'Northeast US',
  se: 'Southeast US',
  umv: 'Upper Mississippi Valley',
  nr: 'Northern Rockies',
  sp: 'Southern Plains',
  pnw: 'Pacific Northwest',
  psw: 'Pacific Southwest',
  can: 'Canada',
  ak: 'Alaska',
  hi: 'Hawaii',
  conus: 'CONUS',
};

function _clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function _wrapLon(lon) {
  let wrapped = ((Number(lon) + 180) % 360 + 360) % 360 - 180;
  if (wrapped >= 180) wrapped = -180;
  return wrapped;
}

/**
 * Computes an odd tile grid (3x3 standard, 5x3 expanded) centered cleanly around lat/lon
 * with exact pixel offsets so the site crosshair rests dead-center at (50%, 50%).
 */
export function latLonToTileViewport(lat, lon, zoom = RADAR_CONFIG.DEFAULT_ZOOM, cols = 3, rows = 3) {
  const safeLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, Number.isFinite(lat) ? lat : 45));
  const safeLon = _wrapLon(Number.isFinite(lon) ? lon : -70);
  const z = _clampInt(zoom, RADAR_CONFIG.MIN_ZOOM, RADAR_CONFIG.MAX_ZOOM, RADAR_CONFIG.DEFAULT_ZOOM);

  let safeCols = _clampInt(cols, 3, 7, 3);
  if (safeCols % 2 === 0) safeCols += 1;
  let safeRows = _clampInt(rows, 3, 5, 3);
  if (safeRows % 2 === 0) safeRows += 1;

  const n = Math.pow(2, z);
  const latRad = (safeLat * Math.PI) / 180;
  const fx = ((safeLon + 180) / 360) * n;
  const fy = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

  const centerX = Math.floor(fx);
  const centerY = Math.max(0, Math.min(n - 1, Math.floor(fy)));
  const fracX = fx - centerX;
  const fracY = fy - centerY;

  const halfCols = Math.floor(safeCols / 2);
  const halfRows = Math.floor(safeRows / 2);

  const tiles = [];
  for (let dy = -halfRows; dy <= halfRows; dy++) {
    const ty = centerY + dy;
    if (ty < 0 || ty >= n) continue;
    for (let dx = -halfCols; dx <= halfCols; dx++) {
      const tx = ((centerX + dx) % n + n) % n;
      tiles.push({
        col: dx + halfCols,
        row: dy + halfRows,
        x: tx,
        y: ty,
        z,
      });
    }
  }

  return {
    lat: safeLat,
    lon: safeLon,
    z,
    cols: safeCols,
    rows: safeRows,
    gridWidthPx: safeCols * TILE_PX,
    gridHeightPx: safeRows * TILE_PX,
    offsetXpx: Math.round((halfCols + fracX) * TILE_PX),
    offsetYpx: Math.round((halfRows + fracY) * TILE_PX),
    tiles,
  };
}

export function selectGoesSector(lat, lon) {
  const validCoords = Number.isFinite(lat) && Number.isFinite(lon);
  const safeLat = validCoords ? lat : 45.0;
  const safeLon = validCoords ? _wrapLon(lon) : -70.0;
  const isNorthAmerica = safeLat >= 12 && safeLat <= 72 && safeLon >= -170 && safeLon <= -50;
  const isWestHemisphere = safeLon < -105;
  const satellite = isWestHemisphere ? 'GOES18' : 'GOES19';
  const satShort = isWestHemisphere ? 'G18' : 'G19';
  const iemIrLayer = isWestHemisphere ? 'goes-west-ir-4km-900913' : 'goes-east-ir-4km-900913';

  let sector = 'ne';
  if (!isNorthAmerica) {
    sector = 'ne';
  } else if (safeLat >= 52 && safeLon < -125) {
    sector = 'ak';
  } else if (safeLat < 25 && safeLon < -150) {
    sector = 'hi';
  } else if (safeLat >= 50) {
    sector = 'can';
  } else if (safeLat >= 40 && safeLon >= -82) {
    sector = 'ne';
  } else if (safeLat >= 37 && safeLon >= -97 && safeLon < -82) {
    sector = 'umv';
  } else if (safeLat < 37 && safeLon >= -92) {
    sector = 'se';
  } else if (safeLat >= 40 && safeLon >= -114 && safeLon < -97) {
    sector = 'nr';
  } else if (safeLat < 40 && safeLon >= -106 && safeLon < -92) {
    sector = 'sp';
  } else if (safeLat >= 40 && safeLon < -114) {
    sector = 'pnw';
  } else if (safeLat < 40 && safeLon < -106) {
    sector = 'psw';
  }

  const sectorUpper = sector.toUpperCase();
  const base = `${RADAR_CONFIG.GOES_CDN_BASE}/${satellite}/ABI/SECTOR/${sector}`;

  return {
    isNorthAmerica,
    satellite,
    satShort,
    sector,
    sectorLabel: SECTOR_LABELS[sector] || sectorUpper,
    iemIrLayer,
    geoColorStaticUrl: `${base}/GEOCOLOR/600x600.jpg`,
    irStaticUrl: `${base}/13/600x600.jpg`,
    geoColorLoopUrl: `${base}/GEOCOLOR/${satellite}-${sectorUpper}-GEOCOLOR-600x600.gif`,
    irLoopUrl: `${base}/13/${satellite}-${sectorUpper}-13-600x600.gif`,
    viewerUrl: `https://www.star.nesdis.noaa.gov/GOES/sector.php?sat=${satShort}&sector=${sector}`,
  };
}

export function parseRainViewerPayload(raw) {
  const defaultHost = `https://${RADAR_CONFIG.RAINVIEWER_ALLOWED_HOSTS[0]}`;
  if (!raw || typeof raw !== 'object') {
    return { host: defaultHost, frames: [], generatedAt: null };
  }

  let safeHost = defaultHost;
  if (typeof raw.host === 'string' && raw.host.trim()) {
    try {
      const parsedHost = new URL(raw.host.trim());
      if (parsedHost.protocol === 'https:' && RADAR_CONFIG.RAINVIEWER_ALLOWED_HOSTS.includes(parsedHost.hostname)) {
        safeHost = parsedHost.origin;
      }
    } catch {
      safeHost = defaultHost;
    }
  }

  const past = Array.isArray(raw?.radar?.past) ? raw.radar.past : [];
  const frames = [];
  for (const item of past) {
    const epochSec = Number(item?.time);
    const path = typeof item?.path === 'string' ? item.path.trim() : '';
    if (!Number.isFinite(epochSec) || epochSec <= 0 || !path.startsWith('/')) continue;
    const t = new Date(epochSec * 1000);
    if (isNaN(t.getTime())) continue;
    frames.push({ epochSec, time: t, path });
  }
  frames.sort((a, b) => a.epochSec - b.epochSec);

  const genEpoch = Number(raw.generated);
  const generatedAt = Number.isFinite(genEpoch) && genEpoch > 0 ? new Date(genEpoch * 1000) : null;

  return { host: safeHost, frames, generatedAt };
}

export function buildBasemapTileUrl(x, y, z) {
  return `${RADAR_CONFIG.ESRI_DARK_BASE}/${z}/${y}/${x}`;
}

export function buildReferenceOverlayTileUrl(x, y, z) {
  return `${RADAR_CONFIG.ESRI_REFERENCE_OVERLAY}/${z}/${y}/${x}`;
}

export function buildRainViewerTileUrl(host, path, x, y, z) {
  return `${host}${path}/256/${z}/${x}/${y}/2/1_1.png`;
}

export function buildIemTileUrl(layer, x, y, z, cacheBucket = 0) {
  const suffix = cacheBucket ? `?t=${cacheBucket}` : '';
  return `${RADAR_CONFIG.IEM_TILE_BASE}/${layer}/${z}/${x}/${y}.png${suffix}`;
}

export function buildNexradFrames(now = new Date()) {
  const baseMs = Math.floor(now.getTime() / 300000) * 300000;
  return RADAR_CONFIG.NEXRAD_FRAME_OFFSETS.map((offsetMin) => {
    const layer = offsetMin === 0 ? 'nexrad-n0q-900913' : `nexrad-n0q-900913-m${String(offsetMin).padStart(2, '0')}m`;
    const time = new Date(baseMs - offsetMin * 60000);
    return {
      source: 'nexrad',
      offsetMin,
      layer,
      time,
      epochSec: Math.floor(time.getTime() / 1000),
    };
  });
}

export const SWMRadarModel = (() => {
  const state = {
    host: `https://${RADAR_CONFIG.RAINVIEWER_ALLOWED_HOSTS[0]}`,
    frames: [],
    latestFrame: null,
    generatedAt: null,
    lastFetch: null,
    isStale: true,
  };

  async function updateData() {
    try {
      const response = await fetchWithTimeout(API_ENDPOINTS.RAINVIEWER_MAPS);
      if (!response.ok) throw new Error(`RainViewer API status ${response.status}`);
      const raw = await response.json();
      const parsed = parseRainViewerPayload(raw);
      if (parsed.frames.length === 0) {
        state.isStale = true;
        return false;
      }
      state.host = parsed.host;
      state.frames = parsed.frames;
      state.latestFrame = parsed.frames[parsed.frames.length - 1];
      state.generatedAt = parsed.generatedAt;
      state.lastFetch = new Date();
      state.isStale = false;
      return true;
    } catch (error) {
      console.warn('SWM Radar Model: RainViewer fetch failed:', error);
      state.isStale = true;
      return false;
    }
  }

  return {
    updateData,
    getState: () => ({ ...state }),
  };
})();
