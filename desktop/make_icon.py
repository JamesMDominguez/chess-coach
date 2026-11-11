"""Makes Chess Coach's Mac app icon from app/web/logo.svg (the same drawing the
top bar uses), at every size macOS wants, into an .iconset folder for iconutil.
  python3 make_icon.py OUT.iconset
macOS's sips draws the SVG; this places it on Apple's icon grid (an 824 px tile
on a 1024 px canvas) with a soft shadow underneath.
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = os.path.join(HERE, "..", "app", "web", "logo.svg")
CANVAS, TILE = 2048, 1648                  # 2× Apple's 1024 / 824 grid


def master():
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, "logo.png")
        subprocess.run(["sips", "-s", "format", "png", "-z", str(TILE), str(TILE), LOGO, "--out", png],
                       check=True, stdout=subprocess.DEVNULL)
        tile = Image.open(png).convert("RGBA")
    at = ((CANVAS - TILE) // 2, (CANVAS - TILE) // 2 - 8)
    shadow = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    shadow.paste((0, 0, 0, 90), (at[0], at[1] + 24), tile.getchannel("A"))
    im = shadow.filter(ImageFilter.GaussianBlur(28))
    im.alpha_composite(tile, at)
    return im


def main(out):
    os.makedirs(out, exist_ok=True)
    big = master()
    for base in (16, 32, 128, 256, 512):
        for scale, suffix in ((1, ""), (2, "@2x")):
            n = base * scale
            big.resize((n, n), Image.LANCZOS).save(os.path.join(out, f"icon_{base}x{base}{suffix}.png"))


if __name__ == "__main__":
    main(sys.argv[1])
