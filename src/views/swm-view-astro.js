import SunCalc from 'suncalc';
import { escapeHtml } from '../utils/sanitize.js';
import { formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

const ARC_WIDTH = 260;
const ARC_HEIGHT = 115;
const ARC_PAD_X = 14;
const ARC_HORIZON_Y = 78;
const ARC_SKY_H = 66;
const ARC_BELOW_H = 22;
const ARC_SAMPLES = 49;

function _altToY(altDeg) {
  if (altDeg >= 0) {
    return ARC_HORIZON_Y - (Math.min(90, altDeg) / 90) * ARC_SKY_H;
  }
  return ARC_HORIZON_Y + (Math.min(90, -altDeg) / 90) * ARC_BELOW_H;
}

function _getAltitudeDeg(body, dateObj, lat, lon) {
  const pos = body === 'moon' ? SunCalc.getMoonPosition(dateObj, lat, lon) : SunCalc.getPosition(dateObj, lat, lon);
  return (pos?.altitude || 0) * (180 / Math.PI);
}

function _findTransitMs(body, nowMs, halfWindowMs, lat, lon) {
  const stepMs = 30 * 60000;
  let bestMs = nowMs;
  let bestAlt = -Infinity;
  for (let t = nowMs - halfWindowMs; t <= nowMs + halfWindowMs; t += stepMs) {
    const alt = _getAltitudeDeg(body, new Date(t), lat, lon);
    if (alt > bestAlt) {
      bestAlt = alt;
      bestMs = t;
    }
  }
  return bestMs;
}

function _splitHorizonSegments(points) {
  const aboveSegments = [];
  const belowSegments = [];
  if (points.length < 2) return { aboveSegments, belowSegments };

  let curAbove = points[0].altDeg >= 0;
  let curSeg = [{ x: points[0].x, y: points[0].y }];

  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const p1Above = p1.altDeg >= 0;

    if (p1Above !== curAbove) {
      const denom = p1.altDeg - p0.altDeg;
      const frac = denom !== 0 ? (0 - p0.altDeg) / denom : 0.5;
      const xCross = p0.x + Math.max(0, Math.min(1, frac)) * (p1.x - p0.x);
      const crossPt = { x: xCross, y: ARC_HORIZON_Y };
      curSeg.push(crossPt);
      if (curSeg.length >= 2) {
        (curAbove ? aboveSegments : belowSegments).push(curSeg);
      }
      curAbove = p1Above;
      curSeg = [crossPt, { x: p1.x, y: p1.y }];
    } else {
      curSeg.push({ x: p1.x, y: p1.y });
    }
  }

  if (curSeg.length >= 2) {
    (curAbove ? aboveSegments : belowSegments).push(curSeg);
  }
  return { aboveSegments, belowSegments };
}

function _segmentsToPaths(aboveSegments, belowSegments) {
  const toLine = (seg) => seg.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const abovePath = aboveSegments.map(toLine).join(' ');
  const belowPath = belowSegments.map(toLine).join(' ');
  const aboveFillPath = aboveSegments
    .map(
      (seg) =>
        `M ${seg[0].x.toFixed(1)} ${ARC_HORIZON_Y.toFixed(1)} ` +
        seg.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
        ` L ${seg[seg.length - 1].x.toFixed(1)} ${ARC_HORIZON_Y.toFixed(1)} Z`
    )
    .join(' ');
  return { abovePath, aboveFillPath, belowPath };
}

