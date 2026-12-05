import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { WEATHER_CONFIG } from '../src/config/swm-config.js';
import {
  evaluateNwsDiscrepancy,
  generateChaserRating,
  normalizeManualSkyReport,
  parseNwsObservation,
  SWMWeatherModel,
} from '../src/models/swm-model-weather.js';
import { SWMViewTelemetry } from '../src/views/swm-view-telemetry.js';
import { SWMViewWeather } from '../src/views/swm-view-weather.js';

describe('Plan 4 Wave C (v8.15.0): NWS/METAR Ground Truth & Manual Sky Override', () => {
  it('parseNwsObservation parses cloudLayers, ceilingM, ageMin/isAged, and rejects stale or empty AWOS reports', () => {
    const now = new Date('2026-12-05T23:00:00Z');
    const rawFeature = {
      properties: {
        timestamp: '2026-12-05T22:39:00+00:00',
        textDescription: 'Cloudy and Windy',
        cloudLayers: [{ base: { unitCode: 'wmoUnit:m', value: 548.64 }, amount: 'OVC' }],
        presentWeather: [],
        visibility: { unitCode: 'wmoUnit:m', value: 16093.44 },
        temperature: { unitCode: 'wmoUnit:degC', value: 1 },
        rawMessage: 'METAR K8B0 052239Z AUTO 32017G25KT 10SM OVC018 01/M01 A2992',
      },
    };
    const meta = { stationId: 'K8B0', stationName: 'Sample Municipal Airport', distanceKm: 12.34 };
    const obs = parseNwsObservation(rawFeature, meta, now);

    expect(obs).not.toBeNull();
    expect(obs.stationId).toBe('K8B0');
    expect(obs.distanceKm).toBe(12.3);
    expect(obs.ageMin).toBe(21);
    expect(obs.isAged).toBe(false);
    expect(obs.cloudCode).toBe('OVC');
    expect(obs.cloudCoverPct).toBe(100);
    expect(obs.ceilingM).toBeCloseTo(548.64, 2);
    expect(obs.hasPrecip).toBe(false);

    // Aged >= 75m still returns up to 180m with isAged: true
    const aged = parseNwsObservation(
      { properties: { ...rawFeature.properties, timestamp: '2026-12-05T21:30:00Z' } },
      meta,
      now
    );
    expect(aged.ageMin).toBe(90);
    expect(aged.isAged).toBe(true);

    // > 180m stale observation returns null
    const stale = parseNwsObservation(
      { properties: { ...rawFeature.properties, timestamp: '2026-12-05T19:30:00Z' } },
      meta,
      now
    );
    expect(stale).toBeNull();

    // Empty AWOS report returns null so model falls back to next station
    const emptyAwos = parseNwsObservation(
      { properties: { timestamp: '2026-12-05T22:45:00Z', textDescription: '', cloudLayers: [], presentWeather: [] } },
      meta,
      now
    );
    expect(emptyAwos).toBeNull();
  });

  it('parseNwsObservation detects presentWeather precipitation/fog and infers cloudCoverPct from textDescription', () => {
    const now = new Date('2026-12-05T23:00:00Z');
    const drizzleObs = parseNwsObservation(
      {
        properties: {
          timestamp: '2026-12-05T22:50:00Z',
          textDescription: 'Light Drizzle and Fog',
          cloudLayers: [],
          presentWeather: [
            { intensity: 'light', modifier: null, weather: 'drizzle', rawString: '-DZ' },
            { intensity: null, modifier: null, weather: 'mist', rawString: 'BR' },
          ],
        },
      },
      { stationId: 'KPWM' },
      now
    );
    expect(drizzleObs.hasPrecip).toBe(true);
    expect(drizzleObs.hasFog).toBe(true);
    expect(drizzleObs.presentWeather).toEqual(['Light Drizzle', 'Mist']);

    const partlyObs = parseNwsObservation(
      {
        properties: {
          timestamp: '2026-12-05T22:50:00Z',
          textDescription: 'Partly Cloudy',
          cloudLayers: [],
          presentWeather: [],
        },
      },
      { stationId: 'KPWM' },
      now
    );
    expect(partlyObs.cloudCoverPct).toBe(40);
    expect(partlyObs.hasPrecip).toBe(false);
  });

  it('evaluateNwsDiscrepancy flags >= 35-pt cloud divergence and missed precipitation while staying quiet when aligned', () => {
    const spreadDiv = evaluateNwsDiscrepancy(
      { cloud_cover: 10, weather_code: 0 },
      { cloudCoverPct: 100, hasPrecip: false }
    );
    expect(spreadDiv.diverges).toBe(true);
    expect(spreadDiv.reason).toContain('heavier clouds');

    const precipDiv = evaluateNwsDiscrepancy(
      { cloud_cover: 90, weather_code: 3 },
      { cloudCoverPct: 95, hasPrecip: true }
    );
    expect(precipDiv.diverges).toBe(true);
    expect(precipDiv.reason).toContain('precipitation');

    const aligned = evaluateNwsDiscrepancy(
      { cloud_cover: 20, weather_code: 1 },
      { cloudCoverPct: 18, hasPrecip: false }
    );
    expect(aligned).toEqual({ diverges: false, reason: null });
  });

  it('generateChaserRating respects manual priority, fresh nearby METAR escalation, and ignores aged/distant stations', () => {
    const clearNwp = { cloud_cover: 5, wind_speed_10m: 8, weather_code: 0 };

    // Default NWP behavior unchanged
    expect(generateChaserRating(clearNwp).status).toBe('green');

    // Fresh nearby OVC escalates green -> yellow
    const lowCloudsRating = generateChaserRating(clearNwp, {
      observedStation: { stationId: 'K8B0', distanceKm: 18, isAged: false, hasPrecip: false, cloudCoverPct: 100, cloudCode: 'OVC' },
    });
    expect(lowCloudsRating.status).toBe('yellow');
    expect(lowCloudsRating.source).toBe('metar');
    expect(lowCloudsRating.description).toContain('K8B0 reports OVC');

    // Fresh nearby precip escalates to red
    const precipRating = generateChaserRating(clearNwp, {
      observedStation: { stationId: 'K8B0', distanceKm: 18, isAged: false, hasPrecip: true, textDescription: 'Light Drizzle', cloudCoverPct: 100 },
    });
    expect(precipRating.status).toBe('red');
    expect(precipRating.description).toContain('K8B0 METAR');

    // Aged or distant station does not override
    expect(
      generateChaserRating(clearNwp, {
        observedStation: { stationId: 'K8B0', distanceKm: 18, isAged: true, hasPrecip: true, cloudCoverPct: 100 },
      }).status
    ).toBe('green');
    expect(
      generateChaserRating(clearNwp, {
        observedStation: { stationId: 'KFAR', distanceKm: 150, isAged: false, hasPrecip: true, cloudCoverPct: 100 },
      }).status
    ).toBe('green');

    // Active manual report takes highest precedence even over METAR/NWP
    const now = new Date('2026-12-05T23:00:00Z');
    const manualRating = generateChaserRating(
      { cloud_cover: 95, wind_speed_10m: 8, weather_code: 3 },
      {
        observedStation: { stationId: 'K8B0', distanceKm: 10, isAged: false, hasPrecip: true, cloudCoverPct: 100 },
        manualReport: { presetId: 'clear', reportedAt: now, expiresAt: new Date(now.getTime() + 3600000) },
        now,
      }
    );
    expect(manualRating.status).toBe('green');
    expect(manualRating.source).toBe('manual');
    expect(manualRating.description).toBe('Manual Report: Clear Sky.');
  });

  it('normalizeManualSkyReport computes remainingMin and expires past the 2h TTL', () => {
    const start = new Date('2026-12-05T22:00:00Z');
    const raw = {
      presetId: 'partly',
      reportedAt: start.toISOString(),
      expiresAt: new Date(start.getTime() + WEATHER_CONFIG.MANUAL_SKY_TTL_MS).toISOString(),
    };
    const mid = new Date('2026-12-05T23:15:00Z');
    const active = normalizeManualSkyReport(raw, mid);
    expect(active).not.toBeNull();
    expect(active.shortLabel).toBe('Partly');
    expect(active.remainingMin).toBe(45);

    const expired = normalizeManualSkyReport(raw, new Date('2026-12-06T00:00:01Z'));
    expect(expired).toBeNull();
    expect(normalizeManualSkyReport({ presetId: 'bogus', reportedAt: start, expiresAt: new Date(start.getTime() + 60000) }, mid)).toBeNull();
  });

  it('SWMWeatherModel.updateData falls back across stations, caches per location, handles non-US 404, and resets on location change', async () => {
    const origFetch = globalThis.fetch;
    SWMWeatherModel.clearStationCache();

    const omPayload = {
      hourly: {
        time: ['2026-12-05T23:00', '2026-12-06T00:00'],
        cloud_cover_gfs_seamless: [5, 10],
        cloud_cover_ecmwf_ifs025: [5, 10],
        temperature_2m_gfs_seamless: [2, 1],
        relative_humidity_2m_gfs_seamless: [80, 82],
        wind_speed_10m_gfs_seamless: [10, 12],
        precipitation_probability_gfs_seamless: [0, 0],
        weather_code_gfs_seamless: [0, 0],
      },
    };

    try {
      let pointsCalls = 0;
      const freshIso = new Date(Date.now() - 10 * 60000).toISOString();

      globalThis.fetch = vi.fn(async (url, init) => {
        if (url.includes('open-meteo.com')) {
          return { ok: true, status: 200, json: async () => omPayload };
        }
        if (url.includes('api.weather.gov/points/45.0000,-70.0000')) {
          pointsCalls++;
          expect(init?.headers?.Accept).toBe('application/geo+json');
          expect(init?.headers?.['User-Agent']).toBeUndefined();
          return {
            ok: true,
            status: 200,
            json: async () => ({ properties: { observationStations: 'https://api.weather.gov/gridpoints/GYX/69,121/stations' } }),
          };
        }
        if (url.includes('/gridpoints/GYX/69,121/stations')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              features: [
                { geometry: { coordinates: [-70.2, 45.1] }, properties: { stationIdentifier: 'KEMPTY', name: 'Empty AWOS' } },
                { geometry: { coordinates: [-69.7, 44.6] }, properties: { stationIdentifier: 'KWVL', name: 'Backup Airport' } },
              ],
            }),
          };
        }
        if (url.includes('/stations/KEMPTY/observations/latest')) {
          return { ok: true, status: 200, json: async () => ({ properties: { timestamp: freshIso, textDescription: '', cloudLayers: [], presentWeather: [] } }) };
        }
        if (url.includes('/stations/KWVL/observations/latest')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              properties: { timestamp: freshIso, textDescription: 'Overcast', cloudLayers: [{ amount: 'OVC', base: { unitCode: 'wmoUnit:m', value: 600 } }] },
            }),
          };
        }
        if (url.includes('api.weather.gov/points/51.5000,-0.1200')) {
          pointsCalls++;
          return { ok: false, status: 404 };
        }
        return { ok: false, status: 500 };
      });

      const ok1 = await SWMWeatherModel.updateData({ latitude: 45.0, longitude: -70.0 });
      expect(ok1).toBe(true);
      const st1 = SWMWeatherModel.getState();
      expect(st1.nwsStatus).toBe('ok');
      expect(st1.observedStation.stationId).toBe('KWVL');
      expect(pointsCalls).toBe(1);

      // Second update at same location uses cached station list (no new /points call)
      await SWMWeatherModel.updateData({ latitude: 45.0, longitude: -70.0 });
      expect(pointsCalls).toBe(1);

      // Moving to non-US coordinates returns true (Open-Meteo succeeds), clears previous US station, and caches 404
      const okUk = await SWMWeatherModel.updateData({ latitude: 51.5, longitude: -0.12 });
      expect(okUk).toBe(true);
      expect(SWMWeatherModel.getState().nwsStatus).toBe('unsupported');
      expect(SWMWeatherModel.getState().observedStation).toBeNull();
      expect(pointsCalls).toBe(2);

      await SWMWeatherModel.updateData({ latitude: 51.5, longitude: -0.12 });
      expect(pointsCalls).toBe(2);
    } finally {
      globalThis.fetch = origFetch;
      SWMWeatherModel.clearStationCache();
    }
  });

  it('SWMViewWeather renders METAR row, toggles units, escapes XSS, operates Report Sky picker, and hides live ground truth in TEST mode', () => {
    document.body.innerHTML = '<div id="local-conditions-container"></div>';
    const container = document.getElementById('local-conditions-container');
    const now = new Date('2026-12-05T23:00:00Z');
    const onReportSky = vi.fn();

    const baseState = {
      isStale: false,
      currentWeather: {
        time: new Date('2026-12-05T22:45:00Z'),
        isLiveNowcast: true,
        nowcastCadence: '15m',
        temperature_2m: 2,
        relative_humidity_2m: 80,
        dew_point_2m: -1,
        wind_speed_10m: 10,
        wind_direction_10m: 320,
        weather_code: 0,
        precipitation_probability: 0,
        cloud_cover: 5,
        cloud_cover_low: 0,
        cloud_cover_mid: 0,
        cloud_cover_high: 5,
      },
      observedStation: {
        stationId: 'K8B0',
        stationName: '<img src=x onerror=alert(1)> Airport',
        distanceKm: 20,
        timestamp: new Date('2026-12-05T22:39:00Z'),
        ageMin: 21,
        isAged: false,
        textDescription: '<b>Overcast</b>',
        cloudCode: 'OVC',
        cloudCoverPct: 100,
        ceilingM: 548.64,
        cloudLayers: [{ amount: 'OVC', baseM: 548.64 }],
        hasPrecip: false,
        rawMessage: '<script>evil()</script>',
      },
      nwsDiscrepancy: { diverges: true, reason: 'Airport reports heavier clouds than forecast' },
      manualReport: null,
      rating: { status: 'yellow', description: 'Possible Low Clouds (K8B0 reports OVC).' },
      next12hClouds: [],
    };

    SWMViewWeather.renderWeatherCard(baseState, { isSimulationMode: false, timezone: 'UTC', now, onReportSky });
    const row = container.querySelector('.weather-metar-row');
    expect(row).not.toBeNull();
    expect(row.textContent).toContain('METAR K8B0 (20 km)');
    expect(row.textContent).toContain('OVC @ 550 m');
    expect(row.textContent).toContain('21m ago');
    expect(row.textContent).toContain('Diverges');
    expect(container.querySelector('img, script')).toBeNull();

    // Toggle to imperial units -> mi & ft
    container.querySelector('[data-action="toggle-weather-units"]').click();
    expect(container.querySelector('.weather-metar-row').textContent).toContain('12 mi');
    expect(container.querySelector('.weather-metar-row').textContent).toContain('1,800 ft');
    // Toggle back to metric so shared view state resets cleanly
    container.querySelector('[data-action="toggle-weather-units"]').click();

    // Open Report Sky picker, select Cloudy preset, then Auto
    container.querySelector('[data-action="toggle-sky-report"]').click();
    expect(container.querySelector('.manual-sky-picker')).not.toBeNull();
    container.querySelector('[data-action="set-manual-sky"][data-sky-preset="cloudy"]').click();
    expect(onReportSky).toHaveBeenCalledWith('cloudy');

    container.querySelector('[data-action="toggle-sky-report"]').click();
    container.querySelector('[data-action="clear-manual-sky"]').click();
    expect(onReportSky).toHaveBeenCalledWith(null);

    // Render with active manual report
    SWMViewWeather.renderWeatherCard(
      {
        ...baseState,
        manualReport: {
          presetId: 'cloudy',
          label: 'Overcast',
          shortLabel: 'Cloudy',
          status: 'red',
          icon: '☁️',
          description: 'Manual Report: Overcast Sky.',
          reportedAt: new Date('2026-12-05T22:50:00Z'),
          expiresAt: new Date('2026-12-06T00:50:00Z'),
          remainingMin: 110,
        },
        rating: { status: 'red', description: 'Manual Report: Overcast Sky.', source: 'manual' },
      },
      { isSimulationMode: false, timezone: 'UTC', now, onReportSky }
    );
    expect(container.textContent).toContain('Overcast (Reported)');
    expect(container.textContent).toContain('Forecast: 5% cloud');
    expect(container.textContent).toContain('Expires ~00:50 UTC');

    // TEST mode omits live METAR row and Report Sky controls
    SWMViewWeather.renderWeatherCard(baseState, { isSimulationMode: true, timezone: 'UTC', now, onReportSky });
    expect(container.querySelector('.weather-metar-row')).toBeNull();
    expect(container.querySelector('[data-action="toggle-sky-report"]')).toBeNull();
  });

  it('SWMViewTelemetry renders manual & diverging METAR HUD badges and CSP/sw.js include api.weather.gov', () => {
    document.body.innerHTML = `
      <div id="aurora-status-card">
        <div id="tactical-hud-container"></div>
        <div id="cme-tactical-readout"></div>
      </div>
    `;
    const now = new Date('2026-12-05T23:00:00Z');
    const telemetry = { kpIndex: 2, bz: -1, bt: 5, windSpeed: 400, windDensity: 4, celestial: { isNight: true } };

    SWMViewTelemetry.renderTacticalHUD(telemetry, null, 54, false, 'UTC', now, {
      isStale: false,
      currentWeather: { cloud_cover: 5 },
      observedStation: { stationId: 'K8B0', isAged: false, hasPrecip: false, cloudCode: 'OVC', cloudCoverPct: 100 },
      nwsDiscrepancy: { diverges: true },
      manualReport: null,
      rating: { status: 'yellow' },
    });
    expect(document.getElementById('tactical-hud-container').textContent).toContain('Sky: Clear (5%) • K8B0: OVC');

    SWMViewTelemetry.renderTacticalHUD(telemetry, null, 54, false, 'UTC', now, {
      isStale: false,
      currentWeather: { cloud_cover: 5 },
      manualReport: { shortLabel: 'Cloudy' },
      rating: { status: 'red' },
    });
    expect(document.getElementById('tactical-hud-container').textContent).toContain('Sky: Cloudy (Manual)');

    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('https://api.weather.gov');
    const sw = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(sw).toContain("'api.weather.gov'");
  });
});
