#!/usr/bin/env python3
"""sculpt_mimic.py
@version 0.11.0

Sculpts the mimic and writes public/models/mimic.bin. The game never runs this;
run it only when you want to change the creature's shape or colours.

  pip install numpy scipy scikit-image numba fast-simplification
  python3 tools/sculpt_mimic.py             (about two minutes)
  python3 tools/sculpt_mimic.py --rough     (quick and coarse, to try a shape)

Both forms are built like clay: rounded lumps that melt into each other, tied to
one shared skeleton. The true form also stores where each of its points sits when
it is folded up as the hiker, so the game can grow one body out of the other.

Units are metres. The creature stands at the origin and faces -z; its right hand
is on +x.
"""
import json
import struct
import sys
from pathlib import Path

import fast_simplification
import numpy as np
from numba import njit, prange
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

ROUGH = "--rough" in sys.argv
OUT = Path(__file__).resolve().parent.parent / "public" / "models" / "mimic.bin"
rng = np.random.default_rng(12)
V = lambda *a: np.array(a, float)

# ---------------------------------------------------------------- the skeleton
# name, parent, joint as the hiker, joint in true form. "_l" is mirrored from "_r".
ARM = V(0.6, -0.8, 0)
CENTRE = [
    ("hips", None, V(0, 0.95, 0), V(0, 1.78, 0.05)),
    ("spine1", "hips", V(0, 1.06, 0), V(0, 2.08, 0.05)),
    ("spine2", "spine1", V(0, 1.19, 0), V(0, 2.46, 0.07)),
    ("chest", "spine2", V(0, 1.32, 0), V(0, 2.82, 0.08)),
    ("neck", "chest", V(0, 1.49, 0.0), V(0, 3.30, 0.0)),
    ("head", "neck", V(0, 1.575, 0.0), V(0, 3.50, -0.14)),
    ("jaw", "head", V(0, 1.56, -0.02), V(0, 3.44, -0.16)),
    ("lips", "head", V(0, 1.585, -0.03), V(0, 3.655, -0.30)),
]
SH_H, SH_T = V(0.175, 1.425, 0.0), V(0.74, 3.16, 0.06)
EL_H, EL_T = SH_H + ARM * 0.35, SH_T + ARM * 1.02
WR_H, WR_T = EL_H + ARM * 0.36, EL_T + ARM * 1.02
SIDE = [
    ("clav", "chest", V(0.05, 1.44, 0.0), V(0.26, 3.10, 0.08)),
    ("upper", "clav", SH_H, SH_T),
    ("fore", "upper", EL_H, EL_T),
    ("hand", "fore", WR_H, WR_T),
    ("thigh", "hips", V(0.095, 0.90, 0.0), V(0.40, 1.68, 0.03)),
    ("shin", "thigh", V(0.105, 0.49, -0.005), V(0.47, 0.95, -0.03)),
    ("foot", "shin", V(0.11, 0.095, 0.015), V(0.52, 0.20, 0.06)),
    ("toes", "foot", V(0.115, 0.035, -0.10), V(0.55, 0.09, -0.26)),
]
ACROSS = V(0.8, 0.6, 0)  # out of the back of the hand
for i, (z, spread) in enumerate([(-0.030, -0.20), (0.0, 0.0), (0.030, 0.22)]):
    d = ARM * np.cos(spread) + V(0, 0, 1) * np.sin(spread)
    kh, kt = WR_H + ARM * 0.085 + V(0, 0, z), WR_T + ARM * 0.36 + V(0, 0, z * 4.6)
    SIDE.append((f"finger{i}a", "hand", kh, kt))
    SIDE.append((f"finger{i}b", f"finger{i}a", kh + d * 0.058, kt + d * 0.27))
d = ARM * 0.62 + V(0, 0, -1) * 0.78
kh, kt = WR_H + ARM * 0.03 + V(0, 0, -0.03), WR_T + ARM * 0.12 + V(0, 0, -0.16)
SIDE.append(("thumba", "hand", kh, kt))
SIDE.append(("thumbb", "thumba", kh + d * 0.045, kt + d * 0.24))

FLIP = V(-1, 1, 1)
BONES, HIKER, TRUE = [], [], []
PARENT = []
for name, parent, h, t in CENTRE:
    BONES.append(name); HIKER.append(h); TRUE.append(t)
    PARENT.append(-1 if parent is None else BONES.index(parent))
for s, flip in (("_r", V(1, 1, 1)), ("_l", FLIP)):
    for name, parent, h, t in SIDE:
        BONES.append(name + s); HIKER.append(h * flip); TRUE.append(t * flip)
        PARENT.append(BONES.index(parent + s) if parent + s in BONES else BONES.index(parent))
HIKER, TRUE = np.array(HIKER), np.array(TRUE)
B = {n: i for i, n in enumerate(BONES)}
NB = len(BONES)

# Where each bone ends: the joint it leads to, or a tip for the last one in a chain.
LEADS = {"hips": "spine1", "spine1": "spine2", "spine2": "chest", "chest": "neck", "neck": "head"}
for s in ("_r", "_l"):
    LEADS |= {f"{a}{s}": f"{b}{s}" for a, b in [("clav", "upper"), ("upper", "fore"), ("fore", "hand"), ("thigh", "shin"), ("shin", "foot"), ("foot", "toes"), ("hand", "finger1a"),
                                              ("finger0a", "finger0b"), ("finger1a", "finger1b"), ("finger2a", "finger2b"), ("thumba", "thumbb")]}


def ends(joints, form):
    out = joints.copy()
    for n, i in B.items():
        if n in LEADS:
            out[i] = joints[B[LEADS[n]]]
        elif n[:-3] in ("finger0", "finger1", "finger2", "thumb") and n[-3] == "b":
            d = joints[i] - joints[PARENT[i]]
            out[i] = joints[i] + d * (1.05 if form == "true" else 1.0)
        elif n.startswith("toes"):
            out[i] = joints[i] + (V(0, -0.02, -0.30) if form == "true" else V(0, -0.005, -0.09))
        elif n == "head":
            out[i] = joints[i] + (V(0, 0.42, -0.02) if form == "true" else V(0, 0.19, 0))
        elif n == "jaw":
            out[i] = joints[i] + (V(0, -0.08, -0.42) if form == "true" else V(0, -0.03, -0.07))
        elif n == "lips":
            out[i] = joints[i] + V(0, -0.05, -0.05)
    return out


HIKER_END, TRUE_END = ends(HIKER, "hiker"), ends(TRUE, "true")

# ---------------------------------------------------------------- clay
CONE, EGG, BOX, SKIRT = 0, 1, 2, 3
HIDE, COAT, CLOTH, BOOT, SKIN, GUM, TOOTH, EYE, WOOD, INNER = range(10)


class Clay:
    """A list of lumps. Later lumps melt into earlier ones by `melt` metres; a
    lump with cut=True is carved out instead."""

    def __init__(self):
        self.rows = []

    def _add(self, kind, bone, mat, melt, cut, centre, reach, params):
        row = np.zeros(32)
        row[:9] = [kind, 1 if cut else 0, max(melt, 1e-4), B[bone], mat, *centre, ][:8] + [reach]
        row[9:9 + len(params)] = params
        self.rows.append(row)

    def cone(self, bone, a, b, ra, rb, melt=0.05, mat=HIDE, cut=False):
        a, b = np.asarray(a, float), np.asarray(b, float)
        if np.linalg.norm(b - a) <= abs(ra - rb) + 1e-6:
            b = a + V(0, abs(ra - rb) + 1e-3, 0)
        self._add(CONE, bone, mat, melt, cut, (a + b) / 2, np.linalg.norm(b - a) / 2 + max(ra, rb), [*a, *b, ra, rb])

    def egg(self, bone, centre, size, melt=0.05, mat=HIDE, cut=False, turn=(0, 0, 0)):
        self._add(EGG, bone, mat, melt, cut, centre, max(size), [*centre, *size, *turn_matrix(turn).ravel()])

    def box(self, bone, centre, half, round_, melt=0.02, mat=HIDE, cut=False, turn=(0, 0, 0)):
        self._add(BOX, bone, mat, melt, cut, centre, np.linalg.norm(half), [*centre, *half, *turn_matrix(turn).ravel(), round_])

    def skirt(self, bone, top, bottom, rt, rb, thick, folds, amount, melt=0.03, mat=COAT):
        c = V(0, (top + bottom) / 2, 0)
        self._add(SKIRT, bone, mat, melt, False, c, np.hypot((top - bottom) / 2, max(rb) * 1.3), [top, bottom, *rt, *rb, thick, folds, amount])

    def array(self):
        return np.array(self.rows)


def turn_matrix(turn):
    """World to lump. Angles in degrees round x, then y, then z."""
    x, y, z = np.radians(turn)
    rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    rz = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
    return (rz @ ry @ rx).T


