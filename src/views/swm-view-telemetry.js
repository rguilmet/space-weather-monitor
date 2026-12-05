import { CONFIG, STATUS_COLORS, VISUAL_LANGUAGE_CONFIG } from '../config/swm-config.js';
import { calculateFlareClass } from '../models/swm-model-solar.js';
import { computeClearingSummary } from '../models/swm-model-weather.js';
import { escapeHtml } from '../utils/sanitize.js';
import { formatShortDate, formatTimeForZone } from '../utils/time.js';
import { computeCmeRadarState } from './cme-view.js';
import {
  computeFlareDialCoords,
  downsampleMinMax,
  generateFlareDialSVG,
  generateKpBarChartSVG,
  generateSparklineSVG,
  getSolarColorInfo,
} from './swm-charts.js';
import { SWMViewUtils } from './swm-view-utils.js';

export { computeFlareDialCoords, downsampleMinMax, generateSparklineSVG };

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
      tip.textContent = `Kp ${val} ${scale}${time ? ` • ${time}` : ''}${obs ? ` • ${obs}` : ''}`;
      tip.style.left = `${leftPct.toFixed(1)}%`;
      tip.classList.remove('hidden');
    }
  });

  container.addEventListener('pointerleave', clearHover);
  kpBoundContainer = container;
}

function _sanitizeType(rawType) {
  if (!rawType) return 'UNKNOWN';
  return rawType.replace(/\s*\(.*?\)\s*/g, '').trim();
}

function _buildRangeText(history, formatFn) {
  if (!Array.isArray(history)) return '';
  const vals = history.map((n) => Number(n)).filter((n) => Number.isFinite(n));
  if (vals.length < 2) return '';
  return `Min ${formatFn(Math.min(...vals))} / Max ${formatFn(Math.max(...vals))}`;
}

function _computeCountdownText(arrivalTime, now, phase = null) {
  if (!arrivalTime) return { text: '--:--', color: 'text-gray-400' };
  const arr = new Date(arrivalTime);
  const diffMs = arr.getTime() - now.getTime();
  const isPast = diffMs < 0;
  const absMs = Math.abs(diffMs);
  const hrs = Math.floor(absMs / 3600000);
  const mins = Math.floor((absMs % 3600000) / 60000);
  const sign = isPast ? 'T+' : 'T-';
  const pad = (n) => n.toString().padStart(2, '0');
  let color = 'text-blue-300';
  if (phase === 'PASSED') color = 'text-slate-400';
  else if (isPast) color = 'text-red-500';
  else if (hrs < 6) color = 'text-orange-400';
  return { text: `${sign}${pad(hrs)}:${pad(mins)}`, color };
}

export function getRequiredKpForMlat(mlat) {
  const lat = Math.abs(parseFloat(mlat));
  if (!Number.isFinite(lat)) return 9;
  const threshold = CONFIG.THRESHOLDS.KP_LATITUDE.find((t) => lat >= t.lat);
  if (threshold) return threshold.kp;
  if (lat >= 40) return 7;
  return 9;
}

