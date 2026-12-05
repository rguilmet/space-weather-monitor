import {
  HORIZON_BIN_COUNT,
  HORIZON_PRESETS,
  azimuthToCardinal,
  normalizeHorizonBins,
  parseHorizonProfileText,
} from '../models/swm-model-sky.js';
import { escapeHtml } from '../utils/sanitize.js';
import { safeStorage } from '../utils/storage.js';

export const STORAGE_KEY_AZ = 'swm_sky_azimuth';
export const STORAGE_KEY_HORIZON = 'swm_horizon_profile_v1';
export const STORAGE_KEY_PHOTO = 'swm_horizon_photo_v1';
export const STORAGE_KEY_CONSTELLATIONS = 'swm_sky_constellations';

export const wrap360 = (deg) => ((deg % 360) + 360) % 360;
export const wrapSigned180 = (deg) => {
  const w = wrap360(deg);
  return w > 180 ? w - 360 : w;
};

const _clamp01 = (v) => Math.max(0, Math.min(1, v));
const _lerp = (a, b, t) => a + (b - a) * _clamp01(t);

export function loadSavedAzimuth(userLocation) {
  const raw = parseFloat(safeStorage.get(STORAGE_KEY_AZ));
  if (Number.isFinite(raw)) return wrap360(raw);
  return !userLocation || userLocation.latitude >= 0 ? 180 : 0;
}

export function saveAzimuth(az) {
  const wrapped = wrap360(az);
  safeStorage.set(STORAGE_KEY_AZ, wrapped);
  return wrapped;
}

export function loadHorizonProfile() {
  const stored = safeStorage.getJson(STORAGE_KEY_HORIZON, null);
  if (stored && Array.isArray(stored.bins)) {
    const clean = normalizeHorizonBins(stored.bins);
    if (clean) {
      return {
        presetId: typeof stored.presetId === 'string' ? stored.presetId : 'custom',
        bins: clean,
      };
    }
  }
  return { presetId: 'open', bins: [...HORIZON_PRESETS.open.bins] };
}

export function saveHorizonProfile(profile) {
  safeStorage.setJson(STORAGE_KEY_HORIZON, profile);
  return profile;
}

export function loadHorizonPhoto() {
  const stored = safeStorage.getJson(STORAGE_KEY_PHOTO, null);
  if (
    stored &&
    typeof stored.dataUrl === 'string' &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(stored.dataUrl)
  ) {
    return {
      dataUrl: stored.dataUrl,
      opacity: Number.isFinite(stored.opacity) ? Math.max(0.15, Math.min(0.85, stored.opacity)) : 0.45,
      offsetDeg: Number.isFinite(stored.offsetDeg) ? Math.max(-180, Math.min(180, stored.offsetDeg)) : 0,
      autoLighting: stored.autoLighting !== false,
    };
  }
  return null;
}

export function saveHorizonPhoto(photo) {
  if (photo) safeStorage.setJson(STORAGE_KEY_PHOTO, photo);
  else safeStorage.remove(STORAGE_KEY_PHOTO);
  return photo;
}

