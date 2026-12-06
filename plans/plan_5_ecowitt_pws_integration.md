# Plan 5: Personal Weather Station (Ecowitt PWS) Integration

**Status:** Complete (`v8.20.2`)  
**Delivered Releases:** `v8.19.0` (Wave A) → `v8.20.0` (Waves B & C) → `v8.20.2` (AQIN 1/2-width weather placement & full 6-block WH46 AQI combo)  
**Parent Index:** [`README.md`](README.md) | **Preceding Active Plan:** [`plan_6_weather_radar_and_satellite.md`](plan_6_weather_radar_and_satellite.md)  
**Architectural Guardrails:** [`../AGENTS.md`](../AGENTS.md) | [`../.agents/hyper-context-anchor.md`](../.agents/hyper-context-anchor.md)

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
  - **AQIN (`pm25_co2` / `indoor`):** Indoor CO₂ (`ppm`), PM2.5 / PM10 (`µg/m³`), and indoor Temp/RH.
- **Multi-Zone Probes:** **8× WH31E** (`temp_and_humidity_ch1`..`ch8`), **6× WH34** (`temp_ch1`..`ch6`), and **1× Soil Probe** (`soil_ch1`).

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

Support **both** Option A and Option B behind a single transport selector in **Settings → PWS**:

| Option | Transport & Endpoint | Default / Use Case | Security / Tradeoffs |
| :--- | :--- | :--- | :--- |
| **Option A (Default): Direct Ecowitt Cloud API v3** | `GET https://api.ecowitt.net/api/v3/device/real_time?application_key=...&api_key=...&mac=...&call_back=all&temp_unitid=1&wind_speed_unitid=7&pressure_unitid=3&rainfall_unitid=12&solar_irradiance_unitid=16` | **Turnkey default** — works directly on GitHub Pages & localhost with zero external server | `application_key` + `api_key` + `mac` stored solely in local `safeStorage`; explicit unit IDs lock output to `°C`, `km/h`, `hPa`, `mm`, `W/m²`. |
| **Option B (Optional): Custom HTTPS Relay URL** | Single user-owned HTTPS JSON endpoint (e.g., ~30-line Cloudflare Worker forwarding Ecowitt Cloud v3 or receiving HP2560 Customized HTTP push every 16 s, or Home Assistant tunnel) | Optional zero-client-key / kiosk / multi-device mode | Keeps Ecowitt API keys completely out of the browser and decouples cadence from Ecowitt cloud if using Customized Upload; requires user-hosted endpoint. |

**Rate Limit & Cadence Safety:** Ecowitt Cloud API v3 permits 1 req/sec per key; polling at `CONFIG.REFRESH_RATES.PWS = 60000` (60 s) stays ~60× under limits while capturing WS90 wind gusts and rain onset quickly.

---

## 3. Normalized Data Model (`src/models/swm-model-pws.js`)

Follow **Symmetric MVC** (zero DOM or `localStorage` calls inside `src/models/`):

1. **Cloud v3 & Relay Normalization (`parseEcowittPayload(json, now)`):**
   - Validates `code === 0` (or pre-normalized relay schema) and extracts:
     - **Outdoor:** `outdoor` (`tempC`, `feelsLikeC`, `dewPointC`, `humidity`), `wind` (`speedKmh`, `gustKmh`, `dirDeg`), `pressure` (`relHpa`, `absHpa`), `solar_and_uvi` (`solarWm2`, `uvi`).
     - **Dual Rain:** Parses both `rainfall_piezo` (WS90 instant drizzle/onset detection + piezo totals) and `rainfall` (WH40 calibrated tipping-bucket rate/event/daily totals) cleanly side-by-side without conflating them.
     - **Lightning (`lightning` WH57):** `distanceKm`, `count`, `lastStrikeTime`, `ageMin`.
     - **Indoor Air Quality (`indoor`, `pm25_ch*` / `co2_aqi_combo` / `aqin`):** `co2Ppm`, `pm25UgM3`, `pm10UgM3`, `tempC`, `humidity`.
     - **Multi-Zone Probes:** Normalized arrays for `wh31e` (`temp_and_humidity_ch1..8`), `wh34` (`temp_ch1..6`), and `soil` (`soil_ch1`), each carrying `channelId`, value(s), unit, and `batteryStatus` from `data.battery`.
