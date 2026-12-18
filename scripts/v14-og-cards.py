#!/usr/bin/env python3
"""Share pictures (1200x630) for the v14 case studies: the page's photograph, darkened, with the project's logo on it.

    python3 scripts/v14-og-cards.py <design export folder> [name ...]

Saves public/og/work-<name>-logo.jpg, the same look as the pictures scripts/og-cards.py made from the earlier design.
Needs Pillow. Give a file a new name when its picture changes: apps that show link previews keep the old picture for as
long as the address stays the same.
"""
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# name -> (photograph, logo drawn for black, where the crop sits top to bottom: 0 top, 1 bottom)
CARDS = {
    "thundernote": ("case/thundernote/t00.jpg", "logo-thundernote.png", 0.4),
    "ascra": ("ascra.jpg", "logo-ascra-on-dark.png", 0.5),
    "ghost-mode": ("ghost.jpg", "logo-ghostmode-on-dark.png", 0.5),
}
W, H = 1200, 630


def main():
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