@njit(cache=True, fastmath=True)
def lump(row, x, y, z):
    kind = int(row[0])
    q = row[9:]
    if kind == 0:  # a cone with round ends
        bax, bay, baz = q[3] - q[0], q[4] - q[1], q[5] - q[2]
        r1, r2 = q[6], q[7]
        l2 = bax * bax + bay * bay + baz * baz
        rr = r1 - r2
        a2 = l2 - rr * rr
        il2 = 1.0 / l2
        px, py, pz = x - q[0], y - q[1], z - q[2]
        yy = px * bax + py * bay + pz * baz
        zz = yy - l2
        ex, ey, ez = px * l2 - bax * yy, py * l2 - bay * yy, pz * l2 - baz * yy
        x2 = ex * ex + ey * ey + ez * ez
        y2 = yy * yy * l2
        z2 = zz * zz * l2
        k = np.sign(rr) * rr * rr * x2
        if np.sign(zz) * a2 * z2 > k:
            return np.sqrt(x2 + z2) * il2 - r2
        if np.sign(yy) * a2 * y2 < k:
            return np.sqrt(x2 + y2) * il2 - r1
        return (np.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1
    if kind == 3:  # a hanging coat: flared, with folds, hollow underneath
        top, bottom, rxt, rzt, rxb, rzb, thick, folds, amount = q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8]
        s = min(1.0, max(0.0, (top - y) / (top - bottom)))
        a = np.arctan2(z, x)
        wave = 1.0 + amount * s * (np.cos(folds * a + 0.7) + 0.6 * np.cos((folds + 4) * a + 2.1 + 2.0 * s)) / 1.6
        rx = (rxt + (rxb - rxt) * s) * wave
        rz = (rzt + (rzb - rzt) * s) * wave
        d = (np.sqrt((x / rx) ** 2 + (z / rz) ** 2) - 1.0) * min(rx, rz) * 0.92
        # Hollow from below. The wall gets thicker further up, where nobody sees in.
        d = max(d, -(d + thick + 0.12 * (y - bottom)))
        return max(d, max(bottom - y, y - top))
    m = q[6:15]
    px, py, pz = x - q[0], y - q[1], z - q[2]
    lx = m[0] * px + m[1] * py + m[2] * pz
    ly = m[3] * px + m[4] * py + m[5] * pz
    lz = m[6] * px + m[7] * py + m[8] * pz
    if kind == 1:  # an egg
        k0 = np.sqrt((lx / q[3]) ** 2 + (ly / q[4]) ** 2 + (lz / q[5]) ** 2)
        k1 = np.sqrt((lx / q[3] ** 2) ** 2 + (ly / q[4] ** 2) ** 2 + (lz / q[5] ** 2) ** 2)
        return k0 * (k0 - 1.0) / k1 if k1 > 1e-9 else -min(q[3], q[4], q[5])
    r = q[15]
    ax, ay, az = abs(lx) - q[3] + r, abs(ly) - q[4] + r, abs(lz) - q[5] + r
    return np.sqrt(max(ax, 0.0) ** 2 + max(ay, 0.0) ** 2 + max(az, 0.0) ** 2) + min(max(ax, ay, az), 0.0) - r


@njit(cache=True, fastmath=True)
def shape(rows, x, y, z):
    """Distance to the surface, and which lump the nearest surface belongs to."""
    d = 1e3
    owner = 0
    for i in range(rows.shape[0]):
        row = rows[i]
        k = row[2]
        near = np.sqrt((x - row[5]) ** 2 + (y - row[6]) ** 2 + (z - row[7]) ** 2) - row[8]
        if row[1] == 0.0:
            if near > d + k:
                continue
            e = lump(row, x, y, z)
            if e < d:
                owner = i
            h = max(k - abs(d - e), 0.0) / k
            d = min(d, e) - h * h * k * 0.25
        else:
            if -near < d - k:
                continue
            e = -lump(row, x, y, z)
            if e > d:
                owner = i
            h = max(k - abs(d - e), 0.0) / k
            d = max(d, e) + h * h * k * 0.25
    return d, owner


@njit(parallel=True, cache=True, fastmath=True)
def shape_at(rows, P):
    n = P.shape[0]
    d = np.empty(n)
    o = np.empty(n, np.int64)
    for i in prange(n):
        d[i], o[i] = shape(rows, P[i, 0], P[i, 1], P[i, 2])
    return d, o


@njit(parallel=True, cache=True, fastmath=True)
def fill(rows, lo, n, step):
    grid = np.empty((n[0], n[1], n[2]), np.float32)
    for i in prange(n[0]):
        for j in range(n[1]):
            k = 0
            while k < n[2]:
                d, _ = shape(rows, lo[0] + i * step, lo[1] + j * step, lo[2] + k * step)
                grid[i, j, k] = d
                # Far from the surface nothing changes sign, so skip ahead.
                hop = max(1, int(abs(d) * 0.6 / step) - 1)
                for m in range(1, hop):
                    if k + m < n[2]:
                        grid[i, j, k + m] = d
                k += hop
    return grid


@njit(parallel=True, cache=True, fastmath=True)
def bone_distance(rows, P, bones):
    """Distance from each point to the lumps of each bone."""
    n = P.shape[0]
    out = np.full((n, bones), 1e3)
    for i in prange(n):
        for r in range(rows.shape[0]):
            if rows[r, 1] == 0.0:
                b = int(rows[r, 3])
                e = lump(rows[r], P[i, 0], P[i, 1], P[i, 2])
                if e < out[i, b]:
                    out[i, b] = e
    return out


# ---------------------------------------------------------------- noise
@njit(cache=True)
def _hash(ix, iy, iz):
    h = (ix * 374761393 + iy * 668265263 + iz * 1440662683) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


@njit(parallel=True, cache=True)
def noise(P):
    """Smooth 3D noise, 0 to 1."""
    out = np.empty(P.shape[0])
    for i in prange(P.shape[0]):
        x, y, z = P[i, 0] + 512.0, P[i, 1] + 512.0, P[i, 2] + 512.0
        ix, iy, iz = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        fx, fy, fz = x - ix, y - iy, z - iz
        ux, uy, uz = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy), fz * fz * (3 - 2 * fz)
        s = 0.0
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    w = (ux if a else 1 - ux) * (uy if b else 1 - uy) * (uz if c else 1 - uz)
                    s += w * _hash(ix + a, iy + b, iz + c)
        out[i] = s
    return out


def rough(P, octaves=4):
    total, amp, f = np.zeros(len(P)), 0.5, 1.0
    for o in range(octaves):
        total += amp * noise(P * f + o * 19.3)
        amp *= 0.5
        f *= 2.03
    return total / (1 - 0.5 ** octaves)


