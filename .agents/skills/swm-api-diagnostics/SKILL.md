---
name: swm-api-diagnostics
description: >-
  Offline fixture testing, live feed smoke checks, and failure-signature triage
  for Space Weather Monitor external APIs (NOAA SWPC, NASA DONKI, Open-Meteo
  4-model minutely_15/hourly sky consensus).
---

# Space Weather Monitor API Diagnostics Workflow

Follow this runbook when diagnosing telemetry anomalies, model disagreements, or parser edge cases across SWM's external feeds.

## 1. Context Hygiene & Privacy

1. Never use personal coordinates or real NASA API keys in logged commands, tests, or docs; use the default observatory placeholder (`lat=45.0&lon=-70.0`) and `DEMO_KEY`.
2. Never paste raw multi-kilobyte upstream JSON payloads into chat; query only the active slot or summary metrics you need.

## 2. Offline Fixture Regression Check

Run the targeted Vitest parser and feed suites against captured snapshots in `tests/fixtures/` (`noaa_solar_wind.json`, `noaa_kp_forecast.json`, `noaa_hpi.txt`, `noaa_ovation_sample.json`, `noaa_goes_xray.json`, `noaa_f107_flux.json`, `noaa_solar_regions.json`, `open_meteo_clear_sky.json`):

```powershell
$env:Path = 'C:\Program Files\nodejs;' + $env:Path
npx vitest run tests/parsers.test.js tests/weather-viewing-conditions.test.js tests/plan4-wave-a.test.js
```

## 3. Live Feed Smoke Checks

All upstream endpoints are centralized in `API_ENDPOINTS` (`src/config/swm-config.js`) and fetched via `fetchWithTimeout()` (`15 s` timeout in `src/utils/network.js`):

| Feed | Upstream Endpoint / Params | Notes |
| :--- | :--- | :--- |
| **Solar Wind / IMF** | `services.swpc.noaa.gov/products/geospace/propagated-solar-wind.json` | 1 m cadence; L1 lag surfaced on `Bz` card |
| **Kp Forecast** | `services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json` | 15 m refresh; geomagnetic req threshold lines |
| **HPI & OVATION** | `aurora-nowcast-hemi-power.txt` & `ovation_aurora_latest.json` | 5 m / 10 m cadences; feeds HUD & Aurora card |
| **GOES / Regions / F10.7** | `xrays-1-day.json`, `solar_regions.json`, `f107_cm_flux.json` | 5 m refresh; boolean success return gates footer TS |
| **NASA DONKI** | `api.nasa.gov/DONKI/{CME,CMEAnalysis,WSAEnlilSimulations}` | `DEMO_KEY` low quota; user key scrubbed from SW cache |
| **Open-Meteo 4-Model** | `api.open-meteo.com/v1/forecast` (`gfs_seamless`, `ecmwf_ifs025`, `icon_seamless`, `gem_seamless`) | Queries `minutely_15=` (4 slots) + `hourly=` (12 h+) |
| **NWS / METAR Ground Truth** | `api.weather.gov/points/{lat},{lon}` -> `observationStations?limit=3` -> `/stations/{id}/observations/latest` | 4-decimal coords, `Accept: application/geo+json` only, US-only (caches HTTP `404`) |

Quick PowerShell live probe for the 4-model `minutely_15=` Open-Meteo slot (`45.0, -70.0`):

```powershell
$url = 'https://api.open-meteo.com/v1/forecast?latitude=45.0&longitude=-70.0&models=gfs_seamless,ecmwf_ifs025,icon_seamless,gem_seamless&minutely_15=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,weather_code,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m&forecast_minutely_15=4&timezone=GMT'
$r = Invoke-RestMethod -Uri $url -TimeoutSec 15
$r.minutely_15.time
```

## 4. Failure Signature Triage Reference

| Symptom / Signature | Root Cause | Action / Verification |
| :--- | :--- | :--- |
| Clear `0%` cloud despite overcast sky | Open-Meteo `current=` returns unsuffixed first model (`GFS/HRRR`) only | Confirm `swm-model-weather.js` uses 4-model suffixed `minutely_15=` + median consensus & disagreement badge (`>= 30` spread) |
| Light drizzle missed (`cloud` high, `weather_code=3`) | `precipitation >= 0.1 mm` not reflected in WMO code | Check `_seriesEnsemble()` drizzle bump (`weather_code = 51`) and precip `>= half` rule |
| Models identical across 15 m steps except GFS/HRRR | `ECMWF`/`ICON`/`GEM` run 1–3 h grids interpolated onto `15 m` steps | Expected NWP behavior; use egg-timer tooltip cadence (`15m` / `1h`) and check model spread badge |
| Out-of-order location weather overwrite | Rapid Settings changes race slower responses | Verify monotonic `_fetchSeq` in `SWMWeatherModel` |
| Missing `10-200 GW` or GOES dip near equinox | GOES eclipse `<= 0` readings or stale NOAA packet | Check `energy === '0.1-0.8nm'` filter (`flux > 0`) and stale footer timestamp gating |
| NASA `429 Too Many Requests` / SW cache leak | `DEMO_KEY` rate limit or `api_key` in SW cache URL | Set personal key in Settings; confirm `toSafeCacheKey()` in `public/sw.js` strips `api_key` |
| Missing `METAR` row outside US or browser header block | Non-US HTTP `404` on `/points`, empty AWOS station, or custom `User-Agent` blocked by CORS | NWS caches `unsupported` cleanly on `404`; send only `Accept: application/geo+json` and let model try stations `1..3` |
