"""true_form.py
@version 3.0.0

The giant: about 12 feet of wet bark, root and muscle, with a face far too small
for it. This file is only its shape. Everything is built on the resting skeleton,
arms down and out, except the jaw, which is modelled open and closed afterwards.
"""
import numpy as np

from clay import Clay, Field, along, curve, four, largest, normals, owners, refine, turn_matrix, unit
from noise import between, cells, fbm, perlin, ridge, warp
from skeleton import ARM, B, TRUE, TRUE_END, TRUE_FACE, V, grain_of

HIDE, COAT, CLOTH, BOOT, SKIN, GUM, TOOTH, EYE, WOOD, INNER, FLESH, FUNGUS = range(12)
FRONT, BACK, UP = V(0, 0, -1), V(0, 0, 1), V(0, 1, 0)
J = lambda n: TRUE[B[n]]
E = lambda n: TRUE_END[B[n]]
JAW_OPEN = 24.0  # degrees


def jaw_turn(angle=JAW_OPEN):
    a = np.radians(-angle)
    return np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])


def body(c, rng):
    # ---------------------------------------------------------- trunk
    c.egg("hips", (0, 1.80, 0.07), (0.45, 0.31, 0.34), 0.10)
    c.tube("spine1", [(0, 1.92, 0.06), (0, 2.27, 0.05)], [0.355, 0.335], 0.14)
    c.tube("spine2", [(0, 2.27, 0.05), (0, 2.58, 0.07)], [0.34, 0.42], 0.14)
    c.egg("chest", (0, 2.80, 0.09), (0.60, 0.56, 0.45), 0.16)
    c.egg("chest", (0, 3.02, 0.10), (0.70, 0.36, 0.40), 0.14)
    for x in (-1, 1):
        f = V(x, 1, 1)
        # Chest: two slabs with a deep furrow between them.
        c.belly("chest", V(0.07, 2.84, -0.36) * f, V(0.70, 3.10, -0.10) * f, 0.235, 0.150, V(0.25 * x, 0.10, -1), 0.07)
        c.belly("chest", V(0.10, 3.02, -0.32) * f, V(0.62, 3.22, -0.10) * f, 0.14, 0.12, V(0.2 * x, 0.35, -1), 0.06)
        # Neck to shoulder.
        c.belly("chest", V(0.06, 3.52, 0.10) * f, V(0.72, 3.27, 0.10) * f, 0.21, 0.17, V(0.2 * x, 1, 0.25), 0.10)
        # Down the flank to the waist.
        c.belly("chest", V(0.68, 3.04, 0.17) * f, V(0.27, 2.10, 0.19) * f, 0.23, 0.155, V(x, 0, 0.55), 0.09)
        c.belly("spine1", V(0.40, 2.52, -0.05) * f, V(0.33, 1.88, -0.07) * f, 0.17, 0.13, V(x, 0, -0.3), 0.08)
        # Ribs, from the breastbone down and round the flank. The belly is sunk under them.
        for k in range(5):
            y = 2.735 - 0.105 * k
            line = curve([V(0.05 + 0.012 * k, y, -0.395 + 0.012 * k) * f, V(0.27, y - 0.055, -0.385 + 0.030 * k) * f, V(0.485 - 0.026 * k, y + 0.02, -0.17 + 0.012 * k) * f, V(0.535 - 0.035 * k, y + 0.13, 0.10) * f], 10)
            c.tube("chest" if k < 2 else "spine2", line, np.linspace(0.050, 0.036, 10), 0.045)
        c.belly("spine1", V(0.10, 2.34, -0.285) * f, V(0.09, 1.86, -0.270) * f, 0.105, 0.070, FRONT, 0.06)
        c.egg("hips", V(0.24, 1.86, -0.22) * f, (0.16, 0.16, 0.11), 0.08, turn=(0, 0, 30 * x))
        # Seat.
        c.egg("hips", V(0.23, 1.74, 0.27) * f, (0.24, 0.27, 0.22), 0.08)
        # Shoulder blade.
        c.egg("chest", V(0.42, 2.98, 0.42) * f, (0.21, 0.29, 0.10), 0.09, turn=(12, 18 * x, -14 * x))
    # The hump, where the pack was. Bigger on its right.
    c.egg("chest", (0.10, 3.16, 0.36), (0.52, 0.39, 0.36), 0.16)
    c.egg("chest", (0.27, 3.33, 0.33), (0.27, 0.22, 0.26), 0.12)
    c.egg("chest", (-0.23, 3.10, 0.50), (0.27, 0.26, 0.21), 0.12)
    c.egg("spine2", (0.02, 2.62, 0.38), (0.33, 0.36, 0.17), 0.12)

    for s, x in (("_r", 1), ("_l", -1)):
        f = V(x, 1, 1)
        D, out = ARM * f, V(0.8 * x, 0.6, 0)
        S, El, W = J("upper" + s), J("fore" + s), J("hand" + s)
        big = 1.12 if x > 0 else 1.20  # the left arm is a little heavier
        # ------------------------------------------------------ upper arm
        c.egg("clav" + s, V(0.52, 3.16, 0.09) * f, (0.32, 0.23, 0.28), 0.12)
        c.tube("upper" + s, [S, El], [0.260, 0.215], 0.12)
        c.belly("upper" + s, S + V(-0.20 * x, 0.14, -0.17), S + D * 0.54 + out * 0.10 + FRONT * 0.10, 0.155 * big, 0.150, V(0.5 * x, 0.35, -1), 0.05)
        c.belly("upper" + s, S + V(-0.13 * x, 0.25, 0.01), S + D * 0.60 + out * 0.125, 0.185 * big, 0.165, out, 0.05)
        c.belly("upper" + s, S + V(-0.20 * x, 0.14, 0.20), S + D * 0.54 + out * 0.10 + BACK * 0.11, 0.155 * big, 0.150, V(0.5 * x, 0.35, 1), 0.05)
        c.belly("upper" + s, S + D * 0.24 + FRONT * 0.11 - out * 0.05, S + D * 1.00 + FRONT * 0.12 - out * 0.03, 0.115 * big, 0.155 * big, V(-0.3 * x, 0, -1), 0.05)
        c.belly("upper" + s, S + D * 0.26 + FRONT * 0.12 + out * 0.06, S + D * 0.98 + FRONT * 0.11 + out * 0.05, 0.110 * big, 0.145 * big, V(0.3 * x, 0, -1), 0.04)
        c.belly("upper" + s, S + D * 0.12 + BACK * 0.13 + out * 0.07, S + D * 0.86 + BACK * 0.12 + out * 0.07, 0.125 * big, 0.155 * big, V(0.4 * x, 0.2, 1), 0.05)
        c.belly("upper" + s, S + D * 0.14 + BACK * 0.12 - out * 0.08, S + D * 0.96 + BACK * 0.10 - out * 0.06, 0.125 * big, 0.150 * big, V(-0.4 * x, -0.2, 1), 0.05)
        # ------------------------------------------------------ elbow and forearm
        c.egg("fore" + s, El + BACK * 0.150 + D * 0.01, (0.105, 0.115, 0.085), 0.06)
        c.egg("fore" + s, El + out * 0.150 + BACK * 0.02, (0.085, 0.10, 0.10), 0.07)
        c.egg("fore" + s, El - out * 0.150 + BACK * 0.02, (0.085, 0.10, 0.10), 0.07)
        c.tube("fore" + s, [El, W], [0.220, 0.172], 0.10)
        c.belly("fore" + s, El - D * 0.24 + out * 0.09 + FRONT * 0.09, El + D * 0.72 + out * 0.03 + FRONT * 0.10, 0.145 * big, 0.155 * big, V(0.6 * x, 0.2, -1), 0.05)
        c.belly("fore" + s, El - D * 0.06 + out * 0.15 + BACK * 0.04, El + D * 0.86 + out * 0.085 + BACK * 0.02, 0.165 * big, 0.150 * big, out, 0.05)
        c.belly("fore" + s, El - D * 0.02 - out * 0.13 + FRONT * 0.02, El + D * 0.90 - out * 0.06 + FRONT * 0.01, 0.185 * big, 0.155 * big, -out, 0.05)
        c.tube("fore" + s, curve([El + BACK * 0.17, El + D * 0.5 + BACK * 0.185 + out * 0.03, W + BACK * 0.115 + out * 0.03], 7), np.linspace(0.07, 0.055, 7), 0.06)
        c.egg("fore" + s, W + out * 0.075 + BACK * 0.105 - D * 0.02, (0.075, 0.085, 0.075), 0.06)
        # ------------------------------------------------------ hand
        across = along(W, W + D, BACK)
        c.box("hand" + s, W + D * 0.205, (0.092, 0.205, 0.195), 0.085, 0.09, m=across)
        c.egg("hand" + s, W + D * 0.15 + FRONT * 0.135 - out * 0.050, (0.095, 0.165, 0.105), 0.06, m=across)
        c.egg("hand" + s, W + D * 0.19 + BACK * 0.140 - out * 0.045, (0.080, 0.170, 0.085), 0.06, m=across)
        for q, name in enumerate(("finger0", "finger1", "finger2", "thumb")):
            a, b, e = J(name + "a" + s), J(name + "b" + s), E(name + "b" + s)
            tip = unit(e - b)
            thumb = name == "thumb"
            r = 0.078 if thumb else (0.074, 0.078, 0.070)[q]
            if not thumb:
                c.tube("hand" + s, curve([W + out * 0.085 + BACK * (a[2] - W[2]) * 0.45, a * 0.5 + W * 0.5 + out * 0.095, a + out * 0.045], 6), np.linspace(0.026, 0.034, 6), 0.035)
            c.egg(name + "a" + s, a + out * 0.022, (r * 1.14, r * 1.22, r * 1.10), 0.045, m=along(a, b, BACK))
            c.tube(name + "a" + s, [a - tip * 0.04, a + (b - a) * 0.5, b], [r * 1.0, r * 0.90, r * 0.90], 0.030)
            c.egg(name + "b" + s, b + out * 0.014, (r * 1.08, r * 1.08, r * 1.04), 0.028, m=along(a, b, BACK))
            c.tube(name + "b" + s, [b, b + (e - b) * 0.55, e], [r * 0.88, r * 0.76, r * 0.60], 0.022)
            c.egg(name + "b" + s, b + (e - b) * 0.72 - out * 0.022, (r * 0.62, r * 0.95, r * 0.66), 0.03, m=along(b, e, BACK))
            claw = curve([e - tip * 0.050 + out * 0.026, e + tip * 0.045 + out * 0.012, e + tip * 0.125 - out * 0.050, e + tip * 0.165 - out * 0.115], 8)
            c.tube(name + "b" + s, claw, np.array([0.036, 0.040, 0.037, 0.032, 0.025, 0.018, 0.011, 0.005]), 0.010, WOOD)
        # ------------------------------------------------------ legs
        H, K, A, T = J("thigh" + s), J("shin" + s), J("foot" + s), J("toes" + s)
        c.tube("thigh" + s, [H, K], [0.290, 0.225], 0.12)
        c.belly("thigh" + s, H + V(0.02 * x, 0.06, -0.19), K + V(0.01 * x, 0.08, -0.15), 0.165, 0.150, FRONT, 0.05)
        c.belly("thigh" + s, H + V(0.17 * x, 0.06, -0.05), K + V(0.13 * x, 0.12, -0.07), 0.180, 0.165, V(x, 0, -0.4), 0.05)
        c.belly("thigh" + s, H + V(-0.10 * x, -0.20, -0.14), K + V(-0.12 * x, 0.02, -0.10), 0.145, 0.150, V(-0.5 * x, 0, -1), 0.05)
        c.belly("thigh" + s, H + V(-0.17 * x, 0.02, 0.04), K + V(-0.10 * x, 0.14, 0.04), 0.150, 0.150, V(-x, 0, 0.2), 0.06)
        c.belly("thigh" + s, H + V(0.07 * x, 0.04, 0.22), K + V(0.08 * x, 0.00, 0.12), 0.135, 0.155, BACK, 0.05)
        c.belly("thigh" + s, H + V(-0.08 * x, 0.02, 0.22), K + V(-0.08 * x, 0.02, 0.12), 0.130, 0.150, BACK, 0.05)
        c.egg("shin" + s, K + V(0, 0.015, -0.175), (0.105, 0.125, 0.085), 0.05)
        c.egg("shin" + s, K + V(0, -0.12, -0.155), (0.075, 0.08, 0.065), 0.05)
        c.tube("shin" + s, [K, A + UP * 0.10], [0.215, 0.180], 0.10)
        c.tube("shin" + s, curve([K + V(0, -0.10, -0.150), K + V(-0.01 * x, -0.38, -0.150), A + V(-0.02 * x, 0.14, -0.105)], 7), np.linspace(0.075, 0.060, 7), 0.06)
        c.belly("shin" + s, K + V(0.085 * x, 0.06, 0.12), K + V(0.07 * x, -0.50, 0.105), 0.125, 0.150, V(0.3 * x, 0, 1), 0.05)
        c.belly("shin" + s, K + V(-0.075 * x, 0.04, 0.12), K + V(-0.06 * x, -0.56, 0.105), 0.125, 0.150, V(-0.3 * x, 0, 1), 0.05)
        c.belly("shin" + s, K + V(0.12 * x, -0.02, -0.05), K + V(0.09 * x, -0.60, -0.03), 0.115, 0.100, V(x, 0, -0.4), 0.05)
        c.tube("shin" + s, [A + V(0, 0.32, 0.105), A + V(0, 0.0, 0.135)], [0.065, 0.060], 0.07)
        # Feet: heel, arch, and three toes that grip like roots.
        c.egg("foot" + s, A + V(0, -0.075, 0.10), (0.165, 0.130, 0.170), 0.08)
        c.egg("foot" + s, A + V(0.12 * x, 0.02, 0.0), (0.075, 0.085, 0.085), 0.06)
        c.egg("foot" + s, A + V(-0.13 * x, 0.03, 0.0), (0.075, 0.085, 0.085), 0.06)
        c.belly("foot" + s, A + V(0, 0.03, 0.02), T + V(0, 0.0, -0.03), 0.215, 0.125, V(0, 1, -0.5), 0.10)
        c.egg("toes" + s, T + V(0, -0.005, 0.00), (0.245, 0.095, 0.150), 0.08)
        for angle, length, r, side in [(-30, 0.30, 0.088, -0.13), (-3, 0.37, 0.100, 0.0), (26, 0.31, 0.090, 0.14)]:
            a = np.radians(angle) * x
            way = V(np.sin(a), 0, -np.cos(a))
            root = T + V(side * x, -0.004, -0.03)
            line = curve([root, root + way * length * 0.45 + UP * 0.035, root + way * length * 0.85 - UP * 0.015, root + way * length * 1.02 - UP * 0.030], 9)
            c.tube("toes" + s, line, r * np.array([1.0, 0.96, 0.94, 0.97, 0.98, 0.90, 0.80, 0.70, 0.56]), 0.04)
            end = line[-1]
            claw = curve([end - way * 0.05 + UP * 0.022, end + way * 0.05 + UP * 0.015, end + way * 0.13 - UP * 0.030], 6)
            c.tube("toes" + s, claw, np.array([0.036, 0.040, 0.036, 0.027, 0.016, 0.006]), 0.010, WOOD)
        for angle, length, r in [(112, 0.33, 0.070), (160, 0.30, 0.080), (205, 0.30, 0.075), (244, 0.33, 0.070)]:
            a = np.radians(angle) * x
            way = V(np.sin(a), 0, -np.cos(a))
            c.tube("foot" + s, curve([A + UP * 0.16 + way * 0.06, A + way * 0.17 - UP * 0.04, A + way * length - UP * 0.165], 7), r * np.linspace(0.9, 0.35, 7), 0.07)
    return c


