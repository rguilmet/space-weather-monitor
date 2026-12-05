import { APP_BUILD_DT, APP_VERSION, MODULE_MANIFEST } from '../config/swm-config.js';
import { CARD_CATEGORIES, CARD_SECTIONS, LAYOUT_PRESETS } from '../core/card-registry.js';
import { escapeHtml } from '../utils/sanitize.js';
import { formatBuildTimestamp, getLocalTimezoneLabel } from '../utils/time.js';

export const SWMViewChrome = {
  updateClock(now, timezone = 'UTC') {
    const el = document.getElementById('header-clock');
    if (!el || !now) return;

    const isUTC = timezone === 'UTC';
    const tzName = isUTC ? 'UTC' : getLocalTimezoneLabel();
    const options = {
      weekday: 'short',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: isUTC ? 'UTC' : undefined,
    };

    try {
      const parts = new Intl.DateTimeFormat('en-US', options).formatToParts(now);
      const getPart = (type) => parts.find((p) => p.type === type)?.value;
      el.textContent = `${getPart('weekday')} ${getPart('month')} ${getPart('day')}, ${getPart('year')} ${getPart('hour')}:${getPart('minute')}:${getPart('second')} ${tzName}`;
      el.className = 'font-mono text-lg font-bold text-blue-300 tracking-wide text-center md:text-left';
    } catch {
      el.textContent = now.toString();
    }
  },

  updateHeaderUI(isSimulationMode) {
    const btn = document.getElementById('sim-toggle');
    const simTimeControls = document.getElementById('sim-time-controls');
    const eventNavControls = document.getElementById('event-nav-controls');

    if (btn) {
      btn.textContent = isSimulationMode ? '[ 🧪 TEST ]' : '[ ● LIVE ]';
      btn.className = isSimulationMode
        ? 'px-4 py-1 rounded-lg font-bold text-xs uppercase tracking-wider transition-all btn-test'
        : 'px-4 py-1 rounded-lg font-bold text-xs uppercase tracking-wider transition-all btn-live';
    }
    if (simTimeControls) {
      simTimeControls.classList.toggle('hidden', !isSimulationMode);
      simTimeControls.classList.toggle('flex', isSimulationMode);
    }
    if (eventNavControls) {
      eventNavControls.classList.remove('hidden');
      eventNavControls.classList.add('flex');
    }
  },

  updateOffsetDisplay(offsetMs) {
    const display = document.getElementById('sim-time-display');
    if (!display) return;
    const totalMins = Math.round(offsetMs / 60000);
    const absMins = Math.abs(totalMins);
    if (totalMins === 0) {
      display.textContent = 'NOW';
      display.style.color = '#c084fc';
      display.title = 'Click to cycle: Launch → Impact → Now';
    } else {
      const sign = totalMins > 0 ? '+' : '-';
      display.style.color = '#e2e8f0';
      display.title = 'Click to cycle: Launch → Impact → Now';
      if (absMins < 60) {
        display.textContent = `${sign}${absMins}m`;
      } else {
        display.textContent = `${sign}${Math.floor(absMins / 60)}h ${absMins % 60}m`;
      }
    }
  },

  updateTimezoneUI(currentTz) {
    const btnUtc = document.getElementById('btn-utc');
    const btnLocal = document.getElementById('btn-local');
    if (!btnUtc || !btnLocal) return;

    btnLocal.textContent = getLocalTimezoneLabel();
    if (currentTz === 'UTC') {
      btnUtc.classList.replace('tz-inactive', 'tz-active') || btnUtc.classList.add('tz-active');
      btnUtc.classList.remove('tz-inactive');
      btnLocal.classList.remove('tz-active');
      btnLocal.classList.add('tz-inactive');
    } else {
      btnUtc.classList.remove('tz-active');
      btnUtc.classList.add('tz-inactive');
      btnLocal.classList.remove('tz-inactive');
      btnLocal.classList.add('tz-active');
    }
  },

  updateNavigationUI(cmeState) {
    const statusEl = document.getElementById('cmd-status');
    const prevBtn = document.getElementById('cmd-prev');
    const nextBtn = document.getElementById('cmd-next');
    if (!statusEl) return;

    statusEl.style.color = '';
    const baseBtnCls =
      'px-2.5 py-1 text-xs font-mono font-semibold border-y min-w-[4.75rem] text-center transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400';

    const setNavArrows = (enabled) => {
      for (const btn of [prevBtn, nextBtn]) {
        if (!btn) continue;
        btn.disabled = !enabled;
        btn.classList.toggle('opacity-40', !enabled);
        btn.classList.toggle('cursor-not-allowed', !enabled);
      }
    };

    const total = cmeState?.visualTotal || 0;
    if (!cmeState || total === 0) {
      statusEl.textContent = '0/0';
      statusEl.className = `${baseBtnCls} bg-slate-900/80 text-slate-500 border-gray-700 cursor-default`;
      const emptyTip = 'No CMEs in current view';
      statusEl.title = emptyTip;
      statusEl.setAttribute('aria-label', emptyTip);
      setNavArrows(false);
      return;
    }

    const idx = cmeState.visualIndex !== undefined ? cmeState.visualIndex + 1 : 1;
    const isTest = Boolean(cmeState.isTestMode || cmeState.listMode === 'archive');
    const mode = isTest ? 'archive' : cmeState.listMode || 'recent';
    const showResetCue = total > 1 && cmeState.isAtPriority === false;
    statusEl.textContent = `${idx}/${total}${showResetCue ? ' ↺' : ''}`;

    let stateCls =
      'bg-slate-800/90 hover:bg-slate-700 active:bg-slate-600 text-slate-300 hover:text-white border-gray-600 cursor-pointer';
    let tooltip = `0 active • Recent CME ${idx}/${total} (7d) • Click to return to most recent`;

    if (mode === 'archive') {
      stateCls =
        'bg-purple-950/60 hover:bg-purple-900/70 active:bg-purple-800/70 text-purple-300 hover:text-purple-100 border-purple-700/80 cursor-pointer';
      tooltip = `TEST Archive ${idx}/${total} • Click to jump to closest CME`;
    } else if (mode === 'active') {
      const activeCount = cmeState.activeThreatCount ?? total;
      stateCls =
        'bg-emerald-950/60 hover:bg-emerald-900/70 active:bg-emerald-800/70 text-emerald-300 hover:text-emerald-100 border-emerald-700/80 cursor-pointer';
      tooltip = `${activeCount} active Earth-directed CME${activeCount === 1 ? '' : 's'} (${idx}/${total}) • Click to jump to closest impact`;
    } else if (mode === 'transit') {
      const transitCount = cmeState.inTransitMissCount ?? total;
      stateCls =
        'bg-sky-950/60 hover:bg-sky-900/70 active:bg-sky-800/70 text-sky-300 hover:text-sky-100 border-sky-700/80 cursor-pointer';
      tooltip = `0 Earth hits • ${transitCount} in-transit CME${transitCount === 1 ? '' : 's'} (${idx}/${total}) • Click to jump to closest`;
    }

    statusEl.className = `${baseBtnCls} ${stateCls}`;
    statusEl.title = tooltip;
    statusEl.setAttribute('aria-label', tooltip);
    setNavArrows(total > 1);
  },

  renderVersion(timezone = 'UTC') {
    const buildTitle = `Build: ${formatBuildTimestamp(APP_BUILD_DT, timezone)}`;
    for (const id of ['app-version-badge', 'footer-version']) {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = APP_VERSION;
        el.title = buildTitle;
      }
    }
  },

  renderManifest(timezone = 'UTC') {
    const listEl = document.getElementById('manifest-list');
    if (!listEl) return;
    const formattedDt = formatBuildTimestamp(APP_BUILD_DT, timezone);
    listEl.innerHTML = MODULE_MANIFEST.map(
      (mod) => `
      <div class="flex justify-between items-baseline border-b border-gray-800 py-1 last:border-0">
        <span class="text-blue-400 font-mono text-xs truncate mr-2 flex-grow" title="${escapeHtml(mod.file)}">${escapeHtml(mod.file)} (${escapeHtml(mod.version)})</span>
        <span class="text-gray-400 font-mono text-xs whitespace-nowrap text-right">${escapeHtml(formattedDt)}</span>
      </div>`
    ).join('');
  },

  renderCardsManager(cardRegistry) {
    const presetSelect = document.getElementById('preset-select');
    const modalPresetSelect = document.getElementById('modal-preset-select');
    const listEl = document.getElementById('cards-manager-list');
    const layout = cardRegistry.getLayout();

    const presetOptions = Object.values(LAYOUT_PRESETS)
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.label)}</option>`)
      .join('') + (layout.presetId === 'custom' ? '<option value="custom">Custom Layout</option>' : '');

    if (presetSelect) {
      presetSelect.innerHTML = presetOptions;
      presetSelect.value = layout.presetId;
    }
    if (modalPresetSelect) {
      modalPresetSelect.innerHTML = presetOptions;
      modalPresetSelect.value = layout.presetId;
    }

    if (!listEl) return;
    const cards = cardRegistry.getCards();
    const catMap = new Map(CARD_CATEGORIES.map((c) => [c.id, c.label]));

    listEl.innerHTML = CARD_SECTIONS.map((sec) => {
      const secCards = cards.filter((c) => c.section === sec.id);
      if (secCards.length === 0) return '';
      const rowsHtml = secCards
        .map((card, i) => {
          const isFirst = i === 0;
          const isLast = i === secCards.length - 1;
          const moveBtns = sec.reorderable
            ? `
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-card-move="${escapeHtml(card.id)}" data-delta="-1" ${isFirst ? 'disabled' : ''} class="px-2 py-0.5 text-xs bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-gray-300 ${isFirst ? 'opacity-30 cursor-not-allowed' : ''}" title="Move Up">↑</button>
          <button type="button" data-card-move="${escapeHtml(card.id)}" data-delta="1" ${isLast ? 'disabled' : ''} class="px-2 py-0.5 text-xs bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-gray-300 ${isLast ? 'opacity-30 cursor-not-allowed' : ''}" title="Move Down">↓</button>
        </div>`
            : '';
          return `
      <div class="flex items-center justify-between gap-2 py-1.5 px-2 rounded bg-gray-900/50 border border-gray-800">
        <label class="flex items-center gap-2 cursor-pointer flex-grow min-w-0">
          <input type="checkbox" data-card-toggle="${escapeHtml(card.id)}" ${card.enabled ? 'checked' : ''} class="accent-blue-500">
          <span class="text-xs font-semibold text-gray-200 truncate">${escapeHtml(card.title)}</span>
          <span class="text-[10px] font-mono text-gray-400 uppercase px-1.5 py-0.5 rounded bg-gray-800">${escapeHtml(catMap.get(card.category) || card.category)}</span>
        </label>${moveBtns}
      </div>`;
        })
        .join('');
      return `
      <div class="mb-3 last:mb-0" data-card-section="${escapeHtml(sec.id)}">
        <p class="text-[10px] font-mono uppercase tracking-wider text-blue-400 mb-1.5 px-1">${escapeHtml(sec.label)}</p>
        <div class="space-y-1.5">${rowsHtml}</div>
      </div>`;
    }).join('');
  },

  updateFooterTimestamp(elementId) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.textContent = new Date().toLocaleTimeString('en-US', { hour12: false });
    el.classList.remove('text-gray-400', 'text-green-500/70');
    el.classList.add('text-green-500');
  },
};
