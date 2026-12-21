#!/usr/bin/env python3
"""Generate the placeholder satellite images used in the public repository.

The public repository ships only the images whose licence allows
redistribution (see CREDITS.md). Every other image is replaced by a
procedural placeholder with the same file name and size (2048 x 2048 WebP),
so the app loads and plays unchanged. The palettes are the ones used by
SatelliteLayer._generateProceduralTexture() in src/visual/SatelliteLayer.js.

Usage (Pillow 10.1 or later):
    python3 scripts/generate-placeholders.py
"""
from pathlib import Path
import random
import zlib

from PIL import Image, ImageDraw, ImageFont

SIZE = 2048
ROOT = Path(__file__).resolve().parent.parent / "public" / "images"

PALETTES = {
    "ice": ["#0d2b45", "#1a4a6e", "#5a8aaa", "#a8c5d6", "#dde8ef"],
    "forests": ["#0a1f0a", "#1a3a1a", "#2d5a2d", "#4a7a3a", "#1a2a10"],
    "oceans": ["#050520", "#0a1a3a", "#0d3b5e", "#1a5070", "#0a2a4e"],
    "cities": ["#0a0a15", "#1a1520", "#2a2030", "#3a2a20", "#d4654a"],
    "atmosphere": ["#0f0f1a", "#1a1a2a", "#2a2535", "#3a3040", "#4a3a50"],
}

PLACEHOLDERS = [
    "ice/ice-01", "ice/ice-03", "ice/ice-04",
    "forests/forests-05",
    "oceans/oceans-01", "oceans/oceans-02", "oceans/oceans-03",
    "cities/cities-01", "cities/cities-02", "cities/cities-03",
    "cities/cities-04", "cities/cities-05",
    "atmosphere/atmosphere-01", "atmosphere/atmosphere-02",
    "atmosphere/atmosphere-03", "atmosphere/atmosphere-04",
]


def hex_rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def gradient_lut(colors):
    """256-step colour ramp through the palette, for a radial gradient."""
    stops = [hex_rgb(c) for c in colors]
    lut = []
    for i in range(256):
        t = i / 255 * (len(stops) - 1)
        k = min(int(t), len(stops) - 2)
        f = t - k
        a, b = stops[k], stops[k + 1]
        lut.append(tuple(round(a[j] + (b[j] - a[j]) * f) for j in range(3)))
    return lut


def make(name):
    category = name.split("/")[0]
    colors = PALETTES[category]
    rng = random.Random(zlib.crc32(name.encode()))

    # Radial gradient, centre slightly off the middle as in SatelliteLayer.
    # The gradient is drawn on a larger canvas and cropped, so the edges stay seamless.
    big = Image.radial_gradient("L").resize((SIZE * 2, SIZE * 2), Image.BICUBIC)
    cx = int(SIZE * rng.uniform(0.42, 0.52))
    cy = int(SIZE * rng.uniform(0.38, 0.50))
    radial = big.crop((SIZE - cx, SIZE - cy, 2 * SIZE - cx, 2 * SIZE - cy))
    lut = gradient_lut(colors)
    img = Image.merge("RGB", [radial.point([lut[i][c] for i in range(256)]) for c in range(3)])

    # Organic detail, overlapping translucent circles.
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for _ in range(200):
        x, y = rng.uniform(0, SIZE), rng.uniform(0, SIZE)
        r = rng.uniform(20, 180)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=hex_rgb(rng.choice(colors)) + (24,))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")

    # Grain.
    noise = Image.effect_noise((SIZE, SIZE), 8).convert("RGB")
    img = Image.blend(img, noise, 0.06)

    # Small label in the lower right corner.
    font = ImageFont.load_default(size=30)
    label = "Placeholder image, see CREDITS.md"
    draw = ImageDraw.Draw(img)
    w = draw.textlength(label, font=font)
    draw.text((SIZE - w - 48, SIZE - 80), label, font=font, fill=(200, 200, 200))

    out = ROOT / f"{name}.webp"
    img.save(out, "WEBP", quality=85, method=6)
    return out


if __name__ == "__main__":
    for item in PLACEHOLDERS:
        print(make(item).relative_to(ROOT.parent.parent))
