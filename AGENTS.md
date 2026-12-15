# AGENTS.md -- Space Weather Monitor Engineering Charter

This file defines the repository-native engineering, security, and AI collaboration standards for **Space Weather Monitor (SWM)**, aligned with the global `rguilmet-engineering` Antigravity plugin (`rules/AGENTS.md`, `eng-session-handoff`, `eng-project-bootstrap`) and `engineering-blueprint` (`style-guides/web-cloud-typescript-vite.md`), explicitly **retaining JS ESM** per Section 1 (mature JS ESM continuity without TypeScript rewrite).

*(Historical note: [doc/archive/v7/](doc/archive/v7/), [doc/archive/protocol/](doc/archive/protocol/), and [doc/archive/examples/](doc/archive/examples/) preserve the superseded `v7` PDFs and December 2025 "Golden Session" web-chat workflow as an archive and are replaced by this document, [`README.md`](README.md), and `plans/`.)*

---

## 1. Architecture & Design Principles

* **Symmetric MVC & Modular Cards:**
  * **Models** (`src/models/*.js`: `swm-model*.js`, `swm-simulator.js`, `cme-model.js`) handle data fetching, normalization, and physics only -- **never** access the DOM or `localStorage` directly inside models.
  * **Views** (`src/views/*.js`: `swm-view-*.js`, `swm-charts.js`, `cme-view.js`) handle rendering only -- **never** fetch network data or mutate model state.
  * **Bootstrap & State** (`src/main.js`, `src/core/store.js`, `src/core/card-registry.js`, `src/ui/settings-controller.js`) own orchestration, timers, persistence hydration, modal/layout controls, and explicit dependency injection into models and views.
* **Single-Stream Temporal Symmetry:** Live Mode and Simulation/Test Mode share the same upstream 30-day data stream and pass through the same time utilities (`src/utils/time.js`).
* **Config-Driven Vocabulary:** Thresholds, color mappings, and trend labels live in `src/config/swm-config.js` (`VISUAL_LANGUAGE_CONFIG`, `KPI_COLOR_MAP`, `WEATHER_CONFIG`), not scattered magic numbers.
* **Safe Persistence Boundary:** All `localStorage` reads/writes must go through `safeStorage` (`src/utils/storage.js`) so the app continues operating cleanly in restricted/stateless browser contexts.

---

## 2. Repository Map & Token Hygiene

* **Active Codebase:**
  * `src/config/` (`swm-config.js`), `src/core/` (`store.js`, `card-registry.js`), `src/ui/` (`settings-controller.js`), `src/utils/` (`network.js`, `sanitize.js`, `storage.js`, `time.js`)
  * `src/models/` (domain feeds + `swm-simulator.js`), `src/views/` (DOM cards + `swm-charts.js`), `src/diagnostics/` (`swm-diagnostics.js`)
  * `.agents/` (`hyper-context-anchor.md`, `session_handoff.md`, `archive/`, `skills/`)
  * `tests/` (Vitest suites + offline fixtures in `tests/fixtures/`), `scripts/` (`verify.mjs`, `check_secrets.py`, `verify_docs.py`, `build_horizon_panorama.py`)
  * `images/v8/` (current README screenshots), `images/v7/` (archived prior set), `images/panorama/` (private, gitignored)
* **Skip Reading (unless explicitly needed):** Do not read `package-lock.json` (~95 KB), generated `dist/`, `doc/archive/`, or binary PDFs (`doc/USER_GUIDE.pdf`, `doc/archive/v7/`).
* **Surgical Inspection:** Search for symbols first (`Select-String` / `rg -n`), then read only targeted line ranges (`StartLine`-`EndLine`).

---

## 3. Security & Privacy Rules (Mandatory)

