import { CME_CONFIG, KPI_COLOR_MAP } from '../config/swm-config.js';
import { escapeHtml, safeExternalUrl } from '../utils/sanitize.js';
import { SWMViewUtils } from './swm-view-utils.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function _getGeo() {
  return CME_CONFIG.CONSTANTS.RADAR_GEOMETRY;
}

function _rgbToRgba(rgb, alpha) {
  if (!rgb) return `rgba(156, 163, 184, ${alpha})`;
  if (rgb.startsWith('#')) {
    const r = parseInt(rgb.slice(1, 3), 16);
    const g = parseInt(rgb.slice(3, 5), 16);
    const b = parseInt(rgb.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return rgb.replace('rgb', 'rgba').replace(')', `, ${alpha})`);
}

function _generateStars(container, count) {
  container.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const star = document.createElement('div');
    star.className = 'star';
    const size = Math.random() * 2 + 0.5;
    star.style.width = `${size}px`;
    star.style.height = `${size}px`;
    star.style.left = `${Math.random() * 100}%`;
    star.style.top = `${Math.random() * 100}%`;
    star.style.opacity = String(Math.random() * 0.5 + 0.5);
    container.appendChild(star);
  }
}

function _raiseSunElements(svgId) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  const sunGlow = svg.querySelector('circle[filter*="sunGlow"]');
  const sunBody = svg.querySelector('circle[fill*="gradSun"]');
  if (sunGlow) svg.appendChild(sunGlow);
  if (sunBody) svg.appendChild(sunBody);
}

function _clearDynamicLayers() {
  document
    .querySelectorAll(
      '.wedge-path, .wedge-line, .cme-shell-path, .cme-uncertainty-band, .transit-arc, .transit-label, .transit-tether, .ghost-transit-arc, .ghost-transit-label'
    )
    .forEach((el) => el.remove());
}

function _clearShockwaves() {
  document.querySelectorAll('.shockwave-ring').forEach((el) => el.remove());
  for (const id of ['svg-ecliptic', 'svg-meridional']) {
    const svg = document.getElementById(id);
    if (svg) delete svg.dataset.shockwaveColor;
  }
}

export function computeCmeRadarState(record, nowDate = new Date()) {
  if (!record || !record.startTime) return null;
  const nowMs = nowDate.getTime();
  const startMs = new Date(record.startTime).getTime();
  const arrivalMs = record.arrivalTime ? new Date(record.arrivalTime).getTime() : NaN;
  const completionMs = record.completionTime
    ? new Date(record.completionTime).getTime()
    : Number.isFinite(arrivalMs)
      ? arrivalMs + 18 * 3600000
      : startMs + 96 * 3600000;

  const type = String(record.impactType || 'MISS').toUpperCase();
  const isHit = type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT');

  if (!Number.isFinite(arrivalMs) || !Number.isFinite(startMs)) {
    return {
      phase: 'PASSED',
      startMs,
      arrivalMs,
      completionMs,
      transitDurationMs: 0,
      transitProgress: 0,
      isHit,
      showShell: false,
      showShockwave: false,
      uncertaintyHalfFrac: 0.08,
      statusLabel: 'NO TRANSIT MODEL',
      badgeClass: 'text-slate-300 border-slate-700 bg-slate-900/70',
    };
  }

  const transitDurationMs = Math.max(3600000, arrivalMs - startMs);
  const transitProgress = (nowMs - startMs) / transitDurationMs;
  const uncertaintyHalfFrac = Math.min(0.18, (6 * 3600000) / transitDurationMs);

  let phase;
  let statusLabel;
  let badgeClass;

  if (nowMs < startMs) {
    phase = 'PRE_ERUPTION';
    const hPre = Math.max(1, Math.round((startMs - nowMs) / 3600000));
    statusLabel = `PRE-ERUPTION (T-${hPre}h)`;
    badgeClass = 'text-slate-300 border-slate-600 bg-slate-900/80';
  } else if (nowMs < arrivalMs) {
    phase = 'IN_TRANSIT';
    const hrsLeft = ((arrivalMs - nowMs) / 3600000).toFixed(1);
    statusLabel = `IN TRANSIT (T-${hrsLeft}h)`;
    badgeClass = isHit
      ? 'text-amber-300 border-amber-600/80 bg-amber-950/70'
      : 'text-cyan-300 border-cyan-700/80 bg-cyan-950/60';
  } else if (nowMs <= completionMs) {
    if (isHit) {
      phase = 'IMPACTING';
      statusLabel = 'IMPACTING NOW';
      badgeClass = 'text-red-300 border-red-500 bg-red-950/80';
    } else {
      phase = 'PASSING';
      statusLabel = 'PASSING 1 AU (MISS)';
      badgeClass = 'text-slate-300 border-slate-600 bg-slate-900/80';
    }
  } else {
    phase = 'PASSED';
    const agoHrs = (nowMs - completionMs) / 3600000;
    const agoTxt = agoHrs >= 48 ? `${Math.round(agoHrs / 24)}d AGO` : `${Math.round(agoHrs)}h AGO`;
    statusLabel = `PAST EVENT (${agoTxt})`;
    badgeClass = 'text-slate-400 border-slate-700 bg-slate-950/85';
  }

  const showShell =
    phase === 'IN_TRANSIT' ||
    phase === 'IMPACTING' ||
    phase === 'PASSING' ||
    (nowMs > completionMs && nowMs <= completionMs + 6 * 3600000);
  const showShockwave = phase === 'IMPACTING';

  return {
    phase,
    startMs,
    arrivalMs,
    completionMs,
    transitDurationMs,
    transitProgress,
    isHit,
    showShell,
    showShockwave,
    uncertaintyHalfFrac,
    statusLabel,
    badgeClass,
  };
}

