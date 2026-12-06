import { projectLatLonToViewportOffset } from '../models/swm-model-radar.js';
import { escapeHtml } from '../utils/sanitize.js';

const PILL_HALF_W = 31;
const PILL_HALF_H = 12;
const PILL_PAD = 5;
const SITE_EXCLUSION_HALF_W = 24;
const SITE_EXCLUSION_HALF_H = 20;
const LEADER_MIN_DIST_PX = 10;
const CANDIDATE_ANGLES_DEG = [0, 35, -35, 70, -70, 110, -110, 145, -145, 180];
const CANDIDATE_RADII_PX = [40, 58, 76, 96];

function _metarPinTone(st) {
  if (st.hasPrecip || st.cloudCode === 'OVC' || st.cloudCode === 'VV' || (st.cloudCoverPct ?? 0) >= 85) {
    return { dot: 'bg-red-400', border: 'border-red-500/80 text-red-200', stroke: '#f87171' };
  }
  if (st.cloudCode === 'BKN' || st.cloudCode === 'SCT' || (st.cloudCoverPct ?? 0) >= 35) {
    return { dot: 'bg-amber-400', border: 'border-amber-500/80 text-amber-200', stroke: '#fbbf24' };
  }
  return { dot: 'bg-emerald-400', border: 'border-emerald-500/80 text-emerald-200', stroke: '#34d399' };
}

function _boxesOverlap(ax, ay, aHalfW, aHalfH, bx, by, bHalfW, bHalfH) {
  return Math.abs(ax - bx) < aHalfW + bHalfW && Math.abs(ay - by) < aHalfH + bHalfH;
}

/**
 * Computes collision-free pill centers for nearby METAR stations so pills never
 * overlap the user's site crosshair at (0, 0) or each other, and flags when a
 * leader line should connect the pill back to its true airport coordinates.
 */
export function layoutMetarPins(items, bounds = { maxDx: 230, maxDy: 124 }) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const limitX = Math.max(PILL_HALF_W + 4, (bounds.maxDx ?? 230) - PILL_HALF_W - 4);
  const limitY = Math.max(PILL_HALF_H + 4, (bounds.maxDy ?? 124) - PILL_HALF_H - 4);

  const placed = [];
  const sorted = [...items].sort((a, b) => {
    const da = Math.hypot(a.offset.dxPx, a.offset.dyPx);
    const db = Math.hypot(b.offset.dxPx, b.offset.dyPx);
    return da - db;
  });

  const isFree = (cx, cy) => {
    if (Math.abs(cx) > limitX || Math.abs(cy) > limitY) return false;
    if (_boxesOverlap(cx, cy, PILL_HALF_W, PILL_HALF_H, 0, 0, SITE_EXCLUSION_HALF_W, SITE_EXCLUSION_HALF_H)) {
      return false;
    }
    return placed.every(
      (p) => !_boxesOverlap(cx, cy, PILL_HALF_W + PILL_PAD, PILL_HALF_H + PILL_PAD, p.labelX, p.labelY, PILL_HALF_W, PILL_HALF_H),
    );
  };

  for (const item of sorted) {
    const { dxPx, dyPx } = item.offset;
    let labelX = dxPx;
    let labelY = dyPx;

    if (!isFree(dxPx, dyPx)) {
      const baseAngle = dxPx === 0 && dyPx === 0 ? -Math.PI / 4 : Math.atan2(dyPx, dxPx);
      let found = false;
      let bestFallback = null;
      let bestClearance = -Infinity;

      for (const radius of CANDIDATE_RADII_PX) {
        for (const deg of CANDIDATE_ANGLES_DEG) {
          const rad = baseAngle + (deg * Math.PI) / 180;
          const cx = Math.round(dxPx + Math.cos(rad) * radius);
          const cy = Math.round(dyPx + Math.sin(rad) * radius);
          if (isFree(cx, cy)) {
            labelX = cx;
            labelY = cy;
            found = true;
            break;
          }
          if (Math.abs(cx) <= limitX && Math.abs(cy) <= limitY) {
            const siteDist = Math.hypot(cx, cy);
            const peerDist = placed.reduce((minD, p) => Math.min(minD, Math.hypot(cx - p.labelX, cy - p.labelY)), 999);
            const score = Math.min(siteDist, peerDist);
            if (score > bestClearance) {
              bestClearance = score;
              bestFallback = { cx, cy };
            }
          }
        }
        if (found) break;
      }

      if (!found && bestFallback) {
        labelX = bestFallback.cx;
        labelY = bestFallback.cy;
      }
    }

    const dist = Math.hypot(labelX - dxPx, labelY - dyPx);
    placed.push({
      ...item,
      labelX,
      labelY,
      needsLeader: dist >= LEADER_MIN_DIST_PX,
    });
  }

  return placed;
}

