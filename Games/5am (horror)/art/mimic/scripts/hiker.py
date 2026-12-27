"""hiker.py
@version 4.0.0

Shapes for the lost hiker: 1.78 m, a yellow raincoat with the hood up, an old
rucksack, rubber boots. The hands have three fingers and a thumb. It got the clothes
right and the person nearly right.
"""
import numpy as np

import true_form as T
from clay import Clay, Field, along, compact, curve, largest, unit
from noise import between, perlin
from skeleton import ARM, B, HIKER, HIKER_END, HIKER_FACE, V

FRONT, BACK, UP = V(0, 0, -1), V(0, 0, 1), V(0, 1, 0)
J = lambda n: HIKER[B[n]]
E = lambda n: HIKER_END[B[n]]
SIDES = (("_r", 1), ("_l", -1))
HEM, NECKLINE = 0.565, 1.482
WIDE, SLACK = 0.07, 0.15


def mannequin():
    """What the clothes hang on. Nobody sees it."""
    c = Clay()
    c.egg("chest", (0, 1.330, 0.004), (0.150, 0.150, 0.098), 0.05)
    c.egg("spine1", (0, 1.130, 0.004), (0.130, 0.150, 0.090), 0.06)
    c.egg("hips", (0, 0.940, 0.006), (0.150, 0.120, 0.105), 0.06)
    c.tube("neck", [(0, 1.40, 0.012), (0, 1.56, 0.012)], 0.056, 0.03)
    for s, x in SIDES:
        f = V(x, 1, 1)
        c.tube("clav" + s, [V(0.03, 1.432, 0.004) * f, V(0.165, 1.418, 0.0) * f], [0.056, 0.057], 0.05)
        c.tube("upper" + s, [J("upper" + s), J("fore" + s)], [0.054, 0.044], 0.04)
        c.tube("fore" + s, [J("fore" + s), J("hand" + s)], [0.045, 0.031], 0.02)
        c.tube("thigh" + s, [J("thigh" + s), J("shin" + s)], [0.080, 0.078], 0.03)
        c.tube("shin" + s, [J("shin" + s), J("foot" + s)], [0.078, 0.055], 0.02)
    return c


def skull():
    c = Clay()
    c.egg("head", (0, 1.655, 0.012), (0.079, 0.090, 0.100), 0.02)
    c.egg("head", (0, 1.585, 0.005), (0.066, 0.085, 0.082), 0.02)
    return c


def coat_sheet():
    """The raincoat as a tailor would see it on a stand: cut wide, before it hangs."""
    c = Clay()
    rings = [(1.44, 0.110, 0.080, 0.004), (1.39, 0.180, 0.116, 0.004), (1.30, 0.186, 0.134, 0.004), (1.15, 0.184, 0.140, 0.004), (1.00, 0.194, 0.152, 0.004), (0.80, 0.212, 0.176, 0.006), (0.50, 0.238, 0.208, 0.008)]
    y0, y1 = 0.42, 1.44
    ys = np.linspace(y0, y1, 64)
    for y in ys:
        q = [np.interp(-y, [-r[0] for r in rings], [r[k] for r in rings]) for k in (1, 2, 3)]
        c.egg("spine1", (0, y, q[2]), (q[0], 0.060, q[1]), 0.012)
    for s, x in SIDES:
        f, D = V(x, 1, 1), ARM * V(x, 1, 1)
        c.tube("clav" + s, [V(0.06, 1.446, 0.004) * f, V(0.160, 1.418, 0.002) * f], [0.066, 0.075], 0.05)
        c.tube("upper" + s, [J("upper" + s) - D * 0.01, J("fore" + s), J("hand" + s) + D * 0.10], [0.082, 0.070, 0.060], 0.045)
    c.tube("neck", [(0, 1.40, 0.008), (0, 1.62, 0.010)], [0.080, 0.079], 0.030)
    lo, hi = c.bounds()
    v, f = Field(lo, hi, 0.0130).add(c).mesh()
    keep = (v[:, 1] > HEM) & ((v[:, 1] < NECKLINE) | (np.hypot(v[:, 0], v[:, 2] - 0.008) > 0.104))
    for s, x in SIDES:
        keep &= ((v - J("hand" + s)) @ (ARM * V(x, 1, 1)) < 0.012) | (np.abs(v[:, 0]) < 0.33) | (np.sign(v[:, 0]) != x)
    v, f = largest(*compact(v, f[keep[f].all(1)]))
    # Straight edges.
    from cloth import borders
    b = borders(f)
    for _ in range(5):
        s, n = np.zeros_like(v), np.zeros(len(v))
        for i, j in ((0, 1), (1, 0)):
            np.add.at(s, b[:, i], v[b[:, j]]); np.add.at(n, b[:, i], 1)
        on = n > 0
        v[on] = v[on] * 0.5 + s[on] / n[on][:, None] * 0.5
    rim = np.unique(borders(f))
    v[rim[np.abs(v[rim, 1] - HEM) < 0.02], 1] = HEM
    v[rim[(np.abs(v[rim, 1] - NECKLINE) < 0.02) & (np.abs(v[rim, 0]) < 0.12)], 1] = NECKLINE
    return v, f


