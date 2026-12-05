import './styles/main.css';
import {
  API_ENDPOINTS,
  APP_BUILD_DT,
  APP_VERSION,
  CONFIG,
  SECRETS,
  USER_DEFAULTS,
  WEATHER_CONFIG,
} from './config/swm-config.js';
import { createCardRegistry } from './core/card-registry.js';
import { createAppStore } from './core/store.js';
import { SWMDiagnostics } from './diagnostics/swm-diagnostics.js';
import { CMEModel } from './models/cme-model.js';
import { SWMModel, calculateGeomagneticLatitude } from './models/swm-model.js';
import { computeSkyWatchEvents } from './models/swm-model-astro-events.js';
import { SWMAuroraModel } from './models/swm-model-aurora.js';
import { SWMSolarModel } from './models/swm-model-solar.js';
import { SWMWeatherModel } from './models/swm-model-weather.js';
import { safeStorage } from './utils/storage.js';
import { CMEView } from './views/cme-view.js';
import { SWMViewAstro } from './views/swm-view-astro.js';
import { SWMViewAstroEvents } from './views/swm-view-astro-events.js';
import { SWMViewAurora } from './views/swm-view-aurora.js';
import { SWMViewChrome } from './views/swm-view-chrome.js';
import { SWMViewScope } from './views/swm-view-scope.js';
import { SWMViewTelemetry } from './views/swm-view-telemetry.js';
import { SWMViewWeather } from './views/swm-view-weather.js';

console.log(`[INIT] Space Weather Monitor ${APP_VERSION} (${APP_BUILD_DT})`);

const store = createAppStore();
const cardRegistry = createCardRegistry(safeStorage);

let fetchIntervals = [];
let heartbeatTimer = null;
let lastRenderMinute = -1;

function clearFetchIntervals() {
  for (const id of fetchIntervals) clearInterval(id);
  fetchIntervals = [];
}

function hydrateKeys() {
  const storedNasa = safeStorage.get('nasa_api_key');
  const key = storedNasa || 'DEMO_KEY';
  SECRETS.NASA_API_KEY = key;
  store.state.nasaApiKey = key;
}

function hydrateLocation() {
  const parsedLat = parseFloat(safeStorage.get('userLat'));
  const parsedLon = parseFloat(safeStorage.get('userLon'));
  const lat = Number.isFinite(parsedLat) ? parsedLat : USER_DEFAULTS.LAT;
  const lon = Number.isFinite(parsedLon) ? parsedLon : USER_DEFAULTS.LON;
  const name = safeStorage.get('userLocationName') || USER_DEFAULTS.ADDRESS;

  store.state.location = { latitude: lat, longitude: lon, name };
  store.state.geomagneticLat = SWMModel.updateLocationData(lat, lon);

  const latInput = document.getElementById('user-latitude-input');
  const lonInput = document.getElementById('user-longitude-input');
  const nameInput = document.getElementById('user-location-name');
  const mlatDisplay = document.getElementById('mlat-display');

  if (latInput) latInput.value = String(lat);
  if (lonInput) lonInput.value = String(lon);
  if (nameInput) nameInput.value = name;
  if (mlatDisplay) mlatDisplay.textContent = `Mag. Lat: ${store.state.geomagneticLat.toFixed(1)}°`;
}

function getEffectiveNow() {
  const realNow = new Date();
  return store.state.mode === 'LIVE' ? realNow : new Date(realNow.getTime() + store.state.offsetMs);
}

