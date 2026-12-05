# Contributing to Space Weather Monitor (SWM)

Thank you for contributing to **Space Weather Monitor**! This project is open-source under the MIT License (`LICENSE`).

## Development Setup

### Prerequisites
* **Git** (`2.40+`)
* **Node.js LTS** (`20+` / `22+` / `26+`) for Vite build, Tailwind CSS compilation, and Vitest unit/DOM tests
* **Python 3.10+** for `scripts/check_secrets.py` and `scripts/verify_docs.py`

### Running Locally
```powershell
npm install
npm run dev
```

To build and preview the production static bundle (`dist/`):
```powershell
npm run build
npm run preview
```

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
   npm test
   npm run build
   python scripts/check_secrets.py
   python scripts/verify_docs.py
   ```
5. Update `CHANGELOG.md` and relevant `plans/` milestones for user-facing changes.