2. **Freshness & Pressure Tendency:**
   - Flag readings older than `PWS_MAX_AGE_MIN` (`30` min) as stale so aged data never overrides live conditions.
   - Maintain a rolling 3-hour `pressureHpa` history buffer to derive barometric tendency (`Rising ≥ +1.0 hPa/3h`, `Falling ≤ -1.0 hPa/3h`, `Steady`).

---

## 4. Viewing Conditions Fusion & 3-Card Toggleable Architecture

### Verdict & Field Priority Hierarchy
1. **Manual Local Sky Report** (`swm_manual_sky_v1`, 2h TTL) — explicit observer override.
2. **Live Backyard PWS Rain Override** — fresh WS90 `rainfall_piezo.rain_rate > 0` or WH40 `rainfall.rain_rate > 0` forces `red` (`Obscured: Backyard Rain Detected (PWS)`), catching backyard drizzle/showers immediately even when airport METARs stay dry.
3. **NWS / METAR Ceilometer** (`api.weather.gov`) — ground-truth airport cloud base & present weather.
4. **Open-Meteo 4-Model Consensus** (`minutely_15=` / `hourly=`) — cloud cover, L/M/H layers, 12h clearing timeline.

### Surface Metric Replacement on Local Sky & Tactical HUD
- In **LIVE mode** with fresh PWS telemetry (`ageMin <= 30`):
  - Display PWS outdoor `Temp`, `Feels Like`, `Dew Point` (condensation/frost spread warning when `T - Td ≤ 2 °C`), `RH`, and `Wind Speed / Gust / Direction` tagged with a `PWS` pill.
  - Keep Open-Meteo `cloud_cover`, L/M/H cloud layers, visibility, and 12h cloud trend intact.
- In **TEST / SIM mode**, hide live PWS telemetry (matching METAR gating) so simulated dates never blend with current backyard readings.

### 3 Dedicated Toggleable Cards (`src/core/card-registry.js`, category `'local-weather'`)

| Card ID | Section / Width | Included Sensors & Rationale |
| :--- | :--- | :--- |
| **`card-pws-outdoor`** | `astro` (`lg:grid-cols-2`, 2 per row) | **Backyard Weather & Sky:** WS90 temp/dew/RH/wind/gust/solar/UVI + Barometer 3h trend + **Dual Rain** (WS90 piezo onset + WH40 tipping-bucket totals) + **WH57 Lightning** (`km`, strike count, last strike age). |
| **`card-pws-aqin`** | `astro` (`lg:grid-cols-2`, 2 per row) | **Indoor Air Quality (AQIN):** Full 6-block WH46/AQIN telemetry (`co2_aqi_combo`, `pm1_aqi_combo`, `pm25_aqi_combo`, `pm4_aqi_combo`, `pm10_aqi_combo`, `t_rh_aqi_combo`) with CO₂ + 24h avg, PM1.0/2.5/4.0/10 `µg/m³` + real-time/24h AQI pills, and indoor Temp/RH in a 3×2 grid paired with the weather cards (`v8.20.2`). |
| **`card-pws-zones`** | `astro` (`lg:grid-cols-2`, 2 per row) | **Multi-Zone Probes (8× WH31E, 6× WH34, 1× Soil):** Responsive mini-tile grid inside one toggleable card with per-channel show/hide toggles and editable room/zone aliases stored only in `safeStorage` (avoids 15 separate cards in `CardRegistry`). |

*(Preset behavior: all 3 PWS cards default off or auto-appear only once PWS credentials/URL are configured; `Compact Tactical` keeps telemetry lean while `Local Sky & PWS Foundation` showcases them cleanly.)*

---

## 5. Security, CSP, Service Worker & Secrets Hygiene

