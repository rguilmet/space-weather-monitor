---
name: swm-horizon-panorama
description: >-
  Solar-calibrated dual-fisheye unwrap, 72-bin horizon obstruction tracing, QA
  overlay inspection, and Horizon Editor import workflow for Space Weather
  Monitor. Use when running scripts/build_horizon_panorama.py or tuning Sky Panorama.
---

# Space Weather Monitor Horizon & Panorama Workflow

Follow this runbook when generating a custom 360 degx90 deg equirectangular sky panorama and 5 deg-azimuth horizon mask via [`../../../scripts/build_horizon_panorama.py`](../../../scripts/build_horizon_panorama.py).

## 1. Privacy & File Staging

1. Keep raw dual-fisheye captures, unwrapped panoramas (`skyline_360x90.jpg`), exported profiles (`swm-horizon-profile.json` / `.txt`), and QA overlays strictly inside `.gitignore`'d `images/panorama/`.
2. **Never commit personal photos or real observer GPS coordinates** into tracked files or tests; use synthetic coordinates (`45.0`, `-70.0`) in any documented examples.
3. Confirm Python prerequisites are available (`numpy` and `Pillow`).

## 2. Run Dual-Fisheye Unwrap & Solar Calibration

Run [`../../../scripts/build_horizon_panorama.py`](../../../scripts/build_horizon_panorama.py) from the repo root (adjust `--front-side` / `--back-side` / `--*-sun-side` and `--tz-offset` to match your camera orientation and EXIF clock):

```powershell
python scripts/build_horizon_panorama.py `
  --front images/panorama/front.jpg `
  --back images/panorama/back.jpg `
  --front-side left `
  --back-side right `
  --front-sun-side left `
  --back-sun-side left `
  --lat 45.0 --lon -70.0 `
  --tz-offset -5 `
  --eye-height-in 63.0 `
  --out-dir images/panorama/out `
  --qa-overlay images/panorama/out/qa_overlay.jpg
```

Optional overrides when EXIF metadata is unavailable or custom optics are used:
* Explicit optical-axis azimuths (deg True North): `--north-az`, `--south-az`
* Explicit UTC timestamps: `--front-time`, `--back-time`
* Per-photo coordinates: `--front-lat`, `--front-lon`, `--back-lat`, `--back-lon`
* Optics & output size: `--half-fov` (default `97.5`), `--lens-radius-ratio` (default `0.9796`), `--width` (`2400`), `--height` (`600`)

## 3. Visual QA & Dashboard Verification

1. Inspect `qa_overlay.jpg` before importing:
   * Check solar glare alignment against the yellow `SUN Az / Alt` crosshair.
   * Check East/West blend seams for clean alignment across horizons.
   * Confirm the green traced `72`-bin (`5 deg` step) horizon curve hugs local trees/ridges without false sky cutouts.
2. Start `npm run dev` (or open the deployed app) and open **Sky Panorama -> Edit Horizon**:
   * Load `skyline_360x90.jpg` as the custom background panorama and import `swm-horizon-profile.json`.
   * Toggle **TEST** mode across noon, golden hour, twilight, moonlit night, and moonless night to verify `#sky-photo-auto-lighting` (**Auto Day/Night**) transitions (`Day` / `Twilight` / `Moonlit` / `Night` / `Raw`) and `#skyPhotoNightMask` sky fade.

## 4. Security Verification

Before any Git commit in the repo, verify personal photos remain untracked and clean:

```powershell
git status -s
python scripts/check_secrets.py
```