export function getPersonalizedAuroraStatus(currentKp, mlat, currentBz, solarSpeed, isNight, forecastPeak, solarDensity = null) {
  const kp = parseFloat(currentKp) || 0;
  const bz = parseFloat(currentBz) || 0;
  const speed = Number.isFinite(parseFloat(solarSpeed)) ? parseFloat(solarSpeed) : 400;
  const parsedDensity = parseFloat(solarDensity);
  const density = Number.isFinite(parsedDensity) ? parsedDensity : null;
  const parsedPeak = parseFloat(forecastPeak);
  const fPeak = Number.isFinite(parsedPeak) ? parsedPeak : 0;
  const requiredKp = getRequiredKpForMlat(mlat);

  const getState = (id) => VISUAL_LANGUAGE_CONFIG['Aurora Status'].states.find((s) => s.id === id);

  if (
    kp >= Math.max(requiredKp, 5) ||
    (bz <= CONFIG.THRESHOLDS.BZ_SEVERE && speed >= 450) ||
    (bz <= -12 && speed >= 550)
  ) {
    const s = getState('STORM_ACTIVE');
    return {
      status: isNight ? s.label : 'STORM (Day)',
      detail: isNight ? s.detail : 'Severe storm active in daylight — watch for dusk.',
      color: STATUS_COLORS[s.color],
      glow: s.glow,
      req: requiredKp,
    };
  }
  if (
    kp >= requiredKp ||
    (bz <= -7 && speed >= 450 && (density === null || density >= 2)) ||
    (kp >= requiredKp - 1 && bz <= CONFIG.THRESHOLDS.BZ_ACTIVE && (density === null || density >= 2))
  ) {
    const s = getState('ACTIVE');
    return {
      status: isNight ? s.label : 'ACTIVE (Day)',
      detail: isNight ? s.detail : 'Active coupling in daylight — watch for dusk.',
      color: STATUS_COLORS[s.color],
      glow: s.glow,
      req: requiredKp,
    };
  }
  if (fPeak >= requiredKp) {
    const s = getState('CHARGING');
    return {
      status: isNight ? s.label : 'CHARGING (Day)',
      detail: `Forecast hits Kp ${fPeak.toFixed(1)} tonight (need ≥ ${requiredKp}).`,
      color: STATUS_COLORS[s.color],
      glow: '',
      req: requiredKp,
    };
  }
  if (bz <= CONFIG.THRESHOLDS.BZ_ACTIVE || (speed >= CONFIG.THRESHOLDS.WIND_FAST && bz < -2)) {
    const s = getState('BUILDING');
    return {
      status: isNight ? s.label : 'BUILDING (Day)',
      detail: isNight ? 'Southward Bz coupling — monitoring for oval expansion.' : 'Southward Bz building in daylight — watch for dusk.',
      color: STATUS_COLORS[s.color],
      glow: '',
      req: requiredKp,
    };
  }
  if (kp >= requiredKp - CONFIG.THRESHOLDS.KP_WATCH_BUFFER) {
    const s = getState('WATCH');
    return {
      status: isNight ? s.label : 'WATCH (Day)',
      detail: `Kp ${kp.toFixed(1)} approaching your Kp ${requiredKp} threshold.`,
      color: STATUS_COLORS[s.color],
      glow: '',
      req: requiredKp,
    };
  }
  const s = getState(isNight ? 'UNLIKELY' : 'DAYLIGHT');
  return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: '', req: requiredKp };
}