function tick(forceFull = false) {
  const now = getEffectiveNow();
  const isSim = store.state.mode === 'SIM';
  store.state.isSimulationMode = isSim;

  if (isSim) {
    CMEModel.refreshSimulation(now, true);
    const cmeState = CMEModel.getState();
    const simUpdated = SWMModel.updateSimulatedData(now, cmeState.currentRecord);
    if (simUpdated) store.markDirty('telemetry', 'cme', 'scope', 'astro');
  }

  const currentMinute = Math.floor(now.getTime() / 60000);
  if (currentMinute !== lastRenderMinute) {
    lastRenderMinute = currentMinute;
    store.markDirty('astro', 'scope', 'telemetry');
  }

  const cmeState = CMEModel.getState();
  cmeState.overrideTime = now;

  // Lightweight 1 Hz updates (no full-DOM card teardown)
  SWMViewChrome.updateClock(now, store.state.timezone);
  SWMViewTelemetry.updateCmeCountdownOnly(cmeState.currentRecord, now);

  if (!forceFull && !store.hasAnyDirty()) {
    return;
  }

  const celestialData = SWMModel.updateCelestial(now, store.state.location);
  const viewData = SWMModel.reconcileState(isSim);
  viewData.celestial = celestialData;

  const fallback = viewData.latestValid || {};
  const tz = store.state.timezone;

  if (forceFull || store.consumeDirty('telemetry')) {
    SWMViewTelemetry.renderTacticalHUD(viewData, cmeState.currentRecord, store.state.geomagneticLat, isSim, tz, now);
    SWMViewTelemetry.renderKpCard(viewData.kpIndex, viewData.kpAllData, isSim ? 'test' : 'live', now, viewData.tacticalPeak, {
      userLocation: store.state.location,
      timezone: tz,
      isSimulationMode: isSim,
    });
    SWMViewTelemetry.renderBzCard(viewData.bz, viewData.bzHistory, isSim ? 'test' : 'live', now, viewData.bzTrendText, fallback.bz, isSim);
    SWMViewTelemetry.renderBtCard(viewData.bt, viewData.btHistory, isSim ? 'test' : 'live', now, viewData.btTrendText, fallback.bt, isSim);
    SWMViewTelemetry.renderDensityCard(viewData.windDensity, viewData.densityHistory, isSim ? 'test' : 'live', now, viewData.densityTrendText, fallback.density, isSim);
    SWMViewTelemetry.renderSpeedCard(viewData.windSpeed, viewData.speedHistory, isSim ? 'test' : 'live', now, viewData.speedTrendText, fallback.speed, isSim);
    SWMViewTelemetry.renderTempCard(viewData.windTemp, viewData.tempHistory, isSim ? 'test' : 'live', now, viewData.tempTrendText, fallback.temp, isSim);
    SWMViewTelemetry.renderArrivalCard(
      viewData.predictedArrivalTime,
      viewData.transitDelayHistory,
      isSim ? 'test' : 'live',
      now,
      viewData.arrivalTrendText,
      viewData.propagationDelay,
      { timezone: tz, isSimulationMode: isSim }
    );
  }

  if (forceFull || store.consumeDirty('solar')) {
    SWMViewTelemetry.renderSolarCard(SWMSolarModel.getState(), isSim);
  }
  if (forceFull || store.consumeDirty('aurora')) {
    SWMViewAurora.renderAuroraPowerCard(SWMAuroraModel.getState(), {
      userLocation: store.state.location,
      isSimulationMode: isSim,
      timezone: tz,
    });
  }
  if (forceFull || store.consumeDirty('astro')) {
    SWMViewAstro.renderSunCard(viewData, isSim ? 'test' : 'live', now, {
      isSimulationMode: isSim,
      timezone: tz,
      userLocation: store.state.location,
    });
    SWMViewAstro.renderMoonCard(viewData, isSim ? 'test' : 'live', now, {
      isSimulationMode: isSim,
      timezone: tz,
      userLocation: store.state.location,
    });
    const skyEvents = computeSkyWatchEvents(now, store.state.location);
    SWMViewAstroEvents.renderSkyWatchCard(skyEvents, { isSimulationMode: isSim, timezone: tz });
  }
  if (forceFull || store.consumeDirty('scope')) {
    SWMViewScope.render(viewData, store.state.location, store.state.geomagneticLat);
  }
  if (forceFull || store.consumeDirty('cme')) {
    CMEView.render(cmeState, viewData);
  }
  if (forceFull || store.consumeDirty('weather')) {
    SWMViewWeather.renderWeatherCard(SWMWeatherModel.getState(), { isSimulationMode: isSim, timezone: tz });
  }
  if (forceFull || store.consumeDirty('chrome')) {
    SWMViewChrome.updateNavigationUI(cmeState);
  }
}