function _annularArcD(cx, cy, rInner, rOuter, startRad, endRad) {
  const ox1 = cx + rOuter * Math.cos(startRad);
  const oy1 = cy + rOuter * Math.sin(startRad);
  const ox2 = cx + rOuter * Math.cos(endRad);
  const oy2 = cy + rOuter * Math.sin(endRad);
  const ix2 = cx + rInner * Math.cos(endRad);
  const iy2 = cy + rInner * Math.sin(endRad);
  const ix1 = cx + rInner * Math.cos(startRad);
  const iy1 = cy + rInner * Math.sin(startRad);
  return `M ${ox1.toFixed(1)} ${oy1.toFixed(1)} A ${rOuter.toFixed(1)} ${rOuter.toFixed(1)} 0 0 1 ${ox2.toFixed(1)} ${oy2.toFixed(1)} L ${ix2.toFixed(1)} ${iy2.toFixed(1)} A ${rInner.toFixed(1)} ${rInner.toFixed(1)} 0 0 0 ${ix1.toFixed(1)} ${iy1.toFixed(1)} Z`;
}

function _drawRadarGuides(svgId, isMeridional, bowShockX, windSpeed) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  svg.querySelectorAll('.radar-guides').forEach((el) => el.remove());

  const GEO = _getGeo();
  const sunX = GEO.SUN_X;
  const earthX = GEO.EARTH_X;
  const centerY = isMeridional ? GEO.MERIDIONAL_CENTER_Y : GEO.ECLIPTIC_CENTER_Y;
  const viewH = centerY * 2;
  const ref = isMeridional
    ? document.getElementById('magnetotail-meridional')
    : document.getElementById('magnetotail-ecliptic');

  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('class', 'radar-guides');

  // Parker spiral IMF lines in Ecliptic (top-down) plane scaling with solar wind speed
  if (!isMeridional) {
    const safeV = Math.max(250, Math.min(1200, parseFloat(windSpeed) || 400));
    const spiralTwist = (400 / safeV) * 0.78;
    const baseAngles = [-0.55, -0.18, 0.18, 0.55];
    for (const a0 of baseAngles) {
      const pts = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const r = 28 + frac * (earthX - sunX + 35);
        const theta = a0 + spiralTwist * frac;
        const px = sunX + r * Math.cos(theta);
        const py = centerY - r * Math.sin(theta);
        pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
      }
      const sp = document.createElementNS(SVG_NS, 'path');
      sp.setAttribute('class', 'parker-spiral');
      sp.setAttribute('d', pts.join(' '));
      sp.setAttribute('fill', 'none');
      sp.setAttribute('stroke', '#475569');
      sp.setAttribute('stroke-width', '0.9');
      sp.setAttribute('stroke-dasharray', '3,5');
      sp.setAttribute('opacity', '0.65');
      g.appendChild(sp);
    }
  }

  // Heliocentric radial distance ticks (0.25, 0.50, 0.75 AU)
  const sunSurface = sunX + (GEO.SUN_RADIUS_PX || 25);
  const span = earthX - sunSurface;
  for (const au of [0.25, 0.5, 0.75]) {
    const r = (GEO.SUN_RADIUS_PX || 25) + span * au;
    const arc = document.createElementNS(SVG_NS, 'path');
    const aSpan = isMeridional ? 0.35 : 0.65;
    const ax1 = sunX + r * Math.cos(-aSpan);
    const ay1 = centerY + r * Math.sin(-aSpan);
    const ax2 = sunX + r * Math.cos(aSpan);
    const ay2 = centerY + r * Math.sin(aSpan);
    arc.setAttribute('d', `M ${ax1.toFixed(1)} ${ay1.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${ax2.toFixed(1)} ${ay2.toFixed(1)}`);
    arc.setAttribute('fill', 'none');
    arc.setAttribute('stroke', '#334155');
    arc.setAttribute('stroke-width', '1');
    arc.setAttribute('stroke-dasharray', '2,4');
    arc.setAttribute('opacity', '0.85');
    g.appendChild(arc);

    if (!isMeridional) {
      const lbl = document.createElementNS(SVG_NS, 'text');
      lbl.setAttribute('x', (sunX + r).toFixed(1));
      lbl.setAttribute('y', String(centerY + 78));
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('fill', '#94a3b8');
      lbl.setAttribute('font-size', '10');
      lbl.setAttribute('font-family', 'monospace');
      lbl.textContent = `${au.toFixed(2)} AU`;
      g.appendChild(lbl);
    }
  }

  // L1 Lagrange Sentinel upstream of Earth's bow shock
  const l1X = Math.max(sunSurface + 40, bowShockX - 16);
  const diamond = document.createElementNS(SVG_NS, 'polygon');
  diamond.setAttribute('points', `${l1X},${centerY - 4} ${l1X + 4},${centerY} ${l1X},${centerY + 4} ${l1X - 4},${centerY}`);
  diamond.setAttribute('fill', '#22d3ee');
  diamond.setAttribute('opacity', '0.85');
  g.appendChild(diamond);

  if (!isMeridional) {
    const l1Lbl = document.createElementNS(SVG_NS, 'text');
    l1Lbl.setAttribute('x', String(l1X));
    l1Lbl.setAttribute('y', String(centerY - 9));
    l1Lbl.setAttribute('text-anchor', 'middle');
    l1Lbl.setAttribute('fill', '#22d3ee');
    l1Lbl.setAttribute('font-size', '9');
    l1Lbl.setAttribute('font-family', 'monospace');
    l1Lbl.setAttribute('font-weight', 'bold');
    l1Lbl.textContent = 'L1';
    g.appendChild(l1Lbl);
  }

  // Orthogonal limb orientation markers positioned inside centerY +/- 85 viewBox and clear of bullseye medallion
  const topAxis = document.createElementNS(SVG_NS, 'text');
  topAxis.setAttribute('x', '155');
  topAxis.setAttribute('y', String(centerY - 70));
  topAxis.setAttribute('text-anchor', 'start');
  topAxis.setAttribute('fill', '#94a3b8');
  topAxis.setAttribute('font-size', '10');
  topAxis.setAttribute('font-family', 'monospace');
  topAxis.textContent = isMeridional ? 'N (+LAT)' : 'SOLAR W (+LON)';
  g.appendChild(topAxis);

  const botAxis = document.createElementNS(SVG_NS, 'text');
  botAxis.setAttribute('x', '155');
  botAxis.setAttribute('y', String(centerY + 78));
  botAxis.setAttribute('text-anchor', 'start');
  botAxis.setAttribute('fill', '#94a3b8');
  botAxis.setAttribute('font-size', '10');
  botAxis.setAttribute('font-family', 'monospace');
  botAxis.textContent = isMeridional ? 'S (-LAT)' : 'SOLAR E (-LON)';
  g.appendChild(botAxis);

  svg.insertBefore(g, ref);
}

