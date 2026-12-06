import { STATUS_COLORS } from '../config/swm-config.js';
import { calculateFlareClass } from '../models/swm-model-solar.js';
import { escapeHtml } from '../utils/sanitize.js';
import { formatShortDate, formatTimeForZone } from '../utils/time.js';
import {
  computeFlareDialCoords,
  downsampleMinMax,
  generateFlareDialSVG,
  generateKpBarChartSVG,
  generateSparklineSVG,
  getSolarColorInfo,
} from './swm-charts.js';
import {
  getPersonalizedAuroraStatus,
  getRequiredKpForMlat,
  renderTacticalHUD,
  updateCmeCountdownOnly,
} from './swm-view-hud.js';
import { SWMViewUtils } from './swm-view-utils.js';

export { computeFlareDialCoords, downsampleMinMax, generateSparklineSVG, getPersonalizedAuroraStatus, getRequiredKpForMlat };

let kpBoundContainer = null;

function _ensureKpHoverListeners(container) {
  if (!container || kpBoundContainer === container) return;

  const clearHover = () => {
    container.querySelectorAll('.kp-bar-active').forEach((el) => el.classList.remove('kp-bar-active'));
    const tip = container.querySelector('.kp-bar-tooltip');
    if (tip) tip.classList.add('hidden');
  };

  container.addEventListener('pointermove', (e) => {
    const hit = e.target.closest('.kp-bar-hit');
    if (!hit) {
      clearHover();
      return;
    }
    const slot = hit.getAttribute('data-kp-slot');
    container.querySelectorAll('.kp-bar-active').forEach((el) => el.classList.remove('kp-bar-active'));
    container.querySelector(`.kp-bar[data-kp-slot="${slot}"]`)?.classList.add('kp-bar-active');

    const tip = container.querySelector('.kp-bar-tooltip');
    if (tip) {
      const val = hit.getAttribute('data-kp-val') || '--';
      const scale = hit.getAttribute('data-kp-scale') || '';
      const time = hit.getAttribute('data-kp-time') || '';
      const obs = hit.getAttribute('data-kp-obs') || '';
      const rawPct = parseFloat(hit.getAttribute('data-kp-xpct'));
      const leftPct = Number.isFinite(rawPct) ? Math.max(18, Math.min(82, rawPct)) : 50;
      tip.textContent =
        val === '--'
          ? `${obs || 'No NOAA data'}${time ? ` • ${time}` : ''}`
          : `Kp ${val}${scale ? ` ${scale}` : ''}${time ? ` • ${time}` : ''}${obs ? ` • ${obs}` : ''}`;
      tip.style.left = `${leftPct.toFixed(1)}%`;
      tip.classList.remove('hidden');
    }
  });

  container.addEventListener('pointerleave', clearHover);
  kpBoundContainer = container;
}

function _buildRangeText(history, formatFn) {
  if (!Array.isArray(history)) return '';
  const vals = history.map((n) => Number(n)).filter((n) => Number.isFinite(n));
  if (vals.length < 2) return '';
  return `Min ${formatFn(Math.min(...vals))} / Max ${formatFn(Math.max(...vals))}`;
}

