# Plan 3: LIVE-Mode CME List Scoping & Flight Deck Control Polish

**Status:** Complete (`v8.10.0` -- Option C: Earth-Directed Closest Impact First)  
**Target Release:** `v8.10.0`  
**Baseline:** `main @ 0ae5972` (`v8.9.0`)

---

## Context / Completed Work Since Plan 2 (`v8.7.0`)

- **`v8.7.1`:** Added interactive Kp bar hover tooltips and framed sparkline Y-axis plots.
- **`v8.7.2`:** Enlarged the CME `Sun -> Earth Hit Cone` bullseye medallion (`110x110`), aligned Sun/Earth top & side views, and boosted radar contrast.
- **`scripts/build_horizon_panorama.py` (`v1.0.0`):** Added solar-calibrated dual-fisheye CLI tool to generate local horizon panoramas and silhouettes.
- **`v8.8.0`:** Upgraded the weather card to **Viewing Conditions (Local Sky)** with 15-minute Open-Meteo nowcasts, L/M/H cloud layers, visibility, wind compass/gusts, clearing forecast, and 12h bar hover tooltips.
- **`v8.8.1`:** Added the clickable 15-pip nowcast egg timer, 15-minute rollover sync, and hover countdown tooltip.
- **`v8.9.0`:** Overhauled the Tactical HUD with calibrated verdicts, forward-looking darkness/sky/moon pills, dynamic `AURORA MLAT` reach, `L1 -> EARTH` ETA, live `AURORA OVAL` (HPI + OVATION), and decoupled `selectStrategicHudCme()` (`CME WATCH`).

---

## Audit Findings

### 1. Why LIVE Mode Shows `15/15` When All CMEs Have Passed Earth

- `CMEModel.updateData()` (`src/models/cme-model.js`) queries NASA DONKI `/CME` with a **30-day lookback window** (`LOOKBACK_DAYS_RAW || 30`).
- `refreshSimulation()` (`src/models/cme-model.js`) filters `state.activeThreats` in LIVE mode solely by `impactType` (`DIRECT`, `GLANCING`, or `HIT`) with **no time cutoff**. Every historical Earth-directed event from the past 30 days (for example, 15 expired events) enters `state.activeThreats`.
- `autoSelectPriorityEvent()` (`src/models/cme-model.js`) finds zero future arrivals (`arrivalTime > now`) and falls back to `sorted[sorted.length - 1]` -- selecting index `15/15`, which `SWMViewChrome.updateNavigationUI()` paints bright green (`#4ade80`), contradicting the HUD's `CME WATCH: NO INBOUND` verdict.

### 2. Why `15/15` Does Not Look Like a Button

- In `index.html` (`#event-nav-controls`), `#cmd-status` is rendered as a `<span id="cmd-status" class="text-[10px] font-mono text-gray-400 w-16 text-center">--/--</span>` sitting between two bordered `<button>` elements (`#cmd-prev` and `#cmd-next`).
- `SWMViewChrome.updateNavigationUI()` (`src/views/swm-view-chrome.js`) only adds `cursor-pointer` and color styling without button chrome (border, slate background fill, hover background/border, active feedback, focus ring, or visual reset cue).
- Similarly, `#sim-time-display` (`index.html`) is currently a clickable `<span>` rather than a semantic `<button type="button">`.

---

## LIVE-Mode CME List Options (Decision Pending)

Choose one of the following scoping strategies for `CMEModel` in **LIVE mode** (TEST mode retains the full 30-day archive):

1. **Option A -- Active-First + Recent 7-Day Window *(Recommended)***
   - Include all active/inbound Earth-directed CMEs (`now <= completionTime`) **plus** recent Earth-directed CMEs within the last 7 days (falling back to the single most recent Earth-directed CME if none occurred in the last 7 days so the radar always has one recent reference).
   - When `activeCount > 0`: center button highlights active priority status (green/amber, e.g., `1/2`).
   - When `activeCount === 0`: center button shifts to muted slate/blue (e.g., `HIST 3/3` or `3/3` with a `0 inbound` tooltip), clearly separating recent history from active threats.
2. **Option B -- Strictly Active-Only in LIVE Mode (`0/0` Quiet State)**
   - LIVE list contains **only** Earth-directed CMEs with `now <= completionTime`.
   - When 0 threats are inbound, `#cmd-status` reads muted `0 ACTIVE` (with `<`/`>` disabled) and the CME Tracker displays a clean quiet-Sun state with a last-Earth-directed summary. Browsing historical events happens in TEST mode.
3. **Option C -- Active Threats + Currently In-Transit Misses (with 7-Day Fallback)**
   - LIVE list surfaces any CME currently `IN_TRANSIT` or `IMPACTING` (Earth-directed threats sorted first, followed by live in-transit `MISS` eruptions so active solar activity remains visible on the radar), falling back to recent 7-day Earth-directed history when the heliosphere is quiet.

---

## Proposed Implementation Scope (`v8.10.0`)

### 1. Flight Deck Button Upgrade (`index.html`, `src/views/swm-view-chrome.js`, `src/main.js`)
- Convert `#cmd-status` (and `#sim-time-display`) from `<span>` to semantic `<button type="button">`.
- Style `#event-nav-controls` as a cohesive segmented control (`<` | `[ 15/15 [Reset] ]` | `>`) with matching dark-slate surface, border, hover/active states, keyboard `focus-visible` ring, and a subtle `[Reset]` / target indicator when the user has cycled away from the auto-selected closest/priority CME.
- State-aware badge coloring on `#cmd-status`: green/amber only for active LIVE threats, muted slate/blue for LIVE recent history, and purple for TEST mode archive.
- Dynamic `title` and `aria-label` tooltips describing the current state (e.g., `"Priority threat 1/2 * Click to jump to closest CME"` vs. `"0 active * Recent CME 3/3 * Click to return to most recent"`).

### 2. LIVE-Mode CME List Scoping (`src/models/cme-model.js`, `src/views/cme-view.js`)
- Implement the selected option (Option A, B, or C) inside `CMEModel.refreshSimulation()`, exposing `activeThreatCount` and `listMode` (`'active' | 'recent' | 'archive'`) via `CMEModel.getState()`.
- Ensure `CMEModel.resetAutoSelection()` (triggered by clicking `#cmd-status`) snaps cleanly back to the highest-priority active CME, or the closest/most recent CME when none are inbound.
- Keep the full 30-day archive and existing `cycleEvent()` navigation intact in TEST mode.

### 3. Tests, Release & Verification Gate
- Add automated unit and DOM tests in `tests/plan2-card-ux.test.js` (or `tests/plan3-flight-deck.test.js`) covering LIVE list scoping, `resetAutoSelection()` snapping to the closest CME, `#cmd-status` semantic `<button>` markup, and state-dependent badge styling.
- Bump `package.json` version to `8.10.0` and prepend `## [8.10.0]` release notes in `CHANGELOG.md`.
- Run `npm run verify` (Vitest, Vite production build, `scripts/check_secrets.py`, and `scripts/verify_docs.py`), then commit and push to `origin/main`.

---

## How to Resume in a Fresh Session

> Read [`plans/plan_3_cme_list_and_flight_deck_polish.md`](plan_3_cme_list_and_flight_deck_polish.md), confirm **Option A, B, or C** for LIVE-mode CME list scoping, and implement `v8.10.0`.
