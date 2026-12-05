import SunCalc from 'suncalc';
import { escapeHtml } from '../utils/sanitize.js';
import { formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

const ARC_WIDTH = 420;
const ARC_HEIGHT = 155;
const ARC_PAD_X = 20;
const ARC_HORIZON_Y = 112;
const ARC_SKY_H = 92;
const ARC_BELOW_H = 26;
const ARC_SAMPLES = 49;

function _altToY(altDeg, maxScaleDeg = 90) {
  if (altDeg >= 0) {
    return ARC_HORIZON_Y - (Math.min(maxScaleDeg, altDeg) / maxScaleDeg) * ARC_SKY_H;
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
  const hasLoc = userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude);

  const rawSamples = [];
  let peakAltDeg = -90;
  let peakX = ARC_WIDTH / 2;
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
      rawSamples.push({ x, altDeg });
      if (altDeg > peakAltDeg) {
        peakAltDeg = altDeg;
        peakX = x;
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
      rawSamples.push({ x, altDeg });
      if (altDeg > peakAltDeg) {
        peakAltDeg = altDeg;
        peakX = x;
      }
    }
    nowAltDeg = 15;
    nowX = ARC_WIDTH / 2;
  }

  // Dynamically scale vertical sky axis so low winter arcs fill available card height cleanly
  const maxScaleDeg = Math.min(90, Math.max(45, Math.ceil((Math.max(0, peakAltDeg) + 12) / 15) * 15));
  const points = rawSamples.map((pt) => ({ x: pt.x, y: _altToY(pt.altDeg, maxScaleDeg), altDeg: pt.altDeg }));
  const peakY = _altToY(peakAltDeg, maxScaleDeg);
  const nowY = _altToY(nowAltDeg, maxScaleDeg);

  const guideDegs = maxScaleDeg <= 45 ? [15, 30] : [30, 60];
  const guides = guideDegs
    .filter((deg) => deg < maxScaleDeg)
    .map((deg) => ({ deg, y: _altToY(deg, maxScaleDeg) }));

  const { aboveSegments, belowSegments } = _splitHorizonSegments(points);
  const { abovePath, aboveFillPath, belowPath } = _segmentsToPaths(aboveSegments, belowSegments);

  return {
    width: ARC_WIDTH,
    height: ARC_HEIGHT,
    horizonY: ARC_HORIZON_Y,
    padX: ARC_PAD_X,
    maxScaleDeg,
    guides,
    abovePath,
    aboveFillPath,
    belowPath,
    nowX,
    nowY,
    nowAltDeg,
    peakAltDeg,
    peakX,
    peakY,
  };
}

