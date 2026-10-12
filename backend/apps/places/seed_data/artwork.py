"""Procedural placeholder artwork for SAMPLE places (no external downloads, no licensing issues).

Each image is a soft gradient with blurred light blobs and a simple flat pictogram for the
category. Drawn at 2x and downsampled for anti-aliasing. Deterministic per seed string.
"""

import hashlib
import io
import math
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

# (top-left colour, bottom-right colour) per pictogram family
PALETTES = {
    "burger": [((255, 183, 77), (230, 81, 0)), ((255, 138, 101), (191, 54, 12))],
    "pizza": [((255, 204, 128), (211, 47, 47)), ((255, 171, 145), (183, 28, 28))],
    "bowl": [((255, 224, 178), (141, 110, 99)), ((215, 204, 200), (93, 64, 55))],
    "fish": [((128, 222, 234), (0, 96, 100)), ((129, 212, 250), (1, 87, 155))],
    "cup": [((215, 204, 200), (78, 52, 46)), ((255, 224, 178), (121, 85, 72))],
    "game": [((179, 157, 219), (49, 27, 146)), ((159, 168, 218), (26, 35, 126))],
    "bowling": [((244, 143, 177), (136, 14, 79)), ((206, 147, 216), (74, 20, 140))],
    "key": [((120, 144, 156), (38, 50, 56)), ((144, 164, 174), (55, 71, 79))],
    "waves": [((128, 222, 234), (0, 131, 143)), ((179, 229, 252), (2, 119, 189))],
    "trees": [((197, 225, 165), (27, 94, 32)), ((165, 214, 167), (46, 125, 50))],
    "landmark": [((255, 224, 130), (191, 54, 12)), ((255, 213, 79), (130, 119, 23))],
    "bag": [((248, 187, 208), (173, 20, 87)), ((225, 190, 231), (106, 27, 154))],
    "wheel": [((255, 245, 157), (255, 87, 34)), ((255, 204, 128), (239, 108, 0))],
}

CATEGORY_PICTOGRAM = {
    "fast-food": "burger",
    "traditional": "bowl",
    "iranian-restaurant": "bowl",
    "restaurant": "bowl",
    "seafood-restaurant": "fish",
    "cafe": "cup",
    "breakfast": "cup",
    "dessert": "cup",
    "gamenet": "game",
    "vr": "game",
    "entertainment": "game",
    "bowling-billiard": "bowling",
    "escape-room": "key",
    "amusement-park": "wheel",
    "pool": "waves",
    "nature": "trees",
    "museum": "landmark",
    "shopping": "bag",
    "mall": "bag",
    "clothing": "bag",
    "shoes-bags": "bag",
    "bazaar": "bag",
    "souvenir": "bag",
    "historic-site": "landmark",
    "forest-park": "trees",
    "beach": "waves",
    "cinema": "game",
    "lodging": "landmark",
}

WHITE = (255, 255, 255, 235)
SOFT = (255, 255, 255, 120)


def _rng(seed: str) -> random.Random:
    return random.Random(int(hashlib.sha256(seed.encode()).hexdigest()[:12], 16))