function startFetchers() {
  clearFetchIntervals();

  const runKp = () =>
    SWMModel.updateKpStream().then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-kp');
        store.markDirty('telemetry', 'scope');
        tick(true);
      }
    });

  const runWind = () =>
    SWMModel.updateSolarWindStream().then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-wind');
        store.markDirty('telemetry', 'cme');
        tick(true);
      }
    });

  const runCme = () =>
    CMEModel.updateData(store.state.nasaApiKey).then(() => {
      SWMViewChrome.updateFooterTimestamp('ts-cme-raw');
      store.markDirty('telemetry', 'cme', 'chrome');
      tick(true);
    });

  const runSolar = () => {
    if (store.state.mode === 'SIM') return Promise.resolve();
    return SWMSolarModel.updateSolarData().then(() => {
      SWMViewChrome.updateFooterTimestamp('ts-solar');
      store.markDirty('solar');
      tick(true);
    });
  };

  const runWeather = () =>
    SWMWeatherModel.updateData(store.state.location).then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-weather');
        store.markDirty('weather');
        tick(true);
      }
    });

  const runHpi = () =>
    SWMAuroraModel.updateHpi().then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-aurora');
        store.markDirty('aurora');
        tick(true);
      }
    });

  const runOvation = () =>
    SWMAuroraModel.updateOvation(store.state.location).then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-aurora');
        store.markDirty('aurora');
        tick(true);
      }
    });

  runKp();
  runWind();
  runCme();
  runSolar();
  runWeather();
  runHpi();
  runOvation();

  fetchIntervals.push(setInterval(runWind, CONFIG.REFRESH_RATES.SOLAR_WIND));
  fetchIntervals.push(setInterval(runKp, CONFIG.REFRESH_RATES.KP_INDEX));
  fetchIntervals.push(setInterval(runCme, CONFIG.REFRESH_RATES.CME_DATA));
  fetchIntervals.push(setInterval(runSolar, CONFIG.REFRESH_RATES.SOLAR_CYCLE));
  fetchIntervals.push(setInterval(runWeather, CONFIG.REFRESH_RATES.LOCAL_WEATHER));
  fetchIntervals.push(setInterval(runHpi, CONFIG.REFRESH_RATES.HPI));
  fetchIntervals.push(setInterval(runOvation, CONFIG.REFRESH_RATES.OVATION));
}

function adjustSimTime(hoursDelta) {
  store.state.mode = 'SIM';
  store.state.isSimulationMode = true;
  if (hoursDelta === 0) store.state.offsetMs = 0;
  else store.state.offsetMs += hoursDelta * 3600000;
  SWMViewChrome.updateHeaderUI(true);
  SWMViewChrome.updateOffsetDisplay(store.state.offsetMs);
  store.markDirty('all');
  tick(true);
}

function syncSimTime(isoTimeString, offsetHours = 0) {
  if (!isoTimeString) return;
  const targetTime = new Date(isoTimeString);
  if (isNaN(targetTime.getTime())) return;
  targetTime.setHours(targetTime.getHours() + offsetHours);
  store.state.offsetMs = targetTime.getTime() - Date.now();
}

function toggleSimulationMode() {
  if (store.state.mode === 'LIVE') {
    store.state.mode = 'SIM';
    store.state.isSimulationMode = true;
    const cmeState = CMEModel.getState();
    if (cmeState.scenarioStartTime) {
      syncSimTime(cmeState.scenarioStartTime, 0);
    } else {
      store.state.offsetMs = 0;
    }
    SWMViewChrome.updateOffsetDisplay(store.state.offsetMs);
  } else {
    store.state.mode = 'LIVE';
    store.state.isSimulationMode = false;
    store.state.offsetMs = 0;
    CMEModel.refreshSimulation(new Date(), false);
  }
  SWMViewChrome.updateHeaderUI(store.state.isSimulationMode);
  store.markDirty('all');
  tick(true);
}

function toggleTimezone(tz) {
  store.state.timezone = tz;
  safeStorage.set('auroraAppTimezone', tz);
  SWMViewChrome.updateTimezoneUI(tz);
  SWMViewChrome.renderVersion(tz);
  SWMViewChrome.renderManifest(tz);
  store.markDirty('all');
  tick(true);
}