function _drawWedge(svgId, geo, isMeridional, colorStr, phase) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  svg.querySelectorAll('.wedge-path, .wedge-line').forEach((e) => e.remove());

  const GEO = _getGeo();
  const sunX = GEO.SUN_X;
  const centerY = isMeridional ? GEO.MERIDIONAL_CENTER_Y : GEO.ECLIPTIC_CENTER_Y;
  const radius = (GEO.MAX_DIST_PX || 900) - sunX;
  const angle = geo.halfAngle;
  const offsetDeg = isMeridional ? -geo.latitude : -geo.longitude;

  const startAngleRad = (offsetDeg - angle) * (Math.PI / 180);
  const endAngleRad = (offsetDeg + angle) * (Math.PI / 180);
  const centerAngleRad = offsetDeg * (Math.PI / 180);

  const x1 = sunX + radius * Math.cos(startAngleRad);
  const y1 = centerY + radius * Math.sin(startAngleRad);
  const x2 = sunX + radius * Math.cos(endAngleRad);
  const y2 = centerY + radius * Math.sin(endAngleRad);
  const xc = sunX + radius * Math.cos(centerAngleRad);
  const yc = centerY + radius * Math.sin(centerAngleRad);

  const ref = isMeridional
    ? document.getElementById('magnetotail-meridional')
    : document.getElementById('magnetotail-ecliptic');

  // Faint trajectory corridor instead of permanent floodlight
  const corridorAlpha = phase === 'PASSED' ? 0.04 : 0.09;
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', 'wedge-path');
  path.setAttribute('d', `M ${sunX} ${centerY} L ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2} Z`);
  path.setAttribute('fill', _rgbToRgba(colorStr, corridorAlpha));
  path.setAttribute('stroke', 'none');
  svg.insertBefore(path, ref);

  for (const [tx, ty, cls] of [
    [xc, yc, 'wedge-line center'],
    [x1, y1, 'wedge-line'],
    [x2, y2, 'wedge-line'],
  ]) {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', sunX);
    line.setAttribute('y1', centerY);
    line.setAttribute('x2', tx);
    line.setAttribute('y2', ty);
    line.setAttribute('class', cls);
    svg.insertBefore(line, ref);
  }
}

