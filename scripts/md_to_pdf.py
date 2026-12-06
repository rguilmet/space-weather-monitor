#!/usr/bin/env python3
"""
md_to_pdf.py - General-Purpose Markdown-to-PDF Generator CLI

Converts any Markdown file (.md) into a styled, print-ready PDF using Python-Markdown,
local base64 image embedding (with optional JPEG compression via Pillow), optional Mermaid
diagram rendering, and headless Chrome/Edge `--print-to-pdf`.

Designed to be self-contained and portable across repositories with zero project-specific
assumptions. Can be invoked directly from the command line or imported via
`convert_markdown_to_pdf()`.
"""

import argparse
import base64
import html
import io
import mimetypes
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse

import markdown

try:
    from PIL import Image
except ImportError:
    Image = None

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None

__filename__ = os.path.basename(__file__)
__version__ = "v1.0.0"

MERMAID_CDN_URL = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"
HEX_COLOR_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


def _github_slugify(value, _separator="-"):
    """Match GitHub Markdown heading anchor IDs for internal TOC links."""
    clean = value.lower().strip()
    clean = re.sub(r"`([^`]+)`", r"\1", clean)
    clean = re.sub(r"[^a-z0-9 \-]", "", clean)
    return clean.replace(" ", "-")


def _normalize_gfm_lists(md_text):
    """Normalize GFM tight lists and 2-3 space nested bullets for Python-Markdown."""
    out = re.sub(r"(?m)^([^\n#>|\-\d].*(?::|:\*\*))\r?\n(\s*[\*\-] )", r"\1\n\n\2", md_text)
    out = re.sub(r"(?m)^ {2,3}([\*\-] )", r"    \1", out)
    out = re.sub(r"(?m)^([^\s].+)\r?\n( {4}[\*\-] )", r"\1\n\n\2", out)
    out = re.sub(r"(?m)^( {4}[\*\-] .+)\r?\n(\d+\. )", r"\1\n\n\2", out)
    return out


def find_headless_browser(explicit_path=None):
    """Locate Chrome or Edge cleanly without relying on user-specific paths."""
    if explicit_path:
        if os.path.isfile(explicit_path):
            return explicit_path
        raise FileNotFoundError(f"Explicit browser path not found: {explicit_path}")

    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path
    for cmd in ("chrome", "google-chrome", "chromium", "msedge"):
        found = shutil.which(cmd)
        if found:
            return found
    return None


