---
name: swm-release-verify
description: >-
  Standard SemVer release, security/MVC pre-flight audit, Vitest + Vite build
  verification, tiered documentation sync, and annotated Git tag/push runbook
  for Space Weather Monitor. Use whenever modifying, verifying, or releasing SWM.
---

# Space Weather Monitor Release & Verification Workflow

Follow this runbook whenever modifying code, tests, docs, or cutting a SemVer release in **Space Weather Monitor (SWM)**.

## 1. Version Bump & Pre-Flight Safety Audit

1. Bump `"version"` in [`../../../package.json`](../../../package.json) (`vX.Y.Z` SemVer -- Vite stamps `__APP_VERSION__`, `index.html`, and `dist/sw.js` `CACHE_NAME` automatically at build time; keep fallback `'vX.Y.Z'` in `src/config/swm-config.js` and `public/sw.js` aligned on minor/major updates).
2. Whenever adding, renaming, or removing `src/` files, update `MODULE_MANIFEST` in [`../../../src/config/swm-config.js`](../../../src/config/swm-config.js) so `Plan 4 Wave B` manifest checks stay green.
3. Verify modified code respects all non-negotiable SWM invariants:
   * **Symmetric MVC:** Zero DOM/`localStorage` calls in `src/models/`; zero `fetch()`/model mutations in `src/views/`.
   * **CSP & XSS Safety:** No inline `on*=` attributes in HTML/templates; wrap external strings/URLs with `escapeHtml()` and `safeExternalUrl()` (`src/utils/sanitize.js`); neutralize CSV formula prefixes (`= + - @ \t \r`) in `src/diagnostics/swm-diagnostics.js`.
   * **Persistence & Service Worker Hygiene:** Route all storage access through `safeStorage` (`src/utils/storage.js`); never inject API keys into DOM links or `public/sw.js` cache keys (`toSafeCacheKey()`); keep `public/sw.js` export-free.
   * **Network Resilience:** Use `fetchWithTimeout()` (`src/utils/network.js`) for every external `fetch()` call.

## 2. Full Verification Gate

Stage new files first so `scripts/check_secrets.py` (`git ls-files`) scans every new path, then run `npm run verify` from the repository root in Windows PowerShell 5.1:

```powershell
git add -A
$env:Path = 'C:\Program Files\nodejs;' + $env:Path
npm run verify
```

Confirm all five gates pass in stdout/stderr:
1. **ESLint Static Analysis (`eslint.config.js`):** `0` errors (`eslint .`), verifying classic `script` mode for `public/sw.js`.
2. **Vitest Unit & DOM Tests:** All test files pass with zero `safeStorage` stderr spam (`tests/setup.js`).
3. **Vite Production Build:** Clean bundle (`dist/`), zero build errors, `dist/sw.js` stamped to `swm-vX.Y.Z`.
4. **Secrets & Privacy Scan (`scripts/check_secrets.py`):** `[PASS] No secrets or private data violations detected.`
5. **Documentation Link Check (`scripts/verify_docs.py`):** `[PASS] All relative Markdown links resolved.`

If `npm run verify` fails twice on the same issue or reveals an unexpected architectural conflict, halt iterative patching and escalate to Plan Mode (`enter_plan_mode`).

## 3. Tiered Documentation Sync

Synchronize docs according to the change scope defined in [`../../../AGENTS.md`](../../../AGENTS.md):
* **Patch (`vX.Y.Z`):** Prepend an entry in [`../../../CHANGELOG.md`](../../../CHANGELOG.md) and update only directly affected domain docs (skip routine churn to `.agents/*.md`).
* **Minor (`vX.Y.0`) / Architectural Milestone:** Also update [`../../../README.md`](../../../README.md), affected `plans/` / `doc/` files, `MODULE_MANIFEST`, and refresh [`.agents/session_handoff.md`](../../session_handoff.md) (and [`.agents/hyper-context-anchor.md`](../../hyper-context-anchor.md) if APIs/invariants changed). Never duplicate `CHANGELOG.md` inside `.agents/`.

## 4. Atomic Commit, Annotated Tag & Push

Commit cleanly, create an annotated SemVer tag (`vX.Y.Z`), and push with tags (PowerShell 5.1 syntax -- never `&&` or `||`):

```powershell
git commit -m "chore(release): ... (vX.Y.Z)"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
git tag -a "vX.Y.Z" -m "Release vX.Y.Z: ..."
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
git push origin main --follow-tags
```
