import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATUS_COLORS } from '../src/config/swm-config.js';
import { buildLiveCmeList, selectStrategicHudCme } from '../src/models/cme-model.js';
import { computeSkyWatchEvents } from '../src/models/swm-model-astro-events.js';
import { computeSkySnapshot } from '../src/models/swm-model-sky.js';
import { computeClearingSummary, generateChaserRating, parseOpenMeteoResponse } from '../src/models/swm-model-weather.js';
import { CMEView } from '../src/views/cme-view.js';
import { generateKpBarChartSVG, generateSparklineSVG } from '../src/views/swm-charts.js';
import { SWMViewAstro, computeMoonFreeDarkWindow } from '../src/views/swm-view-astro.js';
import { SWMViewAstroEvents } from '../src/views/swm-view-astro-events.js';
import { SWMViewAurora } from '../src/views/swm-view-aurora.js';
import { SWMViewChrome } from '../src/views/swm-view-chrome.js';
import { SWMViewScope } from '../src/views/swm-view-scope.js';
import { computePhotoLighting, SWMViewSky } from '../src/views/swm-view-sky.js';
import { getPersonalizedAuroraStatus, SWMViewTelemetry } from '../src/views/swm-view-telemetry.js';
import { computeNowcastTimerState, SWMViewWeather } from '../src/views/swm-view-weather.js';

describe('Wave A (v8.5.0): Hero Compactness, Hit Cone & Telemetry Fixes', () => {
  it('renders 110x110 circular Sun → Earth Hit Cone bullseye medallion with vector, 30°/60° rings, verdict colors & aligned viewBoxes', () => {
    document.body.innerHTML = `
      <div id="radar-ecliptic"><svg id="svg-ecliptic" viewBox="0 65 800 170"><path id="magnetotail-ecliptic"/><path id="bowshock-ecliptic" class="bowshock-path"/></svg></div>
      <div id="cme-radar-bridge">
        <div id="cme-target-bullseye"></div>
        <div id="cme-radar-hud"></div>
        <div id="cme-radar-geo"></div>
      </div>
      <div id="radar-meridional"><svg id="svg-meridional" viewBox="0 -10 800 170"><path id="magnetotail-meridional"/><path id="bowshock-meridional" class="bowshock-path"/></svg></div>
      <div id="cme-intel-panel"></div>
    `;

    const directRecord = {
      activityID: '2026-12-05T00:00:00-CME-001',
      startTime: '2026-12-04T00:00:00Z',
      arrivalTime: '2026-12-06T00:00:00Z',
      impactType: 'DIRECT',
      speed: 850,
      geometry: { latitude: 2, longitude: -4, halfAngle: 35 },
      forecast: { kpMin: 5, kpMax: 7 },
    };

    CMEView.render({ currentRecord: directRecord, unifiedMasterList: [], overrideTime: new Date('2026-12-05T00:00:00Z') }, { magnetopauseDist: 8.5 });
    const bullseye = document.getElementById('cme-target-bullseye');
    expect(bullseye.querySelector('.cme-bullseye-medallion')).not.toBeNull();
    const svg = bullseye.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('width')).toBe('110');
    expect(svg.getAttribute('height')).toBe('110');
    expect(svg.textContent).toContain('N');
    expect(svg.textContent).toContain('S');
    expect(svg.textContent).toContain('E');
    expect(svg.textContent).toContain('W');
    expect(svg.textContent).toContain('30°');
    expect(svg.textContent).toContain('60°');
    const vecDirect = svg.querySelector('.bullseye-vector');
    expect(vecDirect).not.toBeNull();
    expect(vecDirect.getAttribute('stroke')).toBe('#ef4444');
    expect(document.getElementById('cme-radar-hud').innerHTML).toContain('text-red-400');

    // MISS verdict uses consistent sky-blue color across HUD and bullseye
    const missRecord = { ...directRecord, impactType: 'MISS', geometry: { latitude: -51, longitude: 0, halfAngle: 10 } };
    CMEView.render({ currentRecord: missRecord, unifiedMasterList: [], overrideTime: new Date('2026-12-05T00:00:00Z') }, { magnetopauseDist: 9.5 });
    expect(bullseye.querySelector('.bullseye-vector').getAttribute('stroke')).toBe('#60a5fa');
    expect(document.getElementById('cme-radar-hud').innerHTML).toContain('text-sky-300');

    // Both index.html SVGs share matching 800x170 viewBox dimensions for Sun/Earth horizontal alignment
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('id="svg-ecliptic" class="radar-svg" viewBox="0 65 800 170"');
    expect(html).toContain('id="svg-meridional" class="radar-svg" viewBox="0 -10 800 170"');
  });

  it('Tactical HUD shows phase-aware CME label, Need Kp badge, and Local Sky cloud badge', () => {
    document.body.innerHTML = `
      <div id="aurora-status-card">
        <div id="tactical-hud-container"></div>
        <div id="cme-tactical-readout"></div>
      </div>
    `;

    const telemetry = {
      kpIndex: 3.0,
      bz: -2.0,
      bt: 6.0,
      windSpeed: 420,
      windDensity: 5.0,
      windTemp: 100000,
      celestial: { isNight: true },
    };
    const weatherState = {
      isStale: false,
      currentWeather: { cloud_cover: 0 },
      rating: { status: 'green', description: 'Optimal Sky: Clear & Calm.' },
    };

    const pastRecord = {
      activityID: 'CME-PAST',
      startTime: '2026-11-10T00:00:00Z',
      arrivalTime: '2026-11-12T00:00:00Z',
      completionTime: '2026-11-12T18:00:00Z',
      impactType: 'DIRECT',
      speed: 900,
      forecast: { kpMax: 6 },
    };

    SWMViewTelemetry.renderTacticalHUD(
      telemetry,
      pastRecord,
      54.2,
      false,
      'UTC',
      new Date('2026-12-05T12:00:00Z'),
      weatherState
    );

    const hudEl = document.getElementById('tactical-hud-container');
    expect(hudEl.textContent).toContain('Need Kp ≥ 5');
    expect(hudEl.textContent).toContain('Sky: Clear (0%)');

    const cmeEl = document.getElementById('cme-tactical-readout');
    expect(cmeEl.textContent).toContain('CME WATCH');
    expect(cmeEl.textContent).toContain('NO INBOUND');
    expect(cmeEl.textContent).toContain('Last Earth-directed:');
    expect(document.getElementById('cme-countdown-timer')).toBeNull();

    const impactRecord = {
      ...pastRecord,
      activityID: 'CME-ACTIVE',
      startTime: '2026-12-04T00:00:00Z',
      arrivalTime: '2026-12-05T10:00:00Z',
      completionTime: '2026-12-06T04:00:00Z',
    };
    SWMViewTelemetry.renderTacticalHUD(
      telemetry,
      impactRecord,
      54.2,
      false,
      'UTC',
      new Date('2026-12-05T12:00:00Z'),
      weatherState
    );
    expect(cmeEl.textContent).toContain('IMPACTING NOW');
    expect(document.getElementById('cme-countdown-timer')).not.toBeNull();
  });

  it('renderBzCard surfaces NOAA packet lag/staleness when solarTimestamp is aged', () => {
    document.body.innerHTML = '<div id="bz-container"></div>';
    const lagTs = new Date(Date.now() - 25 * 60000);
    SWMViewTelemetry.renderBzCard(-6.5, [-2.0, -4.5, -6.5], 'live', lagTs, 'SHIFTING SOUTH', null, false);
    expect(document.getElementById('bz-container').textContent).toContain('LAG');

    const staleTs = new Date(Date.now() - 90 * 60000);
    SWMViewTelemetry.renderBzCard(-6.5, [-2.0, -4.5, -6.5], 'live', staleTs, 'SHIFTING SOUTH', null, false);
    expect(document.getElementById('bz-container').textContent).toContain('OLD');
  });

  it('SWMViewScope renders °M grid labels and OVAL reach label while preserving YOU marker text', () => {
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
      { kpIndex: 5.0, auroraReachLat: 55.4, celestial: { sunAltitude: -22, moonAltitude: -15, moonIllumination: 0.1 } },
      { latitude: 43.65, longitude: -79.38 },
      54.2
    );

    const gridLabels = [...document.querySelectorAll('#horizon-grid .grid-label')].map((el) => el.textContent);
    expect(gridLabels.some((t) => t.endsWith('°M'))).toBe(true);
    expect(document.getElementById('ui-curtain').textContent).toContain('OVAL 55.4°M');
    expect(document.getElementById('ui-you-marker').textContent).toBe('YOU (54.2°M)');
  });

  it('SWMViewAstroEvents.renderSkyWatchCard evaluates footer date using passed simulation now', () => {
    document.body.innerHTML = '<div id="sky-watch-container"></div>';
    const simNow = new Date('2028-08-12T04:00:00Z');
    SWMViewAstroEvents.renderSkyWatchCard(
      {
        showers: [],
        nextNewMoon: new Date('2028-08-20T00:00:00Z'),
        nextFullMoon: new Date('2028-08-05T00:00:00Z'),
        darkWindow: { start: new Date('2028-08-12T02:00:00Z'), end: new Date('2028-08-12T08:00:00Z') },
      },
      { isSimulationMode: true, timezone: 'UTC', now: simNow }
    );

    const text = document.getElementById('sky-watch-container').textContent;
    expect(text).toContain('Aug 12');
  });
});