def encode_image_data_uri(img_abs_path, jpeg_quality=90):
    """Encode a local image as a base64 data URI, compressing opaque PNGs when Pillow is installed."""
    if Image is not None and jpeg_quality > 0:
        with Image.open(img_abs_path) as im:
            has_alpha = im.mode in ("RGBA", "LA") and im.getextrema()[-1][0] < 255
            buf = io.BytesIO()
            if has_alpha:
                im.save(buf, format="PNG", optimize=True)
                mime = "image/png"
            else:
                im.convert("RGB").save(buf, format="JPEG", quality=jpeg_quality, optimize=True)
                mime = "image/jpeg"
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:{mime};base64,{b64}"

    mime, _ = mimetypes.guess_type(img_abs_path)
    if not mime:
        mime = "image/png"
    with open(img_abs_path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _rewrite_relative_md_links(md_text, base_url):
    """Rewrite relative non-image Markdown links against `--base-url` for standalone PDFs."""
    clean_base = base_url.rstrip("/") + "/"
    link_re = re.compile(r"(?<!!)\[([^\]]+)\]\(([^)]+)\)")

    def _sub(match):
        label, target = match.group(1), match.group(2).strip()
        if target.startswith(("http://", "https://", "mailto:", "#")):
            return match.group(0)
        resolved = urllib.parse.urljoin(clean_base, target.lstrip("./"))
        return f"[{label}]({resolved})"

    return link_re.sub(_sub, md_text)


def _build_css(theme, accent, paper, margin, footer_text, show_page_numbers, max_img_height, custom_css=""):
    """Build print stylesheet for light or dark theme."""
    safe_footer = footer_text.replace("\\", "\\\\").replace('"', '\\"')
    if show_page_numbers:
        footer_content = f'"{safe_footer}  •  Page " counter(page) " of " counter(pages)'
    else:
        footer_content = f'"{safe_footer}"'

    is_dark = theme == "dark"
    bg_page = "#0b1120" if is_dark else "#ffffff"
    fg_text = "#e2e8f0" if is_dark else "#1e293b"
    fg_heading = "#f8fafc" if is_dark else "#0f172a"
    fg_muted = "#94a3b8" if is_dark else "#475569"
    code_bg = "#1e293b" if is_dark else "#f1f5f9"
    code_border = "#334155" if is_dark else "#e2e8f0"
    quote_bg = "#0f292e" if is_dark else "#f0fdfa"
    quote_fg = "#ccfbf1" if is_dark else "#134e4a"
    card_bg = "#111827" if is_dark else "#f8fafc"
    card_border = "#334155" if is_dark else "#cbd5e1"
    row_alt = "#0f172a" if is_dark else "#f8fafc"
    th_bg = "#1e293b" if is_dark else "#0f172a"

    return f"""
@page {{
  size: {paper};
  margin: {margin};
  @bottom-center {{
    content: {footer_content};
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    font-size: 8.5pt;
    color: {fg_muted};
  }}
}}

* {{ box-sizing: border-box; }}

body {{
  font-family: "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  font-size: 10pt;
  line-height: 1.52;
  color: {fg_text};
  background: {bg_page};
  margin: 0;
  padding: 0;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}}

.cover-banner {{
  background: linear-gradient(135deg, #0b1120 0%, #0f172a 55%, {accent} 145%);
  color: #f8fafc;
  border-radius: 12px;
  padding: 20px 24px 18px 24px;
  margin-bottom: 16px;
  border: 1px solid #1e293b;
}}

.cover-kicker {{
  font-size: 8.5pt;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #5eead4;
  margin: 0 0 6px 0;
}}

.cover-banner h1 {{
  font-size: 20pt;
  line-height: 1.2;
  margin: 0 0 6px 0;
  color: #ffffff;
  border: none;
  padding: 0;
}}

.cover-sub {{
  font-size: 9.8pt;
  color: #cbd5e1;
  margin: 0;
}}

h1 {{
  font-size: 18pt;
  color: {fg_heading};
  border-bottom: 2px solid {accent};
  padding-bottom: 5px;
  margin: 0 0 12px 0;
}}

h2 {{
  font-size: 14pt;
  color: {fg_heading};
  border-bottom: 2px solid {accent};
  padding-bottom: 4px;
  margin: 20px 0 10px 0;
  break-after: avoid;
}}

h3 {{
  font-size: 11.5pt;
  color: {fg_heading};
  margin: 14px 0 6px 0;
  break-after: avoid;
}}

h4 {{
  font-size: 10.3pt;
  color: {accent};
  margin: 11px 0 4px 0;
  break-after: avoid;
}}

p {{ margin: 0 0 8px 0; }}
ul, ol {{ margin: 0 0 9px 0; padding-left: 20px; }}
li {{ margin-bottom: 3px; }}
a {{ color: {accent}; text-decoration: none; }}
a:hover {{ text-decoration: underline; }}

code {{
  font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
  font-size: 8.8pt;
  background: {code_bg};
  color: {fg_heading};
  padding: 1px 4px;
  border-radius: 4px;
  border: 1px solid {code_border};
}}

pre {{
  background: {code_bg};
  color: {fg_heading};
  border: 1px solid {code_border};
  border-radius: 6px;
  padding: 10px 12px;
  overflow-x: auto;
  font-size: 8.6pt;
  line-height: 1.4;
  break-inside: avoid;
}}

pre code {{
  background: transparent;
  border: none;
  padding: 0;
}}

blockquote {{
  margin: 10px 0 12px 0;
  padding: 9px 13px;
  background: {quote_bg};
  border-left: 4px solid {accent};
  border-radius: 0 6px 6px 0;
  color: {quote_fg};
  break-inside: avoid;
}}

blockquote p:last-child {{ margin-bottom: 0; }}
hr {{ border: none; border-top: 1px solid {code_border}; margin: 14px 0; }}

table {{
  width: 100%;
  border-collapse: collapse;
  margin: 8px 0 12px 0;
  font-size: 9pt;
}}

thead {{ display: table-header-group; }}
tr {{ break-inside: avoid; }}

th {{
  background: {th_bg};
  color: #f8fafc;
  text-align: left;
  font-weight: 600;
  padding: 6px 8px;
  border: 1px solid #334155;
}}

td {{
  padding: 5.5px 8px;
  border: 1px solid {card_border};
  vertical-align: top;
}}

tbody tr:nth-child(even) td {{ background: {row_alt}; }}

figure.shot,
figure.diagram {{
  margin: 10px 0 12px 0;
  padding: 8px;
  background: {card_bg};
  border: 1px solid {card_border};
  border-radius: 8px;
  text-align: center;
  break-inside: avoid;
}}

figure.shot img {{
  display: block;
  margin: 0 auto;
  max-width: 100%;
  max-height: {max_img_height};
  width: auto;
  height: auto;
  border-radius: 5px;
  border: 1px solid #334155;
}}

figure figcaption {{
  margin-top: 6px;
  font-size: 8.5pt;
  color: {fg_muted};
  font-style: italic;
}}

.mermaid svg {{
  max-width: 100%;
  height: auto;
}}
{custom_css}
"""


def _embed_local_images(body_html, source_dir, jpeg_quality):
    """Convert local <img> tags to styled <figure class="shot"> elements with embedded base64 URIs."""
    img_p_re = re.compile(r'<p>\s*(<img\s+[^>]+/?>)\s*</p>|<img\s+([^>]+)/?>')
    attr_src_re = re.compile(r'\bsrc="([^"]+)"')
    attr_alt_re = re.compile(r'\balt="([^"]*)"')

    def _resolve_uri(raw_src):
        if raw_src.startswith(("http://", "https://", "data:")):
            return raw_src
        clean_rel = urllib.parse.unquote(raw_src.split("#", 1)[0])
        img_abs = os.path.normpath(os.path.join(source_dir, clean_rel))
        if not os.path.isfile(img_abs):
            raise FileNotFoundError(f"Referenced image not found: {raw_src} ({img_abs})")
        return encode_image_data_uri(img_abs, jpeg_quality=jpeg_quality)

    def _sub(match):
        tag_text = match.group(1) or match.group(0)
        src_m = attr_src_re.search(tag_text)
        if not src_m:
            return match.group(0)
        alt_m = attr_alt_re.search(tag_text)
        caption_raw = html.unescape(alt_m.group(1)) if alt_m else ""
        data_uri = _resolve_uri(src_m.group(1))
        cap_html = f"<figcaption>{html.escape(caption_raw)}</figcaption>" if caption_raw else ""
        if match.group(1):
            return (
                f'<figure class="shot">'
                f'<img alt="{html.escape(caption_raw)}" src="{data_uri}" />'
                f"{cap_html}</figure>"
            )
        return f'<img alt="{html.escape(caption_raw)}" src="{data_uri}" />'

    return img_p_re.sub(_sub, body_html)


def _process_mermaid_blocks(md_text, mermaid_mode, mermaid_replacements):
    """Replace ```mermaid blocks with caller SVGs or Mermaid HTML containers."""
    mermaid_re = re.compile(r"```mermaid\s*\r?\n(.*?)```", re.DOTALL)
    has_live_mermaid = False
    idx_counter = [0]

    def _sub(match):
        nonlocal has_live_mermaid
        body = match.group(1)
        idx = idx_counter[0]
        idx_counter[0] += 1

        if mermaid_replacements is not None:
            if callable(mermaid_replacements):
                replaced = mermaid_replacements(body, idx)
                if replaced is not None:
                    return replaced
            elif isinstance(mermaid_replacements, (list, tuple)) and idx < len(mermaid_replacements):
                return mermaid_replacements[idx]

        if mermaid_mode == "auto":
            has_live_mermaid = True
            return (
                '\n<figure class="diagram">\n'
                f'<pre class="mermaid">{html.escape(body.strip())}</pre>\n'
                "</figure>\n"
            )
        return match.group(0)

    return mermaid_re.sub(_sub, md_text), has_live_mermaid


def convert_markdown_to_pdf(
    input_path,
    output_path=None,
    *,
    title=None,
    subtitle=None,
    kicker=None,
    show_cover=True,
    theme="light",
    accent="#0d9488",
    paper="letter",
    margin="0.58in 0.62in 0.62in 0.62in",
    footer=None,
    show_page_numbers=True,
    mermaid="auto",
    base_url=None,
    jpeg_quality=90,
    max_img_height="4.1in",
    css_path=None,
    browser_path=None,
    keep_html_path=None,
    mermaid_replacements=None,
    link_rewriter=None,
    quiet=False,
):
    """Convert a Markdown file to PDF and return `(output_pdf, page_count, size_bytes)`."""
    input_abs = os.path.abspath(input_path)
    if not os.path.isfile(input_abs):
        raise FileNotFoundError(f"Input Markdown file not found: {input_path}")

    if not HEX_COLOR_RE.match(accent):
        raise ValueError(f"Invalid --accent hex color '{accent}' (expected #RGB or #RRGGBB).")

    if not (0 <= jpeg_quality <= 95):
        raise ValueError(f"Invalid --jpeg-quality '{jpeg_quality}' (expected 0-95).")

    if output_path is None:
        stem, _ = os.path.splitext(input_abs)
        output_abs = f"{stem}.pdf"
    else:
        output_abs = os.path.abspath(output_path)

    browser = find_headless_browser(browser_path)
    if not browser:
        raise RuntimeError("Headless Chrome or Microsoft Edge was not found on PATH or standard install locations.")

    source_dir = os.path.dirname(input_abs)
    with open(input_abs, "r", encoding="utf-8") as f:
        md_text = f.read()

    # Extract optional first H1 heading as document/cover title
    h1_match = re.match(r"^#\s+\*\*(.+?)\*\*\s*\r?\n|^#\s+(.+?)\s*\r?\n", md_text)
    extracted_h1 = (h1_match.group(1) or h1_match.group(2)).strip() if h1_match else None
    doc_title = title or extracted_h1 or os.path.splitext(os.path.basename(input_abs))[0]

    if show_cover and h1_match:
        md_text = md_text[h1_match.end():].lstrip()

    md_text, has_live_mermaid = _process_mermaid_blocks(md_text, mermaid, mermaid_replacements)

    if link_rewriter is not None:
        md_text = link_rewriter(md_text)
    if base_url:
        md_text = _rewrite_relative_md_links(md_text, base_url)

    md_text = _normalize_gfm_lists(md_text)

    body_html = markdown.markdown(
        md_text,
        extensions=["tables", "fenced_code", "toc", "sane_lists"],
        extension_configs={"toc": {"slugify": _github_slugify}},
    )
    body_html = _embed_local_images(body_html, source_dir, jpeg_quality=jpeg_quality)

    custom_css = ""
    if css_path:
        css_abs = os.path.abspath(css_path)
        if not os.path.isfile(css_abs):
            raise FileNotFoundError(f"Custom CSS file not found: {css_path}")
        with open(css_abs, "r", encoding="utf-8") as f:
            custom_css = "\n/* Custom CSS */\n" + f.read()

    css_text = _build_css(
        theme=theme,
        accent=accent,
        paper=paper,
        margin=margin,
        footer_text=footer or doc_title,
        show_page_numbers=show_page_numbers,
        max_img_height=max_img_height,
        custom_css=custom_css,
    )

    cover_html = ""
    if show_cover:
        kicker_html = f'<p class="cover-kicker">{html.escape(kicker)}</p>' if kicker else ""
        sub_html = f'<p class="cover-sub">{html.escape(subtitle)}</p>' if subtitle else ""
        cover_html = (
            f'<header class="cover-banner">'
            f"{kicker_html}"
            f"<h1>{html.escape(doc_title)}</h1>"
            f"{sub_html}"
            f"</header>"
        )

    mermaid_script = ""
    if has_live_mermaid:
        mermaid_theme = "dark" if theme == "dark" else "default"
        mermaid_script = f"""
  <script src="{MERMAID_CDN_URL}"></script>
  <script>
    if (window.mermaid) {{
      window.mermaid.initialize({{ startOnLoad: true, theme: "{mermaid_theme}" }});
    }}
  </script>"""

    full_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{html.escape(doc_title)}</title>
  <style>{css_text}</style>
</head>
<body>
  {cover_html}
  {body_html}{mermaid_script}
</body>
</html>
"""

    if keep_html_path:
        keep_abs = os.path.abspath(keep_html_path)
        os.makedirs(os.path.dirname(keep_abs), exist_ok=True)
        with open(keep_abs, "w", encoding="utf-8") as f:
            f.write(full_html)
        if not quiet:
            print(f"[OUTPUT] Saved intermediate HTML: {keep_abs}")

    os.makedirs(os.path.dirname(output_abs), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmpdir:
        html_path = os.path.join(tmpdir, "document.html")
        with open(html_path, "w", encoding="utf-8") as f:
            f.write(full_html)

        file_uri = pathlib.Path(html_path).as_uri()
        cmd = [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--no-pdf-header-footer",
        ]
        if has_live_mermaid:
            cmd.append("--virtual-time-budget=8000")
        cmd.extend([f"--print-to-pdf={output_abs}", file_uri])

        res = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if res.returncode != 0 or not os.path.isfile(output_abs):
            detail = f"\n{res.stderr.strip()}" if res.stderr else ""
            raise RuntimeError(f"Browser PDF export failed (exit {res.returncode}).{detail}")

    size_bytes = os.path.getsize(output_abs)
    if size_bytes == 0:
        raise RuntimeError(f"Generated PDF is empty: {output_abs}")

    page_count = None
    if PdfReader is not None:
        reader = PdfReader(output_abs)
        page_count = len(reader.pages)
        if page_count == 0:
            raise RuntimeError(f"Generated PDF has zero pages: {output_abs}")

    if not quiet:
        pages_str = f"{page_count} pages, " if page_count is not None else ""
        print(
            f"[PASS] Generated {output_abs} ({pages_str}{size_bytes / (1024 * 1024):.2f} MB) "
            f"via {os.path.basename(browser)}."
        )

    return output_abs, page_count, size_bytes


def build_arg_parser():
    """Construct the standalone CLI argument parser."""
    parser = argparse.ArgumentParser(
        description="Convert a Markdown file (.md) into a styled, print-ready PDF via headless Chrome/Edge.",
    )
    parser.add_argument("input", help="Path to input Markdown file (.md).")
    parser.add_argument("-o", "--output", default=None, help="Output PDF path (default: <input_stem>.pdf).")
    parser.add_argument("--title", default=None, help="Override document/cover title (default: first H1 or filename).")
    parser.add_argument("--subtitle", default=None, help="Optional subtitle displayed in the cover banner.")
    parser.add_argument("--kicker", default=None, help="Optional uppercase kicker line above the cover title.")
    parser.add_argument("--no-cover", action="store_true", help="Disable the styled cover banner and keep normal H1.")
    parser.add_argument("--theme", choices=["light", "dark"], default="light", help="Color theme (default: light).")
    parser.add_argument("--accent", default="#0d9488", help="Accent hex color #RGB or #RRGGBB (default: #0d9488).")
    parser.add_argument("--paper", choices=["letter", "a4", "legal"], default="letter", help="Page size (default: letter).")
    parser.add_argument("--margin", default="0.58in 0.62in 0.62in 0.62in", help="CSS @page margins.")
    parser.add_argument("--footer", default=None, help="Custom footer text (default: document title).")
    parser.add_argument("--no-page-numbers", action="store_true", help="Omit Page X of Y from the footer.")
    parser.add_argument("--mermaid", choices=["auto", "off"], default="auto", help="Mermaid diagram handling (default: auto).")
    parser.add_argument("--base-url", default=None, help="Base URL to resolve relative non-image Markdown links.")
    parser.add_argument("--jpeg-quality", type=int, default=90, help="Opaque PNG->JPEG quality 0-95; 0 keeps PNG (default: 90).")
    parser.add_argument("--max-img-height", default="4.1in", help="Max embedded image height CSS value (default: 4.1in).")
    parser.add_argument("--css", default=None, help="Optional extra CSS stylesheet file to append.")
    parser.add_argument("--browser", default=None, help="Explicit Chrome/Edge executable path.")
    parser.add_argument("--keep-html", default=None, help="Optional path to save intermediate HTML.")
    parser.add_argument("--quiet", action="store_true", help="Suppress informational output.")
    parser.add_argument("--version", action="version", version=f"{__filename__} {__version__}")
    return parser


def main():
    parser = build_arg_parser()
    args = parser.parse_args()

    if not args.quiet:
        print(f"=== {__filename__} {__version__} ===")

    convert_markdown_to_pdf(
        args.input,
        output_path=args.output,
        title=args.title,
        subtitle=args.subtitle,
        kicker=args.kicker,
        show_cover=not args.no_cover,
        theme=args.theme,
        accent=args.accent,
        paper=args.paper,
        margin=args.margin,
        footer=args.footer,
        show_page_numbers=not args.no_page_numbers,
        mermaid=args.mermaid,
        base_url=args.base_url,
        jpeg_quality=args.jpeg_quality,
        max_img_height=args.max_img_height,
        css_path=args.css,
        browser_path=args.browser,
        keep_html_path=args.keep_html,
        quiet=args.quiet,
    )
    sys.exit(0)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        sys.exit(1)
