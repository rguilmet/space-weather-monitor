import { projectLatLonToViewportOffset } from '../models/swm-model-radar.js';
import { escapeHtml } from '../utils/sanitize.js';

function _metarPinTone(st) {
  if (st.hasPrecip || st.cloudCode === 'OVC' || st.cloudCode === 'VV' || (st.cloudCoverPct ?? 0) >= 85) {
    return { dot: 'bg-red-400', border: 'border-red-500/80 text-red-200' };
  }
  if (st.cloudCode === 'BKN' || st.cloudCode === 'SCT' || (st.cloudCoverPct ?? 0) >= 35) {
    return { dot: 'bg-amber-400', border: 'border-amber-500/80 text-amber-200' };
  }
  return { dot: 'bg-emerald-400', border: 'border-emerald-500/80 text-emerald-200' };
}

export function renderMetarOverlayHtml(stations, vp, expanded, showMetar, selectedId, isMetric) {
  if (!showMetar || !Array.isArray(stations) || stations.length === 0) return '';
  const maxDx = expanded ? 420 : 230;
  const maxDy = 118;
  const visible = [];

  for (const st of stations) {
    if (!st?.stationId || !Number.isFinite(st.lat) || !Number.isFinite(st.lon)) continue;
    const offset = projectLatLonToViewportOffset(st.lat, st.lon, vp);
    if (!offset || Math.abs(offset.dxPx) > maxDx || Math.abs(offset.dyPx) > maxDy) continue;
    visible.push({ st, offset });
  }
  if (visible.length === 0) return '';

  const pinsHtml = visible
    .map(({ st, offset }) => {
      const tone = _metarPinTone(st);
      const isSelected = selectedId === st.stationId;
      const ring = isSelected ? 'ring-2 ring-cyan-300 bg-slate-900' : 'bg-slate-950/90 hover:bg-slate-900';
      const skyTip = st.cloudCode || st.textDescription || 'METAR';
      return `<button type="button" data-metar-id="${escapeHtml(st.stationId)}" aria-pressed="${isSelected ? 'true' : 'false'}" class="radar-metar-pin inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-mono font-bold shadow-md transition-colors ${tone.border} ${ring}" style="left:calc(50% + ${offset.dxPx}px);top:calc(50% + ${offset.dyPx}px);" title="${escapeHtml(st.stationId)}: ${escapeHtml(skyTip)}"><span class="w-1.5 h-1.5 rounded-full ${tone.dot}"></span>${escapeHtml(st.stationId)}</button>`;
    })
    .join('');

  const activeEntry = selectedId ? visible.find((v) => v.st.stationId === selectedId) : null;
  if (!activeEntry) return pinsHtml;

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

  return `${pinsHtml}${popoverHtml}`;
}
