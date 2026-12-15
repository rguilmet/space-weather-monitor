import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '../src/config/swm-config.js';
import { LAYOUT_STORAGE_KEY, createCardRegistry } from '../src/core/card-registry.js';
import { CMEModel } from '../src/models/cme-model.js';
import { generateScenarioTape, parseSolarWindPayload } from '../src/models/swm-model.js';
import { extractOvationProbability, parseHpiText } from '../src/models/swm-model-aurora.js';
import { computeSkyWatchEvents } from '../src/models/swm-model-astro-events.js';
import {
  BRIGHT_STARS,
  CONSTELLATIONS,
  computePlanetPositions,
  computeSkySnapshot,
  getHorizonAltitudeAt,
  parseHorizonProfileText,
  raDecToAltAz,
} from '../src/models/swm-model-sky.js';
import { CMEView, computeCmeRadarState } from '../src/views/cme-view.js';
import { SWMViewAstro, buildCelestialArcGeometry, buildSolarSeasonalArcs } from '../src/views/swm-view-astro.js';
import { SWMViewChrome } from '../src/views/swm-view-chrome.js';
import { SWMViewScope } from '../src/views/swm-view-scope.js';
import { SWMViewSky } from '../src/views/swm-view-sky.js';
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

function createMemoryStorage(initial = null) {
  const map = new Map();
  if (initial) {
    for (const [k, v] of Object.entries(initial)) {
      map.set(k, JSON.stringify(v));
    }
  }
  return {
    get: (k) => (map.has(k) ? map.get(k) : null),
    set: (k, v) => {
      map.set(k, String(v));
      return true;
    },
    remove: (k) => map.delete(k),
    getJson: (k, fb = null) => (map.has(k) ? JSON.parse(map.get(k)) : fb),
    setJson: (k, v) => {
      map.set(k, JSON.stringify(v));
      return true;
    },
  };
}

