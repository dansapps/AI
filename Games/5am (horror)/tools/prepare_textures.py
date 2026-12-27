#!/usr/bin/env python3
"""prepare_textures.py
@version 0.4.0

Builds everything in public/textures/. The game never runs this; run it only
when you want to change how the ground, bark, plants or cabin surfaces look.

  npm pack @dgreenheck/ez-tree@1.1.0      (bark and spruce photos, MIT)
  python3 tools/prepare_textures.py <unpacked ez-tree folder> [ground bark spruce fern grass wood logs stone cloth rug]

Name one or more parts to rebuild only those. Everything but the bark, dirt and spruce is drawn here from scratch.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = Path(sys.argv[1]) / "src"
OUT = Path(__file__).resolve().parent.parent / "public" / "textures"
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(5)


# ---------------------------------------------------------------- helpers
def blur(a, radius):
    """Gaussian blur that wraps round the edges, so tiles stay seamless."""
    pad = int(radius * 3) + 1
    p = np.pad(a, pad, mode="wrap").astype(np.float32)
    k = np.exp(-0.5 * (np.arange(-pad, pad + 1) / max(radius, 1e-3)) ** 2)
    k /= k.sum()
    p = np.apply_along_axis(lambda r: np.convolve(r, k, "same"), 1, p)
    p = np.apply_along_axis(lambda r: np.convolve(r, k, "same"), 0, p)
    return p[pad:-pad, pad:-pad]


def tile_noise(size, cells, octaves=4, gain=0.5):
    """Seamless value noise, 0 to 1."""
    out = np.zeros((size, size), np.float32)
    amp, total = 1.0, 0.0
    for o in range(octaves):
        n = cells * 2**o
        g = rng.random((n, n)).astype(np.float32)
        t = np.arange(size) / size * n
        i = np.floor(t).astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        a, b = i % n, (i + 1) % n
        top = g[a][:, a] * (1 - f) + g[a][:, b] * f
        bot = g[b][:, a] * (1 - f) + g[b][:, b] * f
        out += amp * (top * (1 - f)[:, None] + bot * f[:, None])
        total += amp
        amp *= gain
    return out / total


def normal_map(height, strength):
    """Tangent-space normals (OpenGL, green up) from a seamless height field."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(height)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))


def save(img, name, quality=82, **kw):
    path = OUT / f"{name}.webp"
    img.save(path, "WEBP", quality=quality, method=6, **kw)
    print(f"{path.name:28s} {img.size[0]}x{img.size[1]}  {path.stat().st_size / 1024:6.0f} KB")


