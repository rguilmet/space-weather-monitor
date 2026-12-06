# Hyper-Context Anchor: Space Weather Monitor (`v8.17.0`)

* **Core Stack, Live APIs & Refresh Cadences:**
  * **Stack & Versioning:** Vite 6 (`^6.4.1`) + Tailwind CSS v4 + Vanilla ES modules + `suncalc` + **ESLint 10** + **Vitest 5** (`jsdom` + `tests/setup.js`); single-source `"version"` in [`../package.json`](../package.json) injected as `__APP_VERSION__` / `__APP_BUILD_DT__` by [`../vite.config.js`](../vite.config.js) (`dist/sw.js` stamped at build time).
  * **Space Weather Feeds (`src/config/swm-config.js`):** NOAA SWPC (`propagated-solar-wind` `60 s`, `Kp` `15 m` JSON + `3-day-geomag-forecast.txt` UTC-gap backfill, GOES X-ray / solar regions / F10.7 `5 m`, `HPI` `5 m`, `OVATION` `10 m`); NASA DONKI (`CME`, `CMEAnalysis`, `WSAEnlilSimulations` `1 h`, default `DEMO_KEY`).
  * **Local Sky & Ground Truth:** Open-Meteo 4-model consensus (`gfs_seamless`, `ecmwf_ifs025`, `icon_seamless`, `gem_seamless`; `minutely_15=` 4 slots + `hourly=`, `30 m` fallback + `15 m` rollover sync `:00/:15/:30/:45 + 15s`, fallback `45.0, -70.0`) + US NWS/METAR (`api.weather.gov` `/points` -> `/stations?limit=3` -> `/observations/latest`, `Accept: application/geo+json` only, 4-decimal coords, non-US `404` suppression) + 2h manual `"Report Local Sky"` override. All `fetch()` calls route through `fetchWithTimeout()` (`15 s` in `src/utils/network.js`).

* **UI, Card Deck & Persistence Architecture (`src/`):**
  * **Symmetric MVC & Selective Render:** Models (`src/models/`) own fetching, normalization, and physics; Views (`src/views/`) own DOM/SVG rendering; `src/main.js` + `src/core/store.js` manage dirty-flag selective rendering (`tick(false)` on background fetchers).
  * **Card Registry & Config (`src/core/card-registry.js`, `src/config/swm-config.js`):** 17 cards across 4 sections (`hero`, `grid`, `astro`, `panorama`), 3 presets (`aurora-chase`, `compact-tactical`, `local-sky`), single-source thresholds (`CONFIG`, `CELESTIAL_CONFIG`, `WEATHER_CONFIG`), and 35-entry `MODULE_MANIFEST` (including split `swm-model-kp.js`, `swm-model-nws.js`, `swm-view-hud.js`, `swm-view-sky-editor.js`, `cme-radar-svg.js`).
  * **`safeStorage` Keys (`src/utils/storage.js`):** `userLat`, `userLon`, `userLocationName`, `auroraAppTimezone`, `nasa_api_key`, `swm_night_vision`, `swm_weather_units`, `swm_manual_sky_v1`, `swm_card_layout_v1`, `swm_horizon_profile_v1`, `swm_horizon_photo_v1`, `swm_sky_azimuth`, `swm_sky_constellations`.

* **Hard Roadblocks (Zero-Tolerance):**
  1. **Strict CSP & XSS Hygiene:** Never use inline `on*=` handlers; wrap untrusted API strings/URLs with `escapeHtml()` / `safeExternalUrl()` (`src/utils/sanitize.js`); neutralize CSV formula prefixes (`= + - @ \t \r`) in `src/diagnostics/swm-diagnostics.js`.
  2. **Symmetric MVC & `safeStorage` Boundary:** Never touch the DOM or `localStorage` inside `src/models/`; never fetch or mutate model state inside `src/views/`; route all persistence through `safeStorage`.
  3. **Privacy & Key Scrubbing:** Never commit API keys, personal GPS coordinates, user paths, or `file:///` URIs (`scripts/check_secrets.py`). Never place `nasa_api_key` into `<a>` `href` or `public/sw.js` Cache Storage (`toSafeCacheKey()` strips sensitive params).
  4. **Classic Service Worker:** Keep `public/sw.js` free of ES `export` syntax; `vite.config.js` stamps `swm-vX.Y.Z` into `dist/sw.js`.
  5. **Temporal Symmetry & Sequencing:** LIVE and TEST modes share the 30-day upstream stream and `src/utils/time.js`; weather keeps monotonic `_fetchSeq` and timestamp updates gated on fetch success.

* **Build, Verification & Git Gates:**
  * **PowerShell 5.1 Verify:** `$env:Path = 'C:\Program Files\nodejs;' + $env:Path; npm run verify` (runs `eslint .`, `vitest run`, `vite build`, `check_secrets.py`, `verify_docs.py`; use `;`, never `&&` or `||`).
  * **Pre-Push Hook Safety:** Stage new files (`git add`) before `check_secrets.py` (`git ls-files`); keep personal sky photos under `.gitignore`'d `images/panorama/`.
  * **Skills:** [`skills/swm-release-verify/SKILL.md`](skills/swm-release-verify/SKILL.md) | [`skills/swm-horizon-panorama/SKILL.md`](skills/swm-horizon-panorama/SKILL.md) | [`skills/swm-api-diagnostics/SKILL.md`](skills/swm-api-diagnostics/SKILL.md).
  * **Active Roadmap & Docs:** [`../plans/plan_5_ecowitt_pws_integration.md`](../plans/plan_5_ecowitt_pws_integration.md) | [`../plans/archive/README.md`](../plans/archive/README.md) | [`../doc/critical_design_review_v2.md`](../doc/critical_design_review_v2.md) | [`session_handoff.md`](session_handoff.md).
