import { PWS_CONFIG } from '../config/swm-config.js';
import { escapeHtml } from '../utils/sanitize.js';
import { safeStorage } from '../utils/storage.js';
import { formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

function _fmtZoneTemp(tempC, isMetric) {
  if (!Number.isFinite(tempC)) return '--';
  return isMetric ? `${tempC.toFixed(1)}°C` : `${(tempC * 1.8 + 32).toFixed(1)}°F`;
}

function _loadLabelPrefs() {
  const saved = safeStorage.getJson(PWS_CONFIG.LABELS_STORAGE_KEY, null);
  return {
    labels: saved?.labels && typeof saved.labels === 'object' ? { ...saved.labels } : {},
    hidden: saved?.hidden && typeof saved.hidden === 'object' ? { ...saved.hidden } : {},
  };
}

function _saveLabelPrefs(prefs) {
  safeStorage.setJson(PWS_CONFIG.LABELS_STORAGE_KEY, {
    labels: prefs?.labels || {},
    hidden: prefs?.hidden || {},
  });
}

function _defaultLabel(kind, channel) {
  if (kind === 'wh31e') return `WH31E Ch ${channel}`;
  if (kind === 'wh34') return `WH34 Probe ${channel}`;
  return `Soil Ch ${channel}`;
}

function _collectAllZones(zones) {
  const list = [];
  for (const z of zones?.wh31e || []) {
    list.push({ ...z, kind: 'wh31e', defaultName: _defaultLabel('wh31e', z.channel) });
  }
  for (const z of zones?.wh34 || []) {
    list.push({ ...z, kind: 'wh34', defaultName: _defaultLabel('wh34', z.channel) });
  }
  for (const z of zones?.soil || []) {
    list.push({ ...z, kind: 'soil', defaultName: _defaultLabel('soil', z.channel) });
  }
  return list;
}

function _formatBattery(batt) {
  if (batt === 'low') return { isLow: true, label: 'LOW', badge: '<span class="px-1 rounded text-[9px] font-mono bg-amber-950/70 border border-amber-600/70 text-amber-300" title="Low Battery">🔋 LOW</span>' };
  if (!batt || typeof batt !== 'object') return { isLow: false, label: '', badge: '' };
  if (batt.isLow) {
    return { isLow: true, label: batt.label, badge: `<span class="px-1 rounded text-[9px] font-mono bg-amber-950/70 border border-amber-600/70 text-amber-300" title="Low Battery: ${escapeHtml(batt.label)}">🔋 ${escapeHtml(batt.label)}</span>` };
  }
  return { isLow: false, label: batt.label, badge: `<span class="px-1 rounded text-[9px] font-mono text-emerald-400/85 bg-emerald-950/30 border border-emerald-900/60" title="Battery: ${escapeHtml(batt.label)}">${escapeHtml(batt.label)}</span>` };
}

function _renderTile(item, customName, isMetric) {
  const label = (customName || '').trim() || item.defaultName;
  const battInfo = _formatBattery(item.battery);
  const lowBat = battInfo.isLow;
  const battBadge = battInfo.badge;

  if (item.kind === 'soil') {
    const pct = Number.isFinite(item.moisturePct) ? Math.max(0, Math.min(100, Math.round(item.moisturePct))) : null;
    const barCls = pct === null ? 'bg-slate-600' : pct < 20 ? 'bg-amber-500' : pct > 75 ? 'bg-cyan-400' : 'bg-emerald-400';
    return `
      <div class="p-2 rounded-lg bg-slate-900/55 border ${lowBat ? 'border-amber-600/60' : 'border-slate-800'} flex flex-col justify-between gap-1">
        <div class="flex items-center justify-between gap-1">
          <span class="text-[11px] font-semibold text-gray-200 truncate" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
          ${battBadge}
        </div>
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-base font-bold text-emerald-300">${pct !== null ? `${pct}%` : '--'}</span>
          <span class="text-[10px] font-mono text-gray-400">${Number.isFinite(item.ad) ? `AD ${Math.round(item.ad)}` : 'Moisture'}</span>
        </div>
        <div class="w-full h-1.5 rounded bg-slate-800 overflow-hidden">
          <div class="h-full ${barCls}" style="width: ${pct ?? 0}%"></div>
        </div>
      </div>`;
  }

  return `
    <div class="p-2 rounded-lg bg-slate-900/55 border ${lowBat ? 'border-amber-600/60' : 'border-slate-800'}">
      <div class="flex items-center justify-between gap-1">
        <span class="text-[11px] font-semibold text-gray-200 truncate" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
        ${battBadge}
      </div>
      <div class="flex items-baseline justify-between gap-1 mt-0.5">
        <span class="text-sm font-bold text-white">${escapeHtml(_fmtZoneTemp(item.tempC, isMetric))}</span>
        ${item.kind === 'wh31e' ? `<span class="text-[11px] font-mono text-cyan-300">${Number.isFinite(item.humidityPct) ? `${Math.round(item.humidityPct)}%` : '--'}</span>` : '<span class="text-[10px] font-mono text-gray-500">Probe</span>'}
      </div>
    </div>`;
}

function _renderEditPanel(allZones, prefs) {
  const rows = allZones
    .map((item) => {
      const savedName = prefs.labels[item.id] ?? '';
      const isVisible = !prefs.hidden[item.id];
      return `
        <div class="flex items-center gap-2 p-1.5 rounded bg-slate-900/60 border border-slate-800 text-xs">
          <input type="checkbox" data-zone-visible-id="${escapeHtml(item.id)}" ${isVisible ? 'checked' : ''} class="accent-cyan-400 cursor-pointer shrink-0" title="Show this channel" />
          <span class="text-[10px] font-mono text-gray-400 w-24 shrink-0 truncate">${escapeHtml(item.defaultName)}</span>
          <input type="text" maxlength="28" data-zone-label-id="${escapeHtml(item.id)}" value="${escapeHtml(savedName)}" placeholder="${escapeHtml(item.defaultName)}" class="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-gray-100 text-xs focus:outline-none focus:border-cyan-500" />
        </div>`;
    })
    .join('');

  return `
    <div class="space-y-1.5 max-h-72 overflow-y-auto pr-1">${rows}</div>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
      <button type="button" data-action="reset-zone-labels" class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-gray-300 text-xs cursor-pointer">Reset Defaults</button>
      <div class="flex items-center gap-2">
        <button type="button" data-action="cancel-zone-edit" class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-gray-300 text-xs cursor-pointer">Cancel</button>
        <button type="button" data-action="save-zone-labels" class="px-3 py-1 rounded bg-cyan-800/80 hover:bg-cyan-700 border border-cyan-500/70 text-white text-xs font-semibold cursor-pointer">Save Labels</button>
      </div>
    </div>`;
}

export const SWMViewPwsZones = (() => {
  const boundContainers = new WeakSet();
  let editMode = false;
  let lastState = null;
  let lastOptions = {};

  function _bindContainer(container) {
    if (!container || boundContainers.has(container)) return;
    container.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="toggle-zones-edit"]')) {
        editMode = !editMode;
        if (lastState) renderPwsZonesCard(lastState, lastOptions);
        return;
      }
      if (e.target.closest('[data-action="cancel-zone-edit"]')) {
        editMode = false;
        if (lastState) renderPwsZonesCard(lastState, lastOptions);
        return;
      }
      if (e.target.closest('[data-action="save-zone-labels"]')) {
        const nextLabels = {};
        const nextHidden = {};
        container.querySelectorAll('[data-zone-label-id]').forEach((input) => {
          const id = input.getAttribute('data-zone-label-id');
          const val = input.value.trim();
          if (id && val) nextLabels[id] = val;
        });
        container.querySelectorAll('[data-zone-visible-id]').forEach((cb) => {
          const id = cb.getAttribute('data-zone-visible-id');
          if (id && !cb.checked) nextHidden[id] = true;
        });
        _saveLabelPrefs({ labels: nextLabels, hidden: nextHidden });
        editMode = false;
        if (lastState) renderPwsZonesCard(lastState, lastOptions);
        return;
      }
      if (e.target.closest('[data-action="reset-zone-labels"]')) {
        safeStorage.remove(PWS_CONFIG.LABELS_STORAGE_KEY);
        editMode = false;
        if (lastState) renderPwsZonesCard(lastState, lastOptions);
        return;
      }
      if (e.target.closest('[data-action="toggle-zone-units"]')) {
        const nextMetric = safeStorage.get('swm_weather_units') === 'imperial';
        safeStorage.set('swm_weather_units', nextMetric ? 'metric' : 'imperial');
        if (lastState) renderPwsZonesCard(lastState, lastOptions);
        if (typeof lastOptions.onUnitsChange === 'function') {
          lastOptions.onUnitsChange(nextMetric);
        }
        return;
      }
      if (e.target.closest('[data-action="open-pws-settings"]')) {
        if (typeof lastOptions.onOpenSettings === 'function') lastOptions.onOpenSettings();
      }
    });
    boundContainers.add(container);
  }

  function renderPwsZonesCard(pwsState, options = {}) {
    const container = document.getElementById('pws-zones-container');
    if (!container) return;
    _bindContainer(container);
    lastState = pwsState;
    lastOptions = { ...lastOptions, ...options };

    const { isSimulationMode = false, timezone = 'UTC' } = lastOptions;
    if (isSimulationMode) {
      container.innerHTML = `
        <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full card-test">
          <div class="flex items-center justify-between border-b border-gray-700 pb-2 mb-3">
            <h3 class="text-xl font-semibold text-gray-200">🌡️ Property Sensors (PWS)</h3>
            <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-950/60 border border-amber-600/60 text-amber-300">TEST MODE</span>
          </div>
          <p class="text-xs text-gray-400 my-auto">Live WH31E / WH34 / Soil property sensors are paused during CME simulation replay.</p>
        </div>`;
      return;
    }

    if (!pwsState?.configured && !pwsState?.reading) {
      container.innerHTML = `
        <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full border border-slate-700/80 bg-slate-900/40">
          <div class="flex items-center justify-between border-b border-gray-700 pb-2 mb-3">
            <h3 class="text-xl font-semibold text-gray-200">🌡️ Property Sensors (PWS)</h3>
            <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 border border-slate-600 text-slate-300">NOT CONFIGURED</span>
          </div>
          <p class="text-xs text-gray-400 mb-3">Connect your Ecowitt HP2560 in Settings -> PWS to display WH31E room channels, WH34 probes, and Soil moisture with custom labels.</p>
          <div class="flex justify-end">
            <button type="button" data-action="open-pws-settings" class="px-3 py-1.5 rounded bg-cyan-900/60 hover:bg-cyan-800/70 border border-cyan-500/60 text-cyan-200 text-xs font-semibold cursor-pointer">⚙ Configure PWS</button>
          </div>
        </div>`;
      return;
    }

    if (!pwsState?.reading) {
      SWMViewUtils.renderSkeletonCard('pws-zones-container', '🌡️ Property Sensors (PWS)', 'Fetching Property Sensors...');
      return;
    }

    const r = pwsState.reading;
    const zones = r.zones || {};
    const allZones = _collectAllZones(zones);
    const prefs = _loadLabelPrefs();
    const isMetric = safeStorage.get('swm_weather_units') !== 'imperial';

    const countParts = [];
    if (zones.wh31e?.length) countParts.push(`${zones.wh31e.length}× WH31E`);
    if (zones.wh34?.length) countParts.push(`${zones.wh34.length}× WH34`);
    if (zones.soil?.length) countParts.push(`${zones.soil.length}× Soil`);
    const summaryCounts = countParts.length ? countParts.join(' • ') : 'No zone channels';
    const lowBattCount = allZones.filter((z) => z.battery === 'low' || z.battery?.isLow).length;
    const lowBattPill = lowBattCount > 0
      ? `<span class="ml-1.5 px-1.5 py-0.2 rounded border text-[9px] font-mono bg-amber-950/60 border-amber-600/70 text-amber-300">🔋 ${lowBattCount} Low</span>`
      : '';

    let bodyHtml;
    if (allZones.length === 0) {
      bodyHtml = '<p class="text-xs text-gray-400 my-auto">No auxiliary WH31E, WH34, or Soil channels reported by the console.</p>';
    } else if (editMode) {
      bodyHtml = _renderEditPanel(allZones, prefs);
    } else {
      const visible = allZones.filter((item) => !prefs.hidden[item.id]);
      const hiddenCount = allZones.length - visible.length;
      const wh31eTiles = visible.filter((z) => z.kind === 'wh31e').map((z) => _renderTile(z, prefs.labels[z.id], isMetric));
      const wh34Tiles = visible.filter((z) => z.kind === 'wh34').map((z) => _renderTile(z, prefs.labels[z.id], isMetric));
      const soilTiles = visible.filter((z) => z.kind === 'soil').map((z) => _renderTile(z, prefs.labels[z.id], isMetric));
      const wh34Cols = wh34Tiles.length > 6 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3';

      const sections = [];
      if (wh31eTiles.length) {
        sections.push(`<div><div class="text-[10px] uppercase tracking-wider text-cyan-400 mb-1.5">Rooms &amp; Climate (WH31E)</div><div class="grid grid-cols-2 sm:grid-cols-4 gap-2">${wh31eTiles.join('')}</div></div>`);
      }
      if (wh34Tiles.length) {
        sections.push(`<div><div class="text-[10px] uppercase tracking-wider text-sky-400 mb-1.5">Temperature Probes (WH34)</div><div class="grid ${wh34Cols} gap-2">${wh34Tiles.join('')}</div></div>`);
      }
      if (soilTiles.length) {
        sections.push(`<div><div class="text-[10px] uppercase tracking-wider text-emerald-400 mb-1.5">Soil Moisture</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${soilTiles.join('')}</div></div>`);
      }
      bodyHtml = sections.length
        ? `<div class="space-y-3">${sections.join('')}</div>`
        : '<p class="text-xs text-gray-400">All zone channels are hidden. Click "Edit Labels" to restore them.</p>';
      if (hiddenCount > 0) {
        bodyHtml += `<p class="text-[10px] font-mono text-gray-500 mt-2">${hiddenCount} hidden channel${hiddenCount === 1 ? '' : 's'} (use Edit Labels to show)</p>`;
      }
    }

    container.innerHTML = `
      <div class="metric-card p-5 rounded-xl shadow-lg flex flex-col justify-between h-full card-live">
        <div>
          <div class="flex items-center justify-between mb-3 border-b border-gray-700 pb-2 gap-2">
            <div>
              <h3 class="text-xl font-semibold text-gray-200">🌡️ Property Sensors (PWS)</h3>
              <p class="text-[11px] font-mono text-gray-400 flex flex-wrap items-center">${escapeHtml(summaryCounts)}${lowBattPill}</p>
            </div>
            ${allZones.length ? `<button type="button" data-action="toggle-zones-edit" class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs text-cyan-300 cursor-pointer shrink-0">${editMode ? 'Close Editor' : '✏ Edit Labels'}</button>` : ''}
          </div>
          ${bodyHtml}
        </div>
        <div class="mt-3 pt-2 border-t border-gray-800 flex items-center justify-between text-[10px] font-mono text-gray-400">
          <span>Updated: ${r.timestamp ? escapeHtml(formatTimeForZone(r.timestamp, timezone)) : '--'}</span>
          <button type="button" data-action="toggle-zone-units" class="text-cyan-400 hover:text-cyan-300 cursor-pointer">${isMetric ? 'Metric (°C)' : 'Imperial (°F)'} ⇄</button>
        </div>
      </div>`;
  }

  return { renderPwsZonesCard };
})();