export function renderMetarOverlayHtml(stations, vp, expanded, showMetar, selectedId, isMetric) {
  if (!showMetar || !Array.isArray(stations) || stations.length === 0) return '';
  const maxDx = expanded ? 420 : 230;
  const maxDy = 124;
  const visible = [];

  for (const st of stations) {
    if (!st?.stationId || !Number.isFinite(st.lat) || !Number.isFinite(st.lon)) continue;
    const offset = projectLatLonToViewportOffset(st.lat, st.lon, vp);
    if (!offset || Math.abs(offset.dxPx) > maxDx || Math.abs(offset.dyPx) > maxDy) continue;
    visible.push({ st, offset });
  }
  if (visible.length === 0) return '';

  const laidOut = layoutMetarPins(visible, { maxDx, maxDy });

  const leaderLines = laidOut
    .filter((entry) => entry.needsLeader)
    .map((entry) => {
      const tone = _metarPinTone(entry.st);
      return `<line x1="${entry.offset.dxPx}" y1="${entry.offset.dyPx}" x2="${entry.labelX}" y2="${entry.labelY}" stroke="${tone.stroke}" stroke-width="1.25" stroke-opacity="0.8" stroke-linecap="round" />`;
    })
    .join('');

  const leadersSvg = leaderLines
    ? `<svg class="radar-metar-leaders" aria-hidden="true" width="1" height="1" viewBox="0 0 1 1">${leaderLines}</svg>`
    : '';

  const dotsHtml = laidOut
    .filter((entry) => entry.needsLeader)
    .map((entry) => {
      const tone = _metarPinTone(entry.st);
      return `<span class="radar-metar-dot ${tone.dot}" style="left:calc(50% + ${entry.offset.dxPx}px);top:calc(50% + ${entry.offset.dyPx}px);" aria-hidden="true"></span>`;
    })
    .join('');

  const pinsHtml = laidOut
    .map(({ st, labelX, labelY }) => {
      const tone = _metarPinTone(st);
      const isSelected = selectedId === st.stationId;
      const ring = isSelected ? 'ring-2 ring-cyan-300 bg-slate-900' : 'bg-slate-950/90 hover:bg-slate-900';
      const skyTip = st.cloudCode || st.textDescription || 'METAR';
      return `<button type="button" data-metar-id="${escapeHtml(st.stationId)}" aria-pressed="${isSelected ? 'true' : 'false'}" class="radar-metar-pin inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-mono font-bold shadow-md transition-colors ${tone.border} ${ring}" style="left:calc(50% + ${labelX}px);top:calc(50% + ${labelY}px);" title="${escapeHtml(st.stationId)}: ${escapeHtml(skyTip)}"><span class="w-1.5 h-1.5 rounded-full ${tone.dot}"></span>${escapeHtml(st.stationId)}</button>`;
    })
    .join('');

  const activeEntry = selectedId ? laidOut.find((v) => v.st.stationId === selectedId) : null;
  if (!activeEntry) return `${leadersSvg}${dotsHtml}${pinsHtml}`;

  const st = activeEntry.st;
  const distText = Number.isFinite(st.distanceKm)
    ? (isMetric ? `${st.distanceKm.toFixed(0)} km` : `${Math.round(st.distanceKm * 0.621371)} mi`)
    : '';
  const tempText = Number.isFinite(st.tempC)
    ? (isMetric ? `${Math.round(st.tempC)}°C` : `${Math.round((st.tempC * 9) / 5 + 32)}°F`)
    : '--';
  const visText = Number.isFinite(st.visibilityM)
    ? (isMetric ? `${(st.visibilityM / 1000).toFixed(1)} km` : `${(st.visibilityM / 1609.34).toFixed(1)} mi`)
    : '--';
  const ceilText = Number.isFinite(st.ceilingM)
    ? (isMetric ? `${Math.round(st.ceilingM)} m` : `${Math.round(st.ceilingM * 3.28084)} ft`)
    : null;
  const wxText = Array.isArray(st.presentWeather) && st.presentWeather.length > 0 ? st.presentWeather.join(', ') : '';

  const popoverHtml = `
    <div id="radar-metar-popover" class="radar-metar-popover rounded-lg bg-slate-950/95 border border-cyan-500/70 shadow-2xl p-2 text-[10px] font-mono text-gray-200 backdrop-blur-sm">
      <div class="flex items-start justify-between gap-2 border-b border-gray-800 pb-1 mb-1">
        <div class="min-w-0">
          <div class="font-bold text-cyan-300 truncate">${escapeHtml(st.stationId)}${distText ? ` <span class="text-gray-400 font-normal">(${escapeHtml(distText)})</span>` : ''}</div>
          <div class="text-[9px] text-gray-400 truncate">${escapeHtml(st.stationName || st.stationId)}</div>
        </div>
        <button type="button" id="btn-metar-popover-close" class="text-gray-400 hover:text-white px-1 leading-none" aria-label="Close METAR details">&times;</button>
      </div>
      <div class="space-y-0.5 text-[9.5px]">
        <div>Sky: <span class="text-white font-semibold">${escapeHtml(st.textDescription || 'Observed')}</span>${st.cloudCode ? ` <span class="text-cyan-300">(${escapeHtml(st.cloudCode)})</span>` : ''}</div>
        ${ceilText ? `<div>Ceiling: <span class="text-gray-200">${escapeHtml(ceilText)}</span></div>` : ''}
        ${wxText ? `<div>Weather: <span class="text-amber-300">${escapeHtml(wxText)}</span></div>` : ''}
        <div class="text-gray-300">Temp ${escapeHtml(tempText)} &bull; Vis ${escapeHtml(visText)}</div>
        <div class="text-[9px] text-gray-500">Observed ${escapeHtml(String(st.ageMin ?? 0))}m ago</div>
      </div>
    </div>
  `;

  return `${leadersSvg}${dotsHtml}${pinsHtml}${popoverHtml}`;
}