function _drawTransitShell(svgId, record, radarState, sunX, centerY, simTime, isMeridional, colorStr, totalVisualDistance, bowShockX) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  svg
    .querySelectorAll('.cme-shell-path, .cme-uncertainty-band, .transit-arc, .transit-label, .transit-tether')
    .forEach((e) => e.remove());

  if (!radarState || !radarState.showShell) return;

  const progress = radarState.transitProgress;
  if (progress < 0 || progress > 1.38) return;

  const SUN_RADIUS_PX = _getGeo().SUN_RADIUS_PX || 25;
  const frontR = Math.max(SUN_RADIUS_PX, SUN_RADIUS_PX + totalVisualDistance * progress);
  const backR = Math.max(SUN_RADIUS_PX, frontR - totalVisualDistance * 0.24);
  const fade = progress <= 1.05 ? 1.0 : Math.max(0.15, 1 - (progress - 1.05) / 0.33);

  const geo = record.geometry;
  const angle = geo.halfAngle;
  const offsetDeg = isMeridional ? -geo.latitude : -geo.longitude;
  const centerAngleRad = offsetDeg * (Math.PI / 180);
  const startAngleRad = (offsetDeg - angle) * (Math.PI / 180);
  const endAngleRad = (offsetDeg + angle) * (Math.PI / 180);

  const ref = isMeridional
    ? document.getElementById('magnetotail-meridional')
    : document.getElementById('magnetotail-ecliptic');

  // Soft +/-6h ENLIL uncertainty swath while in transit
  if (radarState.phase === 'IN_TRANSIT') {
    const uPx = totalVisualDistance * radarState.uncertaintyHalfFrac;
    const uInner = Math.max(SUN_RADIUS_PX, frontR - uPx);
    const uOuter = frontR + uPx;
    const band = document.createElementNS(SVG_NS, 'path');
    band.setAttribute('class', 'cme-uncertainty-band');
    band.setAttribute('d', _annularArcD(sunX, centerY, uInner, uOuter, startAngleRad, endAngleRad));
    band.setAttribute('fill', _rgbToRgba(colorStr, 0.14 * fade));
    band.setAttribute('stroke', 'none');
    svg.insertBefore(band, ref);
  }

  // Moving finite-thickness CME plasma shell
  if (frontR > backR + 1) {
    const shell = document.createElementNS(SVG_NS, 'path');
    shell.setAttribute('class', 'cme-shell-path');
    shell.setAttribute('d', _annularArcD(sunX, centerY, backR, frontR, startAngleRad, endAngleRad));
    shell.setAttribute('fill', _rgbToRgba(colorStr, 0.36 * fade));
    shell.setAttribute('stroke', _rgbToRgba(colorStr, 0.35 * fade));
    shell.setAttribute('stroke-width', '0.8');
    svg.insertBefore(shell, ref);
  }

  // Crisp leading shock front arc
  const x1 = sunX + frontR * Math.cos(startAngleRad);
  const y1 = centerY + frontR * Math.sin(startAngleRad);
  const x2 = sunX + frontR * Math.cos(endAngleRad);
  const y2 = centerY + frontR * Math.sin(endAngleRad);
  const frontArc = document.createElementNS(SVG_NS, 'path');
  frontArc.setAttribute('class', 'transit-arc');
  frontArc.setAttribute('d', `M ${x1} ${y1} A ${frontR} ${frontR} 0 0 1 ${x2} ${y2}`);
  frontArc.setAttribute('fill', 'none');
  frontArc.setAttribute('stroke', _rgbToRgba(colorStr, 0.95 * fade));
  frontArc.setAttribute('stroke-width', '2.4');
  frontArc.setAttribute('stroke-linecap', 'round');
  frontArc.style.filter = `drop-shadow(0 0 4px ${colorStr})`;
  svg.insertBefore(frontArc, ref);

  const dx = Math.cos(centerAngleRad);
  const dy = Math.sin(centerAngleRad);
  const noseX = sunX + frontR * dx;
  const isThreat = radarState.isHit;

  let lx;
  let ly;
  let anchor;

  if (isThreat) {
    ly = centerY;
    if (frontR < 85) {
      lx = noseX + 10;
      anchor = 'start';
    } else {
      lx = noseX - 10;
      anchor = 'end';
      if (bowShockX) lx = Math.min(lx, bowShockX - 16);
    }
  } else {
    const viewW = 800;
    let tMax = 9999;
    if (dx > 0.001) tMax = Math.min(tMax, (viewW - 40 - sunX) / dx);
    if (Math.abs(dy) > 0.001) {
      tMax = Math.min(tMax, 70 / Math.abs(dy));
    }
    const labelR = Math.max(sunX + 25, Math.min(frontR - 15, tMax));
    lx = sunX + labelR * dx;
    ly = centerY + labelR * dy;
    anchor = 'middle';
  }

  const hoursLeft = (radarState.arrivalMs - simTime.getTime()) / 36e5;
  const sign = hoursLeft >= 0 ? '-' : '+';

  const text = document.createElementNS(SVG_NS, 'text');
  text.setAttribute('x', lx);
  text.setAttribute('y', ly);
  text.setAttribute('class', 'transit-label');
  text.setAttribute('text-anchor', anchor);
  text.setAttribute('dominant-baseline', 'middle');
  text.setAttribute('fill', '#ffffff');
  text.setAttribute('font-size', '13');
  text.setAttribute('font-weight', '900');
  text.setAttribute('font-family', 'monospace');
  text.setAttribute('opacity', fade.toFixed(2));
  text.style.textShadow = '0px 0px 4px rgba(0,0,0,0.85)';
  text.textContent = `T${sign}${Math.abs(hoursLeft).toFixed(1)}`;
  svg.appendChild(text);
}