function renderDataCard(
  containerId,
  metricName,
  currentValue,
  unit,
  _historyData,
  prevDuration,
  status = 'live',
  vizHTML = '',
  timestamp = null,
  explicitTrend = null,
  extraBadge = '',
  fallbackData = null,
  isSimulationMode = false
) {
  const container = document.getElementById(containerId);
  if (!container) return;

  let displayValue = currentValue;
  let isFallback = false;
  let fallbackAgeMins = 0;

  if (displayValue === null || displayValue === 'N/A' || isNaN(parseFloat(displayValue))) {
    if (fallbackData && fallbackData.val !== undefined && fallbackData.val !== null) {
      displayValue = fallbackData.val;
      isFallback = true;
      const dataTime = new Date(fallbackData.time);
      if (!isNaN(dataTime.getTime())) {
        fallbackAgeMins = Math.floor((Date.now() - dataTime.getTime()) / 60000);
      }
    } else {
      SWMViewUtils.renderSkeletonCard(containerId, metricName, unit);
      return;
    }
  }

  const safeCurrentValue = parseFloat(displayValue) || 0.0;
  const lagInfo = SWMViewUtils.getLagStatus(timestamp);
  let lagBadge = '';
  let statusCircleColor = 'bg-green-500';

  if (!isFallback) {
    if (lagInfo.status === 'stale') {
      status = 'stale';
      statusCircleColor = 'bg-red-500';
      lagBadge = `<span class="text-xs font-mono text-red-400 border border-red-800 px-1 rounded ml-2">❌ ${lagInfo.diffMins}m OLD</span>`;
    } else if (lagInfo.status === 'lag') {
      statusCircleColor = 'bg-orange-500';
      lagBadge = `<span class="text-xs font-mono text-orange-400 border border-orange-800 px-1 rounded ml-2">⚠️ ${lagInfo.diffMins}m LAG</span>`;
    }
  }

  let fallbackDesc = null;
  if (isFallback) {
    let ageString;
    let ageClassColor = 'text-yellow-500';
    if (fallbackAgeMins < 60) {
      status = 'backfill-yellow';
      statusCircleColor = 'bg-yellow-500';
      ageString = `-${fallbackAgeMins}m`;
      extraBadge += ` <span class="text-[10px] font-mono text-yellow-400 border border-yellow-600 px-1 rounded ml-1 bg-yellow-900/20">BACKFILL</span>`;
      fallbackDesc = 'Active (Cached Data)';
    } else {
      status = 'backfill-stale';
      statusCircleColor = 'bg-red-500';
      ageString = `-${(fallbackAgeMins / 60).toFixed(1)}h`;
      extraBadge += ` <span class="text-[10px] font-mono text-red-400 border border-red-600 px-1 rounded ml-1 bg-red-900/20">STALE</span>`;
      ageClassColor = 'text-red-500';
      fallbackDesc = 'Active (Stale Data)';
    }
    if (vizHTML) {
      const ageSpan = `<span class="float-right ${ageClassColor} font-mono text-[10px] opacity-80" title="Data Age">${ageString}</span>`;
      vizHTML = vizHTML.replace('</p>', `${ageSpan}</p>`);
    }
  }

  try {
    const s = SWMViewUtils.getStatus(metricName, safeCurrentValue, parseFloat(prevDuration) || 0);
    const color = s.color;
    const trend = s.trend;
    const trendText = explicitTrend || s.trendText;
    const description = fallbackDesc || s.description;
    if (!isFallback && s.description === 'Initializing...') status = 'fallback';

    const colorClass = s.hex ? '' : color.text;
    const inlineStyle = s.hex ? `style="color: ${s.hex};"` : '';

    let kpSuffixHTML = '';
    if (metricName === 'Kp Index') {
      const kpInfo = SWMViewUtils.getGScale(safeCurrentValue);
      const suffixClass = kpInfo.hex ? '' : kpInfo.colorClass;
      const suffixStyle = kpInfo.hex ? `style="color: ${kpInfo.hex};"` : '';
      kpSuffixHTML = `<span class="text-2xl font-extrabold ml-2 ${suffixClass}" ${suffixStyle}>${escapeHtml(kpInfo.scale)}</span>`;
    }

    let valStr;
    if (metricName === 'Solar Wind Temperature') valStr = Math.round(safeCurrentValue).toLocaleString();
    else if (metricName === 'Solar Wind Density') valStr = safeCurrentValue.toFixed(1);
    else valStr = safeCurrentValue.toFixed(metricName === 'Solar Wind' || metricName === 'Solar Wind Speed' ? 0 : 2);

    const containerEl = container.querySelector('.metric-card');
    if (containerEl) SWMViewUtils.resetCardState(containerEl);

    let borderClass = 'card-live';
    if (isSimulationMode) borderClass = 'card-test';
    else if (status === 'backfill-yellow') borderClass = 'card-backfill-yellow';
    else if (status === 'backfill-stale' || status === 'stale') {
      borderClass = 'border-2 border-red-500 bg-red-900/10 shadow-[0_0_10px_rgba(239,68,68,0.2)]';
    } else if (status === 'fallback') borderClass = 'card-fallback';

    const cardClasses = `metric-card p-5 rounded-xl shadow-lg flex flex-col h-full transition-all ${borderClass}`;
    const borderColor = color.bg.replace('bg-', 'border-');

    container.innerHTML = `
      <div class="${cardClasses}">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-200">${escapeHtml(metricName)}</h3>
          <div class="flex items-center">
            ${lagBadge}
            <span class="status-circle ${statusCircleColor} ml-2"></span>
          </div>
        </div>
        <div class="flex-grow flex flex-col justify-start">
          <div class="flex items-start justify-between">
            <div class="flex flex-col">
              <p class="text-4xl font-extrabold leading-none ${colorClass}" ${inlineStyle}>${escapeHtml(valStr)}${kpSuffixHTML}</p>
              <p class="text-sm text-gray-400 mt-1">${escapeHtml(unit)}</p>
              <div class="mt-1">${extraBadge}</div>
            </div>
            <div class="text-right">
              <p class="text-3xl font-bold ${color.text}">${trend}</p>
              <p class="text-xs-caps text-gray-400">${escapeHtml(trendText)}</p>
            </div>
          </div>
          ${vizHTML}
        </div>
        <p class="mt-1 text-sm font-medium text-white p-2 rounded-md ${color.bg}/30 border ${borderColor}/50">${escapeHtml(description)}</p>
      </div>
    `;
  } catch (e) {
    console.error('Render Data Card Error', e);
    SWMViewUtils.renderSkeletonCard(containerId, metricName, unit);
  }
}

