import { escapeHtml } from '../utils/sanitize.js';
import { formatShortDate, formatTimeForZone } from '../utils/time.js';

function _formatCalendarDay(dateObj, timezone = 'UTC') {
  if (!(dateObj instanceof Date) || isNaN(dateObj.getTime())) return 'N/A';
  return dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: timezone === 'UTC' ? 'UTC' : undefined,
  });
}

export const SWMViewAstroEvents = {
  renderSkyWatchCard(events, { isSimulationMode = false, timezone = 'UTC', now = new Date() } = {}) {
    const container = document.getElementById('sky-watch-container');
    if (!container) return;

    const borderClass = isSimulationMode ? 'card-test' : 'card-live';
    const newMoonStr = events?.nextNewMoon ? _formatCalendarDay(events.nextNewMoon, timezone) : 'N/A';
    const fullMoonStr = events?.nextFullMoon ? _formatCalendarDay(events.nextFullMoon, timezone) : 'N/A';
    const darkStart = events?.darkWindow?.start ? formatTimeForZone(events.darkWindow.start, timezone) : 'N/A';
    const darkEnd = events?.darkWindow?.end ? formatTimeForZone(events.darkWindow.end, timezone) : 'N/A';

    const showersHtml = (events?.showers || [])
      .map((s) => {
        const badgeColor = s.isActive ? 'text-green-400 border-green-700 bg-green-900/20' : 'text-blue-300 border-blue-800 bg-blue-900/20';
        const ratingColor = s.moonPct < 25 ? 'text-green-400' : s.moonPct < 60 ? 'text-yellow-300' : 'text-orange-400';
        return `
          <div class="p-2 rounded bg-gray-900/50 border border-gray-800 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="text-sm font-bold text-gray-200 truncate">${escapeHtml(s.name)}</span>
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded border ${badgeColor}">${escapeHtml(s.status)}</span>
              </div>
              <div class="text-[11px] text-gray-400 mt-0.5">
                Peak ${escapeHtml(_formatCalendarDay(s.peakDate, timezone))} &bull; ZHR ~${escapeHtml(s.zhr)} &bull; ${escapeHtml(s.radiant)}
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs font-bold ${ratingColor}">${escapeHtml(s.viewingRating)}</div>
              <div class="text-[10px] font-mono text-gray-400">${escapeHtml(s.moonPct)}% Moon</div>
            </div>
          </div>`;
      })
      .join('');

    container.innerHTML = `
      <div class="metric-card ${borderClass} p-5 rounded-xl shadow-lg h-full flex flex-col justify-between min-h-card">
        <div>
          <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
            <h3 class="text-xl font-semibold text-gray-200">🔭 Sky Watch (Astro Events)</h3>
            <span class="text-[10px] font-mono text-blue-300 uppercase">Dark Sky Calendar</span>
          </div>

          <div class="grid grid-cols-3 gap-2 mb-3 text-center bg-gray-900/40 p-2 rounded border border-gray-800">
            <div>
              <p class="text-[10px] uppercase text-gray-400">True Dark</p>
              <p class="text-xs font-mono font-bold text-blue-300 mt-0.5">${escapeHtml(darkStart)} → ${escapeHtml(darkEnd)}</p>
            </div>
            <div>
              <p class="text-[10px] uppercase text-gray-400">Next New Moon</p>
              <p class="text-xs font-mono font-bold text-green-400 mt-0.5">${escapeHtml(newMoonStr)}</p>
            </div>
            <div>
              <p class="text-[10px] uppercase text-gray-400">Next Full Moon</p>
              <p class="text-xs font-mono font-bold text-amber-300 mt-0.5">${escapeHtml(fullMoonStr)}</p>
            </div>
          </div>

          ${
            events?.topPlanet
              ? `<div class="mb-2.5 px-2.5 py-1.5 rounded bg-gray-900/50 border border-gray-800 flex items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-2">
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escapeHtml(events.topPlanet.color || '#facc15')}"></span>
                    <span class="text-[10px] uppercase tracking-wider text-gray-400 font-mono">Top Planet Tonight</span>
                    <span class="font-bold text-gray-100">${escapeHtml(events.topPlanet.name)}</span>
                  </div>
                  <span class="font-mono text-blue-300">${Math.round(events.topPlanet.altitude)}° ${escapeHtml(events.topPlanet.cardinal)}</span>
                </div>`
              : ''
          }

          <div class="space-y-2">${showersHtml || '<p class="text-xs text-gray-500 italic">No upcoming showers computed.</p>'}</div>
        </div>
        <p class="mt-3 text-[11px] text-gray-400">Moon illumination is evaluated on each shower's peak night (${escapeHtml(formatShortDate(now, timezone))}).</p>
      </div>
    `;
  },
};
