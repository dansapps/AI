"""melt.py
@version 4.0.0

How the man comes apart. `sag` moves any point of his head or hands to where it hangs
in the end; the game does the same to its model, bit by bit. `skin` adds what only the
sculpt has: runs of wax, holes, and what is under them. Everything is measured from the
point between his eyes.
"""
import numpy as np

import paint
from human import EYES
from noise import between, fbm, mix, perlin, ridge
from skeleton import ARM, B, HIKER, HIKER_END, V

blob = lambda q, at, size: np.exp(-(((q - np.asarray(at)) / np.asarray(size)) ** 2).sum(1))


def flow(q):
    """Where it runs: 0 to 1, in columns round the head. His left side is worse."""
    a = np.arctan2(q[:, 0], -(q[:, 2] - 0.09))
    columns = fbm(np.stack([a * 5.0, q[:, 1] * 3.0, np.full(len(q), 3.0)], 1), 2)
    return between(0.30, 0.72, columns), 1 + 0.55 * np.tanh(-q[:, 0] / 0.022)


def sag(p):
    """Points of the head and neck, as they hang in the end."""
    q = p - EYES
    x, y, z = q.T
    run, side = flow(q)
    front = between(0.10, 0.01, z)
    low = between(0.015, -0.055, y) * between(-0.190, -0.110, y)
    amount = low * (0.010 + 0.026 * run * front) * side
    amount += between(0.075, 0.03, y) * between(-0.01, 0.03, y) * 0.007 * side * front  # the brow comes down over the eyes
    d = np.zeros_like(q)
    d[:, 1] -= amount
    # What has run down hangs off the jaw.
    away = np.stack([x, 0 * x, z - 0.055], 1)
    away /= np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-6)
    d += away * (0.42 * amount * between(-0.03, -0.10, y))[:, None]
    d += V(0, -0.013, 0.004) * blob(q, (0.001, -0.047, -0.030), (0.016, 0.018, 0.022))[:, None]  # nose
    d += V(-0.006, -0.024, 0.0) * blob(q, (-0.027, -0.078, -0.008), (0.020, 0.018, 0.030))[:, None]  # mouth, his left corner
    d += V(0.002, -0.006, 0.0) * blob(q, (0.026, -0.078, -0.008), (0.016, 0.014, 0.030))[:, None]
    d += V(0, -0.012, -0.002) * blob(q, (0.0, -0.105, -0.004), (0.026, 0.022, 0.030))[:, None]  # chin
    d += V(-0.001, -0.013, -0.001) * blob(q, (-0.032, -0.013, -0.008), (0.017, 0.0085, 0.022))[:, None]  # his left lower lid
    d += V(0, -0.0050, -0.0006) * blob(q, (0.032, 0.010, -0.008), (0.018, 0.0060, 0.022))[:, None]  # his right upper lid
    for s in (-1, 1):
        d += V(0.004 * s, -0.022 if s < 0 else -0.012, 0.004) * blob(q, (0.080 * s, -0.010, 0.095), (0.022, 0.040, 0.032))[:, None]  # ears
    return p + d


def sag_hand(p, x):
    """Fingers that have grown long and thin at the joints, with the skin run down to the tips. x: 1 right, -1 left."""
    W = HIKER[B["hand_r" if x > 0 else "hand_l"]]
    D = ARM * V(x, 1, 1)
    t = (p - W) @ D
    far = between(0.05, 0.19, t)
    run = between(0.35, 0.7, fbm(np.stack([p[:, 2] * 60, t * 6, np.full(len(p), 5.0 + x)], 1), 2))
    return p + D * (far * 0.034 + far * run * 0.012)[:, None] + V(0, -0.006, 0) * (between(0.0, 0.08, t) * run)[:, None]


def eyes(p, at, s):
    """The eyes stay round. The left one has sunk and looks somewhere else."""
    if s > 0:
        return p + V(0, -0.0015, 0.0010)
    c, k = np.cos(0.30), np.sin(0.30)
    q = p - at
    return at + V(-0.001, -0.0055, 0.0005) + np.stack([q[:, 0], c * q[:, 1] - k * q[:, 2], k * q[:, 1] + c * q[:, 2]], 1)