export function computePhotoLighting(sunAlt, moonAlt = -30, moonIllum = 0, autoEnabled = true) {
  if (!autoEnabled) {
    return {
      brightness: 1,
      saturate: 1,
      contrast: 1,
      sepia: 0,
      opacityFactor: 1,
      skyTopOpacity: 1,
      filterCss: 'none',
      mode: 'manual',
    };
  }

  const safeSun = Number.isFinite(sunAlt) ? sunAlt : -30;
  const safeMoonAlt = Number.isFinite(moonAlt) ? moonAlt : -30;
  const safeMoonIllum = Number.isFinite(moonIllum) ? _clamp01(moonIllum) : 0;

  let brightness = 0.22;
  let saturate = 0.3;
  let contrast = 1.16;
  let sepia = 0;
  let opacityFactor = 0.78;
  let skyTopOpacity = 0.14;
  let mode = 'night';

  if (safeSun >= 6) {
    brightness = 1.0;
    saturate = 1.0;
    contrast = 1.0;
    sepia = 0;
    opacityFactor = 1.0;
    skyTopOpacity = 1.0;
    mode = 'day';
  } else if (safeSun >= -6) {
    const t = (6 - safeSun) / 12;
    brightness = _lerp(1.0, 0.55, t);
    saturate = _lerp(1.0, 0.85, t);
    contrast = _lerp(1.0, 1.06, t);
    sepia = Math.sin(t * Math.PI) * 0.22;
    opacityFactor = _lerp(1.0, 0.9, t);
    skyTopOpacity = _lerp(1.0, 0.65, t);
    mode = 'twilight';
  } else if (safeSun >= -18) {
    const t = (-6 - safeSun) / 12;
    brightness = _lerp(0.55, 0.22, t);
    saturate = _lerp(0.85, 0.3, t);
    contrast = _lerp(1.06, 1.16, t);
    sepia = 0;
    opacityFactor = _lerp(0.9, 0.78, t);
    skyTopOpacity = _lerp(0.65, 0.14, t);
    mode = 'twilight';
  }

  if (safeSun < -6 && safeMoonAlt > 0 && safeMoonIllum > 0.1) {
    const nightWeight = _clamp01((-6 - safeSun) / 12);
    const moonAltFactor = _clamp01(safeMoonAlt / 45);
    const moonLift = nightWeight * moonAltFactor * safeMoonIllum * 0.14;
    brightness += moonLift;
    saturate += moonLift * 0.6;
    skyTopOpacity = Math.min(0.45, skyTopOpacity + moonLift * 0.9);
    if (mode === 'night' && moonLift >= 0.04) {
      mode = 'moonlit';
    }
  }

  const parts = [
    `brightness(${brightness.toFixed(2)})`,
    `saturate(${saturate.toFixed(2)})`,
    `contrast(${contrast.toFixed(2)})`,
  ];
  if (sepia >= 0.01) parts.push(`sepia(${sepia.toFixed(2)})`);

  return {
    brightness,
    saturate,
    contrast,
    sepia,
    opacityFactor,
    skyTopOpacity,
    filterCss: parts.join(' '),
    mode,
  };
}

