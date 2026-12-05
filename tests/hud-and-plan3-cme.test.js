import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildLiveCmeList, selectStrategicHudCme } from '../src/models/cme-model.js';
import { SWMViewChrome } from '../src/views/swm-view-chrome.js';
import { getPersonalizedAuroraStatus, SWMViewTelemetry } from '../src/views/swm-view-telemetry.js';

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