def head(c, rng):
    """A rotten stump with a hollow in it. The face goes in the hollow; the real
    mouth is underneath, and splits the head from side to side."""
    R, hinge = jaw_turn(), J("jaw")
    down = lambda p: (np.asarray(p, float) - hinge) @ R.T + hinge  # onto the opened jaw
    c.tube("neck", [(0, 3.16, 0.14), (0, 3.34, 0.05)], [0.34, 0.31], 0.14)
    c.tube("head", [(0, 3.36, 0.04), (0, 3.52, -0.05)], [0.29, 0.25], 0.12)
    c.egg("head", (0, 3.74, -0.08), (0.250, 0.275, 0.270), 0.10)
    c.egg("head", (0.05, 3.88, 0.00), (0.165, 0.150, 0.190), 0.08)
    c.egg("head", (0, 3.725, -0.265), (0.228, 0.255, 0.185), 0.08)
    c.egg("head", (0, 3.495, -0.300), (0.232, 0.080, 0.225), 0.07)  # upper jaw
    for x in (-1, 1):
        f = V(x, 1, 1)
        # The rim of the hollow: bark that has grown round the face like a hood.
        c.tube("head", curve([V(0.02, 3.915, -0.345) * f, V(0.125, 3.880, -0.372) * f, V(0.205, 3.755, -0.375) * f, V(0.212, 3.610, -0.375) * f, V(0.180, 3.505, -0.420) * f], 12), np.linspace(0.066, 0.050, 12), 0.05)
        c.tube("head", curve([V(0.23, 3.80, -0.20) * f, V(0.262, 3.62, -0.17) * f, V(0.245, 3.46, -0.13) * f], 7), 0.062, 0.06)
        c.tube("jaw", curve([down(V(0.246, 3.455, -0.120) * f), down(V(0.250, 3.330, -0.250) * f), down(V(0.205, 3.255, -0.420) * f), down(V(0.095, 3.235, -0.540) * f), down(V(0.0, 3.235, -0.565) * f)], 14), np.linspace(0.066, 0.064, 14), 0.05)
    c.egg("jaw", down((0, 3.215, -0.350)), (0.185, 0.070, 0.215), 0.07, m=R.T)
    c.egg("head", (0, 3.700, -0.480), (0.143, 0.196, 0.180), 0.030, INNER, True)  # the hollow
    # Mouth: hollow it out, then gums and a tongue.
    c.egg("head", (0, 3.392, -0.330), (0.186, 0.060, 0.250), 0.030, GUM, True, turn=(6, 0, 0))
    c.egg("head", (0, 3.340, -0.200), (0.130, 0.095, 0.200), 0.030, GUM, True, turn=(12, 0, 0))
    arc = lambda t, y, grow: V(np.sin(t) * 0.200 * grow, y, -0.265 - np.cos(t) * 0.258 * grow)
    t = np.radians(np.linspace(-98, 98, 23))
    c.tube("head", [arc(a, 3.450, 1.0) for a in t], 0.030, 0.020, GUM)
    c.tube("jaw", [down(arc(a, 3.287, 1.0)) for a in t], 0.031, 0.020, GUM)
    c.egg("jaw", down((0.005, 3.285, -0.255)), (0.105, 0.040, 0.165), 0.03, GUM, m=turn_matrix((-4, 0, 3)) @ R.T)  # tongue
    c.egg("jaw", down((0.018, 3.300, -0.385)), (0.078, 0.030, 0.085), 0.03, GUM, m=turn_matrix((8, 0, 6)) @ R.T)
    # Bark hangs over the upper gum like a torn lip.
    lip = np.radians(np.linspace(-92, 92, 19))
    c.tube("head", [arc(a, 3.500 + 0.012 * np.sin(a * 7), 1.055) for a in lip], 0.046 + 0.008 * np.sin(lip * 5 + 1), 0.035)
    for x in (-1, 1):
        f = V(x, 1, 1)
        # Strings of flesh at the corners, that stretch when it opens.
        for k, (z, r) in enumerate([(-0.175, 0.026), (-0.225, 0.020), (-0.270, 0.016), (-0.312, 0.011)]):
            top, low = V(0.232 - 0.004 * k, 3.455, z) * f, down(V(0.236 - 0.004 * k, 3.300, z - 0.005) * f)
            c.tube("jaw" if k % 2 else "head", curve([top, (top + low) / 2 + V((0.012 - 0.010 * k) * x, 0, 0.018), low], 7), r * np.array([1.5, 1.0, 0.8, 0.72, 0.8, 1.0, 1.5]), 0.016, FLESH)
        # Throat: cords from under the jaw to the chest.
        for k, (a, z, b) in enumerate([(0.050, -0.270, 0.090), (0.125, -0.215, 0.215), (0.195, -0.140, 0.360)]):
            top = down(V(a, 3.205, z) * f)
            c.tube("neck", curve([top + UP * 0.03, (top + V(b, 3.02, -0.290 + 0.05 * k) * f) / 2 + V(0, 0, -0.012), V(b, 3.02, -0.300 + 0.05 * k) * f, V(b * 1.15, 2.90, -0.345 + 0.05 * k) * f], 9), np.linspace(0.050, 0.036, 9), 0.05)
    return c


