import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildBasemapTileUrl,
  buildIemTileUrl,
  buildNexradFrames,
  buildRainViewerTileUrl,
  buildReferenceOverlayTileUrl,
  latLonToTileViewport,
  parseRainViewerPayload,
  selectGoesSector,
  SWMRadarModel,
} from '../src/models/swm-model-radar.js';
import { SWMViewRadar, RADAR_PREFS_STORAGE_KEY } from '../src/views/swm-view-radar.js';
import { DEFAULT_CARDS, createCardRegistry } from '../src/core/card-registry.js';

const rainViewerFixture = JSON.parse(
  fs.readFileSync(path.resolve('tests/fixtures/rainviewer_sample.json'), 'utf8')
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
    expect(html).toContain('https://cdn.star.nesdis.noaa.gov');
    expect(html).toContain('https://server.arcgisonline.com');
    expect(html).not.toContain('cartocdn.com');

    for (const rel of ['src/models/swm-model-radar.js', 'src/views/swm-view-radar.js']) {
      const lines = fs.readFileSync(path.resolve(rel), 'utf8').split(/\r?\n/).length;
      expect(lines, `${rel} has ${lines} lines`).toBeLessThan(460);
    }
  });
});
