import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PWS_CONFIG } from '../src/config/swm-config.js';
import { createCardRegistry } from '../src/core/card-registry.js';
import { parseEcowittPayload } from '../src/models/swm-model-pws.js';
import { SWMWeatherModel } from '../src/models/swm-model-weather.js';
import { safeStorage } from '../src/utils/storage.js';
import { renderTacticalHUD } from '../src/views/swm-view-hud.js';
import { SWMViewPws } from '../src/views/swm-view-pws.js';
import { SWMViewPwsZones } from '../src/views/swm-view-pws-zones.js';
import { SWMViewWeather } from '../src/views/swm-view-weather.js';

const hp2560Fixture = JSON.parse(
  fs.readFileSync(path.resolve('tests/fixtures/ecowitt_hp2560_sample.json'), 'utf8')
);

function buildWeatherPayload(overrides = {}) {
  const now = new Date('2026-12-06T12:00:00Z');
  return {
    current: {
      time: '2026-12-06T12:00:00Z',
      temperature_2m: 8.5,
      apparent_temperature: 6.2,
      dew_point_2m: 2.0,
      relative_humidity_2m: 64,
      wind_speed_10m: 9.0,
      wind_gusts_10m: 15.0,
      wind_direction_10m: 180,
      cloud_cover: 5,
      precipitation_probability: 0,
      weather_code: 0,
      ...overrides,
    },
    hourly: {
      time: ['2026-12-06T12:00:00Z', '2026-12-06T13:00:00Z'],
      temperature_2m: [8.5, 9.0],
      apparent_temperature: [6.2, 6.8],
      dew_point_2m: [2.0, 2.2],
      relative_humidity_2m: [64, 62],
      wind_speed_10m: [9.0, 10.0],
      wind_gusts_10m: [15.0, 16.0],
      wind_direction_10m: [180, 190],
      cloud_cover: [5, 5],
      precipitation_probability: [0, 0],
      weather_code: [0, 0],
    },
    now,
  };
}