def step_between(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


mix = lambda a, b, t: a + (b - a) * (t[:, None] if np.ndim(a) > 1 or np.ndim(b) == 1 and np.ndim(t) == 1 else t)


# ---------------------------------------------------------------- the face
# The one part both forms share: a small, human-sized, unfinished face. On the
# hiker it sits in the hood. On the true form it sits in a hollow in the bark.
def face(clay, at, size=1.0, bone="head"):
    p = lambda x, y, z: np.asarray(at) + V(x, y, z) * size
    s = size
    egg = lambda c, r, melt=0.02, mat=SKIN, cut=False, b=bone, turn=(0, 0, 0): clay.egg(b, p(*c), np.array(r) * s, melt * s, mat, cut, turn)
    egg((0, 0.012, 0.012), (0.069, 0.110, 0.080))
    egg((0, 0.044, -0.034), (0.054, 0.026, 0.030), 0.035)  # brow
    egg((0, -0.040, -0.020), (0.046, 0.060, 0.050), 0.03)  # long, sunken cheeks
    for x in (-1, 1):
        egg((x * 0.037, -0.006, -0.040), (0.021, 0.015, 0.020), 0.03)
    clay.cone(bone, p(0, 0.022, -0.058), p(0, -0.016, -0.074), 0.006 * s, 0.0085 * s, 0.028 * s, SKIN)  # a nose with no nostrils
    egg((0, -0.086, -0.034), (0.030, 0.022, 0.030), 0.03, b="lips")  # chin
    egg((0, -0.0665, -0.056), (0.020, 0.009, 0.014), 0.016, b="lips")
    egg((0, -0.0375, -0.057), (0.022, 0.009, 0.014), 0.022)
    for x in (-1, 1):  # deep sockets, drooping at the outer corners, with a slit between the lids
        egg(EYE_AT * V(x, 1, 1), (0.0175, 0.0125, 0.0165), 0.020, SKIN, True, turn=(0, 0, x * -16))
        egg(EYE_AT * V(x, 1, 1), EYE_SLIT, 0.0025, INNER, True, turn=(0, 0, x * -16))
    egg(MOUTH_AT, (0.0135, 0.0125, 0.040), 0.014, INNER, True)  # open, as if stopped in the middle of a word


EYE_AT = V(0.0275, 0.0145, -0.072)
EYE_SLIT = V(0.0128, 0.0056, 0.036)
EYE_DEPTH = 0.0335
MOUTH_AT = V(0, -0.0535, -0.075)


# ---------------------------------------------------------------- the hiker
def hiker():
    c = Clay()
    J, E = lambda n: HIKER[B[n]], lambda n: HIKER_END[B[n]]
    # Coat over a pack: from behind it reads as a hiker, from close up as one skin.
    c.egg("chest", (0, 1.335, 0.005), (0.178, 0.165, 0.128), 0.05, COAT)
    c.egg("spine2", (0, 1.20, 0.005), (0.160, 0.14, 0.118), 0.05, COAT)
    c.egg("spine1", (0, 1.08, 0.005), (0.158, 0.13, 0.116), 0.05, COAT)
    c.box("chest", (0, 1.315, 0.150), (0.135, 0.175, 0.085), 0.06, 0.07, COAT, turn=(-5, 0, 0))
    c.egg("chest", (0, 1.455, 0.150), (0.115, 0.05, 0.07), 0.05, COAT)
    c.skirt("hips", 1.31, 0.60, (0.166, 0.124), (0.236, 0.200), 0.020, 6, 0.10, 0.06)
    c.egg("neck", (0, 1.468, 0.006), (0.112, 0.056, 0.086), 0.04, COAT)  # stays behind the rim of the hood
    # Hood, fallen a little forward, with a soft point at the back.
    c.egg("head", (0, 1.635, 0.012), (0.118, 0.148, 0.135), 0.03, COAT, turn=(-6, 0, 0))
    c.cone("head", (0, 1.71, 0.05), (0, 1.745, 0.105), 0.07, 0.022, 0.07, COAT)
    c.egg("head", (0, 1.52, 0.055), (0.115, 0.06, 0.08), 0.05, COAT)
    c.egg("head", (0, 1.603, -0.120), (0.076, 0.112, 0.118), 0.018, INNER, True)
    n = 28
    for i in range(n):  # the rolled rim of the hood
        a0, a1 = np.pi * 2 * i / n, np.pi * 2 * (i + 1) / n
        rim = lambda a: V(np.cos(a) * 0.083, 1.603 + np.sin(a) * (0.116 if np.sin(a) > 0 else 0.108), -0.094 - 0.022 * np.sin(a) + 0.016 * np.cos(a) ** 2)
        c.cone("head", rim(a0), rim(a1), 0.0085, 0.0085, 0.014, COAT)
    for s, x in (("_r", 1), ("_l", -1)):
        f = V(x, 1, 1)
        c.egg("clav" + s, V(0.115, 1.425, 0.0) * f, (0.085, 0.062, 0.075), 0.05, COAT)
        c.cone("upper" + s, J("upper" + s), J("fore" + s), 0.070, 0.060, 0.05, COAT)
        c.cone("fore" + s, J("fore" + s), J("hand" + s) - ARM * f * 0.05, 0.060, 0.050, 0.03, COAT)
        c.cone("fore" + s, J("hand" + s) - ARM * f * 0.075, J("hand" + s) - ARM * f * 0.035, 0.050, 0.056, 0.012, COAT)
        c.cone("fore" + s, J("hand" + s) - ARM * f * 0.060, J("hand" + s) + ARM * f * 0.030, 0.034, 0.045, 0.008, INNER, True)
        # Long hands with three fingers.
        c.cone("fore" + s, J("fore" + s), J("hand" + s), 0.030, 0.024, 0.006, SKIN)
        c.egg("hand" + s, J("hand" + s) + ARM * f * 0.045, (0.016, 0.052, 0.036), 0.02, SKIN, turn=(0, 0, 36.87 * x))
        for q in ("finger0", "finger1", "finger2", "thumb"):
            c.cone(q + "a" + s, J(q + "a" + s), J(q + "b" + s), 0.0108, 0.0092, 0.008, SKIN)
            c.cone(q + "b" + s, J(q + "b" + s), E(q + "b" + s), 0.0092, 0.0060, 0.003, SKIN)
        # Trousers and rubber boots.
        c.cone("thigh" + s, J("thigh" + s) + V(0, -0.02, 0), J("shin" + s), 0.062, 0.060, 0.012, CLOTH)  # thin where the coat covers it
        c.cone("shin" + s, J("shin" + s), J("foot" + s) + V(0, 0.16, 0.005), 0.060, 0.054, 0.02, CLOTH)
        c.cone("shin" + s, J("foot" + s) + V(0, 0.255, 0.0), J("foot" + s) + V(0, 0.03, 0), 0.064, 0.050, 0.004, BOOT)
        c.cone("shin" + s, J("foot" + s) + V(0, 0.262, 0.0), J("foot" + s) + V(0, 0.270, 0), 0.067, 0.067, 0.006, BOOT)
        c.egg("foot" + s, J("foot" + s) + V(0, -0.035, 0.005), (0.047, 0.060, 0.075), 0.03, BOOT)
        c.egg("foot" + s, J("foot" + s) + V(0.002 * x, -0.045, -0.07), (0.046, 0.045, 0.085), 0.03, BOOT)
        c.egg("toes" + s, J("toes" + s) + V(0, 0.010, -0.035), (0.050, 0.040, 0.070), 0.03, BOOT)
        c.box("foot" + s, J("foot" + s) + V(0.002 * x, -0.082, -0.035), (0.043, 0.012, 0.080), 0.008, 0.006, BOOT)
        c.box("toes" + s, J("toes" + s) + V(0, -0.022, -0.030), (0.045, 0.012, 0.066), 0.008, 0.006, BOOT)
    c.box("hips", (0, -1.0, 0), (1, 1, 1), 0.001, 0.002, BOOT, True)  # flat soles
    return c


HIKER_FACE = V(0, 1.615, -0.016)
TRUE_FACE = V(0, 3.690, -0.315)
FACE_SCALE = 1.35


# ---------------------------------------------------------------- the true form
def true_form():
    c = Clay()
    J, E = lambda n: TRUE[B[n]], lambda n: TRUE_END[B[n]]
    c.egg("hips", (0, 1.80, 0.06), (0.50, 0.36, 0.37), 0.1)
    c.cone("spine1", (0, 2.02, 0.05), (0, 2.30, 0.05), 0.39, 0.41, 0.12)
    c.cone("spine2", (0, 2.40, 0.06), (0, 2.65, 0.06), 0.43, 0.50, 0.12)
    c.egg("chest", (0, 2.86, 0.07), (0.70, 0.52, 0.48), 0.14)
    for x in (-1, 1):
        c.egg("chest", (x * 0.30, 2.92, -0.24), (0.34, 0.27, 0.23), 0.08, turn=(0, x * -14, x * 12))
        c.egg("spine2", (x * 0.17, 2.42, -0.27), (0.15, 0.32, 0.13), 0.06)
        c.egg("chest", (x * 0.52, 2.62, 0.05), (0.20, 0.42, 0.32), 0.10, turn=(0, 0, x * -14))
    # The hump: where the pack was.
    c.egg("chest", (0, 3.16, 0.34), (0.62, 0.40, 0.40), 0.14)
    c.egg("chest", (0.24, 3.36, 0.30), (0.26, 0.20, 0.25), 0.10)
    c.egg("chest", (-0.20, 3.02, 0.55), (0.27, 0.25, 0.20), 0.10)
    c.cone("neck", (0, 3.20, 0.06), (0, 3.44, -0.12), 0.33, 0.25, 0.12)

    # Head: a rotten stump with a hollow in it, and a jaw much too big for the face.
    c.egg("head", (0, 3.63, -0.15), (0.285, 0.36, 0.29), 0.08)
    c.egg("head", (0, 3.90, -0.22), (0.20, 0.13, 0.20), 0.07)  # overhanging brow
    c.egg("head", (0, 3.515, -0.285), (0.255, 0.050, 0.205), 0.07)  # upper jaw
    c.egg("head", (0, 3.700, -0.440), (0.150, 0.180, 0.180), 0.035, INNER, True)
    # The top is snapped off like a dead trunk, splinters standing at the back.
    for x, z, h, r, lx, lz in [(0.13, 0.02, 0.44, 0.085, 0.05, 0.10), (-0.04, 0.06, 0.20, 0.10, -0.02, 0.10), (-0.17, -0.03, 0.30, 0.075, -0.09, 0.05), (0.20, -0.16, 0.13, 0.06, 0.05, -0.01), (-0.14, -0.20, 0.10, 0.07, -0.03, -0.02), (0.03, -0.02, 0.27, 0.06, 0.02, 0.04)]:
        c.cone("head", (x, 3.84, z), (x + lx, 3.86 + h, z + lz), r, 0.006, 0.05, WOOD)
    jaw = lambda x, y, z: J("jaw") + V(x, y, z)
    n = 9
    for i in range(n - 1):
        g = lambda t: jaw(np.sin(t) * 0.225, -0.172 - 0.03 * np.cos(t), -0.10 - np.cos(t) * 0.225)
        t0, t1 = np.radians(-100 + 200 * i / (n - 1)), np.radians(-100 + 200 * (i + 1) / (n - 1))
        c.cone("jaw", g(t0), g(t1), 0.050, 0.050, 0.035)
        gum = lambda t, y, o: jaw(np.sin(t) * 0.190 * o, y, -0.105 - np.cos(t) * 0.245 * o)
        c.cone("jaw", gum(t0, -0.128, 0.97), gum(t1, -0.128, 0.97), 0.030, 0.030, 0.012, GUM)
        c.cone("head", gum(t0, 0.012, 0.985), gum(t1, 0.012, 0.985), 0.030, 0.030, 0.012, GUM)
    c.egg("jaw", jaw(0, -0.195, -0.16), (0.19, 0.075, 0.19), 0.06)
    c.egg("jaw", jaw(0, -0.115, -0.20), (0.10, 0.038, 0.17), 0.03, GUM)  # tongue
    c.egg("head", (0, 3.383, -0.36), (0.180, 0.050, 0.235), 0.02, GUM, True)
    c.egg("neck", (0, 3.37, -0.20), (0.14, 0.075, 0.16), 0.04, GUM, True)
    for x in (-1, 1):  # strands of cheek between the jaws
        for q, z in enumerate((-0.17, -0.25)):
            c.cone("head" if q else "jaw", (x * 0.238, 3.47, z), (x * 0.232, 3.31, z + 0.02), 0.020, 0.018, 0.025)

    for s, x in (("_r", 1), ("_l", -1)):
        f = V(x, 1, 1)
        D = ARM * f
        out = V(0.8 * x, 0.6, 0)
        # Shoulder and arm, forearm thicker than upper arm.
        c.egg("clav" + s, V(0.50, 3.15, 0.09) * f, (0.34, 0.27, 0.32), 0.12)
        c.egg("upper" + s, J("upper" + s) + D * 0.05, (0.335, 0.36, 0.335), 0.10, turn=(0, 0, 37 * x))
        c.cone("upper" + s, J("upper" + s), J("fore" + s), 0.285, 0.215, 0.10)
        c.egg("upper" + s, J("upper" + s) + D * 0.52 + V(0, 0, -0.11), (0.17, 0.32, 0.17), 0.07, turn=(0, 0, 37 * x))
        c.cone("fore" + s, J("fore" + s), J("fore" + s) + D * 0.36, 0.215, 0.275, 0.10)
        c.cone("fore" + s, J("fore" + s) + D * 0.36, J("hand" + s), 0.275, 0.205, 0.10)
        c.egg("fore" + s, J("fore" + s) + out * 0.09 + V(0, 0, 0.10), (0.14, 0.17, 0.14), 0.06)
        # Hand
        c.cone("hand" + s, J("hand" + s), J("hand" + s) + D * 0.20, 0.200, 0.175, 0.08)
        c.box("hand" + s, J("hand" + s) + D * 0.22, (0.105, 0.21, 0.215), 0.09, 0.08, turn=(0, 0, 36.87 * x))
        for q in ("finger0", "finger1", "finger2", "thumb"):
            a, b, e = J(q + "a" + s), J(q + "b" + s), E(q + "b" + s)
            tip = (e - b) / np.linalg.norm(e - b)
            c.cone(q + "a" + s, a - tip * 0.05, b, 0.088, 0.074, 0.035)
            c.egg(q + "b" + s, b + out * 0.012, (0.082, 0.082, 0.082), 0.03)
            c.cone(q + "b" + s, b, e - tip * 0.04 - out * 0.03, 0.074, 0.050, 0.02)
            c.cone(q + "b" + s, e - tip * 0.06 - out * 0.022, e + tip * 0.10 - out * 0.075, 0.040, 0.007, 0.012, WOOD)
        # Legs like trunks, flaring into roots.
        c.egg("thigh" + s, J("thigh" + s) + V(0.03 * x, -0.08, 0.02), (0.33, 0.42, 0.35), 0.10)
        c.cone("thigh" + s, J("thigh" + s), J("shin" + s), 0.325, 0.240, 0.10)
        c.egg("shin" + s, J("shin" + s) + V(0, 0.01, -0.09), (0.17, 0.18, 0.15), 0.07)
        c.cone("shin" + s, J("shin" + s), J("foot" + s) + V(0, 0.22, 0), 0.235, 0.205, 0.10)
        c.egg("shin" + s, J("shin" + s) + V(0, -0.24, 0.09), (0.20, 0.28, 0.18), 0.09)
        c.cone("shin" + s, J("foot" + s) + V(0, 0.24, 0), J("foot" + s) + V(0, 0.0, 0), 0.205, 0.265, 0.12)
        c.egg("foot" + s, J("foot" + s) + V(0, -0.06, -0.10), (0.27, 0.16, 0.32), 0.08)
        for angle, length, r in [(-34, 0.36, 0.085), (-4, 0.44, 0.10), (27, 0.38, 0.09)]:
            a = np.radians(angle) * x
            way = V(np.sin(a), 0, -np.cos(a))
            root = J("toes" + s) + V(0, 0.0, 0.05)
            c.cone("toes" + s, root, root + way * length * 0.6 + V(0, -0.005, 0), r + 0.025, r * 0.8, 0.05)
            c.cone("toes" + s, root + way * length * 0.6 + V(0, -0.005, 0), root + way * length * 1.05 + V(0, -0.075, 0), r * 0.8, 0.018, 0.03)
        for angle, length in [(118, 0.36), (168, 0.34), (232, 0.36)]:
            a = np.radians(angle) * x
            c.cone("foot" + s, J("foot" + s) + V(0, 0.02, 0), J("foot" + s) + V(np.sin(a) * length, -0.17, -np.cos(a) * length), 0.13, 0.03, 0.08)

    # Roots wound round the body, like muscle.
    def wind(bone, a, b, ra, rb, start, turns, thick, lo=0.0, hi=1.0, squash=(1, 1)):
        d = (b - a) / np.linalg.norm(b - a)
        u = np.cross(d, V(0, 0, 1)); u /= np.linalg.norm(u)
        w = np.cross(d, u)
        pts = []
        for t in np.linspace(lo, hi, 9):
            angle = start + turns * 2 * np.pi * t + 0.25 * np.sin(t * 9 + start)
            r = ra + (rb - ra) * t
            pts.append((a + (b - a) * t + (u * np.cos(angle) * squash[0] + w * np.sin(angle) * squash[1]) * r, thick * (0.55 + 0.6 * np.sin(np.pi * min(1, max(0, (t - lo) / (hi - lo)))))))
        for (p, r0), (q, r1) in zip(pts, pts[1:]):
            c.cone(bone, p, q, r0, r1, 0.035)

    for s in ("_r", "_l"):
        way = 1 if s == "_r" else -1
        for k in range(6):
            go = rng.uniform(-0.15, 0.3) + k * np.pi / 3
            wind("upper" + s, J("upper" + s), J("fore" + s), 0.285, 0.225, go, way * rng.uniform(0.10, 0.30), rng.uniform(0.035, 0.06), 0.08, 1.0)
            wind("fore" + s, J("fore" + s), J("hand" + s), 0.265, 0.215, go + 0.4, way * rng.uniform(0.1, 0.35), rng.uniform(0.035, 0.06), 0.0, 1.05)
            wind("thigh" + s, J("thigh" + s), J("shin" + s), 0.33, 0.245, go, way * rng.uniform(0.05, 0.22), rng.uniform(0.04, 0.065), 0.0, 1.0)
            wind("shin" + s, J("shin" + s), J("foot" + s), 0.235, 0.255, go + 0.5, way * rng.uniform(0.02, 0.2), rng.uniform(0.04, 0.065), 0.05, 1.0)
    for k in range(11):
        a = k / 11 * 2 * np.pi
        wind("spine1", V(0, 1.75, 0.05), V(0, 2.35, 0.05), 0.43, 0.41, a, rng.uniform(-0.12, 0.12), rng.uniform(0.04, 0.06), 0, 1, (1.05, 0.88))
        wind("spine2", V(0, 2.30, 0.05), V(0, 2.75, 0.06), 0.42, 0.58, a + 0.1, rng.uniform(-0.1, 0.1), rng.uniform(0.04, 0.06), 0, 1, (1.0, 0.86))

    # Snapped branches along the shoulders and back.
    def branch(bone, at, way, length, r):
        way = way / np.linalg.norm(way)
        bend = rng.normal(0, 0.22, 3)
        p, d, rad = np.asarray(at, float), way, r
        for i in range(4):
            q = p + d * length / 4
            c.cone(bone, p, q, rad, rad * 0.74, 0.04 if i == 0 else 0.01, WOOD)
            if i == 2 and length > 0.4:
                side = np.cross(d, V(0.3, 0.2, 0.9)); side /= np.linalg.norm(side)
                c.cone(bone, p, p + (d * 0.6 + side) * length * 0.26, rad * 0.8, 0.007, 0.012, WOOD)
            p, d, rad = q, d + bend / 2.2 + V(0, 0.10, 0), rad * 0.74
            d = d / np.linalg.norm(d)
        c.cone(bone, p, p + d * 0.05, rad, 0.006, 0.01, WOOD)

    branch("chest", (0.34, 3.42, 0.42), V(0.5, 1, 0.35), 0.72, 0.062)
    branch("chest", (-0.36, 3.36, 0.40), V(-0.7, 1, 0.5), 0.58, 0.058)
    branch("chest", (0.02, 3.42, 0.52), V(-0.15, 1, 0.75), 0.50, 0.052)
    branch("chest", (0.30, 3.02, 0.68), V(0.4, 0.4, 1), 0.40, 0.050)
    branch("chest", (-0.24, 2.85, 0.68), V(-0.3, 0.2, 1), 0.30, 0.050)
    branch("upper_r", J("upper_r") + V(0.20, 0.24, 0.06), V(1, 0.9, 0.2), 0.50, 0.052)
    branch("upper_l", J("upper_l") + V(-0.16, 0.26, 0.02), V(-0.6, 1.1, 0.1), 0.62, 0.056)
    branch("upper_l", J("upper_l") + V(-0.28, -0.02, 0.10), V(-1, 0.35, 0.5), 0.34, 0.044)
    branch("fore_r", J("fore_r") + V(0.16, 0.10, 0.12), V(0.9, 0.7, 0.8), 0.30, 0.050)
    branch("fore_l", J("fore_l") + V(-0.16, 0.10, 0.12), V(-0.9, 0.5, 1.0), 0.36, 0.050)
    # Strips of the old coat, still hanging on.
    for bone, at, size, turn in [
        ("chest", (0.40, 2.80, 0.54), (0.10, 0.32, 0.016), (14, 28, 4)), ("chest", (-0.38, 2.74, 0.56), (0.12, 0.38, 0.016), (12, -24, -5)),
        ("chest", (0.10, 2.70, 0.70), (0.11, 0.36, 0.016), (20, 8, 3)),
        ("fore_r", J("fore_r") + V(-0.12, -0.30, 0.10), (0.10, 0.26, 0.014), (8, 20, 0)), ("fore_l", J("fore_l") + V(0.10, -0.32, 0.06), (0.09, 0.30, 0.014), (-6, -20, 0)),
    ]:
        c.egg(bone, at, size, 0.03, COAT, turn=turn)
    c.box("hips", (0, -1.0, 0), (3, 1, 3), 0.001, 0.02, HIDE, True)
    return c


# ---------------------------------------------------------------- from clay to mesh
def mesh_of(rows, step):
    solid = rows[rows[:, 1] == 0]
    lo = (solid[:, 5:8] - solid[:, 8:9]).min(0) - 3 * step
    hi = (solid[:, 5:8] + solid[:, 8:9]).max(0) + 3 * step
    lo[1] = max(lo[1], -3 * step)
    n = np.ceil((hi - lo) / step).astype(np.int64)
    grid = fill(rows, lo, n, step)
    v, f, _, _ = marching_cubes(grid, 0.0, spacing=(step,) * 3)
    # Snap to the true surface.
    v = v.astype(float) + lo
    for _ in range(2):
        d, _ = shape_at(rows, v)
        v -= slope(rows, v, step * 0.5) * np.clip(d, -step, step)[:, None] * 0.9
    return v, largest(v, f[:, ::-1] if inside_out(v, f) else f)


def inside_out(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    return np.einsum("ij,ij->", a, np.cross(b, c)) < 0


def largest(v, f):
    """Drops crumbs that touch nothing."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    g = coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(len(v),) * 2)
    _, label = connected_components(g, directed=False)
    keep = np.argmax(np.bincount(label))
    return f[label[f[:, 0]] == keep]


def slope(rows, v, h):
    g = np.empty_like(v)
    for k in range(3):
        e = np.zeros(3); e[k] = h
        g[:, k] = shape_at(rows, v + e)[0] - shape_at(rows, v - e)[0]
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)


def normals(v, f):
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def compact(v, f):
    used = np.unique(f)
    index = np.full(len(v), -1)
    index[used] = np.arange(len(used))
    return v[used], index[f], used


def weights_of(rows, v, soft):
    """Each point follows its nearest bone, blended with that bone's neighbours."""
    d = bone_distance(rows, v, NB)
    home = d.argmin(1)
    near = np.zeros((NB, NB), bool)
    for i, p in enumerate(PARENT):
        near[i, i] = True
        if p >= 0:
            near[i, p] = near[p, i] = True
    w = np.exp(-(d - d.min(1, keepdims=True)) / soft[home][:, None]) * near[home]
    for hinge in ("jaw", "lips"):  # a mouth opens sharply
        w[(home != B[hinge]), B[hinge]] *= 0.25
        w[(home == B[hinge]), B["head"]] *= 0.25
    top = np.argsort(-w, 1)[:, :4]
    ww = np.take_along_axis(w, top, 1)
    ww[ww < 0.02] = 0
    ww /= ww.sum(1, keepdims=True)
    return top, ww


def grain_frames(joints, tips):
    """Turns each bone's length to run along y, so bark runs along every limb."""
    R, off = np.zeros((NB, 3, 3)), np.zeros((NB, 3))
    for i, n in enumerate(BONES):
        p = PARENT[i]
        d = tips[i] - joints[i]
        d /= np.linalg.norm(d)
        if n in ("hips", "spine1", "spine2", "chest", "neck", "head", "jaw", "lips") or n.startswith(("clav", "foot", "toes")):
            R[i] = np.eye(3)
        else:
            up = V(0, -1, 0)
            axis = np.cross(d, up); s = np.linalg.norm(axis); k = d @ up
            if s < 1e-6:
                R[i] = np.eye(3)
            else:
                a = axis / s
                K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
                R[i] = np.eye(3) + s * K + (1 - k) * K @ K
        off[i] = joints[i] if p < 0 else R[p] @ (joints[i] - joints[p]) + off[p]
    return R, off


def grain_of(v, idx, w, joints, tips):
    R, off = grain_frames(joints, tips)
    local = np.einsum("nkij,nkj->nki", R[idx], v[:, None] - joints[idx]) + off[idx]
    return np.einsum("nk,nki->ni", w, local), lambda n: np.einsum("nk,nkij,nj->ni", w, R[idx], n)


def shade_of(rows, v, n, reach):
    """How much open air each point sees: 0 in a crack, 1 in the open."""
    dark = np.zeros(len(v))
    for i, t in enumerate(np.array([0.08, 0.2, 0.45, 1.0]) * reach):
        d, _ = shape_at(rows, v + n * t)
        dark += np.clip(t - d, 0, None) / t * [0.34, 0.28, 0.22, 0.16][i]
    return np.clip(1 - dark, 0, 1) ** 1.3


def simplify(v, f, target, focus=None):
    """Fewer triangles. `focus` is (height, height, times): from the first height to the
    second the model is treated as that much larger, so its details survive."""
    if len(f) <= target:
        return v, f
    if focus:
        lo, hi, times = focus
        ys = np.linspace(v[:, 1].min() - 0.1, v[:, 1].max() + 0.1, 4001)
        size = 1 + (times - 1) * step_between(lo, hi, ys)
        up = np.concatenate([[0], np.cumsum((size[1:] + size[:-1]) / 2 * np.diff(ys))])
        s = np.interp(v[:, 1], ys, size)
        v = np.stack([v[:, 0] * s, np.interp(v[:, 1], ys, up), v[:, 2] * s], 1)
    a, b = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_reduction=1 - target / len(f), agg=5)
    a, b, _ = compact(a.astype(float), b)
    if focus:
        y = np.interp(a[:, 1], up, ys)
        s = np.interp(y, ys, size)
        a = np.stack([a[:, 0] / s, y, a[:, 2] / s], 1)
    return a, b


hex_colour = lambda h: np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)])