export function buildCelestialArcGeometry(body, now = new Date(), userLocation = null) {
  const usableWidth = ARC_WIDTH - ARC_PAD_X * 2;
  const skyGuide30Y = _altToY(30);
  const skyGuide60Y = _altToY(60);
  const hasLoc = userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude);

  const points = [];
  let peakAltDeg = -90;
  let peakX = ARC_WIDTH / 2;
  let peakY = ARC_HORIZON_Y;
  let nowX = ARC_WIDTH / 2;
  let nowAltDeg = 0;

  if (hasLoc) {
    const lat = userLocation.latitude;
    const lon = userLocation.longitude;
    const nowMs = now.getTime();
    const halfWindowMs = (body === 'moon' ? 12.42 : 12) * 3600000;

    let centerMs;
    if (body === 'moon') {
      centerMs = _findTransitMs('moon', nowMs, halfWindowMs, lat, lon);
    } else {
      const solarNoon = SunCalc.getTimes(now, lat, lon)?.solarNoon;
      centerMs =
        solarNoon instanceof Date && !isNaN(solarNoon.getTime())
          ? solarNoon.getTime()
          : _findTransitMs('sun', nowMs, halfWindowMs, lat, lon);
      if (nowMs - centerMs > halfWindowMs) centerMs += 86400000;
      else if (centerMs - nowMs > halfWindowMs) centerMs -= 86400000;
    }

    const startMs = centerMs - halfWindowMs;
    const endMs = centerMs + halfWindowMs;

    for (let i = 0; i < ARC_SAMPLES; i++) {
      const frac = i / (ARC_SAMPLES - 1);
      const tMs = startMs + frac * (endMs - startMs);
      const altDeg = _getAltitudeDeg(body, new Date(tMs), lat, lon);
      const x = ARC_PAD_X + frac * usableWidth;
      const y = _altToY(altDeg);
      points.push({ x, y, altDeg });
      if (altDeg > peakAltDeg) {
        peakAltDeg = altDeg;
        peakX = x;
        peakY = y;
      }
    }

    nowAltDeg = _getAltitudeDeg(body, now, lat, lon);
    const nowFrac = Math.max(0, Math.min(1, (nowMs - startMs) / (endMs - startMs)));
    nowX = ARC_PAD_X + nowFrac * usableWidth;
  } else {
    for (let i = 0; i < ARC_SAMPLES; i++) {
      const frac = i / (ARC_SAMPLES - 1);
      const altDeg = -25 + 70 * Math.sin(frac * Math.PI);
      const x = ARC_PAD_X + frac * usableWidth;
      const y = _altToY(altDeg);
      points.push({ x, y, altDeg });
      if (altDeg > peakAltDeg) {
        peakAltDeg = altDeg;
        peakX = x;
        peakY = y;
      }
    }
    nowAltDeg = 15;
    nowX = ARC_WIDTH / 2;
  }

  const nowY = _altToY(nowAltDeg);
  const { aboveSegments, belowSegments } = _splitHorizonSegments(points);
  const { abovePath, aboveFillPath, belowPath } = _segmentsToPaths(aboveSegments, belowSegments);

  return {
    width: ARC_WIDTH,
    height: ARC_HEIGHT,
    horizonY: ARC_HORIZON_Y,
    padX: ARC_PAD_X,
    abovePath,
    aboveFillPath,
    belowPath,
    nowX,
    nowY,
    nowAltDeg,
    peakAltDeg,
    peakX,
    peakY,
    skyGuide30Y,
    skyGuide60Y,
  };
}