def outside(field, axis, ray, far=0.75):
    """How far out along each ray it leaves the body."""
    s = np.linspace(0.0, far, 90)
    P = axis[:, None] + ray[:, None] * s[None, :, None]
    d = field.at(P.reshape(-1, 3)).reshape(len(axis), -1)
    last = np.clip(np.argmax(d > 0, 1) - 1, 0, len(s) - 2)
    a, b = d[np.arange(len(d)), last], d[np.arange(len(d)), last + 1]
    return s[last] + (s[1] - s[0]) * np.clip(a / np.minimum(a - b, -1e-6), 0, 1)


def roots(c, field, rng):
    """Cords that run down the limbs over the muscle, half sunk in the skin."""
    new = Clay()

    def run(names, joints, count, thick, spread=(0.35, 0.8), side=None, wind=0.5):
        pts = np.array(joints, float)
        for k in range(count):
            size = rng.uniform(*spread)
            u0 = rng.uniform(-0.02, 1 - size)
            n = max(8, int(size * 13 * (len(pts) - 1)))
            u = np.clip(np.linspace(u0, u0 + size, n), 0, 1) * (len(pts) - 1)
            i = np.minimum(u.astype(int), len(pts) - 2)
            q = curve(pts, 60)
            at = np.stack([np.interp(u / (len(pts) - 1), np.linspace(0, 1, 60), q[:, j]) for j in range(3)], 1)
            d = np.gradient(at, axis=0)
            d /= np.linalg.norm(d, axis=1, keepdims=True)
            a0 = 2 * np.pi * (k + rng.uniform(-0.3, 0.3)) / count if side is None else rng.uniform(*side)
            turn = a0 + rng.uniform(-wind, wind) * np.linspace(0, 1, n) * 2.2 + 0.16 * np.sin(np.linspace(0, rng.uniform(5, 10), n) + rng.uniform(0, 6))
            e1 = np.cross(d, V(0, 0, 1)); e1 /= np.linalg.norm(e1, axis=1, keepdims=True)
            e2 = np.cross(d, e1)
            ray = e1 * np.cos(turn)[:, None] + e2 * np.sin(turn)[:, None]
            r = thick * rng.uniform(0.65, 1.25) * (0.30 + 0.70 * np.sin(np.pi * np.linspace(0.04, 0.97, n)) ** 0.6)
            p = at + ray * (outside(field, at, ray) - r * 0.15)[:, None]
            p[1:-1] = p[1:-1] * 0.5 + (p[:-2] + p[2:]) * 0.25
            for j, name in enumerate(names):
                use = np.nonzero(i == j)[0]
                if len(use):
                    use = np.arange(use[0], min(use[-1] + 2, n))
                    if len(use) > 1:
                        new.tube(name, p[use], r[use], 0.024)

    for s in ("_r", "_l"):
        S, El, W, H, K, A = (J(n + s) for n in ("upper", "fore", "hand", "thigh", "shin", "foot"))
        run(["upper" + s, "fore" + s], [S, El, W], 9, 0.034, (0.45, 0.95))
        run(["fore" + s], [El, W], 4, 0.026, (0.5, 0.9))
        run(["thigh" + s, "shin" + s], [H, K, A + UP * 0.05], 9, 0.038, (0.45, 0.95))
        run(["shin" + s], [K, A + UP * 0.03], 5, 0.030, (0.5, 0.9))
    run(["hips", "spine1", "spine2", "chest"], [(0, 1.72, 0.06), (0, 2.08, 0.06), (0, 2.46, 0.07), (0, 2.85, 0.09), (0, 3.15, 0.10)], 17, 0.036, (0.35, 0.8), wind=0.25)
    # The spine: a row of knots under the skin.
    y = np.linspace(1.95, 3.25, 11)
    at = np.stack([0.02 * np.sin(y * 5), y, np.full(11, 0.05)], 1)
    ray = np.tile(BACK, (11, 1))
    p = at + ray * (outside(field, at, ray, 0.95) - 0.012)[:, None]
    for q, yy in zip(p, y):
        new.egg("spine1" if yy < 2.3 else "spine2" if yy < 2.7 else "chest", q, (0.062, 0.050, 0.060), 0.05, turn=(20, 0, rng.uniform(-14, 14)))
    # Burls: old wounds the wood has grown round.
    for bone, a, way in [("upper_l", J("upper_l") + ARM * V(-1, 1, 1) * 0.62, V(-0.7, 0.3, -0.7)), ("thigh_r", J("thigh_r") + V(0, -0.42, 0), V(0.8, 0, -0.6)), ("chest", V(0, 2.95, 0.1), V(-0.6, 0.35, 0.8)), ("fore_r", J("fore_r") + ARM * 0.45, V(0.6, 0.4, 0.7))]:
        way = unit(way)
        q = a + way * outside(field, a[None], way[None], 0.95)[0]
        new.egg(bone, q, (0.085, 0.095, 0.085), 0.06)
        new.egg(bone, q + way * 0.075, (0.035, 0.045, 0.040), 0.030, cut=True)
    return new