# ---------------------------------------------------------------- surfaces
# Colours are stored as square roots of linear light, which keeps dark tones smooth.
def paint_skin(v, on_face=False):
    """The face and hands: pale, damp, a little bruised."""
    n = rough(v * 45)
    col = mix(hex_colour("#8b8170"), hex_colour("#6b6258"), step_between(0.35, 0.7, n))
    col = mix(col, hex_colour("#6d5f63"), step_between(0.52, 0.74, rough(v * 23 + 7)) * 0.6)
    vein = np.abs(noise(v * 70 + 3 * noise(v * 40)[:, None]) - 0.5)
    col = mix(col, hex_colour("#4b4a55"), (1 - step_between(0.0, 0.05, vein)) * 0.35)
    if on_face:  # bruised round the eyes, black inside them and the mouth
        near = lambda at, size, turn=0: np.linalg.norm(((v - at) @ turn_matrix((0, 0, turn)).T) / size, axis=1)
        pair = lambda size: np.minimum(near(EYE_AT, size, -16), near(EYE_AT * V(-1, 1, 1), size, 16))
        eyes, slits = pair(V(0.0165, 0.0115, 0.024)), pair(EYE_SLIT)
        mouth = near(MOUTH_AT, V(0.0135, 0.0125, 0.042))
        col = mix(col, hex_colour("#4d3f40"), step_between(2.3, 1.1, eyes) * 0.75)
        col = mix(col, hex_colour("#59443f"), step_between(1.7, 1.1, mouth) * 0.4)
        col = mix(col, hex_colour("#070505"), np.maximum(step_between(1.22, 0.92, slits), step_between(1.05, 0.8, mouth)))
    return col


