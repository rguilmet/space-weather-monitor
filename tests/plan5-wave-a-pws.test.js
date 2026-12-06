import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  buildPwsRequestUrl,
  computePressureTrend,
  isPwsConfigured,
  normalizePwsConfig,
  parseEcowittPayload,
  redactPwsUrl,
  SWMPwsModel,
} from '../src/models/swm-model-pws.js';
import { createSettingsController } from '../src/ui/settings-controller.js';
import { PWS_CONFIG } from '../src/config/swm-config.js';
import { safeStorage } from '../src/utils/storage.js';

const hp2560Fixture = JSON.parse(
  fs.readFileSync(path.resolve('tests/fixtures/ecowitt_hp2560_sample.json'), 'utf8')
);

describe('Plan 5 Wave A (v8.19.0): Ecowitt HP2560 PWS Model, Settings & Security', () => {
  beforeEach(() => {
    localStorage.clear();
    SWMPwsModel.resetForTest();
  });

  afterEach(() => {
    SWMPwsModel.resetForTest();
    vi.restoreAllMocks();
  });

  it('parses HP2560 Cloud v3 fixture (WS90, WH40, WH57, AQIN, 8x WH31E, 6x WH34, Soil) and staleness', () => {
    const freshNow = new Date(1796566860 * 1000); // +1 min
    const parsed = parseEcowittPayload(hp2560Fixture, freshNow);
    expect(parsed).not.toBeNull();
    expect(parsed.isStale).toBe(false);
    expect(parsed.ageMin).toBe(1);

    expect(parsed.outdoor).toMatchObject({ tempC: 3.2, feelsLikeC: 0.1, dewPointC: 1.8, humidityPct: 91 });
    expect(parsed.wind).toMatchObject({ speedKmh: 14.2, gustKmh: 24.8, dirDeg: 295 });
    expect(parsed.pressure).toMatchObject({ relativeHpa: 1011.4, absoluteHpa: 998.2 });
    expect(parsed.solar).toMatchObject({ irradianceWm2: 142.5, uvi: 1 });

    // Dual rain: WS90 piezo + WH40 bucket both parsed cleanly
    expect(parsed.rain.isRaining).toBe(true);
    expect(parsed.rain.piezo).toMatchObject({ rateMmHr: 0.4, eventMm: 1.2, dailyMm: 2.4 });
    expect(parsed.rain.bucket).toMatchObject({ rateMmHr: 0.3, eventMm: 1.0, dailyMm: 2.1 });

    // WH57 lightning
    expect(parsed.lightning.distanceKm).toBe(18);
    expect(parsed.lightning.dailyStrikes).toBe(4);
    expect(parsed.lightning.lastStrikeAgeMin).toBe(31);

    // AQIN indoor air quality (WH46 6-block combo) + 8x WH31E + 6x WH34 + Soil
    expect(parsed.aqin).toMatchObject({
      co2Ppm: 645,
      co2Avg24hPpm: 590,
      pm1UgM3: 3.0,
      pm25UgM3: 6.2,
      pm4UgM3: 4.0,
      pm10UgM3: 9.1,
      aqi: 16,
      tempC: 20.4,
      humidityPct: 42,
    });
    expect(parsed.aqin.pm1).toMatchObject({ ugM3: 3.0, aqi: 14, aqi24h: 10 });
    expect(parsed.aqin.pm4).toMatchObject({ ugM3: 4.0, aqi: 16, aqi24h: 13 });

    // Legacy indoor_co2 fallback remains backwards-compatible
    const legacyParsed = parseEcowittPayload({
      code: 0,
      time: 1796566800,
      data: { indoor_co2: { co2: { value: '700' }, pm25: { value: '5.1' } } },
    }, freshNow);
    expect(legacyParsed.aqin).toMatchObject({ co2Ppm: 700, pm25UgM3: 5.1 });
    expect(parsed.zones.wh31e).toHaveLength(8);
    expect(parsed.zones.wh34).toHaveLength(6);
    expect(parsed.zones.soil).toHaveLength(1);
    expect(parsed.zones.wh31e[0].battery).toMatchObject({ isLow: false, label: 'OK' });
    expect(parsed.zones.wh31e[1].battery).toMatchObject({ isLow: true, label: 'LOW' });
    expect(parsed.zones.wh34[0].battery).toMatchObject({ isLow: false, label: '1.54V' });
    expect(parsed.zones.wh34[1].battery).toMatchObject({ isLow: true, label: '1.18V' });
    expect(parsed.zones.soil[0]).toMatchObject({ channel: 1, moisturePct: 38, ad: 195 });
    expect(parsed.zones.soil[0].battery).toMatchObject({ isLow: false, label: '1.45V' });
    expect(parsed.batteries.devices.ws90Battery).toMatchObject({ label: '3.28V', isLow: false });
    expect(parsed.batteries.devices.ws90Capacitor).toMatchObject({ label: '2.9V', isLow: false });
    expect(parsed.batteries.devices.rain).toMatchObject({ label: '1.5V', isLow: false });
    expect(parsed.batteries.devices.lightning).toMatchObject({ bars: 4, label: '4/5', isLow: false });
    expect(parsed.batteries.devices.aqin).toMatchObject({ isDc: true, label: 'DC', isLow: false });

    // Low battery thresholds for WS90 (< 2.4V) and battery-powered AQIN (<= 1/5)
    const lowBattParsed = parseEcowittPayload({
      ...hp2560Fixture,
      data: {
        ...hp2560Fixture.data,
        battery: { haptic_array_battery: { unit: 'V', value: '2.2' }, aqi_combo_sensor: { unit: '', value: '1' } },
      },
    }, freshNow);
    expect(lowBattParsed.batteries.devices.ws90Battery).toMatchObject({ label: '2.2V', isLow: true });
    expect(lowBattParsed.batteries.devices.aqin).toMatchObject({ kind: 'bars', bars: 1, label: '1/5', isLow: true });

    // Adding 2 more WH34 probes (ch7 & ch8) parses up to all 8 supported channels automatically
    const eightProbesPayload = {
      ...hp2560Fixture,
      data: {
        ...hp2560Fixture.data,
        temp_ch7: { temperature: { unit: '℃', value: '5.2' } },
        temp_ch8: { temperature: { unit: '℃', value: '6.8' } },
      },
    };
    expect(parseEcowittPayload(eightProbesPayload, freshNow).zones.wh34).toHaveLength(8);

    expect(parsed.summary).toMatchObject({
      hasOutdoor: true,
      hasPiezoRain: true,
      hasBucketRain: true,
      hasLightning: true,
      hasAqin: true,
      wh31eCount: 8,
      wh34Count: 6,
      soilCount: 1,
    });

    // Stale (> 30 min) detection
    const staleNow = new Date((1796566800 + 35 * 60) * 1000);
    expect(parseEcowittPayload(hp2560Fixture, staleNow).isStale).toBe(true);
  });

  it('normalizes imperial Relay payloads to metric cleanly and rejects error codes', () => {
    const imperialPayload = {
      code: 0,
      time: 1796566800,
      data: {
        outdoor: { temperature: { value: '50.0', unit: '℉' }, humidity: { value: '50', unit: '%' } },
        wind: { wind_speed: { value: '10.0', unit: 'mph' }, wind_gust: { value: '20.0', unit: 'mph' }, wind_direction: { value: '180', unit: '°' } },
        pressure: { relative: { value: '29.92', unit: 'inHg' } },
        rainfall: { rain_rate: { value: '0.10', unit: 'in/hr' }, event: { value: '0.50', unit: 'in' }, daily: { value: '1.00', unit: 'in' } },
        lightning: { distance: { value: '10', unit: 'mi' }, count: { value: '2', unit: '' } },
      },
    };
    const parsed = parseEcowittPayload(imperialPayload, new Date(1796566800 * 1000));
    expect(parsed.outdoor.tempC).toBeCloseTo(10.0, 1);
    expect(parsed.wind.speedKmh).toBeCloseTo(16.1, 1);
    expect(parsed.pressure.relativeHpa).toBeCloseTo(1013.2, 1);
    expect(parsed.rain.bucket.dailyMm).toBeCloseTo(25.4, 1);
    expect(parsed.lightning.distanceKm).toBeCloseTo(16.1, 1);

    expect(parseEcowittPayload({ code: -1, msg: 'invalid key' })).toBeNull();
  });

  it('enforces Option A & B config rules, HTTPS-only relay validation, redaction, and 3h pressure trends', async () => {
    const optA = normalizePwsConfig({
      mode: 'ecowitt-v3',
      applicationKey: 'TEST_APP_KEY_0000',
      apiKey: 'TEST_API_KEY_0000',
      mac: 'aa:bb:cc:dd:ee:ff',
    });
    expect(optA.mac).toBe('AA:BB:CC:DD:EE:FF');
    expect(isPwsConfigured(optA)).toBe(true);
    const reqUrl = buildPwsRequestUrl(optA);
    expect(reqUrl).toContain('https://api.ecowitt.net/api/v3/device/real_time?');
    expect(reqUrl).toContain('temp_unitid=1');
    const redacted = redactPwsUrl(reqUrl);
    expect(redacted).not.toContain('TEST_APP_KEY_0000');
    expect(redacted).not.toContain('AA%3ABB');
    expect(redacted).toContain('REDACTED');

    // Option B rejects insecure http:// and javascript: URLs
    expect(isPwsConfigured({ mode: 'relay', relayUrl: 'http://insecure.example/ecowitt' })).toBe(false);
    expect(isPwsConfigured({ mode: 'relay', relayUrl: 'https://relay.example.com/ecowitt' })).toBe(true);

    // 3h barometric pressure trend
    const now = new Date('2026-12-06T12:00:00Z');
    const falling = computePressureTrend(
      [
        { tsMs: now.getTime() - 2 * 3600000, hpa: 1015.0 },
        { tsMs: now.getTime(), hpa: 1012.8 },
      ],
      now
    );
    expect(falling).toEqual({ trend: 'Falling', deltaHpa3h: -2.2 });

    // updateData success & failure handling with credentials: 'omit'
    SWMPwsModel.configure(optA);
    const origFetch = globalThis.fetch;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => hp2560Fixture,
    });
    globalThis.fetch = fetchMock;
    try {
      const ok = await SWMPwsModel.updateData(new Date(1796566860 * 1000));
      expect(ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ credentials: 'omit' }));
      expect(SWMPwsModel.getState(new Date(1796566860 * 1000)).reading.summary.wh31eCount).toBe(8);

      fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
      const fail = await SWMPwsModel.updateData();
      expect(fail).toBe(false);
      expect(SWMPwsModel.getState().isStale).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('wires Settings PWS tab (Option A/B persistence, Test Connection, Clear Credentials)', async () => {
    document.body.innerHTML = `
      <dialog id="settings-modal">
        <button id="btn-tab-location"></button>
        <button id="btn-tab-pws"></button>
        <div id="tab-location" class="settings-tab-content">
          <input id="user-location-name" value="Obs" />
          <input id="user-latitude-input" value="45" />
          <input id="user-longitude-input" value="-70" />
          <span id="mlat-display"></span>
        </div>
        <div id="tab-pws" class="settings-tab-content hidden">
          <select id="pws-mode-select">
            <option value="disabled">Disabled</option>
            <option value="ecowitt-v3">Option A</option>
            <option value="relay">Option B</option>
          </select>
          <div id="pws-cloud-fields" class="hidden">
            <button id="btn-toggle-pws-keys"></button>
            <input id="input-pws-app-key" type="password" value="" />
            <input id="input-pws-api-key" type="password" value="" />
            <input id="input-pws-mac" type="text" value="" />
          </div>
          <div id="pws-relay-fields" class="hidden">
            <input id="input-pws-relay-url" type="url" value="" />
          </div>
          <button id="btn-pws-test"></button>
          <button id="btn-pws-clear"></button>
          <p id="pws-test-status"></p>
        </div>
        <input id="input-nasa-key" value="" />
        <button id="btn-settings-cancel"></button>
        <button id="btn-settings-save"></button>
        <button id="btn-settings-close" class="hidden"></button>
      </dialog>
    `;
    const modal = document.getElementById('settings-modal');
    modal.showModal = vi.fn();
    modal.close = vi.fn();

    const store = { state: { location: { latitude: 45, longitude: -70, name: 'Obs' }, timezone: 'UTC', nasaApiKey: 'DEMO_KEY' }, markDirty: vi.fn() };
    const startFetchers = vi.fn();
    const ctrl = createSettingsController({ store, cardRegistry: {}, SWMModel: {}, startFetchers, tick: vi.fn() });
    ctrl.bindSettingsEvents();
    ctrl.openSettings('pws');

    // Fill Option A and click Test Connection
    document.getElementById('pws-mode-select').value = 'ecowitt-v3';
    document.getElementById('pws-mode-select').dispatchEvent(new Event('change'));
    expect(document.getElementById('pws-cloud-fields').classList.contains('hidden')).toBe(false);

    document.getElementById('input-pws-app-key').value = 'TEST_APP_KEY';
    document.getElementById('input-pws-api-key').value = 'TEST_API_KEY';
    document.getElementById('input-pws-mac').value = 'AA:BB:CC:DD:EE:FF';

    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => hp2560Fixture });
    try {
      document.getElementById('btn-pws-test').click();
      await vi.waitFor(() => {
        const txt = document.getElementById('pws-test-status').textContent;
        expect(txt).toContain('WS90 Outdoor');
      });
      const statusTxt = document.getElementById('pws-test-status').textContent;
      expect(statusTxt).toContain('8× WH31E');
      expect(statusTxt).toContain('6× WH34');
      expect(statusTxt).toContain('1× Soil');
    } finally {
      globalThis.fetch = origFetch;
    }

    ctrl.saveSettings();
    expect(safeStorage.getJson(PWS_CONFIG.STORAGE_KEY)).toMatchObject({ mode: 'ecowitt-v3', mac: 'AA:BB:CC:DD:EE:FF' });
    expect(SWMPwsModel.getConfig().mode).toBe('ecowitt-v3');

    // Clear credentials resets form and storage
    document.getElementById('btn-pws-clear').click();
    expect(safeStorage.getJson(PWS_CONFIG.STORAGE_KEY, null)).toBeNull();
    expect(SWMPwsModel.getConfig().mode).toBe('disabled');
  });

  it('enforces CSP connect-src, SW network-only PWS bypass + param scrubbing, and < 440 LOC model', () => {
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    expect(html).toContain('https://api.ecowitt.net');
    expect(html).toContain("script-src 'self'");

    const swCode = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    const context = {
      self: { location: { origin: 'https://rguilmet.github.io' }, addEventListener: () => {} },
      caches: { open: async () => ({ addAll: async () => {}, put: async () => {} }), keys: async () => [], match: async () => null },
      fetch: async () => ({ ok: true, clone: () => ({}) }),
      URL,
    };
    vm.runInNewContext(swCode, context);
    const cleaned = context.toSafeCacheKey(
      new URL('https://api.ecowitt.net/api/v3/device/real_time?application_key=TEST1&api_key=TEST2&mac=AA:BB:CC:DD:EE:FF&temp_unitid=1')
    );
    expect(cleaned).not.toContain('application_key');
    expect(cleaned).not.toContain('api_key');
    expect(cleaned).not.toContain('mac=');
    expect(cleaned).toContain('temp_unitid=1');
    expect(swCode).toContain("NETWORK_ONLY_HOSTS = ['api.ecowitt.net']");

    const modelLines = fs.readFileSync(path.resolve('src/models/swm-model-pws.js'), 'utf8').split(/\r?\n/).length;
    expect(modelLines).toBeLessThan(440);
  });
});