export function downscaleImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1200;
        const maxH = 360;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export function exportHorizonProfileJson(profile) {
  const payload = JSON.stringify({ version: 1, ...profile }, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'swm-horizon-profile.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function paintHorizonBins(currentBins, lastPaintBin, binIdx, alt) {
  const nextBins = [...currentBins];
  if (lastPaintBin !== null && lastPaintBin !== binIdx) {
    const diff = wrapSigned180((binIdx - lastPaintBin) * 5) / 5;
    const steps = Math.min(20, Math.abs(Math.round(diff)));
    const dir = diff >= 0 ? 1 : -1;
    const startAlt = nextBins[lastPaintBin];
    for (let s = 1; s <= steps; s++) {
      const b = (lastPaintBin + dir * s + HORIZON_BIN_COUNT) % HORIZON_BIN_COUNT;
      nextBins[b] = Math.round(startAlt + (alt - startAlt) * (s / steps));
    }
  } else {
    nextBins[binIdx] = alt;
  }
  return nextBins;
}

export function buildPhotoLayerSvg({ activePhoto, centerAz, photoLighting, geom }) {
  if (!activePhoto?.dataUrl) return '';
  const { PAD_X, TOP_Y, PLOT_W, PLOT_H, FOV_DEG } = geom;
  const fullW = PLOT_W * 2;
  const viewStartAz = centerAz - 90;
  let xStart = PAD_X + ((wrap360(activePhoto.offsetDeg - viewStartAz) - 360) / FOV_DEG) * PLOT_W;
  while (xStart > PAD_X) xStart -= fullW;
  const tileOp = (activePhoto.opacity * photoLighting.opacityFactor).toFixed(3);
  const tiles = [xStart, xStart + fullW]
    .map(
      (tx) =>
        `<image class="sky-bg-photo-tile" href="${escapeHtml(activePhoto.dataUrl)}" x="${tx.toFixed(1)}" y="${TOP_Y}" width="${fullW}" height="${PLOT_H}" preserveAspectRatio="none" opacity="${tileOp}" />`
    )
    .join('');
  const maskAttr = photoLighting.skyTopOpacity < 0.99 ? ' mask="url(#skyPhotoNightMask)"' : '';
  return `<g id="sky-photo-layer" data-lighting-mode="${escapeHtml(photoLighting.mode)}" data-opacity-factor="${photoLighting.opacityFactor.toFixed(3)}"${maskAttr} style="filter:${escapeHtml(photoLighting.filterCss)};">${tiles}</g>`;
}

export function buildEditorDrawerHtml({
  editorOpen,
  horizonProfile,
  activePhoto,
  autoLightingEnabled,
  photoLighting,
  importStatusMsg,
}) {
  if (!editorOpen) return '';
  return `
    <div class="mb-3 p-3 rounded-lg bg-gray-950/80 border border-amber-700/60 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="text-[10px] font-mono uppercase text-amber-300 font-bold mr-1">Horizon Mask:</span>
          ${Object.values(HORIZON_PRESETS)
            .map((p) => {
              const active = horizonProfile.presetId === p.id;
              const cls = active
                ? 'bg-amber-600 text-white border-amber-500'
                : 'bg-gray-800 hover:bg-gray-700 text-gray-300 border-gray-600';
              return `<button type="button" data-horizon-preset="${escapeHtml(p.id)}" class="px-2 py-1 rounded text-[11px] border ${cls}">${escapeHtml(p.label)}</button>`;
            })
            .join('')}
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <label class="px-2 py-1 rounded text-[11px] bg-gray-800 hover:bg-gray-700 text-blue-300 border border-gray-600 cursor-pointer">
            Upload Photo
            <input id="input-sky-photo" type="file" accept="image/*" class="hidden">
          </label>
          ${activePhoto ? '<button type="button" data-sky-action="clear-photo" class="px-2 py-1 rounded text-[11px] bg-gray-800 hover:bg-red-900/50 text-red-300 border border-gray-600">Clear Photo</button>' : ''}
          <label class="px-2 py-1 rounded text-[11px] bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-600 cursor-pointer">
            Import (.txt/.json)
            <input id="input-horizon-import" type="file" accept=".txt,.json,text/plain,application/json" class="hidden">
          </label>
          <button type="button" data-sky-action="export-horizon" class="px-2 py-1 rounded text-[11px] bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-600">Export JSON</button>
        </div>
      </div>
      ${
        activePhoto
          ? `
      <div class="flex flex-wrap items-center gap-4 text-[11px] text-gray-300 pt-1">
        <label class="flex items-center gap-2">
          <span>Photo Azimuth Offset (${Math.round(activePhoto.offsetDeg)}°):</span>
          <input id="sky-photo-offset" type="range" min="-180" max="180" step="5" value="${activePhoto.offsetDeg}" class="accent-amber-400">
        </label>
        <label class="flex items-center gap-2">
          <span>Opacity (<span id="sky-photo-opacity-val">${Math.round(activePhoto.opacity * 100)}%</span>):</span>
          <input id="sky-photo-opacity" type="range" min="0.15" max="0.85" step="0.05" value="${activePhoto.opacity}" class="accent-amber-400">
        </label>
        <label class="flex items-center gap-1.5 cursor-pointer" title="Automatically dim, grade, and fade sky photo by solar/lunar lighting">
          <input id="sky-photo-auto-lighting" type="checkbox" ${autoLightingEnabled ? 'checked' : ''} class="accent-amber-400">
          <span>Auto Day/Night</span>
          <span class="px-1.5 py-0.5 rounded bg-gray-900 border border-gray-700 font-mono text-[10px] text-cyan-300">${escapeHtml({ day: 'Day', twilight: 'Twilight', moonlit: 'Moonlit', night: 'Night', manual: 'Raw' }[photoLighting.mode] || 'Auto')}</span>
        </label>
      </div>`
          : ''
      }
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span class="text-amber-200/90">Click or drag directly on the sky chart below to paint tree &amp; building heights around 360°.</span>
        <div class="flex items-center gap-3">
          <span id="sky-cursor-readout" class="font-mono text-amber-300 text-[11px]"></span>
          <span class="text-blue-300 font-mono">${escapeHtml(importStatusMsg)}</span>
        </div>
      </div>
    </div>`;
}

function _eventToSkyCoords(svgEl, evt, centerAz, geom) {
  const { SVG_W, SVG_H, PAD_X, PLOT_W, HORIZON_Y, PLOT_H, FOV_DEG } = geom;
  const rect = svgEl.getBoundingClientRect();
  const w = rect.width || SVG_W;
  const h = rect.height || SVG_H;
  const svgX = ((evt.clientX - rect.left) / w) * SVG_W;
  const svgY = ((evt.clientY - rect.top) / h) * SVG_H;
  const fracX = Math.max(0, Math.min(1, (svgX - PAD_X) / PLOT_W));
  const az = wrap360((centerAz ?? 180) - 90 + fracX * FOV_DEG);
  const alt = Math.max(0, Math.min(75, Math.round(((HORIZON_Y - svgY) / PLOT_H) * 90)));
  const binIdx = Math.round(az / 5) % HORIZON_BIN_COUNT;
  return { az, alt, binIdx };
}

function _updateCursorReadout(az, alt) {
  const readout = document.getElementById('sky-cursor-readout');
  if (readout) {
    readout.textContent = `Az ${Math.round(az)}° ${azimuthToCardinal(az)} • Alt ${alt}°`;
  }
}

export function bindSkyEditorListeners(container, ctx) {
  let isPainting = false;
  let lastPaintBin = null;

  const paintFromPointer = (svgEl, evt) => {
    if (!ctx.isEditorOpen() || !svgEl) return;
    const { az, alt, binIdx } = _eventToSkyCoords(svgEl, evt, ctx.getCenterAz(), ctx.geom);
    _updateCursorReadout(az, alt);

    const nextBins = paintHorizonBins(ctx.getHorizonProfile().bins, lastPaintBin, binIdx, alt);
    lastPaintBin = binIdx;
    ctx.setHorizonProfile({ presetId: 'custom', bins: nextBins }, false);
    ctx.onHorizonPreview(nextBins);
  };

  container.addEventListener('click', (e) => {
    const presetBtn = e.target.closest('[data-horizon-preset]');
    if (presetBtn) {
      const pid = presetBtn.getAttribute('data-horizon-preset');
      const p = HORIZON_PRESETS[pid];
      if (p) {
        ctx.setHorizonProfile({ presetId: p.id, bins: [...p.bins] }, true);
        ctx.setImportStatus(`Applied "${p.label}".`);
        ctx.rerender();
      }
      return;
    }
    if (e.target.closest('[data-sky-action="clear-photo"]')) {
      ctx.setHorizonPhoto(null, true);
      ctx.setImportStatus('Background panorama photo cleared.');
      ctx.rerender();
      return;
    }
    if (e.target.closest('[data-sky-action="export-horizon"]')) {
      exportHorizonProfileJson(ctx.getHorizonProfile());
    }
  });

  container.addEventListener('input', (e) => {
    if (e.target.id === 'sky-photo-opacity') {
      const base = ctx.getHorizonPhoto() || ctx.getPhotoOverride();
      if (!base) return;
      const nextOpacity = parseFloat(e.target.value);
      const nextPhoto = { ...base, opacity: nextOpacity };
      ctx.setPhotoOverride(nextPhoto);
      ctx.setHorizonPhoto(nextPhoto, false);
      const factor = parseFloat(document.getElementById('sky-photo-layer')?.dataset.opacityFactor) || 1;
      const effectiveOp = (nextOpacity * factor).toFixed(3);
      document.querySelectorAll('.sky-bg-photo-tile').forEach((el) => {
        el.setAttribute('opacity', effectiveOp);
      });
      const labelSpan = document.getElementById('sky-photo-opacity-val');
      if (labelSpan) labelSpan.textContent = `${Math.round(nextOpacity * 100)}%`;
    } else if (e.target.id === 'sky-photo-offset') {
      const base = ctx.getHorizonPhoto() || ctx.getPhotoOverride();
      if (!base) return;
      const nextPhoto = { ...base, offsetDeg: parseFloat(e.target.value) || 0 };
      ctx.setPhotoOverride(nextPhoto);
      ctx.setHorizonPhoto(nextPhoto, true);
      ctx.rerender();
    }
  });

  container.addEventListener('change', async (e) => {
    if (e.target.id === 'sky-photo-opacity' || e.target.id === 'sky-photo-offset') {
      const cur = ctx.getHorizonPhoto();
      if (cur) ctx.setHorizonPhoto(cur, true);
      return;
    }
    if (e.target.id === 'sky-photo-auto-lighting') {
      const base = ctx.getHorizonPhoto() || ctx.getPhotoOverride();
      if (!base) return;
      const nextPhoto = { ...base, autoLighting: Boolean(e.target.checked) };
      ctx.setPhotoOverride(nextPhoto);
      ctx.setHorizonPhoto(nextPhoto, true);
      ctx.rerender();
      return;
    }
    if (e.target.id === 'input-sky-photo') {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await downscaleImageFile(file);
        const prev = ctx.getHorizonPhoto();
        ctx.setHorizonPhoto(
          {
            dataUrl,
            opacity: prev?.opacity ?? 0.45,
            offsetDeg: prev?.offsetDeg ?? 0,
            autoLighting: prev?.autoLighting ?? true,
          },
          true
        );
        ctx.setImportStatus('Custom horizon panorama image loaded.');
      } catch (err) {
        ctx.setImportStatus(`Image load failed: ${err.message}`);
      }
      e.target.value = '';
      ctx.rerender();
      return;
    }
    if (e.target.id === 'input-horizon-import') {
      const file = e.target.files?.[0];
      if (!file) return;
      const txt = await file.text();
      const bins = parseHorizonProfileText(txt);
      if (bins) {
        ctx.setHorizonProfile({ presetId: 'custom', bins }, true);
        ctx.setImportStatus('Horizon profile imported successfully.');
      } else {
        ctx.setImportStatus('Could not parse horizon file (expected JSON bins or "azimuth altitude" columns).');
      }
      e.target.value = '';
      ctx.rerender();
    }
  });

  container.addEventListener('pointerdown', (e) => {
    if (!ctx.isEditorOpen()) return;
    const svg = e.target.closest('#sky-panorama-svg');
    if (!svg) return;
    isPainting = true;
    lastPaintBin = null;
    paintFromPointer(svg, e);
  });

  container.addEventListener('pointermove', (e) => {
    if (!ctx.isEditorOpen()) return;
    const svg = e.target.closest('#sky-panorama-svg') || document.getElementById('sky-panorama-svg');
    if (!svg) return;
    if (isPainting) {
      paintFromPointer(svg, e);
    } else if (e.target.closest('#sky-panorama-svg')) {
      const { az, alt } = _eventToSkyCoords(svg, e, ctx.getCenterAz(), ctx.geom);
      _updateCursorReadout(az, alt);
    }
  });

  const stopPaint = () => {
    const readout = document.getElementById('sky-cursor-readout');
    if (readout && !isPainting) readout.textContent = '';
    if (!isPainting) return;
    isPainting = false;
    lastPaintBin = null;
    ctx.setHorizonProfile(ctx.getHorizonProfile(), true);
    ctx.rerender();
  };
  container.addEventListener('pointerup', stopPaint);
  container.addEventListener('pointerleave', stopPaint);
}