def branches(field, rng):
    """Broken limbs that grow out of its back, and one old antler of them on the head."""
    new = Clay()

    def grow(bone, at, way, length, r, depth=0):
        n = max(5, int(length / 0.055))
        d, p, line, kink = unit(way), np.array(at, float), [], rng.normal(0, 0.10, 3)
        for i in range(n):
            line.append(p.copy())
            if i % 3 == 2:
                kink = rng.normal(0, 0.15, 3)
            d = unit(d + kink + UP * 0.035)
            p = p + d * length / (n - 1)
        line = np.array(line)
        rad = r * (1 - 0.72 * np.linspace(0, 1, n) ** 0.9)
        new.tube(bone, line, rad, 0.05 if depth == 0 else 0.018, WOOD)
        # The end is snapped: a splinter or two, not a point.
        for _ in range(2):
            new.cone(bone, line[-1] - d * rad[-1], line[-1] + unit(d + rng.normal(0, 0.35, 3)) * rad[-1] * rng.uniform(1.6, 3.2), rad[-1] * 0.72, 0.003, 0.006, WOOD)
        if depth < 2:
            for _ in range(2 if depth == 0 else 1):
                i = rng.integers(n // 3, n - 1)
                side = unit(np.cross(d, rng.normal(size=3)))
                grow(bone, line[i], unit(line[i] - line[i - 1]) * 0.75 + side, length * rng.uniform(0.28, 0.52), rad[i] * 0.72, depth + 1)

    def on(bone, axis, way, length, r):
        ray = unit(way)
        q = np.asarray(axis, float) + ray * (outside(field, np.array([axis], float), ray[None], 1.0)[0] - r * 0.8)
        grow(bone, q, way, length, r)

    on("chest", (0.26, 3.05, 0.25), V(0.42, 1.0, 0.55), 0.95, 0.062)
    on("chest", (-0.20, 3.00, 0.30), V(-0.55, 1.0, 0.70), 0.72, 0.056)
    on("chest", (0.02, 3.00, 0.30), V(-0.05, 0.8, 1.0), 0.52, 0.050)
    on("chest", (0.34, 2.90, 0.25), V(0.55, 0.30, 1.0), 0.40, 0.046)
    on("chest", (-0.30, 2.75, 0.20), V(-0.5, 0.25, 1.0), 0.34, 0.042)
    on("upper_l", J("upper_l"), V(-0.62, 1.0, 0.25), 0.62, 0.054)
    on("upper_r", J("upper_r"), V(0.95, 0.75, 0.35), 0.38, 0.048)
    on("fore_l", J("fore_l"), V(-0.8, 0.35, 1.0), 0.34, 0.044)
    on("head", (0.13, 3.80, -0.05), V(0.55, 1.0, 0.45), 0.66, 0.046)
    on("head", (-0.14, 3.80, -0.02), V(-0.75, 0.85, 0.40), 0.34, 0.044)
    return new


def fungus(field, rng):
    """Shelves of bracket fungus, as on any dead trunk."""
    new = Clay()
    for bone, axis, way, count in [("chest", V(-0.30, 3.00, 0.20), V(-0.55, 0.45, 1.0), 6), ("thigh_l", J("thigh_l") + V(0, -0.35, 0), V(-1, 0, 0.25), 5), ("upper_r", J("upper_r") + ARM * 0.35, V(0.75, 0.3, 0.6), 4), ("shin_r", J("shin_r") + V(0, -0.30, 0), V(0.8, 0, 0.5), 3)]:
        for k in range(count):
            w = unit(way + rng.normal(0, 0.20, 3) * V(1, 0.6, 1))
            a = axis + V(0, (k - count / 2) * 0.075, 0)
            q = a + w * outside(field, a[None], w[None], 0.95)[0]
            size = rng.uniform(0.055, 0.105)
            flat = unit(V(w[0], 0.12, w[2]))
            m = np.array([np.cross(UP, flat), UP, flat]); m[0] /= np.linalg.norm(m[0]); m[1] = np.cross(m[2], m[0])
            new.egg(bone, q + flat * size * 0.25, (size, size * 0.22, size * 0.85), 0.012, FUNGUS, m=m)
            new.egg(bone, q + flat * size * 0.15 - UP * size * 0.10, (size * 0.7, size * 0.26, size * 0.6), 0.020, FUNGUS, m=m)
    return new


def flat_soles(c):
    c.box("hips", (0, -1.0, 0), (4, 1, 4), 0.001, 0.02, HIDE, True)


def close_jaw(v, idx, w, n=None):
    """The clay has its mouth open. The resting body has it shut, so undo what the
    game will do to each point when it opens."""
    a = (w * (idx == B["jaw"])).sum(1)
    M = np.eye(3) + a[:, None, None] * (jaw_turn() - np.eye(3))
    back = np.linalg.inv(M)
    out = np.einsum("nij,nj->ni", back, v - J("jaw")) + J("jaw")
    if n is None:
        return out
    m = np.einsum("nji,nj->ni", M, n)
    return out, m / np.linalg.norm(m, axis=1, keepdims=True)


def soft_weights(bone, soft=0.05):
    w = np.exp(-(bone - bone.min(1, keepdims=True)) / soft)
    return four(w / w.sum(1, keepdims=True))


def bark(v, n, grain, mat, calm, arm):
    """The skin of the whole body; on the head everything is smaller."""
    head = between(3.36, 3.56, v[:, 1]) * (np.abs(v[:, 0]) < 0.42) * (v[:, 2] < 0.30)
    a, b = _bark(v, grain, mat, calm, arm, 1.0), _bark(v, grain, mat, calm, arm, 1.75)
    return tuple(x + (y - x) * head for x, y in zip(a, b))


def _bark(v, grain, mat, calm, arm, size):
    """How far each point moves out along its normal. Two kinds of skin: plates of
    bark, thickest where a blow would land, and between them long bare fibres, like
    wood under a torn trunk. `calm` turns both into leather, where a joint bends."""
    grain = grain * size
    P = warp(grain, 3.0, 0.040)
    P = warp(P, 11.0, 0.010, 5.0)
    e1, _, id1 = cells(P * V(10.5, 2.0, 10.5))
    e2, _, id2 = cells(P * V(24.0, 5.0, 24.0) + 7.7)
    big = 1 - between(0.0, 0.15, e1)
    small = 1 - between(0.0, 0.17, e2)
    # A whole plate is there or gone, so the edge of the bark is ragged.
    cover = fbm(grain * V(1.9, 1.2, 1.9) + 3.1, 3)
    on = between(-0.05, 0.05, (cover - 0.5) * 1.5 + arm * 0.42 + (id1 - 0.5) * 0.30 - 0.03) * (1 - calm)
    plates = 0.021 - 0.021 * big - 0.0065 * small * (1 - big) + (id1 - 0.5) * 0.010 + (id2 - 0.5) * 0.004
    plates += (ridge(P * V(46, 5.0, 46), 2) - 0.5) * 0.0036
    Q = warp(grain, 5.0, 0.030, 9.0)
    strand = np.abs(perlin(Q * V(17, 1.5, 17))) * 1.5
    fibre = 0.011 * np.sqrt(np.clip(strand, 0, 1)) - 0.006 + (ridge(Q * V(52, 3.2, 52) + 3, 2) - 0.5) * 0.0045
    e3, _, _ = cells(warp(grain, 9.0, 0.02, 2.0) * V(34, 20, 34))
    leather = -0.0040 * (1 - between(0.0, 0.25, e3)) + (fbm(grain * V(9, 26, 9), 3) - 0.5) * 0.020
    amount = np.select([mat == GUM, mat == WOOD, mat == INNER, mat == FLESH, mat == FUNGUS, mat == SKIN], [0.05, 0.30, 0.50, 0.0, 0.0, 0.05], 1.0)
    fine = (fbm(v * 38.0, 3) - 0.5) * 0.0035
    out = fibre + (plates - fibre) * on
    crack = np.clip(on * np.maximum(big, 0.7 * small) + (1 - on) * between(0.30, 0.0, strand) * 0.8, 0, 1) * (1 - calm) * amount
    return (out * (1 - calm) + leather * calm) * amount / size ** 0.75 + fine * (mat != GUM), crack, on * (mat == HIDE), id1


def armour(v, n):
    """Where the bark is thickest: shoulders, back, the outside of the limbs. 0 to 1."""
    out = between(-0.35, 0.75, n[:, 2]) * between(1.5, 2.2, v[:, 1])  # back
    out = np.maximum(out, between(0.1, 0.9, n[:, 1]) * between(2.6, 3.0, v[:, 1]))  # tops of the shoulders
    out = np.maximum(out, between(0.15, 0.95, n[:, 0] * np.sign(v[:, 0])) * between(0.25, 0.6, np.abs(v[:, 0])))
    return np.maximum(out, between(3.45, 3.6, v[:, 1]) * 0.8)


def calm_of(v, idx, w):
    """Where the skin has to bend: inside the elbows, armpits, groin, throat, palms."""
    out = np.zeros(len(v), np.float32)
    spots = [(V(0, 3.22, -0.28), 0.26), (V(0, 1.62, -0.05), 0.26), (V(0, 2.12, -0.30), 0.24)]
    for x, s in ((1, "_r"), (-1, "_l")):
        f = V(x, 1, 1)
        inner = V(-0.8 * x, -0.6, 0)
        spots += [(J("fore" + s) + FRONT * 0.24, 0.17), (J("shin" + s) + BACK * 0.24, 0.17), (V(0.58, 2.78, -0.02) * f, 0.24),
                  (J("hand" + s) + ARM * f * 0.22 + inner * 0.10, 0.24), (J("hand" + s) + ARM * f * 0.62 + inner * 0.10, 0.26)]
    for at, r in spots:
        out = np.maximum(out, between(r, r * 0.45, np.linalg.norm(v - at, axis=1) + (fbm(v * 7, 2) - 0.5) * 0.10))
    return out


def clay_model(rng):
    """All the clay of the body, in one grid."""
    c = head(body(Clay(), rng), rng)
    lo, hi = c.bounds()
    return c, lo - V(0.35, 0.35, 0.25), hi + V(0.35, 0.95, 0.95)


def sculpt(step=0.0085, log=print):
    """The finished clay: points, quads, and what is known about every point."""
    rng = np.random.default_rng(12)
    c, lo, hi = clay_model(rng)
    lo[1] = -0.03
    field = Field(lo, hi, step).add(c)
    bare = Field(lo, hi, step * 2).add(c)  # without roots and branches, for the coat to lie on
    more = [roots(c, field, rng), branches(field, rng), fungus(field, rng)]
    soles = Clay()
    flat_soles(soles)
    for m in (*more, soles):
        field.add(m)
    v, f = largest(*field.mesh())
    items = c.items + [i for m in more for i in m.items]
    mat, bone = owners(items, v)
    idx, w = soft_weights(bone)
    home, near = bone.argmin(1).astype(np.uint8), (idx.astype(np.uint8), w.astype(np.float32))
    grain, _ = grain_of(v, idx, w, TRUE, TRUE_END)
    n = normals(v, f)
    log(f"  clay: {len(v)} points")
    v, f, mat, grain, arm, calm = refine(v, f, mat, grain, armour(v, n), calm_of(v, idx, w))
    n = normals(v, f)
    push, crack, on, plate = bark(v, n, grain, mat, calm, arm)
    return dict(v=v + n * push[:, None], f=f, smooth=v, n=n, home=home, near=near, mat=mat, grain=grain, calm=calm, crack=crack, on=on, plate=plate), items, bare


def tooth(at, out, up, width, height, depth, rng, n=14, m=9):
    """A blunt human tooth, worn and a little crooked. `up` is from the gum to the edge."""
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, n, endpoint=False), np.linspace(0.06, np.pi - 0.06, m))
    p = np.stack([np.cos(a) * np.sin(b), -np.cos(b), np.sin(a) * np.sin(b)], -1).reshape(-1, 3)
    p = np.sign(p) * np.abs(p) ** V(0.46, 0.62, 0.70)
    p[:, 1] /= np.abs(p[:, 1]).max()
    h = p[:, 1] * 0.5 + 0.5  # 0 at the root, 1 at the edge
    p[:, 0] *= 0.80 + 0.22 * between(0.1, 0.75, h) - 0.05 * between(0.8, 1, h)
    p[:, 2] = p[:, 2] * (1.0 - 0.58 * between(0.35, 1.0, h)) + 0.22 * np.sin(h * 2.6)
    p[:, 1] += -0.10 * np.abs(p[:, 0]) ** 2 * (h > 0.8) + 0.05 * perlin(p * 1.7 + rng.uniform(0, 50)) * h
    side = np.cross(up, out)
    M = np.stack([side * width / 2, up * height / 2, out * depth / 2], 1)
    i = np.arange(n * m).reshape(m, n)
    f = np.stack([i[:-1], np.roll(i, -1, 1)[:-1], np.roll(i, -1, 1)[1:], i[1:]], -1).reshape(-1, 4)
    v = np.vstack([p, (0, p[:, 1].min(), 0), (0, p[:, 1].max(), 0)])
    lo, hi = n * m, n * m + 1
    ring0, ring1 = i[0], i[-1]
    caps = [(lo, ring0[(k + 2) % n], ring0[(k + 1) % n], ring0[k]) for k in range(0, n, 2)] + [(hi, ring1[k], ring1[(k + 1) % n], ring1[(k + 2) % n]) for k in range(0, n, 2)]
    f = np.vstack([f, caps])
    v = v @ M.T + at
    from clay import volume
    if volume(v, f) < 0:
        f = f[:, ::-1]
    return v, f, np.concatenate([h, [0, 1]])


