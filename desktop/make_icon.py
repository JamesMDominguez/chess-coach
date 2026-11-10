"""Draws Chess Coach's app icon (the pawn on an amber board tile, like
app/web/logo.svg) at every size macOS wants, into an .iconset folder for iconutil.
  python3 make_icon.py OUT.iconset
The shapes are logo.svg's, on its 64-unit grid; change both together.
"""
import os
import sys

from PIL import Image, ImageDraw

TOP = (231, 180, 90)
BOTTOM = (164, 103, 7)
CREAM = (255, 250, 240)
EDGE = (90, 55, 0)


def draw(size):
    s = size * 4                                    # draw big, shrink smooth
    m = s * 0.09                                    # macOS icon margin
    k = (s - 2 * m) / 64                            # logo.svg units to pixels

    def box(x, y, w, h):
        return (m + x * k, m + y * k, m + (x + w) * k, m + (y + h) * k)

    # The tile: an amber gradient, rounded.
    grad = Image.new("RGBA", (s, s))
    gd = ImageDraw.Draw(grad)
    for y in range(s):
        t = y / (s - 1)
        gd.line([(0, y), (s, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(TOP, BOTTOM)) + (255,))
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle(box(0, 0, 64, 64), radius=15 * k, fill=255)
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    im.paste(grad, (0, 0), mask)

    # Faint board squares.
    veil = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    vd = ImageDraw.Draw(veil)
    for x, y in [(8, 8), (32, 8), (20, 20), (44, 20), (8, 32), (32, 32), (20, 44), (44, 44)]:
        vd.rounded_rectangle(box(x, y, 12, 12), radius=2 * k, fill=CREAM + (41,))
    im = Image.alpha_composite(im, veil)

    # The pawn.
    d = ImageDraw.Draw(im)
    w = max(1, round(2 * k))
    d.ellipse(box(25, 12, 14, 14), fill=CREAM, outline=EDGE, width=w)
    body = [(26, 28), (38, 28), (36, 32), (38.2, 35), (39.8, 39), (40.5, 46), (23.5, 46), (24.2, 39), (25.8, 35), (28, 32)]
    d.polygon([(m + x * k, m + y * k) for x, y in body], fill=CREAM, outline=EDGE, width=w)
    d.rounded_rectangle(box(20, 46, 24, 7), radius=2.5 * k, fill=CREAM, outline=EDGE, width=w)
    return im.resize((size, size), Image.LANCZOS)


def main(out):
    os.makedirs(out, exist_ok=True)
    for base in (16, 32, 128, 256, 512):
        draw(base).save(os.path.join(out, f"icon_{base}x{base}.png"))
        draw(base * 2).save(os.path.join(out, f"icon_{base}x{base}@2x.png"))


if __name__ == "__main__":
    main(sys.argv[1])
