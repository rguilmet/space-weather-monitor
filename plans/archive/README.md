# Archived Engineering Plans -- Space Weather Monitor

This directory preserves completed **Space Weather Monitor (SWM)** execution plans after every verification gate passed and their release history was captured in [`../../CHANGELOG.md`](../../CHANGELOG.md).

Return to the active roadmap index: [`../README.md`](../README.md).

## Completed Plans

| Plan | Completed Release | Scope Summary |
| :--- | :---: | :--- |
| [`plan_1_swm_hardening_and_modernization.md`](plan_1_swm_hardening_and_modernization.md) | `v8.2.0` | Closed all `21/21` CDR `v1.0.0` findings (`P0-1`-`P0-5`, `P1-1`-`P1-10`, `S1`-`S6`), Vite 6 + Tailwind v4 + ES modules migration, Card Registry, PWA Service Worker, and CI gates. |
| [`plan_2_card_ux_and_observatory_polish.md`](plan_2_card_ux_and_observatory_polish.md) | `v8.7.2` | Sun/Moon diurnal sky arcs, interactive Sky Panorama & horizon editor, solar-calibrated panorama CLI, CME plasma shell radar + bullseye bridge, Kp thresholds/tooltips, framed sparklines. |
| [`plan_3_cme_list_and_flight_deck_polish.md`](plan_3_cme_list_and_flight_deck_polish.md) | `v8.10.0` | Option C LIVE-mode CME list scoping (closest Earth-directed impact first + in-transit misses + 7d recent fallback) and semantic Flight Deck segmented controls. |
| [`plan_4_cdr_v2_remediation.md`](plan_4_cdr_v2_remediation.md) | `v8.16.0` | CDR `v2.0.0` remediation across Waves A-D (`v8.13.0`-`v8.16.0`): `F-1`-`F-7`, tracked `.agents/` & skills, NWS/METAR ground truth + 2h manual sky override, HUD/Sky Editor splits, ESLint verify gate. *(Final minor item `F-8` closed in `v8.17.0`.)* |
| [`plan_5_ecowitt_pws_integration.md`](plan_5_ecowitt_pws_integration.md) | `v8.20.6` | Ecowitt HP2560 PWS integration (Cloud API v3 + custom HTTPS relay), Local Sky & HUD fusion, 3 toggleable PWS cards (`pws-outdoor`, `pws-zones` *Property Sensors*, `pws-aqin`), and per-device/per-channel battery telemetry. |
| [`plan_6_weather_radar_and_satellite.md`](plan_6_weather_radar_and_satellite.md) | `v8.18.2` | Keyless Weather Radar & GOES Satellite card (`card-radar-sat`) with Option 1 half-width + `Expand [Expand]`, Esri Dark Gray basemap + Boundaries overlay, RainViewer 2h radar loop (`Z4-Z7`), IEM NEXRAD/GOES-IR, and NOAA STAR GOES-19/18 sectors *(Wave A complete; optional Wave B deferred)*. |