def paint_hiker(v, n, mat, grain, inner):
    """`inner` is how far each point lies inside the hood or a sleeve, 0 to 1."""
    big, fine = rough(v * 6), rough(v * 40)
    col = np.zeros((len(v), 3))
    coat = mix(hex_colour("#a88a2f"), hex_colour("#987a2c"), step_between(0.35, 0.68, big))
    coat = mix(coat, hex_colour("#b39a58"), step_between(0.5, 0.75, rough(v * 9 + 4)) * 0.35)  # faded
    # Up close the coat has veins, and pores, because it is skin.
    warp = v + 0.05 * np.stack([noise(v * 14 + k * 9) for k in range(3)], 1)
    vein = np.abs(rough(warp * V(17, 9, 17), 2) - 0.5)
    coat = mix(coat, hex_colour("#5b3a1c"), (1 - step_between(0.0, 0.035, vein)) * step_between(0.4, 0.6, rough(v * 4 + 2)) * 0.4)
    coat = mix(coat, hex_colour("#6b4a22"), step_between(0.60, 0.72, rough(v * V(60, 26, 60))) * 0.2)
    mud = step_between(1.0, 0.58, v[:, 1] + (fine - 0.5) * 0.35) * 0.85
    streak = step_between(0.55, 0.8, noise(np.stack([v[:, 0] * 38, v[:, 1] * 3, v[:, 2] * 38], 1))) * 0.35
    grime = step_between(0.46, 0.70, rough(v * V(11, 5, 11) + 30)) * 0.45
    coat = mix(mix(mix(coat * 0.74, hex_colour("#3d3118"), grime), hex_colour("#33291c"), mud), hex_colour("#4a3a20"), streak)
    col[:] = coat
    skin = paint_skin(v)
    is_skin = (mat == SKIN).astype(float)
    for w in ("hand_r", "hand_l"):  # the cuff has no real edge: yellow bleeds onto the hand
        d = np.linalg.norm(v - HIKER[B[w]], axis=1)
        is_skin *= np.where(d < 0.2, step_between(0.0, 0.055, d + (fine - 0.5) * 0.05), 1)
    col = mix(col, skin, is_skin)
    cloth = mix(hex_colour("#2d2c28"), hex_colour("#1b1a18"), big)
    boot = mix(hex_colour("#20201d"), hex_colour("#40331f"), step_between(0.22, 0.02, v[:, 1] + (fine - 0.5) * 0.12))
    for m, c in ((CLOTH, cloth), (BOOT, boot)):
        col[mat == m] = c[mat == m]
    col *= 1 - 0.8 * inner[:, None]
    rough_ = np.select([(mat == COAT) | (mat == INNER), mat == SKIN, mat == BOOT], [0.27 + 0.16 * big + 0.40 * mud, 0.42 + 0.0 * big, 0.5 + 0.0 * big], 0.95)
    rough_ = mix(rough_, 0.95, inner)
    return col, rough_


