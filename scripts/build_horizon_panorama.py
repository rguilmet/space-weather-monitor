#!/usr/bin/env python3
"""
build_horizon_panorama.py - Solar-Calibrated Dual-Fisheye Skyline & Horizon CLI

Combines two opposing circular-fisheye images (e.g., Samsung Gear 360 SM-R210
front-yard and back-yard captures taken at eye height) into a degree-accurate
4:1 equirectangular sky panorama (0 deg North left edge -> 360 deg North right
edge, 0 deg horizon bottom -> +90 deg zenith top) and auto-traces a 72-bin
(5-degree azimuth) horizon obstruction mask for Space Weather Monitor.

When observer GPS coordinates are supplied without explicit optical-axis azimuths,
EXIF capture timestamps are converted to UTC and compared against a pure-Python
solar ephemeris to locate the solar glare centroid and solve True-North lens
headings automatically without storing any private GPS coordinates in outputs.
"""

import argparse
import datetime
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ExifTags

__filename__ = os.path.basename(__file__)
__version__ = "v1.0.0"

INCHES_TO_METERS = 0.0254


def wrap360(deg):
    """Wrap degrees into [0, 360)."""
    return deg % 360.0


def wrap180(deg):
    """Wrap degrees into [-180, 180)."""
    return (deg + 180.0) % 360.0 - 180.0


def compute_solar_position(dt_utc, lat_deg, lon_deg):
    """Compute True-North solar (azimuth_deg, altitude_deg) via Meeus/SunCalc math."""
    jd = dt_utc.timestamp() / 86400.0 + 2440587.5
    d = jd - 2451545.0

    m_deg = (357.5291 + 0.98560028 * d) % 360.0
    m = math.radians(m_deg)
    c_deg = 1.9148 * math.sin(m) + 0.0200 * math.sin(2.0 * m) + 0.0003 * math.sin(3.0 * m)
    lam = math.radians((m_deg + c_deg + 180.0 + 102.9372) % 360.0)
    eps = math.radians(23.4397)

    dec = math.asin(math.sin(eps) * math.sin(lam))
    ra = math.atan2(math.sin(lam) * math.cos(eps), math.cos(lam))

    lw = math.radians(-lon_deg)
    phi = math.radians(lat_deg)
    sidereal = math.radians(280.1600 + 360.9856235 * d) - lw
    ha = sidereal - ra

    alt_rad = math.asin(math.sin(phi) * math.sin(dec) + math.cos(phi) * math.cos(dec) * math.cos(ha))
    az_south_rad = math.atan2(math.sin(ha), math.cos(ha) * math.sin(phi) - math.tan(dec) * math.cos(phi))
    az_north_deg = (math.degrees(az_south_rad) + 180.0) % 360.0
    return az_north_deg, math.degrees(alt_rad)


def parse_capture_utc(image_path, explicit_iso=None, tz_offset_hours=0.0):
    """Parse capture timestamp in UTC from CLI override or image EXIF metadata."""
    if explicit_iso:
        clean = explicit_iso.strip()
        if clean.endswith("Z"):
            clean = clean[:-1] + "+00:00"
        dt = datetime.datetime.fromisoformat(clean)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt.astimezone(datetime.timezone.utc)

    with Image.open(image_path) as im:
        exif = im.getexif()
        tag_map = {ExifTags.TAGS.get(k, k): v for k, v in exif.items()}
        raw_dt = tag_map.get("DateTimeOriginal") or tag_map.get("DateTime")

    if not raw_dt:
        raise ValueError(f"No EXIF timestamp found in {image_path}; supply --front-time / --back-time explicitly.")

    local_dt = datetime.datetime.strptime(str(raw_dt).strip(), "%Y:%m:%d %H:%M:%S")
    tz = datetime.timezone(datetime.timedelta(hours=float(tz_offset_hours)))
    return local_dt.replace(tzinfo=tz).astimezone(datetime.timezone.utc)


