# Plan 5: Personal Weather Station (Ecowitt PWS) Integration

**Status:** Complete & Archived (`v8.20.6`)  
**Delivered Releases:** `v8.19.0` (Wave A) -> `v8.20.0` (Waves B & C) -> `v8.20.2`-`v8.20.3` (AQIN moved into the 1/2-width weather grid, full 6-block WH46 AQI combo, default card order) -> `v8.20.4`-`v8.20.6` (**Property Sensors** rename, per-sensor and device battery/power telemetry, WH34 `temperature_sensor_ch*` battery key)  
**Parent Index:** [`../README.md`](../README.md) | **Archive Index:** [`README.md`](README.md) | **Preceding Plan:** [`plan_6_weather_radar_and_satellite.md`](plan_6_weather_radar_and_satellite.md)  
**Architectural Guardrails:** [`../../AGENTS.md`](../../AGENTS.md) | [`../../.agents/hyper-context-anchor.md`](../../.agents/hyper-context-anchor.md)

---

## 1. Objective & Hardware Baseline

Integrate live backyard telemetry from the user's personal **Ecowitt Weather Station (PWS)** into **Space Weather Monitor (SWM)** so aurora chasers get real on-site surface conditions alongside 4-model Open-Meteo cloud forecasts, Plan 6 radar/satellite imagery, and nearest NWS/METAR airport ceilometers.

### Confirmed User Hardware Baseline
- **Console:** **Ecowitt HP2560** (pushes telemetry to Ecowitt Cloud v3 and Customized HTTP servers; does *not* expose a GW1100/GW2000 local `/get_livedata_info` pull API).
- **Outdoor Weather & Lightning Group:**
  - **WS90 (Wittboy 7-in-1):** Outdoor temperature/RH, ultrasonic wind/gust/direction, solar irradiance/UVI, haptic piezo rain onset (`rainfall_piezo`).
  - **WH40:** Tipping-bucket rain gauge (`rainfall` event/hourly/daily totals alongside WS90 instant rain detection).
  - **WH57:** Lightning detector (lightning distance, daily strike count, last strike timestamp).
  - **HP2560 Built-in Barometer:** Relative/absolute barometric pressure.
- **Indoor Air Quality Group:**
  - **AQIN / WH46 (`co2_aqi_combo`, `pm1_aqi_combo`, `pm25_aqi_combo`, `pm4_aqi_combo`, `pm10_aqi_combo`, `t_rh_aqi_combo`):** Indoor CO2 (`ppm`), PM1.0 / PM2.5 / PM4.0 / PM10 (`ug/m^3`) with real-time and 24 h AQI, and indoor Temp/RH. Powered by external DC (reported as `aqi_combo_sensor = 6`) or batteries.
- **Multi-Zone Probes:** **8x WH31E** (`temp_and_humidity_ch1`..`ch8`), **6x WH34** (`temp_ch1`..`ch6`; the console supports up to 8), and **1x Soil Probe** (`soil_ch1`).

### Non-Goals
- Never store or commit real Ecowitt `application_key`, `api_key`, console `mac`, or personal sensor room labels/locations in Git.
- Never make all 15 individual WH31E/WH34/Soil probes separate top-level cards in `card-registry.js` (to prevent dashboard & Cards Manager bloat); group them cleanly inside one toggleable multi-zone card with custom per-channel labels.
- Never replace Open-Meteo cloud cover (`cloud_cover`, L/M/H layers, 12h clearing) with daytime-only solar irradiance heuristics alone.

---

## 2. Connectivity & Transport Architecture (Option A Default + Option B Relay)

Live header inspection on `2026-12-06` against **`https://api.ecowitt.net/api/v3/device/real_time`** with `Origin: https://rguilmet.github.io` confirmed:
- `Access-Control-Allow-Origin: https://rguilmet.github.io`
- `Access-Control-Max-Age: 86400`
- Standard JSON (`application/json; charset=utf-8`), compatible with CORS-safelisted `GET` (`fetchWithTimeout(url, { credentials: 'omit' })`).

Support **both** Option A and Option B behind a single transport selector in **Settings -> PWS**:

