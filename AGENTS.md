# AGENTS.md — Space Weather Monitor Engineering Charter

This file defines the repository-native engineering, security, and AI collaboration standards for **Space Weather Monitor (SWM)**, incorporating lessons from `RTK-Rover`, `Magnetic_Field_Scanner`, and `Field_Instrument_Core`.

*(Historical note: `protocol/` and `examples/` preserve the original December 2025 "Golden Session" web-chat workflow as an archive and are superseded by this document and `plans/`.)*

---

## 1. Architecture & Design Principles

* **Symmetric MVC & Modular Cards:**
  * **Models** (`swm-model*.js`, `cme-model.js`) handle data fetching, normalization, and physics only — **never** access the DOM or `localStorage` directly inside models.
  * **Views** (`swm-view-*.js`, `cme-view.js`) handle rendering only — **never** fetch network data or mutate model state.
  * **Controller** (`swm-controller.js`) owns orchestration, timers, persistence hydration, and explicit dependency injection into models and views.
* **Single-Stream Temporal Symmetry:** Live Mode and Simulation/Test Mode share the same upstream 30-day data stream and pass through the same time authority (`TimeManager`).
* **Config-Driven Vocabulary:** Thresholds, color mappings, and trend labels live in `swm-config.js` (`VISUAL_LANGUAGE_CONFIG`, `KPI_COLOR_MAP`, `WEATHER_CONFIG`), not scattered magic numbers.
* **Safe Persistence Boundary:** All `localStorage` reads/writes must go through `safeStorage` so the app continues operating cleanly in restricted/stateless browser contexts.

---

## 2. Security & Privacy Rules (Mandatory)

1. **No Secrets or Personal Coordinates in Tracked Files:**
   * Never commit API keys, tokens, private home GPS coordinates, or local user filesystem paths (`C:\Users\<name>\...`, `file:///...`).
   * Keep user-specific patterns in unversioned `.secrets.local` (see `sample.secrets.local`).
   * Run `python scripts/check_secrets.py` before pushing; install the `pre-push` hook via `python scripts/install_git_hooks.py`.
2. **XSS & Output Safety:**
   * Never interpolate untrusted external API strings (e.g., NASA DONKI `note`, `link`, `sourceLocation`) into `innerHTML` without HTML escaping and `https:` URL validation.
   * Never inject API keys into DOM `<a>` `href` attributes.
   * Neutralize CSV spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) before quoting in `swm-diagnostics.js`.

---

## 3. Git, Versioning & Verification Discipline

* **Surgical Edits over Full-File Regeneration:** Use targeted diffs on existing files. Never burn SemVer numbers on intermediate retries or duplicate versioned `.html` filenames.
* **Semantic Versioning & Changelog:** Bump versions per SemVer on releases and record user-visible changes in `CHANGELOG.md`.
* **Verification Before Done:**
  * Run `python scripts/check_secrets.py` and `python scripts/verify_phase1.py` (and `npm test` / Playwright smoke tests once Phase 2/4 are active) after edits and report exact observed pass/fail output.
  * Track roadmap work in `plans/` and archive completed plans to `plans/archive/`.