def extract_fisheye_half(rgb_arr, side):
    """Slice 'left' or 'right' square half from dual-fisheye image array."""
    half_w = rgb_arr.shape[1] // 2
    if side == "left":
        return rgb_arr[:, :half_w]
    return rgb_arr[:, half_w:]


def estimate_solar_glare_daz(half_rgb, cx, cy, r_lens, half_fov_deg, true_alt_deg):
    """Locate weighted solar glare center relative to lens optical axis (d_az, alt)."""
    h, w, _ = half_rgb.shape
    dazs = np.linspace(-45.0, 55.0, 201)
    alt_lo = max(4.0, true_alt_deg - 5.5)
    alt_hi = min(80.0, true_alt_deg + 4.5)
    alts = np.linspace(alt_lo, alt_hi, 25)
    grid_d, grid_a = np.meshgrid(dazs, alts)

    dr = np.deg2rad(grid_d)
    ar = np.deg2rad(grid_a)
    th = np.arccos(np.clip(np.cos(ar) * np.cos(dr), -1.0, 1.0))
    ph = np.arctan2(np.sin(ar), np.cos(ar) * np.sin(dr))
    rp = r_lens * (th / math.radians(half_fov_deg))

    u = np.clip(np.round(cx + rp * np.cos(ph)).astype(np.int32), 0, w - 1)
    v = np.clip(np.round(cy - rp * np.sin(ph)).astype(np.int32), 0, h - 1)
    lum = half_rgb[v, u].astype(np.float32).mean(axis=2)

    mask = lum >= 245.0
    if not mask.any():
        mask = lum >= float(np.percentile(lum, 98.5))
    wt = np.maximum(1.0, lum[mask] - 220.0) ** 2
    daz_c = float(np.sum(grid_d[mask] * wt) / np.sum(wt))
    alt_c = float(np.sum(grid_a[mask] * wt) / np.sum(wt))
    return daz_c, alt_c


def sample_fisheye(img_rgb, cx, cy, r_lens, half_fov_deg, az_deg, alt_deg, center_az_deg):
    """Bilinear sample equidistant circular fisheye onto (az, alt) grid."""
    d_az = np.deg2rad(wrap180(az_deg - center_az_deg))
    alt = np.deg2rad(alt_deg)

    z_c = np.cos(alt) * np.cos(d_az)
    x_c = np.cos(alt) * np.sin(d_az)
    y_c = np.sin(alt)

    theta = np.arccos(np.clip(z_c, -1.0, 1.0))
    phi = np.arctan2(y_c, x_c)
    r_px = r_lens * (theta / math.radians(half_fov_deg))

    u = cx + r_px * np.cos(phi)
    v = cy - r_px * np.sin(phi)

    h, w, _ = img_rgb.shape
    u0 = np.floor(u).astype(np.int32)
    v0 = np.floor(v).astype(np.int32)
    du = (u - u0)[..., None]
    dv = (v - v0)[..., None]

    u0c = np.clip(u0, 0, w - 1)
    u1c = np.clip(u0 + 1, 0, w - 1)
    v0c = np.clip(v0, 0, h - 1)
    v1c = np.clip(v0 + 1, 0, h - 1)

    c00 = img_rgb[v0c, u0c].astype(np.float32)
    c10 = img_rgb[v0c, u1c].astype(np.float32)
    c01 = img_rgb[v1c, u0c].astype(np.float32)
    c11 = img_rgb[v1c, u1c].astype(np.float32)

    out = (
        c00 * (1.0 - du) * (1.0 - dv)
        + c10 * du * (1.0 - dv)
        + c01 * (1.0 - du) * dv
        + c11 * du * dv
    )
    valid = (u >= 0) & (u <= w - 1) & (v >= 0) & (v <= h - 1) & (r_px <= r_lens)
    return out, valid


