import { RADAR_CONFIG } from '../config/swm-config.js';
import {
  buildBasemapTileUrl,
  buildIemTileUrl,
  buildNexradFrames,
  buildRainViewerTileUrl,
  buildRealEarthTileUrl,
  buildReferenceOverlayTileUrl,
  findNearestIrFrame,
  latLonToTileViewport,
  selectGoesSector,
} from '../models/swm-model-radar.js';
import { escapeHtml, safeExternalUrl } from '../utils/sanitize.js';
import { safeStorage } from '../utils/storage.js';
import { formatTimeForZone } from '../utils/time.js';
import { renderMetarOverlayHtml } from './swm-view-radar-metar.js';

export const RADAR_PREFS_STORAGE_KEY = 'swm_radar_prefs_v1';

const VALID_LAYERS = new Set(['radar-ir', 'radar', 'ir', 'goes-sector']);
const OPACITY_STEPS = [0.55, 0.72, 0.9];
const ZOOM_LABELS = { 4: 'Continental', 5: 'Wide', 6: 'Regional', 7: 'Local' };
const PLAY_INTERVAL_MS = 550;

function _loadPrefs() {
  const saved = safeStorage.getJson(RADAR_PREFS_STORAGE_KEY, null);
  const zoomRaw = Math.round(Number(saved?.zoom));
  const opRaw = Number(saved?.opacity);
  return {
    layer: VALID_LAYERS.has(saved?.layer) ? saved.layer : RADAR_CONFIG.DEFAULT_LAYER,
    zoom: Number.isFinite(zoomRaw) ? Math.max(RADAR_CONFIG.MIN_ZOOM, Math.min(RADAR_CONFIG.MAX_ZOOM, zoomRaw)) : RADAR_CONFIG.DEFAULT_ZOOM,
    opacity: Number.isFinite(opRaw) ? Math.max(0.3, Math.min(1, opRaw)) : RADAR_CONFIG.DEFAULT_OPACITY,
    expanded: Boolean(saved?.expanded),
    goesProduct: saved?.goesProduct === '13' ? '13' : 'GEOCOLOR',
    goesLoop: Boolean(saved?.goesLoop),
    showMetar: saved?.showMetar !== false,
  };
}

const _savePrefs = (prefs) => safeStorage.setJson(RADAR_PREFS_STORAGE_KEY, prefs);
const _formatFrameTime = (d, tz) => (d instanceof Date && !isNaN(d.getTime()) ? formatTimeForZone(d, tz) : '--:--');

function _renderTileLayer(tiles, urlFn, extraClass = '') {
  const cls = extraClass ? `radar-tile ${extraClass}` : 'radar-tile';
  return tiles.map((t) => {
    const attrs = extraClass ? ` data-tile-x="${t.x}" data-tile-y="${t.y}"` : '';
    return `<img src="${escapeHtml(urlFn(t))}" alt="" width="256" height="256" decoding="async"${attrs} class="${cls}" style="left:${t.col * 256}px;top:${t.row * 256}px;" />`;
  }).join('');
}