function _formatDarkWindowPill(celestial, now, timezone) {
  if (!celestial) return '';
  const nowDate = now instanceof Date && !isNaN(now.getTime()) ? now : new Date();
  const nowMs = nowDate.getTime();
  const maxLookaheadMs = 18 * 3600000;

  if (celestial.isNight) {
    const rawDawn = celestial.times?.dawn;
    const dawnDate = rawDawn instanceof Date ? rawDawn : rawDawn ? new Date(rawDawn) : null;
    const label =
      dawnDate && !isNaN(dawnDate.getTime()) && dawnDate.getTime() > nowMs && dawnDate.getTime() - nowMs <= maxLookaheadMs
        ? `Dark Now • til ${formatTimeForZone(dawnDate, timezone)}`
        : 'Dark Now';
    return `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono border border-indigo-700/70 bg-indigo-950/40 text-indigo-300">${escapeHtml(label)}</span>`;
  }

  const rawDusk = celestial.times?.dusk || celestial.times?.sunset;
  const duskDate = rawDusk instanceof Date ? rawDusk : rawDusk ? new Date(rawDusk) : null;
  if (duskDate && !isNaN(duskDate.getTime())) {
    const diffMs = duskDate.getTime() - nowMs;
    if (diffMs > 0 && diffMs <= maxLookaheadMs) {
      const totalMins = Math.max(1, Math.round(diffMs / 60000));
      const hrs = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      const durText = hrs > 0 ? (mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`) : `${mins}m`;
      const duskStr = formatTimeForZone(duskDate, timezone);
      return `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono border border-slate-700 bg-slate-900/70 text-slate-300">${escapeHtml(`Dark in ${durText} (${duskStr})`)}</span>`;
    }
  }
  return '';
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
  updateCmeCountdownOnly(cmeData, now = new Date()) {
    const timerEl = document.getElementById('cme-countdown-timer');
    if (!timerEl || !cmeData || !cmeData.arrivalTime) return;
    const radarState = computeCmeRadarState(cmeData, now);
    const { text, color } = _computeCountdownText(cmeData.arrivalTime, now, radarState?.phase || null);
    timerEl.textContent = text;
    timerEl.className = `${color} font-mono text-xl font-bold tracking-wider`;
  },

  renderTacticalHUD(
    data,
    cmeData,
    geomagneticLat,
    isSimulationMode = false,
    timezone = 'UTC',
    now = new Date(),
    weatherState = null,
    auroraState = null,
    strategicCme = null
  ) {
    const container = document.getElementById('tactical-hud-container');
    const mlatDisplay = document.getElementById('mlat-display');
    const cardEl = document.getElementById('aurora-status-card');
    const cmeReadout = document.getElementById('cme-tactical-readout');

    const isCurrentValid = (val) => val !== null && !isNaN(val);
    const latestValid = data.latestValid || {};

    const displayBz = isCurrentValid(data.bz) ? data.bz : latestValid.bz ? latestValid.bz.val : 0;
    const displayBt = isCurrentValid(data.bt) ? data.bt : latestValid.bt ? latestValid.bt.val : 0;
    const displayDensity = isCurrentValid(data.windDensity) ? data.windDensity : latestValid.density ? latestValid.density.val : 0;
    const displaySpeed = isCurrentValid(data.windSpeed) ? data.windSpeed : latestValid.speed ? latestValid.speed.val : 400;
    const isNight = Boolean(data.celestial && data.celestial.isNight);
    const safeMlat = Number.isFinite(geomagneticLat) ? geomagneticLat : 0;

    const pStatus = getPersonalizedAuroraStatus(
      data.kpIndex,
      safeMlat,
      displayBz,
      displaySpeed,
      isNight,
      data.forecastPeakKp || 0,
      displayDensity
    );

    if (mlatDisplay) mlatDisplay.textContent = `Mag. Lat: ${safeMlat.toFixed(1)}°`;
    if (cardEl) {
      SWMViewUtils.resetCardState(cardEl);
      cardEl.classList.add(isSimulationMode ? 'status-card-test' : 'status-card-live');
      if (pStatus.glow) cardEl.classList.add(pStatus.glow);
      cardEl.classList.add(isSimulationMode ? 'card-test' : 'card-live');
    }

    const getValColor = (metric, val) => {
      const color = SWMViewUtils.getStatus(metric, val, val).color;
      if (color === STATUS_COLORS.green || color === STATUS_COLORS.slate) return 'text-slate-200';
      return color.text;
    };
    const getTrendColor = (trendStr) => {
      if (!trendStr) return 'text-slate-500';
      if (/SOUTH|INTENS|ACCEL|FASTER|BUILDING|PEAKING|OVERHEAD|HORIZON|STORM|ACTIVE/.test(trendStr)) return 'text-cyan-300';
      return 'text-slate-500';
    };

    const gScaleStr = SWMViewUtils.getGScale(data.kpIndex).scale;
    const reachLat = Number.isFinite(data.auroraReachLat) ? data.auroraReachLat : 66.5 - 2.2 * (data.kpIndex || 0);
    const absMlat = Math.abs(safeMlat);
    const mlatGap = reachLat - absMlat;
    const hemiDir = safeMlat >= 0 ? 'N' : 'S';
    const reachTag = mlatGap <= 0 ? 'OVERHEAD' : mlatGap <= 4 ? 'HORIZON' : `+${mlatGap.toFixed(1)}° ${hemiDir}`;
    const reachColor = mlatGap <= 0 ? 'text-orange-400' : mlatGap <= 4 ? 'text-yellow-300' : 'text-slate-200';

    const peakLabel = data.tacticalPeak ? data.tacticalPeak.label : 'STEADY';
    const hasForecastPeak = Number.isFinite(data.forecastPeakKp) && data.forecastPeakKp > 0;
    const kpTrend = hasForecastPeak ? `${peakLabel} • PK ${data.forecastPeakKp.toFixed(1)}` : peakLabel;

    const hasDelay = Number.isFinite(data.propagationDelay) && data.propagationDelay > 0;
    const etaVal = hasDelay ? `~${Math.round(data.propagationDelay)} min` : '-- min';
    const arrivalObj = data.predictedArrivalTime?.obj ? new Date(data.predictedArrivalTime.obj) : null;
    const hasArrivalObj = arrivalObj instanceof Date && !isNaN(arrivalObj.getTime());
    const etaTrend = hasArrivalObj ? formatTimeForZone(arrivalObj, timezone) : data.arrivalTrendText || 'NOMINAL';
    const etaColor = !hasDelay
      ? 'text-slate-400'
      : data.propagationDelay <= 35
        ? 'text-orange-400'
        : data.propagationDelay <= 45
          ? 'text-yellow-300'
          : 'text-slate-200';

    const hpiLatest = auroraState?.hpi?.latest || null;
    const rawHpiGw = hpiLatest ? (safeMlat >= 0 ? hpiLatest.northGw : hpiLatest.southGw) : null;
    const hasHpi = Number.isFinite(rawHpiGw);
    const rawHorizonPct = auroraState?.ovation?.horizonPct;
    const hasOvation = Number.isFinite(rawHorizonPct);
    let ovalVal = '--';
    if (hasHpi && hasOvation) ovalVal = `${Math.round(rawHpiGw)} GW • ${Math.round(rawHorizonPct)}%`;
    else if (hasHpi) ovalVal = `${Math.round(rawHpiGw)} GW`;
    else if (hasOvation) ovalVal = `${Math.round(rawHorizonPct)}% Hor.`;

    let ovalTag = 'QUIET';
    if (!hasHpi && hasOvation) {
      ovalTag = rawHorizonPct >= 30 ? 'STORM' : rawHorizonPct >= 10 ? 'ACTIVE' : 'OVATION';
    } else if (hasHpi || hasOvation) {
      const gw = hasHpi ? rawHpiGw : 0;
      const pct = hasOvation ? rawHorizonPct : 0;
      if (gw >= 50 || pct >= 30) ovalTag = 'STORM';
      else if (gw >= 30 || pct >= 10) ovalTag = 'ACTIVE';
      else ovalTag = 'QUIET';
    }
    const ovalColor =
      (hasHpi && rawHpiGw >= 50) || (hasOvation && rawHorizonPct >= 30)
        ? 'text-orange-400'
        : (hasHpi && rawHpiGw >= 30) || (hasOvation && rawHorizonPct >= 10)
          ? 'text-yellow-300'
          : 'text-slate-200';

    const rows = [
      { label: 'AURORA MLAT', val: `${reachLat.toFixed(1)}°M`, trend: reachTag, valColor: reachColor, trendColor: getTrendColor(reachTag) },
      { label: 'KP INDEX', val: `${(data.kpIndex || 0).toFixed(2)} ${gScaleStr}`, trend: kpTrend, valColor: getValColor('Kp Index', data.kpIndex), trendColor: getTrendColor(kpTrend) },
      { label: 'BZ (IMF)', val: `${displayBz.toFixed(2)} nT`, trend: data.bzTrendText || 'STEADY', valColor: getValColor('Bz (IMF)', displayBz), trendColor: getTrendColor(data.bzTrendText) },
      { label: 'BT (TOT)', val: `${displayBt.toFixed(1)} nT`, trend: data.btTrendText || 'STEADY', valColor: getValColor('Bt (Total IMF)', displayBt), trendColor: getTrendColor(data.btTrendText) },
      { label: 'SPEED', val: `${displaySpeed.toFixed(0)} km/s`, trend: data.speedTrendText || 'STEADY', valColor: getValColor('Solar Wind Speed', displaySpeed), trendColor: getTrendColor(data.speedTrendText) },
      { label: 'DENSITY', val: `${displayDensity.toFixed(1)} p/cc`, trend: data.densityTrendText || 'STEADY', valColor: getValColor('Solar Wind Density', displayDensity), trendColor: getTrendColor(data.densityTrendText) },
      { label: 'L1 → EARTH', val: etaVal, trend: etaTrend, valColor: etaColor, trendColor: getTrendColor(etaTrend) },
      { label: 'AURORA OVAL', val: ovalVal, trend: ovalTag, valColor: ovalColor, trendColor: getTrendColor(ovalTag) },
    ];

    const gridHTML = rows
      .map(
        (r) => `
      <div class="grid grid-cols-[62%_38%] gap-1 text-sm border-b border-gray-800 py-0.5 last:border-0">
        <div class="font-bold text-gray-400 uppercase text-left truncate">
          ${escapeHtml(r.label)}
          ${r.trend ? `<span class="${r.trendColor} text-[10px] ml-1 opacity-90">[${escapeHtml(r.trend)}]</span>` : ''}
        </div>
        <div class="font-mono font-bold ${r.valColor} text-right truncate">${escapeHtml(r.val)}</div>
      </div>`
      )
      .join('');

    if (container) {
      let skyBadgeHtml = '';
      if (weatherState && !weatherState.isStale && weatherState.currentWeather) {
        const clouds = Math.round(weatherState.currentWeather.cloud_cover ?? 0);
        const wStatus = weatherState.rating?.status || 'slate';
        const wColor = STATUS_COLORS[wStatus] || STATUS_COLORS.slate;
        let skyText = weatherState.manualReport
          ? `Sky: ${weatherState.manualReport.shortLabel} (Manual)`
          : clouds <= 10
            ? `Sky: Clear (${clouds}%)`
            : `Sky: ${clouds}% Clouds`;
        const obs = weatherState.observedStation;
        if (!weatherState.manualReport && obs && !obs.isAged && weatherState.nwsDiscrepancy?.diverges) {
          const obsTag = obs.hasPrecip ? 'Precip' : obs.cloudCode || `${Math.round(obs.cloudCoverPct)}%`;
          skyText += ` • ${obs.stationId}: ${obsTag}`;
        }
        const trendPoints = weatherState.next12hClouds || weatherState.forecastArray;
        const clearing =
          weatherState.clearing ||
          (Array.isArray(trendPoints) && trendPoints.length > 0
            ? computeClearingSummary(weatherState.currentWeather, trendPoints)
            : null);
        if (clearing?.status === 'CLEARING' && clearing.clearTime) {
          skyText += ` • Clears ~${formatTimeForZone(clearing.clearTime, timezone)}`;
        } else if (clearing?.status === 'CLEAR_UNTIL' && clearing.untilTime) {
          skyText += ` • til ~${formatTimeForZone(clearing.untilTime, timezone)}`;
        }
        skyBadgeHtml = `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono border border-gray-700 bg-gray-900/70 ${wColor.text}">${escapeHtml(skyText)}</span>`;
      }
      const reqKpHtml = `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono border border-cyan-800/70 bg-cyan-950/40 text-cyan-300">Need Kp ≥ ${escapeHtml(pStatus.req)}</span>`;
      const darkPillHtml = _formatDarkWindowPill(data.celestial, now, timezone);
      let moonBadgeHtml = '';
      if (
        data.celestial &&
        Number.isFinite(data.celestial.moonAltitude) &&
        data.celestial.moonAltitude > 0 &&
        Number.isFinite(data.celestial.moonIllumination) &&
        data.celestial.moonIllumination >= 0.65
      ) {
        const moonPct = Math.round(data.celestial.moonIllumination * 100);
        moonBadgeHtml = `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono border border-amber-800/70 bg-amber-950/30 text-amber-300">Moon ${moonPct}% Up</span>`;
      }

      container.innerHTML = `
        <div class="mb-2">
          <h1 class="text-2xl font-extrabold ${pStatus.color.text} leading-none">${escapeHtml(pStatus.status)}</h1>
          <div class="text-[10px] text-gray-400 mt-1">${escapeHtml(pStatus.detail)}</div>
          <div class="flex flex-wrap items-center gap-1.5 mt-1.5">${reqKpHtml}${darkPillHtml}${skyBadgeHtml}${moonBadgeHtml}</div>
        </div>
        <div class="w-full bg-gray-900/40 rounded p-0">
          <div class="text-xs-caps font-bold text-blue-400 mb-1 border-b border-gray-700 pb-1">L1 &amp; AURORA TELEMETRY</div>
          ${gridHTML}
        </div>
      `;
    }

    if (cmeReadout) {
      const effectiveNow = isSimulationMode && data.solarTimestamp ? new Date(data.solarTimestamp) : now;
      let activeCme = null;
      let lastPastCme = null;

      if (isSimulationMode) {
        activeCme = cmeData || null;
      } else if (strategicCme && ('active' in strategicCme || 'lastPast' in strategicCme)) {
        activeCme = strategicCme.active || null;
        lastPastCme = strategicCme.lastPast || null;
      } else if (cmeData) {
        const rs = computeCmeRadarState(cmeData, effectiveNow);
        const rsPhase = rs?.phase || null;
        if (rs?.isHit && (rsPhase === 'IN_TRANSIT' || rsPhase === 'IMPACTING' || rsPhase === 'PRE_ERUPTION')) {
          activeCme = cmeData;
        } else if (rs?.isHit) {
          lastPastCme = cmeData;
        }
      }

      if (!activeCme) {
        let pastRefHtml = '';
        if (lastPastCme && lastPastCme.arrivalTime) {
          const lastArr = new Date(lastPastCme.arrivalTime);
          if (!isNaN(lastArr.getTime())) {
            const ageHrs = Math.max(1, Math.floor((effectiveNow.getTime() - lastArr.getTime()) / 3600000));
            const shortType = _sanitizeType(lastPastCme.impactType || 'HIT');
            const prettyType = shortType.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
            pastRefHtml = `<div class="text-[11px] text-slate-500 mt-1">Last Earth-directed: ${escapeHtml(formatShortDate(lastArr, timezone))} (${ageHrs}h ago &bull; ${escapeHtml(prettyType)})</div>`;
          }
        }
        cmeReadout.innerHTML = `
          <div class="flex items-center justify-between border-b border-gray-700 pb-1 mb-1.5">
            <div class="text-xs-caps font-bold text-slate-400">CME WATCH</div>
            <span class="px-1.5 py-0.5 rounded text-[10px] font-mono border border-emerald-800/70 bg-emerald-950/40 text-emerald-300">NO INBOUND</span>
          </div>
          <div class="text-xs text-slate-400">No Earth-directed CMEs currently in transit.</div>
          ${pastRefHtml}
        `;
      } else {
        const radarState = computeCmeRadarState(activeCme, effectiveNow);
        const phase = radarState?.phase || null;
        let cmeHeaderLabel = 'INBOUND CME';
        let cmeHeaderColor = 'text-blue-400';
        if (phase === 'IMPACTING') {
          cmeHeaderLabel = 'IMPACTING NOW';
          cmeHeaderColor = 'text-red-400';
        } else if (phase === 'PASSED') {
          cmeHeaderLabel = 'PAST CME';
          cmeHeaderColor = 'text-slate-400';
        } else if (phase === 'PASSING') {
          cmeHeaderLabel = 'PASSING CME';
          cmeHeaderColor = 'text-slate-400';
        } else if (phase === 'PRE_ERUPTION') {
          cmeHeaderLabel = 'UPCOMING CME';
          cmeHeaderColor = 'text-blue-400';
        }
        const cd = _computeCountdownText(activeCme.arrivalTime, effectiveNow, phase);
        const timerHtml = `<span id="cme-countdown-timer" class="${cd.color} font-mono text-xl font-bold tracking-wider">${escapeHtml(cd.text)}</span>`;
        const arrivalStr = activeCme.arrivalTime ? formatShortDate(new Date(activeCme.arrivalTime), timezone) : 'Calculating...';
        const rawType = activeCme.impactType || 'UNKNOWN';
        const shortType = _sanitizeType(rawType);

        let typeColor = 'text-gray-400';
        if (rawType.includes('DIRECT')) typeColor = 'text-red-500';
        else if (rawType.includes('GLANCING')) typeColor = 'text-orange-500';
        else if (rawType.includes('MISS')) typeColor = 'text-blue-400';
        else if (rawType.includes('HIT')) typeColor = 'text-yellow-400';

        const speed = activeCme.speed ? Math.round(activeCme.speed) : '--';
        const kpVal = activeCme.forecast ? activeCme.forecast.kpMax || activeCme.forecast.kpMin || 0 : 0;
        const gScaleInfo = SWMViewUtils.getGScale(kpVal);
        const kpColor = gScaleInfo.hex ? `style="color:${gScaleInfo.hex}"` : `class="${gScaleInfo.colorClass}"`;

        const getSpanningRow = (label, valueHTML, isLast = false) => `
          <div class="grid grid-cols-[38%_62%] gap-1 text-sm ${isLast ? 'border-b-0' : 'border-b border-gray-800'} py-0.5">
            <div class="font-bold text-gray-400 uppercase text-left text-sm truncate">${label}</div>
            <div class="font-mono font-bold text-gray-200 text-right text-sm truncate">${valueHTML}</div>
          </div>
        `;

        let noteHtml = '';
        if (activeCme.note) {
          const snippet = `${activeCme.note.substring(0, 100)}${activeCme.note.length > 100 ? '...' : ''}`;
          noteHtml = `<div class="mt-2 text-[10px] text-gray-400 italic leading-tight border-t border-gray-800 pt-1">${escapeHtml(snippet)}</div>`;
        }

        cmeReadout.innerHTML = `
          <div class="flex justify-between items-end mb-1 border-b border-gray-700 pb-1">
            <div class="text-xs-caps font-bold ${cmeHeaderColor}">${cmeHeaderLabel}</div>
            ${timerHtml}
          </div>
          <div class="w-full bg-gray-900/40 rounded p-0">
            ${getSpanningRow('ARRIVE', escapeHtml(arrivalStr))}
            ${getSpanningRow('TYPE', `<span class="${typeColor} border-b border-gray-600 border-dotted cursor-help" title="${escapeHtml(rawType)}">${escapeHtml(shortType)}</span>`)}
            ${getSpanningRow('SPEED', `<span class="text-gray-200">${escapeHtml(speed)} km/s</span>`)}
            ${getSpanningRow('PEAK FCST', `<span ${kpColor}>${kpVal.toFixed(2)} ${escapeHtml(gScaleInfo.scale)}</span>`, true)}
          </div>
          ${noteHtml}
        `;
      }
    }
  },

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