describe('v8.1.1 Regressions (CME Cycling, Card Migration, Version UI)', () => {
  it('CMEModel.cycleEvent cycles through activeThreats in LIVE mode without switching to TEST mode', async () => {
    const origFetch = globalThis.fetch;
    const mockRaw = [
      {
        activityID: 'CME-ALPHA',
        startTime: '2026-12-04T06:00:00Z',
        cmeAnalyses: [
          {
            isMostAccurate: true,
            speed: 950,
            latitude: 2,
            longitude: -3,
            halfAngle: 40,
            enlilList: [
              {
                kp_18: 5,
                kp_90: 7,
                impactList: [{ location: 'Earth', arrivalTime: '2026-12-06T06:00:00Z', isGlancingBlow: false }],
              },
            ],
          },
        ],
      },
      {
        activityID: 'CME-BETA',
        startTime: '2026-12-04T12:00:00Z',
        cmeAnalyses: [
          {
            isMostAccurate: true,
            speed: 780,
            latitude: 5,
            longitude: 12,
            halfAngle: 35,
            enlilList: [
              {
                kp_18: 4,
                kp_90: 5,
                impactList: [{ location: 'Earth', arrivalTime: '2026-12-07T00:00:00Z', isGlancingBlow: true }],
              },
            ],
          },
        ],
      },
    ];

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockRaw,
    });

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
    try {
      await CMEModel.updateData('TEST_KEY');
      const s0 = CMEModel.getState();
      expect(s0.isTestMode).toBe(false);
      expect(s0.visualTotal).toBe(2);
      const firstId = s0.currentRecord.activityID;

      CMEModel.cycleEvent(1);
      const s1 = CMEModel.getState();
      expect(s1.isTestMode).toBe(false);
      expect(s1.currentRecord.activityID).not.toBe(firstId);

      CMEModel.cycleEvent(-1);
      const s2 = CMEModel.getState();
      expect(s2.isTestMode).toBe(false);
      expect(s2.currentRecord.activityID).toBe(firstId);

      CMEModel.refreshSimulation(new Date('2026-12-05T12:00:00Z'), true);
      CMEModel.cycleEvent(1);
      const sTest = CMEModel.getState();
      expect(sTest.isTestMode).toBe(true);
    } finally {
      vi.useRealTimers();
      CMEModel.refreshSimulation(new Date(), false);
      globalThis.fetch = origFetch;
    }
  });

  it('createCardRegistry migrates legacy v8.0.0 saved layouts to auto-enable new default cards and persists manual opt-out', () => {
    const legacy14 = [
      'tactical-hud',
      'north-scope',
      'cme-radar',
      'kp',
      'bz',
      'bt',
      'density',
      'speed',
      'temp',
      'solar-cycle',
      'l1-transit',
      'local-weather',
      'sun',
      'moon',
    ];

    const storagePreset = createMemoryStorage({
      [LAYOUT_STORAGE_KEY]: { presetId: 'aurora-chase', order: legacy14, enabled: legacy14 },
    });
    const regPreset = createCardRegistry(storagePreset);
    expect(regPreset.getEnabledCardIds().has('aurora-power')).toBe(true);
    expect(regPreset.getEnabledCardIds().has('sky-watch')).toBe(true);

    const storageCustom = createMemoryStorage({
      [LAYOUT_STORAGE_KEY]: {
        presetId: 'custom',
        order: legacy14,
        enabled: ['tactical-hud', 'kp', 'sun'],
      },
    });
    const regCustom = createCardRegistry(storageCustom);
    expect(regCustom.getEnabledCardIds().has('aurora-power')).toBe(true);
    expect(regCustom.getEnabledCardIds().has('sky-watch')).toBe(true);

    expect(regCustom.toggleCard('aurora-power')).toBe(true);
    const regReloaded = createCardRegistry(storageCustom);
    expect(regReloaded.getEnabledCardIds().has('aurora-power')).toBe(false);
    expect(regReloaded.getEnabledCardIds().has('sky-watch')).toBe(true);
  });

  it('SWMViewChrome.renderVersion populates header badge and footer version with APP_VERSION', () => {
    document.body.innerHTML = '<span id="app-version-badge"></span><span id="footer-version"></span>';
    SWMViewChrome.renderVersion('UTC');
    expect(document.getElementById('app-version-badge').textContent).toBe(APP_VERSION);
    expect(document.getElementById('footer-version').textContent).toBe(APP_VERSION);
  });
});

