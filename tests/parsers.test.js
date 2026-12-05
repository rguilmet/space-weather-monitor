import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  calculateGeomagneticLatitude,
  calculateMagnetopauseDistance,
  parseKpPayload,
  parseSolarWindPayload,
} from '../src/models/swm-model.js';
import { parseRadioData, parseRegionData, parseXrayData } from '../src/models/swm-model-solar.js';
import { generateChaserRating, parseOpenMeteoResponse } from '../src/models/swm-model-weather.js';
import { parseUtcTimestamp } from '../src/utils/time.js';

function loadFixture(name) {
  return JSON.parse(readFileSync(resolve(process.cwd(), 'tests/fixtures', name), 'utf-8'));
}

describe('Phase 1 & Phase 2 upstream API parsers', () => {
  it('parses NOAA object-array Kp forecast and legacy array-of-arrays', () => {
    const liveKp = loadFixture('noaa_kp_forecast.json');
    const parsedLive = parseKpPayload(liveKp);
    expect(parsedLive.length).toBe(liveKp.length);
    expect(parsedLive[0].time instanceof Date).toBe(true);
    expect(Number.isNaN(parsedLive[0].time.getTime())).toBe(false);

    const legacyKp = [
      ['time_tag', 'kp', 'observed', 'noaa_scale'],
      ['2025-12-15 00:00:00', '3.33', 'observed', 'G0'],
    ];
    const parsedLegacy = parseKpPayload(legacyKp);
    expect(parsedLegacy).toHaveLength(1);
    expect(parsedLegacy[0].kp).toBeCloseTo(3.33);
    expect(parsedLegacy[0].time.toISOString()).toBe('2025-12-15T00:00:00.000Z');
  });

  it('parses ISO-8601 Z timestamps in solar wind without double-ZZ Invalid Date', () => {
    const wind = loadFixture('noaa_solar_wind.json');
    const parsed = parseSolarWindPayload(wind);
    expect(parsed).not.toBeNull();
    const lastRow = parsed.rows[parsed.rows.length - 1];
    const dt = parseUtcTimestamp(lastRow[parsed.idx.time]);
    expect(Number.isNaN(dt.getTime())).toBe(false);
    expect(dt.toISOString()).toBe(lastRow[parsed.idx.time].replace('.000Z', 'Z').replace('Z', '.000Z'));
  });

  it('filters GOES X-ray to 0.1-0.8nm band and skips 0.0 eclipse dropouts', () => {
    const xray = loadFixture('noaa_goes_xray.json');
    const parsed = parseXrayData(xray);
    expect(parsed).not.toBeNull();
    expect(parsed.history.every((pt) => pt.val > 0)).toBe(true);
    expect(parsed.currentFlux).toBeGreaterThan(0);
    expect(parsed.class).toMatch(/^[ABCMX]\d+\.\d$/);
  });

  it('filters solar regions to latest observed_date without multi-day inflation', () => {
    const regions = loadFixture('noaa_solar_regions.json');
    const parsed = parseRegionData(regions);
    expect(parsed).not.toBeNull();
    const allDaysSpots = regions.reduce((sum, r) => sum + (parseInt(r.number_spots, 10) || 0), 0);
    expect(parsed.count).toBeLessThan(allDaysSpots);
    expect(parsed.regions.length).toBeGreaterThan(0);
  });

  it('selects newest F10.7 entry from reverse-chronological feed', () => {
    const f107 = loadFixture('noaa_f107_flux.json');
    const parsed = parseRadioData(f107);
    expect(parsed).not.toBeNull();
    expect(parsed.timestamp.toISOString()).toBe('2026-12-04T22:00:00.000Z');
    expect(parsed.flux).toBe(124);
  });

  it('treats 0% cloud cover as green and parses Open-Meteo GMT time unambiguously', () => {
    const om = loadFixture('open_meteo_clear_sky.json');
    const parsed = parseOpenMeteoResponse(om, new Date('2026-12-05T00:15:00Z'));
    expect(parsed).not.toBeNull();
    expect(parsed.currentWeather.cloud_cover).toBe(0);
    expect(parsed.currentWeather.time.toISOString()).toBe('2026-12-05T00:00:00.000Z');
    const rating = generateChaserRating(parsed.currentWeather);
    expect(rating.status).toBe('green');
  });

  it('computes geomagnetic latitude and Shue magnetopause distance accurately', () => {
    const mlat = calculateGeomagneticLatitude(45.0, -70.0);
    expect(mlat).toBeGreaterThan(50);
    expect(mlat).toBeLessThan(60);
    const rmp = calculateMagnetopauseDistance(-12, 8.0);
    expect(rmp).toBeGreaterThan(5);
    expect(rmp).toBeLessThan(10);
  });
});
