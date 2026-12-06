import {
  azimuthToCardinal,
  computeSkySnapshot,
  getHorizonAltitudeAt,
} from '../models/swm-model-sky.js';
import { escapeHtml } from '../utils/sanitize.js';
import { safeStorage } from '../utils/storage.js';
import { formatTimeForZone } from '../utils/time.js';
import {
  STORAGE_KEY_CONSTELLATIONS,
  bindSkyEditorListeners,
  buildEditorDrawerHtml,
  buildPhotoLayerSvg,
  computePhotoLighting,
  loadHorizonPhoto,
  loadHorizonProfile,
  loadSavedAzimuth,
  saveAzimuth,
  saveHorizonPhoto,
  saveHorizonProfile,
  wrap360,
  wrapSigned180,
} from './swm-view-sky-editor.js';
import { SWMViewUtils } from './swm-view-utils.js';

export { computePhotoLighting };

const SVG_W = 1100;
const SVG_H = 270;
const PAD_X = 20;
const TOP_Y = 16;
const HORIZON_Y = 236;
const PLOT_W = SVG_W - PAD_X * 2;
const PLOT_H = HORIZON_Y - TOP_Y;
const FOV_DEG = 180;

function _azToX(azDeg, centerAz) {
  const delta = wrapSigned180(azDeg - centerAz);
  return PAD_X + ((delta + FOV_DEG / 2) / FOV_DEG) * PLOT_W;
}

function _altToY(altDeg) {
  const clamped = Math.max(-5, Math.min(90, altDeg));
  return HORIZON_Y - (clamped / 90) * PLOT_H;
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

export const SWMViewSky = (() => {
  let centerAz = null;
  let horizonProfile = loadHorizonProfile();
  let horizonPhoto = loadHorizonPhoto();
  let showConstellations = safeStorage.get(STORAGE_KEY_CONSTELLATIONS) !== '0';
  let editorOpen = false;
  let importStatusMsg = '';
  let lastRenderState = null;
  let boundContainer = null;

  function _saveAzimuth(az) {
    centerAz = saveAzimuth(az);
  }

  function _rerender() {
    if (!lastRenderState) return;
    renderSkyPanoramaCard(lastRenderState.now, lastRenderState.userLocation, lastRenderState.options);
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
      }
    });

    bindSkyEditorListeners(container, {
      geom: { SVG_W, SVG_H, PAD_X, PLOT_W, HORIZON_Y, PLOT_H, FOV_DEG },
      isEditorOpen: () => editorOpen,
      getCenterAz: () => centerAz,
      getHorizonProfile: () => horizonProfile,
      setHorizonProfile: (next, persist) => {
        horizonProfile = persist ? saveHorizonProfile(next) : next;
      },
      getHorizonPhoto: () => horizonPhoto,
      setHorizonPhoto: (next, persist) => {
        horizonPhoto = persist ? saveHorizonPhoto(next) : next;
      },
      getPhotoOverride: () => lastRenderState?.options?.photoOverride || null,
      setPhotoOverride: (next) => {
        if (lastRenderState?.options?.photoOverride) {
          lastRenderState.options.photoOverride = next;
        }
      },
      setImportStatus: (msg) => {
        importStatusMsg = msg;
      },
      onHorizonPreview: (nextBins) => {
        const { ridgePath, fillPath } = _buildHorizonPaths(nextBins, centerAz);
        document.getElementById('sky-horizon-mask-path')?.setAttribute('d', fillPath);
        document.getElementById('sky-horizon-ridge-path')?.setAttribute('d', ridgePath);
      },
      rerender: _rerender,
    });

    boundContainer = container;
  }

  function renderSkyPanoramaCard(now = new Date(), userLocation = null, options = {}) {
    const container = document.getElementById('sky-panorama-container');
    if (!container) return;

    _ensureListeners(container);
    lastRenderState = { now, userLocation, options };

    if (centerAz === null) {
      centerAz = loadSavedAzimuth(userLocation);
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
    const photoSvgHtml = buildPhotoLayerSvg({
      activePhoto,
      centerAz,
      photoLighting,
      geom: { PAD_X, TOP_Y, PLOT_W, PLOT_H, FOV_DEG },
    });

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
    const editorDrawerHtml = buildEditorDrawerHtml({
      editorOpen,
      horizonProfile,
      activePhoto,
      autoLightingEnabled,
      photoLighting,
      importStatusMsg,
    });

    const headingCardinal = azimuthToCardinal(centerAz);

    container.innerHTML = `
      <div class="metric-card ${cardClass} p-5 rounded-xl shadow-lg flex flex-col justify-between">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3 border-b border-gray-700 pb-2">
          <div class="flex items-center gap-3 flex-wrap">
            <h3 class="text-xl font-semibold text-gray-200">🪐 Sky Panorama (Planets, Stars &amp; Local Horizon)</h3>
            <span class="text-[11px] font-mono px-2 py-0.5 rounded bg-gray-800/80 border border-gray-700 text-blue-300">${escapeHtml(skyColors.label)} &bull; ${escapeHtml(formatTimeForZone(now, timezone))}</span>
          </div>
          <div class="flex flex-col sm:flex-row sm:items-center gap-1.5">
            <div class="flex items-center gap-1 overflow-x-auto">
              <button type="button" data-sky-pan="-30" class="px-2 py-1 rounded text-xs font-mono bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-600 shrink-0" title="Pan 30° Left">◀</button>
              ${compassBtnsHtml}
              <button type="button" data-sky-pan="30" class="px-2 py-1 rounded text-xs font-mono bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-600 shrink-0" title="Pan 30° Right">▶</button>
              <span class="text-xs font-mono text-cyan-300 px-1.5 whitespace-nowrap shrink-0">${Math.round(centerAz)}° ${escapeHtml(headingCardinal)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" data-sky-action="toggle-constellations" class="px-2.5 py-1 rounded text-xs font-bold border transition-colors whitespace-nowrap ${
                showConstellations ? 'bg-blue-700/80 text-white border-blue-500' : 'bg-gray-800 hover:bg-gray-700 text-gray-400 border-gray-600'
              }" title="Show/Hide Constellation Lines &amp; Labels">✦ Constellations</button>
              <button type="button" data-sky-action="toggle-editor" class="px-2.5 py-1 rounded text-xs font-bold border transition-colors whitespace-nowrap ${
                editorOpen ? 'bg-amber-600 text-white border-amber-500' : 'bg-gray-800 hover:bg-gray-700 text-amber-300 border-gray-600'
              }">${editorOpen ? 'Done Horizon' : 'Edit Horizon'}</button>
            </div>
          </div>
        </div>

        ${editorDrawerHtml}

        <div class="w-full overflow-x-auto sm:overflow-hidden rounded-lg border ${editorOpen ? 'border-amber-500/70 cursor-crosshair' : 'border-gray-800'} bg-gray-950">
          <svg id="sky-panorama-svg" viewBox="0 0 ${SVG_W} ${SVG_H}" class="w-full min-w-[680px] sm:min-w-0 h-auto max-h-72 block select-none ${editorOpen ? 'touch-none' : 'touch-pan-x touch-pan-y'}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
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
        <div class="sm:hidden text-[10px] font-mono text-gray-500 text-center mt-1">Swipe &harr; or rotate phone to landscape for full view</div>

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