- **Browser Persistence (`src/utils/storage.js`):** Store PWS transport mode, Cloud v3 `application_key` + `api_key` + `mac`, Relay URL (`swm_pws_config_v1`), and custom channel labels (`swm_pws_labels_v1`) exclusively in `safeStorage`. Provide `redactPwsUrl()` so errors/diagnostics never log credentials.
- **Settings UI (`src/ui/settings-controller.js` + `index.html`):** Add **PWS** section in Settings with Option A (`application_key`, `api_key`, `mac` masked inputs + eye toggles) vs Option B (`Relay URL` input), **Test Connection** live sensor discovery preview (reporting how many WH31E/WH34/Soil/AQIN/WH57/WH40/WS90 channels responded), and **Clear Credentials**.
- **Content Security Policy (`index.html`):** Add `https://api.ecowitt.net` to `connect-src` (note: custom HTTPS Option B relays must declare explicit origin policy or document self-hosted origin guidance).
- **Service Worker (`public/sw.js`):** Bypass Cache Storage (`network-only`) for `api.ecowitt.net` and extend `SENSITIVE_PARAMS` in `toSafeCacheKey()` with `application_key` and `mac`.
- **Automated Secret Scan (`scripts/check_secrets.py`):** Add regex coverage for Ecowitt 32-hex key query params and non-example `mac=` patterns.

---

## 6. Phased Execution Waves & Verification Gates

### Wave A — Core PWS Model, Dual Transport (A/B), Settings UI & Security (`v8.19.0` — Complete)
- Implement `src/models/swm-model-pws.js` (Option A Cloud v3 + Option B relay adapter), `CONFIG.REFRESH_RATES.PWS`, CSP/SW hardening, `check_secrets.py` patterns, and Settings PWS tab + Test Connection.
- **Gate:** Offline Vitest suite covering HP2560/WS90/WH40/WH57/AQIN/8×WH31E/6×WH34/Soil JSON fixtures, stale checks, credential redaction, and `toSafeCacheKey()`; `npm run verify` clean.

### Wave B — Viewing Conditions Fusion & `card-pws-outdoor` (`v8.20.0` — Complete)
- Fuse WS90/WH40 into *Viewing Conditions* & *Tactical HUD* (`Manual` > `PWS Rain` > `NWS METAR` > `Open-Meteo`), ship `card-pws-outdoor` (`src/views/swm-view-pws.js`), and enforce TEST-mode gating.
- **Gate:** Unit tests for dual piezo+WH40 rain overrides, XSS escaping, TEST-mode hiding, and `npm run verify` clean (`tests/plan5-waves-bc-pws-ui.test.js`).

### Wave C — `card-pws-aqin`, `card-pws-zones` & Live Validation (`v8.20.0` — Complete)
- Added `card-pws-aqin` (`src/views/swm-view-pws.js`, AQIN air quality) and `card-pws-zones` (`src/views/swm-view-pws-zones.js`, customizable labels & visibility for `8× WH31E`, `6× WH34`, `1× Soil Probe` persisted in `swm_pws_labels_v1`), wired into `src/main.js` and `card-registry.js`, updated `CHANGELOG.md`, and tagged `v8.20.0`.

---

## 7. Confirmed Design Decisions (`2026-12-06`)

1. **Hardware Target:** HP2560 console + WS90 + WH40 + WH57 + AQIN + 8× WH31E + 6× WH34 + 1× Soil Probe.
2. **Transport Support:** Both **Option A (Default: Direct Ecowitt Cloud API v3)** and **Option B (Optional: Custom HTTPS Relay URL)** supported in Settings.
3. **Card Layout:** 3 toggleable cards (`card-pws-outdoor` unified outdoor group, `card-pws-aqin` dedicated indoor air quality card, and `card-pws-zones` unified customizable grid for WH31E/WH34/Soil probes).
4. **Execution Sequence:** Build [**Plan 6 (Weather Radar & GOES Satellite)**](plan_6_weather_radar_and_satellite.md) first, then begin Plan 5 Wave A.