def skin(p, n, col, q, where=1.0):
    """Relief, colour and wetness of what has melted. p and n as they hang; q: the same
    points before, measured from between the eyes (or from the wrist)."""
    a = np.arctan2(q[:, 0], -(q[:, 2] - 0.09))
    w = perlin(q * 22) * 0.35
    strand = ridge(np.stack([a * 9 + w, q[:, 1] * 6, q[:, 2] * 3], 1), 2)
    fine = ridge(np.stack([a * 24 + w * 2, q[:, 1] * 11, q[:, 2] * 5], 1), 2)
    holes = between(0.585, 0.665, fbm(q * V(30, 17, 30) + 41, 3)) * where
    out = (strand - 0.5) * 0.0060 + (fine - 0.5) * 0.0020 + (fbm(q * 160, 2) - 0.5) * 0.0006
    out = out * where - holes * 0.0042 + between(0.0, 0.5, holes) * between(1.0, 0.5, holes) * 0.0022 * where
    wax = paint.ramp(np.clip(strand * 0.7 + fbm(q * 40, 2) * 0.3, 0, 1), (0.15, "#6b4a3f"), (0.45, "#a98674"), (0.8, "#cdb39c"))
    new = mix(col, wax, 0.62)
    new = mix(new, paint.hexc("#7d2a24"), between(0.50, 0.25, strand) * 0.55)  # between the runs it is raw
    new = mix(new, paint.hexc("#4a4f3c"), between(0.52, 0.72, fbm(q * 18 + 9, 3)) * 0.35)  # bruised, going green
    flesh = paint.ramp(fbm(q * 210, 2), (0.2, "#2a0705"), (0.6, "#6e1a14"), (0.9, "#a3473a"))
    new = mix(new, flesh, holes)
    rough = 0.24 + 0.16 * fbm(q * 60, 2) - 0.10 * holes
    k = np.broadcast_to(where, len(q)).astype(float)
    return p + n * out[:, None], mix(col, new, k), 0.45 + (rough - 0.45) * k


def drips():
    """Strings of it: from the jaw, the nose, an eyelid and the fingertips. Each is a line
    of points as it hangs, its thickness, the bone, and where it hides before."""
    rng = np.random.default_rng(31)
    out = []
    for x, y, z, long, r in [(-0.050, -0.090, 0.030, 0.052, 0.0032), (-0.041, -0.104, 0.012, 0.075, 0.0040), (-0.026, -0.121, -0.004, 0.058, 0.0036), (-0.010, -0.131, -0.012, 0.040, 0.0030), (0.008, -0.130, -0.012, 0.066, 0.0034),
                             (0.026, -0.118, -0.002, 0.034, 0.0030), (0.044, -0.100, 0.016, 0.046, 0.0030), (0.002, -0.066, -0.038, 0.020, 0.0021), (-0.034, -0.029, -0.014, 0.030, 0.0019), (-0.030, -0.106, -0.010, 0.030, 0.0026)]:
        root = EYES + V(x, y, z)
        out.append((root, V(0, -1, 0), long, r, "lips" if y < -0.09 else "head"))
    for s, x in (("_r", 1), ("_l", -1)):
        D = ARM * V(x, 1, 1)
        for name, long in (("finger0", 0.030), ("finger1", 0.046), ("finger2", 0.024), ("thumb", 0.020)):
            tip = HIKER_END[B[f"{name}b{s}"]]
            out.append((tip + D * 0.004, D, long * rng.uniform(0.8, 1.2), 0.0030, f"{name}b{s}"))
    lines = []
    for root, way, long, r, bone in out:
        t = np.linspace(0, 1, 7)
        side = np.cross(way, V(0, 0, 1)); side /= np.linalg.norm(side)
        p = root + way * (long * t)[:, None] + side * (0.0025 * np.sin(t * rng.uniform(2, 5) + rng.uniform(0, 6)))[:, None]
        thick = r * (1.25 - 0.95 * t + 0.75 * np.exp(-((t - 0.90) / 0.10) ** 2))  # a drop at the end
        lines.append((p, thick, bone, root - way * 0.012))
    return lines
