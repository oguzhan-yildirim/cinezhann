#!/usr/bin/env python3
"""Draws stand-in layers shaped like Nano Banana 3's decomposition output (full-canvas RGBA PNGs, background
first), so the pipeline can be tried without an API key:  python3 make_layers.py <project>/layers"""
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

W, H = 1920, 1080
out = Path(sys.argv[1] if len(sys.argv) > 1 else "layers")


def grad(top, bottom):
    im = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):
        k = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(round(top[i] + (bottom[i] - top[i]) * k) for i in range(3)))
    return im


def ridge(seed, base, amp, rough):
    r = random.Random(seed)
    ph = [r.random() * 6.28 for _ in range(4)]
    return [base + amp * sum(math.sin(x / W * 6.28 * f + ph[i]) / (i + 1) ** rough for i, f in enumerate((1, 2.3, 5.1, 11.7)))
            for x in range(W + 1)]


def mountain_layer(seed, base, amp, color, haze=None):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ys = ridge(seed, base, amp, 1.2)
    ImageDraw.Draw(im).polygon([(0, H)] + [(x, ys[x]) for x in range(0, W + 1, 4)] + [(W, H)], fill=color)
    return im


def scene(name, sky_top, sky_bottom, sun, layers_spec, extra=None):
    d = out / name
    d.mkdir(parents=True, exist_ok=True)
    sky = grad(sky_top, sky_bottom).convert("RGBA")
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for r in range(260, 0, -4):
        a = int(110 * (1 - r / 260) ** 2)
        gd.ellipse([sun[0] - r, sun[1] - r, sun[0] + r, sun[1] + r], fill=(255, 236, 190, a))
    gd.ellipse([sun[0] - 70, sun[1] - 70, sun[0] + 70, sun[1] + 70], fill=(255, 246, 220, 255))
    sky = Image.alpha_composite(sky, glow.filter(ImageFilter.GaussianBlur(6)))
    # background plate: sky + far range (as the model returns it: opaque, filled behind every object)
    far = mountain_layer(layers_spec[0][0], *layers_spec[0][1:])
    Image.alpha_composite(sky, far).convert("RGB").save(d / "layer_00.png")
    for i, spec in enumerate(layers_spec[1:], 1):
        mountain_layer(spec[0], *spec[1:]).save(d / f"layer_{i:02d}.png")
    if extra:
        extra(d, len(layers_spec))


def tree(d, n):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    x0, y0 = 1460, 1080
    g.rectangle([x0 - 16, y0 - 360, x0 + 16, y0], fill=(28, 22, 30, 255))
    for k in range(7):
        w = 260 - k * 32
        y = y0 - 300 - k * 70
        g.polygon([(x0 - w, y + 60), (x0, y - 120), (x0 + w, y + 60)], fill=(22, 34, 38, 255))
    im.save(d / f"layer_{n:02d}.png")
    # a bird, a small object high in the frame
    b = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(b)
    for cx, cy, s in ((620, 300, 1.0), (700, 340, 0.7), (560, 360, 0.6)):
        bd.line([(cx - 30 * s, cy - 8 * s), (cx, cy + 6 * s), (cx + 30 * s, cy - 8 * s)], fill=(30, 24, 40, 255), width=max(2, int(6 * s)))
    b.save(d / f"layer_{n + 1:02d}.png")


scene("s1", (36, 44, 92), (246, 160, 118), (960, 560), [
    (3, 640, 70, (112, 98, 150, 255)),
    (7, 760, 60, (74, 62, 112, 255)),
    (11, 880, 50, (44, 38, 76, 255)),
], tree)

scene("s2", (10, 16, 40), (60, 70, 130), (1400, 260), [
    (21, 700, 90, (40, 52, 96, 255)),
    (23, 820, 70, (26, 34, 70, 255)),
    (29, 950, 40, (12, 16, 36, 255)),
])
print(f"stand-in layers -> {out}/s1, {out}/s2")
