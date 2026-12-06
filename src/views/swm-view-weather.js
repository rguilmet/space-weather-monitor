import { STATUS_COLORS, WEATHER_CONFIG } from '../config/swm-config.js';
import { computeClearingSummary } from '../models/swm-model-weather.js';
import { escapeHtml } from '../utils/sanitize.js';
import { safeStorage } from '../utils/storage.js';
import { formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

const COMPASS_16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

function _degToCompass(deg) {
  if (!Number.isFinite(deg)) return '';
  const idx = Math.round(((deg % 360) + 360) % 360 / 22.5) % 16;
  return COMPASS_16[idx];
}

export function computeNowcastTimerState(slotTime, now = new Date()) {
  const slotDate = slotTime instanceof Date ? slotTime : new Date(slotTime);
  const nowDate = now instanceof Date ? now : new Date(now);
  if (isNaN(slotDate.getTime()) || isNaN(nowDate.getTime())) {
    return { elapsedMins: 0, remainingPips: 15, spentPips: 0, isOverdue: false, nextSlotTime: null };
  }
  const elapsedMins = Math.floor((nowDate.getTime() - slotDate.getTime()) / 60000);
  const remainingPips = elapsedMins < 0 ? 15 : Math.max(0, 15 - elapsedMins);
  const spentPips = 15 - remainingPips;
  const isOverdue = elapsedMins >= 15;
  const nextSlotTime = new Date(slotDate.getTime() + 15 * 60000);
  return { elapsedMins, remainingPips, spentPips, isOverdue, nextSlotTime };
}

export const SWMViewWeather = (() => {
  let isMetric = safeStorage.get('swm_weather_units') !== 'imperial';
  let lastRenderData = null;
  let lastOptions = { isSimulationMode: false, timezone: 'UTC', onRefresh: null, onReportSky: null };
  let boundContainer = null;
  let reportPickerOpen = false;

  function _celsiusToFahrenheit(c) {
    if (c === null || isNaN(c)) return NaN;
    return (c * 9) / 5 + 32;
  }

  function _kmhToMph(kmh) {
    if (kmh === null || isNaN(kmh)) return NaN;
    return kmh * 0.621371;
  }

  function _getWmoDescription(code) {
    const wmoData = WEATHER_CONFIG.WMO_CODES?.[code];
    return wmoData ? { description: wmoData.description, icon: wmoData.icon } : { description: 'Unknown', icon: '🌤️' };
  }

  function _getPrecipLabel(code, prob) {
    if (!Number.isFinite(prob) || prob <= 0) return 'No Precipitation';
    const wmoData = WEATHER_CONFIG.WMO_CODES?.[code];
    const precipTypes = new Set(['Rain', 'Snow', 'Freezing', 'Storm']);
    const prefix = wmoData && precipTypes.has(wmoData.type) ? wmoData.type : 'Precip Chance';
    return `${prefix}: ${Math.round(prob)}%`;
  }

  function _formatClearingCallout(clearing, timezone, maxCloud) {
    if (clearing?.status === 'CLEARING' && clearing.clearTime) {
      return { text: `Clears ~${formatTimeForZone(clearing.clearTime, timezone)}`, cls: 'text-emerald-300 font-semibold' };
    }
    if (clearing?.status === 'ALL_CLEAR') {
      return { text: 'Clear Next 12h', cls: 'text-emerald-300 font-semibold' };
    }
    if (clearing?.status === 'CLEAR_UNTIL' && clearing.untilTime) {
      return { text: `Clear til ~${formatTimeForZone(clearing.untilTime, timezone)}`, cls: 'text-yellow-300' };
    }
    return { text: `Peak ${maxCloud}%`, cls: 'text-gray-400' };
  }

  function _formatRelativeAge(timestamp, now = new Date()) {
    const ts = timestamp instanceof Date ? timestamp : new Date(timestamp);
    if (isNaN(ts.getTime())) return '';
    const mins = Math.max(0, Math.round((now.getTime() - ts.getTime()) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
  }

  function _formatDurationShort(mins) {
    const m = Math.max(1, Math.round(mins));
    if (m < 60) return `${m}m`;
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return rem ? `${hrs}h ${rem}m` : `${hrs}h`;
  }

  function _formatCeiling(ceilingM, metricUnits) {
    if (!Number.isFinite(ceilingM)) return '';
    if (metricUnits) {
      return `${(Math.round(ceilingM / 10) * 10).toLocaleString('en-US')} m`;
    }
    return `${(Math.round((ceilingM * 3.28084) / 100) * 100).toLocaleString('en-US')} ft`;
  }

  function _buildMetarRowHtml(obs, discrepancy, metricUnits, timezone, now) {
    if (!obs || !obs.stationId) return '';
    const isAged = Boolean(obs.isAged);
    const isDiverging = !isAged && Boolean(discrepancy?.diverges);
    const rowCls = isDiverging
      ? 'border-amber-600/70 bg-amber-950/25'
      : isAged
        ? 'border-slate-700/70 bg-slate-900/40 opacity-80'
        : 'border-cyan-800/50 bg-slate-900/60';
    const stationCls = isDiverging ? 'text-amber-300' : isAged ? 'text-slate-400' : 'text-cyan-300';

    let distLabel = '';
    if (Number.isFinite(obs.distanceKm)) {
      distLabel = metricUnits ? `${Math.round(obs.distanceKm)} km` : `${Math.round(obs.distanceKm * 0.621371)} mi`;
    }
    const ceilStr = obs.ceilingM !== null ? _formatCeiling(obs.ceilingM, metricUnits) : '';
    const layerTag = obs.cloudCode ? (ceilStr ? `${obs.cloudCode} @ ${ceilStr}` : obs.cloudCode) : '';
    const ageStr = _formatRelativeAge(obs.timestamp, now) || (Number.isFinite(obs.ageMin) ? `${obs.ageMin}m ago` : '');
    const condText = obs.textDescription || obs.presentWeather?.[0] || 'Reported';

    const tipParts = [`${obs.stationName || obs.stationId} (${obs.stationId}) \u2022 ${formatTimeForZone(obs.timestamp, timezone)}`];
    if (Array.isArray(obs.cloudLayers) && obs.cloudLayers.length > 0) {
      const layerList = obs.cloudLayers
        .map((l) => {
          const b = Number.isFinite(l.baseM) ? ` @ ${_formatCeiling(l.baseM, metricUnits)}` : '';
          return `${l.amount}${b}`;
        })
        .join(', ');
      tipParts.push(`Layers: ${layerList}`);
    }
    if (discrepancy?.reason) tipParts.push(discrepancy.reason);
    if (obs.rawMessage) tipParts.push(`METAR: ${obs.rawMessage}`);

    return `
      <div class="weather-metar-row flex items-center justify-between gap-2 px-2.5 py-1 rounded-md border text-[11px] font-mono ${rowCls}" title="${escapeHtml(tipParts.join(' | '))}">
        <div class="flex items-center gap-1.5 min-w-0 truncate">
          <span class="font-bold shrink-0 ${stationCls}">METAR ${escapeHtml(obs.stationId)}${distLabel ? ` (${escapeHtml(distLabel)})` : ''}</span>
          <span class="text-gray-200 truncate">${escapeHtml(condText)}</span>
          ${layerTag ? `<span class="text-slate-400 shrink-0">&bull; ${escapeHtml(layerTag)}</span>` : ''}
          ${isDiverging ? '<span class="px-1 py-0.2 rounded bg-amber-900/50 border border-amber-600/60 text-amber-200 text-[9px] shrink-0">Diverges</span>' : ''}
        </div>
        <span class="text-[10px] ${isAged ? 'text-amber-400/80' : 'text-slate-400'} shrink-0">${escapeHtml(ageStr)}</span>
      </div>
    `;
  }

  function _buildManualPickerHtml(activeManual) {
    const presets = Object.values(WEATHER_CONFIG.MANUAL_SKY_PRESETS || {});
    const buttonsHtml = presets
      .map((p) => {
        const isSelected = activeManual?.presetId === p.id;
        const btnCls = isSelected
          ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200 font-bold'
          : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-cyan-500/70 hover:text-white';
        return `<button type="button" data-action="set-manual-sky" data-sky-preset="${escapeHtml(p.id)}" class="px-2 py-0.5 rounded border text-[10px] font-mono transition-colors cursor-pointer ${btnCls}">${p.icon} ${escapeHtml(p.shortLabel)}</button>`;
      })
      .join('');
    const autoCls = !activeManual
      ? 'border-emerald-500/70 bg-emerald-950/40 text-emerald-200 font-bold'
      : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500';
    return `
      <div class="manual-sky-picker flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md border border-cyan-800/60 bg-slate-950/85">
        <div class="flex flex-wrap items-center gap-1.5">
          ${buttonsHtml}
          <button type="button" data-action="clear-manual-sky" class="px-2 py-0.5 rounded border text-[10px] font-mono transition-colors cursor-pointer ${autoCls}">Auto</button>
        </div>
        <span class="text-[10px] font-mono text-slate-400">2h TTL</span>
      </div>
    `;
  }

  function _buildNowcastTimerHtml(slotTime, now, timezone) {
    if (!(slotTime instanceof Date) || isNaN(slotTime.getTime())) return '';
    const { remainingPips, spentPips, isOverdue, nextSlotTime } = computeNowcastTimerState(slotTime, now);
    const nextStr = nextSlotTime ? formatTimeForZone(nextSlotTime, timezone) : '';
    const tooltip = isOverdue
      ? `Nowcast due (${nextStr}) • Click to refresh`
      : `Next nowcast ~${nextStr} (${remainingPips}m left) • Click to refresh`;
    const activeColor = remainingPips <= 2 ? 'bg-amber-400/95' : 'bg-sky-400/90';
    const borderCls = isOverdue
      ? 'border-amber-500/80 hover:border-amber-400'
      : 'border-slate-700/90 hover:border-cyan-500/70';

    let pipsHtml = '';
    for (let i = 0; i < 15; i++) {
      const pipCls = i < spentPips ? 'egg-pip-spent bg-amber-700/55' : `egg-pip-active ${activeColor}`;
      pipsHtml += `<span class="egg-pip h-1.5 w-1 rounded-[1px] ${pipCls}"></span>`;
    }

    return `
      <button
        type="button"
        data-action="refresh-weather"
        class="weather-egg-timer inline-flex items-center gap-[2px] px-1 py-0.5 mt-1.5 rounded bg-slate-950/90 border ${borderCls} transition-colors cursor-pointer"
        title="${escapeHtml(tooltip)}"
        aria-label="${escapeHtml(tooltip)}"
      >${pipsHtml}</button>
    `;
  }

  function toggleUnits() {
    isMetric = !isMetric;
    safeStorage.set('swm_weather_units', isMetric ? 'metric' : 'imperial');
    if (lastRenderData) {
      renderWeatherCard(lastRenderData, lastOptions);
    }
    if (typeof lastOptions.onUnitsChange === 'function') {
      lastOptions.onUnitsChange(isMetric);
    }
  }

  function _ensureDelegatedListener(container) {
    if (boundContainer === container) return;

    const clearHover = () => {
      container.querySelectorAll('.weather-bar-active').forEach((el) => el.classList.remove('weather-bar-active'));
      const tip = container.querySelector('.weather-bar-tooltip');
      if (tip) tip.classList.add('hidden');
    };

    container.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="toggle-weather-units"]')) {
        toggleUnits();
        return;
      }
      if (e.target.closest('[data-action="toggle-sky-report"]')) {
        reportPickerOpen = !reportPickerOpen;
        if (lastRenderData) renderWeatherCard(lastRenderData, lastOptions);
        return;
      }
      const presetBtn = e.target.closest('[data-action="set-manual-sky"]');
      if (presetBtn) {
        const presetId = presetBtn.getAttribute('data-sky-preset');
        reportPickerOpen = false;
        if (typeof lastOptions.onReportSky === 'function') {
          lastOptions.onReportSky(presetId);
        } else if (lastRenderData) {
          renderWeatherCard(lastRenderData, lastOptions);
        }
        return;
      }
      if (e.target.closest('[data-action="clear-manual-sky"]')) {
        reportPickerOpen = false;
        if (typeof lastOptions.onReportSky === 'function') {
          lastOptions.onReportSky(null);
        } else if (lastRenderData) {
          renderWeatherCard(lastRenderData, lastOptions);
        }
        return;
      }
      const refreshBtn = e.target.closest('[data-action="refresh-weather"]');
      if (refreshBtn) {
        refreshBtn.classList.add('opacity-50');
        if (typeof lastOptions.onRefresh === 'function') {
          lastOptions.onRefresh();
        }
      }
    });

    container.addEventListener('pointermove', (e) => {
      const hit = e.target.closest('.weather-bar-hit');
      if (!hit) {
        clearHover();
        return;
      }
      const slot = hit.getAttribute('data-w-slot');
      container.querySelectorAll('.weather-bar-active').forEach((el) => el.classList.remove('weather-bar-active'));
      container.querySelector(`.weather-bar[data-w-slot="${slot}"]`)?.classList.add('weather-bar-active');

      const tip = container.querySelector('.weather-bar-tooltip');
      if (tip) {
        const label = hit.getAttribute('data-w-label') || '';
        const rawPct = parseFloat(hit.getAttribute('data-w-xpct'));
        const leftPct = Number.isFinite(rawPct) ? Math.max(20, Math.min(80, rawPct)) : 50;
        tip.textContent = label;
        tip.style.left = `${leftPct.toFixed(1)}%`;
        tip.classList.remove('hidden');
      }
    });

    container.addEventListener('pointerleave', clearHover);
    boundContainer = container;
  }

  function _buildCloudTrendSvg(points, timezone, clearing) {
    if (!Array.isArray(points) || points.length < 2) return '';
    const slice = points.slice(0, 12);
    const viewW = 300;
    const viewH = 66;
    const padX = 6;
    const drawW = viewW - padX * 2;
    const topY = 8;
    const baseY = 50;
    const drawH = baseY - topY;
    const slotW = drawW / slice.length;

    let bars = '';
    let hitTargets = '';
    for (let i = 0; i < slice.length; i++) {
      const pt = slice[i];
      const pct = Math.max(0, Math.min(100, Number(pt?.cloud_cover) || 0));
      const h = Math.max(2, (pct / 100) * drawH);
      const x = padX + i * slotW + 1;
      const y = baseY - h;
      const w = Math.max(4, slotW - 2);
      const fill = pct >= 50 ? '#ef4444' : pct > 10 ? '#facc15' : '#4ade80';

      const tLabel = pt?.time ? formatTimeForZone(pt.time, timezone) : '';
      const hasLayers = Number.isFinite(pt?.cloud_cover_low) || Number.isFinite(pt?.cloud_cover_mid) || Number.isFinite(pt?.cloud_cover_high);
      const layerSuffix = hasLayers
        ? ` (L ${Math.round(pt?.cloud_cover_low ?? 0)}% / M ${Math.round(pt?.cloud_cover_mid ?? 0)}% / H ${Math.round(pt?.cloud_cover_high ?? 0)}%)`
        : '';
      const tipText = `${tLabel ? `${tLabel} • ` : ''}${Math.round(pct)}% Clouds${layerSuffix}`;
      const xPct = (((x + w / 2) / viewW) * 100).toFixed(2);

      bars += `<rect class="weather-bar" data-w-slot="${i}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" opacity="0.85" rx="1.5" />`;
      hitTargets += `<rect class="weather-bar-hit cursor-pointer" x="${(padX + i * slotW).toFixed(1)}" y="0" width="${slotW.toFixed(1)}" height="${baseY}" fill="transparent" data-w-slot="${i}" data-w-label="${escapeHtml(tipText)}" data-w-xpct="${xPct}"><title>${escapeHtml(tipText)}</title></rect>`;
    }

    const y50 = baseY - 0.5 * drawH;
    const y10 = baseY - 0.1 * drawH;
    const tStart = slice[0]?.time ? formatTimeForZone(slice[0].time, timezone) : '';
    const tMid = slice[Math.floor(slice.length / 2)]?.time
      ? formatTimeForZone(slice[Math.floor(slice.length / 2)].time, timezone)
      : '';
    const tEnd = slice[slice.length - 1]?.time ? formatTimeForZone(slice[slice.length - 1].time, timezone) : '';
    const maxCloud = Math.round(Math.max(...slice.map((p) => Number(p?.cloud_cover) || 0)));
    const callout = _formatClearingCallout(clearing, timezone, maxCloud);

    return `
      <div class="border-t border-gray-800 pt-2">
        <div class="flex items-center justify-between text-[10px] font-mono text-gray-400 mb-1">
          <span class="uppercase tracking-wider">12h Cloud Cover Trend</span>
          <span class="${callout.cls}">${escapeHtml(callout.text)}</span>
        </div>
        <div class="weather-trend-wrap relative rounded-md bg-slate-950/75 border border-slate-800/90 px-1 pt-1 pb-0.5">
          <svg class="weather-cloud-trend-svg w-full h-16 block" viewBox="0 0 ${viewW} ${viewH}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
            <line x1="${padX}" y1="${y50.toFixed(1)}" x2="${viewW - padX}" y2="${y50.toFixed(1)}" stroke="#ef4444" stroke-width="0.7" stroke-dasharray="2,3" opacity="0.55" />
            <line x1="${padX}" y1="${y10.toFixed(1)}" x2="${viewW - padX}" y2="${y10.toFixed(1)}" stroke="#4ade80" stroke-width="0.7" stroke-dasharray="2,3" opacity="0.45" />
            ${bars}
            <text x="${padX}" y="61" fill="#94a3b8" font-size="8" font-family="monospace" text-anchor="start">${escapeHtml(tStart)}</text>
            <text x="${(viewW / 2).toFixed(0)}" y="61" fill="#94a3b8" font-size="8" font-family="monospace" text-anchor="middle">${escapeHtml(tMid)}</text>
            <text x="${viewW - padX}" y="61" fill="#94a3b8" font-size="8" font-family="monospace" text-anchor="end">${escapeHtml(tEnd)}</text>
            ${hitTargets}
          </svg>
          <div class="weather-bar-tooltip hidden pointer-events-none absolute top-1 z-30 px-2 py-0.5 rounded bg-slate-950/95 border border-cyan-500/70 shadow-lg text-[10px] font-mono text-gray-100 whitespace-nowrap" style="transform:translateX(-50%);"></div>
        </div>
      </div>
    `;
  }

  function renderWeatherCard(weatherData, options = {}) {
    const container = document.getElementById('local-conditions-container');
    if (!container) return;

    _ensureDelegatedListener(container);
    lastRenderData = weatherData;
    lastOptions = { ...lastOptions, ...options, now: options.now || new Date() };

    isMetric = safeStorage.get('swm_weather_units') !== 'imperial';
    const { isSimulationMode = false, timezone = 'UTC', now = new Date() } = lastOptions;
    const data = weatherData?.currentWeather;
    const rating = weatherData?.rating;
    const observedStation = !isSimulationMode ? weatherData?.observedStation || null : null;
    const pwsObs = !isSimulationMode ? weatherData?.pwsObservation || null : null;
    const nwsDiscrepancy = weatherData?.nwsDiscrepancy || null;
    const manualReport = !isSimulationMode ? weatherData?.manualReport || null : null;
    const isFallback = !weatherData || weatherData.isStale || !data;

    SWMViewUtils.resetCardState(container.querySelector('.metric-card'));
    if (isFallback) {
      SWMViewUtils.renderSkeletonCard('local-conditions-container', '🌤️ Viewing Conditions (Local Sky)', 'Forecast Unavailable');
      return;
    }

    const tempC = Number.isFinite(pwsObs?.tempC) ? pwsObs.tempC : data.temperature_2m;
    const feelsC = Number.isFinite(pwsObs?.feelsLikeC)
      ? pwsObs.feelsLikeC
      : Number.isFinite(data.apparent_temperature)
        ? data.apparent_temperature
        : NaN;
    const windKmh = Number.isFinite(pwsObs?.windSpeedKmh) ? pwsObs.windSpeedKmh : data.wind_speed_10m;
    const gustsKmh = Number.isFinite(pwsObs?.windGustKmh)
      ? pwsObs.windGustKmh
      : Number.isFinite(data.wind_gusts_10m)
        ? data.wind_gusts_10m
        : NaN;
    const windDirDeg = Number.isFinite(pwsObs?.windDirDeg) ? pwsObs.windDirDeg : data.wind_direction_10m;
    const compass = _degToCompass(windDirDeg);
    const dewC = Number.isFinite(pwsObs?.dewPointC)
      ? pwsObs.dewPointC
      : Number.isFinite(data.dew_point_2m)
        ? data.dew_point_2m
        : NaN;
    const relHum = Number.isFinite(pwsObs?.humidityPct)
      ? Math.round(pwsObs.humidityPct)
      : Number.isFinite(data.relative_humidity_2m)
        ? Math.round(data.relative_humidity_2m)
        : null;

    const tempF = _celsiusToFahrenheit(tempC);
    const feelsF = _celsiusToFahrenheit(feelsC);
    const windMph = _kmhToMph(windKmh);
    const gustsMph = _kmhToMph(gustsKmh);
    const dewF = _celsiusToFahrenheit(dewC);

    const tempDisplay = isMetric ? tempC.toFixed(1) : tempF.toFixed(0);
    const tempUnit = isMetric ? '°C' : '°F';
    const windDisplay = isMetric ? windKmh.toFixed(0) : windMph.toFixed(1);
    const windUnit = isMetric ? 'km/h' : 'mph';

    const tempSub = Number.isFinite(feelsC)
      ? `Feels ${isMetric ? `${feelsC.toFixed(1)}°C` : `${feelsF.toFixed(0)}°F`}`
      : `(${isMetric ? `${tempF.toFixed(0)}°F` : `${tempC.toFixed(1)}°C`})`;

    const hasGust = Number.isFinite(gustsKmh) && gustsKmh - windKmh >= 3;
    const windSub = hasGust
      ? `Gusts ${isMetric ? `${gustsKmh.toFixed(0)} km/h` : `${gustsMph.toFixed(0)} mph`}`
      : `(${isMetric ? `${windMph.toFixed(1)} mph` : `${windKmh.toFixed(0)} km/h`})`;

    const dewSpreadC = Number.isFinite(dewC) && Number.isFinite(tempC) ? tempC - dewC : NaN;
    const dewSpreadDisplay = Number.isFinite(dewSpreadC)
      ? isMetric
        ? `${dewSpreadC.toFixed(1)}°C`
        : `${(dewSpreadC * 1.8).toFixed(0)}°F`
      : null;
    const isFogRisk = (Number.isFinite(dewSpreadC) && dewSpreadC <= 2.5) || (relHum !== null && relHum >= 90);
    const dewDisplay = Number.isFinite(dewC) ? (isMetric ? `${dewC.toFixed(1)}°C` : `${dewF.toFixed(0)}°F`) : '--';
    const fogBadge = isFogRisk
      ? `<span class="text-[10px] font-mono font-bold text-amber-300">Fog Risk${dewSpreadDisplay ? ` (${escapeHtml(dewSpreadDisplay)})` : ''}</span>`
      : `<span class="text-[10px] font-mono text-gray-400">${dewSpreadDisplay ? `Spread ${escapeHtml(dewSpreadDisplay)}` : 'Low Fog Risk'}${relHum !== null ? ` &bull; ${relHum}%` : ''}</span>`;

    const cloudCover = Math.round(data.cloud_cover ?? 0);
    const precipProb = Math.round(data.precipitation_probability ?? 0);
    const wmoInfo = _getWmoDescription(data.weather_code);
    const timeString = formatTimeForZone(data.time, timezone);
    const timeHeading = data.isLiveNowcast ? 'Live Nowcast' : 'Forecast Time';
    const precipLabel = _getPrecipLabel(data.weather_code, precipProb);
    const eggTimerHtml = _buildNowcastTimerHtml(data.time, now, timezone);

    const trendPoints = weatherData?.next12hClouds || weatherData?.forecastArray;
    const clearing = weatherData?.clearing || computeClearingSummary(data, trendPoints);
    const cloudTrendHtml = _buildCloudTrendSvg(trendPoints, timezone, clearing);

    // Optional astronomy transparency badges (Cloud Layers + Visibility)
    const skyBadges = [];
    const lowC = Number.isFinite(data.cloud_cover_low) ? Math.round(data.cloud_cover_low) : null;
    const midC = Number.isFinite(data.cloud_cover_mid) ? Math.round(data.cloud_cover_mid) : null;
    const highC = Number.isFinite(data.cloud_cover_high) ? Math.round(data.cloud_cover_high) : null;
    if (lowC !== null || midC !== null || highC !== null) {
      const layerCls =
        (lowC ?? 0) >= 40 || (midC ?? 0) >= 40
          ? 'text-amber-300 border-amber-700/70 bg-amber-950/30'
          : (highC ?? 0) >= 40
            ? 'text-sky-300 border-sky-700/70 bg-sky-950/30'
            : 'text-emerald-300 border-emerald-800/70 bg-emerald-950/20';
      skyBadges.push(
        `<span class="px-1.5 py-0.5 rounded border text-[10px] font-mono ${layerCls}">Layers: L ${lowC ?? 0}% &bull; M ${midC ?? 0}% &bull; H ${highC ?? 0}%</span>`
      );
    }
    if (Number.isFinite(data.visibility) && data.visibility > 0) {
      const visKm = data.visibility / 1000;
      const visMi = visKm * 0.621371;
      const visVal = isMetric ? `${visKm >= 10 ? visKm.toFixed(0) : visKm.toFixed(1)} km` : `${visMi >= 10 ? visMi.toFixed(0) : visMi.toFixed(1)} mi`;
      const visTag = visKm >= 16 ? 'Crisp' : visKm >= 10 ? 'Good' : 'Hazy';
      const visCls = visKm >= 16 ? 'text-emerald-300 border-emerald-800/70 bg-emerald-950/20' : visKm >= 10 ? 'text-blue-300 border-blue-800/70 bg-blue-950/20' : 'text-amber-300 border-amber-700/70 bg-amber-950/30';
      skyBadges.push(`<span class="px-1.5 py-0.5 rounded border text-[10px] font-mono ${visCls}">Vis: ${escapeHtml(visVal)} (${visTag})</span>`);
    }
    if (Number.isFinite(data.model_count) && data.model_count >= 2 && Number.isFinite(data.cloud_cover_min) && Number.isFinite(data.cloud_cover_max)) {
      const mMin = Math.round(data.cloud_cover_min);
      const mMax = Math.round(data.cloud_cover_max);
      const modelCls = data.models_disagree
        ? 'text-amber-300 border-amber-700/70 bg-amber-950/30'
        : 'text-slate-300 border-slate-700/80 bg-slate-900/50';
      const modelList = (data.model_clouds || [])
        .map((m) => `${m.label}: ${Math.round(m.cloud_cover)}%`)
        .join(' \u2022 ');
      const modelTip = data.nowcastCadence ? `${modelList} (${data.nowcastCadence} consensus)` : modelList;
      const modelRange = mMin === mMax ? `${mMin}%` : `${mMin}\u2013${mMax}%`;
      skyBadges.push(
        `<span class="px-1.5 py-0.5 rounded border text-[10px] font-mono ${modelCls}" title="${escapeHtml(modelTip)}">${data.models_disagree ? 'Models disagree' : 'Models'}: ${escapeHtml(modelRange)} (${data.model_count})</span>`
      );
    }
    if (pwsObs) {
      const pwsRainRate = pwsObs.rain?.piezo?.rateMmHr ?? pwsObs.rain?.bucket?.rateMmHr;
      const pwsAge = Number.isFinite(pwsObs.ageMin) ? `${pwsObs.ageMin}m ago` : 'Live';
      const pwsBadgeText = pwsObs.isRaining
        ? `PWS Rain${Number.isFinite(pwsRainRate) && pwsRainRate > 0 ? ` (${pwsRainRate.toFixed(1)} mm/h)` : ''}`
        : `PWS Live (${pwsAge})`;
      const pwsCls = pwsObs.isRaining
        ? 'text-rose-200 border-rose-600/80 bg-rose-950/50'
        : 'text-emerald-300 border-emerald-700/70 bg-emerald-950/30';
      skyBadges.push(
        `<span class="px-1.5 py-0.5 rounded border text-[10px] font-mono ${pwsCls}" title="Surface temperature, wind, humidity, and dew point fused from Backyard PWS">${escapeHtml(pwsBadgeText)}</span>`
      );
    }
    if (!isSimulationMode) {
      const reportBtnLabel = manualReport
        ? `\u{1F441} Reported: ${manualReport.shortLabel} (${_formatDurationShort(manualReport.remainingMin)})`
        : '\u{1F441} Report Sky';
      const reportBtnCls = manualReport
        ? 'text-cyan-200 border-cyan-500/80 bg-cyan-950/50 hover:border-cyan-400'
        : 'text-slate-300 border-slate-700/80 bg-slate-900/60 hover:border-cyan-500/60';
      skyBadges.push(
        `<button type="button" data-action="toggle-sky-report" class="px-1.5 py-0.5 rounded border text-[10px] font-mono transition-colors cursor-pointer ${reportBtnCls}" title="Manually report your observed local sky for 2 hours">${escapeHtml(reportBtnLabel)}</button>`
      );
    }
    const skyBadgesHtml = skyBadges.length ? `<div class="flex flex-wrap items-center gap-1.5">${skyBadges.join('')}</div>` : '';
    const manualPickerHtml = !isSimulationMode && reportPickerOpen ? _buildManualPickerHtml(manualReport) : '';
    const metarRowHtml = observedStation ? _buildMetarRowHtml(observedStation, nwsDiscrepancy, isMetric, timezone, now) : '';

    const status = rating.status;
    const colorConfig = STATUS_COLORS[status] || STATUS_COLORS.slate;
    let borderClass = 'card-live';
    let statusCircleColor = colorConfig.bg;

    if (isSimulationMode) {
      borderClass = 'card-test';
    } else if (status === 'red' || status === 'orange') {
      borderClass = 'border-2 border-red-500 bg-red-900/10 shadow-[0_0_10px_rgba(239,68,68,0.2)]';
    } else if (status === 'fallback') {
      borderClass = 'card-fallback';
      statusCircleColor = STATUS_COLORS.slate.bg;
    } else if (status === 'yellow') {
      borderClass = 'card-backfill-yellow';
    }

    const borderBg = colorConfig.bg.replace('bg-', 'border-');
    let verdictText = rating.description;
    if (rating?.source === 'manual' && manualReport?.expiresAt) {
      verdictText += ` • Expires ~${formatTimeForZone(manualReport.expiresAt, timezone)}`;
    } else if ((status === 'red' || status === 'yellow') && clearing?.status === 'CLEARING' && clearing.clearTime) {
      verdictText += ` • Clears ~${formatTimeForZone(clearing.clearTime, timezone)}`;
    }

    const cardIcon = manualReport ? manualReport.icon : wmoInfo.icon;
    const cardHeaderLabel = manualReport ? `Reported ${manualReport.shortLabel}` : wmoInfo.description;
    const heroPrimaryText = manualReport ? `${manualReport.label} (Reported)` : `${cloudCover}% Cloud Cover`;
    const heroSubText = manualReport ? `Forecast: ${cloudCover}% cloud • ${precipLabel}` : precipLabel;

    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col h-full transition-all ${borderClass}">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2 gap-2">
          <h3 class="text-xl font-semibold text-gray-200">${cardIcon} Viewing Conditions (Local Sky)</h3>
          <div class="flex items-center shrink-0">
            <span class="text-sm font-medium text-gray-400 mr-2">${escapeHtml(cardHeaderLabel)}</span>
            <span class="status-circle ${statusCircleColor} ml-1"></span>
          </div>
        </div>
        <div class="flex-grow flex flex-col justify-start gap-3">
          <div class="flex items-start justify-between">
            <div class="flex flex-col">
              <p class="text-xs-caps text-blue-400">Sky Obscuration</p>
              <p class="text-3xl font-extrabold leading-none mt-1 ${colorConfig.text}">${escapeHtml(heroPrimaryText)}</p>
              <p class="text-sm text-gray-400 mt-1">${escapeHtml(heroSubText)}</p>
            </div>
            <div class="text-right">
              <p class="text-xs-caps text-gray-400">${escapeHtml(timeHeading)}</p>
              <p class="text-sm font-mono text-gray-200 mt-1">${escapeHtml(timeString)}</p>
              ${eggTimerHtml}
            </div>
          </div>

          ${skyBadgesHtml}
          ${manualPickerHtml}
          ${metarRowHtml}

          <div class="grid grid-cols-3 gap-3 border-t border-gray-800 pt-2.5">
            <button type="button" data-action="toggle-weather-units" class="flex flex-col text-left cursor-pointer group" title="Click to swap Units">
              <span class="text-xs-caps text-gray-400 group-hover:text-blue-400 transition-colors">Temperature ⇄</span>
              <span class="text-2xl font-bold text-white">${escapeHtml(tempDisplay)}${tempUnit}</span>
              <span class="text-xs text-gray-400">${escapeHtml(tempSub)}</span>
            </button>
            <button type="button" data-action="toggle-weather-units" class="flex flex-col text-left cursor-pointer group" title="Click to swap Units">
              <span class="text-xs-caps text-gray-400 group-hover:text-blue-400 transition-colors">Wind${compass ? ` (${escapeHtml(compass)})` : ''} ⇄</span>
              <span class="text-2xl font-bold text-white">${escapeHtml(windDisplay)} ${windUnit}</span>
              <span class="text-xs text-gray-400">${escapeHtml(windSub)}</span>
            </button>
            <button type="button" data-action="toggle-weather-units" class="flex flex-col text-left cursor-pointer group" title="Click to swap Units">
              <span class="text-xs-caps text-gray-400 group-hover:text-blue-400 transition-colors">Dew Point ⇄</span>
              <span class="text-2xl font-bold ${isFogRisk ? 'text-amber-300' : 'text-white'}">${escapeHtml(dewDisplay)}</span>
              ${fogBadge}
            </button>
          </div>
          ${cloudTrendHtml}
        </div>

        <p class="mt-3 text-sm font-medium text-white p-2 rounded-md ${colorConfig.bg}/30 border ${borderBg}/50">
          ${escapeHtml(verdictText)}
        </p>
      </div>
    `;
  }

  return { renderWeatherCard, toggleUnits };
})();
