import { CME_CONFIG, KPI_COLOR_MAP } from '../config/swm-config.js';
import { escapeHtml, safeExternalUrl } from '../utils/sanitize.js';
import {
  clearDynamicLayers,
  clearShockwaves,
  drawBowshock,
  drawGhostThreats,
  drawMagnetotail,
  drawRadarGuides,
  drawShockwave,
  drawTransitShell,
  drawWedge,
  generateStars,
  raiseSunElements,
  rgbToRgba,
  updateShadows,
} from './cme-radar-svg.js';
import { SWMViewUtils } from './swm-view-utils.js';

function _getGeo() {
  return CME_CONFIG.CONSTANTS.RADAR_GEOMETRY;
}

export function computeCmeRadarState(record, nowDate = new Date()) {
  if (!record || !record.startTime) return null;
  const nowMs = nowDate.getTime();
  const startMs = new Date(record.startTime).getTime();
  const arrivalMs = record.arrivalTime ? new Date(record.arrivalTime).getTime() : NaN;
  const completionMs = record.completionTime
    ? new Date(record.completionTime).getTime()
    : Number.isFinite(arrivalMs)
      ? arrivalMs + 18 * 3600000
      : startMs + 96 * 3600000;

  const type = String(record.impactType || 'MISS').toUpperCase();
  const isHit = type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT');

  if (!Number.isFinite(arrivalMs) || !Number.isFinite(startMs)) {
    return {
      phase: 'PASSED',
      startMs,
      arrivalMs,
      completionMs,
      transitDurationMs: 0,
      transitProgress: 0,
      isHit,
      showShell: false,
      showShockwave: false,
      uncertaintyHalfFrac: 0.08,
      statusLabel: 'NO TRANSIT MODEL',
      badgeClass: 'text-slate-300 border-slate-700 bg-slate-900/70',
    };
  }

  const transitDurationMs = Math.max(3600000, arrivalMs - startMs);
  const transitProgress = (nowMs - startMs) / transitDurationMs;
  const uncertaintyHalfFrac = Math.min(0.18, (6 * 3600000) / transitDurationMs);

  let phase;
  let statusLabel;
  let badgeClass;

  if (nowMs < startMs) {
    phase = 'PRE_ERUPTION';
    const hPre = Math.max(1, Math.round((startMs - nowMs) / 3600000));
    statusLabel = `PRE-ERUPTION (T-${hPre}h)`;
    badgeClass = 'text-slate-300 border-slate-600 bg-slate-900/80';
  } else if (nowMs < arrivalMs) {
    phase = 'IN_TRANSIT';
    const hrsLeft = ((arrivalMs - nowMs) / 3600000).toFixed(1);
    statusLabel = `IN TRANSIT (T-${hrsLeft}h)`;
    badgeClass = isHit
      ? 'text-amber-300 border-amber-600/80 bg-amber-950/70'
      : 'text-cyan-300 border-cyan-700/80 bg-cyan-950/60';
  } else if (nowMs <= completionMs) {
    if (isHit) {
      phase = 'IMPACTING';
      statusLabel = 'IMPACTING NOW';
      badgeClass = 'text-red-300 border-red-500 bg-red-950/80';
    } else {
      phase = 'PASSING';
      statusLabel = 'PASSING 1 AU (MISS)';
      badgeClass = 'text-slate-300 border-slate-600 bg-slate-900/80';
    }
  } else {
    phase = 'PASSED';
    const agoHrs = (nowMs - completionMs) / 3600000;
    const agoTxt = agoHrs >= 48 ? `${Math.round(agoHrs / 24)}d AGO` : `${Math.round(agoHrs)}h AGO`;
    statusLabel = `PAST EVENT (${agoTxt})`;
    badgeClass = 'text-slate-400 border-slate-700 bg-slate-950/85';
  }

  const showShell =
    phase === 'IN_TRANSIT' ||
    phase === 'IMPACTING' ||
    phase === 'PASSING' ||
    (nowMs > completionMs && nowMs <= completionMs + 6 * 3600000);
  const showShockwave = phase === 'IMPACTING';

  return {
    phase,
    startMs,
    arrivalMs,
    completionMs,
    transitDurationMs,
    transitProgress,
    isHit,
    showShell,
    showShockwave,
    uncertaintyHalfFrac,
    statusLabel,
    badgeClass,
  };
}

function _getImpactVerdictStyle(impactType) {
  const type = String(impactType || 'MISS').toUpperCase();
  if (type.includes('DIRECT')) return { hex: '#ef4444', textClass: 'text-red-400 font-bold' };
  if (type.includes('GLANCING')) return { hex: '#f97316', textClass: 'text-orange-400 font-bold' };
  if (type.includes('HIT')) return { hex: '#facc15', textClass: 'text-yellow-300 font-bold' };
  return { hex: '#60a5fa', textClass: 'text-sky-300 font-semibold' };
}

