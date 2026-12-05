#!/usr/bin/env python3
"""
verify_docs.py - Verifies all relative Markdown links across repo documentation.
"""

import os
import re
import sys
from urllib.parse import unquote

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MD_FILES = [
    "README.md",
    "AGENTS.md",
    "CONTRIBUTING.md",
    "doc/critical_design_review.md",
    "plans/README.md",
    "plans/plan_1_swm_hardening_and_modernization.md",
]


def main():
    print("=== verify_docs.py ===")
    link_re = re.compile(r"\[[^\]]+\]\(([^)]+)\)")
    failures = []
    checked = 0

    for md_rel in MD_FILES:
        md_abs = os.path.join(REPO_ROOT, md_rel)
        if not os.path.isfile(md_abs):
            failures.append(f"Missing Markdown file: {md_rel}")
            continue
        md_dir = os.path.dirname(md_abs)
        with open(md_abs, "r", encoding="utf-8") as f:
            content = f.read()

        for raw_target in link_re.findall(content):
            target = raw_target.strip()
            if target.startswith(("http://", "https://", "mailto:", "#")):
                continue
            path_part = unquote(target.split("#", 1)[0])
            resolved = os.path.normpath(os.path.join(md_dir, path_part))
            checked += 1
            if not os.path.exists(resolved):
                msg = f"{md_rel} -> {target} (not found: {resolved})"
                print(f"  [FAIL] {msg}")
                failures.append(msg)
            else:
                print(f"  [PASS] {md_rel} -> {target}")

    print(f"  [*] Checked {checked} relative Markdown links.")
    if failures:
        print(f"\n[ERROR] Documentation link check FAILED with {len(failures)} error(s).")
        sys.exit(1)
    print("\n[PASS] All relative Markdown links resolved.")
    sys.exit(0)


if __name__ == "__main__":
    main()
