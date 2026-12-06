import SunCalc from 'suncalc';
import { SPARKLINE_CONFIG } from '../config/swm-config.js';
import { escapeHtml } from '../utils/sanitize.js';
import { formatShortDate } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

function _fluxToPercent(flux) {
  if (!flux || flux <= 0) return 0;
  const pct = ((Math.log10(flux) - -8) / (-3 - -8)) * 100;
  return Math.max(0, Math.min(100, pct));
}

export function getSolarColorInfo(cls) {
  if (!cls) return { hex: '#94a3b8', text: 'text-gray-400', bg: 'bg-gray-500' };
  if (cls.startsWith('X')) return { hex: '#f87171', text: 'text-red-400', bg: 'bg-red-500' };
  if (cls.startsWith('M')) return { hex: '#fb923c', text: 'text-orange-400', bg: 'bg-orange-500' };
  if (cls.startsWith('C')) return { hex: '#facc15', text: 'text-yellow-400', bg: 'bg-yellow-400' };
  if (cls.startsWith('B')) return { hex: '#60a5fa', text: 'text-blue-400', bg: 'bg-blue-500' };
  return { hex: '#3b82f6', text: 'text-blue-500', bg: 'bg-blue-500' };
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

function _buildSparklineTicks(metricKey, min, max) {
  if (metricKey === 'Bt (Total IMF)') return [45, 20, 10, 0].map((v) => ({ val: v, label: String(v) }));
  if (metricKey === 'Bz (IMF)') {
    return [
      { val: 25, label: '+25' },
      { val: 0, label: '0' },
      { val: -10, label: '-10' },
      { val: -25, label: '-25' },
    ];
  }
  if (metricKey === 'Solar Wind Speed') return [1000, 700, 500, 200].map((v) => ({ val: v, label: String(v) }));
  if (metricKey === 'Solar Wind Density') return [30, 20, 10, 0].map((v) => ({ val: v, label: String(v) }));
  if (metricKey === 'Solar Wind Temperature') {
    return [
      { val: 800000, label: '800k' },
      { val: 600000, label: '600k' },
      { val: 250000, label: '250k' },
      { val: 10000, label: '10k' },
    ];
  }
  if (metricKey === 'Predicted Arrival Time') return [80, 45, 35, 20].map((v) => ({ val: v, label: `${v}m` }));
  if (min === -8 && max === -3) {
    return [
      { val: -3, label: 'X10' },
      { val: -4, label: 'X1' },
      { val: -5, label: 'M1' },
      { val: -6, label: 'C1' },
      { val: -7, label: 'B1' },
      { val: -8, label: 'A1' },
    ];
  }
  const mid = (min + max) / 2;
  const fmt = (n) => (Math.abs(n) >= 100 ? Math.round(n).toString() : Number(n).toFixed(1));
  return [
    { val: max, label: fmt(max) },
    { val: mid, label: fmt(mid) },
    { val: min, label: fmt(min) },
  ];
}

export function generateSparklineSVG(data, color, title, fixedMin = null, fixedMax = null, metricKey = '', { rangeText = '' } = {}) {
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
  const padding = 6;
  const drawH = viewH - padding * 2;
  const valToY = (v) => viewH - padding - ((Math.max(min, Math.min(max, v)) - min) / range) * drawH;

  let bandsSVG = '';
  if (config && config.bands) {
    for (const band of config.bands) {
      const bMax = Math.min(max, band.max);
      const bMin = Math.max(min, band.min);
      if (bMax > bMin) {
        const y1 = valToY(bMax);
        const y2 = valToY(bMin);
        bandsSVG += `<rect x="0" y="${y1}" width="${viewW}" height="${Math.abs(y2 - y1)}" fill="${band.color}" opacity="${band.opacity}" />`;
      }
    }
  }

  const ticks = _buildSparklineTicks(metricKey, min, max).filter((t) => t.val >= min && t.val <= max);
  const gridSVG = ticks
    .map((t) => {
      const y = valToY(t.val);
      return `<line x1="0" y1="${y.toFixed(1)}" x2="${viewW}" y2="${y.toFixed(1)}" stroke="#475569" stroke-width="0.6" stroke-dasharray="2,3" opacity="0.45" />`;
    })
    .join('');

  const tickOverlayHtml = ticks
    .map((t) => {
      const yPct = (valToY(t.val) / viewH) * 100;
      const clampedTop = Math.max(5, Math.min(91, yPct));
      return `<span class="absolute right-1.5 text-[9px] font-mono text-slate-400/85 leading-none" style="top:${clampedTop.toFixed(1)}%; transform:translateY(-50%);">${escapeHtml(t.label)}</span>`;
    })
    .join('');

  const coords = sampledData.map((v, i) => ({
    x: (i / (sampledData.length - 1)) * viewW,
    y: valToY(v),
  }));
  const pts = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const baselineVal = min < 0 && max > 0 ? 0 : min;
  const baselineY = valToY(baselineVal);
  const areaPts = `0,${baselineY} ${pts} ${viewW},${baselineY}`;

  let thresholdLine = '';
  if (config && config.threshold) {
    const tY = valToY(config.threshold);
    thresholdLine = `<line x1="0" y1="${tY}" x2="${viewW}" y2="${tY}" stroke="#ffffff" stroke-width="0.5" stroke-dasharray="2,2" opacity="0.5" />`;
  }

  const rangeSpan = rangeText ? `<span class="font-mono text-[10px] text-gray-400 normal-case">${escapeHtml(rangeText)}</span>` : '';
  return `<div class="sparkline-container mb-2"><p class="text-xs-caps text-gray-400 mb-1 flex items-center justify-between gap-2"><span>${escapeHtml(title)}</span>${rangeSpan}</p><div class="sparkline-plot-frame relative flex-grow min-h-[112px] w-full rounded-md bg-slate-950/75 border border-slate-800/90 overflow-hidden"><svg class="w-full h-full block" viewBox="0 0 300 100" preserveAspectRatio="none">${bandsSVG}${gridSVG}${thresholdLine}<polygon fill="${color}" fill-opacity="0.12" points="${areaPts}"/><polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts}"/></svg><div class="sparkline-y-ticks pointer-events-none absolute inset-0">${tickOverlayHtml}</div></div></div>`;
}

export function generateKpBarChartSVG(historyData, currentTimestamp, userLocation, timezone, requiredKp = null) {
  if (!Array.isArray(historyData) || historyData.length === 0) return '';

  const SLOT_MS = 3 * 3600000;
  const fixedNowSlot = 7;
  const OBS_RANK = { observed: 3, estimated: 2, predicted: 1 };

  const slotMap = new Map();
  let minSlotMs = Infinity;
  let maxSlotMs = -Infinity;
  for (const entry of historyData) {
    if (!entry?.time) continue;
    const ms = entry.time instanceof Date ? entry.time.getTime() : new Date(entry.time).getTime();
    if (!Number.isFinite(ms)) continue;
    const bucketMs = Math.floor(ms / SLOT_MS) * SLOT_MS;
    const prev = slotMap.get(bucketMs);
    const rank = OBS_RANK[entry.observed] || 0;
    const prevRank = prev ? OBS_RANK[prev.observed] || 0 : -1;
    if (!prev || rank > prevRank) {
      slotMap.set(bucketMs, { ...entry, time: new Date(bucketMs) });
    }
    if (bucketMs < minSlotMs) minSlotMs = bucketMs;
    if (bucketMs > maxSlotMs) maxSlotMs = bucketMs;
  }

  let nowSlotMs = maxSlotMs;
  if (slotMap.size > 0) {
    const rawNowMs =
      currentTimestamp instanceof Date
        ? currentTimestamp.getTime()
        : currentTimestamp
          ? new Date(currentTimestamp).getTime()
          : NaN;
    if (Number.isFinite(rawNowMs)) {
      const exactMatch = historyData.find((d) => {
        if (!d?.time) return false;
        const start = d.time instanceof Date ? d.time.getTime() : new Date(d.time).getTime();
        return Number.isFinite(start) && rawNowMs >= start && rawNowMs < start + SLOT_MS;
      });
      if (exactMatch) {
        const startMs = exactMatch.time instanceof Date ? exactMatch.time.getTime() : new Date(exactMatch.time).getTime();
        nowSlotMs = Math.floor(startMs / SLOT_MS) * SLOT_MS;
      } else if (
        rawNowMs >= minSlotMs - fixedNowSlot * SLOT_MS &&
        rawNowMs <= maxSlotMs + (23 - fixedNowSlot) * SLOT_MS
      ) {
        nowSlotMs = Math.floor(rawNowMs / SLOT_MS) * SLOT_MS;
      } else {
        nowSlotMs = rawNowMs < minSlotMs ? minSlotMs : maxSlotMs;
      }
    }
  }

  const viewW = 300;
  const drawH = 100;
  const barSlot = viewW / 24;
  const barW = barSlot - 1;

  const refGridLines = [3, 6, 9]
    .map((kpLevel) => {
      const gy = drawH - (kpLevel / 9) * drawH;
      return `<line x1="0" y1="${gy.toFixed(1)}" x2="${viewW}" y2="${gy.toFixed(1)}" stroke="#334155" stroke-width="0.6" stroke-dasharray="2,3" opacity="0.55" />`;
    })
    .join('');

  let bars = '';
  let hitTargets = '';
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

  for (let i = 0; i < 24; i++) {
    let slotTime = null;
    let d = null;
    if (slotMap.size > 0) {
      const slotMs = nowSlotMs + (i - fixedNowSlot) * SLOT_MS;
      slotTime = new Date(slotMs);
      d = slotMap.get(slotMs) || null;
    } else {
      d = historyData[historyData.length - 1 - fixedNowSlot + i] || null;
      slotTime = d?.time || null;
    }

    if (!d && !slotTime) continue;

    const x = i * barSlot;
    const xPct = (((x + barW / 2) / viewW) * 100).toFixed(2);
    const timeStr = slotTime ? formatShortDate(slotTime, timezone) : '';

    if (d) {
      const safeH = Math.max(4, (d.kp / 9) * drawH);
      const y = drawH - safeH;
      const color = SWMViewUtils.getKpColorRGB(d.kp);
      const opacity = d.observed === 'observed' ? 1.0 : d.observed === 'estimated' ? 0.8 : 0.5;
      const gScale = SWMViewUtils.getGScale(d.kp).scale;
      const obsLabel = d.observed === 'observed' ? 'Observed' : d.observed === 'estimated' ? 'Estimated' : 'Predicted';
      const titleTxt = `Kp ${d.kp.toFixed(2)} ${gScale}${timeStr ? ` • ${timeStr}` : ''} (${obsLabel})`;

      bars += `<rect class="kp-bar" data-kp-slot="${i}" x="${x}" y="${y}" width="${barW}" height="${safeH}" fill="${color}" opacity="${opacity}" />`;
      hitTargets += `<rect class="kp-bar-hit cursor-pointer" x="${x.toFixed(2)}" y="0" width="${barSlot.toFixed(2)}" height="108" fill="transparent" data-kp-slot="${i}" data-kp-val="${d.kp.toFixed(2)}" data-kp-scale="${escapeHtml(gScale)}" data-kp-time="${escapeHtml(timeStr)}" data-kp-obs="${escapeHtml(obsLabel)}" data-kp-xpct="${xPct}"><title>${escapeHtml(titleTxt)}</title></rect>`;
    } else {
      const gapTitle = `No NOAA data${timeStr ? ` • ${timeStr}` : ''}`;
      bars += `<rect class="kp-bar-gap" data-kp-slot="${i}" x="${x}" y="${drawH - 10}" width="${barW}" height="10" fill="#1e293b" stroke="#475569" stroke-width="0.6" stroke-dasharray="1.5,1.5" opacity="0.7" />`;
      hitTargets += `<rect class="kp-bar-hit cursor-pointer" x="${x.toFixed(2)}" y="0" width="${barSlot.toFixed(2)}" height="108" fill="transparent" data-kp-slot="${i}" data-kp-val="--" data-kp-scale="" data-kp-time="${escapeHtml(timeStr)}" data-kp-obs="No NOAA data" data-kp-xpct="${xPct}"><title>${escapeHtml(gapTitle)}</title></rect>`;
    }

    if (slotTime) {
      strip += `<rect x="${x}" y="102" width="${barW}" height="6" fill="${getStripColor(slotTime)}" />`;
      if (i === 0) {
        textLabels += `<text x="${x}" y="124" fill="#9ca3af" font-size="8" text-anchor="start">${escapeHtml(timeStr)}</text>`;
      }
      if (i === 23) {
        textLabels += `<text x="${x + barW}" y="124" fill="#9ca3af" font-size="8" text-anchor="end">${escapeHtml(timeStr)}</text>`;
      }
    }
  }

  const mx = fixedNowSlot * barSlot + barW / 2;
  const marker = `<polygon points="${mx},102 ${mx + 5},112 ${mx - 5},112" fill="#22d3ee" stroke="black" stroke-width="1" />`;
  textLabels += `<text x="${mx}" y="124" fill="#22d3ee" font-size="8" text-anchor="middle" font-weight="bold">NOW</text>`;

  let reqLineSvg = '';
  if (Number.isFinite(requiredKp) && requiredKp >= 1 && requiredKp <= 9) {
    const reqY = drawH - (requiredKp / 9) * drawH;
    const lblY = Math.max(8, reqY - 2);
    reqLineSvg = `
      <line x1="0" y1="${reqY.toFixed(1)}" x2="${viewW}" y2="${reqY.toFixed(1)}" stroke="#22d3ee" stroke-width="1" stroke-dasharray="3,3" opacity="0.8" />
      <text x="${viewW - 2}" y="${lblY.toFixed(1)}" fill="#22d3ee" font-size="7.5" font-family="monospace" font-weight="bold" text-anchor="end">REQ Kp ${escapeHtml(requiredKp)}</text>
    `;
  }

  const inlineLegendHtml = `
    <span class="inline-flex items-center gap-2.5 text-[9px] font-mono text-gray-400 normal-case">
      <span class="inline-flex items-center gap-1"><span class="inline-block w-2 h-2 rounded-sm" style="background:#facc15"></span>Day</span>
      <span class="inline-flex items-center gap-1"><span class="inline-block w-2 h-2 rounded-sm" style="background:#475569"></span>Twil</span>
      <span class="inline-flex items-center gap-1"><span class="inline-block w-2 h-2 rounded-sm border border-gray-600" style="background:#090d16"></span>Night</span>
    </span>
  `;

  return `<div class="sparkline-container mb-2"><div class="text-xs-caps text-gray-400 mb-1 flex items-center justify-between gap-2 flex-wrap"><span>3-Day Trend (Forecast View)</span>${inlineLegendHtml}</div><div class="kp-chart-wrap relative flex-grow min-h-[126px] w-full rounded-md bg-slate-950/75 border border-slate-800/90 px-1 pt-1 pb-0.5"><svg class="w-full h-full block" viewBox="0 0 300 132" preserveAspectRatio="none">${refGridLines}${bars}${reqLineSvg}${strip}${marker}${textLabels}${hitTargets}</svg><div class="kp-bar-tooltip hidden pointer-events-none absolute top-1.5 z-30 px-2 py-1 rounded bg-slate-950/95 border border-cyan-500/70 shadow-lg text-[10px] font-mono text-gray-100 whitespace-nowrap" style="transform:translateX(-50%);"></div></div></div>`;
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

export function generateFlareDialSVG(flux, cls) {
  const { cx, cy, r, ax, ay, nx, ny } = computeFlareDialCoords(flux);
  const trackPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const activePath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${ax.toFixed(2)} ${ay.toFixed(2)}`;
  const colorInfo = getSolarColorInfo(cls);

  return `
    <svg viewBox="0 0 80 40" class="w-16 h-8 opacity-90">
      <path d="${trackPath}" fill="none" stroke="#334155" stroke-width="5" stroke-linecap="round" />
      <path d="${activePath}" fill="none" stroke="${colorInfo.hex}" stroke-width="5" stroke-linecap="round" />
      <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(2)}" y2="${ny.toFixed(2)}" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" />
      <circle cx="${cx}" cy="${cy}" r="2.5" fill="#ffffff" />
    </svg>
  `;
}
