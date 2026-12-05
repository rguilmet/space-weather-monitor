import { describe, expect, it } from 'vitest';
import { computeSkySnapshot } from '../src/models/swm-model-sky.js';
import { computePhotoLighting, SWMViewSky } from '../src/views/swm-view-sky.js';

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