# ---------------------------------------------------------------- ground
def leaf_patch(kind, length):
    """One fallen leaf: returns (alpha, shade, height), each 0 to 1."""
    s = 4  # draw big, shrink after, for clean edges
    n = int(length * 1.5) * s
    im = Image.new("L", (n, n), 0)
    d = ImageDraw.Draw(im)
    c, half = n / 2, length * s / 2
    pts_l, pts_r = [], []
    wide = {"oak": 0.30, "round": 0.46, "oval": 0.25}[kind] * rng.uniform(0.85, 1.1)
    for i in range(41):
        t = i / 40
        body = math.sin(math.pi * t ** (0.75 if kind == "round" else 0.9))
        w = wide * body
        if kind == "oak":
            w *= 0.74 + 0.30 * math.cos(t * math.pi * 7.0)
        y = c - half + t * 2 * half
        pts_l.append((c - w * 2 * half, y))
        pts_r.append((c + w * 2 * half, y))
    d.polygon(pts_l + pts_r[::-1], fill=255)
    d.line([(c, c + half * 0.9), (c, c + half * 1.35)], fill=255, width=max(1, int(s * 0.8)))
    alpha = np.asarray(im, np.float32) / 255
    yy, xx = np.mgrid[0:n, 0:n]
    across = np.abs(xx - c) / (half * wide * 2 + 1e-3)
    veins = 0.5 + 0.5 * np.cos((yy - np.abs(xx - c) * 0.9) / (half * 0.24) * math.pi)
    shade = 0.80 + 0.13 * veins - 0.30 * np.exp(-((xx - c) / (s * 0.8)) ** 2)
    curl = rng.uniform(-0.6, 1.0)
    height = np.clip(0.35 + curl * 0.45 * across**2 + 0.12 * veins, 0, 1.2)
    angle = rng.uniform(0, 360)
    out = []
    for a in (alpha, shade * alpha, height * alpha):
        r = Image.fromarray(a.astype(np.float32)).rotate(angle, Image.BICUBIC)
        out.append(np.asarray(r.resize((n // s, n // s), Image.BOX), np.float32))
    a = np.clip(out[0], 0, 1)
    safe = np.maximum(a, 1e-3)
    return a, out[1] / safe, out[2] / safe


def stamp(color, height, x, y, a, rgb, h, lift):
    """Lays one patch on the tile, wrapping at the edges and on top of what is there."""
    size = color.shape[0]
    n = a.shape[0]
    ix = (np.arange(n) + x) % size
    iy = (np.arange(n) + y) % size
    g = np.ix_(iy, ix)
    under = height[g]
    base = np.percentile(under[a > 0.3], 60) if (a > 0.3).any() else 0
    aa = a[..., None]
    color[g] = color[g] * (1 - aa) + rgb * aa
    height[g] = under * (1 - a) + (base + h * lift) * a


def scatter_lines(color, height, count, length, width, palette, lift):
    """Needles and twigs: short bent strokes, drawn on small patches."""
    for _ in range(count):
        ln = rng.uniform(*length)
        s = 3
        n = int(ln * 1.3) + 4
        im = Image.new("L", (n * s, n * s), 0)
        d = ImageDraw.Draw(im)
        ang = rng.uniform(0, math.pi)
        bend = rng.uniform(-0.18, 0.18)
        pts = []
        for i in range(7):
            t = i / 6 - 0.5
            px = math.cos(ang) * t * ln - math.sin(ang) * bend * ln * (0.25 - t * t)
            py = math.sin(ang) * t * ln + math.cos(ang) * bend * ln * (0.25 - t * t)
            pts.append(((n / 2 + px) * s, (n / 2 + py) * s))
        d.line(pts, fill=255, width=max(1, int(rng.uniform(*width) * s)), joint="curve")
        a = np.asarray(im.resize((n, n), Image.BOX), np.float32) / 255
        rgb = palette[rng.integers(len(palette))] * rng.uniform(0.65, 1.15)
        stamp(color, height, rng.integers(color.shape[0]), rng.integers(color.shape[0]),
              a, np.broadcast_to(rgb, (n, n, 3)), np.ones((n, n), np.float32), lift)


def finish_ground(color, height, name, strength, quality):
    cavity = height - blur(height, 7)
    cavity = cavity / (np.abs(cavity).max() + 1e-6)
    shade = np.clip(1.0 + cavity * 1.5, 0.35, 1.25)
    rgb = np.clip(color * shade[..., None], 0, 1)
    size = color.shape[0] // 2
    img = Image.fromarray((rgb * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    save(img, name, quality)
    h = np.asarray(Image.fromarray(height.astype(np.float32)).resize((size, size), Image.BOX))
    save(normal_map(h, strength), f"{name}-normal", quality - 6)


def rgb(hexes):
    return [np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255 for h in hexes]


def ground():
    size = 2048  # one tile covers 2.4 m
    dirt = Image.open(SRC / "app/public/dirt_color.jpg").convert("RGB").resize((size, size), Image.BICUBIC)
    dirt = np.asarray(dirt, np.float32) / 255
    lum = dirt.mean(2)
    needles = rgb(["6b4a2c", "7d5836", "5a3d25", "8a6a43", "4a3524", "93764c"])
    twigs = rgb(["4a3b2e", "5d4c3c", "3a2f26", "6d5c4a"])
    leaves = rgb(["6e4a26", "7a5a30", "5b3b22", "846a3c", "4d3522", "8c6334", "5f4a35"])

    # Forest floor: needles, leaves and twigs, with moss in the damp patches.
    color = dirt * np.array([0.72, 0.68, 0.62], np.float32)
    height = lum * 0.35 + tile_noise(size, 6) * 0.9
    scatter_lines(color, height, 9000, (34, 66), (1.4, 2.4), needles, 0.10)
    for _ in range(620):
        kind = rng.choice(["oak", "round", "oval", "oval"])
        ln = {"oak": rng.uniform(66, 104), "round": rng.uniform(38, 58), "oval": rng.uniform(40, 66)}[kind]
        a, shade, h = leaf_patch(kind, ln)
        tone = leaves[rng.integers(len(leaves))] * rng.uniform(0.6, 1.15)
        stamp(color, height, rng.integers(size), rng.integers(size), a, tone * shade[..., None], h, 0.42)
    scatter_lines(color, height, 9000, (34, 66), (1.4, 2.2), needles, 0.10)
    scatter_lines(color, height, 130, (90, 330), (4, 9), twigs, 0.55)
    moss = np.clip((tile_noise(size, 5, 5, 0.6) - 0.55) * 5, 0, 1) * np.clip(1.2 - blur(height, 3) * 0.5, 0.2, 1)
    fuzz = tile_noise(size, 256, 2)
    green = np.array([0.185, 0.195, 0.09], np.float32) * (0.55 + 0.9 * fuzz)[..., None]
    color = color * (1 - 0.6 * moss[..., None]) + green * 0.6 * moss[..., None]
    height = height + moss * (0.25 + fuzz * 0.25)
    finish_ground(color, height, "ground-litter", 2.6, 80)

    # Trail: packed dirt, a few needles and stones trodden into it.
    color = dirt * np.array([0.95, 0.90, 0.84], np.float32)
    height = lum * 0.5 + tile_noise(size, 9) * 0.6
    for _ in range(420):
        r = rng.uniform(5, 19)
        n = int(r * 3)
        yy, xx = np.mgrid[0:n, 0:n] - n / 2
        th = np.arctan2(yy, xx)
        rad = r * (1 + 0.16 * np.cos(2 * th + rng.uniform(0, 6)) + 0.08 * np.cos(5 * th + rng.uniform(0, 6)))
        dist = np.sqrt(xx**2 + yy**2) / rad
        a = np.clip((1 - dist) * r * 0.6, 0, 1).astype(np.float32)
        dome = np.sqrt(np.clip(1 - dist**2, 0, 1)).astype(np.float32)
        grey = np.array([0.33, 0.30, 0.27], np.float32) * rng.uniform(0.6, 1.3)
        stamp(color, height, rng.integers(size), rng.integers(size), a, grey * (0.7 + 0.3 * dome)[..., None], dome, 0.02 * r)
    scatter_lines(color, height, 3400, (30, 62), (1.4, 2.2), needles, 0.07)
    for _ in range(70):
        a, shade, h = leaf_patch(rng.choice(["round", "oval"]), rng.uniform(36, 58))
        tone = leaves[rng.integers(len(leaves))] * rng.uniform(0.5, 0.9)
        stamp(color, height, rng.integers(size), rng.integers(size), a, tone * shade[..., None], h, 0.2)
    finish_ground(color, height, "ground-trail", 2.4, 78)


# ---------------------------------------------------------------- bark
def bark():
    for name, src, tone, sat in [("bark-pine", "pine", (0.86, 0.86, 0.88), 0.62), ("bark-old", "oak", (0.84, 0.82, 0.80), 0.66)]:
        c = Image.open(SRC / f"lib/assets/bark/{src}_color_1k.jpg").convert("RGB")
        ao = Image.open(SRC / f"lib/assets/bark/{src}_ao_1k.jpg").convert("L")
        a = np.asarray(c, np.float32) / 255
        grey = a.mean(2, keepdims=True)
        a = grey + (a - grey) * sat
        a *= np.array(tone, np.float32) * (0.35 + 0.65 * (np.asarray(ao, np.float32) / 255))[..., None]
        save(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)), name, 80)
        n = Image.open(SRC / f"lib/assets/bark/{src}_normal_1k.jpg").convert("RGB")
        save(n, f"{name}-normal", 80)


# ---------------------------------------------------------------- cut-outs
def bleed(rgba, rounds=24):
    """Spreads colour into the clear pixels, so no pale fringe shows at a distance."""
    c = rgba[..., :3].copy()
    known = rgba[..., 3] > 0.35
    c[~known] = 0
    w = known.astype(np.float32)
    for _ in range(rounds):
        sc = sum(np.roll(c * w[..., None], s, ax) for s, ax in [(1, 0), (-1, 0), (1, 1), (-1, 1)])
        sw = sum(np.roll(w, s, ax) for s, ax in [(1, 0), (-1, 0), (1, 1), (-1, 1)])
        fill = (w == 0) & (sw > 0)
        c[fill] = sc[fill] / sw[fill][:, None]
        w[fill] = 1
    c[w == 0] = c[w > 0].mean(0)
    return np.dstack([c, rgba[..., 3]])


def to_image(arr):
    return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), "RGBA")


def spruce():
    im = Image.open(SRC / "lib/assets/leaves/pine_color.png").convert("RGBA").resize((768, 768), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    grey = a[..., :3].mean(2, keepdims=True)
    a = np.dstack([(grey + (a[..., :3] - grey) * 0.55) * np.array([0.62, 0.74, 0.62], np.float32), a[..., 3]])
    # The photo stands upright with its stem at the bottom: keep that, the branch code expects it.
    save(to_image(bleed(a)), "spruce-sprig", 80, alpha_quality=90, exact=True)


def fern():
    """One frond, stem at the bottom centre, tip at the top."""
    w, h, s = 384, 768, 3
    im = Image.new("RGBA", (w * s, h * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx = w * s / 2

    def spine(t):
        return cx + math.sin(t * 2.2) * 14 * s, h * s * (0.985 - 0.965 * t)

    def tone(base, k):
        return tuple(int(255 * min(1, max(0, v * k))) for v in base) + (255,)

    rows = 34
    for i in range(rows):
        t = 0.13 + 0.86 * i / rows
        x0, y0 = spine(t)
        reach = w * s * 0.47 * math.sin(math.pi * min(1, 0.16 + t * 0.86)) ** 0.75
        for side in (-1, 1):
            dead = rng.random() < 0.12
            base = (0.34, 0.24, 0.13) if dead else (0.21, 0.27, 0.12)
            lift = 0.28 + 0.30 * t + rng.uniform(-0.07, 0.07)
            r = reach * rng.uniform(0.82, 1.05) * (0.6 if dead else 1)
            droop = rng.uniform(0.10, 0.26)
            full = r / (w * s * 0.47)
            lobes = max(5, int(15 * full))
            half = (10.5 * full + 2.2) * s
            k0 = rng.uniform(0.78, 1.12)

            def along(u):
                return x0 + side * r * u, y0 - r * u * lift + r * droop * u * u

            # Solid blade first, then overlapping lobes for the toothed edge.
            blade = []
            for sgn in (-1, 1):
                edge = [(along(u)[0], along(u)[1] + sgn * half * 0.62 * (1 - u) ** 0.8) for u in np.linspace(0, 1, 9)]
                blade += edge if sgn < 0 else edge[::-1]
            d.polygon(blade, fill=tone(base, k0 * 0.82))
            for j in range(lobes):
                u = (j + 0.3) / lobes
                px, py = along(u)
                size = half * (1 - u) ** 0.7 + 1.0 * s
                step = r / lobes
                k = k0 * rng.uniform(0.86, 1.12) * (0.88 + 0.26 * u)
                for updown in (-1, 1):
                    d.polygon([(px - side * step * 0.55, py), (px - side * step * 0.15, py + updown * size * 0.8),
                               (px + side * step * 0.45, py + updown * size), (px + side * step * 0.62, py + updown * size * 0.55),
                               (px + side * step * 0.5, py)],
                              fill=tone(base, k * (1.0 if updown < 0 else 0.78)))
            rib = [along(u) for u in np.linspace(0, 1, 9)]
            d.line(rib, fill=tone((0.27, 0.24, 0.12), 0.9), width=int(1.3 * s))
    pts = [spine(i / 60) for i in range(61)]
    for i in range(60):
        d.line([pts[i], pts[i + 1]], fill=tone((0.30, 0.21, 0.11), 1), width=max(2, int((5.2 - 4.2 * i / 60) * s)))
    im = im.resize((w, h), Image.LANCZOS)
    save(to_image(bleed(np.asarray(im, np.float32) / 255)), "fern-frond", 82, alpha_quality=90, exact=True)


def grass():
    """A tuft of dead grass."""
    w, h, s = 384, 384, 3
    im = Image.new("RGBA", (w * s, h * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    tones = [(0.42, 0.36, 0.22), (0.36, 0.31, 0.19), (0.29, 0.28, 0.15), (0.47, 0.41, 0.27), (0.25, 0.22, 0.13)]
    for i in range(150):
        x = w * s * (0.5 + rng.normal(0, 0.09))
        lean = rng.normal(0, 0.24)
        tall = h * s * rng.uniform(0.38, 0.95) * (1 - abs(lean) * 0.5)
        droop = rng.uniform(0.1, 0.7) * np.sign(lean + 1e-6)
        base = tones[rng.integers(len(tones))]
        k = rng.uniform(0.6, 1.15)
        prev = None
        for j in range(15):
            t = j / 14
            px = x + (lean * t + droop * 0.32 * t**3) * tall
            py = h * s * 0.995 - tall * (t - 0.22 * abs(droop) * t**3)
            if prev:
                shade = k * (0.45 + 0.65 * t)
                d.line([prev, (px, py)], fill=tuple(int(255 * v * shade) for v in base) + (255,), width=max(1, int((3.4 * (1 - t) + 0.9) * s * 0.75)))
            prev = (px, py)
    im = im.resize((w, h), Image.LANCZOS)
    save(to_image(bleed(np.asarray(im, np.float32) / 255)), "grass-dead", 80, alpha_quality=88, exact=True)


# ---------------------------------------------------------------- cabin
def streaks(size, along, across, octaves=3, gain=0.55):
    """Seamless noise stretched along x, for wood fibres."""
    out = np.zeros((size, size), np.float32)
    amp, total = 1.0, 0.0
    for _ in range(octaves):
        g = rng.random((across, along)).astype(np.float32)
        ty, tx = np.arange(size) / size * across, np.arange(size) / size * along
        iy, ix = np.floor(ty).astype(int), np.floor(tx).astype(int)
        fy, fx = ty - iy, tx - ix
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a, b = g[iy % across], g[(iy + 1) % across]
        top = a[:, ix % along] * (1 - fx) + a[:, (ix + 1) % along] * fx
        bot = b[:, ix % along] * (1 - fx) + b[:, (ix + 1) % along] * fx
        out += amp * (top * (1 - fy)[:, None] + bot * fy[:, None])
        total += amp
        amp *= gain
        along, across = along * 2, across * 2
    return out / total


def seamless(a, margin):
    """Fades the last rows into the first ones, so the tile repeats without a line."""
    t = np.linspace(0, 1, margin, dtype=np.float32)
    t = (t * t * (3 - 2 * t))[:, None]
    out = a[:-margin].copy()
    out[:margin] = a[-margin:] * (1 - t) + a[:margin] * t
    return out


def wood_grain(size, rings, knots, wobble):
    """Growth rings of a board sawn from a trunk. Returns ring shade and knot mask, grain along x."""
    margin = size // 8
    tall = size + margin
    y, x = np.mgrid[0:tall, 0:size].astype(np.float32)
    u = x / size * 2 * math.pi
    v = y / size
    # The trunk leans only a little, so the rings run almost straight and close
    # into long narrow arches near the middle.
    middle = 0.52 + 0.014 * np.sin(u + 0.6) + 0.005 * np.sin(2 * u + 2)
    depth = 0.11 + 0.03 * np.sin(u + 2.2) + 0.007 * np.sin(2 * u)
    drift = np.vstack([streaks(size, 2, 7, 2, 0.35)] * 2)[:tall]
    r = np.sqrt((v - middle) ** 2 + depth**2) + (drift - 0.5) * wobble
    mask = np.zeros_like(r)
    for _ in range(knots):
        kx, ky = rng.uniform(0, size), rng.uniform(margin, size)
        ax, ay = rng.uniform(16, 34), rng.uniform(11, 22)
        dx = np.abs(x - kx)
        dx = np.minimum(dx, size - dx)
        d = np.sqrt((dx / ax) ** 2 + ((y - ky) / ay) ** 2)
        r += 0.06 * np.exp(-(d**2) / 9) * np.tanh((y - ky) / ay * 1.4)  # rings flow round a knot
        mask = np.maximum(mask, np.clip(1.25 - d, 0, 1))
    phase = (r * rings) % 1
    late = phase**3 * (1 - np.clip((phase - 0.93) / 0.07, 0, 1))  # slow dark growth, then a sharp edge
    return seamless(late, margin), seamless(mask, margin)


def checks(size, count, length, width):
    """Drying cracks: long thin tapered splits along the grain."""
    s = 2
    im = Image.new("L", (size * s, size * s), 0)
    d = ImageDraw.Draw(im)
    for _ in range(count):
        ln, x0, y0 = rng.uniform(*length) * size * s, rng.uniform(0, size * s), rng.uniform(0, size * s)
        w = rng.uniform(*width) * s
        steps = 26
        ys = y0 + np.cumsum(rng.normal(0, 0.9 * s, steps))
        for i in range(steps - 1):
            t = (i + 0.5) / (steps - 1)
            px = [x0 + ln * i / (steps - 1), x0 + ln * (i + 1) / (steps - 1)]
            for shift in (0, -size * s):
                d.line([(px[0] + shift, ys[i]), (px[1] + shift, ys[i + 1])], fill=255, width=max(1, int(w * math.sin(math.pi * t) ** 0.6)))
    return np.asarray(im.resize((size, size), Image.BOX), np.float32) / 255


def tint(shade, stops):
    """Colours a 0 to 1 picture through a list of (position, hex)."""
    at = [p for p, _ in stops]
    cols = np.array(rgb([c for _, c in stops]))
    return np.dstack([np.interp(shade, at, cols[:, k]) for k in range(3)]).astype(np.float32)


def write_surface(colour, height, name, strength, size, quality=78):
    img = Image.fromarray((np.clip(colour, 0, 1) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    save(img, name, quality)
    h = np.asarray(Image.fromarray(height.astype(np.float32)).resize((size, size), Image.BOX))
    save(normal_map(h, strength), f"{name}-normal", quality - 6)


def wood():
    """Sawn boards: floor, door, furniture, beams. One tile is 1 m, grain along x."""
    size = 1024
    late, knot = wood_grain(size, 34, 6, 0.045)
    fibre = streaks(size, 5, 170)
    pores = np.clip((streaks(size, 26, 300, 2) - 0.66) * 6, 0, 1)
    split = checks(size, 15, (0.08, 0.3), (0.8, 1.7))
    stain = tile_noise(size, 3, 4)
    shade = 0.70 - late * 0.34 + (fibre - 0.5) * 0.42 - pores * 0.12 + (stain - 0.5) * 0.3
    shade = shade * (1 - knot * 0.62) - split * 0.45
    colour = tint(shade, [(0.05, "1d120a"), (0.35, "553a22"), (0.62, "85603b"), (0.95, "b38b5d")])
    height = fibre * 0.5 - late * 0.35 - split * 2.2 - pores * 0.25 + knot * 0.3
    write_surface(colour, height, "wood", 2.4, size)


def logs():
    """A peeled, dried trunk: cabin walls. One tile is 1.5 m along x and once round the log."""
    size = 1024
    late, knot = wood_grain(size, 15, 9, 0.05)
    fibre = streaks(size, 7, 120)
    deep = checks(size, 34, (0.12, 0.55), (1.2, 4.6))
    fine = checks(size, 90, (0.04, 0.18), (0.6, 1.3))
    axe = tile_noise(size, 11, 2)
    grime = tile_noise(size, 4, 5, 0.6)
    shade = 0.62 - late * 0.12 + (fibre - 0.5) * 0.4 + (axe - 0.5) * 0.16 + (grime - 0.5) * 0.42
    shade = shade * (1 - knot * 0.55) - deep * 0.5 - fine * 0.25
    colour = tint(shade, [(0.02, "120c07"), (0.3, "46331f"), (0.6, "7a5d3f"), (0.95, "a88a66")])
    height = fibre * 0.4 + axe * 2.4 - deep * 3.2 - fine * 0.9 + knot * 0.8
    write_surface(colour, height, "logs", 2.6, size)


def stone():
    """Fieldstones in mortar: fireplace and chimney. One tile is 1.4 m."""
    size, count = 1024, 58
    pts = rng.random((count, 2))
    for _ in range(3):  # push the stones apart so sizes stay believable
        d = pts[:, None] - pts[None]
        d -= np.round(d)
        dist = np.linalg.norm(d * [1, 1.55], axis=2) + np.eye(count)
        pts = (pts + (d / dist[..., None] * np.clip(0.13 - dist, 0, None)[..., None]).sum(1) * 0.5) % 1
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    warp = (tile_noise(size, 14, 3) - 0.5) * 0.05, (tile_noise(size, 14, 3) - 0.5) * 0.05
    near = np.full((size, size), 9.0, np.float32)
    second = near.copy()
    who = np.zeros((size, size), int)
    for i, (px, py) in enumerate(pts):
        dx = x + warp[0] - px
        dy = y + warp[1] - py
        d = np.hypot(dx - np.round(dx), (dy - np.round(dy)) * 1.55)
        closer = d < near
        second = np.where(closer, near, np.minimum(second, d))
        who = np.where(closer, i, who)
        near = np.where(closer, d, near)
    edge = second - near
    rock = np.clip((edge - 0.012) / 0.03, 0, 1)
    rock = rock * rock * (3 - 2 * rock)
    rough = tile_noise(size, 24, 5, 0.62)
    speck = tile_noise(size, 200, 2)
    tones = np.array(rgb(["6d6a64", "7c766b", "5b5a58", "847a69", "665f57", "72706e"]))
    pick, bright = rng.integers(len(tones), size=count), rng.uniform(0.72, 1.12, count)
    stones = tones[pick[who]] * bright[who][..., None] * (0.62 + 0.62 * rough + 0.22 * (speck - 0.5))[..., None]
    mortar = np.array(rgb(["8b8274"]))[0] * (0.62 + 0.45 * tile_noise(size, 60, 3))[..., None]
    colour = mortar * (1 - rock[..., None]) + stones * rock[..., None]
    colour *= (0.72 + 0.28 * np.clip(edge / 0.05, 0, 1))[..., None]
    tilt = rng.uniform(-1, 1, (count, 2))
    height = rock * (1.5 + 0.9 * rough + np.clip(edge, 0, 0.09) * 9) + speck * 0.10
    write_surface(colour, height, "stone", 3.2, size)


def cloth():
    """Woven wool in a big check: blankets, couch and curtains. One tile is 0.6 m."""
    size = 768
    y, x = np.mgrid[0:size, 0:size]
    a, b = (x // (size // 6)) % 2, (y // (size // 6)) % 2
    dark, red = np.array(rgb(["171313", "6e1a17"]))
    twill = ((x + y) // 3) % 2  # the diagonal of the weave decides which thread is on top
    thread = np.where(twill[..., None] == 1, np.where(a[..., None] == 1, dark, red), np.where(b[..., None] == 1, dark, red))
    fuzz = tile_noise(size, 128, 3)
    worn = tile_noise(size, 4, 4)
    colour = thread * (0.7 + 0.5 * fuzz + 0.35 * (worn - 0.5))[..., None]
    colour = np.dstack([blur(colour[..., k], 0.8) for k in range(3)])
    height = blur((((x + y) % 6) / 6).astype(np.float32), 0.7) + fuzz * 0.9
    write_surface(colour, height, "cloth", 1.6, size, 74)


def rug():
    """One whole woven rug, 1.55 x 2.1 m: stripes, stepped diamonds and wear."""
    w, h = 760, 1024
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    knot = 8  # threads step in blocks, as on a loom
    kx, ky = np.floor(x / knot) * knot, np.floor(y / knot) * knot
    cream, red, blue, black = rgb(["a08f72", "6a1d16", "27343f", "1a1512"])
    cx = np.abs(kx - w / 2 + knot / 2)
    period = h / 3.5
    cy = np.abs(((ky + period / 2) % period) - period / 2)
    diamond = cx / (w * 0.30) + cy / (period * 0.46)
    pick = np.zeros((h, w), int) + 1
    pick[diamond < 1.0] = 3
    pick[diamond < 0.86] = 0
    pick[diamond < 0.62] = 1
    pick[diamond < 0.40] = 2
    pick[diamond < 0.18] = 0
    edge = np.minimum(np.minimum(kx, w - knot - kx), np.minimum(ky, h - knot - ky) * 0.8)
    for lo, hi, c in [(0, 24, 3), (24, 48, 1), (48, 64, 0), (64, 96, 2), (96, 112, 0)]:
        pick[(edge >= lo) & (edge < hi)] = c
    zig = (np.floor(kx / 32) + np.floor(ky / 32)) % 2 == 0
    pick[(edge >= 64) & (edge < 96) & zig] = 3
    colour = np.array([cream, red, blue, black])[pick]
    thread = 0.82 + 0.18 * np.sin(y / 4 * 2 * math.pi) * np.sin(x / 8 * math.pi)
    size = 1024
    fuzz = tile_noise(size, 170, 2)[:h, :w]
    worn = np.clip((tile_noise(size, 3, 4)[:h, :w] - 0.42) * 2.4, 0, 1)
    dust = np.array(rgb(["5d5245"]))[0]
    colour = colour * (thread * (0.72 + 0.5 * fuzz))[..., None]
    colour = colour * (1 - 0.42 * worn[..., None]) + dust * (0.7 + 0.5 * fuzz[..., None]) * 0.42 * worn[..., None]
    save(Image.fromarray((np.clip(colour, 0, 1) * 255).astype(np.uint8)), "rug", 76)


PARTS = {"ground": ground, "bark": bark, "spruce": spruce, "fern": fern, "grass": grass,
         "wood": wood, "logs": logs, "stone": stone, "cloth": cloth, "rug": rug}
for part in sys.argv[2:] or PARTS:
    rng = np.random.default_rng(5)
    PARTS[part]()
