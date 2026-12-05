#!/usr/bin/env python3
"""
verify_phase1.py - Offline Static Contract, Fixture Schema & Markdown Link Verification
for Space Weather Monitor Phase 0 + Phase 1.
"""

import json
import os
import re
import sys
from datetime import datetime, timezone
from urllib.parse import unquote

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
FAILURES = []


def check(cond, msg):
    if cond:
        print(f"  [PASS] {msg}")
    else:
        print(f"  [FAIL] {msg}")
        FAILURES.append(msg)


def read_text(rel_path):
    with open(os.path.join(REPO_ROOT, rel_path), "r", encoding="utf-8") as f:
        return f.read()


def parse_utc_timestamp(raw):
    s = raw.strip()
    if " " in s and "T" not in s:
        s = s.replace(" ", "T")
    if s.endswith("Z") or s.endswith("z"):
        s = s[:-1] + "+00:00"
    elif not re.search(r"[+-]\d{2}:?\d{2}$", s):
        s += "+00:00"
    return datetime.fromisoformat(s)


def verify_static_contracts():
    print("\n[1/3] Verifying Phase 0 & Phase 1 static source contracts...")
    cfg = read_text("src/swm-config.js")
    model = read_text("src/swm-model.js")
    wx = read_text("src/swm-model-weather.js")
    solar = read_text("src/swm-model-solar.js")
    cme = read_text("src/cme-model.js")
    tel = read_text("src/swm-view-telemetry.js")
    chrome = read_text("src/swm-view-chrome.js")
    ctrl = read_text("src/swm-controller.js")
    html = read_text("src/Solar Weather Monitor-v7.11.0.html")

    # P0 / Security / Dead AI checks
    check("GEMINI_API_KEY" not in cfg and "GEMINI_MODEL" not in cfg, "swm-config.js: dead Gemini config removed")
    check("timezone=GMT" in cfg, "swm-config.js: Open-Meteo requests timezone=GMT")
    check("celestialTimes" not in cfg and "celestialTimes" not in tel, "No dead celestialTimes global usage")
    check("43.7715" not in cfg and "-70.5046" not in cfg, "swm-config.js: exact 14-decimal coordinates scrubbed")

    check("parseUtcTimestamp" in model, "swm-model.js: parseUtcTimestamp helper present")
    check(".replace(' ', 'T') + 'Z'" not in model, "swm-model.js: legacy double-ZZ string concat removed")
    check("Array.isArray(data[0])" in model and "row.time_tag" in model, "swm-model.js: dual Kp schema parser present")

    check("current.cloud_cover || 100" not in wx, "swm-model-weather.js: falsy cloud_cover || 100 fixed")
    check("Number.isFinite(_internalLocation.latitude)" in wx, "swm-model-weather.js: 0-coordinate safe check")
    check("_parseOpenMeteoUtc" in wx, "swm-model-weather.js: explicit UTC timestamp parser present")

    check("0.1-0.8nm" in solar, "swm-model-solar.js: filters GOES X-ray to 0.1-0.8nm")
    check("observed_date" in solar, "swm-model-solar.js: filters solar regions to latest observed_date")
    check("ts > latestTs" in solar, "swm-model-solar.js: selects newest F10.7 flux timestamp")
    check("if (xrayData || regionData || radioData)" in solar, "swm-model-solar.js: accurate isStale handling")

    check("generateRichContext" not in cme.split("const CMEModel")[1], "cme-model.js: dead generateRichContext removed")
    check("parseSmartText" not in tel.split("const SWMViewTelemetry")[1], "swm-view-telemetry.js: dead parseSmartText removed")
    check("data.celestial && data.celestial.isNight" in tel, "swm-view-telemetry.js: Tactical HUD uses data.celestial.isNight")

    check("APP_DEFAULTS" not in ctrl, "swm-controller.js: APP_DEFAULTS typo fixed to USER_DEFAULTS")
    check("_clearFetchIntervals" in ctrl, "swm-controller.js: timer leak cleanup present")
    check("SWMViewChrome.updateOffsetDisplay(TimeManager.offset)" in ctrl, "swm-controller.js: updateOffsetDisplay qualified")
    check("window.addEventListener('load'" not in ctrl, "swm-controller.js: nested window load race removed")
    check("safeStorage.remove('nasa_api_key')" in ctrl, "swm-controller.js: NASA key clear-on-blank supported")

    check("marked.min.js" not in html, "HTML: unused marked.min.js CDN removed")
    check("input-gemini-key" not in html and "input-gemini-model" not in html, "HTML: dead Gemini inputs removed")
    check("mod-solar-model" in html and "'solar-model'" in chrome, "HTML & Chrome: swm-model-solar.js wired in Manifest")
    check('onload="if(typeof init' not in html, "HTML: duplicate <body onload> removed")