function _drawGhostThreats(svgId, masterList, selectedId, simTime, isMeridional, totalVisualDistance) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  svg.querySelectorAll('.ghost-transit-arc, .ghost-transit-label').forEach((e) => e.remove());
  if (!Array.isArray(masterList) || masterList.length === 0) return;

  const GEO = _getGeo();
  const sunX = GEO.SUN_X;
  const centerY = isMeridional ? GEO.MERIDIONAL_CENTER_Y : GEO.ECLIPTIC_CENTER_Y;
  const SUN_RADIUS_PX = GEO.SUN_RADIUS_PX || 25;
  const nowMs = simTime.getTime();
  const ref = isMeridional
    ? document.getElementById('magnetotail-meridional')
    : document.getElementById('magnetotail-ecliptic');

  for (const evt of masterList) {
    if (!evt || evt.activityID === selectedId || !evt.geometry || !evt.startTime || !evt.arrivalTime) continue;
    const type = String(evt.impactType || 'MISS').toUpperCase();
    // Show concurrent Earth-directed threats only so TEST mode never clutters with off-axis misses
    if (!(type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT'))) continue;

    const st = computeCmeRadarState(evt, simTime);
    if (!st || st.transitProgress < 0.02 || st.transitProgress > 1.08) continue;

    const r = Math.max(SUN_RADIUS_PX, SUN_RADIUS_PX + totalVisualDistance * st.transitProgress);
    const offsetDeg = isMeridional ? -evt.geometry.latitude : -evt.geometry.longitude;
    const half = Math.min(evt.geometry.halfAngle || 30, 50);
    const a1 = (offsetDeg - half) * (Math.PI / 180);
    const a2 = (offsetDeg + half) * (Math.PI / 180);
    const x1 = sunX + r * Math.cos(a1);
    const y1 = centerY + r * Math.sin(a1);
    const x2 = sunX + r * Math.cos(a2);
    const y2 = centerY + r * Math.sin(a2);

    const ghost = document.createElementNS(SVG_NS, 'path');
    ghost.setAttribute('class', 'ghost-transit-arc');
    ghost.setAttribute('d', `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`);
    ghost.setAttribute('fill', 'none');
    ghost.setAttribute('stroke', '#94a3b8');
    ghost.setAttribute('stroke-width', '1.4');
    ghost.setAttribute('stroke-dasharray', '4,4');
    ghost.setAttribute('opacity', '0.65');
    svg.insertBefore(ghost, ref);

    if (!isMeridional) {
      const hrs = ((st.arrivalMs - nowMs) / 3600000).toFixed(0);
      const lbl = document.createElementNS(SVG_NS, 'text');
      lbl.setAttribute('class', 'ghost-transit-label');
      lbl.setAttribute('x', (sunX + r).toFixed(1));
      lbl.setAttribute('y', String(centerY - 12));
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('fill', '#94a3b8');
      lbl.setAttribute('font-size', '9');
      lbl.setAttribute('font-family', 'monospace');
      lbl.textContent = `T${Number(hrs) >= 0 ? '-' : '+'}${Math.abs(Number(hrs))}h`;
      svg.appendChild(lbl);
    }
  }
}

function _updateShadows(geo) {
  const showShadow = Math.abs(geo.longitude) < geo.halfAngle && Math.abs(geo.latitude) < geo.halfAngle;
  const tailE = document.getElementById('magnetotail-ecliptic');
  const tailM = document.getElementById('magnetotail-meridional');
  if (tailE) tailE.style.opacity = showShadow ? '1' : '0';
  if (tailM) tailM.style.opacity = showShadow ? '1' : '0';
}

function _drawBowshock(id, distRe, earthX, centerY) {
  const pathEl = document.getElementById(id);
  if (!pathEl) return;
  const bowX = earthX - Math.max(5, distRe * 3.0);
  pathEl.setAttribute('d', `M ${earthX} ${centerY - 25} Q ${bowX} ${centerY} ${earthX} ${centerY + 25}`);
  pathEl.classList.toggle('breach', distRe < 6.6);
}

function _drawMagnetotail(id, earthX, centerY) {
  const pathEl = document.getElementById(id);
  if (!pathEl) return;
  const tailLen = 100;
  const spread = 12;
  pathEl.setAttribute(
    'd',
    `M ${earthX} ${centerY - spread} L ${earthX + tailLen} ${centerY - spread * 1.5} L ${earthX + tailLen} ${centerY + spread * 1.5} L ${earthX} ${centerY + spread} Z`
  );
}

function _drawShockwave(svgId, record, earthX, centerY) {
  const svg = document.getElementById(svgId);
  if (!svg) return;

  const type = record.impactType || '';
  let color = '#94a3b8';
  if (type === 'DIRECT') color = '#ef4444';
  else if (type === 'GLANCING') color = '#f97316';
  else if (type.includes('HIT')) color = '#facc15';

  // Preserve existing ring nodes when color matches so 2s SMIL animations run smoothly without 1 Hz reset
  const existing = svg.querySelectorAll('.shockwave-ring');
  if (existing.length === 3 && svg.dataset.shockwaveColor === color) {
    return;
  }

  existing.forEach((e) => e.remove());
  svg.dataset.shockwaveColor = color;

  const ref = svg.querySelector('.bowshock-path');
  for (let i = 0; i < 3; i++) {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', earthX);
    circle.setAttribute('cy', centerY);
    circle.setAttribute('r', '10');
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', color);
    circle.setAttribute('stroke-width', '2');
    circle.setAttribute('class', 'shockwave-ring');

    const animR = document.createElementNS(SVG_NS, 'animate');
    animR.setAttribute('attributeName', 'r');
    animR.setAttribute('from', '10');
    animR.setAttribute('to', '60');
    animR.setAttribute('dur', '2s');
    animR.setAttribute('begin', `${i * 0.5}s`);
    animR.setAttribute('repeatCount', 'indefinite');

    const animOp = document.createElementNS(SVG_NS, 'animate');
    animOp.setAttribute('attributeName', 'opacity');
    animOp.setAttribute('from', '1');
    animOp.setAttribute('to', '0');
    animOp.setAttribute('dur', '2s');
    animOp.setAttribute('begin', `${i * 0.5}s`);
    animOp.setAttribute('repeatCount', 'indefinite');

    circle.appendChild(animR);
    circle.appendChild(animOp);
    svg.insertBefore(circle, ref);
  }
}

function _getImpactVerdictStyle(impactType) {
  const type = String(impactType || 'MISS').toUpperCase();
  if (type.includes('DIRECT')) return { hex: '#ef4444', textClass: 'text-red-400 font-bold' };
  if (type.includes('GLANCING')) return { hex: '#f97316', textClass: 'text-orange-400 font-bold' };
  if (type.includes('HIT')) return { hex: '#facc15', textClass: 'text-yellow-300 font-bold' };
  return { hex: '#60a5fa', textClass: 'text-sky-300 font-semibold' };
}

function _renderRadarHud(record, radarState) {
  const hudEl = document.getElementById('cme-radar-hud');
  const geoEl = document.getElementById('cme-radar-geo');
  if (!record || !radarState) {
    if (hudEl) hudEl.innerHTML = '';
    if (geoEl) geoEl.innerHTML = '';
    return;
  }

  const speedTxt = Number.isFinite(record.speed) ? `${Math.round(record.speed)} km/s` : '-- km/s';
  const typeTxt = record.impactType || 'MISS';
  const verdict = _getImpactVerdictStyle(typeTxt);
  if (hudEl) {
    hudEl.innerHTML = `
      <span class="px-2 py-0.5 rounded border text-[9px] font-mono font-bold tracking-wider ${radarState.badgeClass}">${escapeHtml(radarState.statusLabel)}</span>
      <span class="text-[10px] font-mono text-gray-200">${escapeHtml(speedTxt)} &bull; <span class="${verdict.textClass}">${escapeHtml(typeTxt)}</span></span>
    `;
  }

  if (geoEl) {
    const geo = record.geometry;
    geoEl.innerHTML = geo
      ? `<span class="text-gray-200">Lon ${escapeHtml(Math.round(geo.longitude))}° &bull; Lat ${escapeHtml(Math.round(geo.latitude))}°</span><span class="text-gray-300">Half-Angle ±${escapeHtml(Math.round(geo.halfAngle))}°</span>`
      : '<span class="text-gray-400">No Cone Geometry</span>';
  }
}

function _renderTargetBullseye(record, radarState, _colorStr) {
  const box = document.getElementById('cme-target-bullseye');
  if (!box) return;
  if (!record || !record.geometry) {
    box.innerHTML = '';
    return;
  }

  const geo = record.geometry;
  const verdict = _getImpactVerdictStyle(record.impactType);
  const scale = 56 / 60;
  // View looking from Sun toward Earth: +Lon (west limb) -> right, +Lat (north) -> up
  const cx = Math.max(-56, Math.min(56, (Number(geo.longitude) || 0) * scale));
  const cy = Math.max(-56, Math.min(56, -(Number(geo.latitude) || 0) * scale));
  const r = Math.max(5, Math.min(56, (Number(geo.halfAngle) || 20) * scale));
  const fillAlpha = radarState?.phase === 'IMPACTING' ? 0.36 : radarState?.phase === 'PASSED' ? 0.14 : 0.26;
  const vectorDash = radarState?.isHit ? '' : 'stroke-dasharray="2.5,2.5"';
  const vectorOp = radarState?.isHit ? '0.85' : '0.65';

  box.innerHTML = `
    <div class="cme-bullseye-medallion relative w-[116px] h-[116px] rounded-full bg-[#090d16] border border-slate-600/85 shadow-2xl ring-2 ring-[#0d1117] flex items-center justify-center" title="Sun → Earth Hit Cone">
      <span class="sr-only">Sun → Earth Hit Cone</span>
      <svg width="110" height="110" viewBox="-74 -74 148 148" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="cmeBullseyeClip"><circle cx="0" cy="0" r="56" /></clipPath>
        </defs>
        <circle cx="0" cy="0" r="56" fill="#090d16" stroke="#475569" stroke-width="1.1" />
        <circle cx="0" cy="0" r="28" fill="none" stroke="#3b4d68" stroke-width="0.9" stroke-dasharray="2,2" />
        <circle cx="0" cy="0" r="9.3" fill="none" stroke="#1e3a5f" stroke-width="0.8" />
        <line x1="-56" y1="0" x2="56" y2="0" stroke="#3b4d68" stroke-width="0.9" />
        <line x1="0" y1="-56" x2="0" y2="56" stroke="#3b4d68" stroke-width="0.9" />
        <text x="0" y="-61" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="bold" font-family="monospace">N</text>
        <text x="0" y="69" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="bold" font-family="monospace">S</text>
        <text x="-64" y="3.5" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="bold" font-family="monospace">E</text>
        <text x="64" y="3.5" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="bold" font-family="monospace">W</text>
        <text x="20" y="-21" text-anchor="middle" fill="#94a3b8" font-size="7.5" font-family="monospace">30°</text>
        <text x="39" y="-42" text-anchor="middle" fill="#94a3b8" font-size="7.5" font-family="monospace">60°</text>
        <g clip-path="url(#cmeBullseyeClip)">
          <line class="bullseye-vector" x1="0" y1="0" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${verdict.hex}" stroke-width="1.2" ${vectorDash} opacity="${vectorOp}" />
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${_rgbToRgba(verdict.hex, fillAlpha)}" stroke="${verdict.hex}" stroke-width="1.6" />
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="1.8" fill="${verdict.hex}" />
        </g>
        <circle cx="0" cy="0" r="3.6" fill="#3b82f6" stroke="#93c5fd" stroke-width="1.1" />
      </svg>
      <span class="pointer-events-none absolute -bottom-1.5 px-1.5 py-0 rounded bg-[#090d16] border border-slate-700 text-[7px] font-mono text-slate-300 uppercase tracking-wider leading-tight">Hit Cone</span>
    </div>
  `;
}

function _renderIntelCard(record) {
  const container = document.getElementById('cme-intel-panel');
  if (!container) return;

  if (!record) {
    container.innerHTML =
      '<div class="text-xs text-gray-400 italic text-center py-2 h-full flex items-center justify-center">No Target Selected</div>';
    return;
  }

  const id = escapeHtml(record.activityID || 'UNKNOWN_ID');
  const safeLink = safeExternalUrl(record.link);
  const source = escapeHtml(record.sourceLocation || 'Unknown Source');
  const note = escapeHtml(record.note || 'No analyst notes available.');

  container.innerHTML = `
    <div class="flex justify-between items-center border-b border-gray-800 pb-1.5 mb-1">
      <div class="flex items-center gap-3">
        <a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" class="px-2 py-1 bg-blue-900/30 border border-blue-800 text-blue-400 text-xs font-mono rounded hover:bg-blue-800 hover:text-white transition-colors flex items-center gap-1" title="Open NASA DONKI Data">
          ${id} <span class="opacity-50">↗</span>
        </a>
        <span class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">SOURCE: <span class="text-gray-300 font-mono">${source}</span></span>
      </div>
      <div class="text-[9px] text-gray-400 font-mono uppercase tracking-widest">ANALYST LOG</div>
    </div>
    <div class="text-[10px] font-mono text-gray-300 leading-snug overflow-y-auto max-h-[46px] p-2 bg-black/20 rounded border border-white/5 shadow-inner">
      ${note}
    </div>
  `;
}

export const CMEView = (() => {
  let isInitialized = false;

  function setup() {
    if (isInitialized) return;
    const eclipticStars = document.getElementById('stars-ecliptic');
    const meridionalStars = document.getElementById('stars-meridional');
    if (eclipticStars) _generateStars(eclipticStars, 30);
    if (meridionalStars) _generateStars(meridionalStars, 20);
    isInitialized = true;
  }

  function render(state, physicsData) {
    if (!isInitialized) setup();
    const record = state.currentRecord;
    const GEO = _getGeo();
    const distRe = physicsData && physicsData.magnetopauseDist ? physicsData.magnetopauseDist : 10;
    const windSpeed = physicsData && physicsData.windSpeed ? physicsData.windSpeed : 400;
    const bowShockX = GEO.EARTH_X - Math.max(5, distRe * 3.0);
    const visualSunSurfaceX = GEO.SUN_X + (GEO.SUN_RADIUS_PX || 25);
    const totalVisualDistance = bowShockX - visualSunSurfaceX;

    _drawRadarGuides('svg-ecliptic', false, bowShockX, windSpeed);
    _drawRadarGuides('svg-meridional', true, bowShockX, windSpeed);

    if (!record) {
      _clearDynamicLayers();
      _renderRadarHud(null, null);
      _renderTargetBullseye(null, null, '#9ca3af');
      _drawBowshock('bowshock-ecliptic', distRe, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
      _drawBowshock('bowshock-meridional', distRe, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
      _clearShockwaves();
      _raiseSunElements('svg-ecliptic');
      _raiseSunElements('svg-meridional');
      _renderIntelCard(null);
      return;
    }

    _renderIntelCard(record);

    const simTime = state.overrideTime || new Date();
    const radarState = computeCmeRadarState(record, simTime);
    const kpVal = record.forecast ? record.forecast.kpMax || record.forecast.kpMin || 0 : 0;
    const kpInfo = SWMViewUtils.getKpInformation(kpVal);
    const colorStr = KPI_COLOR_MAP[kpInfo.colorConstantName] || '#9ca3af';

    _renderRadarHud(record, radarState);
    _renderTargetBullseye(record, radarState, colorStr);

    if (record.geometry) {
      _drawWedge('svg-ecliptic', record.geometry, false, colorStr, radarState?.phase);
      _drawWedge('svg-meridional', record.geometry, true, colorStr, radarState?.phase);
      _updateShadows(record.geometry);
      _drawTransitShell('svg-ecliptic', record, radarState, GEO.SUN_X, GEO.ECLIPTIC_CENTER_Y, simTime, false, colorStr, totalVisualDistance, bowShockX);
      _drawTransitShell('svg-meridional', record, radarState, GEO.SUN_X, GEO.MERIDIONAL_CENTER_Y, simTime, true, colorStr, totalVisualDistance, bowShockX);
    } else {
      _clearDynamicLayers();
    }

    _drawGhostThreats('svg-ecliptic', state.unifiedMasterList, record.activityID, simTime, false, totalVisualDistance);
    _drawGhostThreats('svg-meridional', state.unifiedMasterList, record.activityID, simTime, true, totalVisualDistance);

    _drawBowshock('bowshock-ecliptic', distRe, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
    _drawBowshock('bowshock-meridional', distRe, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
    _drawMagnetotail('magnetotail-ecliptic', GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
    _drawMagnetotail('magnetotail-meridional', GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);

    if (radarState && radarState.showShockwave) {
      _drawShockwave('svg-ecliptic', record, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
      _drawShockwave('svg-meridional', record, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
    } else {
      _clearShockwaves();
    }

    _raiseSunElements('svg-ecliptic');
    _raiseSunElements('svg-meridional');
  }

  return { setup, render };
})();
