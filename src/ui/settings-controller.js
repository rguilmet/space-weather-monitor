import { API_ENDPOINTS, SECRETS, WEATHER_CONFIG } from '../config/swm-config.js';
import { SWMDiagnostics } from '../diagnostics/swm-diagnostics.js';
import { calculateGeomagneticLatitude } from '../models/swm-model.js';
import { SWMAuroraModel } from '../models/swm-model-aurora.js';
import { SWMWeatherModel } from '../models/swm-model-weather.js';
import { fetchWithTimeout } from '../utils/network.js';
import { safeStorage } from '../utils/storage.js';
import { SWMViewChrome } from '../views/swm-view-chrome.js';

export function createSettingsController({ store, cardRegistry, SWMModel, startFetchers, tick }) {
  let weatherFetchedWhileOpen = false;

  function updateLocation() {
    const latInput = document.getElementById('user-latitude-input');
    const lonInput = document.getElementById('user-longitude-input');
    const nameInput = document.getElementById('user-location-name');
    if (!latInput || !lonInput) return;

    const prevLat = store.state.location.latitude;
    const prevLon = store.state.location.longitude;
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

    const coordsChanged =
      store.state.location.latitude !== prevLat || store.state.location.longitude !== prevLon;

    store.state.geomagneticLat = calculateGeomagneticLatitude(
      store.state.location.latitude,
      store.state.location.longitude
    );
    const mlatDisplay = document.getElementById('mlat-display');
    if (mlatDisplay) mlatDisplay.textContent = `Mag. Lat: ${store.state.geomagneticLat.toFixed(1)}°`;
    SWMAuroraModel.recomputeLocation(store.state.location);

    if (coordsChanged) {
      weatherFetchedWhileOpen = true;
      SWMWeatherModel.updateData(store.state.location).then((ok) => {
        if (ok) SWMViewChrome.updateFooterTimestamp('ts-weather');
        store.markDirty('weather', 'telemetry');
        tick(false);
      });
    }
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
    weatherFetchedWhileOpen = false;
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
    const skipWeather = weatherFetchedWhileOpen;
    weatherFetchedWhileOpen = false;
    closeSettings();
    startFetchers({ skipWeather });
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
    } else if (kind === 'radar') {
      url = API_ENDPOINTS.RAINVIEWER_MAPS;
      filename = 'rainviewer_maps.json';
    } else {
      return;
    }

    try {
      const res = await fetchWithTimeout(url);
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

  function bindSettingsEvents() {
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
      if (!btn || btn.disabled) return;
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

  return {
    switchSettingsTab,
    openSettings,
    closeSettings,
    saveSettings,
    updateLocation,
    downloadRawSource,
    bindSettingsEvents,
  };
}
