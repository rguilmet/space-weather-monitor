import { describe, expect, it, vi } from 'vitest';
import {
  mergeKpGapBackfill,
  parseKp3DayForecastText,
  SWMModel,
} from '../src/models/swm-model.js';
import { generateKpBarChartSVG } from '../src/views/swm-charts.js';
import { SWMViewTelemetry } from '../src/views/swm-view-telemetry.js';

const SAMPLE_3DAY_TEXT = `:Product: Geomagnetic Forecast
:Issued: 2026 Dec 05 2205 UTC
# Prepared by the U.S. Dept. of Commerce, NOAA, Space Weather Prediction Center
#
NOAA Kp index forecast 06 Dec - 08 Dec
             Dec 06    Dec 07    Dec 08
00-03UT        3.00      2.67      2.00
03-06UT        3.67      5.33 (G1) 2.67
06-09UT        2.67      2.67      2.67
09-12UT        2.67      2.33      2.33
12-15UT        2.33      1.67      2.00
15-18UT        2.00      1.67      1.67
18-21UT        1.67      2.00      1.67
21-00UT        2.67      2.67      2.00
`;

describe('v8.16.1 Kp Chart UTC-Midnight Gap Resilience & 3-Day Text Backfill', () => {
  it('anchors generateKpBarChartSVG to real 3h slots during a 24h NOAA gap and renders dashed gap placeholders', () => {
    const gappedHistory = [
      ...Array.from({ length: 8 }, (_, i) => ({
        time: new Date(Date.UTC(2026, 11, 5, i * 3, 0, 0)),
        kp: i === 7 ? 3.33 : 2.0,
        observed: 'observed',
      })),
      // 2026-12-06 00:00Z..21:00Z completely missing (8 slots)
      ...Array.from({ length: 17 }, (_, i) => ({
        time: new Date(Date.UTC(2026, 11, 7, 0, 0, 0) + i * 3 * 3600000),
        kp: 2.67,
        observed: 'predicted',
      })),
    ];

    const now = new Date('2026-12-06T00:22:00Z');
    const html = generateKpBarChartSVG(gappedHistory, now, { latitude: 45, longitude: -70 }, 'UTC', 5);

    const wrap = document.createElement('div');
    wrap.innerHTML = html;

    expect(wrap.textContent).toContain('Dec 05 03:00 UTC');
    expect(wrap.textContent).toContain('Dec 08 00:00 UTC');
    expect(wrap.textContent).not.toContain('Dec 07 22:00');
    expect(wrap.querySelectorAll('.kp-bar').length).toBe(16); // 7 observed (slots 0..6) + 9 predicted (slots 15..23)
    expect(wrap.querySelectorAll('.kp-bar-gap').length).toBe(8); // slots 7..14 missing Dec 06
    expect(wrap.querySelectorAll('.kp-bar-hit').length).toBe(24);

    // Verify gap tooltip formatting via renderKpCard pointermove listener
    document.body.innerHTML = '<div id="kp-container"></div>';
    SWMViewTelemetry.renderKpCard(3.33, gappedHistory, 'live', now, null, {
      userLocation: { latitude: 45, longitude: -70 },
      timezone: 'UTC',
      geomagneticLat: 54,
    });
    const gapHit = document.querySelector('#kp-container .kp-bar-hit[data-kp-slot="7"]');
    expect(gapHit.getAttribute('data-kp-obs')).toBe('No NOAA data');
    gapHit.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    const tip = document.querySelector('#kp-container .kp-bar-tooltip');
    expect(tip.classList.contains('hidden')).toBe(false);
    expect(tip.textContent).toBe('No NOAA data • Dec 06 00:00 UTC');
  });

  it('parseKp3DayForecastText parses 24 slots, strips (G1) storm suffixes, and rolls Dec->Jan years', () => {
    const parsed = parseKp3DayForecastText(SAMPLE_3DAY_TEXT);
    expect(parsed.length).toBe(24);
    expect(parsed[0].time.toISOString()).toBe('2026-12-06T00:00:00.000Z');
    expect(parsed[0].kp).toBe(3.0);
    expect(parsed[0].observed).toBe('predicted');

    const stormSlot = parsed.find((d) => d.time.toISOString() === '2026-12-07T03:00:00.000Z');
    expect(stormSlot?.kp).toBe(5.33);

    const rolloverText = `:Product: Geomagnetic Forecast
:Issued: 2026 Dec 30 2205 UTC
NOAA Kp index forecast 31 Dec - 02 Jan
             Dec 31    Jan 01    Jan 02
00-03UT        2.00      4.67 (G1) 3.00
03-06UT        2.33      3.33      2.67
`;
    const rolled = parseKp3DayForecastText(rolloverText);
    expect(rolled.length).toBe(6);
    expect(rolled.map((d) => d.time.toISOString())).toEqual([
      '2026-12-31T00:00:00.000Z',
      '2026-12-31T03:00:00.000Z',
      '2027-01-01T00:00:00.000Z',
      '2027-01-01T03:00:00.000Z',
      '2027-01-02T00:00:00.000Z',
      '2027-01-02T03:00:00.000Z',
    ]);
    expect(rolled.find((d) => d.time.toISOString() === '2027-01-01T00:00:00.000Z')?.kp).toBe(4.67);
  });

  it('mergeKpGapBackfill fills missing 3h slots in order without overwriting primary entries', () => {
    const primary = [
      { time: new Date('2026-12-05T21:00:00Z'), kp: 3.33, observed: 'observed' },
      { time: new Date('2026-12-07T00:00:00Z'), kp: 4.0, observed: 'predicted' },
    ];
    const backfill = [
      { time: new Date('2026-12-06T00:00:00Z'), kp: 3.0, observed: 'predicted' },
      { time: new Date('2026-12-07T00:00:00Z'), kp: 1.0, observed: 'predicted' }, // must NOT overwrite primary 4.0
    ];
    const merged = mergeKpGapBackfill(primary, backfill);
    expect(merged.length).toBe(3);
    expect(merged.map((d) => [d.time.toISOString(), d.kp, d.observed])).toEqual([
      ['2026-12-05T21:00:00.000Z', 3.33, 'observed'],
      ['2026-12-06T00:00:00.000Z', 3.0, 'predicted'],
      ['2026-12-07T00:00:00.000Z', 4.0, 'predicted'],
    ]);
  });

  it('SWMModel.updateKpStream backfills gaps from 3-day text while preserving recent observed kpIndex and skips extra fetch when contiguous', async () => {
    const origFetch = globalThis.fetch;
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T00:22:00Z'));

    try {
      const gappedJson = [
        ...Array.from({ length: 8 }, (_, i) => ({
          time_tag: new Date(Date.UTC(2026, 11, 5, i * 3, 0, 0)).toISOString().slice(0, 19),
          kp: i === 7 ? 3.33 : 2.0,
          observed: 'observed',
        })),
        ...Array.from({ length: 17 }, (_, i) => ({
          time_tag: new Date(Date.UTC(2026, 11, 7, 0, 0, 0) + i * 3 * 3600000).toISOString().slice(0, 19),
          kp: 2.67,
          observed: 'predicted',
        })),
      ];

      let textCalls = 0;
      globalThis.fetch = vi.fn(async (url) => {
        if (url.includes('noaa-planetary-k-index-forecast.json')) {
          return { ok: true, status: 200, json: async () => gappedJson };
        }
        if (url.includes('3-day-geomag-forecast.txt')) {
          textCalls++;
          return { ok: true, status: 200, text: async () => SAMPLE_3DAY_TEXT };
        }
        return { ok: false, status: 404 };
      });

      const ok1 = await SWMModel.updateKpStream();
      expect(ok1).toBe(true);
      expect(textCalls).toBe(1);

      const vd1 = SWMModel.reconcileState(false);
      expect(vd1.kpIndex).toBe(3.33); // preserves recent observed Kp instead of backfilled predicted 3.00
      expect(vd1.kpAllData.length).toBe(33); // 8 + 8 (Dec 06 backfilled) + 17

      // Contiguous primary JSON skips 3-day text fetch completely
      const contiguousJson = Array.from({ length: 33 }, (_, i) => ({
        time_tag: new Date(Date.UTC(2026, 11, 5, 0, 0, 0) + i * 3 * 3600000).toISOString().slice(0, 19),
        kp: 2.33,
        observed: i <= 7 ? 'observed' : 'predicted',
      }));
      textCalls = 0;
      globalThis.fetch = vi.fn(async (url) => {
        if (url.includes('noaa-planetary-k-index-forecast.json')) {
          return { ok: true, status: 200, json: async () => contiguousJson };
        }
        if (url.includes('3-day-geomag-forecast.txt')) {
          textCalls++;
          return { ok: true, status: 200, text: async () => SAMPLE_3DAY_TEXT };
        }
        return { ok: false, status: 404 };
      });

      const ok2 = await SWMModel.updateKpStream();
      expect(ok2).toBe(true);
      expect(textCalls).toBe(0);
    } finally {
      vi.useRealTimers();
      globalThis.fetch = origFetch;
    }
  });
});
