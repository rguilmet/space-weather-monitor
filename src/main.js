import './styles/main.css';
import {
  APP_BUILD_DT,
  APP_VERSION,
  CONFIG,
  PWS_CONFIG,
  SECRETS,
  USER_DEFAULTS,
} from './config/swm-config.js';
import { createCardRegistry } from './core/card-registry.js';
import { createAppStore } from './core/store.js';
import { CMEModel } from './models/cme-model.js';
import { SWMModel } from './models/swm-model.js';
import { computeSkyWatchEvents } from './models/swm-model-astro-events.js';
import { SWMAuroraModel } from './models/swm-model-aurora.js';
import { isPwsConfigured, SWMPwsModel } from './models/swm-model-pws.js';
import { SWMRadarModel } from './models/swm-model-radar.js';
import { SWMSolarModel } from './models/swm-model-solar.js';
import { SWMWeatherModel } from './models/swm-model-weather.js';
import { createSettingsController } from './ui/settings-controller.js';
import { safeStorage } from './utils/storage.js';
import { CMEView } from './views/cme-view.js';
import { SWMViewAstro } from './views/swm-view-astro.js';
import { SWMViewAstroEvents } from './views/swm-view-astro-events.js';
import { SWMViewAurora } from './views/swm-view-aurora.js';
import { SWMViewChrome } from './views/swm-view-chrome.js';
import { SWMViewPws } from './views/swm-view-pws.js';
import { SWMViewPwsZones } from './views/swm-view-pws-zones.js';
import { SWMViewRadar } from './views/swm-view-radar.js';
import { SWMViewScope } from './views/swm-view-scope.js';
import { SWMViewSky } from './views/swm-view-sky.js';
import { SWMViewTelemetry } from './views/swm-view-telemetry.js';
import { SWMViewWeather } from './views/swm-view-weather.js';

console.log(`[INIT] Space Weather Monitor ${APP_VERSION} (${APP_BUILD_DT})`);

const MANUAL_SKY_STORAGE_KEY = 'swm_manual_sky_v1';
const store = createAppStore();
const cardRegistry = createCardRegistry(safeStorage);

let fetchIntervals = [];
let heartbeatTimer = null;

function handleReportLocalSky(presetId) {
  const saved = SWMWeatherModel.setManualReport(presetId);
  if (saved) {
    safeStorage.setJson(MANUAL_SKY_STORAGE_KEY, {
      presetId: saved.presetId,
      reportedAt: saved.reportedAt.toISOString(),
      expiresAt: saved.expiresAt.toISOString(),
    });
  } else {
    safeStorage.remove(MANUAL_SKY_STORAGE_KEY);
  }
  store.markDirty('weather', 'telemetry');
  tick(false);
}
let weatherRolloverTimer = null;
let triggerWeatherRefresh = null;
let triggerRadarRefresh = null;
let triggerPwsRefresh = null;
let lastRenderMinute = -1;

function handleSyncUnits() {
  store.markDirty('weather', 'pws');
  tick(false);
}

function clearFetchIntervals() {
  for (const id of fetchIntervals) clearInterval(id);
  fetchIntervals = [];
  if (weatherRolloverTimer) {
    clearTimeout(weatherRolloverTimer);
    weatherRolloverTimer = null;
  }
}

