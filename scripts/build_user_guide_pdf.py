#!/usr/bin/env python3
"""
build_user_guide_pdf.py - Renders doc/USER_GUIDE.md into a print-ready doc/USER_GUIDE.pdf.

Uses Python `markdown`, inline vector SVG replacements for the Mermaid diagrams,
base64-embedded screenshots from `images/v8/`, and headless Chrome/Edge `--print-to-pdf`.
"""

import base64
import html
import io
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

import markdown
from PIL import Image
from pypdf import PdfReader

__filename__ = os.path.basename(__file__)
__version__ = "v1.0.0"

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DOC_DIR = os.path.join(REPO_ROOT, "doc")
INPUT_MD = os.path.join(DOC_DIR, "USER_GUIDE.md")
OUTPUT_PDF = os.path.join(DOC_DIR, "USER_GUIDE.pdf")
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


CSS_STYLE = """
@page {
  size: letter;
  margin: 0.58in 0.62in 0.62in 0.62in;
  @bottom-center {
    content: "Space Weather Monitor — User Guide & Aurora Science Primer  •  Page " counter(page) " of " counter(pages);
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    font-size: 8.5pt;
    color: #64748b;
  }
}

* {
  box-sizing: border-box;
}

body {
  font-family: "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  font-size: 10pt;
  line-height: 1.52;
  color: #1e293b;
  background: #ffffff;
  margin: 0;
  padding: 0;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.cover-banner {
  background: linear-gradient(135deg, #0b1120 0%, #0f172a 55%, #0f3d3e 100%);
  color: #f8fafc;
  border-radius: 12px;
  padding: 20px 24px 18px 24px;
  margin-bottom: 16px;
  border: 1px solid #1e293b;
}

.cover-kicker {
  font-size: 8.5pt;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #5eead4;
  margin: 0 0 6px 0;
}

.cover-banner h1 {
  font-size: 20pt;
  line-height: 1.2;
  margin: 0 0 8px 0;
  color: #ffffff;
  border: none;
  padding: 0;
}

.cover-sub {
  font-size: 9.8pt;
  color: #cbd5e1;
  margin: 0;
}

h2 {
  font-size: 14pt;
  color: #0f172a;
  border-bottom: 2px solid #0d9488;
  padding-bottom: 4px;
  margin: 20px 0 10px 0;
  break-after: avoid;
}

h3 {
  font-size: 11.5pt;
  color: #0f172a;
  margin: 14px 0 6px 0;
  break-after: avoid;
}

h4 {
  font-size: 10.3pt;
  color: #0f766e;
  margin: 11px 0 4px 0;
  break-after: avoid;
}

p {
  margin: 0 0 8px 0;
}

ul, ol {
  margin: 0 0 9px 0;
  padding-left: 20px;
}

li {
  margin-bottom: 3px;
}

a {
  color: #0f766e;
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

code {
  font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
  font-size: 8.8pt;
  background: #f1f5f9;
  color: #0f172a;
  padding: 1px 4px;
  border-radius: 4px;
  border: 1px solid #e2e8f0;
}

blockquote {
  margin: 10px 0 12px 0;
  padding: 9px 13px;
  background: #f0fdfa;
  border-left: 4px solid #0d9488;
  border-radius: 0 6px 6px 0;
  color: #134e4a;
  break-inside: avoid;
}

blockquote p:last-child {
  margin-bottom: 0;
}

hr {
  border: none;
  border-top: 1px solid #e2e8f0;
  margin: 14px 0;
}

table {
  width: 100%;
  border-collapse: collapse;
  margin: 8px 0 12px 0;
  font-size: 9pt;
}

thead {
  display: table-header-group;
}

tr {
  break-inside: avoid;
}

th {
  background: #0f172a;
  color: #f8fafc;
  text-align: left;
  font-weight: 600;
  padding: 6px 8px;
  border: 1px solid #1e293b;
}

td {
  padding: 5.5px 8px;
  border: 1px solid #cbd5e1;
  vertical-align: top;
}

tbody tr:nth-child(even) td {
  background: #f8fafc;
}

figure.shot,
figure.diagram {
  margin: 10px 0 12px 0;
  padding: 8px;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  text-align: center;
  break-inside: avoid;
}

figure.shot img {
  display: block;
  margin: 0 auto;
  max-width: 100%;
  max-height: 4.1in;
  width: auto;
  height: auto;
  border-radius: 5px;
  border: 1px solid #334155;
}

figure figcaption {
  margin-top: 6px;
  font-size: 8.5pt;
  color: #475569;
  font-style: italic;
}
"""


def _github_slugify(value, _separator="-"):
    """Matches GitHub Markdown heading anchor IDs for TOC compatibility."""
    clean = value.lower().strip()
    clean = re.sub(r"`([^`]+)`", r"\1", clean)
    clean = re.sub(r"[^a-z0-9 \-]", "", clean)
    return clean.replace(" ", "-")


def _encode_image_data_uri(img_abs_path):
    """Encodes a local PNG/JPG cleanly, converting large opaque PNGs to JPEG q=90 for email-friendly PDF size."""
    with Image.open(img_abs_path) as im:
        has_alpha = im.mode in ("RGBA", "LA") and im.getextrema()[-1][0] < 255
        if has_alpha:
            buf = io.BytesIO()
            im.save(buf, format="PNG", optimize=True)
            mime = "image/png"
        else:
            rgb = im.convert("RGB")
            buf = io.BytesIO()
            rgb.save(buf, format="JPEG", quality=90, optimize=True)
            mime = "image/jpeg"
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:{mime};base64,{b64}"