function _renderCelestialArcSVG({
  geom,
  gradId,
  accentHex,
  belowHex,
  isUp,
  horizonCenter,
  icon,
  altDeg,
  iconColor,
}) {
  const safeAlt = isNaN(altDeg) ? 'N/A' : altDeg.toFixed(1);
  const peakLabelY = Math.max(10, geom.peakY - 6);
  const showPeakLabel = geom.peakAltDeg > 2;
  const altLabelY = geom.nowY < 32 ? geom.nowY + 15 : Math.max(12, geom.nowY - 12);

  return `
    <svg class="celestial-arc-svg" viewBox="0 0 ${geom.width} ${geom.height}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${accentHex}" stop-opacity="0.22" />
          <stop offset="100%" stop-color="${accentHex}" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      <line x1="10" y1="${geom.skyGuide60Y.toFixed(1)}" x2="250" y2="${geom.skyGuide60Y.toFixed(1)}" stroke="#334155" stroke-width="0.6" stroke-dasharray="2,3" opacity="0.55" />
      <text x="252" y="${(geom.skyGuide60Y + 2).toFixed(1)}" text-anchor="start" fill="#64748b" font-size="6.5">60°</text>
      <line x1="10" y1="${geom.skyGuide30Y.toFixed(1)}" x2="250" y2="${geom.skyGuide30Y.toFixed(1)}" stroke="#334155" stroke-width="0.6" stroke-dasharray="2,3" opacity="0.55" />
      <text x="252" y="${(geom.skyGuide30Y + 2).toFixed(1)}" text-anchor="start" fill="#64748b" font-size="6.5">30°</text>
      ${geom.belowPath ? `<path d="${geom.belowPath}" fill="none" stroke="${belowHex}" stroke-width="1.3" stroke-dasharray="3,3" opacity="0.5" />` : ''}
      ${geom.aboveFillPath ? `<path d="${geom.aboveFillPath}" fill="url(#${gradId})" stroke="none" />` : ''}
      ${geom.abovePath ? `<path d="${geom.abovePath}" class="celestial-arc-path" stroke="${accentHex}" stroke-opacity="${isUp ? 1 : 0.7}" />` : ''}
      ${showPeakLabel ? `<text x="${geom.peakX.toFixed(1)}" y="${peakLabelY.toFixed(1)}" text-anchor="middle" fill="#94a3b8" font-size="7" font-family="monospace">Peak ${Math.round(geom.peakAltDeg)}°</text>` : ''}
      <line x1="10" y1="${geom.horizonY}" x2="250" y2="${geom.horizonY}" class="celestial-arc-horizon" />
      <text x="14" y="111" text-anchor="start" fill="#6b7280" font-size="8">E</text>
      <text x="130" y="111" text-anchor="middle" fill="#6b7280" font-size="8">${horizonCenter}</text>
      <text x="246" y="111" text-anchor="end" fill="#6b7280" font-size="8">W</text>
      <circle cx="${geom.nowX.toFixed(1)}" cy="${geom.nowY.toFixed(1)}" r="10" fill="${accentHex}" opacity="${isUp ? 0.16 : 0.08}" />
      <text x="${geom.nowX.toFixed(1)}" y="${geom.nowY.toFixed(1)}" class="celestial-icon" opacity="${isUp ? 1 : 0.65}" style="font-size:15px; fill:${iconColor};">${icon}</text>
      <text x="${geom.nowX.toFixed(1)}" y="${altLabelY.toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="8" font-family="monospace" font-weight="bold">${escapeHtml(safeAlt)}°</text>
    </svg>
  `;
}

