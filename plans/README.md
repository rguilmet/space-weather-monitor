# Space Weather Monitor -- Engineering Plans

This directory tracks active, gated execution roadmaps for **Space Weather Monitor (SWM)**, adopting the structured `plans/` discipline used in `RTK-Rover` and `Magnetic_Field_Scanner`.

## Directory Structure

* **Active Plans (`plans/plan_*.md`):** Phased implementation roadmaps with explicit defect traceability, security requirements, and verification gates.
* **Archived Plans (`plans/archive/`):** Completed plans moved here after their final verification gate passes and `CHANGELOG.md` is updated.

## Index

| Document | Status | Scope |
| :--- | :---: | :--- |
| [`archive/README.md`](archive/README.md) | **Archive Index** | Completed Plans 1-6 (`v8.0.0`-`v8.20.6`): no active plans are currently open. |
| [`archive/plan_6_weather_radar_and_satellite.md`](archive/plan_6_weather_radar_and_satellite.md) | **Complete & Archived (`v8.18.2`)** | Keyless **Weather Radar & GOES Satellite** card (`card-radar-sat`): Option 1 half-width + `Expand [Expand]` (`lg:col-span-2`), Esri Dark Gray + Boundaries overlay, RainViewer 2h radar loop (`Z4-Z7`) + IEM NEXRAD/GOES-IR + NOAA GOES-19/18 sector quick-view *(Wave A complete; optional Wave B deferred)*. |
| [`archive/plan_5_ecowitt_pws_integration.md`](archive/plan_5_ecowitt_pws_integration.md) | **Complete & Archived (`v8.20.6`)** | Integrated **HP2560 + WS90 + WH40 + WH57 + AQIN + 8x WH31E + 6x WH34 + Soil Probe** (Option A Cloud v3 default + Option B custom HTTPS relay), Local Sky & HUD fusion, 3 toggleable PWS cards (`pws-outdoor`, `pws-zones` *Property Sensors*, `pws-aqin`), and per-device battery telemetry across `v8.19.0`-`v8.20.6`. |
| [`archive/plan_4_cdr_v2_remediation.md`](archive/plan_4_cdr_v2_remediation.md) | **Complete (`v8.16.0`)** | CDR `v2.0.0` remediation complete across Waves A-D (`v8.13.0`-`v8.16.0`): `F-1`-`F-7` 15m nowcast & timeouts, `.agents/` + 3 skills & test/SW hygiene, NWS/METAR ground truth + 2h manual sky override, HUD/Sky Editor splits & ESLint verify gate. *(Final `F-8` closed in `v8.17.0`.)* |
| [`archive/plan_3_cme_list_and_flight_deck_polish.md`](archive/plan_3_cme_list_and_flight_deck_polish.md) | **Complete (`v8.10.0`)** | Option C LIVE-mode CME list scoping (closest Earth-directed impact first + in-transit misses / 7d recent fallback) and semantic Flight Deck `cmd-status` button polish (`v8.10.0`). |
| [`archive/plan_2_card_ux_and_observatory_polish.md`](archive/plan_2_card_ux_and_observatory_polish.md) | **Complete (`v8.7.0`)** | Card-by-card UX, telemetry integrity & observatory polish across Waves A (`v8.5.0`), B (`v8.6.0`), and C (`v8.7.0`). |
| [`archive/plan_1_swm_hardening_and_modernization.md`](archive/plan_1_swm_hardening_and_modernization.md) | **Complete (`v8.2.0`)** | CDR `v1.0.0` remediation delivered across `v8.0.0`-`v8.2.0`: Repo/Security baseline, P0/P1 live API & logic fixes, ES module & DOM modernization, physics/UI polish, automated test + CI gate. |
| [`../doc/critical_design_review_v3.md`](../doc/critical_design_review_v3.md) | **Complete (`v3.0.0`)** | Current Critical Design Review & Project Retrospective at `SWM v8.20.7` (`main @ 2bd260b`): `0` P0/P1/P2 findings, `117/117` tests, ESLint 10 clean, Plans 1-6 archived. |
| [`../doc/critical_design_review_v2.md`](../doc/critical_design_review_v2.md) | **Complete (`v2.0.0`)** | Updated Critical Design Review of `SWM v8.12.0` (`main @ 334af47`), CDR `v1.0.0` closure verification, and Plan 4 candidates (`8/8` findings closed as of `v8.17.0`). |
| [`../doc/critical_design_review.md`](../doc/critical_design_review.md) | **Complete (`v1.0.0`)** | Full Critical Design Review of `SWM v7.11.0` (`main @ d2237c4`). |

## Modern AI Collaboration Ground Rules

SWM's December 2025 `protocol/` (`Golden Session Startup Prompt-v2.0.3.md` and `Diagnostic Prompts.md`) pioneered explicit roles, dependency checks, and context-drift audits for stateless web chat. Going forward, SWM adopts modern repo-native collaboration standards:

1. **Git Is the Baseline (Not Versioned Filenames):** Never burn version numbers or duplicate full files on retries; use feature branches, surgical diffs, SemVer releases, and `CHANGELOG.md`.
2. **Verify Before Declaring Done:** Every phase ends with an empirical Verification Gate (automated unit tests against captured JSON fixtures, secret scan, and browser smoke check).
3. **Security & Privacy First:** Never commit exact personal coordinates, API keys, or unescaped external HTML sinks. Run `scripts/check_secrets.py` via a `pre-push` hook before every push.
4. **Keep Context Lean (`AGENTS.md` over Runtime `manifesto.js`):** Place coding standards and architectural boundaries in repo documentation rather than shipping 10 KB of prose inside the browser bundle.