def fill_horizontal_gaps(rgb_arr, valid_mask):
    """Smoothly interpolate any narrow edge gap across valid neighboring columns."""
    h, w, _ = rgb_arr.shape
    out = rgb_arr.copy()
    gap_rows = np.where(~valid_mask.all(axis=1))[0]
    for r in gap_rows:
        row_v = valid_mask[r]
        if row_v.all() or not row_v.any():
            continue
        bad_cols = np.where(~row_v)[0]
        good_cols = np.where(row_v)[0]
        ext_cols = np.concatenate([good_cols - w, good_cols, good_cols + w])
        for c in range(3):
            ext_vals = np.concatenate([out[r, good_cols, c], out[r, good_cols, c], out[r, good_cols, c]])
            out[r, bad_cols, c] = np.interp(bad_cols, ext_cols, ext_vals)
    return out


def trace_horizon_bins(pano_rgb):
    """Auto-trace 72-bin horizon obstruction altitudes [0..75 deg] from 360x90 panorama."""
    h, w, _ = pano_rgb.shape
    rgb = pano_rgb.astype(np.float32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]

    lum = 0.299 * r + 0.587 * g + 0.114 * b
    is_sky = (lum > 118.0) | ((b - r > 5.0) & (lum > 72.0))
    is_solid = ~is_sky

    bins = []
    for idx in range(72):
        az = idx * 5.0
        c_center = int(round((az / 360.0) * w))
        c_half = max(3, int(round((2.5 / 360.0) * w)))
        cols = [(c_center + dc) % w for dc in range(-c_half, c_half + 1)]
        solid_frac = is_solid[:, cols].mean(axis=1)

        row_75 = int(round((1.0 - 75.0 / 90.0) * (h - 1)))
        detected_row = h - 1
        for row in range(row_75, h):
            end_r = min(h, row + 5)
            if solid_frac[row:end_r].mean() >= 0.42:
                detected_row = row
                break
        alt_deg = (1.0 - detected_row / (h - 1)) * 90.0
        bins.append(max(0.0, min(75.0, alt_deg)))

    smoothed = []
    for i in range(72):
        val = 0.2 * bins[(i - 1) % 72] + 0.6 * bins[i] + 0.2 * bins[(i + 1) % 72]
        smoothed.append(int(round(max(0.0, min(75.0, val)))))
    return smoothed


def build_qa_overlay(pano_img, bins, eye_height_in, sun_marker=None):
    """Render annotated QA verification image (cardinal guides, altitude grid, traced mask, Sun)."""
    w, h = pano_img.size
    qa = pano_img.copy()
    draw = ImageDraw.Draw(qa)

    for deg, lbl in [(0, "N 0 deg"), (90, "E 90 deg"), (180, "S 180 deg"), (270, "W 270 deg")]:
        x = int(round((deg / 360.0) * w))
        draw.line([(x, 0), (x, h - 1)], fill=(56, 189, 248), width=2)
        draw.text((x + 6, 8), lbl, fill=(56, 189, 248))

    for alt in [15, 30, 60]:
        y = int(round((1.0 - alt / 90.0) * (h - 1)))
        draw.line([(0, y), (w - 1, y)], fill=(148, 163, 184), width=1)
        draw.text((8, max(2, y - 14)), f"{alt} deg", fill=(226, 232, 240))

    poly = []
    for idx in range(73):
        az = (idx * 5) if idx < 72 else 360
        alt = bins[idx % 72]
        px = int(round((az / 360.0) * (w - 1)))
        py = int(round((1.0 - alt / 90.0) * (h - 1)))
        poly.append((px, py))
    draw.line(poly, fill=(245, 158, 11), width=4)

    draw.text((w - 230, 8), f"Eye height: {eye_height_in:.1f} in ({eye_height_in * INCHES_TO_METERS:.2f} m)", fill=(226, 232, 240))

    if sun_marker is not None:
        sun_az, sun_alt = sun_marker
        sx = int(round((sun_az / 360.0) * w))
        sy = int(round((1.0 - sun_alt / 90.0) * (h - 1)))
        draw.ellipse([(sx - 20, sy - 20), (sx + 20, sy + 20)], outline=(250, 204, 21), width=3)
        draw.line([(sx - 28, sy), (sx + 28, sy)], fill=(250, 204, 21), width=2)
        draw.line([(sx, sy - 28), (sx, sy + 28)], fill=(250, 204, 21), width=2)
        draw.text((sx + 24, max(4, sy - 8)), f"SUN {sun_az:.1f} / {sun_alt:.1f}", fill=(250, 204, 21))

    return qa


