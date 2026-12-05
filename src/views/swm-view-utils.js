import { KPI_COLOR_MAP, STATUS_COLORS, VISUAL_LANGUAGE_CONFIG } from '../config/swm-config.js';
import { escapeHtml } from '../utils/sanitize.js';

export const SWMViewUtils = {
  getKpInformation(kp) {
    if (kp === null || isNaN(kp)) {
      return { gScale: 'N/A', activityLevel: 'Undefined', colorConstantName: 'COLOR_UNDEFINED_MEDIUM_GRAY' };
    }
    const states = VISUAL_LANGUAGE_CONFIG['Kp Index']?.states;
    if (states) {
      const state = states.find((s) => kp >= s.min) || states[states.length - 1];
      if (state) {
        const match = state.label.match(/^(G\d)/);
        return {
          gScale: match ? match[1] : 'G0',
          activityLevel: state.label,
          colorConstantName: state.colorKey || 'COLOR_UNDEFINED_MEDIUM_GRAY',
        };
      }
    }
    return { gScale: 'G0', activityLevel: 'Quiet', colorConstantName: 'COLOR_G0_QUIET_LIGHT_GREEN' };
  },

  getGScale(kpValue) {
    const info = this.getKpInformation(kpValue);
    const hex = KPI_COLOR_MAP[info.colorConstantName] || '#9ca3af';
    return { scale: `(${info.gScale})`, colorClass: 'text-white', hex };
  },

  getKpColorRGB(kpValue) {
    const info = this.getKpInformation(kpValue);
    return KPI_COLOR_MAP[info.colorConstantName] || '#9ca3af';
  },

  getLagStatus(dataTimestamp) {
    if (!dataTimestamp) return { status: 'unknown', diffMins: 0 };
    const ts = dataTimestamp instanceof Date ? dataTimestamp : new Date(dataTimestamp);
    if (isNaN(ts.getTime())) return { status: 'unknown', diffMins: 0 };
    const diffMins = (Date.now() - ts.getTime()) / 60000;
    if (diffMins > 60) return { status: 'stale', diffMins: Math.floor(diffMins) };
    if (diffMins > 20) return { status: 'lag', diffMins: Math.floor(diffMins) };
    return { status: 'live', diffMins: Math.floor(diffMins) };
  },

  getStatus(metricName, currentValue, previousValue) {
    const status = { color: STATUS_COLORS.slate, trend: '→', trendText: 'STEADY', description: 'Initializing...' };
    const currentNum = parseFloat(currentValue);
    const prevNum = parseFloat(previousValue) || currentNum;
    const diff = currentNum - prevNum;

    const config = VISUAL_LANGUAGE_CONFIG[metricName];
    if (config) {
      if (config.states[0].max !== undefined) {
        const state = config.states.find((s) => currentNum <= s.max);
        if (state) {
          status.color = STATUS_COLORS[state.color] || STATUS_COLORS.slate;
          status.description = state.label;
        }
      } else if (config.states[0].min !== undefined) {
        const state = config.states.find((s) => currentNum >= s.min);
        if (state) {
          if (state.colorKey) {
            status.hex = KPI_COLOR_MAP[state.colorKey];
            if (state.colorKey.includes('RED')) status.color = STATUS_COLORS.red;
            else if (state.colorKey.includes('ORANGE')) status.color = STATUS_COLORS.orange;
            else if (state.colorKey.includes('YELLOW')) status.color = STATUS_COLORS.yellow;
            else if (state.colorKey.includes('GREEN')) status.color = STATUS_COLORS.green;
            else status.color = STATUS_COLORS.slate;
          } else {
            status.color = STATUS_COLORS[state.color] || STATUS_COLORS.slate;
          }
          status.description = state.label;
        }
      }

      const significant = metricName === 'Solar Wind Speed' ? 10 : 0.5;
      if (metricName === 'Predicted Arrival Time' && Math.abs(diff) < 0.1) {
        status.trend = '→';
        status.trendText = config.trendVocabulary.steady;
      } else if (metricName === 'Solar Wind Temperature' && Math.abs(diff) < 1000) {
        status.trend = '→';
        status.trendText = config.trendVocabulary.steady;
      } else if (Math.abs(diff) < significant) {
        status.trend = '→';
        status.trendText = config.trendVocabulary.steady;
      } else if (diff > 0) {
        status.trend = '↑';
        status.trendText = config.trendVocabulary.rising;
      } else {
        status.trend = '↓';
        status.trendText = config.trendVocabulary.falling;
      }
    }
    return status;
  },

  resetCardState(element) {
    if (!element) return;
    element.classList.remove(
      'card-live',
      'card-test',
      'card-fallback',
      'status-card-live',
      'status-card-test',
      'status-card-fallback',
      'glowing-red',
      'glowing-yellow',
      'border-red-500',
      'bg-red-900/10',
      'border-2',
      'card-backfill-yellow'
    );
  },

  renderSkeletonCard(containerId, metricName, unit) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = `
      <div class="metric-card card-fallback p-5 rounded-xl shadow-lg flex flex-col h-full">
        <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
          <h3 class="text-xl font-semibold text-gray-400">${escapeHtml(metricName)}</h3>
          <span class="status-circle bg-gray-600"></span>
        </div>
        <div class="flex-grow flex flex-col justify-center items-center">
          <p class="text-2xl font-bold text-gray-500">N/A</p>
          <p class="text-sm text-gray-500">${escapeHtml(unit)}</p>
          <p class="text-xs-caps text-gray-500 mt-2">Loading...</p>
        </div>
      </div>
    `;
  },
};