function hydrateKeys() {
  const storedNasa = safeStorage.get('nasa_api_key');
  const key = storedNasa || 'DEMO_KEY';
  SECRETS.NASA_API_KEY = key;
  store.state.nasaApiKey = key;
  SWMPwsModel.configure(safeStorage.getJson(PWS_CONFIG.STORAGE_KEY, null));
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
    store.markDirty('astro', 'scope', 'telemetry', 'weather', 'radar', 'pws');
  }

  const cmeState = CMEModel.getState();
  cmeState.overrideTime = now;
  const strategicCme = isSim ? null : CMEModel.getStrategicHudCme(now);
  const pwsState = SWMPwsModel.getState(now);
  const fusedWeatherState = SWMWeatherModel.getState(now, isSim ? null : pwsState);

  // Lightweight 1 Hz updates (no full-DOM card teardown)
  SWMViewChrome.updateClock(now, store.state.timezone);
  SWMViewTelemetry.updateCmeCountdownOnly(isSim ? cmeState.currentRecord : strategicCme?.active, now);

  if (!forceFull && !store.hasAnyDirty()) {
    return;
  }

  const celestialData = SWMModel.updateCelestial(now, store.state.location);
  const viewData = SWMModel.reconcileState(isSim);
  viewData.celestial = celestialData;

  const fallback = viewData.latestValid || {};
  const tz = store.state.timezone;
  const windTs = isSim ? now : viewData.solarTimestamp;

  if (forceFull || store.consumeDirty('telemetry')) {
    SWMViewTelemetry.renderTacticalHUD(
      viewData,
      cmeState.currentRecord,
      store.state.geomagneticLat,
      isSim,
      tz,
      now,
      fusedWeatherState,
      SWMAuroraModel.getState(),
      strategicCme
    );
    SWMViewTelemetry.renderKpCard(viewData.kpIndex, viewData.kpAllData, isSim ? 'test' : 'live', now, viewData.tacticalPeak, {
      userLocation: store.state.location,
      timezone: tz,
      isSimulationMode: isSim,
      geomagneticLat: store.state.geomagneticLat,
    });
    SWMViewTelemetry.renderBzCard(viewData.bz, viewData.bzHistory, isSim ? 'test' : 'live', windTs, viewData.bzTrendText, fallback.bz, isSim);
    SWMViewTelemetry.renderBtCard(viewData.bt, viewData.btHistory, isSim ? 'test' : 'live', windTs, viewData.btTrendText, fallback.bt, isSim);
    SWMViewTelemetry.renderDensityCard(viewData.windDensity, viewData.densityHistory, isSim ? 'test' : 'live', windTs, viewData.densityTrendText, fallback.density, isSim);
    SWMViewTelemetry.renderSpeedCard(viewData.windSpeed, viewData.speedHistory, isSim ? 'test' : 'live', windTs, viewData.speedTrendText, fallback.speed, isSim);
    SWMViewTelemetry.renderTempCard(viewData.windTemp, viewData.tempHistory, isSim ? 'test' : 'live', windTs, viewData.tempTrendText, fallback.temp, isSim);
    SWMViewTelemetry.renderArrivalCard(
      viewData.predictedArrivalTime,
      viewData.transitDelayHistory,
      isSim ? 'test' : 'live',
      windTs,
      viewData.arrivalTrendText,
      viewData.propagationDelay,
      {
        timezone: tz,
        isSimulationMode: isSim,
        arrivalSource: viewData.arrivalSource,
        magnetopauseDist: viewData.magnetopauseDist,
        pdyn: viewData.pdyn,
      }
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
    SWMViewAstroEvents.renderSkyWatchCard(skyEvents, { isSimulationMode: isSim, timezone: tz, now });
    const auroraState = SWMAuroraModel.getState();
    SWMViewSky.renderSkyPanoramaCard(now, store.state.location, {
      isSimulationMode: isSim,
      timezone: tz,
      aurora: {
        kpIndex: viewData.kpIndex,
        auroraReachLat: viewData.auroraReachLat,
        geomagneticLat: store.state.geomagneticLat,
        horizonPct: auroraState?.ovation?.horizonPct ?? 0,
      },
    });
  }
  if (forceFull || store.consumeDirty('scope')) {
    SWMViewScope.render(viewData, store.state.location, store.state.geomagneticLat);
  }
  if (forceFull || store.consumeDirty('cme')) {
    CMEView.render(cmeState, viewData);
  }
  if (forceFull || store.consumeDirty('weather')) {
    SWMViewWeather.renderWeatherCard(fusedWeatherState, {
      isSimulationMode: isSim,
      timezone: tz,
      now,
      onRefresh: triggerWeatherRefresh,
      onReportSky: handleReportLocalSky,
      onUnitsChange: handleSyncUnits,
    });
  }
  if (forceFull || store.consumeDirty('pws')) {
    const pwsOpts = {
      isSimulationMode: isSim,
      timezone: tz,
      now,
      onRefresh: triggerPwsRefresh,
      onOpenSettings: () => settingsController.openSettings('pws'),
      onUnitsChange: handleSyncUnits,
    };
    SWMViewPws.renderPwsOutdoorCard(pwsState, pwsOpts);
    SWMViewPws.renderPwsAqinCard(pwsState, pwsOpts);
    SWMViewPwsZones.renderPwsZonesCard(pwsState, pwsOpts);
  }
  if (forceFull || store.consumeDirty('radar')) {
    SWMViewRadar.renderRadarCard(SWMRadarModel.getState(), {
      location: store.state.location,
      timezone: tz,
      isSimulationMode: isSim,
      now,
      observedStations: isSim ? [] : fusedWeatherState.observedStations || [],
      onRefresh: triggerRadarRefresh,
    });
  }
  if (forceFull || store.consumeDirty('chrome')) {
    SWMViewChrome.updateNavigationUI(cmeState);
  }
}