def teeth(n=14, m=9):
    """Human teeth, and far too many: two crowded rows. Lower ones sit on the opened jaw."""
    rng = np.random.default_rng(21)
    R, hinge = jaw_turn(), J("jaw")
    out = []
    for upper, count in ((True, 17), (False, 16)):
        for i in range(count):
            t = np.radians(-95 + 190 * (i + rng.uniform(-0.12, 0.12)) / (count - 1))
            if (upper, i) in ((True, 5), (False, 11)):
                continue  # one is missing
            way = V(np.sin(t) * 1.12, 0, -np.cos(t)); way /= np.linalg.norm(way)
            grow = 1.0 if upper else 0.985
            at = V(np.sin(t) * 0.205 * grow, 3.440 if upper else 3.300, -0.265 - np.cos(t) * 0.262 * grow)
            front = np.cos(t)
            wide = rng.uniform(0.042, 0.050) * (1.08 if abs(t) < 0.45 else 0.92)
            tall = rng.uniform(0.112, 0.138) * (0.80 + 0.20 * front)
            up = V(rng.normal(0, 0.09), -1 if upper else 1, rng.normal(0, 0.06)) + way * 0.10
            up /= np.linalg.norm(up)
            face = way - up * (way @ up); face /= np.linalg.norm(face)
            face = unit(face + np.cross(up, face) * rng.normal(0, 0.12))
            v, f, h = tooth(at + up * tall * 0.24, face, up, wide, tall, 0.044, rng, n, m)
            if not upper:
                v = (v - hinge) @ R.T + hinge
            out.append((v, f, h, "head" if upper else "jaw", rng.uniform()))
    return out
