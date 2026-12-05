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

function _clearWedges() {
  document.querySelectorAll('.wedge-path, .wedge-line, .transit-arc, .transit-label, .transit-tether').forEach((el) => el.remove());
}

function _clearShockwaves() {
  document.querySelectorAll('.shockwave-ring').forEach((el) => el.remove());
  for (const id of ['svg-ecliptic', 'svg-meridional']) {
    const svg = document.getElementById(id);
    if (svg) delete svg.dataset.shockwaveColor;
  }
}

function _drawWedge(svgId, geo, isMeridional, colorStr) {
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

  const ref = isMeridional ? document.getElementById('magnetotail-meridional') : document.getElementById('magnetotail-ecliptic');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', 'wedge-path');
  path.setAttribute('d', `M ${sunX} ${centerY} L ${x1} ${y1} A ${radius} ${radius} 0 0 1 ${x2} ${y2} Z`);
  path.setAttribute('fill', _rgbToRgba(colorStr, 0.35));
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

function _drawTransitArc(svgId, record, sunX, centerY, simTime, isMeridional, colorStr, targetImpactTime, totalVisualDistance, bowShockX) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  svg.querySelectorAll('.transit-arc, .transit-label, .transit-tether').forEach((e) => e.remove());

  if (!record.startTime || !record.arrivalTime) return;
  const start = new Date(record.startTime).getTime();
  const arr = new Date(record.arrivalTime).getTime();
  const now = simTime.getTime();
  if (now < start) return;

  const progress = (now - start) / (arr - start);
  if (progress > 1.2) return;

  const SUN_RADIUS_PX = _getGeo().SUN_RADIUS_PX || 25;
  const currentRadius = Math.max(SUN_RADIUS_PX, SUN_RADIUS_PX + totalVisualDistance * progress);
  const geo = record.geometry;
  const angle = geo.halfAngle;
  const offsetDeg = isMeridional ? -geo.latitude : -geo.longitude;
  const centerAngleRad = offsetDeg * (Math.PI / 180);
  const startAngleRad = (offsetDeg - angle) * (Math.PI / 180);
  const endAngleRad = (offsetDeg + angle) * (Math.PI / 180);

  const x1 = sunX + currentRadius * Math.cos(startAngleRad);
  const y1 = centerY + currentRadius * Math.sin(startAngleRad);
  const x2 = sunX + currentRadius * Math.cos(endAngleRad);
  const y2 = centerY + currentRadius * Math.sin(endAngleRad);

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', 'transit-arc');
  path.setAttribute('d', `M ${x1} ${y1} A ${currentRadius} ${currentRadius} 0 0 1 ${x2} ${y2}`);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', _rgbToRgba(colorStr, 0.9));
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  path.style.filter = `drop-shadow(0 0 4px ${colorStr})`;

  const ref = isMeridional ? document.getElementById('magnetotail-meridional') : document.getElementById('magnetotail-ecliptic');
  svg.insertBefore(path, ref);

  const dx = Math.cos(centerAngleRad);
  const dy = Math.sin(centerAngleRad);
  const noseX = sunX + currentRadius * dx;
  const type = record.impactType || 'MISS';
  const isThreat = type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT');

  let lx;
  let ly;
  let anchor;

  if (isThreat) {
    ly = centerY;
    if (currentRadius < 80) {
      lx = noseX + 10;
      anchor = 'start';
    } else {
      lx = noseX - 10;
      anchor = 'end';
      if (bowShockX) lx = Math.min(lx, bowShockX - 15);
    }
  } else {
    const viewW = 800;
    const viewH = centerY * 2;
    let tMax = 9999;
    if (dx > 0.001) tMax = Math.min(tMax, (viewW - 40 - sunX) / dx);
    if (Math.abs(dy) > 0.001) {
      tMax = dy > 0 ? Math.min(tMax, (viewH - 15 - centerY) / dy) : Math.min(tMax, (15 - centerY) / dy);
    }
    const labelR = Math.max(sunX + 25, Math.min(currentRadius - 15, tMax));
    lx = sunX + labelR * dx;
    ly = centerY + labelR * dy;
    anchor = 'middle';
  }

  const impactTime = targetImpactTime ? new Date(targetImpactTime).getTime() : arr;
  const hoursLeft = (impactTime - now) / 36e5;
  const sign = hoursLeft >= 0 ? '-' : '+';

  const text = document.createElementNS(SVG_NS, 'text');
  text.setAttribute('x', lx);
  text.setAttribute('y', ly);
  text.setAttribute('class', 'transit-label');
  text.setAttribute('text-anchor', anchor);
  text.setAttribute('dominant-baseline', 'middle');
  text.setAttribute('fill', '#ffffff');
  text.setAttribute('font-size', '14');
  text.setAttribute('font-weight', '900');
  text.setAttribute('font-family', 'monospace');
  text.style.textShadow = '0px 0px 4px rgba(0,0,0,0.8)';
  text.textContent = `T${sign}${Math.abs(hoursLeft).toFixed(1)}`;
  svg.appendChild(text);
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
    <div class="flex justify-between items-center border-b border-gray-800 pb-2 mb-1">
      <div class="flex items-center gap-3">
        <a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" class="px-2 py-1 bg-blue-900/30 border border-blue-800 text-blue-400 text-xs font-mono rounded hover:bg-blue-800 hover:text-white transition-colors flex items-center gap-1" title="Open NASA DONKI Data">
          ${id} <span class="opacity-50">↗</span>
        </a>
        <span class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">SOURCE: <span class="text-gray-300 font-mono">${source}</span></span>
      </div>
      <div class="text-[9px] text-gray-400 font-mono uppercase tracking-widest">ANALYST LOG</div>
    </div>
    <div class="text-[10px] font-mono text-gray-300 leading-snug overflow-y-auto max-h-[60px] p-2 bg-black/20 rounded border border-white/5 shadow-inner">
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
    const bowShockX = GEO.EARTH_X - Math.max(5, distRe * 3.0);
    const visualSunSurfaceX = GEO.SUN_X + (GEO.SUN_RADIUS_PX || 25);
    const totalVisualDistance = bowShockX - visualSunSurfaceX;

    if (!record) {
      _clearWedges();
      _drawBowshock('bowshock-ecliptic', distRe, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
      _drawBowshock('bowshock-meridional', distRe, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
      _clearShockwaves();
      _raiseSunElements('svg-ecliptic');
      _raiseSunElements('svg-meridional');
      _renderIntelCard(null);
      return;
    }

    _renderIntelCard(record);

    const kpVal = record.forecast ? record.forecast.kpMax || record.forecast.kpMin || 0 : 0;
    const kpInfo = SWMViewUtils.getKpInformation(kpVal);
    const colorStr = KPI_COLOR_MAP[kpInfo.colorConstantName] || '#9ca3af';

    let transitProgress = 0;
    if (record.startTime && record.arrivalTime) {
      const start = new Date(record.startTime).getTime();
      const arr = new Date(record.arrivalTime).getTime();
      const now = (state.overrideTime || new Date()).getTime();
      transitProgress = (now - start) / (arr - start);
    }

    if (record.geometry) {
      _drawWedge('svg-ecliptic', record.geometry, false, colorStr);
      _drawWedge('svg-meridional', record.geometry, true, colorStr);
      _updateShadows(record.geometry);
      const simTime = state.overrideTime || new Date();
      _drawTransitArc('svg-ecliptic', record, GEO.SUN_X, GEO.ECLIPTIC_CENTER_Y, simTime, false, colorStr, record.arrivalTime, totalVisualDistance, bowShockX);
      _drawTransitArc('svg-meridional', record, GEO.SUN_X, GEO.MERIDIONAL_CENTER_Y, simTime, true, colorStr, record.arrivalTime, totalVisualDistance, bowShockX);
    } else {
      _clearWedges();
    }

    _drawBowshock('bowshock-ecliptic', distRe, GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
    _drawBowshock('bowshock-meridional', distRe, GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);
    _drawMagnetotail('magnetotail-ecliptic', GEO.EARTH_X, GEO.ECLIPTIC_CENTER_Y);
    _drawMagnetotail('magnetotail-meridional', GEO.EARTH_X, GEO.MERIDIONAL_CENTER_Y);

    const type = record.impactType || 'MISS';
    const isHit = type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT');
    if (isHit && transitProgress >= 1.0) {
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
