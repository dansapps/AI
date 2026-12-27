"""noise.py
@version 3.0.0

Noise for millions of points at once, in plain numpy on all processor cores.
"""
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np

CORES = min(24, os.cpu_count() or 4)
POOL = ThreadPoolExecutor(CORES)
_rng = np.random.default_rng(7)
_perm = _rng.permutation(256).astype(np.int32)
_perm = np.concatenate([_perm, _perm, _perm])
_grad = _rng.normal(size=(256, 3)).astype(np.float32)
_grad /= np.linalg.norm(_grad, axis=1, keepdims=True)
_spot = _rng.random((256, 3)).astype(np.float32)
_value = _rng.random(256).astype(np.float32)


def spread(fn, n, size=65536):
    """Runs fn(slice) over n points in pieces, side by side."""
    parts = [slice(a, min(n, a + size)) for a in range(0, n, size)]
    if len(parts) <= 1:
        return [fn(p) for p in parts]
    return list(POOL.map(fn, parts))


def _chunked(fn):
    def run(P, *args, **kw):
        P = np.asarray(P, np.float32)
        out = spread(lambda s: fn(P[s], *args, **kw), len(P))
        if isinstance(out[0], tuple):
            return tuple(np.concatenate(x) for x in zip(*out))
        return np.concatenate(out)
    return run


@_chunked
def perlin(P):
    """Smooth noise, about -1 to 1."""
    f = np.floor(P)
    i = f.astype(np.int32) & 255
    f = P - f
    u = f * f * f * (f * (f * 6 - 15) + 10)
    total = np.zeros(len(P), np.float32)
    for a in (0, 1):
        wx = u[:, 0] if a else 1 - u[:, 0]
        ha = _perm[i[:, 0] + a]
        for b in (0, 1):
            wy = wx * (u[:, 1] if b else 1 - u[:, 1])
            hb = _perm[ha + i[:, 1] + b]
            for c in (0, 1):
                g = _grad[_perm[hb + i[:, 2] + c]]
                total += wy * (u[:, 2] if c else 1 - u[:, 2]) * (g[:, 0] * (f[:, 0] - a) + g[:, 1] * (f[:, 1] - b) + g[:, 2] * (f[:, 2] - c))
    return total * 1.5


def fbm(P, octaves=4, gain=0.5, lacunarity=2.03):
    """Noise on noise, 0 to 1 with most of it round 0.5."""
    P = np.asarray(P, np.float32)
    total, amp, size, f = np.zeros(len(P), np.float32), 1.0, 0.0, 1.0
    for o in range(octaves):
        total += amp * perlin(P * f + o * 19.37)
        size += amp
        amp *= gain
        f *= lacunarity
    return 0.5 + 0.5 * total / size * 1.25


def ridge(P, octaves=3, gain=0.5):
    """Sharp crests: 1 on a crest, falling away on both sides."""
    P = np.asarray(P, np.float32)
    total, amp, size, f = np.zeros(len(P), np.float32), 1.0, 0.0, 1.0
    for o in range(octaves):
        total += amp * (1 - np.abs(perlin(P * f + o * 31.7)) * 1.6)
        size += amp
        amp *= gain
        f *= 2.07
    return np.clip(total / size, 0, 1)


@_chunked
def cells(P):
    """Cracked plates. Returns the distance to the nearest crack, the distance to
    the middle of the plate, and a number from 0 to 1 that is the same all over one plate."""
    f = np.floor(P)
    i = f.astype(np.int32) & 255
    f = P - f
    n = len(P)
    f1, f2 = np.full(n, 9, np.float32), np.full(n, 9, np.float32)
    who = np.zeros(n, np.int32)
    for a in (-1, 0, 1):
        ha = _perm[(i[:, 0] + a) & 255]
        for b in (-1, 0, 1):
            hb = _perm[ha + ((i[:, 1] + b) & 255)]
            for c in (-1, 0, 1):
                h = _perm[hb + ((i[:, 2] + c) & 255)]
                q = _spot[h]
                d = (q[:, 0] + a - f[:, 0]) ** 2 + (q[:, 1] + b - f[:, 1]) ** 2 + (q[:, 2] + c - f[:, 2]) ** 2
                near = d < f1
                f2 = np.where(near, f1, np.minimum(f2, d))
                who = np.where(near, h, who)
                f1 = np.where(near, d, f1)
    a, b = np.sqrt(f1), np.sqrt(f2)
    return b - a, a, _value[who]


def between(a, b, v):
    """0 at a, 1 at b, smooth in between. Works downwards too."""
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    a, b = np.asarray(a), np.asarray(b)
    if a.ndim > 1 or b.ndim > 1 or (a.ndim == 1 and np.ndim(t) == 1 and len(a) != len(t)):
        t = np.asarray(t)[..., None]
    return a + (b - a) * t


def warp(P, scale, amount, seed=0.0):
    """Moves points about, so straight things look grown."""
    P = np.asarray(P, np.float32)
    return P + amount * np.stack([perlin(P * scale + 17.3 * k + seed) for k in range(3)], 1)
