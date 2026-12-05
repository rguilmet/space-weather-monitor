import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { generateScenarioTape, parseSolarWindPayload } from '../src/models/swm-model.js';
import { extractOvationProbability, parseHpiText } from '../src/models/swm-model-aurora.js';
import { computeSkyWatchEvents } from '../src/models/swm-model-astro-events.js';
import { SWMViewAstro } from '../src/views/swm-view-astro.js';
import { SWMViewScope } from '../src/views/swm-view-scope.js';
import { computeFlareDialCoords, downsampleMinMax } from '../src/views/swm-view-telemetry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.join(__dirname, 'fixtures');

describe('Phase 3 Physics & Visual Precision', () => {
  it('downsampleMinMax preserves sharp southward Bz spikes inside dense buckets', () => {
    const dense = Array.from({ length: 600 }, () => 2.0);
    dense[253] = -24.5;
    dense[254] = 8.0;

    const sampled = downsampleMinMax(dense, 150);
    expect(sampled.length).toBeLessThanOrEqual(300);
    expect(Math.min(...sampled)).toBe(-24.5);
    expect(Math.max(...sampled)).toBe(8.0);
  });

  it('computeFlareDialCoords maps 0%, 50%, and 100% along a left-to-right semicircle', () => {
    const left = computeFlareDialCoords(1e-8); // 0%
    expect(left.pct).toBeCloseTo(0, 5);
    expect(left.ax).toBeCloseTo(left.cx - left.r, 5);
    expect(left.ay).toBeCloseTo(left.cy, 5);

    const mid = computeFlareDialCoords(Math.pow(10, -5.5)); // 50%
    expect(mid.pct).toBeCloseTo(50, 5);
    expect(mid.ax).toBeCloseTo(mid.cx, 5);
    expect(mid.ay).toBeCloseTo(mid.cy - mid.r, 5);

    const right = computeFlareDialCoords(1e-3); // 100%
    expect(right.pct).toBeCloseTo(100, 5);
    expect(right.ax).toBeCloseTo(right.cx + right.r, 5);
    expect(right.ay).toBeCloseTo(right.cy, 5);
  });

  it('SWMViewScope.render plots YOU marker in geomagnetic latitude (°M) with display flex', () => {
    document.body.innerHTML = `
      <div id="stars-horizon"></div>
      <div id="horizon-grid"></div>
      <div id="ui-curtain"></div>
      <div id="ui-moon-veil"></div>
      <div id="ui-daylight-veil"></div>
      <div id="north-scope-header"></div>
      <div id="ui-view-label"></div>
      <div id="ui-you-marker" style="display:none"></div>
    `;

    SWMViewScope.render(
      { kpIndex: 4.5, auroraReachLat: 56.0, celestial: { sunAltitude: -25, moonAltitude: -10, moonIllumination: 0.1 } },
      { latitude: 43.65, longitude: -79.38 },
      54.2,
    );

    const marker = document.getElementById('ui-you-marker');
    expect(marker.style.display).toBe('flex');
    expect(marker.textContent).toBe('YOU (54.2°M)');
  });

  it('SWMViewAstro renders hemisphere-aware center horizon labels (S in North, N in South)', () => {
    document.body.innerHTML = '<div id="sun-container"></div><div id="moon-container"></div>';
    const baseData = {
      celestial: {
        sunAltitude: -15,
        moonAltitude: 22,
        moonIllumination: 0.4,
        moonPhaseName: 'First Quarter',
        moonPhaseIcon: '🌓',
        times: {},
      },
    };

    SWMViewAstro.renderSunCard(baseData, 'live', new Date('2026-12-05T12:00:00Z'), {
      userLocation: { latitude: 45, longitude: -75 },
    });
    SWMViewAstro.renderMoonCard(baseData, 'live', new Date('2026-12-05T12:00:00Z'), {
      userLocation: { latitude: 45, longitude: -75 },
    });
    expect(document.getElementById('sun-container').innerHTML).toContain('>S</text>');
    expect(document.getElementById('moon-container').innerHTML).toContain('>S</text>');

    SWMViewAstro.renderSunCard(baseData, 'live', new Date('2026-12-05T12:00:00Z'), {
      userLocation: { latitude: -43.5, longitude: 172.6 },
    });
    SWMViewAstro.renderMoonCard(baseData, 'live', new Date('2026-12-05T12:00:00Z'), {
      userLocation: { latitude: -43.5, longitude: 172.6 },
    });
    expect(document.getElementById('sun-container').innerHTML).toContain('>N</text>');
    expect(document.getElementById('moon-container').innerHTML).toContain('>N</text>');
  });

  it('generateScenarioTape is deterministic, models hot sheath + cold ejecta, and parseSolarWindPayload extracts propagated_time_tag', () => {
    const cme = {
      activityID: '2026-12-05T06:00:00-CME-001',
      startTime: '2026-12-05T06:00:00Z',
      arrivalTime: '2026-12-07T06:00:00Z',
      impactType: 'DIRECT',
      speed: 1100,
    };

    const tapeA = generateScenarioTape(cme);
    const tapeB = generateScenarioTape(cme);
    expect(tapeA.length).toBeGreaterThan(100);
    expect(tapeA).toEqual(tapeB);

    const arrivalMs = new Date(cme.arrivalTime).getTime();
    const sheathPt = tapeA.find((p) => p.timestamp >= arrivalMs + 30 * 60000);
    const ejectaPt = tapeA.find((p) => p.timestamp >= arrivalMs + 5 * 3600000);
    expect(sheathPt.data.temp).toBeGreaterThan(300000);
    expect(ejectaPt.data.temp).toBeLessThan(80000);

    const payload = [
      ['time_tag', 'speed', 'bz', 'bt', 'density', 'temperature', 'propagated_time_tag'],
      ['2026-12-05 12:00:00.000', '520', '-9.2', '12.1', '11.4', '210000', '2026-12-05 12:48:00.000'],
    ];
    const parsed = parseSolarWindPayload(payload);
    expect(parsed.idx.propagatedTime).toBe(6);
    expect(parsed.rows[0][parsed.idx.propagatedTime]).toBe('2026-12-05 12:48:00.000');
  });
});