export const SWMViewRadar = (() => {
  let _prefs = _loadPrefs();
  let _isPlaying = false;
  let _playTimer = null;
  let _frameOffsetFromLatest = 0;
  let _selectedMetarId = null;
  let _lastLocKey = '';
  let _lastRenderKey = '';
  let _lastRenderArgs = null;
  let _visibilityBound = false;

  function _stopPlayback() {
    _isPlaying = false;
    if (_playTimer !== null) { clearInterval(_playTimer); _playTimer = null; }
  }

  function _bindVisibilityGuard() {
    if (_visibilityBound || typeof document === 'undefined') return;
    _visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && _isPlaying) {
        _stopPlayback();
        if (_lastRenderArgs) { _lastRenderKey = ''; renderRadarCard(_lastRenderArgs.radarState, _lastRenderArgs.options); }
      }
    });
  }

  function _resolveFrames(radarState, sector, now) {
    if (Array.isArray(radarState?.frames) && radarState.frames.length > 0) {
      return { source: 'RainViewer', host: radarState.host, frames: radarState.frames };
    }
    return sector?.isNorthAmerica
      ? { source: 'IEM NEXRAD', host: null, frames: buildNexradFrames(now) }
      : { source: 'Offline', host: null, frames: [] };
  }

  const _frameIndex = (frames) => (!Array.isArray(frames) || frames.length === 0 ? -1 : frames.length - 1 - Math.max(0, Math.min(frames.length - 1, _frameOffsetFromLatest)));

  const _radarTileUrl = (sourceInfo, frame, x, y, z, cacheBucket) => (!frame ? '' : sourceInfo.source === 'RainViewer' ? buildRainViewerTileUrl(sourceInfo.host, frame.path, x, y, z) : buildIemTileUrl(frame.layer, x, y, z, cacheBucket));

  function _updateFrameInPlace(container, ctx) {
    const { timelineFrames, irFrames, sourceInfo, hasRadar, hasIr, cacheBucket, timezone } = ctx;
    const idx = _frameIndex(timelineFrames);
    const frame = idx >= 0 ? timelineFrames[idx] : null;
    const z = _prefs.zoom;

    if (hasRadar) {
      container.querySelectorAll('img.radar-precip-tile').forEach((img) => {
        const tx = Number(img.getAttribute('data-tile-x'));
        const ty = Number(img.getAttribute('data-tile-y'));
        const url = _radarTileUrl(sourceInfo, frame, tx, ty, z, cacheBucket);
        if (url && img.getAttribute('src') !== url) img.setAttribute('src', url);
      });
    }

    if (hasIr && irFrames.length > 0) {
      const irFrame = hasRadar ? findNearestIrFrame(irFrames, frame?.epochSec) : frame;
      if (irFrame) {
        container.querySelectorAll('img.radar-ir-tile').forEach((img) => {
          const tx = Number(img.getAttribute('data-tile-x'));
          const ty = Number(img.getAttribute('data-tile-y'));
          const url = buildRealEarthTileUrl(irFrame.product, irFrame.day, irFrame.hms, tx, ty, z);
          if (url && img.getAttribute('src') !== url) img.setAttribute('src', url);
        });
      }
    }

    const slider = container.querySelector('#radar-frame-slider');
    if (slider) slider.value = String(Math.max(0, idx));
    const timeEl = container.querySelector('#radar-frame-time');
    if (timeEl) timeEl.textContent = frame ? _formatFrameTime(frame.time, timezone) : '--:--';
    const stepEl = container.querySelector('#radar-frame-step');
    if (stepEl) stepEl.textContent = timelineFrames.length > 0 ? `${idx + 1}/${timelineFrames.length}` : '0/0';
  }

  function _syncPlayButton(container) {
    const btn = container.querySelector('#btn-radar-play');
    if (!btn) return;
    btn.textContent = _isPlaying ? '⏸ Pause' : '▶ Play';
    btn.setAttribute('aria-pressed', _isPlaying ? 'true' : 'false');
    btn.classList.toggle('bg-cyan-700', _isPlaying);
    btn.classList.toggle('text-white', _isPlaying);
  }

  function _startPlayback(container, ctx) {
    _stopPlayback();
    if (!Array.isArray(ctx.timelineFrames) || ctx.timelineFrames.length < 2) return;
    _isPlaying = true;
    _syncPlayButton(container);
    _playTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        _stopPlayback();
        _syncPlayButton(container);
        return;
      }
      if (_frameOffsetFromLatest <= 0) {
        _frameOffsetFromLatest = ctx.timelineFrames.length - 1;
      } else {
        _frameOffsetFromLatest -= 1;
      }
      _updateFrameInPlace(container, ctx);
    }, PLAY_INTERVAL_MS);
  }

  function _attachHandlers(container, ctx) {
    const { radarState, options, timelineFrames, irFrames, isSimulationMode } = ctx;
    const rerender = () => {
      _lastRenderKey = '';
      renderRadarCard(radarState, options);
    };

    const updatePref = (id, fn) => {
      container.querySelector(id)?.addEventListener('click', () => {
        if (fn() === false) return;
        _savePrefs(_prefs);
        rerender();
      });
    };

    container.querySelector('#btn-radar-refresh')?.addEventListener('click', () => options?.onRefresh?.());
    updatePref('#btn-radar-expand', () => { _prefs.expanded = !_prefs.expanded; });
    updatePref('#btn-radar-zoom-out', () => (_prefs.zoom > RADAR_CONFIG.MIN_ZOOM ? (_prefs.zoom -= 1) : false));
    updatePref('#btn-radar-zoom-in', () => (_prefs.zoom < RADAR_CONFIG.MAX_ZOOM ? (_prefs.zoom += 1) : false));
    updatePref('#btn-radar-opacity', () => {
      const curIdx = OPACITY_STEPS.findIndex((v) => Math.abs(v - _prefs.opacity) < 0.05);
      _prefs.opacity = OPACITY_STEPS[(curIdx + 1) % OPACITY_STEPS.length];
    });
    updatePref('#btn-radar-metar', () => {
      _prefs.showMetar = !_prefs.showMetar;
      if (!_prefs.showMetar) _selectedMetarId = null;
    });
    updatePref('#btn-goes-product', () => {
      _prefs.goesProduct = _prefs.goesProduct === '13' ? 'GEOCOLOR' : '13';
    });
    updatePref('#btn-goes-loop', () => { _prefs.goesLoop = !_prefs.goesLoop; });

    container.querySelectorAll('[data-radar-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLayer = btn.getAttribute('data-radar-layer');
        if (!VALID_LAYERS.has(nextLayer) || nextLayer === _prefs.layer) return;
        _prefs.layer = nextLayer;
        _frameOffsetFromLatest = 0;
        if (nextLayer === 'goes-sector' || (nextLayer === 'ir' && irFrames.length < 2)) _stopPlayback();
        _savePrefs(_prefs);
        rerender();
      });
    });

    container.querySelectorAll('[data-metar-id]').forEach((pin) => {
      pin.addEventListener('click', () => {
        const id = pin.getAttribute('data-metar-id');
        _selectedMetarId = _selectedMetarId === id ? null : id;
        rerender();
      });
    });

    container.querySelector('#btn-metar-popover-close')?.addEventListener('click', () => {
      _selectedMetarId = null;
      rerender();
    });

    container.querySelector('#btn-radar-play')?.addEventListener('click', () => {
      if (isSimulationMode) return;
      if (_isPlaying) {
        _stopPlayback();
        _syncPlayButton(container);
      } else {
        _startPlayback(container, ctx);
      }
    });

    container.querySelector('#radar-frame-slider')?.addEventListener('input', (e) => {
      _stopPlayback();
      _syncPlayButton(container);
      const targetIdx = Math.max(0, Math.min(timelineFrames.length - 1, parseInt(e.target.value, 10) || 0));
      _frameOffsetFromLatest = Math.max(0, timelineFrames.length - 1 - targetIdx);
      _updateFrameInPlace(container, ctx);
    });
  }

  function renderRadarCard(radarState, options = {}) {
    _bindVisibilityGuard();
    const container = document.getElementById('radar-sat-container');
    if (!container) return;

    _lastRenderArgs = { radarState, options };
    const location = options.location || { latitude: 45.0, longitude: -70.0, name: 'Observatory' };
    const timezone = options.timezone || 'UTC';
    const isSimulationMode = Boolean(options.isSimulationMode);
    const now = options.now instanceof Date ? options.now : new Date();
    const cacheBucket = Math.floor(now.getTime() / 300000);
    const observedStations = !isSimulationMode && Array.isArray(options.observedStations) ? options.observedStations : [];
    const isMetric = typeof options.isMetric === 'boolean' ? options.isMetric : safeStorage.get('swm_weather_units') !== 'imperial';

    const locKey = `${Number(location.latitude).toFixed(3)},${Number(location.longitude).toFixed(3)}`;
    if (locKey !== _lastLocKey) {
      _selectedMetarId = null;
      _lastLocKey = locKey;
    }

    if (isSimulationMode && _isPlaying) _stopPlayback();
    container.classList.toggle('lg:col-span-2', _prefs.expanded);

    const sector = selectGoesSector(location.latitude, location.longitude);
    const sourceInfo = _resolveFrames(radarState, sector, now);
    const irFrames = sector.isNorthAmerica && Array.isArray(radarState?.irFrames) ? radarState.irFrames : [];
    const hasRadar = _prefs.layer === 'radar' || _prefs.layer === 'radar-ir';
    const hasIr = _prefs.layer === 'ir' || _prefs.layer === 'radar-ir';
    const isGoesSector = _prefs.layer === 'goes-sector';
    const timelineFrames = hasRadar ? sourceInfo.frames : (hasIr ? irFrames : []);

    const latestRadarKey = sourceInfo.frames[sourceInfo.frames.length - 1]?.path || sourceInfo.frames[sourceInfo.frames.length - 1]?.layer || 'none';
    const latestIrKey = irFrames[irFrames.length - 1] ? `${irFrames[irFrames.length - 1].day}.${irFrames[irFrames.length - 1].hms}` : 'static';
    const metarKey = observedStations.map((s) => `${s.stationId}:${s.cloudCode || ''}:${s.ageMin ?? ''}`).join(',');

    const renderKey = [
      locKey, _prefs.layer, _prefs.zoom, _prefs.opacity.toFixed(2), _prefs.expanded ? '1' : '0',
      _prefs.goesProduct, _prefs.goesLoop ? '1' : '0', _prefs.showMetar ? '1' : '0', _selectedMetarId || '',
      sourceInfo.source, latestRadarKey, sourceInfo.frames.length, latestIrKey, irFrames.length,
      metarKey, isMetric ? 'm' : 'i', timezone, isSimulationMode ? 'sim' : 'live', cacheBucket,
    ].join('|');

    if (renderKey === _lastRenderKey && container.querySelector('.radar-sat-card')) return;
    _lastRenderKey = renderKey;

    const frameIdx = _frameIndex(timelineFrames);
    const activeFrame = frameIdx >= 0 ? timelineFrames[frameIdx] : null;
    const activeTimeText = activeFrame ? _formatFrameTime(activeFrame.time, timezone) : '--:--';
    const activeIrFrame = hasIr && irFrames.length > 0
      ? (hasRadar ? findNearestIrFrame(irFrames, activeFrame?.epochSec) : activeFrame)
      : null;

    const statusBadgeClass = isSimulationMode ? 'text-purple-300 border-purple-700/70 bg-purple-950/60' : radarState?.isStale && sourceInfo.source !== 'IEM NEXRAD' ? 'text-amber-300 border-amber-700/70 bg-amber-950/50' : 'text-emerald-300 border-emerald-700/70 bg-emerald-950/50';
    const statusLabel = isSimulationMode ? 'SIM PAUSED' : sourceInfo.source === 'RainViewer' ? 'LIVE RADAR' : sourceInfo.source === 'IEM NEXRAD' ? 'NEXRAD BACKUP' : 'SAT ONLY';
    const layerBtn = (id, label) => `<button type="button" data-radar-layer="${id}" class="px-2 py-0.5 rounded border text-[10px] font-bold transition-colors ${_prefs.layer === id ? 'bg-cyan-700/80 text-white border-cyan-500' : 'bg-gray-800/80 text-gray-300 border-gray-700 hover:bg-gray-700'}">${label}</button>`;

    let viewportHtml;
    if (isGoesSector) {
      const prodLabel = _prefs.goesProduct === '13' ? 'IR Band 13' : 'GeoColor';
      const imgUrl = _prefs.goesLoop
        ? (_prefs.goesProduct === '13' ? sector.irLoopUrl : sector.geoColorLoopUrl)
        : `${_prefs.goesProduct === '13' ? sector.irStaticUrl : sector.geoColorStaticUrl}?t=${cacheBucket}`;
      const safeViewerUrl = safeExternalUrl(sector.viewerUrl);
      viewportHtml = `
        <div id="radar-viewport" class="radar-viewport relative w-full flex-1 min-h-[270px] rounded-lg overflow-hidden border border-gray-700/80 bg-[#050810] flex items-center justify-center">
          <img id="goes-sector-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(sector.satellite)} ${escapeHtml(sector.sectorLabel)} ${escapeHtml(prodLabel)}" class="w-full h-full object-contain" />
          <div class="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-gray-700 text-[10px] font-mono text-cyan-200">
            ${escapeHtml(sector.satellite)} &bull; ${escapeHtml(sector.sectorLabel)} &bull; ${escapeHtml(prodLabel)}${_prefs.goesLoop ? ' (Loop)' : ''}
          </div>
          ${isSimulationMode ? '<div class="absolute inset-x-0 bottom-2 mx-auto w-fit px-2.5 py-0.5 rounded bg-purple-950/90 border border-purple-500/70 text-[10px] font-mono text-purple-200">LIVE SATELLITE (PAUSED IN SIM MODE)</div>' : ''}
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] mt-2">
          <div class="flex items-center gap-1.5">
            <button type="button" id="btn-goes-product" class="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 border border-gray-600 text-gray-200 font-bold">Mode: ${escapeHtml(prodLabel)}</button>
            <button type="button" id="btn-goes-loop" class="px-2 py-0.5 rounded border font-bold ${_prefs.goesLoop ? 'bg-cyan-800/80 border-cyan-500 text-white' : 'bg-gray-800 hover:bg-gray-700 border-gray-600 text-gray-200'}">${_prefs.goesLoop ? '⏸ Static Snap' : '▶ Load Loop (GIF)'}</button>
          </div>
          <a href="${escapeHtml(safeViewerUrl)}" target="_blank" rel="noopener noreferrer" class="text-blue-400 hover:text-blue-300 font-mono underline">NOAA STAR Sector ↗</a>
        </div>
      `;
    } else {
      const cols = _prefs.expanded ? 5 : 3;
      const vp = latLonToTileViewport(location.latitude, location.longitude, _prefs.zoom, cols, 3);
      const baseTiles = _renderTileLayer(vp.tiles, (t) => buildBasemapTileUrl(t.x, t.y, t.z), 'radar-base-tile');
      const irTiles = hasIr && sector.isNorthAmerica
        ? (activeIrFrame
          ? _renderTileLayer(vp.tiles, (t) => buildRealEarthTileUrl(activeIrFrame.product, activeIrFrame.day, activeIrFrame.hms, t.x, t.y, t.z), 'radar-ir-tile')
          : _renderTileLayer(vp.tiles, (t) => buildIemTileUrl(sector.iemIrLayer, t.x, t.y, t.z, cacheBucket), 'radar-ir-tile'))
        : '';
      const precipTiles = hasRadar && activeFrame
        ? _renderTileLayer(vp.tiles, (t) => _radarTileUrl(sourceInfo, activeFrame, t.x, t.y, t.z, cacheBucket), 'radar-precip-tile')
        : '';
      const refTiles = _renderTileLayer(vp.tiles, (t) => buildReferenceOverlayTileUrl(t.x, t.y, t.z), 'radar-ref-tile');
      const metarOverlayHtml = renderMetarOverlayHtml(observedStations, vp, _prefs.expanded, _prefs.showMetar, _selectedMetarId, isMetric);

      const irOpacity = hasRadar ? Math.min(0.45, _prefs.opacity * 0.6).toFixed(2) : _prefs.opacity.toFixed(2);
      const zoomLabel = ZOOM_LABELS[vp.z] || `Z${vp.z}`;
      const naNote = hasIr && !sector.isNorthAmerica
        ? '<div class="absolute top-2 left-2 z-20 px-2 py-0.5 rounded bg-black/75 border border-amber-700/70 text-[9px] font-mono text-amber-200">GOES IR covers North America</div>'
        : '';
      const canAnimate = timelineFrames.length > 0;
      const metarToggleHtml = observedStations.length > 0
        ? `<button type="button" id="btn-radar-metar" aria-pressed="${_prefs.showMetar ? 'true' : 'false'}" class="px-1.5 py-0.5 rounded border font-mono text-[10px] transition-colors ${_prefs.showMetar ? 'bg-emerald-900/70 border-emerald-500/80 text-emerald-200' : 'bg-gray-800 hover:bg-gray-700 border-gray-700 text-gray-400'}" title="Toggle nearby airport METAR pins">METAR</button>`
        : '';

      viewportHtml = `
        <div id="radar-viewport" class="radar-viewport relative w-full flex-1 min-h-[270px] rounded-lg overflow-hidden border border-gray-700/80 bg-[#2b2c2e]" data-grid-cols="${vp.cols}" data-zoom="${vp.z}">
          <div class="radar-tile-grid" style="width:${vp.gridWidthPx}px;height:${vp.gridHeightPx}px;transform:translate(-${vp.offsetXpx}px,-${vp.offsetYpx}px);">
            <div class="radar-tile-layer">${baseTiles}</div>
            ${irTiles ? `<div class="radar-tile-layer" style="opacity:${irOpacity};">${irTiles}</div>` : ''}
            ${precipTiles ? `<div class="radar-tile-layer" style="opacity:${_prefs.opacity.toFixed(2)};">${precipTiles}</div>` : ''}
            <div class="radar-tile-layer" style="opacity:0.95;">${refTiles}</div>
          </div>
          <div class="radar-crosshair" title="${escapeHtml(location.name || 'Site')} (${vp.lat.toFixed(2)}°, ${vp.lon.toFixed(2)}°)">
            <span class="radar-crosshair-ring"></span>
            <span class="radar-crosshair-dot"></span>
          </div>
          ${metarOverlayHtml}
          ${naNote}
          <div class="absolute bottom-1.5 right-1.5 z-20 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-gray-300 border border-gray-700/70">
            ${escapeHtml(vp.lat.toFixed(2))}°, ${escapeHtml(vp.lon.toFixed(2))}° &bull; Z${vp.z} (${escapeHtml(zoomLabel)})
          </div>
          ${isSimulationMode ? '<div class="absolute top-2 right-2 z-20 px-2 py-0.5 rounded bg-purple-950/90 border border-purple-500/70 text-[9px] font-mono text-purple-200">LIVE RADAR PAUSED (SIM)</div>' : ''}
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 mt-2 text-[10px]">
          <div class="flex items-center gap-1.5">
            ${canAnimate ? `<button type="button" id="btn-radar-play" aria-pressed="${_isPlaying ? 'true' : 'false'}" class="px-2 py-0.5 rounded border border-gray-600 bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold" ${isSimulationMode ? 'disabled' : ''}>${_isPlaying ? '⏸ Pause' : '▶ Play'}</button>` : ''}
            ${timelineFrames.length > 1 ? `<input id="radar-frame-slider" type="range" min="0" max="${timelineFrames.length - 1}" value="${Math.max(0, frameIdx)}" aria-label="Radar Timeline Frame" class="w-24 sm:w-32 accent-cyan-400 cursor-pointer" />` : ''}
            ${canAnimate ? `<span id="radar-frame-time" class="font-mono text-cyan-300">${escapeHtml(activeTimeText)}</span><span id="radar-frame-step" class="font-mono text-gray-500">${frameIdx + 1}/${timelineFrames.length}</span>` : `<span class="font-mono text-cyan-300">${escapeHtml(sector.satellite)} IR Cloud Top</span>`}
          </div>
          <div class="flex items-center gap-1.5">
            ${metarToggleHtml}
            <button type="button" id="btn-radar-opacity" class="px-1.5 py-0.5 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 font-mono text-gray-300" title="Cycle weather overlay opacity (55% / 72% / 90%)">Opac ${Math.round(_prefs.opacity * 100)}%</button>
            <div class="flex items-center gap-0.5 pl-1.5 border-l border-gray-700/80">
              <button type="button" id="btn-radar-zoom-out" class="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 font-bold text-gray-200 disabled:opacity-35 disabled:cursor-not-allowed" aria-label="Zoom out" ${vp.z <= RADAR_CONFIG.MIN_ZOOM ? 'disabled' : ''}>-</button>
              <span id="radar-zoom-badge" class="px-1.5 py-0.5 font-mono text-[10px] text-gray-300" title="Map Zoom Level (Z4–Z7)">Z${vp.z}</span>
              <button type="button" id="btn-radar-zoom-in" class="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 font-bold text-gray-200 disabled:opacity-35 disabled:cursor-not-allowed" aria-label="Zoom in" ${vp.z >= RADAR_CONFIG.MAX_ZOOM ? 'disabled' : ''}>+</button>
            </div>
          </div>
        </div>
      `;
    }

    const headerSource = isGoesSector
      ? `${sector.satellite} STAR`
      : _prefs.layer === 'ir'
        ? (irFrames.length > 0 ? `${sector.satellite} RealEarth` : 'IEM Static IR')
        : sourceInfo.source;

    container.innerHTML = `
      <div class="radar-sat-card metric-card card-live p-4 rounded-xl shadow-xl h-full flex flex-col justify-between gap-2">
        <div class="flex-1 flex flex-col min-h-0">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div class="flex items-center gap-2 min-w-0">
              <h2 class="text-sm font-extrabold text-gray-100 tracking-wide">Weather Radar &amp; GOES Satellite</h2>
              <span class="px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${statusBadgeClass}">${escapeHtml(statusLabel)}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" id="btn-radar-refresh" class="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-[10px] font-bold text-cyan-300" title="Refresh Radar Manifest">↻</button>
              <button type="button" id="btn-radar-expand" aria-pressed="${_prefs.expanded ? 'true' : 'false'}" class="hidden lg:inline-flex px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-[10px] font-bold text-gray-200">${_prefs.expanded ? 'Compact ⤡' : 'Expand ⤢'}</button>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-1.5 mb-2">
            <div class="flex flex-wrap items-center gap-1">
              ${layerBtn('radar-ir', 'Radar + IR')}
              ${layerBtn('radar', 'Radar')}
              ${layerBtn('ir', 'GOES IR')}
              ${layerBtn('goes-sector', 'GOES Sector')}
            </div>
            <span class="text-[9px] font-mono text-gray-400">Source: ${escapeHtml(headerSource)}</span>
          </div>

          ${viewportHtml}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-gray-800/80 text-[9px] font-mono text-gray-400">
          <span>Basemap: Esri Dark Gray &bull; Precip: RainViewer / IEM NEXRAD</span>
          <span>Clouds: ${escapeHtml(sector.satellite)} Band 13 IR (${irFrames.length > 0 ? 'RealEarth Loop' : 'IEM'})</span>
        </div>
      </div>
    `;

    _attachHandlers(container, {
      radarState,
      options,
      timelineFrames,
      irFrames,
      sourceInfo,
      hasRadar,
      hasIr,
      cacheBucket,
      timezone,
      isSimulationMode,
    });
  }

  return {
    renderRadarCard,
    resetForTest: () => {
      _stopPlayback();
      _prefs = _loadPrefs();
      _frameOffsetFromLatest = 0;
      _selectedMetarId = null;
      _lastLocKey = '';
      _lastRenderKey = '';
      _lastRenderArgs = null;
    },
  };
})();
