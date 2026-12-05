import { describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config/swm-config.js';
import { CMEModel } from '../src/models/cme-model.js';
import { SWMSolarModel } from '../src/models/swm-model-solar.js';
import { generateChaserRating, parseOpenMeteoResponse } from '../src/models/swm-model-weather.js';
import { fetchWithTimeout } from '../src/utils/network.js';
import { SWMViewTelemetry } from '../src/views/swm-view-telemetry.js';

describe('Plan 4 Wave A (v8.13.0): CDR v2 Fixes F-1 through F-7', () => {
  it('F-1: SWMViewTelemetry.renderTacticalHUD appends Clears/Clear-til suffix using next12hClouds and clearing', () => {
    document.body.innerHTML = `
      <div id="aurora-status-card">
        <div id="tactical-hud-container"></div>
        <div id="cme-tactical-readout"></div>
      </div>
    `;

    const now = new Date('2026-12-05T20:00:00Z');
    const clearAt = new Date('2026-12-05T23:00:00Z');
    const cloudyAt = new Date('2026-12-06T03:00:00Z');
    const telemetry = { kpIndex: 2.0, bz: -1.0, bt: 5.0, windSpeed: 400, windDensity: 4.0, celestial: { isNight: true } };

    // Case 1: Cloudy now, clears via next12hClouds computation (without precomputed clearing)
    SWMViewTelemetry.renderTacticalHUD(telemetry, null, 54.0, false, 'UTC', now, {
      isStale: false,
      currentWeather: { cloud_cover: 75 },
      next12hClouds: [
        { time: new Date('2026-12-05T20:00:00Z'), cloud_cover: 75 },
        { time: clearAt, cloud_cover: 10 },
      ],
      rating: { status: 'red' },
    });
    expect(document.getElementById('tactical-hud-container').textContent).toContain('Sky: 75% Clouds • Clears ~23:00 UTC');

    // Case 2: Clear now, precomputed clearing CLEAR_UNTIL
    SWMViewTelemetry.renderTacticalHUD(telemetry, null, 54.0, false, 'UTC', now, {
      isStale: false,
      currentWeather: { cloud_cover: 5 },
      next12hClouds: [],
      clearing: { status: 'CLEAR_UNTIL', untilTime: cloudyAt, clearHours: 7 },
      rating: { status: 'green' },
    });
    expect(document.getElementById('tactical-hud-container').textContent).toContain('Sky: Clear (5%) • til ~03:00 UTC');
  });

  it('F-3: parseOpenMeteoResponse uses active 15m multi-model slot, circular wind mean, precip bump, and falls back to hourly when absent', () => {
    const now = new Date('2026-12-05T22:20:00Z');
    const m15Raw = {
      minutely_15: {
        time: ['2026-12-05T22:00', '2026-12-05T22:15', '2026-12-05T22:30'],
        cloud_cover_gfs_seamless: [0, 10, 80],
        cloud_cover_ecmwf_ifs025: [0, 30, 80],
        cloud_cover_icon_seamless: [0, 50, 80],
        cloud_cover_gem_seamless: [0, 20, 80],
        cloud_cover_low_gfs_seamless: [0, 10, 50],
        cloud_cover_low_ecmwf_ifs025: [0, 20, 50],
        wind_direction_10m_gfs_seamless: [180, 350, 180],
        wind_direction_10m_ecmwf_ifs025: [180, 10, 180],
        precipitation_gfs_seamless: [0, 0.2, 0],
        precipitation_ecmwf_ifs025: [0, 0.0, 0],
        precipitation_icon_seamless: [0, 0.3, 0],
        precipitation_gem_seamless: [0, 0.0, 0],
        weather_code_gfs_seamless: [0, 1, 3],
        weather_code_ecmwf_ifs025: [0, 2, 3],
        visibility_gfs_seamless: [16000, 15000, 9000],
      },
      hourly: {
        time: ['2026-12-05T22:00', '2026-12-05T23:00'],
        cloud_cover_gfs_seamless: [5, 5],
        cloud_cover_ecmwf_ifs025: [90, 90],
        temperature_2m_gfs_seamless: [6.0, 5.5],
        relative_humidity_2m_gfs_seamless: [82, 84],
        wind_speed_10m_gfs_seamless: [12, 10],
        precipitation_probability_gfs_seamless: [15, 20],
        weather_code_gfs_seamless: [1, 1],
      },
    };

    const parsedM15 = parseOpenMeteoResponse(m15Raw, now);
    const cw = parsedM15.currentWeather;
    expect(cw.nowcastCadence).toBe('15m');
    expect(cw.time.toISOString()).toBe('2026-12-05T22:15:00.000Z');
    expect(cw.model_count).toBe(4);
    expect(cw.cloud_cover).toBe(25); // median of [10, 20, 30, 50], not future 22:30 (80) or hourly
    expect(cw.cloud_cover_low).toBe(15);
    expect(cw.wind_direction_10m <= 1 || cw.wind_direction_10m >= 359).toBe(true); // circular mean of 350 and 10 -> ~0
    expect(cw.weather_code).toBe(51); // 2/4 models >= 0.1 mm precip -> Light Drizzle bump
    expect(cw.visibility).toBe(15000);

    // Falls back to hourly multi-model consensus when minutely_15 is omitted
    const { hourly } = m15Raw;
    const parsedHr = parseOpenMeteoResponse({ hourly }, now);
    expect(parsedHr.currentWeather.nowcastCadence).toBe('1h');
    expect(parsedHr.currentWeather.cloud_cover).toBe(47.5);
  });

  it('F-4: generateChaserRating rounds half-integer cloud medians cleanly', () => {
    const partial = generateChaserRating({ cloud_cover: 11.5, wind_speed_10m: 5 });
    expect(partial.status).toBe('yellow');
    expect(partial.description).toBe('Partial View Risk: 12% Cloud Cover.');

    const obscured = generateChaserRating({ cloud_cover: 62.5, wind_speed_10m: 5 });
    expect(obscured.status).toBe('red');
    expect(obscured.description).toBe('Obscured: 63% Cloud Cover.');
  });

  it('F-5: SWMSolarModel.updateSolarData returns failure boolean and CMEModel tracks lastFetchOk', async () => {
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
      expect(await SWMSolarModel.updateSolarData()).toBe(false);

      CMEModel.refreshSimulation(new Date(), false);
      const cmeFail = await CMEModel.updateData('DEMO_KEY');
      expect(cmeFail.lastFetchOk).toBe(false);

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [{ time_tag: '2026-12-05T20:00:00Z', energy: '0.1-0.8nm', flux: 2e-6 }],
      });
      expect(await SWMSolarModel.updateSolarData()).toBe(true);

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [],
      });
      const cmeOk = await CMEModel.updateData('DEMO_KEY');
      expect(cmeOk.lastFetchOk).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('F-6: LOCAL_WEATHER interval is reduced to a 30m+ safety fallback alongside rollover sync', () => {
    expect(CONFIG.REFRESH_RATES.LOCAL_WEATHER).toBeGreaterThanOrEqual(1800000);
  });

  it('F-7: fetchWithTimeout passes an AbortSignal, resolves on timely responses, and aborts stalled fetches', async () => {
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi.fn().mockImplementation((_url, init) => {
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        return Promise.resolve({ ok: true, status: 200 });
      });
      const res = await fetchWithTimeout('https://example.test/ok', {}, 200);
      expect(res.ok).toBe(true);

      globalThis.fetch = vi.fn().mockImplementation(
        (_url, init) =>
          new Promise((_, reject) => {
            init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
          })
      );
      await expect(fetchWithTimeout('https://example.test/hang', {}, 20)).rejects.toThrow(/timed out/i);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
