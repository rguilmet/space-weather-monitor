# Plan 5: Personal Weather Station (Ecowitt PWS) Integration

**Status:** Draft / Pre-Wave-A Questions Open  
**Target Releases:** `v8.18.0` (Wave A) → `v8.20.0` (Wave C)  
**Parent Index:** [`README.md`](README.md)  
**Architectural Guardrails:** [`../AGENTS.md`](../AGENTS.md) | [`../.agents/hyper-context-anchor.md`](../.agents/hyper-context-anchor.md)

---

## 1. Objective & Non-Goals

Integrate live backyard telemetry from a personal **Ecowitt Weather Station (PWS)** into **Space Weather Monitor (SWM)** so aurora chasers get real on-site surface conditions (rain detection, temperature, dew point/frost risk, wind/gusts, pressure tendency, solar irradiance, optional lightning distance) alongside 4-model Open-Meteo cloud forecasts and nearest NWS/METAR airport ceilometers.

### Goals
- Support zero-backend static hosting (`https://rguilmet.github.io/space-weather-monitor/`) out of the box with no required server infrastructure.
- Fuse fresh PWS surface telemetry into **Viewing Conditions (Local Sky)** and the **Tactical HUD**, overriding forecast wind/temp/rain while retaining Open-Meteo 4-model cloud layers, 12-hour clearing projections, and NWS METAR sky cover.
- Add an optional, registry-managed **Backyard PWS (`card-pws`)** card for barometric pressure trend, rainfall accumulation, solar irradiance/UVI, optional WH57 lightning alerts, and sensor battery health.
- Preserve **Symmetric MVC**, strict **CSP (`script-src 'self'`)**, `safeStorage` credential isolation, and zero secrets in Git or Service Worker Cache Storage.

### Non-Goals
- Never store or commit real Ecowitt `application_key`, `api_key`, MAC addresses, or private LAN IP addresses in the repository.
- Never replace Open-Meteo cloud cover (`cloud_cover`, L/M/H layers, 12h clearing) with daytime-only solar irradiance heuristics alone (backyard PWS hardware cannot measure night cloud base height).

---

## 2. Verified Connectivity & Transport Options

Live header inspection on `2026-12-06` against **`https://api.ecowitt.net/api/v3/device/real_time`** with `Origin: https://rguilmet.github.io` confirmed:
- `Access-Control-Allow-Origin: https://rguilmet.github.io`
- `Access-Control-Max-Age: 86400`
- Standard JSON response (`application/json; charset=utf-8`), compatible with CORS-safelisted `GET` (`fetchWithTimeout(url, { credentials: 'omit' })`, zero custom headers to avoid unnecessary preflight overhead).

| Mode | Transport & Endpoint | Hosting Compatibility | Security / Tradeoffs |
| :--- | :--- | :--- | :--- |
| **Mode A (Default): Direct Ecowitt Cloud API v3** | `GET https://api.ecowitt.net/api/v3/device/real_time?application_key=...&api_key=...&mac=...&call_back=all&temp_unitid=1&wind_speed_unitid=7&pressure_unitid=3&rainfall_unitid=12&solar_irradiance_unitid=16` | **Works directly on GitHub Pages & localhost** (`Access-Control-Allow-Origin` echoed) | Zero infra; `application_key` + `api_key` + `mac` reside only in browser `safeStorage`; explicit unit IDs lock API output to `°C`, `km/h`, `hPa`, `mm`, `W/m²`. |
| **Mode B (Optional): User-Owned HTTPS Relay** | Single HTTPS JSON endpoint (e.g., ~30-line Cloudflare Worker forwarding Ecowitt Cloud v3 or receiving Ecowitt Custom Upload) | Works on **GitHub Pages & localhost** | Keeps Ecowitt API keys off client `localStorage` altogether; ideal for shared kiosk screens. |
| **Mode C (Dev / LAN Kiosk): Local Gateway JSON** | `http://<lan-ip>/get_livedata_info` via Vite dev proxy (`/api/ecowitt-local`) or Tailscale HTTPS reverse proxy | Local `vite` dev / HTTPS LAN proxy only | Browsers block plain `http://` LAN fetches from `https://rguilmet.github.io` (mixed content); Mode C documents local proxy only. |

