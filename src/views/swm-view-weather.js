import { STATUS_COLORS, WEATHER_CONFIG } from '../config/swm-config.js';
import { escapeHtml } from '../utils/sanitize.js';
import { safeStorage } from '../utils/storage.js';
import { formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

export const SWMViewWeather = (() => {
  let isMetric = safeStorage.get('swm_weather_units') !== 'imperial';
  let lastRenderData = null;
  let lastOptions = { isSimulationMode: false, timezone: 'UTC' };
  let bound = false;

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
    return wmoData ? { description: wmoData.description, icon: wmoData.icon } : { description: 'Unknown', icon: '❓' };
  }

  function _getPrecipLabel(code, prob) {
    if (prob <= 0) return 'No Precipitation';
    const wmoData = WEATHER_CONFIG.WMO_CODES?.[code];
    const type = wmoData?.type || 'Precipitation';
    return `${type}: ${prob}%`;
  }

  function toggleUnits() {
    isMetric = !isMetric;
    safeStorage.set('swm_weather_units', isMetric ? 'metric' : 'imperial');
    if (lastRenderData) {
      renderWeatherCard(lastRenderData, lastOptions);
    }
  }

  function _ensureDelegatedListener(container) {
    if (bound) return;
    container.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="toggle-weather-units"]')) {
        toggleUnits();
      }
    });
    bound = true;
  }

  function renderWeatherCard(weatherData, options = {}) {
    const container = document.getElementById('local-conditions-container');
    if (!container) return;

    _ensureDelegatedListener(container);
    lastRenderData = weatherData;
    lastOptions = { ...lastOptions, ...options };

    const { isSimulationMode = false, timezone = 'UTC' } = lastOptions;
    const data = weatherData?.currentWeather;
    const rating = weatherData?.rating;
    const isFallback = !weatherData || weatherData.isStale || !data;

    SWMViewUtils.resetCardState(container.querySelector('.metric-card'));
    if (isFallback) {
      SWMViewUtils.renderSkeletonCard('local-conditions-container', 'Local Conditions', 'Forecast Unavailable');
      return;
    }

    const tempC = data.temperature_2m;
    const windKmh = data.wind_speed_10m;
    const tempF = _celsiusToFahrenheit(tempC);
    const windMph = _kmhToMph(windKmh);

    const tempDisplay = isMetric ? tempC.toFixed(1) : tempF.toFixed(0);
    const tempUnit = isMetric ? '°C' : '°F';
    const windDisplay = isMetric ? windKmh.toFixed(0) : windMph.toFixed(1);
    const windUnit = isMetric ? 'km/h' : 'mph';

    const altTempDisplay = isMetric ? tempF.toFixed(0) : tempC.toFixed(1);
    const altTempUnit = isMetric ? '°F' : '°C';
    const altWindDisplay = isMetric ? windMph.toFixed(1) : windKmh.toFixed(0);
    const altWindUnit = isMetric ? 'mph' : 'km/h';

    const cloudCover = Math.round(data.cloud_cover ?? 0);
    const precipProb = Math.round(data.precipitation_probability ?? 0);
    const wmoInfo = _getWmoDescription(data.weather_code);
    const timeString = formatTimeForZone(data.time, timezone);
    const precipLabel = _getPrecipLabel(data.weather_code, precipProb);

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

    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col h-full transition-all ${borderClass}">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-200">Local Conditions</h3>
          <div class="flex items-center">
            <span class="text-sm font-medium text-gray-400 mr-2">${wmoInfo.icon} ${escapeHtml(wmoInfo.description)}</span>
            <span class="status-circle ${statusCircleColor} ml-2"></span>
          </div>
        </div>
        <div class="flex-grow flex flex-col justify-start gap-4">
          <div class="flex items-start justify-between">
            <div class="flex flex-col">
              <p class="text-xs-caps text-blue-400">Visibility Status</p>
              <p class="text-3xl font-extrabold leading-none mt-1 ${colorConfig.text}">${cloudCover}% Obscured</p>
              <p class="text-sm text-gray-400 mt-1">${escapeHtml(precipLabel)}</p>
            </div>
            <div class="text-right">
              <p class="text-xs-caps text-gray-400">Forecast Time</p>
              <p class="text-sm font-mono text-gray-200 mt-1">${escapeHtml(timeString)}</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4 border-t border-gray-800 pt-3">
            <button type="button" data-action="toggle-weather-units" class="flex flex-col text-left cursor-pointer group" title="Click to swap Units">
              <span class="text-xs-caps text-gray-400 group-hover:text-blue-400 transition-colors">Temperature ⇄</span>
              <span class="text-2xl font-bold text-white">${escapeHtml(tempDisplay)}${tempUnit}</span>
              <span class="text-xs text-gray-400">(${escapeHtml(altTempDisplay)}${altTempUnit})</span>
            </button>
            <button type="button" data-action="toggle-weather-units" class="flex flex-col text-left cursor-pointer group" title="Click to swap Units">
              <span class="text-xs-caps text-gray-400 group-hover:text-blue-400 transition-colors">Wind Speed ⇄</span>
              <span class="text-2xl font-bold text-white">${escapeHtml(windDisplay)} ${windUnit}</span>
              <span class="text-xs text-gray-400">(${escapeHtml(altWindDisplay)} ${altWindUnit})</span>
            </button>
          </div>
        </div>

        <p class="mt-4 text-sm font-medium text-white p-2 rounded-md ${colorConfig.bg}/30 border ${borderBg}/50">
          ${escapeHtml(rating.description)}
        </p>
      </div>
    `;
  }

  return { renderWeatherCard, toggleUnits };
})();