describe('v8.1.2 Night Vision Fixed Footer Containment', () => {
  it('keeps #flight-deck-footer and #settings-modal outside #app-chassis so CSS filter does not unfix bottom controls', () => {
    const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const css = readFileSync(path.join(__dirname, '..', 'src', 'styles', 'main.css'), 'utf8');
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const chassis = doc.getElementById('app-chassis');
    const footer = doc.getElementById('flight-deck-footer');
    const modal = doc.getElementById('settings-modal');

    expect(chassis).not.toBeNull();
    expect(footer).not.toBeNull();
    expect(modal).not.toBeNull();
    expect(chassis.contains(footer)).toBe(false);
    expect(chassis.contains(modal)).toBe(false);
    expect(css).toContain('html.night-vision #flight-deck-footer');
  });

  it('wires #btn-open-guide inside #flight-deck-footer and #guide-modal outside #app-chassis with safe PDF/GitHub links', () => {
    const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const viteCfg = readFileSync(path.join(__dirname, '..', 'vite.config.js'), 'utf8');
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const chassis = doc.getElementById('app-chassis');
    const footer = doc.getElementById('flight-deck-footer');
    const guideBtn = doc.getElementById('btn-open-guide');
    const guideModal = doc.getElementById('guide-modal');
    const pdfLink = doc.getElementById('link-guide-pdf');
    const mdLink = doc.getElementById('link-guide-md');

    expect(footer.contains(guideBtn)).toBe(true);
    expect(guideModal).not.toBeNull();
    expect(guideModal.tagName).toBe('DIALOG');
    expect(chassis.contains(guideModal)).toBe(false);
    expect(pdfLink?.getAttribute('href')).toBe('./USER_GUIDE.pdf');
    expect(pdfLink?.getAttribute('target')).toBe('_blank');
    expect(pdfLink?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(mdLink?.getAttribute('href')).toBe('https://github.com/rguilmet/space-weather-monitor/blob/main/doc/USER_GUIDE.md');
    expect(mdLink?.getAttribute('target')).toBe('_blank');
    expect(mdLink?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(viteCfg).toContain('USER_GUIDE.pdf');
  });
});

describe('v8.2.0 Card Reordering, Section Grouping & 3x3/2x2 Grid Balance', () => {
  it('groups interleaved saved layouts into hero -> grid -> astro and keeps moveCard strictly adjacent within section', () => {
    const interleaved = [
      'sun',
      'kp',
      'tactical-hud',
      'aurora-power',
      'moon',
      'bz',
      'north-scope',
      'local-weather',
      'sky-watch',
    ];
    const storage = createMemoryStorage({
      [LAYOUT_STORAGE_KEY]: {
        presetId: 'custom',
        order: interleaved,
        enabled: interleaved,
      },
    });

    const reg = createCardRegistry(storage);
    const cards = reg.getCards();
    const sections = cards.map((c) => c.section);
    // Sections must be strictly contiguous: hero*, grid*, astro*, panorama*
    const firstGrid = sections.indexOf('grid');
    const lastGrid = sections.lastIndexOf('grid');
    const firstAstro = sections.indexOf('astro');
    const lastAstro = sections.lastIndexOf('astro');
    const firstPanorama = sections.indexOf('panorama');
    expect(sections.slice(0, firstGrid).every((s) => s === 'hero')).toBe(true);
    expect(sections.slice(firstGrid, lastGrid + 1).every((s) => s === 'grid')).toBe(true);
    expect(sections.slice(firstAstro, lastAstro + 1).every((s) => s === 'astro')).toBe(true);
    expect(sections.slice(firstPanorama).every((s) => s === 'panorama')).toBe(true);

    // Moving hero or panorama cards is disallowed
    expect(reg.moveCard('tactical-hud', 1)).toBe(false);
    expect(reg.moveCard('sky-panorama', -1)).toBe(false);

    // Adjacent move within grid shifts by exactly 1 slot without jumping into hero or astro
    const gridBefore = reg
      .getCards()
      .filter((c) => c.section === 'grid')
      .map((c) => c.id);
    const secondId = gridBefore[1];
    expect(reg.moveCard(secondId, -1)).toBe(true);
    const gridAfter = reg
      .getCards()
      .filter((c) => c.section === 'grid')
      .map((c) => c.id);
    expect(gridAfter[0]).toBe(secondId);
    expect(gridAfter[1]).toBe(gridBefore[0]);
  });

  it('index.html uses 3-column telemetry grid (9 cards) and 2-column wide astro/local grid (8 cards)', () => {
    const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const doc = new DOMParser().parseFromString(html, 'text/html');

    const cardGrid = doc.getElementById('card-grid');
    const astroGrid = doc.getElementById('astro-grid');

    expect(cardGrid.className).toContain('lg:grid-cols-3');
    expect(cardGrid.className).not.toContain('2xl:grid-cols-4');
    expect(cardGrid.querySelectorAll('[data-card-id]').length).toBe(9);

    expect(astroGrid.className).toContain('lg:grid-cols-2');
    expect(astroGrid.className).not.toContain('xl:grid-cols-3');
    const astroIds = [...astroGrid.querySelectorAll('[data-card-id]')].map((el) => el.getAttribute('data-card-id'));
    expect(astroIds).toEqual(['sun', 'moon', 'local-weather', 'radar-sat', 'sky-watch', 'pws-outdoor', 'pws-zones', 'pws-aqin']);

    const panoramaSection = doc.getElementById('panorama-section');
    const panoramaCard = doc.getElementById('sky-panorama-container');
    expect(panoramaSection).not.toBeNull();
    expect(panoramaCard.getAttribute('data-card-id')).toBe('sky-panorama');
    expect(panoramaCard.className).toContain('w-full');
  });

  it('SWMViewChrome.renderCardsManager renders section headers and boundary-disables move buttons cleanly', () => {
    document.body.innerHTML = '<select id="preset-select"></select><div id="cards-manager-list"></div>';
    const reg = createCardRegistry(createMemoryStorage());
    SWMViewChrome.renderCardsManager(reg);

    const listEl = document.getElementById('cards-manager-list');
    expect(listEl.querySelectorAll('[data-card-section]').length).toBe(4);
    // Hero and panorama cards must not have move buttons
    expect(listEl.querySelector('[data-card-move="tactical-hud"]')).toBeNull();
    expect(listEl.querySelector('[data-card-move="sky-panorama"]')).toBeNull();

    const gridCards = reg.getCards().filter((c) => c.section === 'grid');
    const firstGridUp = listEl.querySelector(`[data-card-move="${gridCards[0].id}"][data-delta="-1"]`);
    const lastGridDown = listEl.querySelector(`[data-card-move="${gridCards[gridCards.length - 1].id}"][data-delta="1"]`);
    expect(firstGridUp.disabled).toBe(true);
    expect(lastGridDown.disabled).toBe(true);
  });
});

describe('v8.2.1 Real Celestial Diurnal Arcs', () => {
  it('buildCelestialArcGeometry models lower winter sun vs higher summer sun and places nighttime sun below horizon', () => {
    const loc = { latitude: 45, longitude: -75 };
    const winter = buildCelestialArcGeometry('sun', new Date('2026-12-21T17:00:00Z'), loc);
    const summer = buildCelestialArcGeometry('sun', new Date('2026-06-21T17:00:00Z'), loc);

    expect(winter.peakAltDeg).toBeGreaterThan(19);
    expect(winter.peakAltDeg).toBeLessThan(24);
    expect(summer.peakAltDeg).toBeGreaterThan(66);
    expect(summer.peakAltDeg).toBeLessThan(71);
    expect(winter.maxScaleDeg).toBe(90);
    expect(summer.maxScaleDeg).toBe(90);
    expect(winter.peakY).toBeGreaterThan(summer.peakY);
    expect(winter.abovePath).toContain('M ');
    expect(winter.belowPath).toContain('M ');
    expect(winter.abovePath).not.toContain('A 48 48');

    const seasonal = buildSolarSeasonalArcs(new Date('2026-12-05T15:00:00Z'), loc);
    expect(seasonal.map((s) => s.id)).toEqual(['high', 'equinox', 'low']);
    expect(seasonal[0].peakAltDeg).toBeGreaterThan(seasonal[1].peakAltDeg);
    expect(seasonal[1].peakAltDeg).toBeGreaterThan(seasonal[2].peakAltDeg);
    expect(seasonal[0].peakY).toBeLessThan(seasonal[1].peakY);
    expect(seasonal[1].peakY).toBeLessThan(seasonal[2].peakY);

    const southSeasonal = buildSolarSeasonalArcs(new Date('2026-12-05T15:00:00Z'), { latitude: -45, longitude: 170 });
    expect(southSeasonal).toHaveLength(3);
    expect(southSeasonal[0].peakAltDeg).toBeGreaterThan(southSeasonal[2].peakAltDeg);

    const nightSun = buildCelestialArcGeometry('sun', new Date('2026-12-05T05:00:00Z'), loc);
    expect(nightSun.nowAltDeg).toBeLessThan(0);
    expect(nightSun.nowY).toBeGreaterThan(nightSun.horizonY);

    const moon = buildCelestialArcGeometry('moon', new Date('2026-12-05T14:00:00Z'), loc);
    expect(Number.isFinite(moon.nowX)).toBe(true);
    expect(Number.isFinite(moon.nowY)).toBe(true);
    expect(Number.isFinite(moon.peakAltDeg)).toBe(true);
    expect(Boolean(moon.abovePath || moon.belowPath)).toBe(true);
  });

  it('SWMViewAstro renders the expanded 420x155 real-arc SVG with Peak pill moved to header', () => {
    document.body.innerHTML = '<div id="sun-container"></div><div id="moon-container"></div>';
    const data = {
      celestial: {
        sunAltitude: 18.2,
        moonAltitude: 22.4,
        moonIllumination: 0.35,
        moonPhaseName: 'Waning Crescent',
        moonPhaseIcon: '🌘',
        times: {},
      },
    };
    const now = new Date('2026-12-05T15:00:00Z');
    SWMViewAstro.renderSunCard(data, 'live', now, { userLocation: { latitude: 45, longitude: -75 } });
    SWMViewAstro.renderMoonCard(data, 'live', now, { userLocation: { latitude: 45, longitude: -75 } });

    const sunEl = document.getElementById('sun-container');
    const moonEl = document.getElementById('moon-container');
    expect(sunEl.innerHTML).toContain('viewBox="0 0 420 155"');
    expect(moonEl.innerHTML).toContain('viewBox="0 0 420 155"');
    expect(sunEl.querySelector('svg').textContent).not.toContain('Peak');
    expect(moonEl.querySelector('svg').textContent).not.toContain('Peak');
    expect(sunEl.textContent).toContain('Peak ');
    expect(sunEl.textContent).toContain('Noon:');
    expect(moonEl.textContent).toContain('Peak ');
    expect(sunEl.innerHTML).not.toContain('A 48 48');
    expect(moonEl.innerHTML).not.toContain('A 48 48');
    expect(sunEl.innerHTML).toContain('>S</text>');
    expect(moonEl.innerHTML).toContain('>S</text>');
    expect(sunEl.querySelectorAll('.solar-ref-arc')).toHaveLength(3);
    expect(sunEl.querySelector('.solar-ref-high')).not.toBeNull();
    expect(sunEl.querySelector('.solar-ref-equinox')).not.toBeNull();
    expect(sunEl.querySelector('.solar-ref-low')).not.toBeNull();
    expect(moonEl.querySelectorAll('.solar-ref-arc')).toHaveLength(0);
    expect(sunEl.querySelectorAll('.celestial-grid-el')).toHaveLength(6);
    expect(sunEl.querySelectorAll('.celestial-grid-az')).toHaveLength(9);
    expect(moonEl.querySelectorAll('.celestial-grid-el')).toHaveLength(6);
    expect(moonEl.querySelectorAll('.celestial-grid-az')).toHaveLength(9);
  });
});

describe('v8.3.0 Sky Panorama (Planets, Stars & Custom Horizon)', () => {
  it('raDecToAltAz places Polaris near observer latitude and due North', () => {
    const pos = raDecToAltAz(37.954, 89.264, new Date('2026-12-05T03:00:00Z'), 45, -75);
    expect(Math.abs(pos.altitude - 45)).toBeLessThan(1.5);
    expect(pos.azimuth < 3 || pos.azimuth > 357).toBe(true);
  });

  it('computePlanetPositions returns finite coordinates for all 7 planets', () => {
    const planets = computePlanetPositions(new Date('2026-12-05T03:00:00Z'), { latitude: 45, longitude: -75 });
    expect(planets.map((p) => p.name)).toEqual([
      'Mercury',
      'Venus',
      'Mars',
      'Jupiter',
      'Saturn',
      'Uranus',
      'Neptune',
    ]);
    for (const p of planets) {
      expect(Number.isFinite(p.altitude)).toBe(true);
      expect(Number.isFinite(p.azimuth)).toBe(true);
      expect(p.altitude).toBeGreaterThanOrEqual(-90);
      expect(p.altitude).toBeLessThanOrEqual(90);
      expect(p.azimuth).toBeGreaterThanOrEqual(0);
      expect(p.azimuth).toBeLessThan(360);
    }
  });

  it('getHorizonAltitudeAt interpolates & wraps around 360 deg and parseHorizonProfileText parses Stellarium & JSON', () => {
    const bins = Array(72).fill(0);
    bins[71] = 20; // 355 deg
    bins[0] = 10; // 0 deg
    expect(getHorizonAltitudeAt(bins, 357.5)).toBeCloseTo(15, 5);

    const stellariumTxt = '# Sample horizon\n0 10\n90 30\n180 10\n270 20\n';
    const parsedTxt = parseHorizonProfileText(stellariumTxt);
    expect(parsedTxt).toHaveLength(72);
    expect(parsedTxt[0]).toBe(10);
    expect(parsedTxt[18]).toBe(30); // bin 18 = 90 deg

    const parsedJson = parseHorizonProfileText(JSON.stringify({ bins }));
    expect(parsedJson).toHaveLength(72);
    expect(parsedJson[71]).toBe(20);
  });

  it('computeSkySnapshot marks low planets obstructed behind a raised horizon mask', () => {
    const date = new Date('2026-12-05T03:00:00Z');
    const loc = { latitude: 45, longitude: -75 };
    const openSnap = computeSkySnapshot(date, loc, Array(72).fill(0));
    const raisedSnap = computeSkySnapshot(date, loc, Array(72).fill(45));

    const aboveOpen = openSnap.planets.filter((p) => p.altitude > 0 && p.altitude < 45);
    expect(aboveOpen.length).toBeGreaterThan(0);
    expect(aboveOpen.every((p) => p.isObstructed === false)).toBe(true);

    const matchedRaised = aboveOpen.map((p) => raisedSnap.planets.find((r) => r.id === p.id));
    expect(matchedRaised.every((p) => p.isObstructed === true)).toBe(true);
  });

  it('SWMViewSky.renderSkyPanoramaCard renders panorama SVG, compass controls, and reacts to N click without inline handlers', () => {
    document.body.innerHTML = '<div id="sky-panorama-container" data-card-id="sky-panorama"></div>';
    const container = document.getElementById('sky-panorama-container');

    SWMViewSky.renderSkyPanoramaCard(new Date('2026-12-05T15:00:00Z'), { latitude: 45, longitude: -75 });
    expect(container.innerHTML).toContain('viewBox="0 0 1100 270"');
    expect(container.innerHTML).not.toContain('onclick=');
    expect(container.querySelector('[data-sky-action="toggle-editor"]')).not.toBeNull();
    expect(container.textContent).toContain('Sun');
    expect(container.textContent).toContain('Moon');

    const northBtn = container.querySelector('[data-sky-az="0"]');
    expect(northBtn).not.toBeNull();
    northBtn.click();
    expect(container.textContent).toContain('0° N');
  });
});

describe('v8.3.2 18-Constellation Catalog & Daylight Visibility', () => {
  it('validates all 18 constellations and verifies every stick-figure vertex exists in BRIGHT_STARS', () => {
    expect(CONSTELLATIONS.length).toBeGreaterThanOrEqual(18);
    const starIds = new Set(BRIGHT_STARS.map((s) => s.id));
    for (const c of CONSTELLATIONS) {
      expect(c.lines.length).toBeGreaterThan(0);
      for (const [a, b] of c.lines) {
        expect(starIds.has(a)).toBe(true);
        expect(starIds.has(b)).toBe(true);
      }
    }
  });

  it('renders readable daylight star opacity, constellation labels, and toggle-constellations behavior', () => {
    document.body.innerHTML = '<div id="sky-panorama-container" data-card-id="sky-panorama"></div>';
    const container = document.getElementById('sky-panorama-container');

    // Daytime 15:00 UTC at 45N, -75W (10:00 EST) -> Ursa Major / Ursa Minor / Cassiopeia high toward North
    SWMViewSky.renderSkyPanoramaCard(new Date('2026-12-05T15:00:00Z'), { latitude: 45, longitude: -75 });
    const northBtn = container.querySelector('[data-sky-az="0"]');
    northBtn.click();

    const starDots = [...container.querySelectorAll('.sky-star-dot')];
    expect(starDots.length).toBeGreaterThan(5);
    const maxStarOpacity = Math.max(...starDots.map((el) => parseFloat(el.getAttribute('opacity'))));
    expect(maxStarOpacity).toBeGreaterThanOrEqual(0.4);

    const labelsBefore = container.querySelectorAll('.sky-constellation-label');
    expect(labelsBefore.length).toBeGreaterThan(0);

    const toggleBtn = container.querySelector('[data-sky-action="toggle-constellations"]');
    expect(toggleBtn).not.toBeNull();
    toggleBtn.click();
    expect(container.querySelectorAll('.sky-constellation-label').length).toBe(0);

    // Toggle back on
    container.querySelector('[data-sky-action="toggle-constellations"]').click();
    expect(container.querySelectorAll('.sky-constellation-label').length).toBeGreaterThan(0);
  });
});

describe('v8.4.0 CME Radar Lifecycle, Plasma Shell, Guides & Bullseye', () => {
  it('computeCmeRadarState classifies PRE_ERUPTION, IN_TRANSIT, IMPACTING, and PASSED accurately', () => {
    const rec = {
      activityID: '2026-11-12T01:53:00-CME-001',
      startTime: '2026-11-12T02:00:00Z',
      arrivalTime: '2026-11-14T02:00:00Z',
      completionTime: '2026-11-14T20:00:00Z',
      impactType: 'DIRECT',
    };

    const pre = computeCmeRadarState(rec, new Date('2026-11-11T18:00:00Z'));
    expect(pre.phase).toBe('PRE_ERUPTION');
    expect(pre.showShockwave).toBe(false);

    const transit = computeCmeRadarState(rec, new Date('2026-11-13T02:00:00Z'));
    expect(transit.phase).toBe('IN_TRANSIT');
    expect(transit.showShell).toBe(true);
    expect(transit.showShockwave).toBe(false);
    expect(transit.transitProgress).toBeCloseTo(0.5, 4);

    const impact = computeCmeRadarState(rec, new Date('2026-11-14T08:00:00Z'));
    expect(impact.phase).toBe('IMPACTING');
    expect(impact.showShell).toBe(true);
    expect(impact.showShockwave).toBe(true);

    const stale = computeCmeRadarState(rec, new Date('2026-12-05T14:00:00Z'));
    expect(stale.phase).toBe('PASSED');
    expect(stale.showShell).toBe(false);
    expect(stale.showShockwave).toBe(false);
  });

  it('CMEView.render renders shell/uncertainty/guides/bullseye in transit, pulses shockwaves on impact, clears stale waves, and renders only Earth-directed ghosts', () => {
    document.body.innerHTML = `
      <div id="radar-ecliptic">
        <div id="stars-ecliptic"></div>
        <div id="cme-radar-hud"></div>
        <div id="cme-target-bullseye"></div>
        <svg id="svg-ecliptic">
          <path id="magnetotail-ecliptic"/><path id="bowshock-ecliptic" class="bowshock-path"/>
        </svg>
      </div>
      <div id="radar-meridional">
        <div id="stars-meridional"></div>
        <svg id="svg-meridional">
          <path id="magnetotail-meridional"/><path id="bowshock-meridional" class="bowshock-path"/>
        </svg>
      </div>
      <div id="cme-intel-panel"></div>
    `;

    const primary = {
      activityID: 'CME-PRIMARY',
      startTime: '2026-12-04T00:00:00Z',
      arrivalTime: '2026-12-06T00:00:00Z',
      completionTime: '2026-12-06T18:00:00Z',
      impactType: 'DIRECT',
      speed: 920,
      geometry: { latitude: -4, longitude: 6, halfAngle: 35 },
      forecast: { kpMin: 5, kpMax: 7 },
    };
    const concurrentHit = {
      activityID: 'CME-FOLLOWUP',
      startTime: '2026-12-04T12:00:00Z',
      arrivalTime: '2026-12-06T12:00:00Z',
      completionTime: '2026-12-07T06:00:00Z',
      impactType: 'GLANCING',
      geometry: { latitude: 10, longitude: -8, halfAngle: 30 },
    };
    const concurrentMiss = {
      activityID: 'CME-FARSIDE-MISS',
      startTime: '2026-12-04T06:00:00Z',
      arrivalTime: '2026-12-06T06:00:00Z',
      completionTime: '2026-12-06T12:00:00Z',
      impactType: 'MISS',
      geometry: { latitude: 40, longitude: 140, halfAngle: 25 },
    };

    const masterList = [primary, concurrentHit, concurrentMiss];

    // 1. IN_TRANSIT
    CMEView.render(
      { currentRecord: primary, unifiedMasterList: masterList, overrideTime: new Date('2026-12-05T00:00:00Z') },
      { magnetopauseDist: 8.5, windSpeed: 450 }
    );
    expect(document.querySelectorAll('#svg-ecliptic .cme-shell-path').length).toBe(1);
    expect(document.querySelectorAll('#svg-ecliptic .cme-uncertainty-band').length).toBe(1);
    expect(document.querySelectorAll('#svg-ecliptic .radar-guides').length).toBe(1);
    expect(document.querySelectorAll('#svg-ecliptic .parker-spiral').length).toBe(4);
    expect(document.querySelectorAll('#svg-ecliptic .shockwave-ring').length).toBe(0);
    expect(document.getElementById('cme-radar-hud').textContent).toContain('IN TRANSIT');
    expect(document.getElementById('cme-target-bullseye').innerHTML).toContain('Sun → Earth Hit Cone');
    // Only Earth-directed follow-up ghost is drawn (far-side MISS excluded)
    expect(document.querySelectorAll('#svg-ecliptic .ghost-transit-arc').length).toBe(1);

    // 2. IMPACTING
    CMEView.render(
      { currentRecord: primary, unifiedMasterList: masterList, overrideTime: new Date('2026-12-06T04:00:00Z') },
      { magnetopauseDist: 6.2, windSpeed: 880 }
    );
    expect(document.querySelectorAll('#svg-ecliptic .shockwave-ring').length).toBe(3);
    expect(document.getElementById('cme-radar-hud').textContent).toContain('IMPACTING NOW');

    // 3. PASSED (20 days later) -> zero shockwaves, zero stale shell
    CMEView.render(
      { currentRecord: primary, unifiedMasterList: [], overrideTime: new Date('2026-12-26T00:00:00Z') },
      { magnetopauseDist: 10.0, windSpeed: 390 }
    );
    expect(document.querySelectorAll('#svg-ecliptic .shockwave-ring').length).toBe(0);
    expect(document.querySelectorAll('#svg-ecliptic .cme-shell-path').length).toBe(0);
    expect(document.getElementById('cme-radar-hud').textContent).toContain('PAST EVENT');
  });

  it('places #cme-target-bullseye and #cme-radar-hud in #cme-radar-bridge between radar views instead of overlapping #radar-ecliptic', () => {
    const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ecliptic = doc.getElementById('radar-ecliptic');
    const bridge = doc.getElementById('cme-radar-bridge');
    const bullseye = doc.getElementById('cme-target-bullseye');
    const hud = doc.getElementById('cme-radar-hud');
    const geo = doc.getElementById('cme-radar-geo');

    expect(bridge).not.toBeNull();
    expect(ecliptic.contains(bullseye)).toBe(false);
    expect(ecliptic.contains(hud)).toBe(false);
    expect(bridge.contains(bullseye)).toBe(true);
    expect(bridge.contains(hud)).toBe(true);
    expect(bridge.contains(geo)).toBe(true);
  });
});