describe('Wave B (v8.6.0): Status Sparklines, Kp Threshold & Telemetry Depth', () => {
  it('renderBzCard uses severe status stroke color & 24h Min/Max, and renderTempCard uses K unit', () => {
    document.body.innerHTML = '<div id="bz-container"></div><div id="solar-wind-temp-container"></div>';
    const now = new Date();
    SWMViewTelemetry.renderBzCard(-14.0, [-2.0, -8.5, -14.0, 1.5], 'live', now, 'SHIFTING SOUTH', null, false);
    const bzEl = document.getElementById('bz-container');
    expect(bzEl.innerHTML).toContain(`stroke="${STATUS_COLORS.red.hex}"`);
    expect(bzEl.textContent).toContain('Min -14.0 / Max 1.5');

    SWMViewTelemetry.renderTempCard(125000, [80000, 125000, 310000], 'live', now, 'STEADY', null, false);
    const tempEl = document.getElementById('solar-wind-temp-container');
    expect(tempEl.textContent).toContain('K');
    expect(tempEl.textContent).not.toContain('Kelvin');
    expect(tempEl.textContent).toContain('Min 80k / Max 310k');
  });

  it('generateKpBarChartSVG draws dashed REQ Kp threshold line and Day/Twil/Night legend', () => {
    const base = Date.UTC(2026, 11, 5, 0, 0, 0);
    const history = Array.from({ length: 24 }, (_, i) => ({
      time: new Date(base + i * 3 * 3600000),
      kp: (i % 6) + 1,
      observed: i < 8 ? 'observed' : 'predicted',
    }));
    const html = generateKpBarChartSVG(
      history,
      new Date(base + 7 * 3 * 3600000 + 1800000),
      { latitude: 43.65, longitude: -79.38 },
      'UTC',
      5
    );
    expect(html).toContain('REQ Kp 5');
    expect(html).toContain('Day');
    expect(html).toContain('Twil');
    expect(html).toContain('Night');
  });

  it('renderArrivalCard shows source pill, Magnetopause standoff breach alert, and dynamic pressure', () => {
    document.body.innerHTML = '<div id="propagation-container"></div>';
    const now = new Date();
    SWMViewTelemetry.renderArrivalCard(
      { obj: new Date(now.getTime() + 34 * 60000) },
      [34, 42, 48],
      'live',
      now,
      'ACCELERATING',
      34.0,
      {
        timezone: 'UTC',
        isSimulationMode: false,
        arrivalSource: 'NOAA Propagated',
        magnetopauseDist: 6.1,
        pdyn: 9.4,
      }
    );
    const txt = document.getElementById('propagation-container').textContent;
    expect(txt).toContain('NOAA Propagated');
    expect(txt).toContain('Rmp 6.1 R_E GEO BREACH');
    expect(txt).toContain('9.4 nPa');
  });

  it('renderSolarCard surfaces 24h Peak flare class and Active Regions count', () => {
    document.body.innerHTML = '<div id="solar-container"></div>';
    SWMViewTelemetry.renderSolarCard(
      {
        xray: {
          currentFlux: 1.5e-6,
          class: 'C1.5',
          history: [{ val: 8e-7 }, { val: 2.5e-5 }, { val: 1.5e-6 }],
        },
        sunspots: {
          count: 42,
          regions: [
            { id: '3912', class: 'Beta-Gamma' },
            { id: '3914', class: 'Alpha' },
          ],
        },
        radio: { flux: 145 },
      },
      false
    );
    const txt = document.getElementById('solar-container').textContent;
    expect(txt).toContain('24h Peak: M2.5');
    expect(txt).toContain('Active Regions: 2 (Beta-Gamma)');
  });

  it('renderAuroraPowerCard displays both North/South GW and Min-Max GW sparkline bounds', () => {
    document.body.innerHTML = '<div id="aurora-power-container"></div>';
    SWMViewAurora.renderAuroraPowerCard(
      {
        hpi: {
          latest: { northGw: 64, southGw: 48, forecastTime: new Date('2026-12-05T12:00:00Z') },
          history: [
            { northGw: 18, southGw: 14 },
            { northGw: 64, southGw: 48 },
          ],
        },
        ovation: { overheadPct: 22, horizonPct: 45 },
      },
      { userLocation: { latitude: 45, longitude: -75 }, timezone: 'UTC' }
    );
    const txt = document.getElementById('aurora-power-container').textContent;
    expect(txt).toContain('N: 64 GW • S: 48 GW');
    expect(txt).toContain('Min 18–Max 64 GW');
  });
});