def main():
    parser = argparse.ArgumentParser(
        description="Unwrap and solar-calibrate front/back dual-fisheye captures into a 360x90 sky panorama and 72-bin horizon profile.",
    )
    parser.add_argument("--front", required=True, help="Front-yard (South-facing) dual-fisheye JPEG.")
    parser.add_argument("--back", required=True, help="Back-yard (North-facing) dual-fisheye JPEG.")
    parser.add_argument("--front-side", choices=["left", "right"], default="left", help="Active outward-facing circle in --front (default: left).")
    parser.add_argument("--back-side", choices=["left", "right"], default="right", help="Active outward-facing circle in --back (default: right).")
    parser.add_argument("--front-sun-side", choices=["left", "right"], default="left", help="Circle containing the Sun in --front (default: left).")
    parser.add_argument("--back-sun-side", choices=["left", "right"], default="left", help="Circle containing the Sun in --back (default: left).")
    parser.add_argument("--out-dir", default=".", help="Directory to write skyline_360x90.jpg, swm-horizon-profile.json, and swm-horizon-profile.txt.")
    parser.add_argument("--eye-height-in", type=float, default=63.0, help="Camera lens height above ground in inches (default: 63.0).")
    parser.add_argument("--lat", type=float, default=None, help="Shared observer latitude (deg) for solar alignment.")
    parser.add_argument("--lon", type=float, default=None, help="Shared observer longitude (deg) for solar alignment.")
    parser.add_argument("--front-lat", type=float, default=None, help="Override latitude (deg) for --front photo.")
    parser.add_argument("--front-lon", type=float, default=None, help="Override longitude (deg) for --front photo.")
    parser.add_argument("--back-lat", type=float, default=None, help="Override latitude (deg) for --back photo.")
    parser.add_argument("--back-lon", type=float, default=None, help="Override longitude (deg) for --back photo.")
    parser.add_argument("--tz-offset", type=float, default=0.0, help="Camera EXIF clock offset from UTC in hours (e.g., -5 for EST).")
    parser.add_argument("--front-time", default=None, help="Explicit UTC ISO timestamp for --front photo.")
    parser.add_argument("--back-time", default=None, help="Explicit UTC ISO timestamp for --back photo.")
    parser.add_argument("--north-az", type=float, default=None, help="Explicit True-North azimuth (deg) for --back active lens.")
    parser.add_argument("--south-az", type=float, default=None, help="Explicit True-North azimuth (deg) for --front active lens.")
    parser.add_argument("--half-fov", type=float, default=97.5, help="Single circular fisheye half-FOV in degrees (default: 97.5).")
    parser.add_argument("--lens-radius-ratio", type=float, default=0.9796, help="Usable optical radius as fraction of half-circle width/2 (default: 0.9796).")
    parser.add_argument("--width", type=int, default=2400, help="Output panorama width in pixels (default: 2400).")
    parser.add_argument("--height", type=int, default=600, help="Output panorama height in pixels (default: 600).")
    parser.add_argument("--qa-overlay", default=None, help="Optional file path to save visual QA verification overlay JPEG.")
    parser.add_argument("--version", action="version", version=f"{__filename__} {__version__}")

    args = parser.parse_args()
    print(f"=== {__filename__} {__version__} ===")

    back_full = np.asarray(Image.open(args.back), dtype=np.uint8)
    front_full = np.asarray(Image.open(args.front), dtype=np.uint8)

    north_half = extract_fisheye_half(back_full, args.back_side)
    south_half = extract_fisheye_half(front_full, args.front_side)

    nh, nw, _ = north_half.shape
    sh, sw, _ = south_half.shape
    ncx, ncy, nr = (nw - 1) / 2.0, (nh - 1) / 2.0, (min(nw, nh) / 2.0) * args.lens_radius_ratio
    scx, scy, sr = (sw - 1) / 2.0, (sh - 1) / 2.0, (min(sw, sh) / 2.0) * args.lens_radius_ratio

    north_az = args.north_az
    south_az = args.south_az
    sun_marker = None

    b_lat = args.back_lat if args.back_lat is not None else args.lat
    b_lon = args.back_lon if args.back_lon is not None else args.lon
    f_lat = args.front_lat if args.front_lat is not None else args.lat
    f_lon = args.front_lon if args.front_lon is not None else args.lon

    if north_az is None:
        if b_lat is not None and b_lon is not None:
            dt_back = parse_capture_utc(args.back, args.back_time, args.tz_offset)
            sun_az_b, sun_alt_b = compute_solar_position(dt_back, b_lat, b_lon)
            sun_half_b = extract_fisheye_half(back_full, args.back_sun_side)
            bcx, bcy = (sun_half_b.shape[1] - 1) / 2.0, (sun_half_b.shape[0] - 1) / 2.0
            br = (min(sun_half_b.shape[1], sun_half_b.shape[0]) / 2.0) * args.lens_radius_ratio
            daz_b, alt_meas_b = estimate_solar_glare_daz(sun_half_b, bcx, bcy, br, args.half_fov, sun_alt_b)
            sun_lens_az_b = wrap360(sun_az_b - daz_b)
            north_az = wrap360(sun_lens_az_b if args.back_sun_side == args.back_side else sun_lens_az_b + 180.0)
            print(f"[CALIBRATION] Back  ({dt_back.strftime('%Y-%m-%dT%H:%M:%SZ')}): Sun Az={sun_az_b:.2f} deg Alt={sun_alt_b:.2f} deg -> North lens={north_az:.2f} deg (meas alt {alt_meas_b:.1f} deg)")
        else:
            north_az = 0.0

    if south_az is None:
        if f_lat is not None and f_lon is not None:
            dt_front = parse_capture_utc(args.front, args.front_time, args.tz_offset)
            sun_az_f, sun_alt_f = compute_solar_position(dt_front, f_lat, f_lon)
            sun_half_f = extract_fisheye_half(front_full, args.front_sun_side)
            fcx, fcy = (sun_half_f.shape[1] - 1) / 2.0, (sun_half_f.shape[0] - 1) / 2.0
            fr = (min(sun_half_f.shape[1], sun_half_f.shape[0]) / 2.0) * args.lens_radius_ratio
            daz_f, alt_meas_f = estimate_solar_glare_daz(sun_half_f, fcx, fcy, fr, args.half_fov, sun_alt_f)
            sun_lens_az_f = wrap360(sun_az_f - daz_f)
            south_az = wrap360(sun_lens_az_f if args.front_sun_side == args.front_side else sun_lens_az_f + 180.0)
            sun_marker = (sun_az_f, sun_alt_f)
            print(f"[CALIBRATION] Front ({dt_front.strftime('%Y-%m-%dT%H:%M:%SZ')}): Sun Az={sun_az_f:.2f} deg Alt={sun_alt_f:.2f} deg -> South lens={south_az:.2f} deg (meas alt {alt_meas_f:.1f} deg)")
        else:
            south_az = 180.0

    half_sep = wrap360(south_az - north_az) / 2.0
    east_seam_az = wrap360(north_az + half_sep)
    west_seam_az = wrap360(east_seam_az + 180.0)
    print(f"[GEOMETRY] East seam={east_seam_az:.2f} deg | West seam={west_seam_az:.2f} deg | Eye height={args.eye_height_in:.1f} in ({args.eye_height_in * INCHES_TO_METERS:.2f} m)")

    cols = np.arange(args.width, dtype=np.float32)
    rows = np.arange(args.height, dtype=np.float32)
    az_grid = np.broadcast_to((cols / args.width) * 360.0, (args.height, args.width))
    alt_grid = np.broadcast_to(((1.0 - rows / (args.height - 1)) * 90.0)[:, None], (args.height, args.width))

    north_rgb, north_ok = sample_fisheye(north_half, ncx, ncy, nr, args.half_fov, az_grid, alt_grid, north_az)
    south_rgb, south_ok = sample_fisheye(south_half, scx, scy, sr, args.half_fov, az_grid, alt_grid, south_az)

    d_east = wrap180(az_grid - east_seam_az)
    d_west = wrap180(az_grid - west_seam_az)
    in_south = wrap180(az_grid - east_seam_az) >= 0.0
    # South covers from east_seam_az clockwise through south_az to west_seam_az
    d_mid_south = np.abs(wrap180(az_grid - south_az))
    in_south = d_mid_south <= abs(half_sep)
    w_north = np.where(in_south, 0.0, 1.0).astype(np.float32)

    east_band = np.abs(d_east) <= 6.0
    t_east = np.clip((d_east + 6.0) / 12.0, 0.0, 1.0)
    w_north = np.where(east_band, 0.5 * (1.0 + np.cos(math.pi * t_east)), w_north)

    west_band = np.abs(d_west) <= 3.0
    t_west = np.clip((d_west + 3.0) / 6.0, 0.0, 1.0)
    w_north = np.where(west_band, 0.5 * (1.0 - np.cos(math.pi * t_west)), w_north)

    w_n = w_north[..., None]
    both = north_ok & south_ok
    any_ok = north_ok | south_ok
    blended = np.where(
        both[..., None],
        w_n * north_rgb + (1.0 - w_n) * south_rgb,
        np.where(north_ok[..., None], north_rgb, south_rgb),
    )
    blended = fill_horizontal_gaps(blended, any_ok)
    gap_count = int((~any_ok).sum())

    pano_arr = np.clip(np.round(blended), 0, 255).astype(np.uint8)
    pano_img = Image.fromarray(pano_arr, mode="RGB")

    os.makedirs(args.out_dir, exist_ok=True)
    out_pano = os.path.join(args.out_dir, "skyline_360x90.jpg")
    pano_img.save(out_pano, quality=92)

    bins = trace_horizon_bins(pano_arr)
    eye_m = round(args.eye_height_in * INCHES_TO_METERS, 3)

    out_json = os.path.join(args.out_dir, "swm-horizon-profile.json")
    payload = {
        "version": 1,
        "presetId": "custom",
        "eyeHeightInches": round(float(args.eye_height_in), 2),
        "eyeHeightMeters": eye_m,
        "northAxisDeg": round(float(north_az), 2),
        "southAxisDeg": round(float(south_az), 2),
        "generator": f"{__filename__} {__version__}",
        "bins": bins,
    }
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)

    out_txt = os.path.join(args.out_dir, "swm-horizon-profile.txt")
    with open(out_txt, "w", encoding="utf-8") as f:
        f.write("# Space Weather Monitor - Local Horizon Profile (5 deg azimuth steps, True North = 0)\n")
        f.write(f"# Generated by {__filename__} {__version__}\n")
        f.write(f"# Camera lens height: {args.eye_height_in:.1f} in ({eye_m:.2f} m)\n")
        f.write(f"# Optical axes: North={north_az:.2f} deg, South={south_az:.2f} deg\n")
        for idx, alt in enumerate(bins):
            f.write(f"{idx * 5:3d} {alt:2d}\n")

    print(f"[OUTPUT] Saved panorama   : {out_pano} ({args.width}x{args.height}, gap_px={gap_count})")
    print(f"[OUTPUT] Saved profile JSON: {out_json} (min={min(bins)}, mean={sum(bins)/len(bins):.1f}, max={max(bins)} deg)")
    print(f"[OUTPUT] Saved profile TXT : {out_txt}")

    if args.qa_overlay:
        qa_img = build_qa_overlay(pano_img, bins, args.eye_height_in, sun_marker=sun_marker)
        os.makedirs(os.path.dirname(os.path.abspath(args.qa_overlay)), exist_ok=True)
        qa_img.save(args.qa_overlay, quality=90)
        print(f"[OUTPUT] Saved QA overlay  : {args.qa_overlay}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        sys.exit(1)