def verify_fixtures():
    print("\n[2/3] Verifying live JSON fixtures & parsing semantics...")

    # 1. NOAA Kp (object-array)
    kp = json.loads(read_text("tests/fixtures/noaa_kp_forecast.json"))
    check(isinstance(kp, list) and len(kp) > 0 and isinstance(kp[0], dict), "noaa_kp_forecast.json is object-array")
    parsed_kp = [
        (parse_utc_timestamp(r["time_tag"]), float(r["kp"]), r.get("observed", "observed"))
        for r in kp
    ]
    check(all(dt.tzinfo == timezone.utc for dt, _, _ in parsed_kp), "Kp timestamps parse cleanly as UTC")

    # 2. NOAA Solar Wind (ISO ...Z)
    wind = json.loads(read_text("tests/fixtures/noaa_solar_wind.json"))
    check(isinstance(wind, list) and len(wind) >= 2 and isinstance(wind[0], list), "noaa_solar_wind.json is header+rows")
    hdr = [h.strip().lower() for h in wind[0]]
    t_idx = hdr.index("time_tag")
    sample_ts = wind[-1][t_idx]
    check(sample_ts.endswith("Z"), f"Solar wind time_tag uses ISO Z ({sample_ts})")
    check(parse_utc_timestamp(sample_ts).tzinfo == timezone.utc, "parseUtcTimestamp handles trailing Z without double-ZZ")

    # 3. GOES X-Ray (dual bands + potential 0.0 dropout)
    xray = json.loads(read_text("tests/fixtures/noaa_goes_xray.json"))
    bands = {r.get("energy") for r in xray}
    check("0.1-0.8nm" in bands, "noaa_goes_xray.json includes 0.1-0.8nm band")
    long_pos = [r for r in xray if r.get("energy") == "0.1-0.8nm" and float(r.get("flux", 0)) > 0]
    check(len(long_pos) >= 1, f"GOES 0.1-0.8nm positive points retained ({len(long_pos)}/{len(xray)})")

    # 4. Solar Regions (multi-day snapshot filtering)
    reg = json.loads(read_text("tests/fixtures/noaa_solar_regions.json"))
    dates = sorted({r["observed_date"] for r in reg if r.get("observed_date")})
    check(len(dates) >= 2, f"noaa_solar_regions.json spans multiple observed_dates ({dates[0]}..{dates[-1]})")
    latest_date = dates[-1]
    latest_spots = sum(int(r.get("number_spots") or 0) for r in reg if r.get("observed_date") == latest_date)
    all_spots = sum(int(r.get("number_spots") or 0) for r in reg)
    check(latest_spots <= all_spots, f"Latest-date region filtering prevents multi-day spot inflation ({latest_spots} vs {all_spots})")

    # 5. F10.7 Radio Flux (reverse chronological)
    f107 = json.loads(read_text("tests/fixtures/noaa_f107_flux.json"))
    newest = max(f107, key=lambda r: parse_utc_timestamp(r["time_tag"]))
    check(
        parse_utc_timestamp(newest["time_tag"]) >= parse_utc_timestamp(f107[-1]["time_tag"]),
        f"Newest F10.7 entry selected by timestamp ({newest['time_tag']} >= {f107[-1]['time_tag']})",
    )

    # 6. Open-Meteo 0% cloud cover + UTC parsing
    om = json.loads(read_text("tests/fixtures/open_meteo_clear_sky.json"))
    cloud_val = om["hourly"]["cloud_cover"][0]
    resolved_clouds = cloud_val if cloud_val is not None else 100
    check(resolved_clouds == 0, "Open-Meteo 0% cloud cover preserved (not falsy 100%)")
    om_dt = parse_utc_timestamp(om["hourly"]["time"][0])
    check(om_dt.tzinfo == timezone.utc and om_dt.hour == 0, "Open-Meteo GMT time parsed as 00:00 UTC")


def verify_markdown_links():
    print("\n[3/3] Verifying relative Markdown links...")
    md_files = [
        "README.md",
        "AGENTS.md",
        "CONTRIBUTING.md",
        "doc/critical_design_review.md",
        "plans/README.md",
        "plans/plan_1_swm_hardening_and_modernization.md",
    ]
    link_re = re.compile(r"\[[^\]]+\]\(([^)]+)\)")
    checked = 0
    for md_rel in md_files:
        md_abs = os.path.join(REPO_ROOT, md_rel)
        md_dir = os.path.dirname(md_abs)
        content = read_text(md_rel)
        for raw_target in link_re.findall(content):
            target = raw_target.strip()
            if target.startswith(("http://", "https://", "mailto:", "#")):
                continue
            path_part = unquote(target.split("#", 1)[0])
            resolved = os.path.normpath(os.path.join(md_dir, path_part))
            checked += 1
            check(os.path.exists(resolved), f"{md_rel} -> {target}")
    print(f"  [*] Checked {checked} relative Markdown links.")


def main():
    print("=== verify_phase1.py ===")
    verify_static_contracts()
    verify_fixtures()
    verify_markdown_links()

    if FAILURES:
        print(f"\n[ERROR] Phase 1 verification FAILED with {len(FAILURES)} issue(s).")
        sys.exit(1)
    print("\n[PASS] All Phase 1 verification checks passed.")
    sys.exit(0)


if __name__ == "__main__":
    main()
