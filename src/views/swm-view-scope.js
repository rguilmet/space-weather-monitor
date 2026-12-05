import { KPI_COLOR_MAP, SCOPE_CONFIG } from '../config/swm-config.js';
import { SWMViewUtils } from './swm-view-utils.js';

const MAX_MOON_ALTITUDE_INTERP = 60;

function _ensureInitialized() {
  const starContainer = document.getElementById('stars-horizon');
  const gridContainer = document.getElementById('horizon-grid');

  if (starContainer && !starContainer.hasChildNodes()) {
    for (let i = 0; i < 50; i++) {
      const star = document.createElement('div');
      star.className = 'star';
      const size = Math.random() * 2 + 0.5;
      star.style.width = `${size}px`;
      star.style.height = `${size}px`;
      star.style.left = `${Math.random() * 100}%`;
      star.style.top = `${Math.random() * 100}%`;
      star.style.opacity = String(Math.random() * 0.7 + 0.3);
      starContainer.appendChild(star);
    }
  }

  if (gridContainer && !gridContainer.hasChildNodes()) {
    const startLat = SCOPE_CONFIG.HORIZON_START_LAT;
    const endLat = SCOPE_CONFIG.HORIZON_END_LAT;
    const range = startLat - endLat;

    for (let lat = startLat; lat >= endLat; lat -= 5) {
      const isMajor = lat % 10 === 0;
      const pct = ((startLat - lat) / range) * 100;
      const line = document.createElement('div');
      line.className = isMajor ? 'grid-line' : 'grid-line minor';
      line.style.top = `${pct}%`;
      if (isMajor) {
        const label = document.createElement('div');
        label.className = 'grid-label';
        label.textContent = `${lat}°M`;
        label.style.color = 'rgba(255,255,255,0.6)';
        line.appendChild(label);
      }
      gridContainer.appendChild(line);
    }
  }
}

export const SWMViewScope = {
  render(data, userGeoLocation, geomagneticLat = null) {
    _ensureInitialized();

    const curtain = document.getElementById('ui-curtain');
    const moonVeil = document.getElementById('ui-moon-veil');
    const dayVeil = document.getElementById('ui-daylight-veil');
    const marker = document.getElementById('ui-you-marker');
    const headerEl = document.getElementById('north-scope-header');
    const uiViewLabel = document.getElementById('ui-view-label');
    if (!curtain) return;

    const kp = parseFloat(data.kpIndex) || 0;
    const celestial = data.celestial || {};
    const sunAlt = celestial.sunAltitude ?? -90;
    const moonIllum = celestial.moonIllumination ?? 0;
    const moonAlt = celestial.moonAltitude ?? -90;

    if (headerEl) {
      let statusText = 'DARK SKY';
      let statusColor = 'text-gray-400';
      if (sunAlt > 6) {
        statusText = 'DAYLIGHT';
        statusColor = 'text-yellow-400';
      } else if (sunAlt > -6) {
        statusText = 'TWILIGHT';
        statusColor = 'text-orange-300';
      }
      if ((statusText === 'DARK SKY' || statusText === 'TWILIGHT') && moonAlt > 0 && moonIllum > 0.5) {
        statusText = 'MOONLIGHT';
        statusColor = 'text-blue-200';
      }
      headerEl.textContent = statusText;
      headerEl.className = `scope-label top-label ${statusColor}`;
    }

    const startLat = SCOPE_CONFIG.HORIZON_START_LAT;
    const endLat = SCOPE_CONFIG.HORIZON_END_LAT;
    const range = startLat - endLat;
    const reachLat = data.auroraReachLat || 66.5;
    const heightPct = Math.max(0, Math.min(100, ((startLat - reachLat) / range) * 100));

    const kpInfo = SWMViewUtils.getKpInformation(kp);
    const baseColor = KPI_COLOR_MAP[kpInfo.colorConstantName || 'COLOR_UNDEFINED_MEDIUM_GRAY'] || 'rgb(34, 197, 94)';
    curtain.style.height = `${heightPct}%`;
    curtain.style.background = `linear-gradient(to bottom, ${baseColor}, rgba(0,0,0,0))`;
    let ovalLabel = curtain.querySelector('.oval-reach-label');
    if (!ovalLabel) {
      ovalLabel = document.createElement('div');
      ovalLabel.className = 'oval-reach-label';
      ovalLabel.style.cssText =
        'position:absolute; bottom:2px; left:4px; font-size:8px; font-family:monospace; color:rgba(255,255,255,0.75); pointer-events:none; text-shadow:0 1px 2px rgba(0,0,0,0.85);';
      curtain.appendChild(ovalLabel);
    }
    ovalLabel.textContent = `OVAL ${reachLat.toFixed(1)}°M`;

    let moonOpacity = 0;
    if (moonAlt > 0 && moonIllum > 0.05) {
      moonOpacity = moonIllum * 0.7 * Math.min(1, moonAlt / MAX_MOON_ALTITUDE_INTERP);
    }
    if (moonVeil) moonVeil.style.opacity = String(moonOpacity);

    const dayOpacity = sunAlt <= 0 ? 0 : sunAlt >= 6 ? 1 : sunAlt / 6;
    if (dayVeil) dayVeil.style.opacity = String(dayOpacity);

    let starVis = 1.0 - dayOpacity - moonOpacity * 0.8;
    starVis = Math.max(0, starVis);
    const starEl = document.getElementById('stars-horizon');
    if (starEl) starEl.style.opacity = String(starVis);

    if (userGeoLocation && Number.isFinite(userGeoLocation.latitude) && marker) {
      marker.style.display = 'flex';
      const hasMag = Number.isFinite(geomagneticLat);
      const plotLat = hasMag ? Math.abs(geomagneticLat) : Math.abs(userGeoLocation.latitude);
      const clampedLat = Math.max(endLat, Math.min(startLat, plotLat));
      marker.style.top = `${((startLat - clampedLat) / range) * 100}%`;
      if (hasMag) {
        marker.textContent = `YOU (${plotLat.toFixed(1)}°M)`;
        marker.title = `Geomagnetic Lat: ${geomagneticLat.toFixed(1)}° | Geographic Lat: ${userGeoLocation.latitude.toFixed(2)}°`;
      } else {
        marker.textContent = `YOU (${plotLat.toFixed(1)}°${userGeoLocation.latitude >= 0 ? 'N' : 'S'})`;
      }
    } else if (marker) {
      marker.style.display = 'none';
    }

    if (uiViewLabel) {
      const orient = userGeoLocation && userGeoLocation.latitude >= 0 ? 'NORTH' : 'SOUTH';
      uiViewLabel.textContent = `${orient} VIEW`;
      uiViewLabel.className = 'scope-label bottom-label';
    }
  },
};