function updateLocation() {
  const latInput = document.getElementById('user-latitude-input');
  const lonInput = document.getElementById('user-longitude-input');
  const nameInput = document.getElementById('user-location-name');
  if (!latInput || !lonInput) return;

  const lat = parseFloat(latInput.value);
  const lon = parseFloat(lonInput.value);
  const name = nameInput ? nameInput.value.trim() : '';

  if (Number.isFinite(lat) && lat >= -90 && lat <= 90) {
    store.state.location.latitude = lat;
    safeStorage.set('userLat', lat);
  } else {
    latInput.value = String(store.state.location.latitude);
  }

  if (Number.isFinite(lon) && lon >= -180 && lon <= 180) {
    store.state.location.longitude = lon;
    safeStorage.set('userLon', lon);
  } else {
    lonInput.value = String(store.state.location.longitude);
  }

  if (name) {
    store.state.location.name = name;
    safeStorage.set('userLocationName', name);
  }

  store.state.geomagneticLat = calculateGeomagneticLatitude(store.state.location.latitude, store.state.location.longitude);
  const mlatDisplay = document.getElementById('mlat-display');
  if (mlatDisplay) mlatDisplay.textContent = `Mag. Lat: ${store.state.geomagneticLat.toFixed(1)}°`;
  SWMAuroraModel.recomputeLocation(store.state.location);

  SWMWeatherModel.updateData(store.state.location).then(() => {
    SWMViewChrome.updateFooterTimestamp('ts-weather');
    store.markDirty('all');
    tick(true);
  });
  store.markDirty('all');
  tick(true);
}

function switchSettingsTab(tabName) {
  document.querySelectorAll('.settings-tab-content').forEach((el) => el.classList.add('hidden'));
  document.getElementById(`tab-${tabName}`)?.classList.remove('hidden');

  document.querySelectorAll('.settings-tab-btn').forEach((btn) => {
    btn.classList.remove('border-blue-500', 'text-blue-400', 'bg-gray-800/30');
    btn.classList.add('border-transparent', 'text-gray-400');
  });
  const activeBtn = document.getElementById(`btn-tab-${tabName}`);
  if (activeBtn) {
    activeBtn.classList.remove('border-transparent', 'text-gray-400');
    activeBtn.classList.add('border-blue-500', 'text-blue-400', 'bg-gray-800/30');
  }

  if (tabName === 'cards') SWMViewChrome.renderCardsManager(cardRegistry);
  if (tabName === 'manifest') SWMViewChrome.renderManifest(store.state.timezone);

  const readOnly = tabName === 'manifest' || tabName === 'diagnostics' || tabName === 'raw' || tabName === 'cards';
  document.getElementById('btn-settings-cancel')?.classList.toggle('hidden', readOnly);
  document.getElementById('btn-settings-save')?.classList.toggle('hidden', readOnly);
  document.getElementById('btn-settings-close')?.classList.toggle('hidden', !readOnly);
}

function openSettings(initialTab = 'location') {
  const modal = document.getElementById('settings-modal');
  if (!modal) return;
  const nInput = document.getElementById('input-nasa-key');
  if (nInput) nInput.value = safeStorage.get('nasa_api_key') || '';
  switchSettingsTab(initialTab);
  modal.showModal();
}

function closeSettings() {
  document.getElementById('settings-modal')?.close();
}

function saveSettings() {
  const nInput = document.getElementById('input-nasa-key');
  const nKey = nInput ? nInput.value.trim() : '';
  if (nKey) {
    safeStorage.set('nasa_api_key', nKey);
    SECRETS.NASA_API_KEY = nKey;
    store.state.nasaApiKey = nKey;
  } else {
    safeStorage.remove('nasa_api_key');
    SECRETS.NASA_API_KEY = 'DEMO_KEY';
    store.state.nasaApiKey = 'DEMO_KEY';
  }
  closeSettings();
  startFetchers();
}

async function downloadRawSource(kind) {
  let url;
  let filename;
  const { latitude, longitude } = store.state.location;

  if (kind === 'kp') {
    url = API_ENDPOINTS.NOAA_KP;
    filename = 'noaa_kp_index.json';
  } else if (kind === 'wind') {
    url = API_ENDPOINTS.NOAA_WIND;
    filename = 'noaa_solar_wind.json';
  } else if (kind === 'solar') {
    url = API_ENDPOINTS.SOLAR.XRAY_1M;
    filename = 'noaa_xray_1m.json';
  } else if (kind === 'cme-raw') {
    const today = new Date();
    const past = new Date();
    past.setDate(today.getDate() - 30);
    const fmt = (d) => d.toISOString().split('T')[0];
    url = `${API_ENDPOINTS.NASA_CME_RAW}?startDate=${fmt(past)}&endDate=${fmt(today)}&api_key=${encodeURIComponent(store.state.nasaApiKey)}`;
    filename = 'nasa_cme_observations.json';
  } else if (kind === 'weather') {
    url = `${WEATHER_CONFIG.ENDPOINT}?latitude=${latitude}&longitude=${longitude}&${WEATHER_CONFIG.PARAMETERS}`;
    filename = 'local_weather_forecast.json';
  } else if (kind === 'hpi') {
    url = API_ENDPOINTS.NOAA_HPI;
    filename = 'noaa_hpi_power.txt';
  } else {
    return;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  } catch (e) {
    console.warn('Raw download failed:', e);
  }
}