1. **No Secrets or Personal Coordinates in Tracked Files:**
   * Never commit API keys, tokens, private home GPS coordinates, or local user filesystem paths (`C:\Users\<name>\...`, `file:///...`).
   * Keep user-specific patterns in unversioned `.secrets.local` (see `sample.secrets.local`).
   * Run `python scripts/check_secrets.py` (`v2.0.0`, covering Cloud/Firebase/Cloudflare/Azure/AWS, `.env*`, `.dev.vars*`, `*.tfstate*`, SSH keys, and RFC1918/Tailscale IPs) before pushing; install the `pre-push` hook via `python scripts/install_git_hooks.py`.
   * **Screenshots are not scanned.** Before committing anything under `images/`, confirm it does not show API keys, Ecowitt console MAC addresses, or private coordinates (the Settings -> PWS tab displays the MAC in clear text; blur or crop it, or leave that capture out).
2. **XSS & Output Safety:**
   * Never interpolate untrusted external API strings (e.g., NASA DONKI `note`, `link`, `sourceLocation`) into `innerHTML` without `escapeHtml()` and `safeExternalUrl()` (`src/utils/sanitize.js`).
   * Never inject API keys into DOM `<a>` `href` attributes.
   * Neutralize CSV spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) before quoting in `src/diagnostics/swm-diagnostics.js`.

---

## 4. Git, Versioning & Verification Discipline

* **Surgical Edits over Full-File Regeneration:** Use targeted diffs on existing files. Bump `"version"` in `package.json` as the single source of truth (injected at build time by `vite.config.js`).
* **Semantic Versioning & Changelog:** Record user-visible changes in `CHANGELOG.md`.
* **Verification Before Done:**
  * Run `npm run verify` (runs `npm run lint`, `npm test`, `npm run build`, `python scripts/check_secrets.py`, and `python scripts/verify_docs.py`) after edits and report exact observed pass/fail output.
  * Track roadmap work in `plans/` and archive completed plans to `plans/archive/`.

---

## 5. Session Context, Tiered Docs & Agent Discipline

* **Session Startup & Wrap-Up:** Read [`.agents/hyper-context-anchor.md`](.agents/hyper-context-anchor.md) and [`.agents/session_handoff.md`](.agents/session_handoff.md) at cold-start; refresh `session_handoff.md` at major milestone boundaries or session wrap-ups. Never duplicate `CHANGELOG.md` inside `.agents/`.
* **On-Demand Skills (`.agents/skills/`):**
  * [`swm-release-verify`](.agents/skills/swm-release-verify/SKILL.md) -- SemVer release, safety pre-flight, `npm run verify` gate, tiered docs, Git tags & push.
  * [`swm-horizon-panorama`](.agents/skills/swm-horizon-panorama/SKILL.md) -- solar-calibrated dual-fisheye panorama unwrap & horizon mask workflow.
  * [`swm-api-diagnostics`](.agents/skills/swm-api-diagnostics/SKILL.md) -- live NOAA/NASA/Open-Meteo diagnostics & offline fixture verification.
* **Tiered Documentation Sync Cadence:**
  * **Patch (`vX.Y.Z`):** Prepend `CHANGELOG.md` and update only directly modified domain docs (skip `.agents/*.md`).
  * **Minor (`vX.Y.0`) / Architectural:** Also synchronize `README.md`, `doc/`, `plans/`, and `MODULE_MANIFEST` (`src/config/swm-config.js`).
* **Model-Transition Rule Audit:** When switching model lineups or at major milestones, prune obsolete workarounds from `AGENTS.md` and promote recurring workflows into `.agents/skills/`.
* **Code Preservation & Chat Token Discipline:** Never use `// ...` truncation placeholders in edits; preserve inline comments; summarize diffs concisely with clickable file links instead of echoing full files in chat.
* **Escalation Gate:** Halt iterative patching and return to Plan Mode if `npm run verify` fails twice on the same issue or an unexpected architectural conflict surfaces.
* **Git-Tracking Policy:** `.agents/` is tracked in Git (Option A -- sanitized) and scanned automatically by `scripts/check_secrets.py`.
