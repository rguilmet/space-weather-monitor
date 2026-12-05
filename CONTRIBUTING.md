# Contributing to Space Weather Monitor (SWM)

Thank you for contributing to **Space Weather Monitor**! This project is open-source under the MIT License (`LICENSE`).

## Development Setup

### Prerequisites
* **Git** (`2.40+`)
* **Python 3.10+** (for local static HTTP serving, `scripts/check_secrets.py`, and Phase 1 verification tests)
* **Node.js LTS** (planned for Phase 2 Vite + Tailwind + Vitest build pipeline)

### Running Locally (Current Baseline)
Because browsers restrict certain features over `file://`, serve the repository over a local HTTP server:

```powershell
python -m http.server 8000
```

Then open:
`http://localhost:8000/src/Solar%20Weather%20Monitor-v7.11.0.html`

### Installing Git Security Hooks (Recommended)
Install the local `pre-push` secret and privacy scanner before committing/pushing:

```powershell
python scripts/install_git_hooks.py
```

Copy `sample.secrets.local` to `.secrets.local` (gitignored) and add any private coordinates, API keys, or personal tokens you want blocked from accidental commits.

## Workflow & Standards

1. Work on a local NTFS clone (avoid running active `.git` workflows inside cloud-synced folders such as Google Drive or OneDrive).
2. Create focused branches and make surgical edits rather than regenerating unrelated files.
3. Follow `AGENTS.md` (Symmetric MVC, no unescaped external `innerHTML`, `safeStorage` persistence).
4. Run verification checks before pushing:
   ```powershell
   python scripts/check_secrets.py
   python scripts/verify_phase1.py
   ```
5. Update `CHANGELOG.md` and relevant `plans/` milestones for user-facing changes.