**Rate Limit & Cadence Safety:** Ecowitt Cloud API v3 allows up to 1 req/sec per application/key; polling at `CONFIG.REFRESH_RATES.PWS = 60000` (60 s) or `120000` (120 s) stays ~60× below limits while tracking fast wind/rain changes.

---

## 3. Normalized Data Model (`src/models/swm-model-pws.js`)

Follow **Symmetric MVC** (zero DOM or `localStorage` calls inside `src/models/`):

1. **Dual Payload Parsers:**
   - `parseEcowittCloudV3(json, now)`: validates `code === 0` and extracts `data.outdoor` (`temperature`, `feels_like`, `dew_point`, `humidity`), `data.wind` (`wind_speed`, `wind_gust`, `wind_direction`), `data.pressure` (`relative`, `absolute`), both `data.rainfall` and `data.rainfall_piezo` (`rain_rate`, `event`, `daily`, favoring piezo when populated or explicitly selected), `data.solar_and_uvi` (`solar`, `uvi`), optional `data.lightning` (WH57: `count`, `distance`, `time`), optional `data.indoor`, and `data.battery`.
   - `parseEcowittLocalGateway(json, now)`: normalizes `get_livedata_info` (`common_list`, `wh25`, `piezoRain`, `rain`, `lightning`) into the same canonical SWM PWS state shape.
2. **Metric Unit Canonicalization:** Request SI/metric units explicitly from Cloud v3 (`°C`, `km/h`, `hPa`, `mm`, `W/m²`) and apply runtime unit conversion in Views (reusing Local Sky `°C / °F`, `km/h / mph / kts` toggle conventions).
3. **Freshness & Pressure Tendency:**
   - Reject/flag observations older than `PWS_MAX_AGE_MIN` (`30` min).
   - Maintain an in-memory 3-hour `pressureHpa` ring buffer to derive barometric tendency (`Rising ≥ +1.0 hPa/3h`, `Falling ≤ -1.0 hPa/3h`, `Steady`).

---

## 4. Viewing Conditions (Local Sky) Fusion & Dedicated PWS Card

### Verdict & Field Priority Hierarchy
1. **Manual Local Sky Report** (`swm_manual_sky_v1`, 2h TTL) — highest explicit observer override.
2. **Live Backyard PWS Rain Override** — if active fresh `rainRateMmHr > 0` (mechanical bucket or WS90 piezo), force status to `red` (`Obscured: Backyard Rain Detected (PWS)`), beating stale NWP forecasts or distant airport METARs.
3. **NWS / METAR Ceilometer** (`api.weather.gov`) — ground-truth airport cloud base & present weather.
4. **Open-Meteo 4-Model Consensus** (`minutely_15=` / `hourly=`) — cloud cover, L/M/H layers, 12h clearing timeline.

### Surface Metric Replacement on Local Sky & HUD
- When fresh PWS data (`ageMin <= 30`, LIVE mode only) is present:
  - Display PWS outdoor `Temp`, `Feels Like`, `Dew Point` (frost/condensation alert when `T - Td <= 2°C`), `RH`, and `Wind Speed / Gust / Direction` tagged with a subtle `PWS` pill.
  - Keep Open-Meteo `cloud_cover`, L/M/H cloud layers, visibility, and 12h cloud trend intact.
  - Optional daytime cue: compare PWS `solarIrradiance` (`W/m²`) against `SunCalc` theoretical clear-sky elevation to note daytime bright sun vs overcast attenuation.
- In **TEST / SIM mode**, hide live PWS station data (matching METAR gating behavior) so historical replays never mix present backyard readings with simulated dates.

### Optional Dedicated Card (`card-pws` + `src/views/swm-view-pws.js`)
- Register `card-pws` in `src/core/card-registry.js` under category `'local-weather'` (auto-visible when PWS is configured, toggleable via Settings → Cards and presets).
- Layout: Temperature/Dew/Humidity header, Wind Rose + Gust pill, Barometric Pressure (`hPa` / `inHg`) + 3h trend arrow, Rain (`Rate`, `Event`, `Daily`), Solar (`W/m²` & `UVI`), optional WH57 Lightning (`distance km`, `strikes today`, `last strike age`), and sensor age / low-battery warning badge.