function startFetchers(options = {}) {
  const { skipWeather = false } = options;
  clearFetchIntervals();

  const runKp = () =>
    SWMModel.updateKpStream().then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-kp');
        store.markDirty('telemetry', 'scope', 'astro');
        tick(false);
      }
    });

  const runWind = () =>
    SWMModel.updateSolarWindStream().then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-wind');
        store.markDirty('telemetry', 'cme');
        tick(false);
      }
    });

  const runCme = () =>
    CMEModel.updateData(store.state.nasaApiKey).then((cmeState) => {
      if (cmeState?.lastFetchOk) {
        SWMViewChrome.updateFooterTimestamp('ts-cme-raw');
      }
      store.markDirty('telemetry', 'cme', 'chrome');
      tick(false);
    });

  const runSolar = () => {
    if (store.state.mode === 'SIM') return Promise.resolve();
    return SWMSolarModel.updateSolarData().then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-solar');
        store.markDirty('solar');
        tick(false);
      }
    });
  };

  const runWeather = () =>
    SWMWeatherModel.updateData(store.state.location).then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-weather');
        store.markDirty('weather', 'telemetry', 'radar');
        tick(false);
      }
    });

  const runHpi = () =>
    SWMAuroraModel.updateHpi().then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-aurora');
        store.markDirty('aurora', 'telemetry');
        tick(false);
      }
    });

  const runOvation = () =>
    SWMAuroraModel.updateOvation(store.state.location).then((ok) => {
      if (ok) {
        SWMViewChrome.updateFooterTimestamp('ts-aurora');
        store.markDirty('aurora', 'astro', 'telemetry');
        tick(false);
      }
    });

  const runRadar = () =>
    SWMRadarModel.updateData(store.state.location).then((ok) => {
      if (ok) SWMViewChrome.updateFooterTimestamp('ts-radar');
      store.markDirty('radar');
      tick(false);
    });

  const runPws = () => {
    if (!isPwsConfigured(SWMPwsModel.getConfig())) {
      const el = document.getElementById('ts-pws');
      if (el) el.textContent = 'Not Configured';
      store.markDirty('pws', 'weather', 'telemetry');
      tick(false);
      return Promise.resolve();
    }
    return SWMPwsModel.updateData().then((ok) => {
      if (ok) SWMViewChrome.updateFooterTimestamp('ts-pws');
      store.markDirty('pws', 'weather', 'telemetry');
      tick(false);
    });
  };

  triggerWeatherRefresh = runWeather;
  triggerRadarRefresh = runRadar;
  triggerPwsRefresh = runPws;

  function scheduleWeatherRollover() {
    if (weatherRolloverTimer) clearTimeout(weatherRolloverTimer);
    const slotMs = 15 * 60000;
    const nowEpoch = Date.now();
    const nextTargetMs = (Math.floor((nowEpoch - 15000) / slotMs) + 1) * slotMs + 15000;
    const delayMs = Math.max(5000, nextTargetMs - nowEpoch);
    weatherRolloverTimer = setTimeout(() => {
      runWeather();
      scheduleWeatherRollover();
    }, delayMs);
  }

  runKp();
  runWind();
  runCme();
  runSolar();
  if (!skipWeather) runWeather();
  runRadar();
  runPws();
  runHpi();
  runOvation();
  scheduleWeatherRollover();

  fetchIntervals.push(setInterval(runWind, CONFIG.REFRESH_RATES.SOLAR_WIND));
  fetchIntervals.push(setInterval(runKp, CONFIG.REFRESH_RATES.KP_INDEX));
  fetchIntervals.push(setInterval(runCme, CONFIG.REFRESH_RATES.CME_DATA));
  fetchIntervals.push(setInterval(runSolar, CONFIG.REFRESH_RATES.SOLAR_CYCLE));
  fetchIntervals.push(setInterval(runWeather, CONFIG.REFRESH_RATES.LOCAL_WEATHER));
  fetchIntervals.push(setInterval(runRadar, CONFIG.REFRESH_RATES.RADAR_SAT));
  fetchIntervals.push(setInterval(runPws, CONFIG.REFRESH_RATES.PWS));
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

