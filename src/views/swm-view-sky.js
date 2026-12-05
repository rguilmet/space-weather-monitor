import {
  HORIZON_BIN_COUNT,
  HORIZON_PRESETS,
  azimuthToCardinal,
  computeSkySnapshot,
  getHorizonAltitudeAt,
  normalizeHorizonBins,
  parseHorizonProfileText,
} from '../models/swm-model-sky.js';
import { escapeHtml } from '../utils/sanitize.js';
import { safeStorage } from '../utils/storage.js';
import { formatTimeForZone } from '../utils/time.js';
import { SWMViewUtils } from './swm-view-utils.js';

const STORAGE_KEY_AZ = 'swm_sky_azimuth';
const STORAGE_KEY_HORIZON = 'swm_horizon_profile_v1';
const STORAGE_KEY_PHOTO = 'swm_horizon_photo_v1';
const STORAGE_KEY_CONSTELLATIONS = 'swm_sky_constellations';

const SVG_W = 1100;
const SVG_H = 270;
const PAD_X = 20;
const TOP_Y = 16;
const HORIZON_Y = 236;
const PLOT_W = SVG_W - PAD_X * 2;
const PLOT_H = HORIZON_Y - TOP_Y;
const FOV_DEG = 180;

const wrap360 = (deg) => ((deg % 360) + 360) % 360;
const wrapSigned180 = (deg) => {
  const w = wrap360(deg);
  return w > 180 ? w - 360 : w;
};

function _azToX(azDeg, centerAz) {
  const delta = wrapSigned180(azDeg - centerAz);
  return PAD_X + ((delta + FOV_DEG / 2) / FOV_DEG) * PLOT_W;
}

function _altToY(altDeg) {
  const clamped = Math.max(-5, Math.min(90, altDeg));
  return HORIZON_Y - (clamped / 90) * PLOT_H;
}

function _loadSavedAzimuth(userLocation) {
  const raw = parseFloat(safeStorage.get(STORAGE_KEY_AZ));
  if (Number.isFinite(raw)) return wrap360(raw);
  return !userLocation || userLocation.latitude >= 0 ? 180 : 0;
}