---

## 5. Security, CSP, Service Worker & Secrets Hygiene

- **Browser Persistence (`src/utils/storage.js`):** Store PWS mode, Cloud v3 `application_key` + `api_key` + `mac` (or relay URL) solely inside `safeStorage` (`swm_pws_config_v1`). Export a `redactPwsUrl()` helper so diagnostics/console logs never print raw credentials.
- **Settings UI (`src/ui/settings-controller.js` + `index.html`):** Add a dedicated **Local PWS** subsection/tab with masked `password` inputs (`show/hide` toggle), unit/rain-sensor selector (Mechanical vs Piezo), **Test Connection** button with live payload summary, and **Clear PWS Credentials** button.
- **Content Security Policy (`index.html`):** Add `https://api.ecowitt.net` to `connect-src`.
- **Service Worker (`public/sw.js`):**
  - Never cache personal telemetry responses (`api.ecowitt.net` handled as `network-only` rather than stale-while-revalidate `API_HOSTS`).
  - Extend `SENSITIVE_PARAMS` in `toSafeCacheKey()` with `application_key` and `mac` alongside `api_key`, `apikey`, `key`, `token`.
- **Automated Secret Scan (`scripts/check_secrets.py`):** Add regex coverage for Ecowitt 32-hex API keys (`application_key=`/`api_key=`) and non-example `mac=` patterns.

---

## 6. Phased Execution Waves & Verification Gates

### Wave A — Core PWS Model, Settings UI & Security Hardening (`v8.18.0`)
- Implement `src/models/swm-model-pws.js`, `CONFIG.REFRESH_RATES.PWS`, CSP/SW hardening, `check_secrets.py` rule update, and Settings UI + Test Connection.
- **Gate:** Vitest fixtures (`tests/fixtures/ecowitt_v3_sample.json`, `ecowitt_piezo_wh57_sample.json`) testing Cloud v3 & local gateway parsing, stale age guards, credential redaction, and SW `toSafeCacheKey()` scrubbing; `npm run verify` clean (`0` ESLint errors, all tests pass, Vite build clean, `check_secrets.py` & `verify_docs.py` pass).

### Wave B — Viewing Conditions Fusion & HUD Integration (`v8.19.0`)
- Wire `SWMPwsModel` polling into `src/main.js` (`tick(false)`), fuse live PWS rain/temp/dew/wind into `SWMWeatherModel.getState()`, `SWMViewWeather`, and `SWMViewHud`, and enforce LIVE-only gating in TEST mode.
- **Gate:** Unit tests for priority hierarchy (Manual > PWS Rain > METAR > Open-Meteo), XSS escaping on sensor/station names, TEST-mode suppression, and `npm run verify` clean.

### Wave C — Dedicated `card-pws`, Barometric Trend & Live Smoke Check (`v8.20.0`)
- Add `card-pws` to `index.html`, `src/core/card-registry.js`, and `src/views/swm-view-pws.js` (`< 550` LOC) with 3-hour barometric trend sparkline, rainfall summary, solar/UVI, WH57 lightning block, and sensor battery indicator.
- **Gate:** Live validation against the user's Ecowitt station over HTTPS (`npm run dev` / GitHub Pages), full `npm run verify`, `CHANGELOG.md` update, and annotated tag `v8.20.0`.

---

## 7. Pre-Wave-A Questions (Confirm Before Coding Wave A)

1. **Ecowitt Gateway & Sensor Array:** Which gateway/console (`GW1100`, `GW2000`, `HP2551`, etc.) and outdoor sensor (`WS69` tipping bucket vs `WS80/WS90` haptic piezo, plus any extras like `WH57` lightning or `WH31/WN31` soil/air probes) do you run?
2. **Preferred Connection Mode:** Direct **Ecowitt Cloud API v3** (`application_key` + `api_key` + `mac` stored locally in browser `safeStorage`, verified CORS-enabled for GitHub Pages) or a custom **Cloudflare Worker / Home Assistant relay**?
3. **Dashboard Presence:** Do you want **both** fused surface metrics inside *Viewing Conditions (Local Sky)* and a standalone toggleable *Backyard PWS* card (`card-pws`), or fusion inside *Viewing Conditions* only?