function bindEvents() {
  document.getElementById('sim-toggle')?.addEventListener('click', toggleSimulationMode);
  document.getElementById('btn-night-vision')?.addEventListener('click', () => {
    const next = !document.documentElement.classList.contains('night-vision');
    document.documentElement.classList.toggle('night-vision', next);
    safeStorage.set('swm_night_vision', next ? '1' : '0');
    const nvBtn = document.getElementById('btn-night-vision');
    if (nvBtn) nvBtn.textContent = next ? '☀️ STD' : '🌙 NIGHT';
  });
  document.getElementById('btn-utc')?.addEventListener('click', () => toggleTimezone('UTC'));
  document.getElementById('btn-local')?.addEventListener('click', () => toggleTimezone('Local'));
  document.getElementById('btn-open-settings')?.addEventListener('click', () => openSettings('location'));
  document.getElementById('btn-open-cards')?.addEventListener('click', () => openSettings('cards'));
  document.getElementById('btn-modal-x')?.addEventListener('click', closeSettings);
  document.getElementById('btn-settings-cancel')?.addEventListener('click', closeSettings);
  document.getElementById('btn-settings-close')?.addEventListener('click', closeSettings);
  document.getElementById('btn-settings-save')?.addEventListener('click', saveSettings);

  document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchSettingsTab(btn.getAttribute('data-settings-tab')));
  });

  for (const id of ['user-location-name', 'user-latitude-input', 'user-longitude-input']) {
    document.getElementById(id)?.addEventListener('change', updateLocation);
  }

  document.getElementById('btn-geolocate')?.addEventListener('click', () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latInput = document.getElementById('user-latitude-input');
        const lonInput = document.getElementById('user-longitude-input');
        const nameInput = document.getElementById('user-location-name');
        if (latInput) latInput.value = pos.coords.latitude.toFixed(4);
        if (lonInput) lonInput.value = pos.coords.longitude.toFixed(4);
        if (nameInput && !nameInput.value.trim()) nameInput.value = 'Browser GPS';
        updateLocation();
      },
      (err) => console.warn('Geolocation declined or unavailable:', err)
    );
  });

  document.getElementById('btn-toggle-nasa')?.addEventListener('click', () => {
    const input = document.getElementById('input-nasa-key');
    const icon = document.getElementById('icon-nasa');
    if (!input || !icon) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    icon.classList.toggle('text-blue-400', show);
    icon.classList.toggle('text-gray-400', !show);
  });

  const bindTimeBtn = (id, hours, allowShift = false) => {
    document.getElementById(id)?.addEventListener('click', (e) => {
      const delta = allowShift && e.shiftKey ? (hours > 0 ? 1 : -1) / 60 : hours;
      adjustSimTime(delta);
    });
  };
  bindTimeBtn('btn-minus-12', -12);
  bindTimeBtn('btn-plus-12', 12);
  bindTimeBtn('btn-minus-1', -1);
  bindTimeBtn('btn-plus-1', 1);
  bindTimeBtn('btn-minus-15', -0.25, true);
  bindTimeBtn('btn-plus-15', 0.25, true);

  document.getElementById('sim-time-display')?.addEventListener('click', () => {
    if (Math.abs(store.state.offsetMs) < 1000) {
      const cmeState = CMEModel.getState();
      if (cmeState.scenarioStartTime) {
        syncSimTime(cmeState.scenarioStartTime, 0);
        SWMViewChrome.updateOffsetDisplay(store.state.offsetMs);
        store.markDirty('all');
        tick(true);
      }
    } else {
      adjustSimTime(0);
    }
  });

  const handleCycle = (dir) => {
    CMEModel.cycleEvent(dir);
    const newState = CMEModel.getState();
    if (store.state.isSimulationMode && newState.scenarioStartTime) {
      syncSimTime(newState.scenarioStartTime, 0);
      SWMViewChrome.updateOffsetDisplay(store.state.offsetMs);
      store.markDirty('all');
    } else {
      store.markDirty('telemetry', 'cme', 'chrome');
    }
    tick(true);
  };
  document.getElementById('cmd-prev')?.addEventListener('click', () => handleCycle(-1));
  document.getElementById('cmd-next')?.addEventListener('click', () => handleCycle(1));
  document.getElementById('cmd-status')?.addEventListener('click', () => {
    CMEModel.resetAutoSelection(getEffectiveNow(), store.state.isSimulationMode);
    store.markDirty('all');
    tick(true);
  });

  document.getElementById('btn-export-wind')?.addEventListener('click', () => {
    const payload = SWMModel.getDiagnosticData(store.state.isSimulationMode);
    SWMDiagnostics.exportSolarWind({ data: payload.solarWind, mode: payload.mode });
  });
  document.getElementById('btn-export-kp')?.addEventListener('click', () => {
    const payload = SWMModel.getDiagnosticData(store.state.isSimulationMode);
    SWMDiagnostics.exportKp({ data: payload.kp, mode: payload.mode });
  });

  document.querySelectorAll('[data-raw-download]').forEach((btn) => {
    btn.addEventListener('click', () => downloadRawSource(btn.getAttribute('data-raw-download')));
  });

  // Card Registry & Layout Preset Controls
  const onPresetChange = (val) => {
    if (cardRegistry.applyPreset(val)) {
      cardRegistry.applyToDom(document);
      SWMViewChrome.renderCardsManager(cardRegistry);
    }
  };
  document.getElementById('preset-select')?.addEventListener('change', (e) => onPresetChange(e.target.value));
  document.getElementById('modal-preset-select')?.addEventListener('change', (e) => onPresetChange(e.target.value));

  const cardsListEl = document.getElementById('cards-manager-list');
  cardsListEl?.addEventListener('change', (e) => {
    const id = e.target.getAttribute('data-card-toggle');
    if (id && cardRegistry.toggleCard(id)) {
      cardRegistry.applyToDom(document);
      SWMViewChrome.renderCardsManager(cardRegistry);
    }
  });
  cardsListEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-card-move]');
    if (!btn) return;
    const id = btn.getAttribute('data-card-move');
    const delta = parseInt(btn.getAttribute('data-delta'), 10);
    if (cardRegistry.moveCard(id, delta)) {
      cardRegistry.applyToDom(document);
      SWMViewChrome.renderCardsManager(cardRegistry);
    }
  });

  document.getElementById('btn-export-layout')?.addEventListener('click', () => {
    const json = cardRegistry.exportLayoutJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'swm-card-layout.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  document.getElementById('input-import-layout')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const statusEl = document.getElementById('cards-import-status');
    if (!file) return;
    const text = await file.text();
    const res = cardRegistry.importLayoutJson(text);
    if (res.ok) {
      cardRegistry.applyToDom(document);
      SWMViewChrome.renderCardsManager(cardRegistry);
      if (statusEl) statusEl.textContent = 'Layout imported successfully.';
    } else if (statusEl) {
      statusEl.textContent = `Import failed: ${res.error}`;
    }
    e.target.value = '';
  });
}

function init() {
  bindEvents();
  hydrateKeys();
  hydrateLocation();

  cardRegistry.applyToDom(document);
  SWMViewChrome.renderCardsManager(cardRegistry);
  SWMViewChrome.renderVersion(store.state.timezone);
  SWMViewChrome.renderManifest(store.state.timezone);
  CMEView.setup();
  SWMModel.init(store.state.location);
  SWMSolarModel.init();

  const savedTz = safeStorage.get('auroraAppTimezone') || 'UTC';
  store.state.timezone = savedTz;
  SWMViewChrome.updateTimezoneUI(savedTz);
  SWMViewChrome.updateHeaderUI(false);

  const nightVision = safeStorage.get('swm_night_vision') === '1';
  document.documentElement.classList.toggle('night-vision', nightVision);
  const nvBtn = document.getElementById('btn-night-vision');
  if (nvBtn) nvBtn.textContent = nightVision ? '☀️ STD' : '🌙 NIGHT';

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW registration skipped:', e));
  }

  tick(true);
  if (heartbeatTimer !== null) clearInterval(heartbeatTimer);
  heartbeatTimer = setInterval(() => tick(false), 1000);
  startFetchers();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