export function computeMoonFreeDarkWindow(now = new Date(), userLocation = null) {
  if (!userLocation || !Number.isFinite(userLocation.latitude) || !Number.isFinite(userLocation.longitude)) {
    return { hasAstronomicalNight: false, totalDarkMins: 0, moonFreeMins: 0, windowStart: null, windowEnd: null, status: 'NO_TRUE_DARK' };
  }
  const lat = userLocation.latitude;
  const lon = userLocation.longitude;
  const nowMs = now.getTime();
  const sunNowAlt = _getAltitudeDeg('sun', now, lat, lon);
  const solarNoon = SunCalc.getTimes(now, lat, lon)?.solarNoon;
  let noonMs = solarNoon instanceof Date && !isNaN(solarNoon.getTime()) ? solarNoon.getTime() : _findTransitMs('sun', nowMs, 12 * 3600000, lat, lon);

  if (sunNowAlt < 0) {
    if (noonMs > nowMs) noonMs -= 86400000;
  } else {
    if (nowMs - noonMs > 12 * 3600000) noonMs += 86400000;
    else if (noonMs - nowMs > 12 * 3600000) noonMs -= 86400000;
  }

  const stepMs = 15 * 60000;
  let totalDarkMins = 0;
  let moonFreeMins = 0;
  let bestLen = 0;
  let bestStart = null;
  let bestEnd = null;
  let curLen = 0;
  let curStart = null;

  for (let i = 0; i <= 96; i++) {
    const tMs = noonMs + i * stepMs;
    const dt = new Date(tMs);
    const sunAlt = _getAltitudeDeg('sun', dt, lat, lon);
    const moonAlt = _getAltitudeDeg('moon', dt, lat, lon);
    if (sunAlt < -18) {
      totalDarkMins += 15;
      if (moonAlt < 0) {
        moonFreeMins += 15;
        if (curStart === null) curStart = tMs;
        curLen += 15;
        if (curLen > bestLen) {
          bestLen = curLen;
          bestStart = curStart;
          bestEnd = tMs + stepMs;
        }
        continue;
      }
    }
    curLen = 0;
    curStart = null;
  }

  const hasAstronomicalNight = totalDarkMins > 0;
  let status = 'PARTIAL_WINDOW';
  if (!hasAstronomicalNight) status = 'NO_TRUE_DARK';
  else if (moonFreeMins === 0) status = 'MOON_UP_ALL_NIGHT';
  else if (moonFreeMins >= totalDarkMins - 15) status = 'ALL_NIGHT_DARK';

  return {
    hasAstronomicalNight,
    totalDarkMins,
    moonFreeMins,
    windowStart: bestStart ? new Date(bestStart) : null,
    windowEnd: bestEnd ? new Date(bestEnd) : null,
    status,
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
  showAstroNightZone = false,
}) {
  const safeAlt = isNaN(altDeg) ? 'N/A' : altDeg.toFixed(1);
  const altLabelY = geom.nowY < 32 ? geom.nowY + 18 : Math.max(14, geom.nowY - 14);
  const guidesHtml = geom.guides
    .map(
      (g) => `
      <line x1="16" y1="${g.y.toFixed(1)}" x2="404" y2="${g.y.toFixed(1)}" stroke="#334155" stroke-width="0.7" stroke-dasharray="2,4" opacity="0.6" />
      <text x="407" y="${(g.y + 2.5).toFixed(1)}" text-anchor="start" fill="#64748b" font-size="8" font-family="monospace">${g.deg}°</text>`
    )
    .join('');

  let nightZoneHtml = '';
  if (showAstroNightZone) {
    const yDark = _altToY(-18, geom.maxScaleDeg);
    const zoneH = Math.max(0, ARC_HORIZON_Y + ARC_BELOW_H - yDark);
    nightZoneHtml = `
      <rect class="astro-night-zone" x="16" y="${yDark.toFixed(1)}" width="388" height="${zoneH.toFixed(1)}" fill="#1e1b4b" opacity="0.38" />
      <line x1="16" y1="${yDark.toFixed(1)}" x2="404" y2="${yDark.toFixed(1)}" stroke="#4f46e5" stroke-width="0.7" stroke-dasharray="2,3" opacity="0.7" />
      <text x="407" y="${(yDark + 2.5).toFixed(1)}" text-anchor="start" fill="#818cf8" font-size="7.5" font-family="monospace">-18°</text>
    `;
  }

  return `
    <svg class="celestial-arc-svg" viewBox="0 0 ${geom.width} ${geom.height}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${accentHex}" stop-opacity="0.24" />
          <stop offset="100%" stop-color="${accentHex}" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      ${nightZoneHtml}
      ${guidesHtml}
      ${geom.belowPath ? `<path d="${geom.belowPath}" fill="none" stroke="${belowHex}" stroke-width="1.4" stroke-dasharray="3,4" opacity="0.55" />` : ''}
      ${geom.aboveFillPath ? `<path d="${geom.aboveFillPath}" fill="url(#${gradId})" stroke="none" />` : ''}
      ${geom.abovePath ? `<path d="${geom.abovePath}" class="celestial-arc-path" stroke="${accentHex}" stroke-opacity="${isUp ? 1 : 0.7}" />` : ''}
      <line x1="16" y1="${geom.horizonY}" x2="404" y2="${geom.horizonY}" class="celestial-arc-horizon" />
      <text x="20" y="150" text-anchor="start" fill="#6b7280" font-size="9.5" font-family="monospace">E</text>
      <text x="210" y="150" text-anchor="middle" fill="#6b7280" font-size="9.5" font-family="monospace">${horizonCenter}</text>
      <text x="400" y="150" text-anchor="end" fill="#6b7280" font-size="9.5" font-family="monospace">W</text>
      <circle cx="${geom.nowX.toFixed(1)}" cy="${geom.nowY.toFixed(1)}" r="12" fill="${accentHex}" opacity="${isUp ? 0.16 : 0.08}" />
      <text x="${geom.nowX.toFixed(1)}" y="${geom.nowY.toFixed(1)}" class="celestial-icon" opacity="${isUp ? 1 : 0.65}" style="font-size:18px; fill:${iconColor};">${icon}</text>
      <text x="${geom.nowX.toFixed(1)}" y="${altLabelY.toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="10" font-family="monospace" font-weight="bold">${escapeHtml(safeAlt)}°</text>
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
    const now = simTime || new Date();
    const hasLoc = userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude);
    const solarNoon =
      times.solarNoon || (hasLoc ? SunCalc.getTimes(now, userLocation.latitude, userLocation.longitude)?.solarNoon : null);

    let durText = 'N/A';
    if (sunset && sunrise) {
      const diff = sunset - sunrise;
      if (diff > 0) {
        durText = `${Math.floor(diff / 3600000)}h ${Math.floor((diff % 3600000) / 60000)}m`;
      }
    }

    const geom = buildCelestialArcGeometry('sun', now, userLocation);
    const altDeg = Number.isFinite(celestial.sunAltitude) ? celestial.sunAltitude : geom.nowAltDeg;
    const isUp = altDeg > -0.1;

    const riseText = sunrise ? formatTimeForZone(sunrise, timezone) : 'N/A';
    const setText = sunset ? formatTimeForZone(sunset, timezone) : 'N/A';
    const noonText = solarNoon instanceof Date && !isNaN(solarNoon.getTime()) ? `Noon: ${formatTimeForZone(solarNoon, timezone)}` : '';
    const dawnText = dawn ? `Dawn: ${formatTimeForZone(dawn, timezone)}` : '';
    const duskText = dusk ? `Dusk: ${formatTimeForZone(dusk, timezone)}` : '';
    const peakBadge =
      geom.peakAltDeg > 0
        ? `<span class="text-[11px] font-mono px-2 py-0.5 rounded bg-gray-800/80 border border-gray-700 text-yellow-300">Peak ${Math.round(geom.peakAltDeg)}°</span>`
        : '';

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
      showAstroNightZone: true,
    });

    container.innerHTML = `
      <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg h-full flex flex-col justify-start min-h-card">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2 gap-2">
          <h3 class="text-xl font-semibold text-gray-200">☀️ Sun Data (Aurora Viewing)</h3>
          ${peakBadge}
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
              <div class="celestial-grid-sub-value whitespace-nowrap text-slate-300">${escapeHtml(noonText)}</div>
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
    const peakBadge =
      geom.peakAltDeg > 0
        ? `<span class="text-[11px] font-mono px-2 py-0.5 rounded bg-gray-800/80 border border-gray-700 text-slate-300">Peak ${Math.round(geom.peakAltDeg)}°</span>`
        : '';

    const moonFree = computeMoonFreeDarkWindow(now, userLocation);
    const fmtDur = (mins) => `${Math.floor(mins / 60)}h ${mins % 60}m`;
    let moonFreeSummary = 'No True Dark (-18°)';
    let moonFreeClass = 'text-slate-400 border-gray-700 bg-gray-900/60';
    if (moonFree.status === 'ALL_NIGHT_DARK') {
      moonFreeSummary = `All-Night Dark (${fmtDur(moonFree.moonFreeMins)})`;
      moonFreeClass = 'text-emerald-300 border-emerald-800/70 bg-emerald-950/30';
    } else if (moonFree.status === 'MOON_UP_ALL_NIGHT') {
      moonFreeSummary = 'Moon Up All Night';
      moonFreeClass = 'text-amber-300 border-amber-800/70 bg-amber-950/30';
    } else if (moonFree.status === 'PARTIAL_WINDOW' && moonFree.windowStart && moonFree.windowEnd) {
      moonFreeSummary = `${formatTimeForZone(moonFree.windowStart, timezone)} → ${formatTimeForZone(moonFree.windowEnd, timezone)} (${fmtDur(moonFree.moonFreeMins)})`;
      moonFreeClass = 'text-blue-300 border-blue-800/70 bg-blue-950/30';
    }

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
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2 gap-2">
          <h3 class="text-xl font-semibold text-gray-200">🌘 Moon Data (Interference)</h3>
          ${peakBadge}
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
          <div class="mt-2 w-full px-4">
            <div class="text-[11px] font-mono text-center py-1 px-2 rounded border ${moonFreeClass}">
              Moon-Free Dark: <span class="font-bold">${escapeHtml(moonFreeSummary)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  },
};