function _renderRadarHud(record, radarState) {
  const hudEl = document.getElementById('cme-radar-hud');
  const geoEl = document.getElementById('cme-radar-geo');
  if (!record || !radarState) {
    if (hudEl) hudEl.innerHTML = '';
    if (geoEl) geoEl.innerHTML = '';
    return;
  }

  const speedTxt = Number.isFinite(record.speed) ? `${Math.round(record.speed)} km/s` : '-- km/s';
  const typeTxt = record.impactType || 'MISS';
  const verdict = _getImpactVerdictStyle(typeTxt);
  if (hudEl) {
    hudEl.innerHTML = `
      <span class="px-2 py-0.5 rounded border text-[9px] font-mono font-bold tracking-wider ${radarState.badgeClass}">${escapeHtml(radarState.statusLabel)}</span>
      <span class="text-[10px] font-mono text-gray-200">${escapeHtml(speedTxt)} &bull; <span class="${verdict.textClass}">${escapeHtml(typeTxt)}</span></span>
    `;
  }

  if (geoEl) {
    const geo = record.geometry;
    geoEl.innerHTML = geo
      ? `<span class="text-gray-200">Lon ${escapeHtml(Math.round(geo.longitude))}° &bull; Lat ${escapeHtml(Math.round(geo.latitude))}°</span><span class="text-gray-300">Half-Angle ±${escapeHtml(Math.round(geo.halfAngle))}°</span>`
      : '<span class="text-gray-400">No Cone Geometry</span>';
  }
}

function _renderTargetBullseye(record, radarState, _colorStr) {
  const box = document.getElementById('cme-target-bullseye');
  if (!box) return;
  if (!record || !record.geometry) {
    box.innerHTML = '';
    return;
  }

  const geo = record.geometry;
  const verdict = _getImpactVerdictStyle(record.impactType);
  const scale = 56 / 60;
  // View looking from Sun toward Earth: +Lon (west limb) -> right, +Lat (north) -> up
  const cx = Math.max(-56, Math.min(56, (Number(geo.longitude) || 0) * scale));
  const cy = Math.max(-56, Math.min(56, -(Number(geo.latitude) || 0) * scale));
  const r = Math.max(5, Math.min(56, (Number(geo.halfAngle) || 20) * scale));
  const fillAlpha = radarState?.phase === 'IMPACTING' ? 0.36 : radarState?.phase === 'PASSED' ? 0.14 : 0.26;
  const vectorDash = radarState?.isHit ? '' : 'stroke-dasharray="2.5,2.5"';
  const vectorOp = radarState?.isHit ? '0.85' : '0.65';

  box.innerHTML = `
    <div class="cme-bullseye-medallion relative w-[116px] h-[116px] rounded-full bg-[#090d16] border border-slate-600/85 shadow-2xl ring-2 ring-[#0d1117] flex items-center justify-center" title="Sun → Earth Hit Cone">
      <span class="sr-only">Sun → Earth Hit Cone</span>
      <svg width="110" height="110" viewBox="-74 -74 148 148" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="cmeBullseyeClip"><circle cx="0" cy="0" r="56" /></clipPath>
        </defs>
        <circle cx="0" cy="0" r="56" fill="#090d16" stroke="#475569" stroke-width="1.1" />
        <circle cx="0" cy="0" r="28" fill="none" stroke="#3b4d68" stroke-width="0.9" stroke-dasharray="2,2" />
        <circle cx="0" cy="0" r="9.3" fill="none" stroke="#1e3a5f" stroke-width="0.8" />
        <line x1="-56" y1="0" x2="56" y2="0" stroke="#3b4d68" stroke-width="0.9" />
        <line x1="0" y1="-56" x2="0" y2="56" stroke="#3b4d68" stroke-width="0.9" />
        <text x="0" y="-61" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="bold" font-family="monospace">N</text>
        <text x="0" y="69" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="bold" font-family="monospace">S</text>
        <text x="-64" y="3.5" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="bold" font-family="monospace">E</text>
        <text x="64" y="3.5" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="bold" font-family="monospace">W</text>
        <text x="20" y="-21" text-anchor="middle" fill="#94a3b8" font-size="7.5" font-family="monospace">30°</text>
        <text x="39" y="-42" text-anchor="middle" fill="#94a3b8" font-size="7.5" font-family="monospace">60°</text>
        <g clip-path="url(#cmeBullseyeClip)">
          <line class="bullseye-vector" x1="0" y1="0" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${verdict.hex}" stroke-width="1.2" ${vectorDash} opacity="${vectorOp}" />
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${rgbToRgba(verdict.hex, fillAlpha)}" stroke="${verdict.hex}" stroke-width="1.6" />
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="1.8" fill="${verdict.hex}" />
        </g>
        <circle cx="0" cy="0" r="3.6" fill="#3b82f6" stroke="#93c5fd" stroke-width="1.1" />
      </svg>
      <span class="pointer-events-none absolute -bottom-1.5 px-1.5 py-0 rounded bg-[#090d16] border border-slate-700 text-[7px] font-mono text-slate-300 uppercase tracking-wider leading-tight">Hit Cone</span>
    </div>
  `;
}

