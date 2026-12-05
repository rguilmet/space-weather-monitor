import { escapeHtml } from '../utils/sanitize.js';
import { formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

function getArcPosition(now, rise, set, pos) {
  if (!pos) return { svgX: 50, svgY: 50, arcRadius: 48 };
  const ARC_RADIUS = 48;
  const ARC_CENTER = 50;

  if (!(rise instanceof Date) || isNaN(rise.getTime()) || !(set instanceof Date) || isNaN(set.getTime())) {
    const y = pos.altitude > 0 ? ARC_CENTER - ARC_RADIUS : 55;
    return { svgX: ARC_CENTER, svgY: y, arcRadius: ARC_RADIUS };
  }

  let tRise = rise.getTime();
  let tSet = set.getTime();
  const tNow = now.getTime();
  if (tSet < tRise) tSet += 86400000;
  if (pos.altitude > 0 && tNow < tRise) {
    tRise -= 86400000;
    tSet -= 86400000;
  }

  const duration = tSet - tRise;
  let prog = duration > 0 ? (tNow - tRise) / duration : 0;
  prog = Math.max(0.0, Math.min(1.0, prog));

  const angleRad = Math.PI * (1 - prog);
  return {
    svgX: ARC_CENTER + ARC_RADIUS * Math.cos(angleRad),
    svgY: ARC_CENTER - ARC_RADIUS * Math.sin(angleRad),
    arcRadius: ARC_RADIUS,
  };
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
    const pos = { altitude: celestial.sunAltitude || 0 };
    const { svgX, svgY, arcRadius } = getArcPosition(now, sunrise, sunset, pos);
    const isUp = pos.altitude > -0.1;
    const pathColor = isUp ? '#facc15' : '#3b82f6';
    const iconColor = isUp ? '#facc15' : '#60a5fa';

    const riseText = sunrise ? formatTimeForZone(sunrise, timezone) : 'N/A';
    const setText = sunset ? formatTimeForZone(sunset, timezone) : 'N/A';
    const dawnText = dawn ? `Dawn: ${formatTimeForZone(dawn, timezone)}` : '';
    const duskText = dusk ? `Dusk: ${formatTimeForZone(dusk, timezone)}` : '';

    const startX = 50 - arcRadius;
    const endX = 50 + arcRadius;
    const arcPath = `M ${startX} 50 A ${arcRadius} ${arcRadius} 0 0 1 ${endX} 50`;
    const safeAlt = isNaN(pos.altitude) ? 'N/A' : pos.altitude.toFixed(1);

    const horizonCenter = !userLocation || userLocation.latitude >= 0 ? 'S' : 'N';
    const containerEl = container.querySelector('.metric-card');
    if (containerEl) SWMViewUtils.resetCardState(containerEl);
    const cardClass = isSimulationMode ? 'card-test' : status === 'fallback' ? 'card-fallback' : `card-${status}`;

    container.innerHTML = `
      <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg h-full flex flex-col justify-start min-h-card">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-200">☀️ Sun Data (Aurora Viewing)</h3>
        </div>
        <div class="flex-grow flex flex-col justify-center items-center">
          <div class="celestial-arc-container">
            <svg class="celestial-arc-svg" viewBox="0 -10 100 60" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
              <path d="${arcPath}" class="celestial-arc-path" stroke="${pathColor}" stroke-opacity="${isUp ? 1 : 0.5}"/>
              <line x1="0" y1="50" x2="100" y2="50" class="celestial-arc-horizon"/>
              <text x="${startX}" y="54" text-anchor="start" fill="#6b7280" font-size="6">E</text>
              <text x="50" y="54" text-anchor="middle" fill="#6b7280" font-size="6">${horizonCenter}</text>
              <text x="${endX}" y="54" text-anchor="end" fill="#6b7280" font-size="6">W</text>
              <text x="${svgX}" y="${svgY}" class="celestial-icon" opacity="${isUp ? 1 : 0.6}" style="font-size:16px; fill:${iconColor};">☀️</text>
              <text x="${svgX}" y="${svgY + 14}" text-anchor="middle" fill="#9ca3af" font-size="8">${escapeHtml(safeAlt)}°</text>
            </svg>
          </div>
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
    const pos = { altitude: celestial.moonAltitude || 0 };
    const { svgX, svgY } = getArcPosition(now, moonrise, moonset, pos);

    const isUp = pos.altitude > -0.1;
    const pathColor = isUp ? '#9ca3af' : '#3b82f6';
    const riseText = moonrise ? formatTimeForZone(moonrise, timezone) : 'N/A';
    const setText = moonset ? formatTimeForZone(moonset, timezone) : 'N/A';
    const phaseText = celestial.moonPhaseName || 'Calculating...';
    const icon = celestial.moonPhaseIcon || '🌑';
    const illum = ((celestial.moonIllumination || 0) * 100).toFixed(0);

    const arcPath = 'M 2 50 A 48 48 0 0 1 98 50';
    const safeAlt = isNaN(pos.altitude) ? 'N/A' : pos.altitude.toFixed(1);

    const horizonCenter = !userLocation || userLocation.latitude >= 0 ? 'S' : 'N';
    const containerEl = container.querySelector('.metric-card');
    if (containerEl) SWMViewUtils.resetCardState(containerEl);
    const cardClass = isSimulationMode ? 'card-test' : status === 'fallback' ? 'card-fallback' : `card-${status}`;

    container.innerHTML = `
      <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg h-full flex flex-col justify-start min-h-card">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-200">🌘 Moon Data (Interference)</h3>
        </div>
        <div class="flex-grow flex flex-col justify-center items-center">
          <div class="celestial-arc-container">
            <svg class="celestial-arc-svg" viewBox="0 -10 100 60" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">
              <path d="${arcPath}" class="celestial-arc-path" stroke="${pathColor}" stroke-opacity="${isUp ? 1 : 0.5}"/>
              <line x1="0" y1="50" x2="100" y2="50" class="celestial-arc-horizon"/>
              <text x="2" y="54" text-anchor="start" fill="#6b7280" font-size="6">E</text>
              <text x="50" y="54" text-anchor="middle" fill="#6b7280" font-size="6">${horizonCenter}</text>
              <text x="98" y="54" text-anchor="end" fill="#6b7280" font-size="6">W</text>
              <text x="${svgX}" y="${svgY}" class="celestial-icon" opacity="${isUp ? 1 : 0.6}" style="font-size:16px; fill:#e5e7eb;">${icon}</text>
              <text x="${svgX}" y="${svgY + 14}" text-anchor="middle" fill="#9ca3af" font-size="8">${escapeHtml(safeAlt)}°</text>
            </svg>
          </div>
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