| Option | Transport & Endpoint | Default / Use Case | Security / Tradeoffs |
| :--- | :--- | :--- | :--- |
| **Option A (Default): Direct Ecowitt Cloud API v3** | `GET https://api.ecowitt.net/api/v3/device/real_time?application_key=...&api_key=...&mac=...&call_back=all&temp_unitid=1&wind_speed_unitid=7&pressure_unitid=3&rainfall_unitid=12&solar_irradiance_unitid=16` | **Turnkey default** -- works directly on GitHub Pages & localhost with zero external server | `application_key` + `api_key` + `mac` stored solely in local `safeStorage`; explicit unit IDs lock output to ` degC`, `km/h`, `hPa`, `mm`, `W/m^2`. |
| **Option B (Optional): Custom HTTPS Relay URL** | Single user-owned HTTPS JSON endpoint (e.g., ~30-line Cloudflare Worker forwarding Ecowitt Cloud v3 or receiving HP2560 Customized HTTP push every 16 s, or Home Assistant tunnel) | Optional zero-client-key / kiosk / multi-device mode | Keeps Ecowitt API keys completely out of the browser and decouples cadence from Ecowitt cloud if using Customized Upload; requires user-hosted endpoint. |

**Rate Limit & Cadence Safety:** Ecowitt Cloud API v3 permits 1 req/sec per key; polling at `CONFIG.REFRESH_RATES.PWS = 60000` (60 s) stays ~60x under limits while capturing WS90 wind gusts and rain onset quickly.

---

## 3. Normalized Data Model (`src/models/swm-model-pws.js`)

Follow **Symmetric MVC** (zero DOM or `localStorage` calls inside `src/models/`):

1. **Cloud v3 & Relay Normalization (`parseEcowittPayload(json, now)`):**
   - Validates `code === 0` (or pre-normalized relay schema) and extracts:
     - **Outdoor:** `outdoor` (`tempC`, `feelsLikeC`, `dewPointC`, `humidity`), `wind` (`speedKmh`, `gustKmh`, `dirDeg`), `pressure` (`relHpa`, `absHpa`), `solar_and_uvi` (`solarWm2`, `uvi`).
     - **Dual Rain:** Parses both `rainfall_piezo` (WS90 instant drizzle/onset detection + piezo totals) and `rainfall` (WH40 calibrated tipping-bucket rate/event/daily totals) cleanly side-by-side without conflating them.
     - **Lightning (`lightning` WH57):** `distanceKm`, `count`, `lastStrikeTime`, `ageMin`.
     - **Indoor Air Quality (`co2_aqi_combo`, `pm1/pm25/pm4/pm10_aqi_combo`, `t_rh_aqi_combo`; legacy `indoor` / `indoor_co2` fallbacks):** `co2Ppm`, per-band `{ ugM3, aqi, aqi24h, avg24hUgM3 }`, `tempC`, `humidity`.
     - **Multi-Zone Probes:** Normalized arrays for `wh31e` (`temp_and_humidity_ch1..8`), `wh34` (`temp_ch1..8`), and `soil` (`soil_ch1..8`), each carrying `channel`, value(s), and a normalized `battery` (`{ label, isLow }`).
     - **Device Power (`data.battery` -> `batteries.devices`):** WS90 haptic array battery (low `< 2.4 V`) and capacitor (low `< 1.8 V`), WH40 rainfall sensor, WH57 lightning (0-5 bars), and AQIN (` DC` or 0-5 bars). Per-channel zone batteries use `temp_humidity_sensor_ch*` (WH31E), `temperature_sensor_ch*` (WH34), and `soilmoisture_sensor_ch*` (Soil).
2. **Freshness & Pressure Tendency:**
   - Flag readings older than `PWS_MAX_AGE_MIN` (`30` min) as stale so aged data never overrides live conditions.
   - Maintain a rolling 3-hour `pressureHpa` history buffer to derive barometric tendency (`Rising >= +1.0 hPa/3h`, `Falling <= -1.0 hPa/3h`, `Steady`).

---

## 4. Viewing Conditions Fusion & 3-Card Toggleable Architecture

