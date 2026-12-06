#!/usr/bin/env python3
"""
check_secrets.py - Pre-Push and Pre-Commit Secrets and Privacy Scanner for Space Weather Monitor

Scans repository files and unpushed Git diffs to prevent accidental exposure of
API keys, cryptographic secrets, personal GPS coordinates, hostnames, and local
Windows user paths before pushing to public repositories.

Generic security patterns are public and versioned. User-specific private tokens
(home coordinates, private station names, personal keys) are loaded dynamically from
an unversioned .secrets.local file.
"""

import os
import sys
import re
import json
import subprocess
import argparse

__filename__ = os.path.basename(__file__)
__version__ = "v1.1.0"

DEFAULT_FORBIDDEN_FILENAMES = {
    ".secrets.local",
    ".env",
    ".env.local",
    ".env.production",
}

DEFAULT_FORBIDDEN_PATTERNS = [
    (re.compile(r"-----BEGIN (?:RSA|OPENSSH|DSA|EC|PGP) PRIVATE KEY-----"), "Cryptographic private key block"),
    (re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{36}\b"), "GitHub Personal Access Token (classic)"),
    (re.compile(r"\bgithub_pat_[A-Za-z0-9_]{82}\b"), "GitHub Personal Access Token (fine-grained)"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "AWS Access Key ID"),
    (re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b"), "Google / Gemini API key"),
    (re.compile(r'(?:NASA_API_KEY|GEMINI_API_KEY)\s*[:=]\s*["\'](?!DEMO_KEY|Your-|sample_|"|"|\s*$)[A-Za-z0-9_-]{12,}["\']'), "Hardcoded NASA/Gemini API key"),
    (re.compile(r"file:///[A-Za-z]:[/\\]Users[/\\]", re.IGNORECASE), "Absolute Windows user file URI"),
    (re.compile(r"[A-Za-z]:\\Users\\[A-Za-z0-9_.-]+\\", re.IGNORECASE), "Absolute Windows user directory path"),
    (re.compile(r"(?:application_key|ecowitt_api_key)\s*[:=]\s*['\"]?(?!TEST_|DEMO_|SAMPLE_|YOUR_)[0-9A-Fa-f]{24,}['\"]?", re.IGNORECASE), "Hardcoded Ecowitt API / application key"),
    (re.compile(r"(?:ecowitt_mac|(?:\?|&)mac=)(?!00:00:00:00:00:00|AA:BB:CC:DD:EE:FF|11:22:33:44:55:66)(?:[0-9A-Fa-f]{2}[:\-]){5}[0-9A-Fa-f]{2}", re.IGNORECASE), "Hardcoded Ecowitt station MAC address"),
]

DEFAULT_EXCLUDED_FILES = {
    os.path.normpath("scripts/check_secrets.py"),
    os.path.normpath("sample.secrets.local"),
    os.path.normpath(".secrets.local"),
    os.path.normpath(".git"),
}

BINARY_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf", ".zip", ".tar", ".gz", ".bin", ".ico"
}


def get_repo_root():
    try:
        out = subprocess.check_output(
            ["git", "rev-parse", "--show-toplevel"],
            stderr=subprocess.PIPE,
            universal_newlines=True,
            encoding="utf-8",
            errors="replace",
        ).strip()
        return out
    except Exception:
        return os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


def load_local_secrets_config(repo_root, custom_config_path=None):
    config_path = custom_config_path if custom_config_path else os.path.join(repo_root, ".secrets.local")
    extra_filenames = set()
    extra_patterns = []
    extra_exclusions = set()

    if not os.path.isfile(config_path):
        print(f"[*] No local secrets config found at {os.path.basename(config_path)}. Using generic security rules.")
        return extra_filenames, extra_patterns, extra_exclusions

    try:
        with open(config_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        tokens = data.get("forbidden_tokens", [])
        for token in tokens:
            if not isinstance(token, str) or not token.strip():
                continue
            token_clean = token.strip()
            if token_clean.isalnum():
                regex = re.compile(rf"\b{re.escape(token_clean)}\b", re.IGNORECASE)
            else:
                regex = re.compile(re.escape(token_clean), re.IGNORECASE)
            extra_patterns.append((regex, f"Local private token ({token_clean})"))

        patterns = data.get("forbidden_patterns", [])
        for item in patterns:
            if isinstance(item, str) and item.strip():
                extra_patterns.append((re.compile(item.strip(), re.IGNORECASE), f"Local private pattern ({item.strip()})"))
            elif isinstance(item, dict):
                pattern_str = item.get("pattern", "")
                if not pattern_str:
                    continue
                desc = item.get("description", f"Local private pattern ({pattern_str})")
                flags = re.IGNORECASE if item.get("case_insensitive", True) else 0
                extra_patterns.append((re.compile(pattern_str, flags), desc))

        for fname in data.get("forbidden_filenames", []):
            if isinstance(fname, str) and fname.strip():
                extra_filenames.add(fname.strip())

        for excl in data.get("excluded_files", []):
            if isinstance(excl, str) and excl.strip():
                extra_exclusions.add(os.path.normpath(excl.strip()))

        print(f"[*] Loaded local secrets config from {os.path.basename(config_path)}: "
              f"{len(tokens)} token(s), {len(patterns)} pattern(s), {len(extra_filenames)} forbidden filename(s).")
    except Exception as e:
        print(f"[WARN] Error reading local secrets config {config_path}: {e}")

    return extra_filenames, extra_patterns, extra_exclusions


def get_tracked_files(repo_root):
    try:
        out = subprocess.check_output(
            ["git", "ls-files"],
            cwd=repo_root,
            stderr=subprocess.PIPE,
            universal_newlines=True,
            encoding="utf-8",
            errors="replace",
        )
        return [os.path.normpath(line.strip()) for line in out.splitlines() if line.strip()]
    except Exception as e:
        print(f"[WARN] Unable to run 'git ls-files': {e}")
        return []


def scan_file(filepath, repo_root, forbidden_patterns, excluded_files):
    rel_path = os.path.normpath(os.path.relpath(filepath, repo_root))
    if rel_path in excluded_files or rel_path.startswith(".git"):
        return []

    if os.path.splitext(filepath)[1].lower() in BINARY_EXTENSIONS:
        return []

    violations = []
    try:
        with open(filepath, "r", encoding="utf-8", errors="replace") as f:
            for line_num, line in enumerate(f, 1):
                for pattern, reason in forbidden_patterns:
                    if pattern.search(line):
                        violations.append((line_num, reason, line.strip()))
    except Exception as e:
        print(f"[WARN] Error reading {rel_path}: {e}")

    return violations


def check_git_tracked_secrets(repo_root, forbidden_filenames, forbidden_patterns, excluded_files):
    tracked_files = get_tracked_files(repo_root)
    total_violations = 0
    print(f"[*] Scanning {len(tracked_files)} tracked files for private data & secrets...")

    for rel_path in tracked_files:
        if os.path.basename(rel_path) in forbidden_filenames:
            total_violations += 1
            print(f"  [FAIL] Forbidden file tracked by Git: {rel_path}")

    for rel_path in tracked_files:
        full_path = os.path.join(repo_root, rel_path)
        if not os.path.isfile(full_path):
            continue
        for line_num, reason, line_text in scan_file(full_path, repo_root, forbidden_patterns, excluded_files):
            total_violations += 1
            snippet = line_text[:90] + ("..." if len(line_text) > 90 else "")
            print(f"  [FAIL] {rel_path}:{line_num}: {reason}")
            print(f"         > {snippet}")

    return total_violations


def check_unpushed_commits(repo_root, forbidden_patterns):
    total_violations = 0
    try:
        upstream = subprocess.check_output(
            ["git", "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"],
            cwd=repo_root,
            stderr=subprocess.PIPE,
            universal_newlines=True,
            encoding="utf-8",
            errors="replace",
        ).strip() or "origin/main"
    except Exception:
        upstream = "origin/main"

    try:
        diff_out = subprocess.check_output(
            ["git", "diff", f"{upstream}..HEAD"],
            cwd=repo_root,
            stderr=subprocess.PIPE,
            universal_newlines=True,
            encoding="utf-8",
            errors="replace",
        )
    except Exception:
        return 0

    if not diff_out:
        return 0

    print(f"[*] Scanning unpushed commits against {upstream}...")
    current_file = "unknown"
    for line in diff_out.splitlines():
        if line.startswith("+++ b/"):
            current_file = line[6:].strip()
            continue
        if line.startswith("+") and not line.startswith("+++"):
            added_text = line[1:]
            for pattern, reason in forbidden_patterns:
                if pattern.search(added_text):
                    total_violations += 1
                    snippet = added_text[:90] + ("..." if len(added_text) > 90 else "")
                    print(f"  [FAIL] Unpushed commit in {current_file}: {reason}")
                    print(f"         > {snippet}")

    return total_violations


def main():
    parser = argparse.ArgumentParser(description="Scan repository for secrets and private data.")
    parser.add_argument("--config", help="Optional path to .secrets.local JSON file", default=None)
    args = parser.parse_args()

    print(f"=== {__filename__} {__version__} ===")
    repo_root = get_repo_root()

    extra_filenames, extra_patterns, extra_exclusions = load_local_secrets_config(repo_root, args.config)
    forbidden_filenames = DEFAULT_FORBIDDEN_FILENAMES | extra_filenames
    forbidden_patterns = DEFAULT_FORBIDDEN_PATTERNS + extra_patterns
    excluded_files = DEFAULT_EXCLUDED_FILES | extra_exclusions

    v1 = check_git_tracked_secrets(repo_root, forbidden_filenames, forbidden_patterns, excluded_files)
    v2 = check_unpushed_commits(repo_root, forbidden_patterns)
    total = v1 + v2

    if total > 0:
        print(f"\n[ERROR] Security scan FAILED with {total} violation(s).")
        sys.exit(1)

    print("\n[PASS] No secrets or private data violations detected.")
    sys.exit(0)


if __name__ == "__main__":
    main()