describe('Plan 5 Waves B & C (v8.20.0): PWS Weather/HUD Fusion & 3 Toggleable Dashboard Cards', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = `
      <div id="tactical-hud-container"></div>
      <div id="local-conditions-container"></div>
      <div id="pws-outdoor-container"></div>
      <div id="pws-aqin-container"></div>
      <div id="pws-zones-container"></div>
    `;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SWMWeatherModel.setManualReport(null);
  });

  it('registers pws-aqin, pws-outdoor, and pws-zones across card registry and local-sky preset', () => {
    const reg = createCardRegistry(safeStorage);
    const ids = reg.getCards().map((c) => c.id);
    expect(ids).toContain('pws-aqin');
    expect(ids).toContain('pws-outdoor');
    expect(ids).toContain('pws-zones');
    expect(reg.getCards().find((c) => c.id === 'pws-aqin').section).toBe('astro');
    expect(reg.getCards().find((c) => c.id === 'pws-outdoor').section).toBe('astro');
    expect(reg.getCards().find((c) => c.id === 'pws-zones').section).toBe('astro');

    reg.applyPreset('local-sky');
    const state = reg.getLayout();
    expect(state.enabled).toContain('pws-aqin');
    expect(state.enabled).toContain('pws-outdoor');
    expect(state.enabled).toContain('pws-zones');

    const astroOrder = reg.getCards().filter((c) => c.section === 'astro').map((c) => c.id);
    expect(astroOrder).toEqual(['sun', 'moon', 'local-weather', 'radar-sat', 'sky-watch', 'pws-outdoor', 'pws-zones', 'pws-aqin']);

    // Migrate legacy v8.20.0 saved layout where pws-aqin sat right before sun
    safeStorage.setJson('swm_card_layout_v1', {
      presetId: 'aurora-chase',
      order: ['tactical-hud', 'north-scope', 'kp', 'bz', 'bt', 'density', 'speed', 'temp', 'solar-cycle', 'aurora-power', 'l1-transit', 'pws-aqin', 'sun', 'moon', 'local-weather', 'radar-sat', 'sky-watch', 'pws-outdoor', 'pws-zones', 'sky-panorama'],
      enabled: ['tactical-hud', 'north-scope', 'kp', 'bz', 'bt', 'density', 'speed', 'temp', 'solar-cycle', 'aurora-power', 'l1-transit', 'pws-aqin', 'sun', 'moon', 'local-weather', 'radar-sat', 'sky-watch', 'pws-outdoor', 'pws-zones', 'sky-panorama'],
    });
    const migrated = createCardRegistry(safeStorage);
    const migratedAstro = migrated.getCards().filter((c) => c.section === 'astro').map((c) => c.id);
    expect(migratedAstro).toEqual(['sun', 'moon', 'local-weather', 'radar-sat', 'sky-watch', 'pws-outdoor', 'pws-zones', 'pws-aqin']);
    expect(safeStorage.getJson('swm_card_layout_v1').schemaVersion).toBe(2);
  });

  it('fuses PWS rain & surface sensors into Weather/HUD with Manual > PWS > METAR > Open-Meteo priority and SIM suppression', async () => {
    const now = new Date(1796566860 * 1000);
    const freshReading = parseEcowittPayload(hp2560Fixture, now);
    const pwsState = {
      reading: freshReading,
      pressureTrend: { trend: 'falling', deltaHpa3h: -1.6 },
      isStale: false,
      configured: true,
    };

    const meteo = buildWeatherPayload();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('open-meteo')) {
        return Promise.resolve(new Response(JSON.stringify(meteo), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }));
    });
    await SWMWeatherModel.updateData({ latitude: 43.73, longitude: -70.62 });

    // PWS raining overrides clear Open-Meteo
    const fused = SWMWeatherModel.getState(now, pwsState);
    expect(fused.rating.status).toBe('red');
    expect(fused.rating.source).toBe('pws');
    expect(fused.rating.description).toContain('Backyard PWS');

    // Manual override beats PWS rain
    SWMWeatherModel.setManualReport('clear', now);
    const manualWins = SWMWeatherModel.getState(now, pwsState);
    expect(manualWins.rating.source).toBe('manual');
    expect(manualWins.rating.status).toBe('green');
    SWMWeatherModel.setManualReport(null, now);

    // Stale PWS is ignored cleanly
    const stalePws = SWMWeatherModel.getState(now, { ...pwsState, isStale: true });
    expect(stalePws.pwsObservation).toBeNull();
    expect(stalePws.rating.status).toBe('green');

    // LIVE Weather card shows fused surface temp (3.2°C metric default) & PWS Rain badge
    SWMViewWeather.renderWeatherCard(fused, { isSimulationMode: false, now, timezone: 'UTC' });
    const weatherHtml = document.getElementById('local-conditions-container').innerHTML;
    expect(weatherHtml).toContain('PWS Rain');
    expect(weatherHtml).toContain('3.2°C');

    // SIM mode suppresses live PWS badge and keeps Open-Meteo value (8.5°C)
    SWMViewWeather.renderWeatherCard(fused, { isSimulationMode: true, now, timezone: 'UTC' });
    const simWeatherHtml = document.getElementById('local-conditions-container').innerHTML;
    expect(simWeatherHtml).not.toContain('PWS Rain');
    expect(simWeatherHtml).toContain('8.5°C');

    // Tactical HUD shows PWS: Rain in LIVE mode and suppresses in SIM mode
    const baseData = { kpIndex: 5.0, bt: 12, bz: -8, windSpeed: 550, windDensity: 10, auroraReachLat: 50, celestial: {} };
    renderTacticalHUD(baseData, null, 53.0, false, 'UTC', now, fused, null, null);
    expect(document.getElementById('tactical-hud-container').textContent).toContain('PWS: Rain');

    renderTacticalHUD(baseData, null, 53.0, true, 'UTC', now, fused, null, null);
    expect(document.getElementById('tactical-hud-container').textContent).not.toContain('PWS: Rain');
  });

  it('renders Backyard Weather & AQIN cards with dual rain, lightning, CO2/PM2.5, unit sync, and unconfigured/SIM states', () => {
    const now = new Date(1796566860 * 1000);
    const reading = parseEcowittPayload(hp2560Fixture, now);
    const pwsState = {
      reading,
      pressureTrend: { trend: 'rising', deltaHpa3h: 1.4 },
      isStale: false,
      configured: true,
    };
    const onUnitsChange = vi.fn();

    SWMViewPws.renderPwsOutdoorCard(pwsState, { isSimulationMode: false, timezone: 'UTC', onUnitsChange });
    SWMViewPws.renderPwsAqinCard(pwsState, { isSimulationMode: false, timezone: 'UTC', onUnitsChange });

    const outEl = document.getElementById('pws-outdoor-container');
    expect(outEl.textContent).toContain('WS90:');
    expect(outEl.textContent).toContain('WH40:');
    expect(outEl.textContent).toContain('4 today');
    expect(outEl.textContent).toContain('Rising');
    expect(outEl.textContent).toContain('3.28V');
    expect(outEl.textContent).toContain('2.9V');
    expect(outEl.textContent).toContain('1.5V');
    expect(outEl.textContent).toContain('4/5');

    expect(outEl.textContent).toContain('1011.4 hPa');

    // Toggle units -> Imperial switches pressure to inHg and triggers callback
    outEl.querySelector('[data-action="toggle-pws-units"]').click();
    expect(safeStorage.get('swm_weather_units')).toBe('imperial');
    expect(outEl.textContent).toContain('29.87 inHg');
    expect(onUnitsChange).toHaveBeenCalledWith(false);

    const aqinEl = document.getElementById('pws-aqin-container');
    expect(aqinEl.textContent).toContain('645 ppm');
    expect(aqinEl.textContent).toContain('6.2 µg/m³');
    expect(aqinEl.textContent).toContain('3.0 µg/m³');
    expect(aqinEl.textContent).toContain('4.0 µg/m³');
    expect(aqinEl.textContent).toContain('9.1 µg/m³');
    expect(aqinEl.textContent).toContain('AQI 14');
    expect(aqinEl.textContent).toContain('24h AQI 10');
    expect(aqinEl.textContent).toContain('68.7°F');
    expect(aqinEl.textContent).toContain('DC');

    // Battery-powered low AQIN shows 1/5 indicator cleanly
    SWMViewPws.renderPwsAqinCard({
      ...pwsState,
      reading: {
        ...reading,
        batteries: { ...reading.batteries, devices: { ...reading.batteries.devices, aqin: { isLow: true, isDc: false, kind: 'bars', bars: 1, label: '1/5' } } },
      },
    }, { isSimulationMode: false, timezone: 'UTC' });
    expect(aqinEl.textContent).toContain('1/5');

    // Unconfigured + SIM mode
    SWMViewPws.renderPwsOutdoorCard({ reading: null, configured: false }, { isSimulationMode: false });
    expect(outEl.textContent).toContain('Configure PWS');

    SWMViewPws.renderPwsAqinCard(pwsState, { isSimulationMode: true });
    expect(aqinEl.textContent).toContain('TEST MODE');
  });

  it('renders PWS Zones card with inline editable escaped labels, visibility persistence, and reset', () => {
    const now = new Date(1796566860 * 1000);
    const reading = parseEcowittPayload(hp2560Fixture, now);
    const pwsState = { reading, isStale: false, configured: true };

    SWMViewPwsZones.renderPwsZonesCard(pwsState, { isSimulationMode: false, timezone: 'UTC' });
    const el = document.getElementById('pws-zones-container');
    expect(el.textContent).toContain('Property Sensors (PWS)');
    expect(el.textContent).toContain('8× WH31E');
    expect(el.textContent).toContain('6× WH34');
    expect(el.textContent).toContain('1× Soil');
    expect(el.textContent).toContain('38%');
    expect(el.textContent).toContain('1.54V');
    expect(el.textContent).toContain('1.18V');
    expect(el.textContent).toContain('1.45V');
    expect(el.textContent).toContain('OK');
    expect(el.textContent).toContain('LOW');
    expect(el.textContent).toContain('2 Low');

    // 7–8 WH34 probes automatically switch WH34 grid to 4 columns
    const eightProbeState = {
      ...pwsState,
      reading: {
        ...reading,
        zones: {
          ...reading.zones,
          wh34: [
            ...reading.zones.wh34,
            { id: 'wh34_ch7', channel: 7, tempC: 5.2, battery: { isLow: false, label: '1.50V' } },
            { id: 'wh34_ch8', channel: 8, tempC: 6.8, battery: { isLow: false, label: '1.51V' } },
          ],
        },
      },
    };
    SWMViewPwsZones.renderPwsZonesCard(eightProbeState, { isSimulationMode: false, timezone: 'UTC' });
    expect(el.innerHTML).toContain('sm:grid-cols-4');
    SWMViewPwsZones.renderPwsZonesCard(pwsState, { isSimulationMode: false, timezone: 'UTC' });

    // Enter edit mode, customize ch1 with HTML chars (XSS safety check), hide ch2, and save
    el.querySelector('[data-action="toggle-zones-edit"]').click();
    const ch1Input = el.querySelector('[data-zone-label-id="wh31e_ch1"]');
    ch1Input.value = '<b>Observatory</b>';
    const ch2Check = el.querySelector('[data-zone-visible-id="wh31e_ch2"]');
    ch2Check.checked = false;
    el.querySelector('[data-action="save-zone-labels"]').click();

    const saved = safeStorage.getJson(PWS_CONFIG.LABELS_STORAGE_KEY);
    expect(saved.labels.wh31e_ch1).toBe('<b>Observatory</b>');
    expect(saved.hidden.wh31e_ch2).toBe(true);
    expect(el.querySelector('b')).toBeNull();
    expect(el.textContent).toContain('<b>Observatory</b>');
    expect(el.textContent).toContain('1 hidden channel');

    // Reset restores defaults
    el.querySelector('[data-action="toggle-zones-edit"]').click();
    el.querySelector('[data-action="reset-zone-labels"]').click();
    expect(safeStorage.getJson(PWS_CONFIG.LABELS_STORAGE_KEY)).toBeNull();
    expect(el.textContent).toContain('WH31E Ch 1');
  });
});