### Verdict & Field Priority Hierarchy
1. **Manual Local Sky Report** (`swm_manual_sky_v1`, 2h TTL) -- explicit observer override.
2. **Live Backyard PWS Rain Override** -- fresh WS90 `rainfall_piezo.rain_rate > 0` or WH40 `rainfall.rain_rate > 0` forces `red` (`Obscured: Backyard Rain Detected (PWS)`), catching backyard drizzle/showers immediately even when airport METARs stay dry.
3. **NWS / METAR Ceilometer** (`api.weather.gov`) -- ground-truth airport cloud base & present weather.
4. **Open-Meteo 4-Model Consensus** (`minutely_15=` / `hourly=`) -- cloud cover, L/M/H layers, 12h clearing timeline.

### Surface Metric Replacement on Local Sky & Tactical HUD
- In **LIVE mode** with fresh PWS telemetry (`ageMin <= 30`):
  - Display PWS outdoor `Temp`, `Feels Like`, `Dew Point` (condensation/frost spread warning when `T - Td <= 2  degC`), `RH`, and `Wind Speed / Gust / Direction` tagged with a `PWS` pill.
  - Keep Open-Meteo `cloud_cover`, L/M/H cloud layers, visibility, and 12h cloud trend intact.
- In **TEST / SIM mode**, hide live PWS telemetry (matching METAR gating) so simulated dates never blend with current backyard readings.

### 3 Dedicated Toggleable Cards (`src/core/card-registry.js`, category `'local-weather'`)

| Card ID | Section / Width | Included Sensors & Rationale |
| :--- | :--- | :--- |
| **`pws-outdoor`** -- *Backyard Weather (PWS)* | `astro` (`lg:grid-cols-2`, 2 per row) | **Backyard Weather & Sky:** WS90 temp/dew/RH/wind/gust/solar/UVI + Barometer 3h trend + **Dual Rain** (WS90 piezo onset + WH40 tipping-bucket totals) + **WH57 Lightning** (`km`, strike count, last strike age) + device power strip (WS90, capacitor, rain, WH57). |
| **`pws-zones`** -- *Property Sensors (PWS)* | `astro` (`lg:grid-cols-2`, 2 per row) | **Multi-Zone Probes (8x WH31E, 6-8x WH34, soil):** Responsive mini-tile grid inside one toggleable card with per-channel show/hide toggles, editable room/zone aliases stored only in `safeStorage` (avoids 15+ separate cards in `CardRegistry`), per-sensor battery badges, and a header low-battery count. WH34 tiles switch from 3 to 4 columns at 7+ probes. |
| **`pws-aqin`** -- *Indoor Air Quality (AQIN)* | `astro` (`lg:grid-cols-2`, 2 per row, after Property Sensors) | **Indoor Air Quality (AQIN):** Full 6-block WH46/AQIN telemetry (`co2_aqi_combo`, `pm1_aqi_combo`, `pm25_aqi_combo`, `pm4_aqi_combo`, `pm10_aqi_combo`, `t_rh_aqi_combo`) with CO2 + 24h avg, PM1.0/2.5/4.0/10 `ug/m^3` + real-time/24h AQI pills, indoor Temp/RH in a 3x2 grid, and a live ` DC` / battery-bar power badge. |

*(Preset behavior: all 3 PWS cards are enabled by default and render a **Configure PWS** prompt until credentials/URL are set; `Compact Tactical` keeps telemetry lean while `Local Sky & PWS Foundation` showcases them. Card layouts migrate automatically via `schemaVersion: 2` in `card-registry.js`.)*

---

## 5. Security, CSP, Service Worker & Secrets Hygiene

- **Browser Persistence (`src/utils/storage.js`):** Store PWS transport mode, Cloud v3 `application_key` + `api_key` + `mac`, Relay URL (`swm_pws_config_v1`), and custom channel labels (`swm_pws_labels_v1`) exclusively in `safeStorage`. Provide `redactPwsUrl()` so errors/diagnostics never log credentials.
- **Settings UI (`src/ui/settings-controller.js` + `index.html`):** Add **PWS** section in Settings with Option A (`application_key`, `api_key`, `mac` masked inputs + eye toggles) vs Option B (`Relay URL` input), **Test Connection** live sensor discovery preview (reporting how many WH31E/WH34/Soil/AQIN/WH57/WH40/WS90 channels responded), and **Clear Credentials**.
- **Content Security Policy (`index.html`):** Add `https://api.ecowitt.net` to `connect-src` (note: custom HTTPS Option B relays must declare explicit origin policy or document self-hosted origin guidance).
- **Service Worker (`public/sw.js`):** Bypass Cache Storage (`network-only`) for `api.ecowitt.net` and extend `SENSITIVE_PARAMS` in `toSafeCacheKey()` with `application_key` and `mac`.
- **Automated Secret Scan (`scripts/check_secrets.py`):** Add regex coverage for Ecowitt 32-hex key query params and non-example `mac=` patterns.