def _find_headless_browser():
    """Finds Chrome or Edge on the system without relying on user-specific paths."""
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path
    for cmd in ("chrome", "google-chrome", "msedge"):
        found = shutil.which(cmd)
        if found:
            return found
    return None


def _build_html():
    with open(PACKAGE_JSON, "r", encoding="utf-8") as f:
        app_version = json.load(f).get("version", "v8.20.6")

    with open(INPUT_MD, "r", encoding="utf-8") as f:
        md_text = f.read()

    # Extract H1 title for styled cover banner
    h1_match = re.match(r"^#\s+\*\*(.+?)\*\*\s*\r?\n|^#\s+(.+?)\s*\r?\n", md_text)
    title_text = "Space Weather Monitor — User Guide & Aurora Science Primer"
    if h1_match:
        title_text = (h1_match.group(1) or h1_match.group(2)).strip()
        md_text = md_text[h1_match.end():].lstrip()

    # Replace Mermaid fenced blocks with inline vector SVG diagrams
    mermaid_re = re.compile(r"```mermaid\s*(.*?)```", re.DOTALL)

    def _replace_mermaid(match):
        body = match.group(1)
        if "flowchart LR" in body:
            return SVG_AURORA_PIPELINE
        return SVG_DECISION_FLOW

    md_text = mermaid_re.sub(_replace_mermaid, md_text)

    # Rewrite relative non-image text links so standalone PDF links resolve cleanly online
    md_text = md_text.replace("[`../README.md`](../README.md)", f"[README.md on GitHub]({GITHUB_REPO_URL}#readme)")
    md_text = md_text.replace("](../README.md)", f"]({GITHUB_REPO_URL}#readme)")
    md_text = re.sub(
        r"(?<!!)\[([^\]]+)\]\(\.\./images/v8/Live_001\.png\)",
        r"\1 (shown in Part 2)",
        md_text,
    )

    # Normalize GFM-style tight/2-space-indented lists for Python-Markdown parser
    md_text = re.sub(r"(?m)^([^\n#>|\-\d].*(?::|:\*\*))\r?\n(\s*[\*\-] )", r"\1\n\n\2", md_text)
    md_text = re.sub(r"(?m)^ {2,3}([\*\-] )", r"    \1", md_text)
    md_text = re.sub(r"(?m)^([^\s].+)\r?\n( {4}[\*\-] )", r"\1\n\n\2", md_text)
    md_text = re.sub(r"(?m)^( {4}[\*\-] .+)\r?\n(\d+\. )", r"\1\n\n\2", md_text)

    body_html = markdown.markdown(
        md_text,
        extensions=["tables", "fenced_code", "toc", "sane_lists"],
        extension_configs={"toc": {"slugify": _github_slugify}},
    )

    # Convert Markdown-emitted <p><img ...></p> blocks into styled <figure class="shot"> with base64 images
    img_p_re = re.compile(r'<p>\s*<img\s+alt="([^"]*)"\s+src="([^"]+)"\s*/?>\s*</p>')

    def _embed_figure(match):
        alt_text = match.group(1)
        src_rel = match.group(2)
        img_abs = os.path.normpath(os.path.join(DOC_DIR, src_rel))
        if not os.path.isfile(img_abs):
            raise FileNotFoundError(f"Referenced image not found: {src_rel} ({img_abs})")
        data_uri = _encode_image_data_uri(img_abs)
        caption = html.escape(alt_text)
        return (
            f'<figure class="shot">'
            f'<img alt="{caption}" src="{data_uri}" />'
            f"<figcaption>{caption}</figcaption>"
            f"</figure>"
        )

    body_html = img_p_re.sub(_embed_figure, body_html)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{html.escape(title_text)}</title>
  <style>{CSS_STYLE}</style>
</head>
<body>
  <header class="cover-banner">
    <p class="cover-kicker">Space Weather Monitor &bull; Release v{html.escape(app_version)}</p>
    <h1>{html.escape(title_text)}</h1>
    <p class="cover-sub">Plain-English Aurora Science, 60-Second Field Checklist &amp; Instrument Walkthrough</p>
  </header>
  {body_html}
</body>
</html>
"""


def main():
    print(f"=== {__filename__} {__version__} ===")
    browser = _find_headless_browser()
    if not browser:
        print("[ERROR] Headless Chrome or Microsoft Edge not found; cannot render PDF.")
        sys.exit(1)

    html_doc = _build_html()

    with tempfile.TemporaryDirectory() as tmpdir:
        html_path = os.path.join(tmpdir, "user_guide.html")
        with open(html_path, "w", encoding="utf-8") as f:
            f.write(html_doc)

        file_uri = pathlib.Path(html_path).as_uri()
        cmd = [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--no-pdf-header-footer",
            f"--print-to-pdf={OUTPUT_PDF}",
            file_uri,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if res.returncode != 0 or not os.path.isfile(OUTPUT_PDF):
            print(f"[ERROR] Browser PDF export failed (exit {res.returncode}).")
            if res.stderr:
                print(res.stderr.strip())
            sys.exit(1)

    reader = PdfReader(OUTPUT_PDF)
    page_count = len(reader.pages)
    size_bytes = os.path.getsize(OUTPUT_PDF)
    if page_count == 0 or size_bytes == 0:
        print("[ERROR] Generated PDF is empty.")
        sys.exit(1)

    print(f"[PASS] Generated doc/USER_GUIDE.pdf ({page_count} pages, {size_bytes / (1024 * 1024):.2f} MB) via {os.path.basename(browser)}.")
    sys.exit(0)


if __name__ == "__main__":
    main()