describe('Phase 3 New Modular Cards (HPI/OVATION & Sky Watch)', () => {
  it('parseHpiText parses live NOAA HPI fixture and extractOvationProbability handles negative longitude wrap and poleward horizon', () => {
    const hpiText = readFileSync(path.join(FIXTURES_DIR, 'noaa_hpi.txt'), 'utf8');
    const hpi = parseHpiText(hpiText);
    expect(hpi).not.toBeNull();
    expect(hpi.history.length).toBe(15);
    expect(hpi.latest.northGw).toBeGreaterThan(0);
    expect(hpi.latest.southGw).toBeGreaterThan(0);
    expect(hpi.latest.obsTime).toBeInstanceOf(Date);

    const ovation = JSON.parse(readFileSync(path.join(FIXTURES_DIR, 'noaa_ovation_sample.json'), 'utf8'));
    const north = extractOvationProbability(ovation, 45, -70);
    expect(north.overheadPct).toBe(12);
    expect(north.horizonPct).toBe(28);

    const south = extractOvationProbability(ovation, -45, 150);
    expect(south.overheadPct).toBe(5);
    expect(south.horizonPct).toBe(22);
  });

  it('computeSkyWatchEvents detects Geminids active on 2026-12-05 and computes upcoming Moon extremes', () => {
    const now = new Date('2026-12-05T12:00:00Z');
    const events = computeSkyWatchEvents(now, { latitude: 43.65, longitude: -79.38 });

    expect(events.showers.length).toBe(3);
    const geminids = events.showers.find((s) => s.name === 'Geminids');
    expect(geminids).toBeDefined();
    expect(geminids.status).toBe('ACTIVE NOW');
    expect(geminids.zhr).toBe(120);
    expect(events.nextNewMoon).toBeInstanceOf(Date);
    expect(events.nextFullMoon).toBeInstanceOf(Date);
    expect(events.darkWindow.start).toBeInstanceOf(Date);
    expect(events.darkWindow.end).toBeInstanceOf(Date);
  });
});
