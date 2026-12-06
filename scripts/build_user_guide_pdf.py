#!/usr/bin/env python3
"""
build_user_guide_pdf.py - Builds doc/USER_GUIDE.pdf from doc/USER_GUIDE.md.

Thin Space Weather Monitor wrapper around `scripts/md_to_pdf.py` that supplies
offline vector SVGs for the guide's Mermaid diagrams, reads the release version
from `package.json`, and rewrites repo-relative links for standalone PDF sharing.
"""

import argparse
import json
import os
import re
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from md_to_pdf import convert_markdown_to_pdf

__filename__ = os.path.basename(__file__)
__version__ = "v2.0.0"

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
DEFAULT_INPUT = os.path.join(REPO_ROOT, "doc", "USER_GUIDE.md")
DEFAULT_OUTPUT = os.path.join(REPO_ROOT, "doc", "USER_GUIDE.pdf")
PACKAGE_JSON = os.path.join(REPO_ROOT, "package.json")
GITHUB_REPO_URL = "https://github.com/rguilmet/space-weather-monitor"


SVG_AURORA_PIPELINE = """
<figure class="diagram">
  <svg viewBox="0 0 860 128" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Sun to Backyard Aurora Flow">
    <defs>
      <marker id="arrow-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0d9488"/>
      </marker>
    </defs>
    <rect x="6" y="16" width="144" height="94" rx="10" fill="#fff7ed" stroke="#ea580c" stroke-width="1.8"/>
    <text x="78" y="44" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9a3412">1. Sun</text>
    <text x="78" y="64" text-anchor="middle" font-size="10.2" fill="#334155">CMEs &amp; Coronal</text>
    <text x="78" y="79" text-anchor="middle" font-size="10.2" fill="#334155">Holes</text>
    <line x1="150" y1="63" x2="174" y2="63" stroke="#0d9488" stroke-width="2.2" marker-end="url(#arrow-teal)"/>

    <rect x="178" y="16" width="146" height="94" rx="10" fill="#eff6ff" stroke="#2563eb" stroke-width="1.8"/>
    <text x="251" y="44" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1e40af">2. L1 Satellite</text>
    <text x="251" y="64" text-anchor="middle" font-size="10.2" fill="#334155">DSCOVR / ACE Buoy</text>
    <text x="251" y="79" text-anchor="middle" font-size="10.2" font-weight="600" fill="#1d4ed8">20–60 min Warning</text>
    <line x1="324" y1="63" x2="348" y2="63" stroke="#0d9488" stroke-width="2.2" marker-end="url(#arrow-teal)"/>

    <rect x="352" y="16" width="152" height="94" rx="10" fill="#fef2f2" stroke="#dc2626" stroke-width="1.8"/>
    <text x="428" y="44" text-anchor="middle" font-size="11.5" font-weight="700" fill="#991b1b">3. Magnetosphere</text>
    <text x="428" y="64" text-anchor="middle" font-size="10.2" fill="#334155">Bz &lt; 0 Opens Door</text>
    <text x="428" y="79" text-anchor="middle" font-size="10.2" fill="#334155">(Reconnection)</text>
    <line x1="504" y1="63" x2="528" y2="63" stroke="#0d9488" stroke-width="2.2" marker-end="url(#arrow-teal)"/>

    <rect x="532" y="16" width="148" height="94" rx="10" fill="#ecfdf5" stroke="#059669" stroke-width="1.8"/>
    <text x="606" y="44" text-anchor="middle" font-size="11.5" font-weight="700" fill="#065f46">4. Auroral Oval</text>
    <text x="606" y="64" text-anchor="middle" font-size="10.2" fill="#334155">Ring Swells South</text>
    <text x="606" y="79" text-anchor="middle" font-size="10.2" fill="#334155">(Kp, HPI, OVATION)</text>
    <line x1="680" y1="63" x2="704" y2="63" stroke="#0d9488" stroke-width="2.2" marker-end="url(#arrow-teal)"/>

    <rect x="708" y="16" width="146" height="94" rx="10" fill="#f0fdfa" stroke="#0d9488" stroke-width="1.8"/>
    <text x="781" y="44" text-anchor="middle" font-size="11.5" font-weight="700" fill="#115e59">5. Backyard Sky</text>
    <text x="781" y="64" text-anchor="middle" font-size="10.2" fill="#334155">Darkness, Moon</text>
    <text x="781" y="79" text-anchor="middle" font-size="10.2" fill="#334155">&amp; Cloud Breaks</text>
  </svg>
  <figcaption>Figure 1: The five-step energy path from solar eruption to your backyard sky.</figcaption>
</figure>
"""