const settingsController = createSettingsController({
  store,
  cardRegistry,
  SWMModel,
  startFetchers,
  tick,
});

function bindEvents() {
  settingsController.bindSettingsEvents();
  document.getElementById('sim-toggle')?.addEventListener('click', toggleSimulationMode);
  document.getElementById('btn-night-vision')?.addEventListener('click', () => {
    const next = !document.documentElement.classList.contains('night-vision');
    document.documentElement.classList.toggle('night-vision', next);
    safeStorage.set('swm_night_vision', next ? '1' : '0');
    const nvBtn = document.getElementById('btn-night-vision');
    if (nvBtn) nvBtn.textContent = next ? '☀️ STD' : '🌙 NIGHT';
  });
  const guideModal = document.getElementById('guide-modal');
  const closeGuide = () => {
    if (guideModal && typeof guideModal.close === 'function') guideModal.close();
  };
  document.getElementById('btn-open-guide')?.addEventListener('click', () => {
    if (guideModal && typeof guideModal.showModal === 'function') guideModal.showModal();
  });
  document.getElementById('btn-guide-x')?.addEventListener('click', closeGuide);
  document.getElementById('btn-guide-close')?.addEventListener('click', closeGuide);
  guideModal?.addEventListener('click', (e) => {
    if (e.target === guideModal) closeGuide();
  });
  document.getElementById('btn-utc')?.addEventListener('click', () => toggleTimezone('UTC'));
  document.getElementById('btn-local')?.addEventListener('click', () => toggleTimezone('Local'));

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
    const cmeState = CMEModel.getState();
    const rec = cmeState.currentRecord;
    const simNowMs = Date.now() + store.state.offsetMs;
    const launchMs = cmeState.scenarioStartTime ? new Date(cmeState.scenarioStartTime).getTime() : NaN;
    const arrivalMs = rec?.arrivalTime ? new Date(rec.arrivalTime).getTime() : NaN;
    const nearNow = Math.abs(store.state.offsetMs) < 60000;
    const nearLaunch = Number.isFinite(launchMs) && Math.abs(simNowMs - launchMs) < 3600000;

    if (nearNow && Number.isFinite(launchMs)) {
      syncSimTime(cmeState.scenarioStartTime, 0);
      SWMViewChrome.updateOffsetDisplay(store.state.offsetMs);
      store.markDirty('all');
      tick(true);
    } else if (nearLaunch && Number.isFinite(arrivalMs)) {
      syncSimTime(rec.arrivalTime, 0);
      SWMViewChrome.updateOffsetDisplay(store.state.offsetMs);
      store.markDirty('all');
      tick(true);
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
    tick(false);
  };
  document.getElementById('cmd-prev')?.addEventListener('click', () => handleCycle(-1));
  document.getElementById('cmd-next')?.addEventListener('click', () => handleCycle(1));
  document.getElementById('cmd-status')?.addEventListener('click', () => {
    const resetState = CMEModel.resetAutoSelection(getEffectiveNow(), store.state.isSimulationMode);
    if (store.state.isSimulationMode && resetState?.scenarioStartTime) {
      syncSimTime(resetState.scenarioStartTime, 0);
      SWMViewChrome.updateOffsetDisplay(store.state.offsetMs);
    }
    store.markDirty('all');
    tick(true);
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
  SWMWeatherModel.hydrateManualReport(safeStorage.getJson(MANUAL_SKY_STORAGE_KEY, null));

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