function _loadHorizonProfile() {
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

function _loadHorizonPhoto() {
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

function _buildHorizonPaths(bins, centerAz) {
  const pts = [];
  const stepDeg = 2.5;
  for (let delta = -90; delta <= 90; delta += stepDeg) {
    const az = wrap360(centerAz + delta);
    const alt = getHorizonAltitudeAt(bins, az);
    const x = PAD_X + ((delta + 90) / FOV_DEG) * PLOT_W;
    const y = _altToY(Math.max(0, alt));
    pts.push({ x, y });
  }
  const ridgePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const fillPath = `${ridgePath} L ${pts[pts.length - 1].x.toFixed(1)} ${HORIZON_Y} L ${pts[0].x.toFixed(1)} ${HORIZON_Y} Z`;
  return { ridgePath, fillPath };
}

function _skyColorsForSun(sunAlt) {
  if (sunAlt > 2) return { top: '#0c2748', bottom: '#1e4a7a', label: 'Daylight Sky' };
  if (sunAlt > -6) return { top: '#0e172c', bottom: '#3f273c', label: 'Civil Twilight' };
  if (sunAlt > -18) return { top: '#070c18', bottom: '#172338', label: 'Astronomical Twilight' };
  return { top: '#02040a', bottom: '#0a1220', label: 'Dark Sky' };
}

const _clamp01 = (v) => Math.max(0, Math.min(1, v));
const _lerp = (a, b, t) => a + (b - a) * _clamp01(t);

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

function _buildAuroraGlowSvg(centerAz, userLocation, aurora) {
  if (!aurora) return '';
  const poleAz = !userLocation || userLocation.latitude >= 0 ? 0 : 180;
  const delta = wrapSigned180(poleAz - centerAz);
  if (Math.abs(delta) > 105) return '';

  const reach = Number(aurora.auroraReachLat);
  const mlat = Number.isFinite(aurora.geomagneticLat) ? Math.abs(Number(aurora.geomagneticLat)) : NaN;
  const horizonPct = Number(aurora.horizonPct) || 0;
  const kp = Number(aurora.kpIndex) || 0;

  const isNearReach = Number.isFinite(reach) && Number.isFinite(mlat) && reach <= mlat + 8;
  const isActive = isNearReach || horizonPct >= 10 || kp >= 4;
  if (!isActive) return '';

  const gap = Number.isFinite(reach) && Number.isFinite(mlat) ? Math.max(0, reach - mlat) : 6;
  const proximity = Number.isFinite(reach) && Number.isFinite(mlat) ? Math.max(0, Math.min(1, 1 - gap / 8)) : 0.4;
  const kpBoost = Math.max(0, Math.min(1, (kp - 2) / 6));
  const ovationBoost = Math.max(0, Math.min(1, horizonPct / 60));
  const intensity = Math.max(proximity, kpBoost, ovationBoost);
  const peakOp = (0.18 + intensity * 0.37).toFixed(2);
  const cx = _azToX(poleAz, centerAz);
  const ry = Math.round(45 + intensity * 45);

  return `
    <ellipse class="sky-aurora-glow" cx="${cx.toFixed(1)}" cy="${HORIZON_Y}" rx="${Math.round(PLOT_W * 0.36)}" ry="${ry}" fill="url(#skyAuroraGrad)" opacity="${peakOp}" />
  `;
}

function _downscaleImageFile(file) {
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

export const SWMViewSky = (() => {
  let centerAz = null;
  let horizonProfile = _loadHorizonProfile();
  let horizonPhoto = _loadHorizonPhoto();
  let showConstellations = safeStorage.get(STORAGE_KEY_CONSTELLATIONS) !== '0';
  let editorOpen = false;
  let importStatusMsg = '';
  let lastRenderState = null;
  let boundContainer = null;
  let isPainting = false;
  let lastPaintBin = null;

  function _saveAzimuth(az) {
    centerAz = wrap360(az);
    safeStorage.set(STORAGE_KEY_AZ, centerAz);
  }

  function _saveHorizon(profile) {
    horizonProfile = profile;
    safeStorage.setJson(STORAGE_KEY_HORIZON, profile);
  }

  function _savePhoto(photo) {
    horizonPhoto = photo;
    if (photo) safeStorage.setJson(STORAGE_KEY_PHOTO, photo);
    else safeStorage.remove(STORAGE_KEY_PHOTO);
  }

  function _rerender() {
    if (!lastRenderState) return;
    renderSkyPanoramaCard(lastRenderState.now, lastRenderState.userLocation, lastRenderState.options);
  }

  function _eventToSkyCoords(svgEl, evt) {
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

  function _paintFromPointerEvent(svgEl, evt) {
    if (!editorOpen || !svgEl) return;
    const { az, alt, binIdx } = _eventToSkyCoords(svgEl, evt);
    _updateCursorReadout(az, alt);

    const nextBins = [...horizonProfile.bins];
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

    lastPaintBin = binIdx;
    horizonProfile = { presetId: 'custom', bins: nextBins };

    const { ridgePath, fillPath } = _buildHorizonPaths(nextBins, centerAz);
    document.getElementById('sky-horizon-mask-path')?.setAttribute('d', fillPath);
    document.getElementById('sky-horizon-ridge-path')?.setAttribute('d', ridgePath);
  }

  function _ensureListeners(container) {
    if (boundContainer === container) return;

    container.addEventListener('click', (e) => {
      const compassBtn = e.target.closest('[data-sky-az]');
      if (compassBtn) {
        _saveAzimuth(parseFloat(compassBtn.getAttribute('data-sky-az')));
        _rerender();
        return;
      }
      const panBtn = e.target.closest('[data-sky-pan]');
      if (panBtn) {
        const delta = parseFloat(panBtn.getAttribute('data-sky-pan')) || 0;
        _saveAzimuth((centerAz ?? 180) + delta);
        _rerender();
        return;
      }
      const toggleConstBtn = e.target.closest('[data-sky-action="toggle-constellations"]');
      if (toggleConstBtn) {
        showConstellations = !showConstellations;
        safeStorage.set(STORAGE_KEY_CONSTELLATIONS, showConstellations ? '1' : '0');
        _rerender();
        return;
      }
      const toggleBtn = e.target.closest('[data-sky-action="toggle-editor"]');
      if (toggleBtn) {
        editorOpen = !editorOpen;
        importStatusMsg = '';
        _rerender();
        return;
      }
      const presetBtn = e.target.closest('[data-horizon-preset]');
      if (presetBtn) {
        const pid = presetBtn.getAttribute('data-horizon-preset');
        const p = HORIZON_PRESETS[pid];
        if (p) {
          _saveHorizon({ presetId: p.id, bins: [...p.bins] });
          importStatusMsg = `Applied "${p.label}".`;
          _rerender();
        }
        return;
      }
      if (e.target.closest('[data-sky-action="clear-photo"]')) {
        _savePhoto(null);
        importStatusMsg = 'Background panorama photo cleared.';
        _rerender();
        return;
      }
      if (e.target.closest('[data-sky-action="export-horizon"]')) {
        const payload = JSON.stringify({ version: 1, ...horizonProfile }, null, 2);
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
    });

    container.addEventListener('input', (e) => {
      if (e.target.id === 'sky-photo-opacity') {
        const base = horizonPhoto || lastRenderState?.options?.photoOverride;
        if (!base) return;
        const nextOpacity = parseFloat(e.target.value);
        const nextPhoto = { ...base, opacity: nextOpacity };
        if (lastRenderState?.options?.photoOverride) {
          lastRenderState.options.photoOverride = nextPhoto;
        }
        horizonPhoto = nextPhoto;
        const factor = parseFloat(document.getElementById('sky-photo-layer')?.dataset.opacityFactor) || 1;
        const effectiveOp = (nextOpacity * factor).toFixed(3);
        document.querySelectorAll('.sky-bg-photo-tile').forEach((el) => {
          el.setAttribute('opacity', effectiveOp);
        });
        const labelSpan = document.getElementById('sky-photo-opacity-val');
        if (labelSpan) labelSpan.textContent = `${Math.round(nextOpacity * 100)}%`;
      } else if (e.target.id === 'sky-photo-offset') {
        const base = horizonPhoto || lastRenderState?.options?.photoOverride;
        if (!base) return;
        const nextPhoto = { ...base, offsetDeg: parseFloat(e.target.value) || 0 };
        if (lastRenderState?.options?.photoOverride) {
          lastRenderState.options.photoOverride = nextPhoto;
        }
        _savePhoto(nextPhoto);
        _rerender();
      }
    });

    container.addEventListener('change', async (e) => {
      if (e.target.id === 'sky-photo-opacity' || e.target.id === 'sky-photo-offset') {
        if (horizonPhoto) _savePhoto(horizonPhoto);
        return;
      }
      if (e.target.id === 'sky-photo-auto-lighting') {
        const base = horizonPhoto || lastRenderState?.options?.photoOverride;
        if (!base) return;
        const nextPhoto = { ...base, autoLighting: Boolean(e.target.checked) };
        if (lastRenderState?.options?.photoOverride) {
          lastRenderState.options.photoOverride = nextPhoto;
        }
        _savePhoto(nextPhoto);
        _rerender();
        return;
      }
      if (e.target.id === 'input-sky-photo') {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const dataUrl = await _downscaleImageFile(file);
          _savePhoto({
            dataUrl,
            opacity: horizonPhoto?.opacity ?? 0.45,
            offsetDeg: horizonPhoto?.offsetDeg ?? 0,
            autoLighting: horizonPhoto?.autoLighting ?? true,
          });
          importStatusMsg = 'Custom horizon panorama image loaded.';
        } catch (err) {
          importStatusMsg = `Image load failed: ${err.message}`;
        }
        e.target.value = '';
        _rerender();
        return;
      }
      if (e.target.id === 'input-horizon-import') {
        const file = e.target.files?.[0];
        if (!file) return;
        const txt = await file.text();
        const bins = parseHorizonProfileText(txt);
        if (bins) {
          _saveHorizon({ presetId: 'custom', bins });
          importStatusMsg = 'Horizon profile imported successfully.';
        } else {
          importStatusMsg = 'Could not parse horizon file (expected JSON bins or "azimuth altitude" columns).';
        }
        e.target.value = '';
        _rerender();
      }
    });

    container.addEventListener('pointerdown', (e) => {
      if (!editorOpen) return;
      const svg = e.target.closest('#sky-panorama-svg');
      if (!svg) return;
      isPainting = true;
      lastPaintBin = null;
      _paintFromPointerEvent(svg, e);
    });

    container.addEventListener('pointermove', (e) => {
      if (!editorOpen) return;
      const svg = e.target.closest('#sky-panorama-svg') || document.getElementById('sky-panorama-svg');
      if (!svg) return;
      if (isPainting) {
        _paintFromPointerEvent(svg, e);
      } else if (e.target.closest('#sky-panorama-svg')) {
        const { az, alt } = _eventToSkyCoords(svg, e);
        _updateCursorReadout(az, alt);
      }
    });

    const stopPaint = () => {
      const readout = document.getElementById('sky-cursor-readout');
      if (readout && !isPainting) readout.textContent = '';
      if (!isPainting) return;
      isPainting = false;
      lastPaintBin = null;
      _saveHorizon(horizonProfile);
      _rerender();
    };
    container.addEventListener('pointerup', stopPaint);
    container.addEventListener('pointerleave', stopPaint);

    boundContainer = container;
  }

  function renderSkyPanoramaCard(now = new Date(), userLocation = null, options = {}) {
    const container = document.getElementById('sky-panorama-container');
    if (!container) return;

    _ensureListeners(container);
    lastRenderState = { now, userLocation, options };

    if (centerAz === null) {
      centerAz = _loadSavedAzimuth(userLocation);
    }

    const { isSimulationMode = false, timezone = 'UTC', aurora = null } = options;
    const snapshot = computeSkySnapshot(now, userLocation, horizonProfile.bins);
    const auroraGlowSvg = _buildAuroraGlowSvg(centerAz, userLocation, aurora);
    const sunAlt = snapshot.sun?.altitude ?? -30;
    const moonAlt = snapshot.moon?.altitude ?? -30;
    const moonIllum = snapshot.moon?.illumination ?? 0;
    const skyColors = _skyColorsForSun(sunAlt);
    const activePhoto = options.photoOverride !== undefined ? options.photoOverride : horizonPhoto;
    const autoLightingEnabled = activePhoto ? activePhoto.autoLighting !== false : true;
    const photoLighting = computePhotoLighting(sunAlt, moonAlt, moonIllum, autoLightingEnabled);

    const containerEl = container.querySelector('.metric-card');
    if (containerEl) SWMViewUtils.resetCardState(containerEl);
    const cardClass = isSimulationMode ? 'card-test' : 'card-live';

    // Compass heading buttons
    const compassDirs = [
      { label: 'N', az: 0 },
      { label: 'E', az: 90 },
      { label: 'S', az: 180 },
      { label: 'W', az: 270 },
    ];
    const compassBtnsHtml = compassDirs
      .map((d) => {
        const active = Math.abs(wrapSigned180(centerAz - d.az)) < 15;
        const cls = active
          ? 'bg-blue-600 text-white border-blue-500'
          : 'bg-gray-800 hover:bg-gray-700 text-gray-300 border-gray-600';
        return `<button type="button" data-sky-az="${d.az}" class="px-2 py-1 rounded text-[11px] font-mono font-bold border transition-colors ${cls}">${d.label}</button>`;
      })
      .join('');

    // Background panorama photo tiled seamlessly across the 0/360 boundary
    let photoSvgHtml = '';
    if (activePhoto?.dataUrl) {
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
      photoSvgHtml = `<g id="sky-photo-layer" data-lighting-mode="${escapeHtml(photoLighting.mode)}" data-opacity-factor="${photoLighting.opacityFactor.toFixed(3)}"${maskAttr} style="filter:${escapeHtml(photoLighting.filterCss)};">${tiles}</g>`;
    }

    // Ecliptic path inside FOV
    const eclipticSegs = [];
    let curEcl = [];
    for (let i = 0; i < snapshot.eclipticPoints.length; i++) {
      const pt = snapshot.eclipticPoints[i];
      const delta = wrapSigned180(pt.azimuth - centerAz);
      if (pt.altitude >= -5 && Math.abs(delta) <= 98) {
        const p = { x: _azToX(pt.azimuth, centerAz), y: _altToY(pt.altitude) };
        if (curEcl.length > 0 && Math.abs(p.x - curEcl[curEcl.length - 1].x) > PLOT_W * 0.5) {
          eclipticSegs.push(curEcl);
          curEcl = [];
        }
        curEcl.push(p);
      } else if (curEcl.length >= 2) {
        eclipticSegs.push(curEcl);
        curEcl = [];
      } else {
        curEcl = [];
      }
    }
    if (curEcl.length >= 2) eclipticSegs.push(curEcl);
    const eclipticPath = eclipticSegs
      .map((seg) => seg.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '))
      .join(' ');

    // Constellation lines & labels (hidden cleanly when toggled off)
    let constHtml = '';
    let constLabelsHtml = '';
    if (showConstellations) {
      const lineOp = sunAlt > 0 ? 0.42 : sunAlt > -6 ? 0.56 : 0.68;
      constHtml = snapshot.constellationSegments
        .map(({ a, b }) => {
          if (a.altitude < -2 || b.altitude < -2) return '';
          const da = wrapSigned180(a.azimuth - centerAz);
          const db = wrapSigned180(b.azimuth - centerAz);
          if (Math.abs(da) > 95 || Math.abs(db) > 95 || Math.abs(db - da) > 120) return '';
          return `<line x1="${_azToX(a.azimuth, centerAz).toFixed(1)}" y1="${_altToY(a.altitude).toFixed(1)}" x2="${_azToX(b.azimuth, centerAz).toFixed(1)}" y2="${_altToY(b.altitude).toFixed(1)}" stroke="#93c5fd" stroke-width="1.05" opacity="${lineOp}" />`;
        })
        .join('');

      const labelOp = sunAlt > 0 ? 0.55 : 0.72;
      constLabelsHtml = (snapshot.constellations || [])
        .map((c) => {
          const vis = c.stars.filter((st) => st.altitude >= 2 && Math.abs(wrapSigned180(st.azimuth - centerAz)) <= 86);
          if (vis.length < 2) return '';
          const cx = vis.reduce((sum, st) => sum + _azToX(st.azimuth, centerAz), 0) / vis.length;
          const cy = vis.reduce((sum, st) => sum + _altToY(st.altitude), 0) / vis.length;
          const clampedX = Math.max(PAD_X + 34, Math.min(SVG_W - PAD_X - 34, cx));
          const clampedY = Math.max(TOP_Y + 14, Math.min(HORIZON_Y - 12, cy));
          return `<text class="sky-constellation-label" x="${clampedX.toFixed(1)}" y="${clampedY.toFixed(1)}" text-anchor="middle" fill="#93c5fd" font-size="8.5" font-family="monospace" letter-spacing="0.08em" opacity="${labelOp}">${escapeHtml(c.name.toUpperCase())}</text>`;
        })
        .join('');
    }

    // Magnitude-scaled catalog stars (boosted daylight visibility)
    const starsOpacityScale = sunAlt > 0 ? 0.5 : sunAlt > -6 ? 0.72 : 1.0;
    const starsHtml = snapshot.stars
      .map((s) => {
        const delta = wrapSigned180(s.azimuth - centerAz);
        if (s.altitude < 0 || Math.abs(delta) > 90) return '';
        const x = _azToX(s.azimuth, centerAz);
        const y = _altToY(s.altitude);
        const r = s.mag < 0 ? 2.6 : s.mag < 1 ? 2.1 : s.mag < 2 ? 1.5 : 1.1;
        const showLabel = s.mag < 0.9 || s.id === 'polaris';
        const lx = Math.max(PAD_X + 24, Math.min(SVG_W - PAD_X - 24, x + 4));
        const label = showLabel
          ? `<text x="${lx.toFixed(1)}" y="${(y - 3).toFixed(1)}" fill="#cbd5e1" font-size="8.5" font-family="sans-serif" opacity="${(0.9 * starsOpacityScale).toFixed(2)}">${escapeHtml(s.name)}</text>`
          : '';
        return `<circle class="sky-star-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#f8fafc" opacity="${(0.92 * starsOpacityScale).toFixed(2)}" />${label}`;
      })
      .join('');

    // Sun & Moon markers inside the 180 deg panorama
    const bodiesHtml = [
      snapshot.sun ? { ...snapshot.sun, color: '#facc15', r: 7, tag: 'SUN' } : null,
      snapshot.moon ? { ...snapshot.moon, color: '#e2e8f0', r: 6, tag: 'MOON' } : null,
    ]
      .filter((b) => b && b.altitude >= 0 && Math.abs(wrapSigned180(b.azimuth - centerAz)) <= 90)
      .map((b) => {
        const x = _azToX(b.azimuth, centerAz);
        const y = _altToY(b.altitude);
        const labelX = Math.max(PAD_X + 26, Math.min(SVG_W - PAD_X - 26, x));
        const op = b.isObstructed ? 0.35 : 0.95;
        return `
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${b.r + 4}" fill="${b.color}" opacity="${(op * 0.22).toFixed(2)}" />
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${b.r}" fill="${b.color}" opacity="${op}" />
          <text x="${labelX.toFixed(1)}" y="${(y - b.r - 4).toFixed(1)}" text-anchor="middle" fill="${b.color}" font-size="9" font-family="monospace" font-weight="bold" opacity="${op}">${escapeHtml(b.tag)}</text>`;
      })
      .join('');

    // 7 Planets plotted inside the 180 deg FOV
    const planetsHtml = snapshot.planets
      .filter((p) => p.altitude >= 0 && Math.abs(wrapSigned180(p.azimuth - centerAz)) <= 90)
      .map((p) => {
        const x = _azToX(p.azimuth, centerAz);
        const y = _altToY(p.altitude);
        const labelX = Math.max(PAD_X + 26, Math.min(SVG_W - PAD_X - 26, x));
        const op = p.isObstructed ? 0.42 : 1.0;
        const strokeDash = p.isObstructed ? 'stroke-dasharray="2,2"' : '';
        const saturnRing =
          p.id === 'saturn'
            ? `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="7.5" ry="2.5" fill="none" stroke="${p.color}" stroke-width="1.2" transform="rotate(-20 ${x.toFixed(1)} ${y.toFixed(1)})" opacity="${op}" />`
            : '';
        return `
          <g opacity="${op}">
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="${p.color}" opacity="0.16" />
            ${saturnRing}
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="${p.color}" stroke="#0f172a" stroke-width="1" ${strokeDash} />
            <text x="${labelX.toFixed(1)}" y="${(y - 9).toFixed(1)}" text-anchor="middle" fill="${p.color}" font-size="10" font-family="monospace" font-weight="bold">${escapeHtml(p.name)}</text>
          </g>`;
      })
      .join('');

    // Horizon obstruction mask across bottom of panorama
    const { ridgePath, fillPath } = _buildHorizonPaths(horizonProfile.bins, centerAz);

    // Dynamic compass ticks every 45 deg across the 180 deg FOV
    const ticksHtml = [-90, -45, 0, 45, 90]
      .map((offset) => {
        const az = wrap360(centerAz + offset);
        const x = PAD_X + ((offset + 90) / FOV_DEG) * PLOT_W;
        const anchor = offset === -90 ? 'start' : offset === 90 ? 'end' : 'middle';
        return `
          <line x1="${x.toFixed(1)}" y1="${HORIZON_Y}" x2="${x.toFixed(1)}" y2="${HORIZON_Y + 4}" stroke="#475569" stroke-width="1" />
          <text x="${x.toFixed(1)}" y="256" text-anchor="${anchor}" fill="#94a3b8" font-size="10.5" font-family="monospace" font-weight="bold">${escapeHtml(azimuthToCardinal(az))} (${Math.round(az)}°)</text>`;
      })
      .join('');

    // Visible Sun, Moon & planets strip below SVG
    const visibleBodies = [
      ...(snapshot.sun ? [{ id: 'sun', color: '#facc15', ...snapshot.sun }] : []),
      ...(snapshot.moon ? [{ id: 'moon', color: '#e2e8f0', ...snapshot.moon }] : []),
      ...snapshot.planets.slice().sort((a, b) => b.altitude - a.altitude),
    ].filter((b) => b.altitude > 0);

    const visibleBadgesHtml =
      visibleBodies.length > 0
        ? visibleBodies
            .map((p) => {
              const badgeCls = p.isObstructed
                ? 'border-amber-700/70 bg-amber-950/30 text-amber-300'
                : 'border-emerald-700/70 bg-emerald-950/30 text-emerald-300';
              const statusTxt = p.isObstructed ? `OBSTRUCTED (${Math.round(p.horizonAlt || 0)}°)` : 'CLEAR';
              return `
              <button type="button" data-sky-az="${Math.round(p.azimuth)}" class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-gray-900/70 hover:bg-gray-800 border border-gray-800 transition-colors text-left" title="Click to pan panorama toward ${escapeHtml(p.name)}">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${p.color}"></span>
                <span class="text-xs font-bold text-gray-200">${escapeHtml(p.name)}</span>
                <span class="text-[11px] font-mono text-blue-300">${Math.round(p.altitude)}° ${escapeHtml(azimuthToCardinal(p.azimuth))}</span>
                <span class="text-[9px] font-mono px-1.5 py-0.5 rounded border ${badgeCls}">${statusTxt}</span>
              </button>`;
            })
            .join('')
        : '<span class="text-xs text-gray-400 italic">No Sun, Moon, or planets currently above 0° horizon from this location.</span>';

    // Collapsible Horizon Editor Drawer
    const editorDrawerHtml = editorOpen
      ? `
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
      </div>`
      : '';

    const headingCardinal = azimuthToCardinal(centerAz);

    container.innerHTML = `
      <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg flex flex-col justify-between">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3 border-b border-gray-700 pb-2">
          <div class="flex items-center gap-3 flex-wrap">
            <h3 class="text-xl font-semibold text-gray-200">🪐 Sky Panorama (Planets, Stars &amp; Local Horizon)</h3>
            <span class="text-[11px] font-mono px-2 py-0.5 rounded bg-gray-800/80 border border-gray-700 text-blue-300">${escapeHtml(skyColors.label)} &bull; ${escapeHtml(formatTimeForZone(now, timezone))}</span>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" data-sky-pan="-30" class="px-2 py-1 rounded text-xs font-mono bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-600" title="Pan 30° Left">◀</button>
            ${compassBtnsHtml}
            <button type="button" data-sky-pan="30" class="px-2 py-1 rounded text-xs font-mono bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-600" title="Pan 30° Right">▶</button>
            <span class="text-xs font-mono text-cyan-300 px-2">${Math.round(centerAz)}° ${escapeHtml(headingCardinal)}</span>
            <button type="button" data-sky-action="toggle-constellations" class="px-2.5 py-1 rounded text-xs font-bold border transition-colors ${
              showConstellations ? 'bg-blue-700/80 text-white border-blue-500' : 'bg-gray-800 hover:bg-gray-700 text-gray-400 border-gray-600'
            }" title="Show/Hide Constellation Lines &amp; Labels">✦ Constellations</button>
            <button type="button" data-sky-action="toggle-editor" class="px-2.5 py-1 rounded text-xs font-bold border transition-colors ${
              editorOpen ? 'bg-amber-600 text-white border-amber-500' : 'bg-gray-800 hover:bg-gray-700 text-amber-300 border-gray-600'
            }">${editorOpen ? 'Done Horizon' : 'Edit Horizon'}</button>
          </div>
        </div>

        ${editorDrawerHtml}

        <div class="w-full overflow-hidden rounded-lg border ${editorOpen ? 'border-amber-500/70 cursor-crosshair' : 'border-gray-800'} bg-gray-950">
          <svg id="sky-panorama-svg" viewBox="0 0 ${SVG_W} ${SVG_H}" class="w-full h-auto max-h-72 block select-none touch-none" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="skyDomeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${skyColors.top}" />
                <stop offset="100%" stop-color="${skyColors.bottom}" />
              </linearGradient>
              <linearGradient id="skyPhotoMaskGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#ffffff" stop-opacity="${photoLighting.skyTopOpacity.toFixed(3)}" />
                <stop offset="45%" stop-color="#ffffff" stop-opacity="${(photoLighting.skyTopOpacity + (1 - photoLighting.skyTopOpacity) * 0.25).toFixed(3)}" />
                <stop offset="72%" stop-color="#ffffff" stop-opacity="${(photoLighting.skyTopOpacity + (1 - photoLighting.skyTopOpacity) * 0.78).toFixed(3)}" />
                <stop offset="92%" stop-color="#ffffff" stop-opacity="1" />
                <stop offset="100%" stop-color="#ffffff" stop-opacity="1" />
              </linearGradient>
              <mask id="skyPhotoNightMask">
                <rect x="${PAD_X}" y="${TOP_Y}" width="${PLOT_W}" height="${PLOT_H}" fill="url(#skyPhotoMaskGrad)" />
              </mask>
              <radialGradient id="skyAuroraGrad" cx="50%" cy="100%" r="65%">
                <stop offset="0%" stop-color="#4ade80" stop-opacity="0.85" />
                <stop offset="55%" stop-color="#10b981" stop-opacity="0.32" />
                <stop offset="100%" stop-color="#059669" stop-opacity="0" />
              </radialGradient>
              <clipPath id="skyPlotClip">
                <rect x="${PAD_X}" y="${TOP_Y}" width="${PLOT_W}" height="${PLOT_H + 4}" />
              </clipPath>
            </defs>
            <rect x="${PAD_X}" y="${TOP_Y}" width="${PLOT_W}" height="${PLOT_H}" fill="url(#skyDomeGrad)" rx="4" />
            <g clip-path="url(#skyPlotClip)">
              ${photoSvgHtml}
              ${auroraGlowSvg}
              <line x1="${PAD_X}" y1="${_altToY(60).toFixed(1)}" x2="${SVG_W - PAD_X}" y2="${_altToY(60).toFixed(1)}" stroke="#334155" stroke-width="0.6" stroke-dasharray="2,4" opacity="0.5" />
              <line x1="${PAD_X}" y1="${_altToY(30).toFixed(1)}" x2="${SVG_W - PAD_X}" y2="${_altToY(30).toFixed(1)}" stroke="#334155" stroke-width="0.6" stroke-dasharray="2,4" opacity="0.5" />
              ${eclipticPath ? `<path d="${eclipticPath}" fill="none" stroke="#6366f1" stroke-width="0.9" stroke-dasharray="4,4" opacity="0.45" />` : ''}
              ${constHtml}
              ${constLabelsHtml}
              ${starsHtml}
              ${bodiesHtml}
              ${planetsHtml}
              <path id="sky-horizon-mask-path" d="${fillPath}" fill="#05080f" fill-opacity="0.88" stroke="none" />
              <path id="sky-horizon-ridge-path" d="${ridgePath}" fill="none" stroke="${editorOpen ? '#f59e0b' : '#334155'}" stroke-width="${editorOpen ? '2' : '1.2'}" ${editorOpen ? 'stroke-dasharray="4,3"' : ''} />
            </g>
            <text x="${PAD_X + 4}" y="${(_altToY(60) - 3).toFixed(1)}" fill="#64748b" font-size="8.5" font-family="monospace">60°</text>
            <text x="${PAD_X + 4}" y="${(_altToY(30) - 3).toFixed(1)}" fill="#64748b" font-size="8.5" font-family="monospace">30°</text>
            <line x1="${PAD_X}" y1="${HORIZON_Y}" x2="${SVG_W - PAD_X}" y2="${HORIZON_Y}" stroke="#475569" stroke-width="1.2" />
            ${ticksHtml}
          </svg>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-2">
          <span class="text-[10px] font-mono uppercase tracking-wider text-gray-400 mr-1">Above Horizon:</span>
          ${visibleBadgesHtml}
        </div>
      </div>
    `;
  }

  return {
    renderSkyPanoramaCard,
  };
})();
