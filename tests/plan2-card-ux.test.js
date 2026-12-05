import { describe, expect, it } from 'vitest';
import { CMEView } from '../src/views/cme-view.js';
import { SWMViewAstroEvents } from '../src/views/swm-view-astro-events.js';
import { SWMViewScope } from '../src/views/swm-view-scope.js';
import { SWMViewTelemetry } from '../src/views/swm-view-telemetry.js';

describe('Wave A (v8.5.0): Hero Compactness, Hit Cone & Telemetry Fixes', () => {
  it('renders 84x84 Sun → Earth Hit Cone bullseye with N/S/E/W labels inside bridge', () => {
    document.body.innerHTML = `
      <div id="radar-ecliptic"><svg id="svg-ecliptic"><path id="magnetotail-ecliptic"/><path id="bowshock-ecliptic" class="bowshock-path"/></svg></div>
      <div id="cme-radar-bridge">
        <div id="cme-radar-hud"></div>
        <div id="cme-target-bullseye"></div>
        <div id="cme-radar-geo"></div>
      </div>
      <div id="radar-meridional"><svg id="svg-meridional"><path id="magnetotail-meridional"/><path id="bowshock-meridional" class="bowshock-path"/></svg></div>
      <div id="cme-intel-panel"></div>
    `;

    const record = {
      activityID: '2026-12-05T00:00:00-CME-001',
      startTime: '2026-12-04T00:00:00Z',
      arrivalTime: '2026-12-06T00:00:00Z',
      impactType: 'DIRECT',
      speed: 850,
      geometry: { latitude: 2, longitude: -4, halfAngle: 35 },
      forecast: { kpMin: 5, kpMax: 7 },
    };

    CMEView.render({ currentRecord: record, unifiedMasterList: [], overrideTime: new Date('2026-12-05T00:00:00Z') }, { magnetopauseDist: 8.5 });
    const bullseye = document.getElementById('cme-target-bullseye');
    const svg = bullseye.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('width')).toBe('84');
    expect(svg.getAttribute('height')).toBe('84');
    expect(svg.textContent).toContain('N');
    expect(svg.textContent).toContain('S');
    expect(svg.textContent).toContain('E');
    expect(svg.textContent).toContain('W');
    expect(svg.textContent).toContain('30°');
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
    expect(cmeEl.textContent).toContain('PAST CME');
    expect(document.getElementById('cme-countdown-timer').className).toContain('text-slate-400');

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