function _renderIntelCard(record) {
  const container = document.getElementById('cme-intel-panel');
  if (!container) return;

  if (!record) {
    container.innerHTML =
      '<div class="text-xs text-gray-400 italic text-center py-2 h-full flex items-center justify-center">No Target Selected</div>';
    return;
  }

  const id = escapeHtml(record.activityID || 'UNKNOWN_ID');
  const safeLink = safeExternalUrl(record.link);
  const source = escapeHtml(record.sourceLocation || 'Unknown Source');
  const note = escapeHtml(record.note || 'No analyst notes available.');

  container.innerHTML = `
    <div class="flex justify-between items-center border-b border-gray-800 pb-1.5 mb-1">
      <div class="flex items-center gap-3">
        <a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" class="px-2 py-1 bg-blue-900/30 border border-blue-800 text-blue-400 text-xs font-mono rounded hover:bg-blue-800 hover:text-white transition-colors flex items-center gap-1" title="Open NASA DONKI Data">
          ${id} <span class="opacity-50">↗</span>
        </a>
        <span class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">SOURCE: <span class="text-gray-300 font-mono">${source}</span></span>
      </div>
      <div class="text-[9px] text-gray-400 font-mono uppercase tracking-widest">ANALYST LOG</div>
    </div>
    <div class="text-[10px] font-mono text-gray-300 leading-snug overflow-y-auto max-h-[46px] p-2 bg-black/20 rounded border border-white/5 shadow-inner">
      ${note}
    </div>
  `;
}

export const CMEView = (() => {
  let isInitialized = false;

  function setup() {
    if (isInitialized) return;
    const eclipticStars = document.getElementById('stars-ecliptic');
    const meridionalStars = document.getElementById('stars-meridional');
    if (eclipticStars) generateStars(eclipticStars, 30);
    if (meridionalStars) generateStars(meridionalStars, 20);
    isInitialized = true;
  }

  function render(state, physicsData) {
    if (!isInitialized) setup();
    const record = state.currentRecord;
    const GEO = _getGeo();
    const distRe = physicsData && physicsData.magnetopauseDist ? physicsData.magnetopauseDist : 10;
    const windSpeed = physicsData && physicsData.windSpeed ? physicsData.windSpeed : 400;
    const bowShockX = GEO.EARTH_X - Math.max(5, distRe * 3.0);
    const visualSunSurfaceX = GEO.SUN_X + (GEO.SUN_RADIUS_PX || 25);
    const totalVisualDistance = bowShockX - visualSunSurfaceX;

    drawRadarGuides('svg-ecliptic', false, bowShockX, windSpeed);
    drawRadarGuides('svg-meridional', true, bowShockX, windSpeed);

    if (!record) {
      clearDynamicLayers();
      _renderRadarHud(null, null);
      _renderTargetBullseye(null, null, '#9ca3af');
      drawBowshock('bowshock-ecliptic', distRe, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
      drawBowshock('bowshock-meridional', distRe, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
      clearShockwaves();
      raiseSunElements('svg-ecliptic');
      raiseSunElements('svg-meridional');
      _renderIntelCard(null);
      return;
    }

    _renderIntelCard(record);

    const simTime = state.overrideTime || new Date();
    const radarState = computeCmeRadarState(record, simTime);
    const kpVal = record.forecast ? record.forecast.kpMax || record.forecast.kpMin || 0 : 0;
    const kpInfo = SWMViewUtils.getKpInformation(kpVal);
    const colorStr = KPI_COLOR_MAP[kpInfo.colorConstantName] || '#9ca3af';

    _renderRadarHud(record, radarState);
    _renderTargetBullseye(record, radarState, colorStr);

    if (record.geometry) {
      drawWedge('svg-ecliptic', record.geometry, false, colorStr, radarState?.phase);
      drawWedge('svg-meridional', record.geometry, true, colorStr, radarState?.phase);
      updateShadows(record.geometry);
      drawTransitShell('svg-ecliptic', record, radarState, GEO.SUN_X, GEO.ECLIPTIC_CENTER_Y, simTime, false, colorStr, totalVisualDistance, bowShockX);
      drawTransitShell('svg-meridional', record, radarState, GEO.SUN_X, GEO.MERIDIONAL_CENTER_Y, simTime, true, colorStr, totalVisualDistance, bowShockX);
    } else {
      clearDynamicLayers();
    }

    drawGhostThreats('svg-ecliptic', state.unifiedMasterList, record.activityID, simTime, false, totalVisualDistance, computeCmeRadarState);
    drawGhostThreats('svg-meridional', state.unifiedMasterList, record.activityID, simTime, true, totalVisualDistance, computeCmeRadarState);

    drawBowshock('bowshock-ecliptic', distRe, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
    drawBowshock('bowshock-meridional', distRe, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
    drawMagnetotail('magnetotail-ecliptic', GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
    drawMagnetotail('magnetotail-meridional', GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);

    if (radarState && radarState.showShockwave) {
      drawShockwave('svg-ecliptic', record, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
      drawShockwave('svg-meridional', record, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
    } else {
      clearShockwaves();
    }

    raiseSunElements('svg-ecliptic');
    raiseSunElements('svg-meridional');
  }

  return { setup, render };
})();
