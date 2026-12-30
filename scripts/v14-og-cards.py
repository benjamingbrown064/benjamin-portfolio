#!/usr/bin/env python3
"""Share pictures (1200x630) for the v14 case studies: the page's photograph, darkened, with the project's logo on it.
And the site's own share picture (2400x1260): the home banner's photograph with its headline, in the clear version's
type (the site's own Anton and Geist), made from the files in public/ with no export needed.

    python3 scripts/v14-og-cards.py <design export folder> [name ...]
    python3 scripts/v14-og-cards.py --site

Saves public/og/work-<name>-logo.jpg, the same look as the pictures scripts/og-cards.py made from the earlier design,
and with --site public/og/site-make-your-team-superhuman.jpg (SHARE_IMAGE in src/lib/site.ts points at it).
Needs Pillow. Give a file a new name when its picture changes: apps that show link previews keep the old picture for as
long as the address stays the same.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# name -> (photograph, logo drawn for black, where the crop sits top to bottom: 0 top, 1 bottom)
CARDS = {
    "thundernote": ("case/thundernote/t00.jpg", "logo-thundernote.png", 0.4),
    "ascra": ("ascra.jpg", "logo-ascra-on-dark.png", 0.5),
    "ghost-mode": ("ghost.jpg", "logo-ghostmode-on-dark.png", 0.5),
}
W, H = 1200, 630


# the home page's headline, as its banner sets it: the small line, then the giant word with the red stop
SITE = {"photo": "public/v14/img/ben-chair-2048.webp", "small": "MAKE YOUR TEAM", "big": "SUPERHUMAN",
        "foot": "Benjamin Brown\u00ae \u00b7 benjaminbrown.co", "out": "public/og/site-make-your-team-superhuman.jpg"}
RED = (224, 68, 52)


def site_card():
    """The site's share picture: the home photograph darkened towards the left, the headline on it."""
    SW, SH = 2400, 1260
    im = Image.open(os.path.join(ROOT, SITE["photo"])).convert("RGB")
    k = max(SW / im.width, SH / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    left, top = im.width - SW, (im.height - SH) // 2  # Ben sits right of centre: keep the right edge
    im = im.crop((left, top, left + SW, top + SH))
    # as the banner: black rising from the bottom left, the photograph clear at the top right
    shade = Image.new("L", (SW, SH))
    sp = shade.load()
    for y in range(0, SH, 2):
        for x in range(0, SW, 2):
            t = min(1.0, max(0.0, 1 - x / (SW * 0.75)) * 0.55 + (y / SH) ** 1.6 * 0.75)
            v = round(255 * min(0.92, 0.18 + 0.8 * t))
            sp[x, y] = v
            if x + 1 < SW: sp[x + 1, y] = v
            if y + 1 < SH:
                sp[x, y + 1] = v
                if x + 1 < SW: sp[x + 1, y + 1] = v
    im = Image.composite(Image.new("RGB", (SW, SH), "black"), im, shade)
    d = ImageDraw.Draw(im)
    anton = os.path.join(ROOT, "public", "v14", "fonts", "anton-latin-400-normal.woff2")
    geist = os.path.join(ROOT, "public", "v14", "fonts", "Geist-Variable.woff2")
    x0 = 150
    # the giant word, with its stop, fills 60% of the width
    size = 520
    while size > 120:
        big = ImageFont.truetype(anton, size)
        if d.textlength(SITE["big"], font=big) + size * 0.22 <= SW * 0.6:
            break
        size -= 4
    small = ImageFont.truetype(anton, round(size * 0.34))
    bb = d.textbbox((0, 0), SITE["big"], font=big)
    base = SH - 250  # the word's baseline
    y_big = base - bb[3]
    sb = d.textbbox((0, 0), SITE["small"], font=small)
    d.text((x0, y_big + bb[1] - sb[3] - round(size * 0.06)), SITE["small"], font=small, fill=(245, 245, 247))
    d.text((x0, y_big), SITE["big"], font=big, fill=(245, 245, 247))
    # the red stop: a square on the baseline, a little after the word
    w = d.textlength(SITE["big"], font=big)
    sq = round(size * 0.17)
    d.rounded_rectangle([x0 + w + size * 0.05, base - sq, x0 + w + size * 0.05 + sq, base], radius=round(sq * 0.12), fill=RED)
    foot = ImageFont.truetype(geist, 44)
    try:
        foot.set_variation_by_axes([500])
    except Exception:
        pass
    d.text((x0, SH - 150), SITE["foot"], font=foot, fill=(199, 199, 204))
    out = os.path.join(ROOT, SITE["out"])
    im.save(out, quality=86, optimize=True, progressive=True)
    print(SITE["out"], os.path.getsize(out) // 1024, "KB", "headline", size, "px, ends at", round(x0 + w + size * 0.05 + sq), "of", SW)


def main():
    if sys.argv[1:] == ["--site"]:
        site_card()
        return
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = os.path.join(sys.argv[1], "assets", "img")
    for name in sys.argv[2:] or CARDS:
        photo, logo, at = CARDS[name]
        im = Image.open(os.path.join(src, photo)).convert("RGB")
        k = max(W / im.width, H / im.height)
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        left, top = (im.width - W) // 2, round((im.height - H) * at)
        im = im.crop((left, top, left + W, top + H))
        im = Image.blend(im, Image.new("RGB", (W, H), "black"), 0.4)
        lg = Image.open(os.path.join(src, logo)).convert("RGBA")
        k = min(700 / lg.width, 150 / lg.height)
        lg = lg.resize((round(lg.width * k), round(lg.height * k)), Image.LANCZOS)
        im.paste(lg, ((W - lg.width) // 2, (H - lg.height) // 2), lg)
        out = os.path.join(ROOT, "public", "og", f"work-{name}-logo.jpg")
        im.save(out, quality=86, optimize=True, progressive=True)
        print(out[len(ROOT) + 1:], os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    main()