export const SWMViewAstro = {
  renderSunCard(data, status = 'live', simTime = null, { isSimulationMode = false, timezone = 'UTC', userLocation = null } = {}) {
    const container = document.getElementById('sun-container');
    if (!container) return;

    const celestial = data.celestial || {};
    const times = celestial.times || {};
    const { sunrise, sunset, dawn, dusk } = times;

    let durText = 'N/A';
    if (sunset && sunrise) {
      const diff = sunset - sunrise;
      if (diff > 0) {
        durText = `${Math.floor(diff / 3600000)}h ${Math.floor((diff % 3600000) / 60000)}m`;
      }
    }

    const now = simTime || new Date();
    const geom = buildCelestialArcGeometry('sun', now, userLocation);
    const altDeg = Number.isFinite(celestial.sunAltitude) ? celestial.sunAltitude : geom.nowAltDeg;
    const isUp = altDeg > -0.1;

    const riseText = sunrise ? formatTimeForZone(sunrise, timezone) : 'N/A';
    const setText = sunset ? formatTimeForZone(sunset, timezone) : 'N/A';
    const dawnText = dawn ? `Dawn: ${formatTimeForZone(dawn, timezone)}` : '';
    const duskText = dusk ? `Dusk: ${formatTimeForZone(dusk, timezone)}` : '';

    const horizonCenter = !userLocation || userLocation.latitude >= 0 ? 'S' : 'N';
    const containerEl = container.querySelector('.metric-card');
    if (containerEl) SWMViewUtils.resetCardState(containerEl);
    const cardClass = isSimulationMode ? 'card-test' : status === 'fallback' ? 'card-fallback' : `card-${status}`;

    const arcSVG = _renderCelestialArcSVG({
      geom,
      gradId: 'sunArcFill',
      accentHex: '#facc15',
      belowHex: '#3b82f6',
      isUp,
      horizonCenter,
      icon: '☀️',
      altDeg,
      iconColor: isUp ? '#facc15' : '#60a5fa',
    });

    container.innerHTML = `
      <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg h-full flex flex-col justify-start min-h-card">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-200">☀️ Sun Data (Aurora Viewing)</h3>
        </div>
        <div class="flex-grow flex flex-col justify-center items-center">
          <div class="celestial-arc-container">${arcSVG}</div>
          <div class="celestial-grid pt-2">
            <div class="text-center">
              <p class="celestial-grid-label">Sunrise</p>
              <p class="celestial-grid-value">${escapeHtml(riseText)}</p>
              <div class="celestial-grid-sub-value whitespace-nowrap text-slate-300">${escapeHtml(dawnText)}</div>
            </div>
            <div class="text-center">
              <p class="celestial-grid-label">Total Daylight</p>
              <p class="celestial-grid-value">${escapeHtml(durText)}</p>
            </div>
            <div class="text-center">
              <p class="celestial-grid-label">Sunset</p>
              <p class="celestial-grid-value">${escapeHtml(setText)}</p>
              <div class="celestial-grid-sub-value whitespace-nowrap text-slate-300">${escapeHtml(duskText)}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  renderMoonCard(data, status = 'live', simTime = null, { isSimulationMode = false, timezone = 'UTC', userLocation = null } = {}) {
    const container = document.getElementById('moon-container');
    if (!container) return;

    const celestial = data.celestial || {};
    const times = celestial.times || {};
    const { moonrise, moonset } = times;
    const now = simTime || new Date();
    const geom = buildCelestialArcGeometry('moon', now, userLocation);
    const altDeg = Number.isFinite(celestial.moonAltitude) ? celestial.moonAltitude : geom.nowAltDeg;
    const isUp = altDeg > -0.1;

    const riseText = moonrise ? formatTimeForZone(moonrise, timezone) : 'N/A';
    const setText = moonset ? formatTimeForZone(moonset, timezone) : 'N/A';
    const phaseText = celestial.moonPhaseName || 'Calculating...';
    const icon = celestial.moonPhaseIcon || '🌑';
    const illum = ((celestial.moonIllumination || 0) * 100).toFixed(0);

    const horizonCenter = !userLocation || userLocation.latitude >= 0 ? 'S' : 'N';
    const containerEl = container.querySelector('.metric-card');
    if (containerEl) SWMViewUtils.resetCardState(containerEl);
    const cardClass = isSimulationMode ? 'card-test' : status === 'fallback' ? 'card-fallback' : `card-${status}`;

    const arcSVG = _renderCelestialArcSVG({
      geom,
      gradId: 'moonArcFill',
      accentHex: '#cbd5e1',
      belowHex: '#475569',
      isUp,
      horizonCenter,
      icon,
      altDeg,
      iconColor: '#e5e7eb',
    });

    container.innerHTML = `
      <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg h-full flex flex-col justify-start min-h-card">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-200">🌘 Moon Data (Interference)</h3>
        </div>
        <div class="flex-grow flex flex-col justify-center items-center">
          <div class="celestial-arc-container">${arcSVG}</div>
          <div class="celestial-grid pt-2">
            <div class="text-center">
              <p class="celestial-grid-label">Moonrise</p>
              <p class="celestial-grid-value">${escapeHtml(riseText)}</p>
              <div class="celestial-grid-sub-value invisible-placeholder">Dawn</div>
            </div>
            <div class="text-center">
              <p class="celestial-grid-label">Phase</p>
              <p class="celestial-grid-value"><span class="moon-phase-name">${escapeHtml(phaseText)}</span></p>
              <div class="celestial-grid-sub-value text-slate-300"><span class="moon-phase-illum">${escapeHtml(illum)}% Illum.</span></div>
            </div>
            <div class="text-center">
              <p class="celestial-grid-label">Moonset</p>
              <p class="celestial-grid-value">${escapeHtml(setText)}</p>
              <div class="celestial-grid-sub-value invisible-placeholder">Dusk</div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
};