describe('Wave C (v8.7.0): Weather Trend, Darkness Windows & Panorama Glow', () => {
  it('parseOpenMeteoResponse computes dew_point_2m fallback & next12hClouds and SWMViewWeather renders trend + Fog Risk', () => {
    const om = JSON.parse(readFileSync(resolve(process.cwd(), 'tests/fixtures/open_meteo_clear_sky.json'), 'utf8'));
    const parsed = parseOpenMeteoResponse(om, new Date('2026-12-05T00:15:00Z'));
    expect(Number.isFinite(parsed.currentWeather.dew_point_2m)).toBe(true);
    expect(parsed.next12hClouds.length).toBeGreaterThanOrEqual(2);

    document.body.innerHTML = '<div id="local-conditions-container"></div>';
    SWMViewWeather.renderWeatherCard(
      {
        isStale: false,
        currentWeather: {
          time: new Date('2026-12-05T00:00:00Z'),
          temperature_2m: 2.0,
          relative_humidity_2m: 96,
          dew_point_2m: 1.4,
          wind_speed_10m: 8,
          weather_code: 0,
          precipitation_probability: 5,
          cloud_cover: 10,
        },
        next12hClouds: [
          { time: new Date('2026-12-05T00:00:00Z'), cloud_cover: 10 },
          { time: new Date('2026-12-05T03:00:00Z'), cloud_cover: 35 },
          { time: new Date('2026-12-05T06:00:00Z'), cloud_cover: 75 },
        ],
        rating: { status: 'green', description: 'Optimal Sky: Clear & Calm.' },
      },
      { timezone: 'UTC' }
    );

    const container = document.getElementById('local-conditions-container');
    expect(container.querySelector('.weather-cloud-trend-svg')).not.toBeNull();
    expect(container.textContent).toContain('12h Cloud Cover Trend');
    expect(container.textContent).toContain('Dew Point');
    expect(container.textContent).toContain('Fog Risk');
  });

  it('SWMViewAstro renders -18° Astronomical Night shading on Sun card and Moon-Free Dark window on Moon card', () => {
    document.body.innerHTML = '<div id="sun-container"></div><div id="moon-container"></div>';
    const now = new Date('2026-12-05T15:00:00Z');
    const loc = { latitude: 45.0, longitude: -75.0 };
    const moonFree = computeMoonFreeDarkWindow(now, loc);
    expect(moonFree.hasAstronomicalNight).toBe(true);
    expect(moonFree.totalDarkMins).toBeGreaterThan(120);

    const baseData = {
      celestial: {
        sunAltitude: 18,
        moonAltitude: -10,
        moonIllumination: 0.12,
        moonPhaseName: 'Waning Crescent',
        moonPhaseIcon: '🌘',
        times: {},
      },
    };
    SWMViewAstro.renderSunCard(baseData, 'live', now, { userLocation: loc });
    SWMViewAstro.renderMoonCard(baseData, 'live', now, { userLocation: loc });

    expect(document.getElementById('sun-container').querySelector('.astro-night-zone')).not.toBeNull();
    expect(document.getElementById('sun-container').textContent).toContain('-18°');
    expect(document.getElementById('moon-container').textContent).toContain('Moon-Free Dark:');
  });

  it('computeSkyWatchEvents identifies Top Planet Tonight and SWMViewAstroEvents renders it', () => {
    const now = new Date('2026-12-05T15:00:00Z');
    const events = computeSkyWatchEvents(now, { latitude: 45, longitude: -75 });
    expect(events.topPlanet).not.toBeNull();

    document.body.innerHTML = '<div id="sky-watch-container"></div>';
    SWMViewAstroEvents.renderSkyWatchCard(events, { timezone: 'UTC', now });
    const txt = document.getElementById('sky-watch-container').textContent;
    expect(txt).toContain('Top Planet Tonight');
    expect(txt).toContain(events.topPlanet.name);
  });

  it('SWMViewSky renders poleward aurora horizon glow under active conditions and live Az/Alt cursor readout in editor', () => {
    document.body.innerHTML = '<div id="sky-panorama-container" data-card-id="sky-panorama"></div>';
    const container = document.getElementById('sky-panorama-container');

    SWMViewSky.renderSkyPanoramaCard(new Date('2026-12-05T03:00:00Z'), { latitude: 45, longitude: -75 }, {
      aurora: { kpIndex: 6, auroraReachLat: 52, geomagneticLat: 54.2, horizonPct: 40 },
    });
    // Face North so N horizon is centered
    container.querySelector('[data-sky-az="0"]').click();
    expect(container.querySelector('.sky-aurora-glow')).not.toBeNull();

    // Facing South should not render northern aurora glow
    container.querySelector('[data-sky-az="180"]').click();
    expect(container.querySelector('.sky-aurora-glow')).toBeNull();

    // Edit Horizon cursor readout updates on pointermove
    container.querySelector('[data-sky-action="toggle-editor"]').click();
    const svg = container.querySelector('#sky-panorama-svg');
    const readout = container.querySelector('#sky-cursor-readout');
    expect(readout).not.toBeNull();
    svg.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 550, clientY: 120 }));
    expect(readout.textContent).toContain('Az ');
    expect(readout.textContent).toContain('Alt ');
  });
});