def coat_weights(v, f):
    """The coat follows the body under it; its skirt swings with the legs."""
    from clay import four, owners
    from lowpoly import full, spread_weights
    _, bone = owners(mannequin().items, v)
    w = np.exp(-(bone - bone.min(1, keepdims=True)) / 0.020)
    for a in ("spine1", "hips", "chest", "neck"):
        pass
    w[:, [B[n + s] for n in ("thigh", "shin", "foot", "toes") for s in ("_r", "_l")]] = 0
    # A spine of four bones instead of the two lumps the mannequin has.
    trunk = w[:, [B[n] for n in ("hips", "spine1", "spine2", "chest")]].sum(1)
    y = v[:, 1]
    up = np.stack([between(1.10, 0.98, y), between(0.98, 1.10, y) * between(1.22, 1.12, y), between(1.12, 1.22, y) * between(1.34, 1.24, y), between(1.24, 1.34, y)], 1)
    for k, n in enumerate(("hips", "spine1", "spine2", "chest")):
        w[:, B[n]] = trunk * up[:, k]
    w /= w.sum(1, keepdims=True)
    w = spread_weights(w, v, f, np.full(len(v), 0.030))
    arm = w[:, [B[n + s] for n in ("upper", "fore", "hand") for s in ("_r", "_l")]].sum(1)
    down = between(0.98, 0.77, y) * (arm < 0.3)
    right = between(-0.06, 0.06, v[:, 0])  # each half goes with its own leg, or a knee pokes through
    w *= (1 - down)[:, None]
    w[:, B["thigh_r"]] += down * right
    w[:, B["thigh_l"]] += down * (1 - right)
    return four(w)


def flare(v, idx, w):
    """Gives the skirt of the coat room for a step: out in front, a little behind and at the sides."""
    arm = (w * np.isin(idx, [B[n + s] for n in ("upper", "fore", "hand") for s in ("_r", "_l")])).sum(1)
    t = between(1.0, 0.57, v[:, 1]) * (arm < 0.3)
    front = between(0.03, -0.05, v[:, 2])
    out = v.copy()
    out[:, 2] += t * (0.045 * (1 - front) - 0.070 * front * between(0.20, 0.12, np.abs(v[:, 0])))
    out[:, 0] *= 1 + 0.035 * t
    return out


def coat_cut(v):
    """The same cloth lying flat on the tailor's table: the sleeves are longer than
    the arms, and there is more round the hem than there is body."""
    out = v.copy()
    y = v[:, 1]
    sleeve = np.zeros(len(v), bool)
    for s, x in SIDES:
        sleeve |= ((v - J("upper" + s)) @ (ARM * V(x, 1, 1)) > 0.03) & (np.abs(v[:, 0]) > 0.19) & ((v - J("upper" + s)) @ V(0.8 * x, 0.6, 0) > -0.085)
    wide = 1 + WIDE * between(1.35, 0.85, y) * ~sleeve
    out[:, 0] *= wide
    out[:, 2] *= wide
    for s, x in SIDES:
        D = ARM * V(x, 1, 1)
        t = (v - J("upper" + s)) @ D
        on = between(0.02, 0.10, t) * (np.sign(v[:, 0]) == x) * between(0.17, 0.22, np.abs(v[:, 0]))
        out += D * (SLACK * sleeve * np.clip(t - 0.04, 0, None) * on)[:, None]
    return out