SVG_DECISION_FLOW = """
<figure class="diagram">
  <svg viewBox="0 0 760 282" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="60-Second Aurora Decision Flowchart">
    <defs>
      <marker id="arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#475569"/>
      </marker>
    </defs>

    <!-- Row 1 -->
    <rect x="20" y="12" width="370" height="48" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/>
    <text x="205" y="34" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">1. Is the Sun below -18° (Astronomical Night)?</text>
    <text x="205" y="49" text-anchor="middle" font-size="9.8" fill="#475569">Check Sun Data card or HUD Dark Window pill</text>
    <line x1="390" y1="36" x2="454" y2="36" stroke="#475569" stroke-width="1.8" marker-end="url(#arrow-slate)"/>
    <text x="422" y="29" text-anchor="middle" font-size="9.8" font-weight="700" fill="#b91c1c">No</text>
    <rect x="460" y="12" width="280" height="48" rx="8" fill="#fff7ed" stroke="#d97706" stroke-width="1.5"/>
    <text x="600" y="34" text-anchor="middle" font-size="11" font-weight="700" fill="#92400e">Wait for True Dark Window</text>
    <text x="600" y="49" text-anchor="middle" font-size="9.6" fill="#475569">Monitor for dusk / after moonset</text>
    <line x1="205" y1="60" x2="205" y2="82" stroke="#475569" stroke-width="1.8" marker-end="url(#arrow-slate)"/>
    <text x="220" y="75" font-size="9.8" font-weight="700" fill="#047857">Yes</text>

    <!-- Row 2 -->
    <rect x="20" y="86" width="370" height="48" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/>
    <text x="205" y="108" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">2. Can I see stars or clear cloud breaks?</text>
    <text x="205" y="123" text-anchor="middle" font-size="9.8" fill="#475569">Check Viewing Conditions &amp; GOES IR Satellite</text>
    <line x1="390" y1="110" x2="454" y2="110" stroke="#475569" stroke-width="1.8" marker-end="url(#arrow-slate)"/>
    <text x="422" y="103" text-anchor="middle" font-size="9.8" font-weight="700" fill="#b91c1c">Overcast</text>
    <rect x="460" y="86" width="280" height="48" rx="8" fill="#f1f5f9" stroke="#64748b" stroke-width="1.5"/>
    <text x="600" y="108" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">Stay Warm Inside</text>
    <text x="600" y="123" text-anchor="middle" font-size="9.6" fill="#475569">Check Radar loop &amp; 12h Clearing window</text>
    <line x1="205" y1="134" x2="205" y2="156" stroke="#475569" stroke-width="1.8" marker-end="url(#arrow-slate)"/>
    <text x="220" y="149" font-size="9.8" font-weight="700" fill="#047857">Clear / Breaks</text>

    <!-- Row 3 -->
    <rect x="20" y="160" width="370" height="48" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/>
    <text x="205" y="182" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">3. Bz &lt;= -5 nT, HPI &gt;= 30 GW, or Kp at °M Goal?</text>
    <text x="205" y="197" text-anchor="middle" font-size="9.8" fill="#475569">Check HUD Status, Bz card, and HPI &amp; OVATION</text>
    <line x1="390" y1="184" x2="454" y2="184" stroke="#475569" stroke-width="1.8" marker-end="url(#arrow-slate)"/>
    <text x="422" y="177" text-anchor="middle" font-size="9.8" font-weight="700" fill="#b91c1c">No</text>
    <rect x="460" y="160" width="280" height="48" rx="8" fill="#eff6ff" stroke="#2563eb" stroke-width="1.5"/>
    <text x="600" y="182" text-anchor="middle" font-size="11" font-weight="700" fill="#1e40af">Keep Watch / Wait for L1 Trigger</text>
    <text x="600" y="197" text-anchor="middle" font-size="9.6" fill="#475569">Watch L1 ETA (20–60 min) for southward Bz</text>
    <line x1="205" y1="208" x2="205" y2="226" stroke="#475569" stroke-width="1.8" marker-end="url(#arrow-slate)"/>
    <text x="220" y="221" font-size="9.8" font-weight="700" fill="#047857">Yes!</text>

    <!-- Final Go Box -->
    <rect x="20" y="230" width="720" height="42" rx="9" fill="#059669" stroke="#047857" stroke-width="1.8"/>
    <text x="380" y="249" text-anchor="middle" font-size="12.5" font-weight="700" fill="#ffffff">GO OUTSIDE! Face Your Poleward Horizon (North in N. Hemisphere)</text>
    <text x="380" y="264" text-anchor="middle" font-size="10" fill="#d1fae5">Give eyes 15 min in darkness — take a 4-second Night Mode test photo to spot faint glow</text>
  </svg>
  <figcaption>Figure 2: The 60-second Go/No-Go checklist before grabbing your coat.</figcaption>
</figure>
"""


def _read_app_version():
    with open(PACKAGE_JSON, "r", encoding="utf-8") as f:
        return json.load(f).get("version", "8.20.6")


def _select_swm_mermaid(body, _idx):
    if "flowchart LR" in body:
        return SVG_AURORA_PIPELINE
    return SVG_DECISION_FLOW


def _rewrite_swm_links(md_text):
    out = md_text.replace("[`../README.md`](../README.md)", f"[README.md on GitHub]({GITHUB_REPO_URL}#readme)")
    out = out.replace("](../README.md)", f"]({GITHUB_REPO_URL}#readme)")
    return re.sub(
        r"(?<!!)\[([^\]]+)\]\(\.\./images/v8/Live_001\.png\)",
        r"\1 (shown in Part 2)",
        out,
    )


def main():
    parser = argparse.ArgumentParser(
        description="Generate Space Weather Monitor doc/USER_GUIDE.pdf from doc/USER_GUIDE.md.",
    )
    parser.add_argument("--input", default=DEFAULT_INPUT, help="Source Markdown guide path.")
    parser.add_argument("--output", default=DEFAULT_OUTPUT, help="Output PDF path.")
    parser.add_argument("--browser", default=None, help="Explicit Chrome/Edge executable path.")
    parser.add_argument("--keep-html", default=None, help="Optional path to save intermediate HTML.")
    parser.add_argument("--version", action="version", version=f"{__filename__} {__version__}")
    args = parser.parse_args()

    print(f"=== {__filename__} {__version__} ===")
    app_version = _read_app_version()

    convert_markdown_to_pdf(
        args.input,
        output_path=args.output,
        kicker=f"Space Weather Monitor • Release v{app_version}",
        subtitle="Plain-English Aurora Science, 60-Second Field Checklist & Instrument Walkthrough",
        browser_path=args.browser,
        keep_html_path=args.keep_html,
        mermaid_replacements=_select_swm_mermaid,
        link_rewriter=_rewrite_swm_links,
    )
    sys.exit(0)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        sys.exit(1)