describe('v8.7.1 Kp Bar Hover Tooltip & Framed Sparkline Backgrounds', () => {
  it('SWMViewTelemetry.renderKpCard renders hoverable Kp bars and updates tooltip on pointermove / pointerleave', () => {
    document.body.innerHTML = '<div id="kp-container"></div>';
    const base = Date.UTC(2026, 11, 5, 0, 0, 0);
    const kpAllData = Array.from({ length: 24 }, (_, i) => ({
      time: new Date(base + i * 3 * 3600000),
      kp: i === 10 ? 4.67 : 2.33,
      observed: i < 8 ? 'observed' : 'predicted',
    }));

    SWMViewTelemetry.renderKpCard(
      2.67,
      kpAllData,
      'live',
      new Date(base + 7 * 3 * 3600000 + 1800000),
      null,
      { userLocation: { latitude: 43.65, longitude: -79.38 }, timezone: 'UTC', geomagneticLat: 54.2 }
    );

    const container = document.getElementById('kp-container');
    const hits = container.querySelectorAll('.kp-bar-hit');
    expect(hits.length).toBe(24);
    const slot10 = container.querySelector('.kp-bar-hit[data-kp-slot="10"]');
    expect(slot10.getAttribute('data-kp-val')).toBe('4.67');
    expect(slot10.querySelector('title')?.textContent).toContain('Kp 4.67');

    const tip = container.querySelector('.kp-bar-tooltip');
    expect(tip.classList.contains('hidden')).toBe(true);

    slot10.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    expect(tip.classList.contains('hidden')).toBe(false);
    expect(tip.textContent).toContain('Kp 4.67');
    expect(container.querySelector('.kp-bar[data-kp-slot="10"]').classList.contains('kp-bar-active')).toBe(true);

    container.dispatchEvent(new MouseEvent('pointerleave', { bubbles: false }));
    expect(tip.classList.contains('hidden')).toBe(true);
  });

  it('generateSparklineSVG renders framed plot background, Y-axis scale ticks, and horizontal gridlines for Bt (Total IMF)', () => {
    const html = generateSparklineSVG([5.2, 6.6, 8.1, 6.4], '#4ade80', '24H HISTORY', null, null, 'Bt (Total IMF)', {
      rangeText: 'Min 2.5 / Max 11.0',
    });
    expect(html).toContain('sparkline-plot-frame');
    expect(html).toContain('sparkline-y-ticks');
    expect(html).toContain('>45<');
    expect(html).toContain('>20<');
    expect(html).toContain('>10<');
    expect(html).toContain('>0<');
    expect(html).toContain('<line ');
  });
});