def hood_sheet():
    """The hood, a separate piece, so the head can turn further than a head should."""
    c = Clay()
    c.egg("head", (0, 1.652, 0.016), (0.116, 0.142, 0.142), 0.03, turn=(-8, 0, 0))
    c.egg("head", (0, 1.660, -0.060), (0.106, 0.130, 0.090), 0.05)
    c.tube("head", [(0, 1.735, 0.060), (0, 1.742, 0.125)], [0.070, 0.034], 0.07)
    c.tube("head", [(0, 1.57, 0.014), (0, 1.47, 0.012)], [0.110, 0.108], 0.05)
    lo, hi = c.bounds()
    v, f = Field(lo, hi, 0.0095).add(c).mesh()
    y, z = v[:, 1], v[:, 2]
    # The opening leans forward at the top; below the chin the two sides meet.
    front = -0.098 - 0.052 * between(1.63, 1.75, y) + 0.010 * between(1.60, 1.53, y)
    keep = ~((z < front) & (y > 1.514)) & (y > 1.480)
    v, f = largest(*compact(v, f[keep[f].all(1)]))
    from cloth import borders
    b = borders(f)
    for _ in range(6):
        s, n = np.zeros_like(v), np.zeros(len(v))
        for i, j in ((0, 1), (1, 0)):
            np.add.at(s, b[:, i], v[b[:, j]]); np.add.at(n, b[:, i], 1)
        on = n > 0
        v[on] = v[on] * 0.5 + s[on] / n[on][:, None] * 0.5
    return v, f


def neck():
    c = Clay()
    c.tube("neck", curve([(0, 1.420, 0.018), (0, 1.500, 0.014), (0, 1.560, 0.006), (0, 1.60, 0.004)], 10), np.linspace(0.056, 0.049, 10), 0.02, T.SKIN)
    for x in (-1, 1):
        c.tube("neck", curve([(x * 0.050, 1.595, 0.018), (x * 0.036, 1.530, -0.024), (x * 0.014, 1.462, -0.036)], 9), 0.0095, 0.012, T.SKIN)
    c.egg("neck", (0, 1.520, -0.040), (0.009, 0.013, 0.010), 0.014, T.SKIN)
    c.tube("neck", [(0, 1.555, -0.040), (0, 1.450, -0.036)], 0.012, 0.012, T.SKIN)
    return c


