import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildBasemapTileUrl,
  buildIemTileUrl,
  buildNexradFrames,
  buildRainViewerTileUrl,
  buildRealEarthTileUrl,
  buildReferenceOverlayTileUrl,
  findNearestIrFrame,
  latLonToTileViewport,
  parseRainViewerPayload,
  parseRealEarthTimesPayload,
  projectLatLonToViewportOffset,
  selectGoesSector,
  SWMRadarModel,
} from '../src/models/swm-model-radar.js';
import { SWMViewRadar, RADAR_PREFS_STORAGE_KEY } from '../src/views/swm-view-radar.js';
import { layoutMetarPins } from '../src/views/swm-view-radar-metar.js';
import { DEFAULT_CARDS, createCardRegistry } from '../src/core/card-registry.js';

const rainViewerFixture = JSON.parse(
  fs.readFileSync(path.resolve('tests/fixtures/rainviewer_sample.json'), 'utf8')
);
const realEarthFixture = JSON.parse(
  fs.readFileSync(path.resolve('tests/fixtures/realearth_goes_times_sample.json'), 'utf8')
);

describe('Plan 6 Wave A (v8.18.0): Keyless Weather Radar & GOES Satellite Card', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = `<div id="astro-grid"><div id="radar-sat-container" data-card-id="radar-sat" class="h-full min-h-card"></div></div>`;
    SWMViewRadar.resetForTest();
  });

  afterEach(() => {
    SWMViewRadar.resetForTest();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('computes accurate Web Mercator 3x3 and expanded 5x3 viewports with bounds and antimeridian wrap', () => {
    const ne = latLonToTileViewport(45.0, -70.0, 6, 3, 3);
    expect(ne.z).toBe(6);
    expect(ne.cols).toBe(3);
    expect(ne.rows).toBe(3);
    expect(ne.tiles).toHaveLength(9);
    // Center tile at z=6 for (45, -70) is (19, 23)
    const center = ne.tiles.find((t) => t.col === 1 && t.row === 1);
    expect(center).toEqual({ col: 1, row: 1, x: 19, y: 23, z: 6 });
    expect(ne.gridWidthPx).toBe(768);

    const expanded = latLonToTileViewport(47.6, -122.3, 6, 5, 3);
    expect(expanded.cols).toBe(5);
    expect(expanded.tiles).toHaveLength(15);
    expect(expanded.gridWidthPx).toBe(1280);

    // Antimeridian wrap & zoom clamping (MAX_ZOOM capped at Z7 for RainViewer free tier)
    const wrap = latLonToTileViewport(-33.9, 179.9, 99, 3, 3);
    expect(wrap.z).toBe(7);
    expect(wrap.tiles.every((t) => t.x >= 0 && t.x < 128)).toBe(true);
    expect(buildBasemapTileUrl(19, 23, 6)).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/6/23/19'
    );
    expect(buildReferenceOverlayTileUrl(19, 23, 6)).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/6/23/19'
    );
    expect(buildIemTileUrl('goes-east-ir-4km-900913', 19, 23, 6, 123)).toBe(
      'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/goes-east-ir-4km-900913/6/19/23.png?t=123'
    );
    expect(buildRainViewerTileUrl('https://tilecache.rainviewer.com', '/v2/radar/abc', 19, 23, 6)).toBe(
      'https://tilecache.rainviewer.com/v2/radar/abc/256/6/19/23/2/1_1.png'
    );
  });

  it('selects appropriate GOES-19 / GOES-18 sector and IEM IR layer by hemisphere', () => {
    const ne = selectGoesSector(45.0, -70.0);
    expect(ne.isNorthAmerica).toBe(true);
    expect(ne.satellite).toBe('GOES19');
    expect(ne.sector).toBe('ne');
    expect(ne.iemIrLayer).toBe('goes-east-ir-4km-900913');
    expect(ne.geoColorStaticUrl).toBe('https://cdn.star.nesdis.noaa.gov/GOES19/ABI/SECTOR/ne/GEOCOLOR/600x600.jpg');

    const pnw = selectGoesSector(47.6, -122.3);
    expect(pnw.isNorthAmerica).toBe(true);
    expect(pnw.satellite).toBe('GOES18');
    expect(pnw.sector).toBe('pnw');
    expect(pnw.iemIrLayer).toBe('goes-west-ir-4km-900913');

    const europe = selectGoesSector(51.5, -0.1);
    expect(europe.isNorthAmerica).toBe(false);
  });

  it('parses RainViewer fixture safely, rejects untrusted hosts, and updates SWMRadarModel cleanly', async () => {
    const untrusted = parseRainViewerPayload({
      host: 'https://evil.example.com',
      radar: { past: [{ time: 1796565600, path: '/v2/radar/abc' }] },
    });
    expect(untrusted.host).toBe('https://tilecache.rainviewer.com');
    expect(untrusted.frames).toHaveLength(1);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => rainViewerFixture,
    });
    const origFetch = globalThis.fetch;
    globalThis.fetch = fetchMock;

    try {
      const ok = await SWMRadarModel.updateData();
      expect(ok).toBe(true);
      const st = SWMRadarModel.getState();
      expect(st.isStale).toBe(false);
      expect(st.frames).toHaveLength(5);
      expect(st.latestFrame.path).toBe('/v2/radar/5e6ed3bf6847');

      fetchMock.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });
      const failOk = await SWMRadarModel.updateData();
      expect(failOk).toBe(false);
      expect(SWMRadarModel.getState().isStale).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
    }

    const nexrad = buildNexradFrames(new Date('2026-12-06T12:00:00Z'));
    expect(nexrad).toHaveLength(11);
    expect(nexrad[0].layer).toBe('nexrad-n0q-900913-m50m');
    expect(nexrad[10].layer).toBe('nexrad-n0q-900913');
  });

  it('renders all 4 layer modes, Option 1 Expand toggle, zoom/playback controls, SIM pause, and XSS escaping', () => {
    vi.useFakeTimers();
    const onRefresh = vi.fn();
    const baseState = {
      host: 'https://tilecache.rainviewer.com',
      frames: parseRainViewerPayload(rainViewerFixture).frames,
      latestFrame: parseRainViewerPayload(rainViewerFixture).frames[4],
      isStale: false,
    };
    const renderOpts = {
      location: { latitude: 45.0, longitude: -70.0, name: '<img src=x onerror=alert(1)>' },
      timezone: 'UTC',
      isSimulationMode: false,
      now: new Date('2026-12-06T13:50:00Z'),
      onRefresh,
    };

    SWMViewRadar.renderRadarCard(baseState, renderOpts);
    const container = document.getElementById('radar-sat-container');
    expect(container.querySelector('.radar-sat-card')).not.toBeNull();
    expect(container.querySelector('img[onerror]')).toBeNull();
    expect(container.querySelector('#radar-viewport').getAttribute('data-grid-cols')).toBe('3');
    expect(container.querySelectorAll('img.radar-precip-tile')).toHaveLength(9);
    expect(container.querySelectorAll('img.radar-ref-tile')).toHaveLength(9);

    // Option 1 Expand toggle adds lg:col-span-2 and expands to 5x3 grid + persists
    container.querySelector('#btn-radar-expand').click();
    expect(container.classList.contains('lg:col-span-2')).toBe(true);
    expect(container.querySelector('#radar-viewport').getAttribute('data-grid-cols')).toBe('5');
    expect(container.querySelectorAll('img.radar-precip-tile')).toHaveLength(15);
    expect(container.querySelectorAll('img.radar-ref-tile')).toHaveLength(15);
    expect(JSON.parse(localStorage.getItem(RADAR_PREFS_STORAGE_KEY)).expanded).toBe(true);

    // Playback steps through frames on interval
    expect(container.querySelector('#radar-frame-step').textContent).toBe('5/5');
    container.querySelector('#btn-radar-play').click();
    vi.advanceTimersByTime(600);
    expect(container.querySelector('#radar-frame-step').textContent).toBe('1/5');

    // Opacity & Zoom controls reflect Z6 -> Z5 and cap cleanly at Z7
    expect(container.querySelector('#btn-radar-opacity').textContent).toBe('Opac 72%');
    expect(container.querySelector('#radar-zoom-badge').textContent).toBe('Z6');
    container.querySelector('#btn-radar-zoom-in').click();
    expect(container.querySelector('#radar-zoom-badge').textContent).toBe('Z7');
    expect(container.querySelector('#btn-radar-zoom-in').disabled).toBe(true);
    container.querySelector('#btn-radar-zoom-out').click();
    container.querySelector('#btn-radar-zoom-out').click();
    expect(container.querySelector('#radar-viewport').getAttribute('data-zoom')).toBe('5');
    expect(container.querySelector('#radar-zoom-badge').textContent).toBe('Z5');

    // Switch to GOES Sector mode and toggle GeoColor <-> Band 13 + Loop
    container.querySelector('[data-radar-layer="goes-sector"]').click();
    expect(container.querySelector('#goes-sector-img').getAttribute('src')).toContain('/SECTOR/ne/GEOCOLOR/600x600.jpg');
    container.querySelector('#btn-goes-product').click();
    expect(container.querySelector('#goes-sector-img').getAttribute('src')).toContain('/SECTOR/ne/13/600x600.jpg');
    container.querySelector('#btn-goes-loop').click();
    expect(container.querySelector('#goes-sector-img').getAttribute('src')).toContain('GOES19-NE-13-600x600.gif');

    // Refresh button invokes callback
    container.querySelector('#btn-radar-refresh').click();
    expect(onRefresh).toHaveBeenCalledTimes(1);

    // SIM mode pauses live overlays cleanly
    SWMViewRadar.renderRadarCard(baseState, { ...renderOpts, isSimulationMode: true });
    expect(container.textContent).toContain('PAUSED IN SIM MODE');
  });

  it('registers radar-sat in astro section, enforces strict CSP in index.html, and keeps modules under 460 LOC', () => {
    const entry = DEFAULT_CARDS.find((c) => c.id === 'radar-sat');
    expect(entry).toMatchObject({ id: 'radar-sat', section: 'astro', category: 'local-weather', defaultEnabled: true });

    const reg = createCardRegistry();
    expect(reg.getEnabledCardIds().has('radar-sat')).toBe(true);

    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    expect(html).toContain("script-src 'self'");
    expect(html).toContain('https://api.rainviewer.com');
    expect(html).toContain('https://tilecache.rainviewer.com');
    expect(html).toContain('https://mesonet.agron.iastate.edu');
    expect(html).toContain('https://realearth.ssec.wisc.edu');
    expect(html).toContain('https://cdn.star.nesdis.noaa.gov');
    expect(html).toContain('https://server.arcgisonline.com');
    expect(html).not.toContain('cartocdn.com');

    for (const rel of ['src/models/swm-model-radar.js', 'src/views/swm-view-radar.js', 'src/views/swm-view-radar-metar.js']) {
      const lines = fs.readFileSync(path.resolve(rel), 'utf8').split(/\r?\n/).length;
      expect(lines, `${rel} has ${lines} lines`).toBeLessThan(460);
    }
  });

  it('Plan 6 Wave B: parses RealEarth GOES IR loops, projects METAR pins, animates GOES IR, and renders click-to-inspect popovers', async () => {
    vi.useFakeTimers();
    const irFrames = parseRealEarthTimesPayload(realEarthFixture, 'G19-ABI-CONUS-BAND13', 6, 2);
    expect(irFrames).toHaveLength(6);
    expect(irFrames[5].day).toBe('20261206');
    expect(irFrames[5].hms).toBe('185118');
    expect(buildRealEarthTileUrl(irFrames[5].product, irFrames[5].day, irFrames[5].hms, 19, 23, 6)).toBe(
      'https://realearth.ssec.wisc.edu/tiles/G19-ABI-CONUS-BAND13/20261206/185118/6/19/23.png'
    );

    const nearest = findNearestIrFrame(irFrames, irFrames[2].epochSec + 60);
    expect(nearest.hms).toBe(irFrames[2].hms);

    const vp = latLonToTileViewport(45.0, -70.0, 6, 3, 3);
    const samePt = projectLatLonToViewportOffset(45.0, -70.0, vp);
    expect(samePt).toEqual({ dxPx: 0, dyPx: 0 });
    const eastPt = projectLatLonToViewportOffset(45.0, -69.0, vp);
    expect(eastPt.dxPx).toBeGreaterThan(0);

    // Parallel fetch in SWMRadarModel populates both RainViewer and RealEarth frames
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockImplementation(async (url) => {
      if (String(url).includes('realearth.ssec.wisc.edu')) {
        return { ok: true, status: 200, json: async () => realEarthFixture };
      }
      return { ok: true, status: 200, json: async () => rainViewerFixture };
    });
    try {
      const ok = await SWMRadarModel.updateData({ latitude: 45.0, longitude: -70.0 });
      expect(ok).toBe(true);
      const st = SWMRadarModel.getState();
      expect(st.irSource).toBe('RealEarth');
      expect(st.irFrames.length).toBeGreaterThan(1);
    } finally {
      globalThis.fetch = origFetch;
    }

    const metarStations = [
      {
        stationId: 'KPWM',
        stationName: '<script>evil()</script>Portland Intl',
        lat: 44.8,
        lon: -70.2,
        distanceKm: 27.4,
        cloudCode: 'CLR',
        cloudCoverPct: 0,
        ceilingM: null,
        textDescription: 'Clear',
        presentWeather: [],
        hasPrecip: false,
        tempC: 2,
        visibilityM: 16093,
        ageMin: 12,
      },
      {
        stationId: 'KLEW',
        stationName: 'Auburn/Lewiston',
        lat: 45.1,
        lon: -69.9,
        distanceKm: 13.8,
        cloudCode: 'OVC',
        cloudCoverPct: 100,
        ceilingM: 900,
        textDescription: 'Overcast',
        presentWeather: ['Light Rain'],
        hasPrecip: true,
        tempC: 1,
        visibilityM: 8000,
        ageMin: 18,
      },
    ];

    const state = {
      host: 'https://tilecache.rainviewer.com',
      frames: parseRainViewerPayload(rainViewerFixture).frames,
      latestFrame: parseRainViewerPayload(rainViewerFixture).frames[4],
      irFrames,
      irSource: 'RealEarth',
      isStale: false,
    };

    SWMViewRadar.renderRadarCard(state, {
      location: { latitude: 45.0, longitude: -70.0, name: 'Test Site' },
      timezone: 'UTC',
      isSimulationMode: false,
      now: new Date('2026-12-06T18:55:00Z'),
      observedStations: metarStations,
      isMetric: false,
    });

    const container = document.getElementById('radar-sat-container');
    // METAR pins render on viewport and open click-to-inspect popover with XSS escaping
    const pins = container.querySelectorAll('[data-metar-id]');
    expect(pins).toHaveLength(2);
    container.querySelector('[data-metar-id="KPWM"]').click();
    const pop = container.querySelector('#radar-metar-popover');
    expect(pop).not.toBeNull();
    expect(pop.textContent).toContain('KPWM');
    expect(pop.textContent).toContain('Portland Intl');
    expect(pop.querySelector('script')).toBeNull();
    container.querySelector('#btn-metar-popover-close').click();
    expect(container.querySelector('#radar-metar-popover')).toBeNull();

    // METAR toggle hides pins and persists preference
    container.querySelector('#btn-radar-metar').click();
    expect(container.querySelectorAll('[data-metar-id]')).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(RADAR_PREFS_STORAGE_KEY)).showMetar).toBe(false);

    // Switch to GOES IR layer: animated playback steps RealEarth IR tiles in place
    container.querySelector('[data-radar-layer="ir"]').click();
    expect(container.querySelector('#radar-frame-step').textContent).toBe('6/6');
    const firstTileBefore = container.querySelector('img.radar-ir-tile').getAttribute('src');
    expect(firstTileBefore).toContain('realearth.ssec.wisc.edu/tiles/G19-ABI-CONUS-BAND13/20261206/185118/');
    container.querySelector('#btn-radar-play').click();
    vi.advanceTimersByTime(600);
    expect(container.querySelector('#radar-frame-step').textContent).toBe('1/6');
    const firstTileAfter = container.querySelector('img.radar-ir-tile').getAttribute('src');
    expect(firstTileAfter).not.toBe(firstTileBefore);
  });

  it('v8.21.2: expands viewport to fill card, eliminates base-tile seams, and anti-collides METAR pills with leader lines', () => {
    // 1. Unit test: 3 clustered stations right on top of the user's site (0, 0)
    const clustered = [
      { st: { stationId: 'KIZG', cloudCode: 'CLR' }, offset: { dxPx: -12, dyPx: -18 } },
      { st: { stationId: 'KPWM', cloudCode: 'CLR' }, offset: { dxPx: 14, dyPx: 6 } },
      { st: { stationId: 'KSFM', cloudCode: 'SCT' }, offset: { dxPx: -4, dyPx: 14 } },
    ];
    const placed = layoutMetarPins(clustered, { maxDx: 230, maxDy: 124 });
    expect(placed).toHaveLength(3);

    // None of the placed pills may overlap the user's site exclusion box at (0, 0)
    for (const p of placed) {
      const overlapsSite = Math.abs(p.labelX) < 55 && Math.abs(p.labelY) < 32;
      expect(overlapsSite, `${p.st.stationId} at (${p.labelX},${p.labelY}) overlaps site`).toBe(false);
      expect(p.needsLeader).toBe(true);
    }

    // No pair of placed pills may overlap each other
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const overlapsPeer = Math.abs(a.labelX - b.labelX) < 62 && Math.abs(a.labelY - b.labelY) < 24;
        expect(overlapsPeer, `${a.st.stationId} overlaps ${b.st.stationId}`).toBe(false);
      }
    }

    // 2. DOM integration: SVG leader lines, station dots, flex-1 viewport, and seamless radar-base-tile class
    const state = {
      host: 'https://tilecache.rainviewer.com',
      frames: parseRainViewerPayload(rainViewerFixture).frames,
      latestFrame: parseRainViewerPayload(rainViewerFixture).frames[4],
      irFrames: [],
      irSource: 'IEM',
      isStale: false,
    };
    const nearbyStations = [
      { stationId: 'KIZG', stationName: 'Fryeburg', lat: 43.99, lon: -70.95, distanceKm: 35, cloudCode: 'CLR', cloudCoverPct: 0, textDescription: 'Clear', ageMin: 10 },
      { stationId: 'KPWM', stationName: 'Portland', lat: 43.65, lon: -70.31, distanceKm: 26, cloudCode: 'CLR', cloudCoverPct: 0, textDescription: 'Clear', ageMin: 12 },
      { stationId: 'KSFM', stationName: 'Sanford', lat: 43.39, lon: -70.71, distanceKm: 38, cloudCode: 'SCT', cloudCoverPct: 40, textDescription: 'Partly Cloudy', ageMin: 15 },
    ];
    SWMViewRadar.renderRadarCard(state, {
      location: { latitude: 43.73, longitude: -70.62, name: 'Test Site' },
      timezone: 'UTC',
      isSimulationMode: false,
      now: new Date('2026-12-06T18:55:00Z'),
      observedStations: nearbyStations,
      isMetric: false,
    });

    const container = document.getElementById('radar-sat-container');
    const viewport = container.querySelector('#radar-viewport');
    expect(viewport.className).toContain('flex-1');
    expect(viewport.className).toContain('min-h-[270px]');
    expect(container.querySelectorAll('img.radar-base-tile').length).toBe(9);
    expect(container.querySelectorAll('svg.radar-metar-leaders line').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.radar-metar-dot').length).toBeGreaterThan(0);
  });
});