describe('v8.8.0 Viewing Conditions (Local Sky) Nowcast, Layers & Tooltips', () => {
  it('fixes Cloud:1% label to Precip Chance:1%, renders icon+Viewing Conditions title, cloud layers, visibility & bar hover tooltip', () => {
    document.body.innerHTML = '<div id="local-conditions-container"></div>';
    SWMViewWeather.renderWeatherCard(
      {
        isStale: false,
        currentWeather: {
          time: new Date('2026-12-05T18:45:00Z'),
          isLiveNowcast: true,
          temperature_2m: 8.2,
          apparent_temperature: 6.1,
          relative_humidity_2m: 86,
          dew_point_2m: 6.7,
          wind_speed_10m: 7.2,
          wind_direction_10m: 315,
          wind_gusts_10m: 18.0,
          weather_code: 2, // Partly Cloudy ("Cloud" type -> must NOT print "Cloud: 1%")
          precipitation_probability: 1,
          cloud_cover: 76,
          cloud_cover_low: 70,
          cloud_cover_mid: 15,
          cloud_cover_high: 20,
          visibility: 24140,
        },
        next12hClouds: [
          { time: new Date('2026-12-05T19:00:00Z'), cloud_cover: 76, cloud_cover_low: 70, cloud_cover_mid: 15, cloud_cover_high: 20 },
          { time: new Date('2026-12-05T20:00:00Z'), cloud_cover: 12, cloud_cover_low: 5, cloud_cover_mid: 5, cloud_cover_high: 10 },
          { time: new Date('2026-12-05T21:00:00Z'), cloud_cover: 2, cloud_cover_low: 0, cloud_cover_mid: 0, cloud_cover_high: 2 },
        ],
        rating: { status: 'red', description: 'Obscured: 76% Cloud Cover.' },
      },
      { timezone: 'UTC' }
    );

    const container = document.getElementById('local-conditions-container');
    const txt = container.textContent;
    expect(txt).toContain('⛅ Viewing Conditions (Local Sky)');
    expect(txt).toContain('Precip Chance: 1%');
    expect(txt).not.toContain('Cloud: 1%');
    expect(txt).toContain('Layers: L 70% • M 15% • H 20%');
    expect(txt).toContain('Vis:');
    expect(txt).toContain('Crisp');
    expect(txt).toContain('Wind (NW)');
    expect(txt).toContain('Clears ~');

    const hit1 = container.querySelector('.weather-bar-hit[data-w-slot="1"]');
    const tip = container.querySelector('.weather-bar-tooltip');
    expect(hit1).not.toBeNull();
    expect(tip.classList.contains('hidden')).toBe(true);

    hit1.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    expect(tip.classList.contains('hidden')).toBe(false);
    expect(tip.textContent).toContain('12% Clouds');
    expect(container.querySelector('.weather-bar[data-w-slot="1"]').classList.contains('weather-bar-active')).toBe(true);

    container.dispatchEvent(new MouseEvent('pointerleave', { bubbles: false }));
    expect(tip.classList.contains('hidden')).toBe(true);
  });

  it('parseOpenMeteoResponse prefers 15m current= nowcast, selects nearest hour, and generateChaserRating distinguishes thin high cirrus', () => {
    const raw = {
      current: {
        time: '2026-12-05T18:45',
        temperature_2m: 9.0,
        apparent_temperature: 7.5,
        relative_humidity_2m: 78,
        dew_point_2m: 5.2,
        weather_code: 2,
        cloud_cover: 22,
        cloud_cover_low: 5,
        cloud_cover_mid: 10,
        cloud_cover_high: 22,
        wind_speed_10m: 8.0,
        wind_direction_10m: 290,
        wind_gusts_10m: 16.0,
        visibility: 20000,
      },
      hourly: {
        time: ['2026-12-05T18:00', '2026-12-05T19:00', '2026-12-05T20:00'],
        temperature_2m: [8.0, 7.5, 6.0],
        relative_humidity_2m: [80, 82, 85],
        wind_speed_10m: [7.0, 6.0, 5.0],
        wind_direction_10m: [300, 305, 310],
        weather_code: [3, 2, 0],
        precipitation_probability: [5, 1, 0],
        cloud_cover: [76, 25, 4],
      },
    };

    const parsed = parseOpenMeteoResponse(raw, new Date('2026-12-05T18:55:00Z'));
    expect(parsed.currentWeather.isLiveNowcast).toBe(true);
    expect(parsed.currentWeather.cloud_cover).toBe(22);
    expect(parsed.next12hClouds[0].time.toISOString()).toBe('2026-12-05T19:00:00.000Z');
    const clearing = computeClearingSummary(parsed.currentWeather, parsed.next12hClouds);
    expect(clearing.status).toBe('CLEARING');

    const cirrus = generateChaserRating({
      cloud_cover: 75,
      cloud_cover_low: 0,
      cloud_cover_mid: 10,
      cloud_cover_high: 75,
      wind_speed_10m: 8,
    });
    expect(cirrus.status).toBe('yellow');
    expect(cirrus.description).toContain('Thin High Cirrus');
  });

  describe('v8.8.1 15-pip nowcast egg timer', () => {
    it('computes remaining/spent pips and overdue state across 0m, 6m, and 16m elapsed', () => {
      const slot = new Date('2026-12-05T19:00:00Z');
      expect(computeNowcastTimerState(slot, new Date('2026-12-05T19:00:15Z'))).toMatchObject({
        elapsedMins: 0,
        remainingPips: 15,
        spentPips: 0,
        isOverdue: false,
      });
      expect(computeNowcastTimerState(slot, new Date('2026-12-05T19:06:15Z'))).toMatchObject({
        elapsedMins: 6,
        remainingPips: 9,
        spentPips: 6,
        isOverdue: false,
      });
      expect(computeNowcastTimerState(slot, new Date('2026-12-05T19:16:00Z'))).toMatchObject({
        elapsedMins: 16,
        remainingPips: 0,
        spentPips: 15,
        isOverdue: true,
      });
    });

    it('renders 15 pips (9 active, 6 spent), hover tooltip, and invokes onRefresh on click', () => {
      const container = document.createElement('div');
      container.id = 'local-conditions-container';
      document.body.innerHTML = '';
      document.body.appendChild(container);

      const slot = new Date('2026-12-05T19:00:00Z');
      const now = new Date('2026-12-05T19:06:10Z');
      let refreshCount = 0;

      SWMViewWeather.renderWeatherCard(
        {
          isStale: false,
          currentWeather: {
            time: slot,
            isLiveNowcast: true,
            temperature_2m: 9,
            wind_speed_10m: 7,
            dew_point_2m: 7,
            cloud_cover: 17,
            precipitation_probability: 1,
            weather_code: 0,
          },
          rating: { status: 'yellow', description: 'Partial View Risk: 17% Cloud Cover.' },
          hourlyData: [],
        },
        {
          timezone: 'UTC',
          now,
          onRefresh: () => {
            refreshCount += 1;
          },
        }
      );

      const btn = container.querySelector('.weather-egg-timer[data-action="refresh-weather"]');
      expect(btn).not.toBeNull();
      expect(container.querySelectorAll('.egg-pip')).toHaveLength(15);
      expect(container.querySelectorAll('.egg-pip-active')).toHaveLength(9);
      const spentPips = [...container.querySelectorAll('.egg-pip-spent')];
      expect(spentPips).toHaveLength(6);
      expect(spentPips.every((el) => el.className.includes('bg-amber-700/55'))).toBe(true);
      expect(btn.getAttribute('title')).toContain('Next nowcast ~19:15 UTC (9m left)');
      expect(btn.getAttribute('title')).toContain('Click to refresh');

      btn.click();
      expect(refreshCount).toBe(1);
    });
  });

  describe('v8.9.0 Tactical HUD Overhaul', () => {
    it('selectStrategicHudCme ignores MISS, returns lastPast when all hits expired, and prioritizes IMPACTING over IN_TRANSIT', () => {
      const now = new Date('2026-12-05T19:00:00Z');
      const miss = {
        activityID: 'CME-MISS',
        startTime: '2026-12-05T01:00:00Z',
        arrivalTime: '2026-12-07T01:00:00Z',
        impactType: 'MISS',
      };
      const oldHit = {
        activityID: 'CME-OLD',
        startTime: '2026-11-28T16:36:00Z',
        arrivalTime: '2026-12-02T01:42:00Z',
        completionTime: '2026-12-02T19:42:00Z',
        impactType: 'POTENTIAL HIT (ANALYSIS)',
      };
      const resAllPast = selectStrategicHudCme([miss, oldHit], now);
      expect(resAllPast.active).toBeNull();
      expect(resAllPast.lastPast?.activityID).toBe('CME-OLD');

      const inbound = {
        activityID: 'CME-INBOUND',
        startTime: '2026-12-05T00:00:00Z',
        arrivalTime: '2026-12-06T12:00:00Z',
        impactType: 'DIRECT',
      };
      const impacting = {
        activityID: 'CME-IMPACTING',
        startTime: '2026-12-03T12:00:00Z',
        arrivalTime: '2026-12-05T12:00:00Z',
        completionTime: '2026-12-06T06:00:00Z',
        impactType: 'GLANCING',
      };
      const resPriority = selectStrategicHudCme([miss, inbound, impacting, oldHit], now);
      expect(resPriority.active?.activityID).toBe('CME-IMPACTING');
      expect(resPriority.lastPast?.activityID).toBe('CME-OLD');
    });

    it('getPersonalizedAuroraStatus calibrates BUILDING vs ACTIVE vs STORM verdicts cleanly', () => {
      const mildDay = getPersonalizedAuroraStatus(3.67, 53.4, -5.41, 466, false, 0, 0.9);
      expect(mildDay.status).toBe('BUILDING (Day)');
      expect(mildDay.glow).toBe('');

      const activeNight = getPersonalizedAuroraStatus(4.2, 56.0, -4.0, 480, true, 4.2, 5.0);
      expect(activeNight.status).toBe('ACTIVE');

      const coupledBzNight = getPersonalizedAuroraStatus(3.8, 53.4, -8.5, 500, true, 4.0, 6.0);
      expect(coupledBzNight.status).toBe('ACTIVE');

      const severeStorm = getPersonalizedAuroraStatus(7.3, 53.4, -18.0, 750, true, 7.5, 14.0);
      expect(severeStorm.status).toBe('STORM ACTIVE');
    });

    it('renderTacticalHUD renders dynamic AURORA MLAT, L1 -> EARTH ETA, AURORA OVAL, Dark pill, Kp peak tag, and decoupled strategicCme', () => {
      document.body.innerHTML = `
        <div id="aurora-status-card">
          <div id="tactical-hud-container"></div>
          <div id="cme-tactical-readout"></div>
        </div>
      `;

      const now = new Date('2026-12-05T20:00:00Z');
      const baseData = {
        kpIndex: 3.67,
        forecastPeakKp: 4.3,
        tacticalPeak: { label: 'BUILDING', maxKp: 4.3 },
        auroraReachLat: 66.5 - 2.2 * 3.67,
        bz: -5.41,
        bzTrendText: 'SHIFTING SOUTH',
        bt: 6.7,
        btTrendText: 'STEADY',
        windSpeed: 466,
        speedTrendText: 'ACCELERATING',
        windDensity: 0.9,
        densityTrendText: 'STEADY',
        propagationDelay: 54,
        predictedArrivalTime: { obj: new Date('2026-12-05T20:54:00Z') },
        celestial: {
          isNight: false,
          moonAltitude: -10,
          moonIllumination: 0.2,
          times: { dusk: new Date('2026-12-05T22:15:00Z') },
        },
      };
      const weatherState = {
        isStale: false,
        currentWeather: { cloud_cover: 0 },
        rating: { status: 'green' },
        hourlyData: [],
      };
      const auroraState = {
        hpi: { latest: { northGw: 28, southGw: 24 } },
        ovation: { horizonPct: 4 },
      };
      const browsedPastCme = {
        activityID: 'CME-BROWSED-OLD',
        startTime: '2026-11-28T16:36:00Z',
        arrivalTime: '2026-12-02T01:42:00Z',
        completionTime: '2026-12-02T19:42:00Z',
        impactType: 'POTENTIAL HIT (ANALYSIS)',
        speed: 520,
        forecast: { kpMax: 3.0 },
      };

      SWMViewTelemetry.renderTacticalHUD(
        baseData,
        browsedPastCme,
        53.4,
        false,
        'UTC',
        now,
        weatherState,
        auroraState,
        { active: null, lastPast: browsedPastCme }
      );

      const hudText = document.getElementById('tactical-hud-container').textContent;
      expect(hudText).toContain('BUILDING (Day)');
      expect(hudText).toContain('Dark in 2h 15m (22:15 UTC)');
      expect(hudText).toContain('AURORA MLAT');
      expect(hudText).toContain('58.4°M');
      expect(hudText).toContain('PK 4.3');
      expect(hudText).toContain('L1 → EARTH');
      expect(hudText).toContain('~54 min');
      expect(hudText).toContain('AURORA OVAL');
      expect(hudText).toContain('28 GW • 4%');

      const cmeText = document.getElementById('cme-tactical-readout').textContent;
      expect(cmeText).toContain('CME WATCH');
      expect(cmeText).toContain('NO INBOUND');
      expect(cmeText).toContain('Last Earth-directed:');

      // Dynamic AURORA MLAT shifts overhead when Kp reaches 6.0
      SWMViewTelemetry.renderTacticalHUD(
        {
          ...baseData,
          kpIndex: 6.0,
          auroraReachLat: 66.5 - 2.2 * 6.0,
        },
        browsedPastCme,
        53.4,
        false,
        'UTC',
        now,
        weatherState,
        auroraState,
        { active: null, lastPast: browsedPastCme }
      );
      const stormHudText = document.getElementById('tactical-hud-container').textContent;
      expect(stormHudText).toContain('53.3°M');
      expect(stormHudText).toContain('OVERHEAD');
    });
  });

  describe('v8.10.0 Plan 3 Option C: LIVE CME List & Flight Deck Button Polish', () => {
    it('buildLiveCmeList orders active Earth-directed hits with closest impact first, then in-transit misses, excluding expired hits', () => {
      const now = new Date('2026-12-05T19:00:00Z');
      const expiredHit = {
        activityID: 'CME-EXPIRED',
        startTime: '2026-12-01T00:00:00Z',
        arrivalTime: '2026-12-03T00:00:00Z',
        completionTime: '2026-12-03T18:00:00Z',
        impactType: 'DIRECT',
      };
      const laterHit = {
        activityID: 'CME-LATER-HIT',
        startTime: '2026-12-05T06:00:00Z',
        arrivalTime: '2026-12-07T06:00:00Z',
        impactType: 'DIRECT',
      };
      const soonHit = {
        activityID: 'CME-SOON-HIT',
        startTime: '2026-12-04T12:00:00Z',
        arrivalTime: '2026-12-06T03:00:00Z',
        impactType: 'GLANCING',
      };
      const impactingHit = {
        activityID: 'CME-IMPACTING',
        startTime: '2026-12-03T12:00:00Z',
        arrivalTime: '2026-12-05T16:00:00Z',
        completionTime: '2026-12-06T10:00:00Z',
        impactType: 'DIRECT',
      };
      const transitMiss = {
        activityID: 'CME-TRANSIT-MISS',
        startTime: '2026-12-05T10:00:00Z',
        arrivalTime: '2026-12-06T20:00:00Z',
        impactType: 'MISS',
      };

      const res = buildLiveCmeList([expiredHit, laterHit, transitMiss, soonHit, impactingHit], now);
      expect(res.listMode).toBe('active');
      expect(res.activeThreatCount).toBe(3);
      expect(res.inTransitMissCount).toBe(1);
      expect(res.priorityId).toBe('CME-IMPACTING');
      expect(res.items.map((c) => c.activityID)).toEqual([
        'CME-IMPACTING',
        'CME-SOON-HIT',
        'CME-LATER-HIT',
        'CME-TRANSIT-MISS',
      ]);
    });

    it('buildLiveCmeList switches to transit mode when only in-transit MISS CMEs exist', () => {
      const now = new Date('2026-12-05T19:00:00Z');
      const transitMiss1 = {
        activityID: 'MISS-1',
        startTime: '2026-12-05T08:00:00Z',
        arrivalTime: '2026-12-07T08:00:00Z',
        impactType: 'MISS',
      };
      const transitMiss2 = {
        activityID: 'MISS-2',
        startTime: '2026-12-04T18:00:00Z',
        arrivalTime: '2026-12-06T14:00:00Z',
        impactType: 'MISS',
      };
      const oldHit = {
        activityID: 'OLD-HIT',
        startTime: '2026-11-30T10:00:00Z',
        arrivalTime: '2026-12-02T10:00:00Z',
        completionTime: '2026-12-03T04:00:00Z',
        impactType: 'DIRECT',
      };

      const res = buildLiveCmeList([oldHit, transitMiss1, transitMiss2], now);
      expect(res.listMode).toBe('transit');
      expect(res.activeThreatCount).toBe(0);
      expect(res.inTransitMissCount).toBe(2);
      expect(res.items.map((c) => c.activityID)).toEqual(['MISS-2', 'MISS-1']);
    });

    it('buildLiveCmeList falls back to recent 7-day Earth-directed hits (excluding >7d) or single most recent hit when 7d empty', () => {
      const now = new Date('2026-12-05T19:00:00Z');
      const hit2d = {
        activityID: 'HIT-2D',
        startTime: '2026-12-01T00:00:00Z',
        arrivalTime: '2026-12-03T12:00:00Z',
        completionTime: '2026-12-04T06:00:00Z',
        impactType: 'POTENTIAL HIT (ANALYSIS)',
      };
      const hit5d = {
        activityID: 'HIT-5D',
        startTime: '2026-11-28T00:00:00Z',
        arrivalTime: '2026-11-30T12:00:00Z',
        completionTime: '2026-12-01T06:00:00Z',
        impactType: 'GLANCING',
      };
      const hit20d = {
        activityID: 'HIT-20D',
        startTime: '2026-11-12T00:00:00Z',
        arrivalTime: '2026-11-15T12:00:00Z',
        completionTime: '2026-11-16T06:00:00Z',
        impactType: 'DIRECT',
      };
      const pastMiss = {
        activityID: 'MISS-OLD',
        startTime: '2026-12-01T00:00:00Z',
        arrivalTime: '2026-12-03T00:00:00Z',
        completionTime: '2026-12-03T04:00:00Z',
        impactType: 'MISS',
      };

      const res7d = buildLiveCmeList([hit20d, hit5d, pastMiss, hit2d], now);
      expect(res7d.listMode).toBe('recent');
      expect(res7d.activeThreatCount).toBe(0);
      expect(res7d.items.map((c) => c.activityID)).toEqual(['HIT-2D', 'HIT-5D']);

      const resSingleFallback = buildLiveCmeList([hit20d, pastMiss], now);
      expect(resSingleFallback.listMode).toBe('recent');
      expect(resSingleFallback.items.map((c) => c.activityID)).toEqual(['HIT-20D']);
    });

    it('SWMViewChrome.updateNavigationUI renders state-aware button styles, reset cue (↺), descriptive tooltips & arrow disable', () => {
      document.body.innerHTML = `
        <button type="button" id="cmd-prev"></button>
        <button type="button" id="cmd-status"></button>
        <button type="button" id="cmd-next"></button>
      `;
      const prevBtn = document.getElementById('cmd-prev');
      const statusBtn = document.getElementById('cmd-status');
      const nextBtn = document.getElementById('cmd-next');

      SWMViewChrome.updateNavigationUI({
        visualIndex: 1,
        visualTotal: 3,
        isTestMode: false,
        listMode: 'active',
        activeThreatCount: 2,
        isAtPriority: false,
      });
      expect(statusBtn.textContent).toBe('2/3 ↺');
      expect(statusBtn.className).toContain('text-emerald-300');
      expect(statusBtn.title).toContain('2 active Earth-directed CMEs');
      expect(prevBtn.disabled).toBe(false);
      expect(nextBtn.disabled).toBe(false);

      SWMViewChrome.updateNavigationUI({
        visualIndex: 0,
        visualTotal: 2,
        isTestMode: false,
        listMode: 'transit',
        inTransitMissCount: 2,
        isAtPriority: true,
      });
      expect(statusBtn.textContent).toBe('1/2');
      expect(statusBtn.className).toContain('text-sky-300');
      expect(statusBtn.title).toContain('2 in-transit CMEs');

      SWMViewChrome.updateNavigationUI({
        visualIndex: 0,
        visualTotal: 1,
        isTestMode: false,
        listMode: 'recent',
        isAtPriority: true,
      });
      expect(statusBtn.textContent).toBe('1/1');
      expect(statusBtn.className).toContain('text-slate-300');
      expect(statusBtn.title).toContain('Recent CME 1/1 (7d)');
      expect(prevBtn.disabled).toBe(true);
      expect(nextBtn.disabled).toBe(true);

      SWMViewChrome.updateNavigationUI({
        visualIndex: 4,
        visualTotal: 15,
        isTestMode: true,
        listMode: 'archive',
        isAtPriority: false,
      });
      expect(statusBtn.textContent).toBe('5/15 ↺');
      expect(statusBtn.className).toContain('text-purple-300');
      expect(statusBtn.title).toContain('TEST Archive 5/15');
    });

    it('index.html renders #cmd-status and #sim-time-display as semantic <button type="button"> controls inside #flight-deck-footer', () => {
      const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const footer = doc.getElementById('flight-deck-footer');
      const cmdStatus = doc.getElementById('cmd-status');
      const simTimeDisplay = doc.getElementById('sim-time-display');

      expect(footer).not.toBeNull();
      expect(cmdStatus?.tagName).toBe('BUTTON');
      expect(cmdStatus?.getAttribute('type')).toBe('button');
      expect(simTimeDisplay?.tagName).toBe('BUTTON');
      expect(simTimeDisplay?.getAttribute('type')).toBe('button');
      expect(footer.contains(cmdStatus)).toBe(true);
      expect(footer.contains(simTimeDisplay)).toBe(true);
    });
  });

  describe('v8.11.0 Sky Panorama Auto Day/Night Photo Lighting', () => {
    it('computePhotoLighting transitions cleanly across Day, Golden Hour, Twilight, Night, Moonlit Night, and Raw Manual', () => {
      const day = computePhotoLighting(20, -10, 0.2, true);
      expect(day.mode).toBe('day');
      expect(day.brightness).toBe(1);
      expect(day.skyTopOpacity).toBe(1);

      const golden = computePhotoLighting(0, -10, 0.2, true);
      expect(golden.mode).toBe('twilight');
      expect(golden.sepia).toBeGreaterThan(0.15);
      expect(golden.brightness).toBeLessThan(1);

      const twilight = computePhotoLighting(-12, -10, 0.2, true);
      expect(twilight.mode).toBe('twilight');
      expect(twilight.brightness).toBeCloseTo(0.385, 2);

      const darkNight = computePhotoLighting(-25, -15, 0.1, true);
      expect(darkNight.mode).toBe('night');
      expect(darkNight.brightness).toBeCloseTo(0.22, 2);
      expect(darkNight.skyTopOpacity).toBeCloseTo(0.14, 2);

      const moonlit = computePhotoLighting(-25, 40, 0.95, true);
      expect(moonlit.mode).toBe('moonlit');
      expect(moonlit.brightness).toBeGreaterThan(darkNight.brightness);
      expect(moonlit.skyTopOpacity).toBeGreaterThan(darkNight.skyTopOpacity);

      const manual = computePhotoLighting(-25, -15, 0.0, false);
      expect(manual.mode).toBe('manual');
      expect(manual.filterCss).toBe('none');
      expect(manual.skyTopOpacity).toBe(1);
    });

    it('computeSkySnapshot exposes moon.illumination in [0, 1]', () => {
      const snap = computeSkySnapshot(new Date('2026-12-05T19:00:00Z'), { latitude: 45, longitude: -75 });
      expect(snap.moon).not.toBeNull();
      expect(snap.moon.illumination).toBeGreaterThanOrEqual(0);
      expect(snap.moon.illumination).toBeLessThanOrEqual(1);
    });

    it('SWMViewSky applies #skyPhotoNightMask & night CSS filter at midnight, omits mask at noon, and renders #sky-photo-auto-lighting toggle', () => {
      document.body.innerHTML = '<div id="sky-panorama-container"></div>';
      const photoOverride = {
        dataUrl: 'data:image/jpeg;base64,AA==',
        opacity: 0.5,
        offsetDeg: 0,
        autoLighting: true,
      };
      const loc = { latitude: 45, longitude: -75 };

      // 05:00 UTC is midnight EST (-75 lon) -> Sun well below -18 deg
      SWMViewSky.renderSkyPanoramaCard(new Date('2026-12-05T05:00:00Z'), loc, { photoOverride });
      const nightLayer = document.getElementById('sky-photo-layer');
      expect(nightLayer).not.toBeNull();
      expect(nightLayer.getAttribute('mask')).toBe('url(#skyPhotoNightMask)');
      expect(nightLayer.getAttribute('style')).toContain('brightness(');
      expect(['night', 'moonlit']).toContain(nightLayer.getAttribute('data-lighting-mode'));

      // Open Horizon Editor drawer if closed to confirm #sky-photo-auto-lighting checkbox renders & toggles to Raw
      const editBtn = document.querySelector('[data-sky-action="toggle-editor"]');
      expect(editBtn).not.toBeNull();
      if (editBtn.textContent.trim() === 'Edit Horizon') {
        editBtn.click();
      }
      const autoCheck = document.getElementById('sky-photo-auto-lighting');
      expect(autoCheck).not.toBeNull();
      expect(autoCheck.checked).toBe(true);

      autoCheck.checked = false;
      autoCheck.dispatchEvent(new Event('change', { bubbles: true }));
      const rawLayer = document.getElementById('sky-photo-layer');
      expect(rawLayer.getAttribute('data-lighting-mode')).toBe('manual');
      expect(rawLayer.getAttribute('mask')).toBeNull();
      expect(rawLayer.getAttribute('style')).toContain('filter:none');

      // Midday (17:00 UTC is local solar noon at -75 lon) with autoLighting re-enabled -> Day mode, no night mask
      photoOverride.autoLighting = true;
      SWMViewSky.renderSkyPanoramaCard(new Date('2026-12-05T17:00:00Z'), loc, { photoOverride });
      const dayLayer = document.getElementById('sky-photo-layer');
      expect(dayLayer.getAttribute('data-lighting-mode')).toBe('day');
      expect(dayLayer.getAttribute('mask')).toBeNull();

      const doneBtn = document.querySelector('[data-sky-action="toggle-editor"]');
      if (doneBtn && doneBtn.textContent.trim() === 'Done Horizon') {
        doneBtn.click();
      }
    });
  });

  describe('v8.12.0 Multi-Model Sky Consensus', () => {
    const mkHourly = (cloudByModel, codeByModel = {}) => {
      const hourly = { time: ['2026-12-05T22:00', '2026-12-05T23:00', '2026-12-06T00:00'] };
      for (const [model, arr] of Object.entries(cloudByModel)) {
        hourly[`cloud_cover_${model}`] = arr;
        hourly[`cloud_cover_low_${model}`] = arr;
        hourly[`weather_code_${model}`] = codeByModel[model] || arr.map(() => 0);
        hourly[`precipitation_probability_${model}`] = arr.map(() => 0);
        hourly[`temperature_2m_${model}`] = arr.map(() => 7);
        hourly[`relative_humidity_2m_${model}`] = arr.map(() => 80);
        hourly[`wind_speed_10m_${model}`] = arr.map(() => 10);
      }
      return hourly;
    };

    it('parseOpenMeteoResponse uses the multi-model median instead of the optimistic first model and flags disagreement', () => {
      const raw = {
        // Unsuffixed current block mimics Open-Meteo returning the first model (GFS/HRRR) = 0% cloud
        current: { time: '2026-12-05T22:00', temperature_2m: 6.9, cloud_cover: 0, weather_code: 0, wind_speed_10m: 10 },
        hourly: mkHourly({
          gfs_seamless: [0, 0, 0],
          ecmwf_ifs025: [35, 38, 38],
          icon_seamless: [17, 4, 56],
          gem_seamless: [5, 0, 0],
        }),
      };
      const parsed = parseOpenMeteoResponse(raw, new Date('2026-12-05T22:01:00Z'));
      const cw = parsed.currentWeather;
      expect(cw.model_count).toBe(4);
      expect(cw.cloud_cover).toBeCloseTo(11, 0);
      expect(cw.cloud_cover_min).toBe(0);
      expect(cw.cloud_cover_max).toBe(35);
      expect(cw.models_disagree).toBe(true);
      expect(cw.model_clouds.map((m) => m.label)).toContain('ECMWF');
      expect(parsed.next12hClouds[2].cloud_cover).toBeCloseTo(19, 0);

      const rating = generateChaserRating(cw);
      expect(rating.status).not.toBe('green');
    });

    it('flags Uncertain Sky when median is clear but models disagree, and Obscured when most models report drizzle/rain', () => {
      const uncertain = generateChaserRating({
        cloud_cover: 5,
        cloud_cover_min: 0,
        cloud_cover_max: 40,
        models_disagree: true,
        wind_speed_10m: 5,
        weather_code: 0,
      });
      expect(uncertain.status).toBe('yellow');
      expect(uncertain.description).toContain('models disagree');

      const raw = {
        hourly: mkHourly(
          {
            gfs_seamless: [10, 10, 10],
            ecmwf_ifs025: [20, 20, 20],
            icon_seamless: [15, 15, 15],
            gem_seamless: [12, 12, 12],
          },
          {
            gfs_seamless: [0, 0, 0],
            ecmwf_ifs025: [51, 51, 51],
            icon_seamless: [53, 53, 53],
            gem_seamless: [3, 3, 3],
          }
        ),
      };
      const parsed = parseOpenMeteoResponse(raw, new Date('2026-12-05T22:00:00Z'));
      expect(parsed.currentWeather.weather_code).toBe(53);
      const rating = generateChaserRating(parsed.currentWeather);
      expect(rating.status).toBe('red');
      expect(rating.description).toContain('Drizzle');
    });

    it('SWMViewWeather renders a model-range badge with per-model tooltip and amber styling on disagreement', () => {
      document.body.innerHTML = '<div id="local-conditions-container"></div>';
      const currentWeather = {
        time: new Date('2026-12-05T22:00:00Z'),
        isLiveNowcast: true,
        temperature_2m: 7,
        wind_speed_10m: 10,
        dew_point_2m: 3,
        relative_humidity_2m: 78,
        weather_code: 1,
        precipitation_probability: 0,
        cloud_cover: 11,
        cloud_cover_min: 0,
        cloud_cover_max: 35,
        model_count: 4,
        models_disagree: true,
        model_clouds: [
          { model: 'gfs_seamless', label: 'GFS/HRRR', cloud_cover: 0 },
          { model: 'ecmwf_ifs025', label: 'ECMWF', cloud_cover: 35 },
        ],
      };
      SWMViewWeather.renderWeatherCard(
        { isStale: false, currentWeather, rating: generateChaserRating(currentWeather), next12hClouds: [] },
        { timezone: 'UTC', now: new Date('2026-12-05T22:01:00Z') }
      );
      const badge = [...document.querySelectorAll('#local-conditions-container span')].find((el) =>
        el.textContent.includes('Models disagree')
      );
      expect(badge).toBeDefined();
      expect(badge.textContent).toContain('0\u201335%');
      expect(badge.className).toContain('text-amber-300');
      expect(badge.getAttribute('title')).toContain('ECMWF: 35%');
    });
  });
});