def hand(s, x):
    """Too long, with one finger missing that was never there."""
    c = Clay()
    f = V(x, 1, 1)
    D, out = ARM * f, V(0.8 * x, 0.6, 0)
    W = J("hand" + s)
    m = along(W, W + D, BACK)
    c.box("fore" + s, W - D * 0.045, (0.0175, 0.060, 0.0235), 0.017, 0.01, T.SKIN, m=m)
    c.box("hand" + s, W + D * 0.012, (0.0145, 0.026, 0.0235), 0.013, 0.018, T.SKIN, m=m)
    c.box("hand" + s, W + D * 0.050, (0.0118, 0.038, 0.0345), 0.0110, 0.018, T.SKIN, m=m)
    c.egg("hand" + s, W + D * 0.038 + FRONT * 0.022 - out * 0.007, (0.0125, 0.030, 0.0135), 0.012, T.SKIN, m=m)
    c.egg("hand" + s, W + D * 0.044 + BACK * 0.024 - out * 0.007, (0.0100, 0.032, 0.0110), 0.012, T.SKIN, m=m)
    c.egg("fore" + s, W + out * 0.012 + BACK * 0.017 - D * 0.012, (0.0068, 0.0085, 0.0075), 0.010, T.SKIN)
    for q, name in enumerate(("finger0", "finger1", "finger2", "thumb")):
        a, b, e = J(name + "a" + s), J(name + "b" + s), E(name + "b" + s)
        d, d2 = unit(b - a), unit(e - b)
        r = (0.0093, 0.0097, 0.0088, 0.0103)[q]
        if name != "thumb":
            c.tube("hand" + s, curve([W + out * 0.0115 + BACK * (a[2] - W[2]) * 0.40, (a + W) / 2 + out * 0.0118, a + out * 0.0072], 7), np.linspace(0.0024, 0.0034, 7), 0.0045, T.SKIN)
        c.egg(name + "a" + s, a + out * 0.0022, (r * 1.18, r * 1.25, r * 1.12), 0.008, T.SKIN, m=along(a, b, BACK))
        mid = a + (b - a) * 0.5
        c.tube(name + "a" + s, [a, mid - out * 0.0006, b], [r, r * 0.88, r * 0.92], 0.007, T.SKIN)
        c.egg(name + "b" + s, b + out * 0.0014, (r * 1.02, r * 1.02, r * 1.00), 0.004, T.SKIN)
        # The last part has a joint of its own that the bones do not know about.
        k = b + (e - b) * 0.46
        c.tube(name + "b" + s, [b, k - d2 * 0.010, k], [r * 0.90, r * 0.80, r * 0.85], 0.004, T.SKIN)
        c.egg(name + "b" + s, k + out * 0.0010, (r * 0.90, r * 0.86, r * 0.88), 0.003, T.SKIN)
        tip = e - d2 * r * 0.35
        c.tube(name + "b" + s, [k, tip - out * 0.0008], [r * 0.82, r * 0.70], 0.004, T.SKIN)
        c.egg(name + "b" + s, tip - d2 * 0.004 - out * 0.0030, (r * 0.48, r * 0.95, r * 0.62), 0.004, T.SKIN, m=along(b, e, BACK))
        nail = along(b, e, BACK)
        c.box(name + "b" + s, tip - d2 * 0.0034 + out * r * 0.52, (0.0011, 0.0062, r * 0.46), 0.0010, 0.0010, T.TOOTH, m=nail)
        for at, over in ((a + d * 0.0, 1.13), (b, 1.02), (k, 0.90)):  # creases over the joints
            if name == "thumb" and over > 1.1:
                continue
            for o in (-0.0022, 0.0022):
                c.tube(name + "b" + s, [at + d * o + out * r * over + BACK * r * 0.6, at + d * o + out * r * (over + 0.10), at + d * o + out * r * over - BACK * r * 0.6], 0.0006, 0.0014, T.SKIN, True)
    return c


def legs():
    """Wet trousers pushed into rubber boots."""
    c = Clay()
    for s, x in SIDES:
        f = V(x, 1, 1)
        H, K, A, Q = (J(n + s) for n in ("thigh", "shin", "foot", "toes"))
        c.tube("thigh" + s, [H + V(0, -0.16, 0.018), K + V(0, 0.11, 0.010), K + V(0, 0.02, 0)], [0.046, 0.054, 0.068], 0.02, T.CLOTH)
        c.tube("shin" + s, [K + V(0, 0.02, 0), K + V(0.001 * x, -0.12, 0.004)], [0.072, 0.069], 0.02, T.CLOTH)
        c.tube("shin" + s, [K + V(0.002 * x, -0.105, 0.004), K + V(0.002 * x, -0.135, 0.005)], [0.077, 0.074], 0.012, T.CLOTH)  # bunched over the boot
        top = 0.345
        c.tube("shin" + s, [V(A[0], top, 0.004), V(A[0], 0.20, 0.018), A + V(0, 0.02, 0.006)], [0.0665, 0.0580, 0.0500], 0.004, T.BOOT)
        c.tube("shin" + s, [V(A[0], top - 0.004, 0.004), V(A[0], top + 0.002, 0.004)], [0.0695, 0.0695], 0.003, T.BOOT)
        c.egg("foot" + s, A + V(0, -0.030, 0.012), (0.0455, 0.060, 0.065), 0.03, T.BOOT)
        c.egg("foot" + s, A + V(0.002 * x, -0.036, -0.062), (0.0445, 0.046, 0.080), 0.035, T.BOOT)
        c.egg("toes" + s, Q + V(0.001 * x, 0.012, -0.036), (0.0490, 0.036, 0.068), 0.03, T.BOOT)
        c.box("foot" + s, A + V(0.001 * x, -0.0745, 0.024), (0.0455, 0.021, 0.056), 0.012, 0.004, T.BOOT)  # heel
        c.box("foot" + s, A + V(0.002 * x, -0.0840, -0.075), (0.0490, 0.0115, 0.075), 0.008, 0.004, T.BOOT)
        c.egg("toes" + s, Q + V(0.001 * x, -0.0215, -0.042), (0.0545, 0.0130, 0.072), 0.006, T.BOOT)
        for z in np.arange(-0.170, 0.075, 0.019):  # tread
            c.box("foot" + s if z > -0.09 else "toes" + s, V(A[0] + 0.002 * x, 0.0, z), (0.07, 0.0055, 0.0045), 0.001, 0.001, T.BOOT, True)
    c.box("hips", (0, -1.0, 0), (1, 1, 1), 0.001, 0.002, T.BOOT, True)
    return c


