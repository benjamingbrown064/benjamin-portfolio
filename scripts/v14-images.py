#!/usr/bin/env python3
"""Make the v14 site's pictures: WebP files at the widths the pages ask for, in public/v14/img/.

    python3 scripts/v14-images.py <design export folder>

The design export (Ben's Claude Design zip, unpacked) holds the full-size originals in assets/img/. Each picture listed
in IMAGES is resized with sips (macOS) and saved as WebP with cwebp (brew install webp), once per width, as
public/v14/img/<name>-<width>.webp. A picture is never made wider than its original. The pages refer to these files by
name (see docs/v14.md), so add a picture here first, run this, then use it in a page with srcset.
Logos keep their transparency and are sized by height instead (LOGOS).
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
    "ascra.jpg": ("ascra", [600, 1000], 70),
    "ghost.jpg": ("ghost", [600, 1000], 70),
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
}


def run(cmd):
    return subprocess.run(cmd, check=True, capture_output=True, text=True)


def width_of(path):
    return int(re.search(r"pixelWidth: (\d+)", run(["sips", "-g", "pixelWidth", path]).stdout).group(1))


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src_dir = os.path.join(sys.argv[1], "assets", "img")
    if not shutil.which("cwebp"):
        sys.exit("cwebp is needed: brew install webp")
    os.makedirs(OUT, exist_ok=True)
    tmp = tempfile.mkdtemp()
    total = 0
    for src_name, (name, widths, q) in IMAGES.items():
        src = os.path.join(src_dir, src_name)
        full = width_of(src)
        for w in widths:
            w = min(w, full)
            resized = os.path.join(tmp, f"{name}-{w}.png")
            run(["sips", "-s", "format", "png", "--resampleWidth", str(w), src, "--out", resized])
            out = os.path.join(OUT, f"{name}-{w}.webp")
            run(["cwebp", "-quiet", "-q", str(q), "-m", "6", "-sharp_yuv", resized, "-o", out])
            total += os.path.getsize(out)
            print(f"{out[len(ROOT) + 1:]}  {os.path.getsize(out) // 1024} KB")
    for src_name, (name, h) in LOGOS.items():
        src = os.path.join(src_dir, src_name)
        resized = os.path.join(tmp, f"{name}.png")
        run(["sips", "--resampleHeight", str(h), src, "--out", resized])
        out = os.path.join(OUT, f"{name}.webp")
        run(["cwebp", "-quiet", "-q", "82", "-alpha_q", "90", resized, "-o", out])
        total += os.path.getsize(out)
        print(f"{out[len(ROOT) + 1:]}  {os.path.getsize(out) // 1024} KB")
    shutil.rmtree(tmp)
    print(f"total {total // 1024} KB")


if __name__ == "__main__":
    main()