def coat_left(v, n):
    """Where the true form still wears its yellow skin: hood, shoulders and hump, torn at the edges."""
    back = step_between(-0.35, 0.25, v[:, 2] + n[:, 2] * 0.22)
    edge = v[:, 1] + (rough(v * V(5, 1.4, 5)) - 0.5) * 1.5 + back * 0.25
    top = step_between(2.98, 3.10, edge) * np.maximum(back, step_between(0.2, 0.8, n[:, 1]))
    head = step_between(3.60, 3.72, v[:, 1] - 0.5 * np.clip(-0.15 - v[:, 2], 0, 1) + np.clip(v[:, 2] + 0.15, 0, 0.3) + (rough(v * 8) - 0.5) * 0.45) * (np.abs(v[:, 0]) < 0.45) * step_between(4.03, 3.9, v[:, 1])
    arm = step_between(1.12, 0.9, np.abs(v[:, 0]) + (rough(v * 6 + 3) - 0.5) * 0.9)
    holes = step_between(0.58, 0.52, rough(v * 4.5 + 11))
    return np.clip(np.maximum(top * arm, head), 0, 1) * holes


def paint_true(v, n, mat, grain, left):
    big, fine = rough(v * 2.2), rough(v * 16)
    hide = mix(hex_colour("#463d36"), hex_colour("#2b2521"), step_between(0.35, 0.7, big))
    hide = mix(hide, hex_colour("#4c3527"), step_between(0.55, 0.75, rough(v * 3 + 8)) * 0.5)
    moss = step_between(0.25, 0.85, n[:, 1] + (fine - 0.5) * 1.0) * step_between(0.42, 0.6, rough(v * 3.2 + 2))
    hide = mix(hide, hex_colour("#2e3a19"), moss * 0.7)
    pale = np.abs(rough(grain * V(4, 1.0, 4) + 5, 2) - 0.5)
    hide = mix(hide, hex_colour("#5a5247"), (1 - step_between(0.0, 0.03, pale)) * 0.3)
    coat = mix(hex_colour("#80632a"), hex_colour("#54401a"), step_between(0.35, 0.7, rough(v * 5)))
    coat = mix(coat, hex_colour("#40301c"), step_between(0.52, 0.78, rough(v * 11 + 3)) * 0.8)
    left = np.where(mat == COAT, 0.4 + 0.6 * step_between(0.7, 0.45, fine), left)
    rim = 4 * left * (1 - left)  # the torn edge is raw
    col = mix(mix(hide, coat, left), hex_colour("#4a2018"), rim * 0.6)
    wood = mix(hex_colour("#3f352c"), hex_colour("#6b5a45"), step_between(0.45, 0.75, fine))
    gum = mix(hex_colour("#4a1713"), hex_colour("#1f0a0a"), step_between(0.3, 0.7, fine))
    col[mat == WOOD] = wood[mat == WOOD]
    col[mat == GUM] = gum[mat == GUM]
    hollow = (mat == INNER)
    col[hollow] = mix(hide, hex_colour("#1c1210"), np.full(len(v), 0.75))[hollow]
    # aBark: how strongly the bark texture shows.
    bark = np.select([mat == GUM, mat == WOOD, hollow], [0.06, 0.55, 0.5], 1.0) * (1 - 0.72 * left)
    wet = step_between(0.45, 0.62, rough(grain * V(3, 0.8, 3) + 21))
    rough_ = np.select([mat == GUM, mat == WOOD], [0.16, 0.8], 0.74 - 0.42 * wet) - 0.06 * left
    return col, np.clip(rough_, 0.12, 1), bark


# ---------------------------------------------------------------- carving fine detail
def carve_true(v, n, mat, grain, left):
    """Pushes points along their normals: deep cracks along each limb, plates between them."""
    warp = grain + 0.12 * np.stack([noise(grain * 4 + 31 * k) for k in range(3)], 1)
    a = np.abs(rough(warp * V(8.5, 1.7, 8.5), 2) - 0.5) * 2
    b = np.abs(rough(warp * V(19, 4.2, 19) + 9, 2) - 0.5) * 2
    crack = (1 - step_between(0.0, 0.20, a)) * 0.034 + (1 - step_between(0.0, 0.24, b)) * 0.013
    plate = (rough(warp * V(13, 3, 13) + 3, 3) - 0.5) * 0.030
    amount = np.select([mat == GUM, mat == WOOD, mat == COAT, mat == INNER], [0.05, 0.25, 0.15, 0.35], 1.0)
    head = np.exp(-(np.linalg.norm((v - TRUE_FACE) * V(1, 0.8, 1), axis=1) / 0.42) ** 4)
    hands = np.min([np.linalg.norm(v - (TRUE[B["hand" + s]] + ARM * V(x, 1, 1) * 0.5), axis=1) for s, x in (("_r", 1), ("_l", -1))], 0)
    amount = amount * (1 - 0.30 * head) * (0.45 + 0.55 * step_between(0.35, 0.65, hands))
    bark = (plate - crack) * amount
    drape = (np.abs(rough(v * V(7, 2.2, 7) + 4, 3) - 0.5) * 2) ** 0.7 * 0.034 + 0.008  # wrinkled skin over the bark
    return bark * (1 - left) + (bark * 0.25 + drape * (mat != COAT) * (1 - 0.6 * head)) * left


def carve_hiker(v, n, mat, grain, idx, w):
    out = np.zeros(len(v))
    x, y, z = v.T
    coat = mat == COAT
    bone = np.array(BONES)[idx[:, 0]]
    arm = np.array([b.startswith(("upper", "fore")) for b in bone])
    # Cloth bunches across the sleeves, most at the elbow, and hangs in long folds below.
    ring = rough(grain * V(9, 34, 9) + 0.8 * noise(grain * 12)[:, None], 2) - 0.5
    elbow = np.min([np.abs(np.linalg.norm(v - HIKER[B["fore" + s]], axis=1)) for s in ("_r", "_l")], 0)
    crease = lambda P, sharp: 1 - (np.abs(rough(P, 2) - 0.5) * 2.6).clip(0, 1) ** sharp  # thin lines, 0 to 1
    bunch = crease(grain * V(4.5, 13, 4.5) + 0.9 * noise(grain * 9)[:, None], 0.55)
    out += coat * arm * (ring * 0.010 - bunch * (0.006 + 0.012 * np.exp(-(elbow / 0.11) ** 2)))
    around = np.arctan2(z, x)
    hang = crease(np.stack([np.cos(around) * 2.6, y * 1.1, np.sin(around) * 2.6], 1), 0.6)
    out -= coat * ~arm * hang * 0.018 * step_between(1.30, 0.95, y)
    pull = crease(v * V(6, 9, 6) + 40 + 1.2 * noise(v * 7)[:, None], 0.5)  # creases from the straps and the hood
    out -= coat * ~arm * pull * 0.007 * step_between(0.85, 1.05, y)
    # Front flap, press studs, pocket flaps and seams: all part of one skin.
    front = coat & ~arm & (z < -0.02) & (y < 1.45) & (np.abs(n[:, 1]) < 0.8)
    out += front * (1 - step_between(0.020, 0.026, np.abs(x + 0.012))) * 0.0055
    for by in np.arange(0.68, 1.42, 0.118):
        r = np.hypot(x + 0.012, y - by)
        out += front * (1 - step_between(0.006, 0.0095, r)) * 0.0045
    for s in (-1, 1):
        inside = np.minimum(0.062 - np.abs(x - s * 0.115), 0.030 - np.abs(y - (0.985 - 0.12 * np.abs(x - s * 0.115))))
        out += front * step_between(0.0, 0.005, inside) * 0.0060
        below = np.minimum(0.056 - np.abs(x - s * 0.115), 0.075 - np.abs(y - 0.885))
        out += front * step_between(0.0, 0.006, below) * 0.0030
    # A seam down the back of the hood and the coat. The pack between them has a
    # flap, two straps and a pocket, which have grown there too.
    pack = coat & ~arm & (z > 0.075) & (np.abs(x) < 0.17) & (y > 1.10) & (y < 1.53)
    out -= (coat & ~arm & (z > 0.0) & ~pack) * (1 - step_between(0.0, 0.004, np.abs(x))) * 0.003
    behind = pack * step_between(0.15, 0.19, z)
    lip = 1.348 - 1.1 * x * x + 0.012 * (noise(np.stack([x * 30, y * 0, z * 0], 1)) - 0.5)
    out += behind * step_between(lip - 0.005, lip + 0.005, y) * step_between(1.50, 1.44, y) * 0.011
    strap = np.abs(np.abs(x) - 0.072)
    out += behind * step_between(0.0165, 0.0105, strap) * step_between(1.165, 1.185, y) * step_between(1.49, 1.46, y) * 0.0065
    out += behind * np.minimum(step_between(0.023, 0.018, strap), step_between(0.021, 0.016, np.abs(y - 1.295))) * 0.006
    pocket = np.minimum(0.047 - np.abs(x), 0.060 - np.abs(y - 1.245))
    out += behind * step_between(0.0, 0.010, pocket) * 0.010
    cloth = mat == CLOTH
    out += cloth * (rough(v * V(14, 30, 14), 3) - 0.5) * 0.020
    return out


