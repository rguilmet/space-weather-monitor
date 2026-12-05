import { describe, expect, it, vi } from 'vitest';
import { createCardRegistry } from '../src/core/card-registry.js';
import { SWMDiagnostics } from '../src/diagnostics/swm-diagnostics.js';
import { CMEView } from '../src/views/cme-view.js';
import { getPersonalizedAuroraStatus, SWMViewTelemetry } from '../src/views/swm-view-telemetry.js';

function createMemoryStorage() {
  const map = new Map();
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

describe('Views, security sinks & CardRegistry', () => {
  it('escapes XSS payloads in CME intel panel and Tactical HUD note', () => {
    document.body.innerHTML = `
      <div id="aurora-status-card">
        <div id="tactical-hud-container"></div>
        <div id="cme-tactical-readout"></div>
      </div>
      <div id="cme-intel-panel"></div>
      <svg id="svg-ecliptic"><path id="magnetotail-ecliptic"/><path id="bowshock-ecliptic" class="bowshock-path"/></svg>
      <svg id="svg-meridional"><path id="magnetotail-meridional"/><path id="bowshock-meridional" class="bowshock-path"/></svg>
    `;

    const evilRecord = {
      activityID: '<img src=x onerror=alert(1)>',
      startTime: '2026-12-01T00:00:00Z',
      arrivalTime: '2026-12-03T00:00:00Z',
      impactType: 'DIRECT',
      speed: 1100,
      sourceLocation: '<script>window.pwn=1</script>',
      link: 'javascript:alert(1)',
      note: '<img src=x onerror=alert(1)> <script>bad()</script>',
      geometry: { latitude: 0, longitude: 0, halfAngle: 35 },
      forecast: { kpMin: 5, kpMax: 7 },
    };

    CMEView.render({ currentRecord: evilRecord, overrideTime: new Date('2026-12-04T00:00:00Z') }, { magnetopauseDist: 7.5 });
    const intel = document.getElementById('cme-intel-panel');
    expect(intel.querySelector('script')).toBeNull();
    expect(intel.querySelector('img')).toBeNull();
    expect(intel.querySelector('a')?.getAttribute('href')).toBe('#');
    expect(intel.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');

    SWMViewTelemetry.renderTacticalHUD(
      { kpIndex: 2, bz: -1, bt: 5, windSpeed: 400, windDensity: 5, windTemp: 100000, celestial: { isNight: true } },
      evilRecord,
      54.0,
      false,
      'UTC',
      new Date('2026-12-04T00:00:00Z')
    );
    expect(document.getElementById('cme-tactical-readout').querySelector('img')).toBeNull();
    expect(document.getElementById('cme-tactical-readout').querySelector('script')).toBeNull();
  });

  it('preserves shockwave <circle> DOM nodes across consecutive renders (P1-9 fix)', () => {
    document.body.innerHTML = `
      <div id="cme-intel-panel"></div>
      <svg id="svg-ecliptic"><path id="magnetotail-ecliptic"/><path id="bowshock-ecliptic" class="bowshock-path"/></svg>
      <svg id="svg-meridional"><path id="magnetotail-meridional"/><path id="bowshock-meridional" class="bowshock-path"/></svg>
    `;

    const hitRecord = {
      activityID: 'CME-1',
      startTime: '2026-12-01T00:00:00Z',
      arrivalTime: '2026-12-02T00:00:00Z',
      impactType: 'DIRECT',
      geometry: { latitude: 0, longitude: 0, halfAngle: 35 },
      forecast: { kpMin: 5, kpMax: 7 },
    };

    CMEView.render({ currentRecord: hitRecord, overrideTime: new Date('2026-12-02T02:00:00Z') }, { magnetopauseDist: 7.0 });
    const firstCircle = document.querySelector('#svg-ecliptic .shockwave-ring');
    expect(firstCircle).not.toBeNull();

    CMEView.render({ currentRecord: hitRecord, overrideTime: new Date('2026-12-02T02:00:01Z') }, { magnetopauseDist: 7.0 });
    const secondCircle = document.querySelector('#svg-ecliptic .shockwave-ring');
    expect(secondCircle).toBe(firstCircle);
  });

  it('uses night flag accurately in getPersonalizedAuroraStatus (P0-5 fix)', () => {
    const nightStatus = getPersonalizedAuroraStatus(1.0, 54.0, 0.0, 400, true, 1.0);
    const dayStatus = getPersonalizedAuroraStatus(1.0, 54.0, 0.0, 400, false, 1.0);
    expect(nightStatus.status).toBe('UNLIKELY');
    expect(dayStatus.status).toBe('DAYLIGHT');
  });

  it('manages presets, toggling, reordering, and JSON export/import in CardRegistry', () => {
    const reg = createCardRegistry(createMemoryStorage());
    expect(reg.getEnabledCardIds().has('solar-cycle')).toBe(true);

    expect(reg.applyPreset('compact-tactical')).toBe(true);
    expect(reg.getEnabledCardIds().has('solar-cycle')).toBe(false);
    expect(reg.getEnabledCardIds().has('local-weather')).toBe(true);

    reg.toggleCard('solar-cycle');
    expect(reg.getLayout().presetId).toBe('custom');
    expect(reg.getEnabledCardIds().has('solar-cycle')).toBe(true);

    const gridBefore = reg.getCards().filter((c) => c.section === 'grid').map((c) => c.id);
    expect(reg.moveCard(gridBefore[1], -1)).toBe(true);
    const gridAfter = reg.getCards().filter((c) => c.section === 'grid').map((c) => c.id);
    expect(gridAfter[0]).toBe(gridBefore[1]);

    const exported = reg.exportLayoutJson();
    const reg2 = createCardRegistry(createMemoryStorage());
    expect(reg2.importLayoutJson(exported).ok).toBe(true);
    expect(reg2.getCards().filter((c) => c.section === 'grid').map((c) => c.id)).toEqual(gridAfter);
    expect(reg2.importLayoutJson('{"enabled":["unknown-id"]}').ok).toBe(false);
  });

  it('neutralizes CSV injection and revokes object URLs in SWMDiagnostics', () => {
    if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:mock';
    if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const csv = SWMDiagnostics.exportSolarWind({
      mode: 'LIVE',
      data: [{ time_tag: '=HYPERLINK("http://evil")', speed: 450, density: 5, bz: -4.2, bt: 6.1, temp: 120000 }],
    });

    expect(csv).toContain('"\'=HYPERLINK(""http://evil"")"');
    expect(csv).toContain(',-4.2,');
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:test-url');
    clickSpy.mockRestore();
    createSpy.mockRestore();
    revokeSpy.mockRestore();
  });
});