---

## 6. Phased Execution Waves & Verification Gates

### Wave A -- Core PWS Model, Dual Transport (A/B), Settings UI & Security (`v8.19.0` -- Complete)
- Implement `src/models/swm-model-pws.js` (Option A Cloud v3 + Option B relay adapter), `CONFIG.REFRESH_RATES.PWS`, CSP/SW hardening, `check_secrets.py` patterns, and Settings PWS tab + Test Connection.
- **Gate:** Offline Vitest suite covering HP2560/WS90/WH40/WH57/AQIN/8xWH31E/6xWH34/Soil JSON fixtures, stale checks, credential redaction, and `toSafeCacheKey()`; `npm run verify` clean.

### Wave B -- Viewing Conditions Fusion & `card-pws-outdoor` (`v8.20.0` -- Complete)
- Fuse WS90/WH40 into *Viewing Conditions* & *Tactical HUD* (`Manual` > `PWS Rain` > `NWS METAR` > `Open-Meteo`), ship `card-pws-outdoor` (`src/views/swm-view-pws.js`), and enforce TEST-mode gating.
- **Gate:** Unit tests for dual piezo+WH40 rain overrides, XSS escaping, TEST-mode hiding, and `npm run verify` clean (`tests/plan5-waves-bc-pws-ui.test.js`).

### Wave C -- `pws-aqin`, `pws-zones` & Live Validation (`v8.20.0` -- Complete)
- Added `pws-aqin` (`src/views/swm-view-pws.js`, AQIN air quality) and `pws-zones` (`src/views/swm-view-pws-zones.js`, customizable labels & visibility for `8x WH31E`, `6x WH34`, `1x Soil Probe` persisted in `swm_pws_labels_v1`), wired into `src/main.js` and `card-registry.js`, updated `CHANGELOG.md`, and tagged `v8.20.0`. Live validation against the user's HP2560 station drove the follow-up refinements below.

### Post-Release Refinements (`v8.20.2`-`v8.20.6` -- Complete)
- `v8.20.2` / `v8.20.3`: moved AQIN into the 1/2-width `astro` weather grid, parsed all 6 WH46 combo blocks, and fixed default order (`sun`, `moon` first; AQIN after Property Sensors) with a `schemaVersion: 2` layout migration.
- `v8.20.4`: renamed **Property & Soil Zones** to **Property Sensors (PWS)**, added per-sensor battery badges, and 4-column WH34 layout for 7-8 probes.
- `v8.20.5` / `v8.20.6`: added WS90 / capacitor / rain / WH57 / AQIN (` DC` or bars) power indicators, and mapped the WH34 battery key `temperature_sensor_ch*` returned by Ecowitt Cloud v3.

---

## 7. Confirmed Design Decisions (`2026-12-06`)

1. **Hardware Target:** HP2560 console + WS90 + WH40 + WH57 + AQIN + 8x WH31E + 6x WH34 + 1x Soil Probe.
2. **Transport Support:** Both **Option A (Default: Direct Ecowitt Cloud API v3)** and **Option B (Optional: Custom HTTPS Relay URL)** supported in Settings.
3. **Card Layout:** 3 toggleable cards (`pws-outdoor` unified outdoor group, `pws-aqin` dedicated indoor air quality card, and `pws-zones` -- *Property Sensors* -- unified customizable grid for WH31E/WH34/Soil probes).
4. **Execution Sequence:** Build [**Plan 6 (Weather Radar & GOES Satellite)**](plan_6_weather_radar_and_satellite.md) first, then begin Plan 5 Wave A.
