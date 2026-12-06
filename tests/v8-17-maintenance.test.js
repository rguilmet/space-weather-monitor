import { describe, expect, it, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createSettingsController } from '../src/ui/settings-controller.js';
import { SWMWeatherModel } from '../src/models/swm-model-weather.js';
import * as weatherModel from '../src/models/swm-model-weather.js';
import * as nwsModel from '../src/models/swm-model-nws.js';
import * as swmModelMod from '../src/models/swm-model.js';
import * as kpModel from '../src/models/swm-model-kp.js';

describe('v8.17.0 F-8 Double-Fetch Fix & Module Split Integrity', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <dialog id="settings-modal">
        <input id="user-location-name" value="Observatory Default" />
        <input id="user-latitude-input" value="45.0" />
        <input id="user-longitude-input" value="-70.0" />
        <span id="mlat-display"></span>
        <input id="input-nasa-key" value="" />
        <button id="btn-settings-cancel"></button>
        <button id="btn-settings-save"></button>
        <button id="btn-settings-close" class="hidden"></button>
      </dialog>
    `;
    const modal = document.getElementById('settings-modal');
    modal.showModal = vi.fn();
    modal.close = vi.fn();
    localStorage.clear();
  });

  function setupController() {
    const store = {
      state: {
        location: { latitude: 45.0, longitude: -70.0, name: 'Observatory Default' },
        geomagneticLat: 55.0,
        timezone: 'local',
        nasaApiKey: 'DEMO_KEY',
        isSimulationMode: false,
      },
      markDirty: vi.fn(),
    };
    const startFetchers = vi.fn();
    const tick = vi.fn();
    const ctrl = createSettingsController({
      store,
      cardRegistry: {},
      SWMModel: {},
      startFetchers,
      tick,
    });
    return { ctrl, store, startFetchers, tick };
  }

  it('F-8: skips weather fetch on name-only edit and avoids double weather fetch on Save after coordinate edit', async () => {
    const weatherSpy = vi.spyOn(SWMWeatherModel, 'updateData').mockResolvedValue(true);
    try {
      const { ctrl, store, startFetchers } = setupController();
      ctrl.openSettings('location');

      // 1. Name-only change should not trigger a weather fetch
      document.getElementById('user-location-name').value = 'North Ridge';
      ctrl.updateLocation();
      expect(store.state.location.name).toBe('North Ridge');
      expect(weatherSpy).toHaveBeenCalledTimes(0);

      ctrl.saveSettings();
      expect(startFetchers).toHaveBeenLastCalledWith({ skipWeather: false });

      // 2. Opening modal and changing coordinates fetches weather once in updateLocation,
      // then Save & Refresh passes skipWeather: true to avoid duplicate weather fetch.
      ctrl.openSettings('location');
      document.getElementById('user-latitude-input').value = '44.5';
      document.getElementById('user-longitude-input').value = '-69.5';
      ctrl.updateLocation();
      await Promise.resolve();

      expect(weatherSpy).toHaveBeenCalledTimes(1);
      ctrl.saveSettings();
      expect(startFetchers).toHaveBeenLastCalledWith({ skipWeather: true });

      // 3. Re-opening modal with no coordinate edits resumes normal weather refresh on Save.
      ctrl.openSettings('location');
      ctrl.saveSettings();
      expect(startFetchers).toHaveBeenLastCalledWith({ skipWeather: false });
    } finally {
      weatherSpy.mockRestore();
    }
  });

  it('preserves 100% backwards-compatible re-exports across split model modules', () => {
    expect(weatherModel.parseNwsObservation).toBe(nwsModel.parseNwsObservation);
    expect(weatherModel.evaluateNwsDiscrepancy).toBe(nwsModel.evaluateNwsDiscrepancy);
    expect(weatherModel.normalizeManualSkyReport).toBe(nwsModel.normalizeManualSkyReport);

    expect(swmModelMod.parseKpPayload).toBe(kpModel.parseKpPayload);
    expect(swmModelMod.parseKp3DayForecastText).toBe(kpModel.parseKp3DayForecastText);
    expect(swmModelMod.mergeKpGapBackfill).toBe(kpModel.mergeKpGapBackfill);
  });

  it('keeps all 6 split source modules comfortably below 560 LOC', () => {
    const targets = [
      'src/models/swm-model-weather.js',
      'src/models/swm-model-nws.js',
      'src/views/cme-view.js',
      'src/views/cme-radar-svg.js',
      'src/models/swm-model.js',
      'src/models/swm-model-kp.js',
    ];
    for (const rel of targets) {
      const lines = fs.readFileSync(path.resolve(rel), 'utf8').split(/\r?\n/).length;
      expect(lines, `${rel} has ${lines} lines`).toBeLessThan(560);
    }
  });
});
