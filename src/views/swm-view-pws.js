import { safeStorage } from '../utils/storage.js';
import { escapeHtml } from '../utils/sanitize.js';
import { formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

function _degToCompass(deg) {
  if (!Number.isFinite(deg)) return '';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

function _cToF(c) {
  return Number.isFinite(c) ? c * 1.8 + 32 : NaN;
}

function _fmtTemp(tempC, isMetric) {
  if (!Number.isFinite(tempC)) return '--';
  return isMetric ? `${tempC.toFixed(1)}°C` : `${_cToF(tempC).toFixed(1)}°F`;
}

function _fmtWind(kmh, isMetric) {
  if (!Number.isFinite(kmh)) return '--';
  return isMetric ? `${kmh.toFixed(1)} km/h` : `${(kmh * 0.621371).toFixed(1)} mph`;
}

function _fmtRain(mm, isMetric, isRate = false) {
  if (!Number.isFinite(mm)) return '--';
  const suffix = isRate ? (isMetric ? ' mm/h' : ' in/h') : isMetric ? ' mm' : ' in';
  const val = isMetric ? mm.toFixed(1) : (mm / 25.4).toFixed(2);
  return `${val}${suffix}`;
}

function _fmtPressure(hpa, isMetric) {
  if (!Number.isFinite(hpa)) return '--';
  return isMetric ? `${hpa.toFixed(1)} hPa` : `${(hpa * 0.02952998).toFixed(2)} inHg`;
}

function _fmtDist(km, isMetric) {
  if (!Number.isFinite(km)) return '--';
  return isMetric ? `${km.toFixed(0)} km` : `${(km * 0.621371).toFixed(0)} mi`;
}

function _fmtAge(ageMin) {
  if (!Number.isFinite(ageMin)) return 'Live';
  return ageMin <= 0 ? 'Just now' : `${ageMin}m ago`;
}

function _aqiBadge(aqi) {
  if (!Number.isFinite(aqi)) return null;
  if (aqi <= 50) return { label: 'Good', cls: 'text-emerald-300 border-emerald-800/70 bg-emerald-950/30' };
  if (aqi <= 100) return { label: 'Mod', cls: 'text-amber-300 border-amber-700/70 bg-amber-950/30' };
  if (aqi <= 150) return { label: 'USG', cls: 'text-orange-300 border-orange-700/70 bg-orange-950/40' };
  return { label: 'Poor', cls: 'text-red-300 border-red-700/70 bg-red-950/40' };
}

function _aqinStatus(aqin) {
  const co2 = aqin?.co2Ppm;
  const pm25 = aqin?.pm25UgM3;
  const maxAqi = Math.max(
    ...[aqin?.pm1?.aqi, aqin?.pm25?.aqi, aqin?.pm4?.aqi, aqin?.pm10?.aqi, aqin?.aqi].filter(Number.isFinite),
    0
  );
  if ((Number.isFinite(co2) && co2 > 1500) || (Number.isFinite(pm25) && pm25 > 35.4) || maxAqi > 100) {
    return { label: 'Ventilate', circle: 'bg-red-500', badge: 'text-red-300 border-red-700/70 bg-red-950/40', card: 'border-red-500/70' };
  }
  if ((Number.isFinite(co2) && co2 >= 1000) || (Number.isFinite(pm25) && pm25 > 12) || maxAqi > 50) {
    return { label: 'Moderate', circle: 'bg-yellow-500', badge: 'text-amber-300 border-amber-700/70 bg-amber-950/40', card: 'border-amber-500/60' };
  }
  return { label: 'Good Air', circle: 'bg-green-500', badge: 'text-emerald-300 border-emerald-800/70 bg-emerald-950/30', card: '' };
}

function _renderPmTile(label, band, fallbackUgM3 = null) {
  const ug = Number.isFinite(band?.ugM3) ? band.ugM3 : fallbackUgM3;
  const aqi = band?.aqi;
  const aqi24h = band?.aqi24h;
  const avg24h = band?.avg24hUgM3;
  const rating = _aqiBadge(aqi);
  const pill = rating
    ? `<span class="px-1 py-0.2 rounded border text-[9px] font-mono ${rating.cls}">${rating.label}</span>`
    : '';
  const ugText = Number.isFinite(ug) ? `${ug.toFixed(1)} <span class="text-xs font-normal text-gray-400">µg/m³</span>` : '--';
  const subParts = [];
  if (Number.isFinite(aqi)) subParts.push(`AQI ${Math.round(aqi)}`);
  if (Number.isFinite(aqi24h)) subParts.push(`24h AQI ${Math.round(aqi24h)}`);
  else if (Number.isFinite(avg24h)) subParts.push(`24h ${avg24h.toFixed(1)}`);
  const subText = subParts.length ? subParts.join(' • ') : 'No AQI data';

  return `
    <div class="p-2.5 rounded-lg bg-slate-900/50 border border-slate-800">
      <div class="flex items-center justify-between gap-1 mb-0.5">
        <span class="text-[10px] uppercase tracking-wider text-sky-400">${escapeHtml(label)}</span>
        ${pill}
      </div>
      <div class="text-lg font-bold text-gray-100">${ugText}</div>
      <div class="text-[10px] font-mono text-gray-400 mt-0.5">${escapeHtml(subText)}</div>
    </div>`;
}

function _renderMiniBars(bars, isLow) {
  const fillCls = isLow ? 'bg-amber-400' : 'bg-emerald-400';
  let segs = '';
  for (let i = 1; i <= 5; i++) {
    segs += `<span class="inline-block w-[3px] h-[8px] rounded-[1px] ${i <= bars ? fillCls : 'bg-slate-700'}"></span>`;
  }
  return `<span class="inline-flex items-center gap-[1.5px] align-middle">${segs}</span>`;
}

function _renderDevicePowerBadge(prefix, dev, tooltip = '') {
  if (!dev) return '';
  const cls = dev.isLow
    ? 'bg-amber-950/60 border-amber-600/70 text-amber-300'
    : dev.isDc
      ? 'bg-cyan-950/40 border-cyan-800/70 text-cyan-300'
      : 'bg-slate-900/70 border-slate-700/80 text-emerald-300';
  const tipAttr = tooltip ? ` title="${escapeHtml(tooltip)}"` : '';
  const labelPrefix = prefix ? `${escapeHtml(prefix)}: ` : '';
  if (dev.isDc) {
    return `<span class="px-1.5 py-0.5 rounded border text-[10px] font-mono ${cls}"${tipAttr}>${labelPrefix}⚡ DC</span>`;
  }
  if (dev.kind === 'bars') {
    return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono ${cls}"${tipAttr}><span>${labelPrefix}</span>${_renderMiniBars(dev.bars, dev.isLow)}<span>${escapeHtml(dev.label)}</span></span>`;
  }
  return `<span class="px-1.5 py-0.5 rounded border text-[10px] font-mono ${cls}"${tipAttr}>${labelPrefix}${escapeHtml(dev.label)}</span>`;
}

function _renderSetupOrPausedState(container, title, pwsState, { isSimulationMode, isCompact }) {
  if (isSimulationMode) {
    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full card-test">
        <div class="flex items-center justify-between border-b border-gray-700 pb-2 mb-3">
          <h3 class="text-lg font-semibold text-gray-200">${escapeHtml(title)}</h3>
          <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-950/60 border border-amber-600/60 text-amber-300">TEST MODE</span>
        </div>
        <p class="text-xs text-gray-400 my-auto">Live-only backyard Ecowitt PWS telemetry is paused during CME simulation replay.</p>
      </div>`;
    return true;
  }

  if (!pwsState?.configured && !pwsState?.reading) {
    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full border border-slate-700/80 bg-slate-900/40">
        <div class="flex items-center justify-between border-b border-gray-700 pb-2 mb-3">
          <h3 class="text-lg font-semibold text-gray-200">${escapeHtml(title)}</h3>
          <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 border border-slate-600 text-slate-300">NOT CONFIGURED</span>
        </div>
        <p class="text-xs text-gray-400 mb-3">${isCompact ? 'Connect Ecowitt AQIN in Settings -> PWS to display live indoor CO₂, PM2.5, and room comfort.' : 'Connect your Ecowitt HP2560 via Settings -> PWS (Cloud v3 or HTTPS LAN Relay) to display live backyard station metrics.'}</p>
        <div class="flex items-center justify-end">
          <button type="button" data-action="open-pws-settings" class="px-3 py-1.5 rounded bg-cyan-900/60 hover:bg-cyan-800/70 border border-cyan-500/60 text-cyan-200 text-xs font-semibold cursor-pointer">⚙ Configure PWS</button>
        </div>
      </div>`;
    return true;
  }

  if (!pwsState?.reading) {
    if (pwsState?.lastError) {
      container.innerHTML = `
        <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full card-fallback">
          <div class="flex items-center justify-between border-b border-gray-700 pb-2 mb-3">
            <h3 class="text-lg font-semibold text-gray-200">${escapeHtml(title)}</h3>
            <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-red-950/60 border border-red-700/70 text-red-300">OFFLINE</span>
          </div>
          <p class="text-xs text-rose-300 mb-3">${escapeHtml(pwsState.lastError)}</p>
          <div class="flex items-center justify-between gap-2">
            <button type="button" data-action="open-pws-settings" class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs cursor-pointer">⚙ Settings</button>
            <button type="button" data-action="refresh-pws" class="px-2.5 py-1 rounded bg-cyan-900/60 hover:bg-cyan-800/70 border border-cyan-600/60 text-cyan-200 text-xs cursor-pointer">↻ Retry</button>
          </div>
        </div>`;
      return true;
    }
    SWMViewUtils.renderSkeletonCard(container.id, title, 'Fetching Backyard PWS...');
    return true;
  }

  return false;
}

export const SWMViewPws = (() => {
  const boundContainers = new WeakSet();
  let lastState = null;
  let lastOptions = {};

  function _bindContainer(container) {
    if (!container || boundContainers.has(container)) return;
    container.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="toggle-pws-units"]')) {
        const nextMetric = safeStorage.get('swm_weather_units') === 'imperial';
        safeStorage.set('swm_weather_units', nextMetric ? 'metric' : 'imperial');
        if (lastState) {
          renderPwsOutdoorCard(lastState, lastOptions);
          renderPwsAqinCard(lastState, lastOptions);
        }
        if (typeof lastOptions.onUnitsChange === 'function') {
          lastOptions.onUnitsChange(nextMetric);
        }
        return;
      }
      if (e.target.closest('[data-action="refresh-pws"]')) {
        if (typeof lastOptions.onRefresh === 'function') lastOptions.onRefresh();
        return;
      }
      if (e.target.closest('[data-action="open-pws-settings"]')) {
        if (typeof lastOptions.onOpenSettings === 'function') lastOptions.onOpenSettings();
      }
    });
    boundContainers.add(container);
  }

  function renderPwsOutdoorCard(pwsState, options = {}) {
    const container = document.getElementById('pws-outdoor-container');
    if (!container) return;
    _bindContainer(container);
    lastState = pwsState;
    lastOptions = { ...lastOptions, ...options };

    const { isSimulationMode = false, timezone = 'UTC' } = lastOptions;
    if (_renderSetupOrPausedState(container, '🏡 Backyard Weather (PWS)', pwsState, { isSimulationMode, isCompact: false })) {
      return;
    }

    const r = pwsState.reading;
    const isMetric = safeStorage.get('swm_weather_units') !== 'imperial';
    const isStale = Boolean(pwsState.isStale || r.isStale);
    const compass = _degToCompass(r.wind?.dirDeg);
    const dewSpreadC = Number.isFinite(r.outdoor?.tempC) && Number.isFinite(r.outdoor?.dewPointC)
      ? r.outdoor.tempC - r.outdoor.dewPointC
      : NaN;
    const frostRisk = Number.isFinite(r.outdoor?.tempC) && r.outdoor.tempC <= 2;
    const dewRisk = Number.isFinite(dewSpreadC) && dewSpreadC <= 2.5;

    const pt = pwsState.pressureTrend || { trend: 'steady', deltaHpa3h: null };
    const trendArrow = pt.trend === 'rising' ? '↗ Rising' : pt.trend === 'falling' ? '↘ Falling' : '→ Steady';
    const deltaText = Number.isFinite(pt.deltaHpa3h)
      ? `3h ${(pt.deltaHpa3h >= 0 ? '+' : '')}${isMetric ? `${pt.deltaHpa3h.toFixed(1)} hPa` : `${(pt.deltaHpa3h * 0.02953).toFixed(2)} inHg`}`
      : Number.isFinite(r.pressure?.absoluteHpa)
        ? `Abs ${_fmtPressure(r.pressure.absoluteHpa, isMetric)}`
        : 'Press. steady';

    const piezo = r.rain?.piezo || {};
    const bucket = r.rain?.bucket || {};
    const isRaining = Boolean(r.rain?.isRaining);
    const lgt = r.lightning || {};
    const hasRecentStrike = Number.isFinite(lgt.lastStrikeAgeMin) && lgt.lastStrikeAgeMin <= 60;

    const dev = r.batteries?.devices || {};
    const powerBadges = [
      _renderDevicePowerBadge('WS90', dev.ws90Battery, 'Haptic Array Battery'),
      _renderDevicePowerBadge('Cap', dev.ws90Capacitor, 'Haptic Array Supercapacitor'),
      _renderDevicePowerBadge('Rain', dev.rain, 'Rainfall Sensor Battery'),
      _renderDevicePowerBadge('WH57', dev.lightning, 'Lightning Sensor Battery'),
    ].filter(Boolean);
    const powerStripHtml = powerBadges.length
      ? `<div class="mt-2.5 flex flex-wrap items-center gap-1.5">${powerBadges.join('')}</div>`
      : '';

    const lowBatCount = r.batteries?.lowBatteryKeys?.length || 0;
    const statusBadge = isStale
      ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono border border-amber-600/70 bg-amber-950/50 text-amber-300">STALE (${escapeHtml(_fmtAge(r.ageMin))})</span>`
      : lowBatCount > 0
        ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono border border-amber-600/70 bg-amber-950/40 text-amber-300" title="Low battery: ${escapeHtml(r.batteries.lowBatteryKeys.join(', '))}">🔋 ${lowBatCount} Low Batt</span>`
        : `<span class="px-2 py-0.5 rounded text-[10px] font-mono border border-emerald-700/70 bg-emerald-950/30 text-emerald-300">LIVE • ${escapeHtml(_fmtAge(r.ageMin))}</span>`;

    const borderClass = isStale ? 'card-backfill-yellow' : isRaining ? 'border-2 border-cyan-500/70 bg-cyan-950/10' : 'card-live';

    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full transition-all ${borderClass}">
        <div>
          <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2 gap-2">
            <h3 class="text-xl font-semibold text-gray-200">🏡 Backyard Weather (PWS)</h3>
            <div class="flex items-center gap-1.5 shrink-0">
              ${statusBadge}
              <button type="button" data-action="refresh-pws" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 text-xs cursor-pointer" title="Refresh Ecowitt PWS">↻</button>
              <button type="button" data-action="open-pws-settings" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-gray-300 text-xs cursor-pointer" title="PWS Settings">⚙</button>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-3 mb-3">
            <button type="button" data-action="toggle-pws-units" class="text-left p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 hover:border-cyan-600/50 cursor-pointer" title="Click to toggle Metric / Imperial units">
              <div class="text-[10px] uppercase tracking-wider text-blue-400">WS90 Temp ⇄</div>
              <div class="text-2xl font-extrabold text-white mt-0.5">${escapeHtml(_fmtTemp(r.outdoor?.tempC, isMetric))}</div>
              <div class="text-[11px] text-gray-400 mt-0.5">Feels ${escapeHtml(_fmtTemp(r.outdoor?.feelsLikeC, isMetric))} &bull; ${Number.isFinite(r.outdoor?.humidityPct) ? `${Math.round(r.outdoor.humidityPct)}%` : '--'}</div>
              <div class="text-[10px] font-mono mt-0.5 ${frostRisk || dewRisk ? 'text-amber-300' : 'text-gray-400'}">Dew ${escapeHtml(_fmtTemp(r.outdoor?.dewPointC, isMetric))}${frostRisk ? ' • Frost' : dewRisk ? ' • Dew Risk' : ''}</div>
            </button>

            <button type="button" data-action="toggle-pws-units" class="text-left p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 hover:border-cyan-600/50 cursor-pointer" title="Click to toggle Metric / Imperial units">
              <div class="text-[10px] uppercase tracking-wider text-cyan-400">Wind (${escapeHtml(compass || '--')}) ⇄</div>
              <div class="text-2xl font-extrabold text-white mt-0.5">${escapeHtml(_fmtWind(r.wind?.speedKmh, isMetric))}</div>
              <div class="text-[11px] text-gray-400 mt-0.5">Gust ${escapeHtml(_fmtWind(r.wind?.gustKmh, isMetric))}</div>
              <div class="text-[10px] font-mono text-gray-400 mt-0.5">Dir ${Number.isFinite(r.wind?.dirDeg) ? `${Math.round(r.wind.dirDeg)}°` : '--'}</div>
            </button>

            <button type="button" data-action="toggle-pws-units" class="text-left p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 hover:border-cyan-600/50 cursor-pointer" title="Click to toggle Metric / Imperial units">
              <div class="text-[10px] uppercase tracking-wider text-purple-400">Barometer ⇄</div>
              <div class="text-2xl font-extrabold text-white mt-0.5">${escapeHtml(_fmtPressure(r.pressure?.relativeHpa, isMetric))}</div>
              <div class="text-[11px] font-mono text-cyan-300 mt-0.5">${escapeHtml(trendArrow)}</div>
              <div class="text-[10px] font-mono text-gray-400 mt-0.5">${escapeHtml(deltaText)}</div>
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div class="p-2.5 rounded-lg bg-slate-900/40 border border-slate-800/80">
              <div class="flex items-center justify-between text-[10px] uppercase tracking-wider text-amber-300 mb-1">
                <span>☀ Solar &amp; UV</span>
                <span class="font-mono">UV ${Number.isFinite(r.solar?.uvi) ? r.solar.uvi : '--'}</span>
              </div>
              <div class="text-sm font-bold text-gray-100">${Number.isFinite(r.solar?.irradianceWm2) ? `${r.solar.irradianceWm2.toFixed(0)} W/m²` : '--'}</div>
              <div class="text-[10px] text-gray-400 mt-0.5">${Number.isFinite(r.solar?.uvi) && r.solar.uvi >= 6 ? 'High UV' : Number.isFinite(r.solar?.uvi) && r.solar.uvi >= 3 ? 'Moderate UV' : 'Low / Dark'}</div>
            </div>

            <div class="p-2.5 rounded-lg bg-slate-900/40 border ${isRaining ? 'border-cyan-500/70 bg-cyan-950/20' : 'border-slate-800/80'}">
              <div class="flex items-center justify-between text-[10px] uppercase tracking-wider ${isRaining ? 'text-cyan-300 font-bold' : 'text-sky-400'} mb-1">
                <span>🌧 Rain Dual</span>
                <span>${isRaining ? 'ACTIVE' : 'Dry'}</span>
              </div>
              <div class="text-[11px] font-mono text-gray-200">WS90: ${escapeHtml(_fmtRain(piezo.dailyMm ?? 0, isMetric))} <span class="text-gray-400">(${escapeHtml(_fmtRain(piezo.rateMmHr ?? 0, isMetric, true))})</span></div>
              <div class="text-[11px] font-mono text-gray-300 mt-0.5">WH40: ${escapeHtml(_fmtRain(bucket.dailyMm ?? 0, isMetric))} <span class="text-gray-400">(Ev ${escapeHtml(_fmtRain(bucket.eventMm ?? 0, isMetric))})</span></div>
            </div>

            <div class="p-2.5 rounded-lg bg-slate-900/40 border ${hasRecentStrike ? 'border-amber-500/70 bg-amber-950/20' : 'border-slate-800/80'}">
              <div class="flex items-center justify-between text-[10px] uppercase tracking-wider ${hasRecentStrike ? 'text-amber-300 font-bold' : 'text-yellow-400'} mb-1">
                <span>⚡ WH57 Strikes</span>
                <span>${Number.isFinite(lgt.dailyStrikes) ? `${lgt.dailyStrikes} today` : '--'}</span>
              </div>
              <div class="text-sm font-bold text-gray-100">${Number.isFinite(lgt.distanceKm) ? escapeHtml(_fmtDist(lgt.distanceKm, isMetric)) : 'No Range'}</div>
              <div class="text-[10px] font-mono text-gray-400 mt-0.5">${Number.isFinite(lgt.lastStrikeAgeMin) ? `Last: ${lgt.lastStrikeAgeMin}m ago` : 'No recent strike'}</div>
            </div>
          </div>
          ${powerStripHtml}
        </div>

        <div class="mt-3 pt-2 border-t border-gray-800 flex items-center justify-between text-[10px] font-mono text-gray-400">
          <span>Updated: ${r.timestamp ? escapeHtml(formatTimeForZone(r.timestamp, timezone)) : '--'}</span>
          <button type="button" data-action="toggle-pws-units" class="text-cyan-400 hover:text-cyan-300 cursor-pointer">${isMetric ? 'Metric (°C / km/h / hPa)' : 'Imperial (°F / mph / inHg)'} ⇄</button>
        </div>
      </div>`;
  }

  function renderPwsAqinCard(pwsState, options = {}) {
    const container = document.getElementById('pws-aqin-container');
    if (!container) return;
    _bindContainer(container);
    lastState = pwsState;
    lastOptions = { ...lastOptions, ...options };

    const { isSimulationMode = false, timezone = 'UTC' } = lastOptions;
    if (_renderSetupOrPausedState(container, '🌬️ Indoor Air Quality (AQIN)', pwsState, { isSimulationMode, isCompact: false })) {
      return;
    }

    const r = pwsState.reading;
    const aq = r.aqin;
    if (!aq) {
      container.innerHTML = `
        <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full card-live">
          <div class="flex items-center justify-between border-b border-gray-700 pb-2 mb-3">
            <h3 class="text-xl font-semibold text-gray-200">🌬️ Indoor Air Quality (AQIN)</h3>
            <span class="text-[10px] font-mono text-gray-400">NO AQIN</span>
          </div>
          <p class="text-xs text-gray-400 my-auto">AQIN sensor channel was not present in the latest Ecowitt station payload.</p>
        </div>`;
      return;
    }

    const isMetric = safeStorage.get('swm_weather_units') !== 'imperial';
    const aqStatus = _aqinStatus(aq);
    const aqDev = r.batteries?.devices?.aqin;
    const aqBattLow = aqDev ? aqDev.isLow : r.batteries?.lowBatteryKeys?.some((k) => /co2|pm25|pm1|pm4|aqi|wh45|wh46|aqin/i.test(k));
    const powerHtml = aqDev
      ? _renderDevicePowerBadge('AQIN', aqDev, aqDev.isDc ? 'AQI Combo Sensor: External DC Power' : 'AQI Combo Sensor Battery')
      : `<span>${escapeHtml(aqBattLow ? '🔋 AQIN Low Batt' : 'AQIN OK')}</span>`;
    const humComfort = !Number.isFinite(aq.humidityPct)
      ? '--'
      : aq.humidityPct < 30
        ? 'Dry Air'
        : aq.humidityPct > 55
          ? 'Humid'
          : 'Comfortable';
    const co2Tag = !Number.isFinite(aq.co2Ppm)
      ? ''
      : aq.co2Ppm > 1500
        ? '<span class="px-1 rounded border text-[9px] font-mono text-red-300 border-red-700/70 bg-red-950/40">High</span>'
        : aq.co2Ppm >= 1000
          ? '<span class="px-1 rounded border text-[9px] font-mono text-amber-300 border-amber-700/70 bg-amber-950/30">Fair</span>'
          : '<span class="px-1 rounded border text-[9px] font-mono text-emerald-300 border-emerald-800/70 bg-emerald-950/30">Good</span>';

    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full card-live ${aqStatus.card}">
        <div>
          <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2 gap-2">
            <h3 class="text-xl font-semibold text-gray-200">🌬️ Indoor Air Quality (AQIN)</h3>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="px-2 py-0.5 rounded border text-[10px] font-mono ${aqStatus.badge}">${escapeHtml(aqStatus.label)}</span>
              <span class="status-circle ${aqStatus.circle}"></span>
              <button type="button" data-action="refresh-pws" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 text-xs cursor-pointer" title="Refresh Ecowitt PWS">↻</button>
              <button type="button" data-action="open-pws-settings" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-gray-300 text-xs cursor-pointer" title="PWS Settings">⚙</button>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div class="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
              <div class="flex items-center justify-between gap-1 mb-0.5">
                <span class="text-[10px] uppercase tracking-wider text-emerald-400">CO₂ Level</span>
                ${co2Tag}
              </div>
              <div class="text-lg font-extrabold text-white">${Number.isFinite(aq.co2Ppm) ? `${Math.round(aq.co2Ppm)} <span class="text-xs font-normal text-gray-400">ppm</span>` : '--'}</div>
              <div class="text-[10px] font-mono text-gray-400 mt-0.5">24h Avg: ${Number.isFinite(aq.co2Avg24hPpm) ? `${Math.round(aq.co2Avg24hPpm)} ppm` : '--'}</div>
            </div>

            ${_renderPmTile('PM2.5', aq.pm25, aq.pm25UgM3)}

            <button type="button" data-action="toggle-pws-units" class="text-left p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 hover:border-cyan-600/50 cursor-pointer" title="Click to toggle °F / °C">
              <div class="text-[10px] uppercase tracking-wider text-blue-400 mb-0.5">T&amp;RH Indoor ⇄</div>
              <div class="text-lg font-bold text-gray-100">${escapeHtml(_fmtTemp(aq.tempC, isMetric))} <span class="text-sm font-mono text-cyan-300">${Number.isFinite(aq.humidityPct) ? `${Math.round(aq.humidityPct)}%` : '--'}</span></div>
              <div class="text-[10px] text-gray-400 mt-0.5">${humComfort}</div>
            </button>

            ${_renderPmTile('PM1.0', aq.pm1, aq.pm1UgM3)}
            ${_renderPmTile('PM4.0', aq.pm4, aq.pm4UgM3)}
            ${_renderPmTile('PM10', aq.pm10, aq.pm10UgM3)}
          </div>
        </div>

        <div class="mt-3 pt-2 border-t border-gray-800 flex items-center justify-between text-[10px] font-mono text-gray-400 gap-2">
          <div class="flex items-center gap-1.5 flex-wrap">${powerHtml}<span>&bull; ${escapeHtml(_fmtAge(r.ageMin))} &bull; ${r.timestamp ? escapeHtml(formatTimeForZone(r.timestamp, timezone)) : '--'}</span></div>
          <button type="button" data-action="toggle-pws-units" class="text-cyan-400 hover:text-cyan-300 cursor-pointer shrink-0">${isMetric ? 'Metric (°C)' : 'Imperial (°F)'} ⇄</button>
        </div>
      </div>`;
  }

  return { renderPwsOutdoorCard, renderPwsAqinCard };
})();