CANVAS, WEB, ROLL, METAL = 20, 21, 22, 23


def pack():
    """An old canvas rucksack with a mat rolled up under it."""
    c = Clay()
    c.box("chest", (0, 1.240, 0.222), (0.136, 0.175, 0.068), 0.052, 0.01, CANVAS, turn=(-3, 0, 0))
    c.egg("chest", (0, 1.200, 0.262), (0.128, 0.150, 0.062), 0.05, CANVAS)
    c.box("chest", (0, 1.150, 0.315), (0.088, 0.082, 0.030), 0.026, 0.010, CANVAS, turn=(-4, 0, 0))  # pocket
    c.box("chest", (0, 1.206, 0.327), (0.092, 0.028, 0.026), 0.018, 0.004, CANVAS, turn=(-10, 0, 0))
    for x in (-1, 1):
        c.box("chest", (x * 0.148, 1.140, 0.232), (0.026, 0.075, 0.042), 0.022, 0.012, CANVAS)
    c.box("chest", (0, 1.408, 0.226), (0.142, 0.030, 0.082), 0.026, 0.006, CANVAS, turn=(5, 0, 0))  # lid
    c.box("chest", (0, 1.372, 0.300), (0.132, 0.040, 0.012), 0.010, 0.010, CANVAS, turn=(-8, 0, 0))
    c.tube("chest", [(-0.178, 1.022, 0.232), (0.178, 1.022, 0.232)], [0.058, 0.058], 0.004, ROLL)
    for x in (-1, 1):
        c.tube("chest", curve([(x * 0.062, 1.440, 0.215), (x * 0.063, 1.415, 0.306), (x * 0.064, 1.345, 0.318), (x * 0.064, 1.262, 0.331)], 14), 0.0052, 0.003, WEB)
        ring = [V(x * 0.095, 1.022 + 0.0605 * np.sin(a), 0.232 + 0.0605 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 22)]
        c.tube("chest", ring, 0.0055, 0.003, WEB)
        c.box("chest", (x * 0.064, 1.300, 0.326), (0.0125, 0.0095, 0.0040), 0.002, 0.001, METAL)
    c.tube("chest", curve([(-0.045, 1.436, 0.160), (-0.030, 1.462, 0.150), (0.030, 1.462, 0.150), (0.045, 1.436, 0.160)], 12), 0.0065, 0.004, WEB)  # loop to carry it by
    return c


def strap_lines():
    """Where the straps run, before they are laid on the coat: points and which way is out."""
    out = []
    for x in (-1, 1):
        out.append(curve([V(x * 0.060, 1.425, 0.150), V(x * 0.074, 1.475, 0.075), V(x * 0.084, 1.485, 0.0), V(x * 0.098, 1.420, -0.100), V(x * 0.108, 1.320, -0.140), V(x * 0.128, 1.215, -0.130), V(x * 0.172, 1.120, -0.060), V(x * 0.186, 1.080, 0.040), V(x * 0.150, 1.060, 0.130)], 80))
    out.append(curve([V(-0.106, 1.312, -0.145), V(0, 1.318, -0.160), V(0.106, 1.312, -0.145)], 30))
    return out
