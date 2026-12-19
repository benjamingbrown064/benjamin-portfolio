#!/usr/bin/env python3
"""Make the v14 site's pictures: WebP files at the widths the pages ask for, in public/v14/img/.

    python3 scripts/v14-images.py <design export folder> [--only <start of a site name> ...]

The design export (Ben's Claude Design zip, unpacked) holds the full-size originals in assets/img/. Each picture listed
in IMAGES is resized with sips (macOS) and saved as WebP with cwebp (brew install webp), once per width, as
public/v14/img/<name>-<width>.webp. A picture is never made wider than its original. The pages refer to these files by
name (see docs/v14.md), so add a picture here first, run this, then use it in a page with srcset.
Logos keep their transparency and are sized by height instead (LOGOS). The work page's app screens keep theirs too
(SCREENS).
Case-study pictures (assets/img/case/<project>/) are listed per project in CASES and saved as
public/v14/img/case/<project>/<name>-<width>.webp. To add a case study, add its project to CASES.
--only makes just the pictures whose site name starts with one of the values given, so the rest are left as they are:

    python3 scripts/v14-images.py <export> --only case/taskbox logo-taskbox-on-dark
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "v14", "img")

# name in the export -> (name on the site, widths to make, quality)
IMAGES = {
    "hero-ben-chair.jpg": ("hero-ben-chair", [800, 1200, 1600], 70),
    "work-wos.jpg": ("work-wos", [600, 1000], 70),
    "work-taskbox.jpg": ("work-taskbox", [600, 1000], 70),
    "work-govscape.jpg": ("work-govscape", [600, 1000], 70),
    "work-wilbolaw.jpg": ("work-wilbolaw", [600, 800], 70),
    "ui-wos-c.jpg": ("ui-wos", [600], 76),
    "ui-taskbox-c.jpg": ("ui-taskbox", [600], 76),
    "ui-gov-c.jpg": ("ui-gov", [600], 76),
    "ui-wl-c.jpg": ("ui-wl", [600], 76),
    "ben-studio.jpg": ("ben-studio", [700, 1100], 70),
    "john.jpg": ("john", [120, 240], 80),
    "ben-team-table.jpg": ("ben-team-table", [700, 1200], 70),
    "ben-airport.jpg": ("ben-airport", [700, 1200], 70),
    "ben-office.jpg": ("ben-office", [700, 1200], 70),
    "ben-studio-wide.jpg": ("ben-studio-wide", [800, 1400], 70),
    "ben-stair.jpg": ("ben-stair", [700, 1200], 70),
    # also the banners of the Ascra and Ghost Mode pages and the "next case study" cards that lead to them
    "ascra.jpg": ("ascra", [600, 1000, 1400], 70),
    "ghost.jpg": ("ghost", [600, 1000, 1200], 70),
    "wos-hero.jpg": ("wos-hero", [800, 1400, 2000], 70),
    "wos-showroom.jpg": ("wos-showroom", [700, 1400], 70),
    "wos-tech.jpg": ("wos-tech", [700, 1400], 70),
}
# name in the export -> (name on the site, height in pixels: twice the 28px the logo is shown at)
LOGOS = {
    "logo-warrantyos.png": ("logo-warrantyos", 56),
    "logo-taskbox.png": ("logo-taskbox", 56),
    "logo-govscape.png": ("logo-govscape", 56),
    "logo-wilbolaw.png": ("logo-wilbolaw", 56),
    "logo-ascra.png": ("logo-ascra", 56),
    "logo-ghostmode.png": ("logo-ghostmode", 56),
    # the official colour lockups, drawn for black (case studies show them 30px high)
    "logo-warrantyos-on-dark.png": ("logo-warrantyos-on-dark", 60),
    "logo-taskbox-on-dark.png": ("logo-taskbox-on-dark", 60),
    "logo-govscape-on-dark.png": ("logo-govscape-on-dark", 60),
    "logo-wilbolaw-on-dark.png": ("logo-wilbolaw-on-dark", 60),
    "logo-ascra-on-dark.png": ("logo-ascra-on-dark", 60),
    "logo-ghostmode-on-dark.png": ("logo-ghostmode-on-dark", 60),
    "logo-thundernote.png": ("logo-thundernote", 60),  # the export has one Thundernote lockup, drawn for black
}

# Client photos sent apart from the export, cut square for the quote cards (shown 44px, so 120 and 240 wide, like John's).
# site name -> (path from the folder that holds the export, (left, top, side) of the square in the original, widths,
# quality). James Briers: inbox/benjamin_site_2026-12-18/james-briers/, 1200x628, face centre-right on black.
PORTRAITS = {
    "james": ("../james-briers/james-briers-original.jpg", (402, 88, 440), [120, 240], 80),
}

# The app screens on the work page's cards (cut-outs, so they keep their transparency). ui-<name>-d is the desktop
# picture, ui-<name>-m the phone's (a different crop). name in the export -> (name on the site, widths)
SCREENS = {
    "ui-wos-d.png": ("ui-wos-d", [490, 980]),
    "ui-taskbox-d.png": ("ui-taskbox-d", [300, 600]),
    "ui-gov-d.png": ("ui-gov-d", [480, 960]),
    "ui-wl-d.png": ("ui-wl-d", [520, 1040]),
    "ui-thundernote-d.png": ("ui-thundernote-d", [310, 620]),
    "ui-wos-m.png": ("ui-wos-m", [500]),
    "ui-taskbox-m.png": ("ui-taskbox-m", [500]),
    "ui-gov-m.png": ("ui-gov-m", [520]),
    "ui-wl-m.png": ("ui-wl-m", [600]),
    "ui-thundernote-m.png": ("ui-thundernote-m", [440]),
}

# Case studies. The widths for each kind of picture (about once and twice the width it is shown at):
HERO = ([800, 1400, 2000], 70)  # the banner, also the "next case study" card of the page before
PHOTO = ([700, 1400], 70)  # the photograph beside 01 The project
WIDE_PHOTO = ([800, 1400, 2000], 70)  # a full-width photograph
WIDE = ([800, 1400, 2000], 78)  # a full-width screen or board
HALF = ([700, 1280], 78)  # half the page: the three moments, the stack diagram
POSTER = ([800, 1400], 70)  # a film's poster frame
# pictures in a sideways strip are 440px high on a desktop; the widths follow each picture's shape
TALL = ([400, 600], 78)
STORY = ([360, 520], 78)
CARD = ([460, 660], 78)
PANEL = ([480, 700], 78)
SQUARE = ([600, 880], 78)
LAND = ([700, 1400], 78)
BOARD = ([800, 1460], 78)  # a full-width board that is nearly square
PHONE_HERO = ([600, 900, 1170], 70)  # a banner drawn upright for phones


def spread(kind, *names):
    return {n: kind for n in names}


# project folder in the export -> {picture name without .jpg: (widths, quality)}
CASES = {
    "taskbox": {
        "v00": HERO, "v02": PHOTO, **spread(HALF, "v03", "v04", "v05", "v11"), "v06": WIDE, "v12": WIDE,
        **spread(TALL, "v07", "v08", "v09", "v10"), "v13": WIDE_PHOTO, "v14": POSTER,
        **spread(STORY, "v16", "v17", "v18"), **spread(SQUARE, "v19", "v20"), **spread(CARD, "v21", "v22", "v23"),
        "v24": LAND,
    },
    "govscape": {
        "v00": HERO, "v02": PHOTO, **spread(HALF, "v03", "v04", "v05", "v17"), "v18": WIDE, "v19": WIDE_PHOTO,
        "v20": WIDE, **spread(CARD, "v21", "v22", "v24"), "v23": LAND, "v25": SQUARE,
    },
    "wilbolaw": {
        "v00": HERO, "v02": PHOTO, **spread(HALF, "v03", "v04", "v05", "v14"), "v06": WIDE, "v15": WIDE,
        "v16": WIDE_PHOTO, "v17": WIDE, **spread(PANEL, "v07", "v08", "v09", "v10", "v11", "v12", "v13"),
        "v18": LAND, **spread(PANEL, "v19", "v20", "v21"),
    },
    "thundernote": {
        "t00": HERO, "t29": PHONE_HERO, "t01": PHOTO, **spread(HALF, "t02", "t03", "t04", "t17"),
        **spread(SQUARE, "t05", "t06", "t07", "t08", "t13", "t14", "t15", "t16", "t22", "t25"),
        **spread(WIDE, "t09", "t20", "t27"), **spread(LAND, "t10", "t11", "t12", "t21", "t23", "t24", "t26"),
        "t18": BOARD, "t19": WIDE_PHOTO,
    },
}


def run(cmd):
    return subprocess.run(cmd, check=True, capture_output=True, text=True)


def width_of(path):
    return int(re.search(r"pixelWidth: (\d+)", run(["sips", "-g", "pixelWidth", path]).stdout).group(1))


def main():
    args = sys.argv[1:]
    only = []
    if "--only" in args:
        at = args.index("--only")
        only = args[at + 1:]
        args = args[:at]
    if len(args) != 1 or (not only and "--only" in sys.argv):
        sys.exit(__doc__)
    src_dir = os.path.join(args[0], "assets", "img")

    def wanted(name):
        return not only or any(name.startswith(o) for o in only)

    images = dict(IMAGES)
    for project, pictures in CASES.items():
        for pic, (widths, q) in pictures.items():
            images[f"case/{project}/{pic}.jpg"] = (f"case/{project}/{pic}", widths, q)
    if not shutil.which("cwebp"):
        sys.exit("cwebp is needed: brew install webp")
    os.makedirs(OUT, exist_ok=True)
    tmp = tempfile.mkdtemp()
    total = 0
    for src_name, (name, widths, q) in images.items():
        if not wanted(name):
            continue
        src = os.path.join(src_dir, src_name)
        full = width_of(src)
        os.makedirs(os.path.dirname(os.path.join(OUT, name)), exist_ok=True)
        for w in sorted({min(w, full) for w in widths}):
            resized = os.path.join(tmp, f"{name.replace('/', '-')}-{w}.png")
            run(["sips", "-s", "format", "png", "--resampleWidth", str(w), src, "--out", resized])
            out = os.path.join(OUT, f"{name}-{w}.webp")
            run(["cwebp", "-quiet", "-q", str(q), "-m", "6", "-sharp_yuv", resized, "-o", out])
            total += os.path.getsize(out)
            print(f"{out[len(ROOT) + 1:]}  {os.path.getsize(out) // 1024} KB")
    for name, (rel, (left, top, side), widths, q) in PORTRAITS.items():
        if not wanted(name):
            continue
        src = os.path.normpath(os.path.join(args[0], rel))
        square = os.path.join(tmp, f"{name}-square.png")
        run(["sips", "-s", "format", "png", "-c", str(side), str(side), "--cropOffset", str(top), str(left), src,
             "--out", square])
        for w in sorted({min(w, side) for w in widths}):
            resized = os.path.join(tmp, f"{name}-{w}.png")
            run(["sips", "--resampleWidth", str(w), square, "--out", resized])
            out = os.path.join(OUT, f"{name}-{w}.webp")
            run(["cwebp", "-quiet", "-q", str(q), "-m", "6", "-sharp_yuv", resized, "-o", out])
            total += os.path.getsize(out)
            print(f"{out[len(ROOT) + 1:]}  {os.path.getsize(out) // 1024} KB")
    for src_name, (name, h) in LOGOS.items():
        if not wanted(name):
            continue
        src = os.path.join(src_dir, src_name)
        resized = os.path.join(tmp, f"{name}.png")
        run(["sips", "--resampleHeight", str(h), src, "--out", resized])
        out = os.path.join(OUT, f"{name}.webp")
        run(["cwebp", "-quiet", "-q", "82", "-alpha_q", "90", resized, "-o", out])
        total += os.path.getsize(out)
        print(f"{out[len(ROOT) + 1:]}  {os.path.getsize(out) // 1024} KB")
    for src_name, (name, widths) in SCREENS.items():
        if not wanted(name):
            continue
        src = os.path.join(src_dir, src_name)
        full = width_of(src)
        for w in sorted({min(w, full) for w in widths}):
            resized = os.path.join(tmp, f"{name}-{w}.png")
            run(["sips", "--resampleWidth", str(w), src, "--out", resized])
            out = os.path.join(OUT, f"{name}-{w}.webp")
            run(["cwebp", "-quiet", "-q", "82", "-alpha_q", "90", "-m", "6", resized, "-o", out])
            total += os.path.getsize(out)
            print(f"{out[len(ROOT) + 1:]}  {os.path.getsize(out) // 1024} KB")
    shutil.rmtree(tmp)
    print(f"total {total // 1024} KB")


if __name__ == "__main__":
    main()
