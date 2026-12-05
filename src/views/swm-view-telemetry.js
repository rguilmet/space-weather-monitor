import SunCalc from 'suncalc';
import { CONFIG, SPARKLINE_CONFIG, STATUS_COLORS, VISUAL_LANGUAGE_CONFIG } from '../config/swm-config.js';
import { escapeHtml } from '../utils/sanitize.js';
import { formatShortDate, formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

function _sanitizeType(rawType) {
  if (!rawType) return 'UNKNOWN';
  return rawType.replace(/\s*\(.*?\)\s*/g, '').trim();
}

function _fluxToPercent(flux) {
  if (!flux || flux <= 0) return 0;
  const pct = ((Math.log10(flux) - -8) / (-3 - -8)) * 100;
  return Math.max(0, Math.min(100, pct));
}

function _getSolarColorInfo(cls) {
  if (!cls) return { hex: '#94a3b8', text: 'text-gray-400', bg: 'bg-gray-500' };
  if (cls.startsWith('X')) return { hex: '#f87171', text: 'text-red-400', bg: 'bg-red-500' };
  if (cls.startsWith('M')) return { hex: '#fb923c', text: 'text-orange-400', bg: 'bg-orange-500' };
  if (cls.startsWith('C')) return { hex: '#facc15', text: 'text-yellow-400', bg: 'bg-yellow-400' };
  if (cls.startsWith('B')) return { hex: '#60a5fa', text: 'text-blue-400', bg: 'bg-blue-500' };
  return { hex: '#3b82f6', text: 'text-blue-500', bg: 'bg-blue-500' };
}

function _computeCountdownText(arrivalTime, now) {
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
  if (isPast) color = 'text-red-500';
  else if (hrs < 6) color = 'text-orange-400';
  return { text: `${sign}${pad(hrs)}:${pad(mins)}`, color };
}

export function downsampleMinMax(data, targetBuckets = 150) {
  if (!Array.isArray(data) || data.length <= targetBuckets * 2) return data || [];
  const sampled = [];
  const step = data.length / targetBuckets;
  for (let i = 0; i < targetBuckets; i++) {
    const startIdx = Math.floor(i * step);
    const endIdx = Math.min(data.length, Math.floor((i + 1) * step));
    if (startIdx >= endIdx) continue;
    let minVal = Infinity;
    let maxVal = -Infinity;
    let minIdx = startIdx;
    let maxIdx = startIdx;
    for (let k = startIdx; k < endIdx; k++) {
      const v = data[k];
      if (v < minVal) {
        minVal = v;
        minIdx = k;
      }
      if (v > maxVal) {
        maxVal = v;
        maxIdx = k;
      }
    }
    if (minIdx === maxIdx) {
      sampled.push(minVal);
    } else if (minIdx < maxIdx) {
      sampled.push(minVal, maxVal);
    } else {
      sampled.push(maxVal, minVal);
    }
  }
  return sampled;
}

export function generateSparklineSVG(data, color, title, fixedMin = null, fixedMax = null, metricKey = '') {
  if (!Array.isArray(data) || data.length < 2) return '';

  const sampledData = downsampleMinMax(data, 150);

  const config = SPARKLINE_CONFIG[metricKey];
  let min = Math.min(...sampledData);
  let max = Math.max(...sampledData);
  if (config) {
    min = config.min;
    max = config.max;
  } else if (fixedMin !== null && fixedMax !== null) {
    min = fixedMin;
    max = fixedMax;
  }

  const range = max - min || 1;
  const viewW = 300;
  const viewH = 100;
  const padding = 10;
  const drawH = viewH - padding * 2;

  let bandsSVG = '';
  if (config && config.bands) {
    for (const band of config.bands) {
      const bMax = Math.min(max, band.max);
      const bMin = Math.max(min, band.min);
      if (bMax > bMin) {
        const y1 = viewH - padding - ((bMax - min) / range) * drawH;
        const y2 = viewH - padding - ((bMin - min) / range) * drawH;
        bandsSVG += `<rect x="0" y="${y1}" width="${viewW}" height="${Math.abs(y2 - y1)}" fill="${band.color}" opacity="${band.opacity}" />`;
      }
    }
  }

  const pts = sampledData
    .map((v, i) => {
      const x = (i / (sampledData.length - 1)) * viewW;
      const clampedV = Math.max(min, Math.min(max, v));
      const y = viewH - padding - ((clampedV - min) / range) * drawH;
      return `${x},${y}`;
    })
    .join(' ');

  let thresholdLine = '';
  if (config && config.threshold) {
    const tY = viewH - padding - ((config.threshold - min) / range) * drawH;
    thresholdLine = `<line x1="0" y1="${tY}" x2="${viewW}" y2="${tY}" stroke="#ffffff" stroke-width="0.5" stroke-dasharray="2,2" opacity="0.5" />`;
  }

  return `<div class="sparkline-container mb-4"><p class="text-xs-caps text-gray-400 mb-1">${escapeHtml(title)}</p><svg width="100%" height="100%" viewBox="0 0 300 100" preserveAspectRatio="none">${bandsSVG}${thresholdLine}<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts}"/></svg></div>`;
}

function generateKpBarChartSVG(historyData, currentTimestamp, userLocation, timezone) {
  if (!Array.isArray(historyData) || historyData.length === 0) return '';

  let nowIdx = -1;
  if (currentTimestamp) {
    nowIdx = historyData.findIndex((d) => {
      if (!d || !d.time) return false;
      const start = d.time.getTime();
      return currentTimestamp.getTime() >= start && currentTimestamp.getTime() < start + 10800000;
    });
  }
  if (nowIdx === -1) nowIdx = historyData.length - 1;

  const viewW = 300;
  const drawH = 100;
  const barSlot = viewW / 24;
  const barW = barSlot - 1;

  let bars = '';
  let strip = '';
  let textLabels = '';

  const getStripColor = (time) => {
    if (!userLocation || !Number.isFinite(userLocation.latitude)) return '#475569';
    const altDeg = SunCalc.getPosition(time, userLocation.latitude, userLocation.longitude).altitude * (180 / Math.PI);
    if (altDeg > 6) return '#facc15';
    if (altDeg > 0) return '#fb923c';
    if (altDeg > -6) return '#94a3b8';
    if (altDeg > -12) return '#475569';
    if (altDeg > -18) return '#1e293b';
    return '#090d16';
  };

  const fixedNowSlot = 7;
  for (let i = 0; i < 24; i++) {
    const d = historyData[nowIdx - fixedNowSlot + i];
    if (!d) continue;
    const x = i * barSlot;
    const safeH = Math.max(4, (d.kp / 9) * drawH);
    const y = drawH - safeH;
    const color = SWMViewUtils.getKpColorRGB(d.kp);
    const opacity = d.observed === 'observed' ? 1.0 : d.observed === 'estimated' ? 0.8 : 0.5;
    bars += `<rect x="${x}" y="${y}" width="${barW}" height="${safeH}" fill="${color}" opacity="${opacity}" />`;

    if (d.time) {
      strip += `<rect x="${x}" y="102" width="${barW}" height="6" fill="${getStripColor(d.time)}" />`;
    }
    if (i === 0 && d.time) {
      textLabels += `<text x="${x}" y="124" fill="#9ca3af" font-size="8" text-anchor="start">${escapeHtml(formatShortDate(d.time, timezone))}</text>`;
    }
    if (i === 23 && d.time) {
      textLabels += `<text x="${x + barW}" y="124" fill="#9ca3af" font-size="8" text-anchor="end">${escapeHtml(formatShortDate(d.time, timezone))}</text>`;
    }
  }

  const mx = fixedNowSlot * barSlot + barW / 2;
  const marker = `<polygon points="${mx},102 ${mx + 5},112 ${mx - 5},112" fill="#22d3ee" stroke="black" stroke-width="1" />`;
  textLabels += `<text x="${mx}" y="124" fill="#22d3ee" font-size="8" text-anchor="middle" font-weight="bold">NOW</text>`;

  return `<div class="sparkline-container"><p class="text-xs-caps text-gray-400 mb-1">3-Day Trend (Forecast View)</p><svg width="100%" height="100%" viewBox="0 0 300 160" preserveAspectRatio="none">${bars}${strip}${marker}${textLabels}</svg></div>`;
}

export function computeFlareDialCoords(flux, { cx = 40, cy = 35, r = 35 } = {}) {
  const pct = _fluxToPercent(flux);
  const rad = Math.PI * (1 - pct / 100);
  const ax = cx + r * Math.cos(rad);
  const ay = cy - r * Math.sin(rad);
  const nx = cx + (r - 4) * Math.cos(rad);
  const ny = cy - (r - 4) * Math.sin(rad);
  return { pct, cx, cy, r, ax, ay, nx, ny };
}

function generateFlareDialSVG(flux, cls) {
  const { cx, cy, r, ax, ay, nx, ny } = computeFlareDialCoords(flux);
  const trackPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const activePath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${ax.toFixed(2)} ${ay.toFixed(2)}`;
  const colorInfo = _getSolarColorInfo(cls);

  return `
    <svg viewBox="0 0 80 40" class="w-16 h-8 opacity-90">
      <path d="${trackPath}" fill="none" stroke="#334155" stroke-width="5" stroke-linecap="round" />
      <path d="${activePath}" fill="none" stroke="${colorInfo.hex}" stroke-width="5" stroke-linecap="round" />
      <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(2)}" y2="${ny.toFixed(2)}" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" />
      <circle cx="${cx}" cy="${cy}" r="2.5" fill="#ffffff" />
    </svg>
  `;
}

export function getPersonalizedAuroraStatus(currentKp, mlat, currentBz, _solarSpeed, isNight, forecastPeak) {
  const lat = Math.abs(parseFloat(mlat));
  const kp = parseFloat(currentKp);
  const bz = parseFloat(currentBz);
  let requiredKp = 9;
  const threshold = CONFIG.THRESHOLDS.KP_LATITUDE.find((t) => lat >= t.lat);
  if (threshold) requiredKp = threshold.kp;
  else if (lat >= 40) requiredKp = 7;

  const getState = (id) => VISUAL_LANGUAGE_CONFIG['Aurora Status'].states.find((s) => s.id === id);

  if (kp >= Math.max(requiredKp, 5) || bz < CONFIG.THRESHOLDS.BZ_SEVERE) {
    const s = getState('STORM_ACTIVE');
    return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp };
  }
  if (kp >= requiredKp || bz < CONFIG.THRESHOLDS.BZ_ACTIVE) {
    const s = getState('ACTIVE');
    const label = isNight ? s.label : 'ACTIVE (Day)';
    return {
      status: label,
      detail: isNight ? s.detail : 'Conditions active (Sunlight interference).',
      color: STATUS_COLORS[s.color],
      glow: s.glow,
      req: requiredKp,
    };
  }
  if (forecastPeak >= requiredKp) {
    const s = getState('CHARGING');
    return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp };
  }
  if (kp >= requiredKp - CONFIG.THRESHOLDS.KP_WATCH_BUFFER) {
    const s = getState('WATCH');
    return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp };
  }
  const s = getState(isNight ? 'UNLIKELY' : 'DAYLIGHT');
  return { status: s.label, detail: s.detail, color: STATUS_COLORS[s.color], glow: s.glow, req: requiredKp };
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
    const { text, color } = _computeCountdownText(cmeData.arrivalTime, now);
    timerEl.textContent = text;
    timerEl.className = `${color} font-mono text-xl font-bold tracking-wider`;
  },

  renderTacticalHUD(data, cmeData, geomagneticLat, isSimulationMode = false, timezone = 'UTC', now = new Date()) {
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
    const displayTemp = isCurrentValid(data.windTemp) ? data.windTemp : latestValid.temp ? latestValid.temp.val : 0;
    const isNight = Boolean(data.celestial && data.celestial.isNight);

    const pStatus = getPersonalizedAuroraStatus(
      data.kpIndex,
      geomagneticLat,
      displayBz,
      displaySpeed,
      isNight,
      data.forecastPeakKp || 0
    );

    if (mlatDisplay) mlatDisplay.textContent = `Mag. Lat: ${geomagneticLat.toFixed(1)}°`;
    if (cardEl) {
      SWMViewUtils.resetCardState(cardEl);
      cardEl.classList.add(isSimulationMode ? 'status-card-test' : 'status-card-live');
      if (pStatus.glow) cardEl.classList.add(pStatus.glow);
      cardEl.classList.add(isSimulationMode ? 'card-test' : 'card-live');
    }

    const getStatusColor = (metric, val) => SWMViewUtils.getStatus(metric, val, val).color.text;
    const getTrendColor = (trendStr) => {
      if (!trendStr) return 'text-gray-400';
      if (/SOUTH|INTENS|ACCEL|FASTER|BUILDING|PEAKING|HEATING/.test(trendStr)) return 'text-green-400';
      if (/NORTH|WEAK|SLOW|DELAY|SUBSIDING|COOLING/.test(trendStr)) return 'text-red-400';
      return 'text-gray-400';
    };

    const gScaleStr = SWMViewUtils.getGScale(data.kpIndex).scale;
    const rows = [
      { label: 'MAG LAT', val: `${geomagneticLat.toFixed(1)}°`, trend: '', valColor: 'text-green-400', trendColor: 'text-green-400' },
      { label: 'KP INDEX', val: `${(data.kpIndex || 0).toFixed(2)} ${gScaleStr}`, trend: data.tacticalPeak ? data.tacticalPeak.label : 'STEADY', valColor: getStatusColor('Kp Index', data.kpIndex), trendColor: getTrendColor(data.tacticalPeak ? data.tacticalPeak.label : 'STEADY') },
      { label: 'BZ (IMF)', val: `${displayBz.toFixed(2)} nT`, trend: data.bzTrendText || 'STEADY', valColor: getStatusColor('Bz (IMF)', displayBz), trendColor: getTrendColor(data.bzTrendText) },
      { label: 'BT (TOT)', val: `${displayBt.toFixed(1)} nT`, trend: data.btTrendText || 'STEADY', valColor: getStatusColor('Bt (Total IMF)', displayBt), trendColor: getTrendColor(data.btTrendText) },
      { label: 'SPEED', val: `${displaySpeed.toFixed(0)} km/s`, trend: data.speedTrendText || 'STEADY', valColor: getStatusColor('Solar Wind Speed', displaySpeed), trendColor: getTrendColor(data.speedTrendText) },
      { label: 'DENSITY', val: `${displayDensity.toFixed(1)} p/cc`, trend: data.densityTrendText || 'STEADY', valColor: getStatusColor('Solar Wind Density', displayDensity), trendColor: getTrendColor(data.densityTrendText) },
      { label: 'TEMP', val: `${Math.round(displayTemp).toLocaleString()} K`, trend: data.tempTrendText || 'STEADY', valColor: getStatusColor('Solar Wind Temperature', displayTemp), trendColor: getTrendColor(data.tempTrendText) },
    ];

    const gridHTML = rows
      .map(
        (r) => `
      <div class="grid grid-cols-[65%_35%] gap-1 text-sm border-b border-gray-800 py-0.5 last:border-0">
        <div class="font-bold text-gray-400 uppercase text-left truncate">
          ${escapeHtml(r.label)}
          ${r.trend ? `<span class="${r.trendColor} text-[10px] ml-1 opacity-90">[${escapeHtml(r.trend)}]</span>` : ''}
        </div>
        <div class="font-mono font-bold ${r.valColor} text-right">${escapeHtml(r.val)}</div>
      </div>`
      )
      .join('');

    if (container) {
      container.innerHTML = `
        <div class="mb-2">
          <h1 class="text-2xl font-extrabold ${pStatus.color.text} leading-none">${escapeHtml(pStatus.status)}</h1>
          <div class="text-[10px] text-gray-400 mt-1">${escapeHtml(pStatus.detail)}</div>
        </div>
        <div class="w-full bg-gray-900/40 rounded p-0">
          <div class="text-xs-caps font-bold text-blue-400 mb-1 border-b border-gray-700 pb-1">L1 CURRENT DATA</div>
          ${gridHTML}
        </div>
      `;
    }

    if (cmeReadout) {
      if (!cmeData) {
        cmeReadout.innerHTML = `
          <div class="text-xs-caps text-gray-400 mb-1 font-bold">STRATEGIC SCAN</div>
          <div class="text-xs text-gray-600 italic">No inbound threats detected. System monitoring...</div>
        `;
      } else {
        const effectiveNow = isSimulationMode && data.solarTimestamp ? new Date(data.solarTimestamp) : now;
        const cd = _computeCountdownText(cmeData.arrivalTime, effectiveNow);
        const timerHtml = `<span id="cme-countdown-timer" class="${cd.color} font-mono text-xl font-bold tracking-wider">${escapeHtml(cd.text)}</span>`;
        const arrivalStr = cmeData.arrivalTime ? formatShortDate(new Date(cmeData.arrivalTime), timezone) : 'Calculating...';
        const rawType = cmeData.impactType || 'UNKNOWN';
        const shortType = _sanitizeType(rawType);

        let typeColor = 'text-gray-400';
        if (rawType.includes('DIRECT')) typeColor = 'text-red-500';
        else if (rawType.includes('GLANCING')) typeColor = 'text-orange-500';
        else if (rawType.includes('MISS')) typeColor = 'text-blue-400';
        else if (rawType.includes('HIT')) typeColor = 'text-yellow-400';

        const speed = cmeData.speed ? Math.round(cmeData.speed) : '--';
        const kpVal = cmeData.forecast ? cmeData.forecast.kpMax || cmeData.forecast.kpMin || 0 : 0;
        const gScaleInfo = SWMViewUtils.getGScale(kpVal);
        const kpColor = gScaleInfo.hex ? `style="color:${gScaleInfo.hex}"` : `class="${gScaleInfo.colorClass}"`;

        const getSpanningRow = (label, valueHTML, isLast = false) => `
          <div class="grid grid-cols-[35%_65%] gap-1 text-sm ${isLast ? 'border-b-0' : 'border-b border-gray-800'} py-0.5">
            <div class="font-bold text-gray-400 uppercase text-left text-sm truncate">${label}</div>
            <div class="font-mono font-bold text-gray-200 text-right text-sm truncate">${valueHTML}</div>
          </div>
        `;

        let noteHtml = '';
        if (cmeData.note) {
          const snippet = `${cmeData.note.substring(0, 100)}${cmeData.note.length > 100 ? '...' : ''}`;
          noteHtml = `<div class="mt-2 text-[10px] text-gray-400 italic leading-tight border-t border-gray-800 pt-1">${escapeHtml(snippet)}</div>`;
        }

        cmeReadout.innerHTML = `
          <div class="flex justify-between items-end mb-1 border-b border-gray-700 pb-1">
            <div class="text-xs-caps font-bold text-blue-400">INBOUND CME</div>
            ${timerHtml}
          </div>
          <div class="w-full bg-gray-900/40 rounded p-0">
            ${getSpanningRow('ARRIVE', escapeHtml(arrivalStr))}
            ${getSpanningRow('TYPE', `<span class="${typeColor} border-b border-gray-600 border-dotted cursor-help" title="${escapeHtml(rawType)}">${escapeHtml(shortType)}</span>`)}
            ${getSpanningRow('SPEED', `<span class="text-gray-200">${escapeHtml(speed)} km/s</span>`)}
            ${getSpanningRow('FCST', `<span ${kpColor}>${kpVal.toFixed(2)} ${escapeHtml(gScaleInfo.scale)}</span>`, true)}
          </div>
          ${noteHtml}
        `;
      }
    }
  },

  renderKpCard(v, h, s, currentTimestamp, tacticalPeak, { userLocation, timezone = 'UTC', isSimulationMode = false } = {}) {
    let trendOverride = null;
    let badge = '';
    if (tacticalPeak) {
      trendOverride = tacticalPeak.label;
      const timeStr = formatShortDate(new Date(tacticalPeak.time), timezone);
      badge = `<div class="mt-2 text-[10px] font-mono text-yellow-300 border border-yellow-600/50 rounded px-1 py-0.5 bg-yellow-900/20 inline-block">Peak: Kp${tacticalPeak.maxKp.toFixed(2)} @ ${escapeHtml(timeStr)}</div>`;
    }
    const fullDataset = h || [];
    renderDataCard(
      'kp-container',
      'Kp Index',
      v,
      '0-9 Scale',
      fullDataset,
      v,
      s,
      generateKpBarChartSVG(fullDataset, currentTimestamp, userLocation, timezone),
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
    const colorInfo = _getSolarColorInfo(xray.class);

    let borderClass = 'card-live';
    if (isSimulationMode) borderClass = 'card-test';
    else if (xray.class.startsWith('X')) borderClass = 'border-2 border-red-500 bg-red-900/10 shadow-[0_0_10px_rgba(239,68,68,0.2)]';
    else if (xray.class.startsWith('M')) borderClass = 'border-2 border-orange-500 bg-orange-900/10';
    else if (xray.class.startsWith('C')) borderClass = 'border-2 border-yellow-500 bg-yellow-900/10';

    const logVals = (xray.history || []).map((d) => (d.val > 0 ? Math.log10(d.val) : -9));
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
    renderDataCard('bz-container', 'Bz (IMF)', v, 'nT', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Bz (IMF)'), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderBtCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    renderDataCard('bt-container', 'Bt (Total IMF)', v, 'nT', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Bt (Total IMF)'), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderDensityCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    renderDataCard('solar-wind-density-container', 'Solar Wind Density', v, 'p/cc', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Solar Wind Density'), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderSpeedCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    renderDataCard('solar-wind-container', 'Solar Wind Speed', v, 'km/s', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Solar Wind Speed'), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderTempCard(v, h, s, ts, trendLabel, fallback, isSimulationMode = false) {
    const prevVal = Array.isArray(h) && h.length >= 2 ? h[h.length - 2] : v;
    renderDataCard('solar-wind-temp-container', 'Solar Wind Temperature', v, 'Kelvin', h, prevVal, s, generateSparklineSVG(h, STATUS_COLORS.green.hex, '24H HISTORY', null, null, 'Solar Wind Temperature'), ts, trendLabel, '', fallback, isSimulationMode);
  },

  renderArrivalCard(prediction, history, _status = 'live', ts, trendLabel, delayValue, { timezone = 'UTC', isSimulationMode = false } = {}) {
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

      const sparkline = generateSparklineSVG(history, STATUS_COLORS.green.hex, 'Transit Delay Trend', null, null, 'Predicted Arrival Time');
      const borderBg = statusObj.color.bg.replace('bg-', 'border-');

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
