import { USER_DEFAULTS } from '../config/swm-config.js';

export function createAppStore() {
  const state = {
    mode: 'LIVE',
    isSimulationMode: false,
    offsetMs: 0,
    timezone: 'UTC',
    location: {
      latitude: USER_DEFAULTS.LAT,
      longitude: USER_DEFAULTS.LON,
      name: USER_DEFAULTS.ADDRESS,
    },
    geomagneticLat: 60.0,
    nasaApiKey: 'DEMO_KEY',
    dirty: {
      telemetry: true,
      aurora: true,
      cme: true,
      solar: true,
      weather: true,
      radar: true,
      pws: true,
      astro: true,
      scope: true,
      chrome: true,
    },
  };

  function markDirty(...keys) {
    if (keys.length === 0 || keys.includes('all')) {
      for (const k of Object.keys(state.dirty)) {
        state.dirty[k] = true;
      }
      return;
    }
    for (const k of keys) {
      if (k in state.dirty) state.dirty[k] = true;
    }
  }

  function consumeDirty(key) {
    if (!state.dirty[key]) return false;
    state.dirty[key] = false;
    return true;
  }

  function hasAnyDirty() {
    return Object.values(state.dirty).some(Boolean);
  }

  return {
    state,
    markDirty,
    consumeDirty,
    hasAnyDirty,
  };
}