# ---------------------------------------------------------------- small separate parts
def ball(centre, r, rings=10, squash=(1, 1, 1)):
    v, f = [], []
    for i in range(rings + 1):
        for j in range(rings * 2):
            a, b = np.pi * i / rings, np.pi * j / rings
            v.append(np.asarray(centre) + r * V(np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)) * squash)
    m = rings * 2
    for i in range(rings):
        for j in range(m):
            a, b, c, d = i * m + j, i * m + (j + 1) % m, (i + 1) * m + j, (i + 1) * m + (j + 1) % m
            if i > 0: f.append((a, b, d))
            if i < rings - 1: f.append((a, d, c))
    return np.array(v), np.array(f)


def tooth(at, out, up, width, height, depth):
    """A blunt human tooth. `up` points from the gum to the biting edge."""
    v, f = ball((0, 0, 0), 1, 6)
    e = np.sign(v) * np.abs(v) ** 0.55
    e /= np.max(np.abs(e))
    taper = 0.80 + 0.20 * (e[:, 1:2] * 0.5 + 0.5)
    e = e * np.hstack([taper, np.ones_like(taper), taper * (1 - 0.35 * (e[:, 1:2] * 0.5 + 0.5))])
    side = np.cross(up, out)
    M = np.stack([side * width / 2, up * height / 2, out * depth / 2], 1)
    if np.linalg.det(M) < 0:
        f = f[:, ::-1]
    return e @ M.T + at, f


def merge(parts):
    keys = parts[0].keys() - {"faces"}
    count = np.cumsum([0] + [len(p["v"]) for p in parts])
    out = {k: np.concatenate([p[k] for p in parts]) for k in keys}
    out["faces"] = np.concatenate([p["faces"] + o for p, o in zip(parts, count)])
    return out


def rigid(v, f, bone, colour, roughness, shine=0.0, bark=0.0, ao=1.0):
    n = len(v)
    idx = np.zeros((n, 4), int); idx[:, 0] = B[bone]
    w = np.zeros((n, 4)); w[:, 0] = 1
    nrm = normals(v, f)
    return dict(v=v, faces=f, n=nrm, idx=idx, w=w, col=np.tile(colour, (n, 1)), rough=np.full(n, roughness), ao=np.full(n, ao),
                shine=np.full(n, shine), bark=np.full(n, bark), grain=v.copy(), grain_n=nrm.copy())


# ---------------------------------------------------------------- build the pieces
def build_face(at, size, tris, host):
    clay = Clay()
    face(clay, at, size)
    rows = clay.array()
    v, f = mesh_of(rows, (0.0045 if ROUGH else 0.0022) * size)
    v, f = simplify(v, f, tris)
    nrm = slope(rows, v, 0.0015 * size)
    f = f if np.einsum("ij,ij->", nrm[f[:, 0]], np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])) > 0 else f[:, ::-1]
    _, owner = shape_at(rows, v)
    mat = rows[owner, 4].astype(int)
    idx, w = weights_of(rows, v, np.full(NB, 0.008 * size))
    local = (v - at) / size
    ao = shade_of(rows, v, nrm, 0.05 * size)
    # The back half is buried in the head; the edges sink into shadow.
    ao *= 0.3 + 0.7 * step_between(0.02, -0.045, local[:, 2])
    ao *= 0.25 + 0.75 * shade_of(host, v, nrm, 0.13 * size)  # shade from the hood
    part = dict(v=v, faces=f, n=nrm, idx=idx, w=w, col=paint_skin(local, True), rough=np.where(mat == INNER, 0.7, 0.40), ao=ao, shine=np.zeros(len(v)), bark=np.zeros(len(v)), grain=v.copy(), grain_n=nrm.copy())
    parts = [part]
    for x in (-1, 1):  # wet black eyes, far back in the sockets
        ev, ef = ball(np.asarray(at) + (EYE_AT * V(x, 1, 1) + V(0, 0, EYE_DEPTH)) * size, 0.0125 * size, 9)
        parts.append(rigid(ev, ef, "head", hex_colour("#0a0808"), 0.08, shine=1.0))
    return merge(parts)


def build_hiker(tris):
    rows = hiker().array()
    v, f = mesh_of(rows, 0.010 if ROUGH else 0.0045)
    print(f"  hiker clay: {len(f)} triangles")
    soft = np.array([0.012 if n.startswith(("finger", "thumb", "hand", "toes", "foot")) else 0.05 if n in ("chest", "spine1", "spine2", "hips", "neck") else 0.03 for n in BONES])
    idx, w = hiker_weights(rows, v, soft)
    nrm = slope(rows, v, 0.003)
    _, owner = shape_at(rows, v)
    grain, turn = grain_of(v, idx, w, HIKER, HIKER_END)
    # Both sides of the hanging coat move together, or folds would cut through it.
    out = v * V(1, 0, 1) / np.maximum(np.hypot(v[:, 0], v[:, 2]), 1e-3)[:, None]
    hem = (step_between(0.030, 0.014, lump_distance(rows, SKIRT, v)) * (rows[owner, 4] == COAT) * step_between(1.05, 0.95, v[:, 1]))[:, None]
    push = nrm * (1 - hem) + out * hem
    dense = v + push * carve_hiker(v, nrm, rows[owner, 4], grain, idx, w)[:, None]
    dense, f, _ = compact(dense, f)
    dn = normals(dense, f)
    lv, lf = simplify(dense, f, tris, focus=(1.40, 1.56, 1.9))
    tree = cKDTree(dense)
    _, near = tree.query(lv)
    n = dn[near]
    inner = (rows[shape_at(rows, dense)[1], 4] == INNER)[tree.query(lv, k=50)[1]].mean(1)  # soft edges
    _, owner = shape_at(rows, lv)
    mat = rows[owner, 4].astype(int)
    idx, w = hiker_weights(rows, lv, soft)
    grain, turn = grain_of(lv, idx, w, HIKER, HIKER_END)
    col, rough_ = paint_hiker(lv, n, mat, grain, inner)
    ao = shade_of(rows, lv, n, 0.16) * (1 - 0.6 * inner)
    body = dict(v=lv, faces=lf, n=n, idx=idx, w=w, col=col, rough=rough_, ao=ao, shine=np.zeros(len(lv)), bark=np.zeros(len(lv)), grain=grain, grain_n=turn(n))
    return merge([body, build_face(HIKER_FACE, 1.0, 9000, rows)]), rows


def hiker_weights(rows, v, soft):
    """Usual weights, but the skirt of the coat swings with the legs."""
    d, _ = shape_at(rows, v)
    idx, w = weights_of(rows, v, soft)
    skirt = np.array([lump_distance(rows, SKIRT, p) for p in (v,)][0])
    on = step_between(0.030, 0.012, skirt) * step_between(1.02, 0.86, v[:, 1]) * (v[:, 1] > 0.58)
    leg = np.isin(idx[:, 0], [B[n] for n in ("shin_r", "shin_l", "thigh_r", "thigh_l")])
    inside = np.hypot(np.abs(v[:, 0]) - 0.10, v[:, 2]) < 0.086
    on = on * ~(leg & inside)
    right = step_between(-0.13, 0.13, v[:, 0])
    down = step_between(1.0, 0.62, v[:, 1]) * 0.62
    si = np.tile([B["hips"], B["thigh_r"], B["thigh_l"], B["spine1"]], (len(v), 1))
    up = step_between(0.95, 1.12, v[:, 1]) * 0.6
    sw = np.stack([(1 - down) * (1 - up), down * right, down * (1 - right), (1 - down) * up], 1)
    use = on > 0.5
    idx[use], w[use] = si[use], sw[use]
    w /= w.sum(1, keepdims=True)
    return idx, w


@njit(parallel=True, cache=True)
def _kind_distance(rows, kind, P):
    out = np.full(P.shape[0], 1e3)
    for i in prange(P.shape[0]):
        for r in range(rows.shape[0]):
            if int(rows[r, 0]) == kind and rows[r, 1] == 0.0:
                out[i] = min(out[i], lump(rows[r], P[i, 0], P[i, 1], P[i, 2]))
    return out


lump_distance = lambda rows, kind, P: _kind_distance(rows, kind, P)