export const SWMViewTelemetry = {
  updateCmeCountdownOnly,
  renderTacticalHUD,

  renderKpCard(v, h, s, currentTimestamp, tacticalPeak, { userLocation, timezone = 'UTC', isSimulationMode = false, geomagneticLat = null } = {}) {
    _ensureKpHoverListeners(document.getElementById('kp-container'));
    let trendOverride = null;
    let badge = '';
    if (tacticalPeak) {
      trendOverride = tacticalPeak.label;
      const timeStr = formatShortDate(new Date(tacticalPeak.time), timezone);
      badge = `<div class="mt-2 text-[10px] font-mono text-yellow-300 border border-yellow-600/50 rounded px-1 py-0.5 bg-yellow-900/20 inline-block">Peak: Kp${tacticalPeak.maxKp.toFixed(2)} @ ${escapeHtml(timeStr)}</div>`;
    }
    const fullDataset = h || [];
    const requiredKp = Number.isFinite(geomagneticLat) ? getRequiredKpForMlat(geomagneticLat) : null;
    renderDataCard(
      'kp-container',
      'Kp Index',
      v,
      '0-9 Scale',
      fullDataset,
      v,
      s,
      generateKpBarChartSVG(fullDataset, currentTimestamp, userLocation, timezone, requiredKp),
      null,
      trendOverride,
      badge,
      null,
      isSimulationMode
    );
  },

  renderSolarCard(data, isSimulationMode = false) {
    const container = document.getElementById('solar-container');
    if (!container) return;

    const xray = data.xray || { currentFlux: 0, class: 'A0.0', history: [] };
    const sunspots = data.sunspots || { count: 0, regions: [] };
    const radio = data.radio || { flux: 0 };
    const colorInfo = getSolarColorInfo(xray.class);

    let borderClass = 'card-live';
    if (isSimulationMode) borderClass = 'card-test';
    else if (xray.class.startsWith('X')) borderClass = 'border-2 border-red-500 bg-red-900/10 shadow-[0_0_10px_rgba(239,68,68,0.2)]';
    else if (xray.class.startsWith('M')) borderClass = 'border-2 border-orange-500 bg-orange-900/10';
    else if (xray.class.startsWith('C')) borderClass = 'border-2 border-yellow-500 bg-yellow-900/10';

    const logVals = (xray.history || []).map((d) => (d.val > 0 ? Math.log10(d.val) : -9));
    const peakFlux = (xray.history || []).reduce((max, d) => (Number.isFinite(d?.val) && d.val > max ? d.val : max), 0);
    const peakClass = peakFlux > 0 ? calculateFlareClass(peakFlux) : xray.class;
    const regionCount = Array.isArray(sunspots.regions) ? sunspots.regions.length : 0;
    const topClass = regionCount > 0 && sunspots.regions[0]?.class ? ` (${sunspots.regions[0].class})` : '';

    const sparklineHTML = generateSparklineSVG(logVals, colorInfo.hex, '24H FLUX TREND', -8, -3);
    const dialSVG = generateFlareDialSVG(xray.currentFlux, xray.class);
    const borderBg = colorInfo.bg.replace('bg-', 'border-');

    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col h-full transition-all ${borderClass}">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-200">Solar Cycle</h3>
          <div class="flex items-center gap-2">
            ${dialSVG}
            <span class="status-circle ${colorInfo.bg} ml-2"></span>
          </div>
        </div>
        <div class="flex-grow flex flex-col justify-start">
          <div class="flex items-start justify-between mb-2">
            <div class="flex flex-col">
              <p class="text-4xl font-extrabold leading-none ${colorInfo.text}" style="text-shadow: 0 0 25px ${colorInfo.hex}40;">${escapeHtml(xray.class)}</p>
              <p class="text-sm text-gray-400 mt-1">X-Ray Flux (1m)</p>
            </div>
            <div class="text-right flex flex-col gap-1">
              <div>
                <span class="text-[10px] uppercase text-gray-400 block tracking-wide">Sunspots</span>
                <span class="text-sm font-mono text-gray-200 font-bold">${escapeHtml(sunspots.count)}</span>
              </div>
              <div>
                <span class="text-[10px] uppercase text-gray-400 block tracking-wide">Radio F10.7</span>
                <span class="text-sm font-mono text-gray-200 font-bold">${Number(radio.flux || 0).toFixed(0)}</span>
              </div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 mb-2">
            <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-900/70 border border-gray-700 text-amber-300">24h Peak: ${escapeHtml(peakClass)}</span>
            <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-900/70 border border-gray-700 text-blue-300">Active Regions: ${escapeHtml(regionCount)}${escapeHtml(topClass)}</span>
          </div>
          ${sparklineHTML}
        </div>
        <p class="mt-1 text-sm font-medium text-white p-2 rounded-md ${colorInfo.bg}/30 border ${borderBg}/50">
          Solar Activity: ${escapeHtml(xray.class)}
        </p>
      </div>
    `;
  },

  renderBzCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    const hex = SWMViewUtils.getStatus('Bz (IMF)', parseFloat(v) || 0, parseFloat(prevVal) || 0).color?.hex || STATUS_COLORS.green.hex;
    const rangeText = _buildRangeText(h, (x) => x.toFixed(1));
    renderDataCard('bz-container', 'Bz (IMF)', v, 'nT', h, prevVal, s, generateSparklineSVG(h, hex, '24H HISTORY', null, null, 'Bz (IMF)', { rangeText }), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderBtCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    const hex = SWMViewUtils.getStatus('Bt (Total IMF)', parseFloat(v) || 0, parseFloat(prevVal) || 0).color?.hex || STATUS_COLORS.green.hex;
    const rangeText = _buildRangeText(h, (x) => x.toFixed(1));
    renderDataCard('bt-container', 'Bt (Total IMF)', v, 'nT', h, prevVal, s, generateSparklineSVG(h, hex, '24H HISTORY', null, null, 'Bt (Total IMF)', { rangeText }), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderDensityCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    const hex = SWMViewUtils.getStatus('Solar Wind Density', parseFloat(v) || 0, parseFloat(prevVal) || 0).color?.hex || STATUS_COLORS.green.hex;
    const rangeText = _buildRangeText(h, (x) => x.toFixed(1));
    renderDataCard('solar-wind-density-container', 'Solar Wind Density', v, 'p/cc', h, prevVal, s, generateSparklineSVG(h, hex, '24H HISTORY', null, null, 'Solar Wind Density', { rangeText }), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderSpeedCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    const hex = SWMViewUtils.getStatus('Solar Wind Speed', parseFloat(v) || 0, parseFloat(prevVal) || 0).color?.hex || STATUS_COLORS.green.hex;
    const rangeText = _buildRangeText(h, (x) => Math.round(x).toString());
    renderDataCard('solar-wind-container', 'Solar Wind Speed', v, 'km/s', h, prevVal, s, generateSparklineSVG(h, hex, '24H HISTORY', null, null, 'Solar Wind Speed', { rangeText }), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderTempCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    const hex = SWMViewUtils.getStatus('Solar Wind Temperature', parseFloat(v) || 0, parseFloat(prevVal) || 0).color?.hex || STATUS_COLORS.green.hex;
    const rangeText = _buildRangeText(h, (x) => `${Math.round(x / 1000)}k`);
    renderDataCard('solar-wind-temp-container', 'Solar Wind Temperature', v, 'K', h, prevVal, s, generateSparklineSVG(h, hex, '24H HISTORY', null, null, 'Solar Wind Temperature', { rangeText }), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderArrivalCard(
    prediction,
    history,
    _status = 'live',
    ts,
    trendLabel,
    delayValue,
    { timezone = 'UTC', isSimulationMode = false, arrivalSource = null, magnetopauseDist = null, pdyn = null } = {}
  ) {
    const container = document.getElementById('propagation-container');
    if (!container) return;

    const lagInfo = SWMViewUtils.getLagStatus(ts);
    let statusCircleColor = 'bg-green-500';
    let lagBadge = '';
    if (lagInfo.status === 'stale') {
      statusCircleColor = 'bg-red-500';
      lagBadge = `<span class="text-xs font-mono text-red-400 border border-red-800 px-1 rounded ml-2">❌ ${lagInfo.diffMins}m OLD</span>`;
    } else if (lagInfo.status === 'lag') {
      statusCircleColor = 'bg-orange-500';
      lagBadge = `<span class="text-xs font-mono text-orange-400 border border-orange-800 px-1 rounded ml-2">⚠️ ${lagInfo.diffMins}m LAG</span>`;
    }

    if (typeof delayValue !== 'number' || delayValue <= 0) {
      SWMViewUtils.renderSkeletonCard('propagation-container', 'L1 to Earth Transit', 'UTC');
      return;
    }

    try {
      const prevDelay = Array.isArray(history) && history.length >= 2 ? history[history.length - 2] : delayValue;
      const statusObj = SWMViewUtils.getStatus('Predicted Arrival Time', delayValue, prevDelay);
      const cardClass = isSimulationMode
        ? 'metric-card card-test p-5 rounded-xl shadow-lg flex flex-col h-full'
        : 'metric-card card-live p-5 rounded-xl shadow-lg flex flex-col h-full';

      let timeString = 'N/A';
      if (prediction && prediction.obj instanceof Date && !isNaN(prediction.obj.getTime())) {
        timeString = formatTimeForZone(prediction.obj, timezone);
      } else if (prediction) {
        timeString = (timezone === 'UTC' ? prediction.utc : prediction.local) || 'N/A';
      }

      const rangeText = _buildRangeText(history, (x) => `${x.toFixed(0)}m`);
      const sparkline = generateSparklineSVG(
        history,
        statusObj.color?.hex || STATUS_COLORS.green.hex,
        'Transit Delay Trend',
        null,
        null,
        'Predicted Arrival Time',
        { rangeText }
      );
      const borderBg = statusObj.color.bg.replace('bg-', 'border-');

      const metaBadges = [];
      if (arrivalSource) {
        const srcCls = arrivalSource.includes('NOAA')
          ? 'text-cyan-300 border-cyan-800/80 bg-cyan-950/40'
          : 'text-slate-300 border-slate-700 bg-slate-900/70';
        metaBadges.push(`<span class="text-[10px] font-mono px-1.5 py-0.5 rounded border ${srcCls}">${escapeHtml(arrivalSource)}</span>`);
      }
      if (Number.isFinite(magnetopauseDist)) {
        const isBreach = magnetopauseDist < 6.6;
        const rmpCls = isBreach
          ? 'text-red-300 border-red-600 bg-red-950/70 font-bold'
          : 'text-emerald-300 border-emerald-800/70 bg-emerald-950/30';
        const rmpTxt = `Rmp ${magnetopauseDist.toFixed(1)} R_E${isBreach ? ' GEO BREACH' : ''}`;
        metaBadges.push(`<span class="text-[10px] font-mono px-1.5 py-0.5 rounded border ${rmpCls}">${escapeHtml(rmpTxt)}</span>`);
      }
      if (Number.isFinite(pdyn)) {
        metaBadges.push(`<span class="text-[10px] font-mono px-1.5 py-0.5 rounded border border-gray-700 bg-gray-900/70 text-gray-300">${escapeHtml(pdyn.toFixed(1))} nPa</span>`);
      }
      const metaRowHtml = metaBadges.length ? `<div class="flex flex-wrap items-center gap-1.5 mt-2">${metaBadges.join('')}</div>` : '';

      container.innerHTML = `
        <div class="${cardClass}">
          <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
            <h3 class="text-xl font-semibold text-gray-200">L1 to Earth Transit</h3>
            <div class="flex items-center">
              ${lagBadge}
              <span class="status-circle ${statusCircleColor} ml-2"></span>
            </div>
          </div>
          <div class="flex-grow flex flex-col justify-start">
            <div class="flex items-start justify-between">
              <div class="flex flex-col">
                <p class="text-4xl font-extrabold ${statusObj.color.text} leading-none">${delayValue.toFixed(1)} min</p>
                <p class="text-sm font-medium text-gray-400 mt-1">Arrival: ${escapeHtml(timeString)}</p>
              </div>
              <div class="text-right">
                <p class="text-3xl font-bold ${statusObj.color.text}">${statusObj.trend}</p>
                <p class="text-xs-caps text-gray-400">${escapeHtml(trendLabel || 'Steady')}</p>
              </div>
            </div>
            ${metaRowHtml}
            ${sparkline}
          </div>
          <p class="mt-1 text-sm font-medium text-white p-2 rounded-md ${statusObj.color.bg}/30 border ${borderBg}/50">${escapeHtml(statusObj.description)}</p>
        </div>
      `;
    } catch (e) {
      console.error('L1 Transit Card Render Error', e);
      SWMViewUtils.renderSkeletonCard('propagation-container', 'L1 to Earth Transit', 'UTC');
    }
  },
};
