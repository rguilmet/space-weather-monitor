import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getPersonalizedAuroraStatus as hudAuroraStatus,
  getRequiredKpForMlat as hudRequiredKp,
  renderTacticalHUD as hudRenderTacticalHUD,
  updateCmeCountdownOnly as hudUpdateCmeCountdownOnly,
} from '../src/views/swm-view-hud.js';
import {
  buildEditorDrawerHtml,
  buildPhotoLayerSvg,
  computePhotoLighting as editorPhotoLighting,
  paintHorizonBins,
} from '../src/views/swm-view-sky-editor.js';
import { computePhotoLighting as skyPhotoLighting } from '../src/views/swm-view-sky.js';
import {
  getPersonalizedAuroraStatus as telemetryAuroraStatus,
  getRequiredKpForMlat as telemetryRequiredKp,
  SWMViewTelemetry,
} from '../src/views/swm-view-telemetry.js';

describe('Plan 4 Wave D (v8.16.0): Structural View Splits & ESLint Gate', () => {
  it('swm-view-hud.js exports match swm-view-telemetry.js re-exports and SWMViewTelemetry methods by identity', () => {
    expect(hudRequiredKp).toBe(telemetryRequiredKp);
    expect(hudAuroraStatus).toBe(telemetryAuroraStatus);
    expect(hudRenderTacticalHUD).toBe(SWMViewTelemetry.renderTacticalHUD);
    expect(hudUpdateCmeCountdownOnly).toBe(SWMViewTelemetry.updateCmeCountdownOnly);
  });

  it('swm-view-sky-editor.js handles photo lighting, wrapped horizon bin interpolation, photo layer SVG, and editor drawer HTML', () => {
    expect(editorPhotoLighting).toBe(skyPhotoLighting);

    const baseBins = Array.from({ length: 72 }, () => 0);
    baseBins[70] = 10;
    const painted = paintHorizonBins(baseBins, 70, 2, 30);
    expect(baseBins[0]).toBe(0); // original array stays unmutated
    expect(painted[71]).toBe(15);
    expect(painted[0]).toBe(20);
    expect(painted[1]).toBe(25);
    expect(painted[2]).toBe(30);

    const geom = { PAD_X: 20, TOP_Y: 16, PLOT_W: 1060, PLOT_H: 220, FOV_DEG: 180 };
    const photo = { dataUrl: 'data:image/jpeg;base64,AAAA', opacity: 0.5, offsetDeg: 0 };
    const nightSvg = buildPhotoLayerSvg({
      activePhoto: photo,
      centerAz: 180,
      photoLighting: editorPhotoLighting(-20, -30, 0, true),
      geom,
    });
    expect(nightSvg).toContain('id="sky-photo-layer"');
    expect(nightSvg).toContain('mask="url(#skyPhotoNightMask)"');

    const daySvg = buildPhotoLayerSvg({
      activePhoto: photo,
      centerAz: 180,
      photoLighting: editorPhotoLighting(25, -30, 0, true),
      geom,
    });
    expect(daySvg).toContain('id="sky-photo-layer"');
    expect(daySvg).not.toContain('mask="url(#skyPhotoNightMask)"');

    expect(
      buildEditorDrawerHtml({
        editorOpen: false,
        horizonProfile: { presetId: 'open', bins: baseBins },
        activePhoto: null,
        autoLightingEnabled: true,
        photoLighting: editorPhotoLighting(-20, -30, 0, true),
        importStatusMsg: '',
      })
    ).toBe('');

    const openHtml = buildEditorDrawerHtml({
      editorOpen: true,
      horizonProfile: { presetId: 'open', bins: baseBins },
      activePhoto: null,
      autoLightingEnabled: true,
      photoLighting: editorPhotoLighting(-20, -30, 0, true),
      importStatusMsg: '',
    });
    expect(openHtml).toContain('data-horizon-preset=');
  });

  it('split view files remain under 550 lines and ESLint config/script are wired cleanly', () => {
    const root = process.cwd();
    const splitFiles = [
      'src/views/swm-view-telemetry.js',
      'src/views/swm-view-hud.js',
      'src/views/swm-view-sky.js',
      'src/views/swm-view-sky-editor.js',
    ];
    for (const rel of splitFiles) {
      const lines = readFileSync(resolve(root, rel), 'utf8').split(/\r?\n/).length;
      expect(lines).toBeLessThan(550);
    }

    expect(existsSync(resolve(root, 'eslint.config.js'))).toBe(true);
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
    expect(typeof pkg.scripts?.lint).toBe('string');
    expect(pkg.scripts.lint).toContain('eslint');
  });
});