def build_true(tris, hiker_rows):
    rows = true_form().array()
    v, f = mesh_of(rows, 0.026 if ROUGH else 0.0125)
    print(f"  true form clay: {len(f)} triangles")
    soft = np.array([0.045 if n.startswith(("finger", "thumb")) else 0.16 if n in ("chest", "spine1", "spine2", "hips") else 0.03 if n == "jaw" else 0.10 for n in BONES])
    idx, w = weights_of(rows, v, soft)
    nrm = slope(rows, v, 0.01)
    _, owner = shape_at(rows, v)
    grain, _ = grain_of(v, idx, w, TRUE, TRUE_END)
    mat = rows[owner, 4].astype(int)
    left = coat_left(v, nrm) * np.isin(mat, [HIDE])
    dense = v + nrm * carve_true(v, nrm, mat, grain, left)[:, None]
    dense, f, used = compact(dense, f)
    smooth_n, dense_left, dense_mat = nrm[used], left[used], mat[used]
    dn = normals(dense, f)
    # Cracks are darker than plates: compare each point with the smooth clay.
    depth = np.einsum("ij,ij->i", dense - v[used], smooth_n)
    lv, lf = simplify(dense, f, tris)
    _, near = cKDTree(dense).query(lv)
    n, sn = dn[near], smooth_n[near]
    idx, w = weights_of(rows, lv, soft)
    mat = dense_mat[near]
    _, owner = shape_at(rows, lv)
    strip = rows[owner, 4] == COAT  # hanging strips stay stiff, or a raised arm would stretch them
    idx[strip] = 0
    idx[strip, 0] = rows[owner[strip], 3].astype(int)
    w[strip] = (1, 0, 0, 0)
    grain, turn = grain_of(lv, idx, w, TRUE, TRUE_END)
    col, rough_, bark = paint_true(lv, sn, mat, grain, dense_left[near])
    ao = shade_of(rows, lv, sn, 0.42) * np.clip(1 + np.minimum(depth[near] + 0.004, 0) * 17, 0.25, 1)
    body = dict(v=lv, faces=lf, n=n, idx=idx, w=w, col=col, rough=rough_, ao=ao, shine=np.zeros(len(lv)), bark=bark, grain=grain, grain_n=turn(n))
    fold, fold_n = folded(lv, idx, w, hiker_rows)
    body |= dict(hv=fold, hn=fold_n)

    head = build_face(TRUE_FACE, FACE_SCALE, 6000, rows)
    head |= dict(hv=(head["v"] - TRUE_FACE) / FACE_SCALE + HIKER_FACE, hn=head["n"].copy())
    parts = [body, head]
    # Teeth: human, blunt and too many.
    jaw = TRUE[B["jaw"]]
    arc = lambda t, r: V(np.sin(t) * 0.203 * r, 0, -0.105 - np.cos(t) * 0.262 * r)
    for upper, count in ((True, 16), (False, 15)):
        for i in range(count):
            t = np.radians(-92 + 184 * i / (count - 1))
            out = V(np.sin(t) * 1.1, 0, -np.cos(t)); out /= np.linalg.norm(out)
            wide = 0.047 if abs(t) < 0.5 else 0.040
            tall = rng.uniform(0.080, 0.104) * (1 if abs(t) < 1.0 else 0.8)
            at = jaw + arc(t, 1.0 if upper else 0.985) + V(0, -0.030 if upper else -0.102, 0)
            up = V(rng.normal(0, 0.07), -1 if upper else 1, rng.normal(0, 0.05)); up /= np.linalg.norm(up)
            tv, tf = tooth(at, out, up, wide * rng.uniform(0.9, 1.05), tall, 0.030)
            stain = hex_colour("#7a6c4e") * rng.uniform(0.55, 1.1)
            p = rigid(tv, tf, "head" if upper else "jaw", stain, 0.30, ao=0.9)
            root = np.clip((tv - at) @ up / tall + 0.5, 0, 1)
            p["ao"] = 0.22 + 0.60 * step_between(0.05, 0.6, root)
            p["col"] = mix(hex_colour("#2a1a10") * np.ones_like(p["col"]), p["col"], step_between(0.05, 0.5, root))
            # As the hiker they are shrunk away behind the face.
            p |= dict(hv=np.tile(HIKER_FACE + V(0, -0.03, 0.03), (len(tv), 1)) + (tv - at) * 0.02, hn=p["n"].copy())
            parts.append(p)
    whole = merge(parts)
    _, owner = shape_at(hiker_rows, whole["hv"])
    hm = hiker_rows[owner, 4].astype(int)
    hc, _ = paint_hiker(whole["hv"], whole["hn"], hm, whole["hv"], np.zeros(len(whole["hv"]), bool))
    nb, nh = len(body["v"]), len(head["v"])
    hc[nb:nb + nh] = head["col"]
    whole["hcol"] = hc
    # Written for the true skeleton, so shift by how far each bone travels.
    whole["hv"] = whole["hv"] - np.einsum("nk,nki->ni", whole["w"], (HIKER - TRUE)[whole["idx"]])
    return whole


def folded(v, idx, w, hiker_rows):
    """Finds each point's place on the hiker: same bone, same way round it, out to the hiker's surface."""
    a, b = TRUE[idx], TRUE_END[idx] - TRUE[idx]
    lt = np.linalg.norm(b, axis=2, keepdims=True)
    d = b / lt
    rel = v[:, None] - a
    t = np.sum(rel * d, 2, keepdims=True)
    side = rel - d * t
    ha, hb = HIKER[idx], HIKER_END[idx] - HIKER[idx]
    lh = np.linalg.norm(hb, axis=2, keepdims=True)
    along = np.clip(t / lt, -0.1, 1.05) * lh
    axis = np.einsum("nk,nki->ni", w, ha + hb / lh * along)
    shrink = lh / lt
    guess = np.einsum("nk,nki->ni", w, ha + hb / lh * along + side * shrink * 1.2)
    ray = guess - axis
    far = np.linalg.norm(ray, axis=1, keepdims=True)
    ray = ray / np.maximum(far, 1e-9)
    # Walk outwards to the last skin within reach.
    limit = np.clip(far[:, 0] * 2.2, 0.03, 0.24)
    best = np.minimum(far[:, 0], limit)
    found = np.zeros(len(v), bool)
    for s in np.linspace(1, 0, 60):
        q = axis + ray * (limit * s)[:, None]
        inside = shape_at(hiker_rows, q)[0] < 0
        new = inside & ~found
        best[new] = (limit * s)[new]
        found |= new
    p = axis + ray * best[:, None]
    n = slope(hiker_rows, p, 0.004)
    p = p - n * np.clip(shape_at(hiker_rows, p)[0], -0.03, 0.03)[:, None]
    return p, n


# ---------------------------------------------------------------- writing the file
def pack(pieces):
    """A small header in JSON, then plain arrays, each starting on a multiple of 4."""
    header = {"bones": [{"name": n, "parent": PARENT[i], "hiker": HIKER[i].round(5).tolist(), "true": TRUE[i].round(5).tolist()} for i, n in enumerate(BONES)],
              "tips": {"hiker": HIKER_END.round(5).tolist(), "true": TRUE_END.round(5).tolist()},
              "face": {"hiker": HIKER_FACE.tolist(), "true": TRUE_FACE.tolist(), "scale": FACE_SCALE}, "meshes": {}}
    blob = b""

    def put(array):
        nonlocal blob
        start = len(blob)
        blob += array.tobytes()
        blob += b"\0" * (-len(blob) % 4)
        return {"at": start, "length": int(array.size), "type": str(array.dtype)}

    s16 = lambda a, scale: np.clip(np.round(a / scale * 32767), -32767, 32767).astype(np.int16)
    s8 = lambda a: np.clip(np.round(a * 127), -127, 127).astype(np.int8)
    u8 = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
    four = lambda a, fill=0: np.hstack([a, np.full((len(a), 1), fill, a.dtype)])
    for name, m in pieces.items():
        order = visit_order(m["faces"], len(m["v"]))
        m = {k: (order[1][m["faces"]] if k == "faces" else a[order[0]]) for k, a in m.items()}
        scale = float(max(np.abs(m["v"]).max(), np.abs(m["hv"]).max() if "hv" in m else 0, np.abs(m["grain"]).max()) * 1.001)
        ww = np.round(m["w"] * 255).astype(int)
        ww[:, 0] += 255 - ww.sum(1)

        def unit(a):  # a normal of no length would turn the whole picture black
            a = np.where(np.linalg.norm(a, axis=1, keepdims=True) > 1e-6, a, V(0, 1, 0))
            return a / np.linalg.norm(a, axis=1, keepdims=True)

        entry = {
            "scale": scale, "vertices": len(m["v"]), "triangles": len(m["faces"]),
            "index": put(m["faces"].ravel().astype(np.uint16 if len(m["v"]) < 65536 else np.uint32)),
            "position": put(four(s16(m["v"], scale))), "normal": put(four(s8(unit(m["n"])))),
            "skinIndex": put(m["idx"].astype(np.uint8)), "skinWeight": put(ww.astype(np.uint8)),
            "color": put(np.hstack([u8(np.sqrt(np.clip(m["col"], 0, 1))), u8(m["ao"])[:, None]])),
            "aSurface": put(np.stack([u8(m["rough"]), u8(m["bark"]), u8(m["shine"]), u8(m["ao"] * 0)], 1)),
            "aGrain": put(four(s16(m["grain"], scale))), "aGrainNormal": put(four(s8(unit(m["grain_n"])))),
        }
        if "hv" in m:
            entry["aFold"] = put(four(s16(m["hv"], scale)))
            entry["aFoldNormal"] = put(four(s8(unit(m["hn"]))))
            entry["aFoldColor"] = put(four(u8(np.sqrt(np.clip(m["hcol"], 0, 1))), 255))
        header["meshes"][name] = entry
        print(f"  {name}: {entry['vertices']} points, {entry['triangles']} triangles")
    head = json.dumps(header, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(struct.pack("<4sI", b"MIMC", len(head)) + head + blob)
    print(f"Wrote {OUT} ({OUT.stat().st_size / 1e6:.2f} MB)")


def visit_order(faces, count):
    """Puts points in the order the triangles use them, which draws faster and packs smaller."""
    _, first = np.unique(faces.ravel(), return_index=True)
    order = faces.ravel()[np.sort(first)]
    order = np.r_[order, np.setdiff1d(np.arange(count), order)]
    back = np.empty(count, int)
    back[order] = np.arange(count)
    return order, back


if __name__ == "__main__":
    print("Sculpting the hiker")
    walker, clay = build_hiker(12000 if ROUGH else 30000)
    print("Sculpting the true form")
    giant = build_true(20000 if ROUGH else 50000, clay)
    pack({"hiker": walker, "true": giant})
