#!/usr/bin/env python3
"""
verify_docs.py - Verifies all relative Markdown links across repo documentation.
"""

import os
import re
import sys
from urllib.parse import unquote

__filename__ = os.path.basename(__file__)
__version__ = "v1.2.0"

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MD_FILES = [
    "README.md",
    "AGENTS.md",
    "CONTRIBUTING.md",
    "doc/USER_GUIDE.md",
    "doc/critical_design_review.md",
    "doc/critical_design_review_v2.md",
    "doc/critical_design_review_v3.md",
    "doc/archive/README.md",
    "plans/README.md",
    "plans/archive/README.md",
    "plans/archive/plan_1_swm_hardening_and_modernization.md",
    "plans/archive/plan_2_card_ux_and_observatory_polish.md",
    "plans/archive/plan_3_cme_list_and_flight_deck_polish.md",
    "plans/archive/plan_4_cdr_v2_remediation.md",
    "plans/archive/plan_5_ecowitt_pws_integration.md",
    "plans/archive/plan_6_weather_radar_and_satellite.md",
    ".agents/hyper-context-anchor.md",
    ".agents/session_handoff.md",
    ".agents/archive/README.md",
    ".agents/skills/swm-release-verify/SKILL.md",
    ".agents/skills/swm-horizon-panorama/SKILL.md",
    ".agents/skills/swm-api-diagnostics/SKILL.md",
]


def main():
    print(f"=== {__filename__} {__version__} ===")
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