def _gradient(size, c1, c2):
    w, h = size
    base = Image.new("RGB", (w, h), c1)
    top = Image.new("RGB", (w, h), c2)
    vertical = Image.linear_gradient("L").resize((w, h))
    horizontal = Image.linear_gradient("L").rotate(90).resize((w, h))
    # Diagonal (top-left → bottom-right) gradient as the average of both axes.
    mask = ImageChops.add(vertical.point(lambda v: v // 2), horizontal.point(lambda v: v // 2))
    return Image.composite(top, base, mask)


def _blobs(img, rng):
    # Blur is expensive at full size; draw and blur at 1/8 scale, then upscale (it's soft anyway).
    w, h = img.size
    small = (max(w // 8, 1), max(h // 8, 1))
    layer = Image.new("RGBA", small, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    sw, sh = small
    for _ in range(5):
        r = rng.randint(int(sw * 0.12), int(sw * 0.35))
        x, y = rng.randint(-r, sw), rng.randint(-r, sh)
        draw.ellipse((x, y, x + 2 * r, y + 2 * r), fill=(255, 255, 255, rng.randint(25, 60)))
    layer = layer.filter(ImageFilter.GaussianBlur(max(sw // 18, 1))).resize(
        img.size, Image.Resampling.BICUBIC
    )
    img.alpha_composite(layer)


# --- Pictograms (drawn inside a box (cx, cy, s) where s is the half size) --------------------


def _burger(d, cx, cy, s):
    d.rounded_rectangle((cx - s, cy - s * 0.85, cx + s, cy - s * 0.15), radius=s * 0.6, fill=WHITE)
    d.rectangle((cx - s, cy - s * 0.4, cx + s, cy - s * 0.15), fill=WHITE)
    d.rounded_rectangle(
        (cx - s * 1.08, cy - s * 0.05, cx + s * 1.08, cy + s * 0.12), radius=s * 0.1, fill=SOFT
    )
    d.rounded_rectangle((cx - s, cy + s * 0.2, cx + s, cy + s * 0.45), radius=s * 0.12, fill=WHITE)
    d.rounded_rectangle((cx - s, cy + s * 0.55, cx + s, cy + s * 0.9), radius=s * 0.2, fill=WHITE)


def _pizza(d, cx, cy, s):
    d.ellipse((cx - s, cy - s, cx + s, cy + s), fill=WHITE)
    d.ellipse((cx - s * 0.8, cy - s * 0.8, cx + s * 0.8, cy + s * 0.8), fill=SOFT)
    c = (0, 0, 0, 0)
    d.pieslice((cx - s * 1.05, cy - s * 1.05, cx + s * 1.05, cy + s * 1.05), 300, 340, fill=c)
    for ox, oy in ((-0.35, -0.3), (0.3, -0.4), (0.05, 0.1), (-0.3, 0.4), (0.35, 0.35)):
        r = s * 0.13
        d.ellipse((cx + ox * s - r, cy + oy * s - r, cx + ox * s + r, cy + oy * s + r), fill=WHITE)


def _bowl(d, cx, cy, s):
    d.chord((cx - s, cy - s * 0.6, cx + s, cy + s * 0.9), 0, 180, fill=WHITE)
    d.rounded_rectangle(
        (cx - s * 0.4, cy + s * 0.75, cx + s * 0.4, cy + s * 0.95), radius=s * 0.08, fill=WHITE
    )
    for i in (-1, 0, 1):
        x = cx + i * s * 0.35
        d.arc(
            (x - s * 0.15, cy - s * 0.95, x + s * 0.15, cy - s * 0.45),
            90,
            270,
            fill=SOFT,
            width=int(s * 0.07),
        )
        d.arc(
            (x - s * 0.15, cy - s * 0.55, x + s * 0.15, cy - s * 0.05),
            270,
            90,
            fill=SOFT,
            width=int(s * 0.07),
        )


def _fish(d, cx, cy, s):
    d.ellipse((cx - s, cy - s * 0.5, cx + s * 0.55, cy + s * 0.5), fill=WHITE)
    d.polygon([(cx + s * 0.4, cy), (cx + s, cy - s * 0.5), (cx + s, cy + s * 0.5)], fill=WHITE)
    r = s * 0.09
    d.ellipse(
        (cx - s * 0.65 - r, cy - s * 0.12 - r, cx - s * 0.65 + r, cy - s * 0.12 + r),
        fill=(0, 0, 0, 90),
    )


def _cup(d, cx, cy, s):
    d.rounded_rectangle(
        (cx - s * 0.75, cy - s * 0.35, cx + s * 0.45, cy + s * 0.75), radius=s * 0.25, fill=WHITE
    )
    d.arc(
        (cx + s * 0.2, cy - s * 0.15, cx + s * 0.95, cy + s * 0.5),
        270,
        90,
        fill=WHITE,
        width=int(s * 0.14),
    )
    d.rounded_rectangle(
        (cx - s * 0.95, cy + s * 0.82, cx + s * 0.7, cy + s * 0.95), radius=s * 0.06, fill=SOFT
    )
    for i in (-1, 0, 1):
        x = cx - s * 0.15 + i * s * 0.28
        d.arc(
            (x - s * 0.1, cy - s * 0.95, x + s * 0.1, cy - s * 0.6),
            90,
            270,
            fill=SOFT,
            width=int(s * 0.06),
        )


def _game(d, cx, cy, s):
    d.rounded_rectangle((cx - s, cy - s * 0.45, cx + s, cy + s * 0.55), radius=s * 0.45, fill=WHITE)
    c = (0, 0, 0, 70)
    w = s * 0.09
    d.rectangle((cx - s * 0.62 - w * 2.5, cy - w, cx - s * 0.62 + w * 2.5, cy + w), fill=c)
    d.rectangle((cx - s * 0.62 - w, cy - w * 2.5, cx - s * 0.62 + w, cy + w * 2.5), fill=c)
    for ox, oy in ((0.5, -0.12), (0.7, 0.08)):
        r = s * 0.09
        d.ellipse((cx + ox * s - r, cy + oy * s - r, cx + ox * s + r, cy + oy * s + r), fill=c)


def _bowling(d, cx, cy, s):
    d.ellipse((cx - s * 0.95, cy - s * 0.2, cx + s * 0.15, cy + s * 0.9), fill=WHITE)
    for x in (0.45, 0.8):
        px = cx + x * s
        d.ellipse((px - s * 0.14, cy - s * 0.95, px + s * 0.14, cy - s * 0.65), fill=WHITE)
        d.ellipse((px - s * 0.2, cy - s * 0.55, px + s * 0.2, cy + s * 0.9), fill=WHITE)
    c = (0, 0, 0, 70)
    for ox, oy in ((-0.5, 0.15), (-0.3, 0.1), (-0.4, 0.32)):
        r = s * 0.07
        d.ellipse((cx + ox * s - r, cy + oy * s - r, cx + ox * s + r, cy + oy * s + r), fill=c)


def _key(d, cx, cy, s):
    d.ellipse(
        (cx - s, cy - s * 0.5, cx - s * 0.05, cy + s * 0.45), outline=WHITE, width=int(s * 0.2)
    )
    d.rectangle((cx - s * 0.1, cy - s * 0.1, cx + s, cy + s * 0.08), fill=WHITE)
    d.rectangle((cx + s * 0.55, cy, cx + s * 0.7, cy + s * 0.4), fill=WHITE)
    d.rectangle((cx + s * 0.82, cy, cx + s * 0.97, cy + s * 0.3), fill=WHITE)


def _waves(d, cx, cy, s):
    for i, y in enumerate((-0.45, 0.05, 0.55)):
        points = []
        for k in range(41):
            x = cx - s + k * (2 * s / 40)
            points.append((x, cy + y * s + math.sin(k / 40 * math.tau * 1.5 + i) * s * 0.12))
        d.line(points, fill=WHITE if i != 1 else SOFT, width=int(s * 0.14), joint="curve")


def _trees(d, cx, cy, s):
    for ox, scale, fill in ((-0.45, 0.8, SOFT), (0.35, 1.0, WHITE)):
        x, sc = cx + ox * s, s * scale
        d.polygon(
            [(x, cy - sc), (x - sc * 0.55, cy + sc * 0.45), (x + sc * 0.55, cy + sc * 0.45)],
            fill=fill,
        )
        d.rectangle((x - sc * 0.08, cy + sc * 0.45, x + sc * 0.08, cy + sc * 0.8), fill=fill)


def _landmark(d, cx, cy, s):
    d.polygon([(cx - s, cy - s * 0.35), (cx, cy - s), (cx + s, cy - s * 0.35)], fill=WHITE)
    for i in range(4):
        x = cx - s * 0.75 + i * s * 0.5
        d.rectangle((x - s * 0.1, cy - s * 0.25, x + s * 0.1, cy + s * 0.65), fill=WHITE)
    d.rectangle((cx - s, cy + s * 0.72, cx + s, cy + s * 0.92), fill=WHITE)


def _bag(d, cx, cy, s):
    d.rounded_rectangle(
        (cx - s * 0.8, cy - s * 0.4, cx + s * 0.8, cy + s * 0.9), radius=s * 0.15, fill=WHITE
    )
    d.arc(
        (cx - s * 0.45, cy - s * 0.95, cx + s * 0.45, cy + s * 0.05),
        180,
        360,
        fill=WHITE,
        width=int(s * 0.12),
    )


def _wheel(d, cx, cy, s):
    d.ellipse(
        (cx - s * 0.85, cy - s * 0.95, cx + s * 0.85, cy + s * 0.75),
        outline=WHITE,
        width=int(s * 0.1),
    )
    for k in range(8):
        a = k * math.tau / 8
        d.line(
            (cx, cy - s * 0.1, cx + math.cos(a) * s * 0.85, cy - s * 0.1 + math.sin(a) * s * 0.85),
            fill=SOFT,
            width=int(s * 0.05),
        )
    d.polygon([(cx, cy - s * 0.1), (cx - s * 0.5, cy + s), (cx + s * 0.5, cy + s)], fill=WHITE)


DRAWERS = {
    "burger": _burger,
    "pizza": _pizza,
    "bowl": _bowl,
    "fish": _fish,
    "cup": _cup,
    "game": _game,
    "bowling": _bowling,
    "key": _key,
    "waves": _waves,
    "trees": _trees,
    "landmark": _landmark,
    "bag": _bag,
    "wheel": _wheel,
}


def pictogram_for(category_slug: str, tags: list[str] | None = None) -> str:
    if tags and "pizza" in tags and "burger" not in tags:
        return "pizza"
    return CATEGORY_PICTOGRAM.get(category_slug, "landmark")


def render(seed: str, pictogram: str, size=(1600, 1000), icon_scale=0.2, badge=False) -> bytes:
    """Return JPEG bytes. ``badge`` draws a round tile behind the pictogram (logos)."""
    rng = _rng(seed)
    c1, c2 = rng.choice(PALETTES[pictogram])
    w, h = size[0] * 2, size[1] * 2
    img = _gradient((w, h), c1, c2).convert("RGBA")
    _blobs(img, rng)

    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    s = min(w, h) * icon_scale
    cx = w * (0.5 if badge else rng.uniform(0.38, 0.62))
    cy = h * (0.5 if badge else rng.uniform(0.42, 0.55))
    if badge:
        r = s * 1.7
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 255, 255, 45))
    DRAWERS[pictogram](draw, cx, cy, s)
    alpha_small = overlay.split()[-1].resize((w // 4, h // 4), Image.Resampling.BILINEAR)
    shadow = alpha_small.filter(ImageFilter.GaussianBlur(s * 0.03)).resize((w, h))
    shadow_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    shadow_layer.putalpha(shadow.point(lambda a: int(a * 0.25)))
    img.alpha_composite(shadow_layer, (0, int(s * 0.06)))
    img.alpha_composite(overlay)

    out = img.convert("RGB").resize(size, Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    out.save(buffer, format="JPEG", quality=88)
    buffer.seek(0)
    return buffer.getvalue()
