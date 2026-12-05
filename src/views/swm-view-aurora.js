import { STATUS_COLORS } from '../config/swm-config.js';
import { escapeHtml } from '../utils/sanitize.js';
import { formatTimeForZone } from '../utils/time.js';
import { downsampleMinMax } from './swm-view-telemetry.js';

function _getHpiRating(gw) {
  if (!Number.isFinite(gw)) return { label: 'Waiting for HPI...', color: STATUS_COLORS.slate };
  if (gw >= 100) return { label: 'Intense Storm (>=100 GW)', color: STATUS_COLORS.red };
  if (gw >= 50) return { label: 'High Activity (50–99 GW)', color: STATUS_COLORS.orange };
  if (gw >= 20) return { label: 'Moderate Activity (20–49 GW)', color: STATUS_COLORS.yellow };
  return { label: 'Quiet (<20 GW)', color: STATUS_COLORS.green };
}

function _buildHpiSparkline(vals, strokeHex) {
  if (!Array.isArray(vals) || vals.length < 2) return '';
  const finite = vals.filter((v) => Number.isFinite(v));
  const minRaw = finite.length ? Math.min(...finite) : 0;
  const maxRaw = finite.length ? Math.max(...finite) : 0;
  const sampled = downsampleMinMax(vals, 80);
  const maxVal = Math.max(60, ...sampled);
  const viewW = 300;
  const viewH = 70;
  const pts = sampled
    .map((v, i) => {
      const x = (i / (sampled.length - 1)) * viewW;
      const y = viewH - 6 - (Math.max(0, v) / maxVal) * (viewH - 12);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return `<div class="sparkline-container"><p class="text-xs-caps text-gray-400 mb-1 flex items-center justify-between gap-2"><span>Hemispheric Power Trend (GW)</span><span class="font-mono text-[10px] text-gray-400 normal-case">Min ${minRaw.toFixed(0)}–Max ${maxRaw.toFixed(0)} GW</span></p><svg width="100%" height="100%" viewBox="0 0 ${viewW} ${viewH}" preserveAspectRatio="none"><polyline fill="none" stroke="${strokeHex}" stroke-width="2" vector-effect="non-scaling-stroke" points="${pts}" /></svg></div>`;
}

export const SWMViewAurora = {
  renderAuroraPowerCard(state, { userLocation = null, isSimulationMode = false, timezone = 'UTC' } = {}) {
    const container = document.getElementById('aurora-power-container');
    if (!container) return;

    const isNorth = !userLocation || userLocation.latitude >= 0;
    const hemiLabel = isNorth ? 'Northern Hemi' : 'Southern Hemi';
    const latest = state?.hpi?.latest || null;
    const gw = latest ? (isNorth ? latest.northGw : latest.southGw) : null;
    const rating = _getHpiRating(gw);

    const ovation = state?.ovation || null;
    const overhead = ovation ? `${ovation.overheadPct}%` : '--%';
    const horizon = ovation ? `${ovation.horizonPct}%` : '--%';
    const validTime = latest?.forecastTime ? formatTimeForZone(latest.forecastTime, timezone) : 'N/A';
    const bothHemiText = latest
      ? `N: ${Math.round(latest.northGw)} GW • S: ${Math.round(latest.southGw)} GW`
      : '';

    const histVals = (state?.hpi?.history || []).map((row) => (isNorth ? row.northGw : row.southGw));
    const sparkline = _buildHpiSparkline(histVals, rating.color.hex);
    const borderClass = isSimulationMode ? 'card-test' : 'card-live';
    const borderBg = rating.color.bg.replace('bg-', 'border-');

    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col h-full transition-all ${borderClass}">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-200">HPI &amp; OVATION</h3>
          <span class="status-circle ${rating.color.bg}"></span>
        </div>
        <div class="flex-grow flex flex-col justify-start">
          <div class="flex items-start justify-between">
            <div class="flex flex-col">
              <p class="text-4xl font-extrabold leading-none ${rating.color.text}">${gw !== null ? escapeHtml(gw.toFixed(0)) : '--'} GW</p>
              <p class="text-sm text-gray-400 mt-1">${escapeHtml(hemiLabel)} Power</p>
              ${bothHemiText ? `<p class="text-[11px] font-mono text-gray-300 mt-1">${escapeHtml(bothHemiText)}</p>` : ''}
            </div>
            <div class="text-right flex flex-col gap-1">
              <div>
                <span class="text-[10px] uppercase text-gray-400 block">Overhead Prob</span>
                <span class="text-sm font-mono font-bold text-cyan-300">${escapeHtml(overhead)}</span>
              </div>
              <div>
                <span class="text-[10px] uppercase text-gray-400 block">Poleward Horizon</span>
                <span class="text-sm font-mono font-bold text-blue-300">${escapeHtml(horizon)}</span>
              </div>
            </div>
          </div>
          <p class="text-[11px] font-mono text-gray-400 mt-2">Valid: ${escapeHtml(validTime)}</p>
          ${sparkline}
        </div>
        <p class="mt-2 text-sm font-medium text-white p-2 rounded-md ${rating.color.bg}/30 border ${borderBg}/50">${escapeHtml(rating.label)}</p>
      </div>
    `;
  },
};
