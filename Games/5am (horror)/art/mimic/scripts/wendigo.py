"""wendigo.py
@version 4.0.0

What he was under it all: twelve feet of hunger. A deer's skull with antlers on a neck
of cords, ribs one could put a hand between, arms down to the ground, and legs that bend
the wrong way and end in hooves. Nothing of the man is left. This file holds its shape,
its hide and its colours, and builds the game's model:

  sculpt, look, low, bake, look-low
"""
import os
import sys
import time

import numpy as np

import paint
import stage
from clay import Clay, Field, along, blur, compact, curve, edges_of, four, largest, normals, owners, refine, unit
from noise import between, cells, fbm, mix, perlin, ridge, warp
from skeleton import ARM, B, BONES, NB, TRUE, TRUE_END, V, grain_of

HIDE, BONE, HORN, INNER, GUM, CLAW, FUR = range(7)
FRONT, BACK, UP = V(0, 0, -1), V(0, 0, 1), V(0, 1, 0)
J = lambda n: TRUE[B[n]]
E = lambda n: TRUE_END[B[n]]
SIDES = (("_r", 1), ("_l", -1))
WORK = stage.WORK
t0 = time.time()
say = lambda *a: print(*a, f"({time.time() - t0:.0f} s)", flush=True)
EYE_AT, EYE_R = V(0.104, 3.432, -0.345), 0.0135


# ---------------------------------------------------------------- shape
def body():
    c = Clay()
    # Pelvis: a bowl of bone with skin over it.
    c.egg("hips", (0, 1.880, 0.105), (0.165, 0.135, 0.125), 0.05)
    for s, x in SIDES:
        f = V(x, 1, 1)
        c.tube("hips", curve([V(0.045, 1.93, 0.225) * f, V(0.150, 2.000, 0.170) * f, V(0.205, 1.965, 0.040) * f, V(0.165, 1.860, -0.030) * f, V(0.060, 1.775, 0.010) * f], 12), np.interp(np.linspace(0, 1, 12), [0, .3, .6, 1], [.034, .036, .032, .030]), 0.045)
        c.egg("hips", V(0.125, 1.83, 0.205) * f, (0.075, 0.120, 0.070), 0.06)
        # Flank: two cords from the last rib to the pelvis, and nothing between them.
        c.belly("spine1", V(0.165, 2.44, 0.03) * f, V(0.180, 1.97, 0.07) * f, 0.034, 0.030, V(x, 0, -0.2), 0.05)
        c.belly("spine1", V(0.065, 2.40, -0.105) * f, V(0.055, 1.84, -0.010) * f, 0.034, 0.026, FRONT, 0.05)
        c.belly("spine1", V(0.060, 2.50, 0.210) * f, V(0.070, 1.94, 0.225) * f, 0.048, 0.044, BACK, 0.05)
    c.tube("spine1", curve([(0, 1.90, 0.185), (0, 2.12, 0.180), (0, 2.40, 0.185)], 8), 0.062, 0.05)
    c.egg("spine1", (0, 2.13, 0.070), (0.128, 0.330, 0.112), 0.08)
    # Rib cage: what is inside lies deep, so every rib stands out.
    c.egg("spine2", (0, 2.50, 0.075), (0.168, 0.190, 0.150), 0.05)
    c.egg("chest", (0, 2.735, 0.055), (0.205, 0.290, 0.180), 0.06)
    c.egg("chest", (0, 2.900, 0.010), (0.200, 0.110, 0.150), 0.05)
    wide = [0.66, 0.84, 0.96, 1.02, 1.04, 1.00, 0.93, 0.83, 0.70]
    for s, x in SIDES:
        f = V(x, 1, 1)
        for k, w in enumerate(wide):
            y = 2.965 - 0.066 * k
            bone = "chest" if k < 5 else "spine2"
            end = [V(0.150 * w, y - 0.135, -0.160), V(0.026, y - 0.150 + 0.012 * k, -0.190)] if k < 6 else [V(0.185 * w, y - 0.140, -0.125), V(0.115 * w, y - 0.185, -0.150)]
            line = curve([V(0.040, y + 0.035, 0.245) * f, V(0.165 * w, y + 0.030, 0.225) * f, V(0.250 * w, y - 0.045, 0.080) * f, V(0.225 * w, y - 0.105, -0.070) * f, *[p * f for p in end]], 18)
            c.tube(bone, line, np.interp(np.linspace(0, 1, 18), [0, .3, .8, 1], [.020, .0205, .0175, .0165]), 0.016)
        # Collar bones, shoulder blades like wings, and what is left of the muscles.
        c.tube("clav" + s, curve([V(0.026, 2.955, -0.165) * f, V(0.160, 3.020, -0.130) * f, V(0.290, 3.035, -0.050) * f, V(0.385, 3.030, 0.030) * f], 10), 0.0235, 0.03)
        c.egg("clav" + s, V(0.205, 2.865, 0.262) * f, (0.098, 0.180, 0.026), 0.035, turn=(8, 24 * x, 14 * x))
        c.tube("clav" + s, curve([V(0.090, 2.920, 0.290) * f, V(0.230, 2.990, 0.262) * f, V(0.375, 3.035, 0.110) * f], 9), 0.0235, 0.025)
        c.belly("chest", V(0.045, 3.170, 0.060) * f, V(0.360, 3.045, 0.070) * f, 0.050, 0.050, V(0, 1, 0.3), 0.05)
        c.belly("chest", V(0.055, 2.90, -0.175) * f, V(0.365, 2.975, -0.015) * f, 0.070, 0.036, V(0.3 * x, 0, -1), 0.05)
        c.belly("chest", V(0.215, 2.62, 0.190) * f, V(0.365, 2.945, 0.075) * f, 0.070, 0.036, V(x, 0, 0.6), 0.05)
    c.tube("chest", curve([(0, 2.935, -0.180), (0, 2.70, -0.212), (0, 2.485, -0.200)], 8), [0.028, 0.026, 0.026, 0.027, 0.026, 0.024, 0.020, 0.012], 0.025)
    # Neck: bone and cords, with the windpipe in front.
    neck = curve([(0, 2.96, 0.150), (0, 3.09, 0.080), (0, 3.22, -0.030), (0, 3.36, -0.110)], 12)
    c.tube("neck", neck, np.linspace(0.088, 0.062, 12), 0.06)
    c.tube("neck", curve([(0, 2.955, -0.125), (0, 3.08, -0.090), (0, 3.205, -0.150), (0, 3.285, -0.220)], 9), 0.026, 0.02)
    for s, x in SIDES:
        f = V(x, 1, 1)
        c.tube("neck", curve([V(0.040, 2.965, -0.130) * f, V(0.075, 3.10, -0.050) * f, V(0.082, 3.255, -0.105) * f, V(0.080, 3.365, -0.165) * f], 10), 0.019, 0.022)
        c.tube("neck", curve([V(0.110, 3.00, 0.060) * f, V(0.080, 3.13, 0.045) * f, V(0.072, 3.29, -0.045) * f], 9), 0.020, 0.025)

    for s, x in SIDES:
        f = V(x, 1, 1)
        D, out = ARM * f, V(0.8 * x, 0.6, 0)
        S, El, W = J("upper" + s), J("fore" + s), J("hand" + s)
        # ------------------------------------------------------ arms: bone, tendon, knots at the joints
        c.egg("upper" + s, S + V(0.012 * x, 0.012, 0), (0.080, 0.082, 0.082), 0.05)
        c.tube("upper" + s, [S, El], [0.046, 0.040], 0.05)
        c.belly("upper" + s, S + D * 0.02 + out * 0.030, S + D * 0.56 + out * 0.030, 0.052, 0.042, out, 0.04)
        c.belly("upper" + s, S + D * 0.12 + FRONT * 0.034 - out * 0.016, S + D * 0.88 + FRONT * 0.030, 0.036, 0.044, V(-0.2 * x, 0, -1), 0.03)
        c.belly("upper" + s, S + D * 0.08 + BACK * 0.036, S + D * 0.90 + BACK * 0.034, 0.038, 0.046, BACK, 0.03)
        c.egg("fore" + s, El + BACK * 0.044, (0.044, 0.056, 0.044), 0.025)
        c.egg("fore" + s, El + out * 0.036, (0.040, 0.046, 0.046), 0.03)
        c.egg("fore" + s, El - out * 0.036, (0.040, 0.046, 0.046), 0.03)
        c.tube("fore" + s, [El + BACK * 0.020, W + BACK * 0.024], [0.032, 0.026], 0.03)  # two bones, with a furrow between them
        c.tube("fore" + s, [El + FRONT * 0.022, W + FRONT * 0.024], [0.032, 0.028], 0.03)
        c.belly("fore" + s, El - D * 0.05 + out * 0.030 + FRONT * 0.020, El + D * 0.52 + out * 0.024 + FRONT * 0.020, 0.040, 0.040, V(0.6 * x, 0.3, -1), 0.03)
        c.belly("fore" + s, El + D * 0.00 - out * 0.030, El + D * 0.60 - out * 0.022, 0.044, 0.042, -out, 0.03)
        for z in (-0.022, 0.0, 0.024):
            c.tube("fore" + s, curve([El + D * 0.40 + out * 0.036 + BACK * z, El + D * 0.75 + out * 0.036 + BACK * z, W + out * 0.034 + BACK * z], 7), 0.0085, 0.010)
        c.egg("fore" + s, W + out * 0.022 + BACK * 0.036 - D * 0.02, (0.028, 0.034, 0.030), 0.02)
        c.egg("hand" + s, W, (0.040, 0.046, 0.054), 0.03)
        # ------------------------------------------------------ hands
        across = along(W, W + D, BACK)
        c.box("hand" + s, W + D * 0.150, (0.026, 0.145, 0.078), 0.025, 0.05, m=across)
        c.egg("hand" + s, W + D * 0.10 + FRONT * 0.058 - out * 0.014, (0.030, 0.090, 0.036), 0.03, m=across)
        for q, name in enumerate(("finger0", "finger1", "finger2", "thumb")):
            a, b, e = J(name + "a" + s), J(name + "b" + s), E(name + "b" + s)
            d1, d2 = unit(b - a), unit(e - b)
            r = 0.0265 if name == "thumb" else (0.0255, 0.0270, 0.0245)[q]
            if name != "thumb":
                c.tube("hand" + s, curve([W + out * 0.028 + BACK * (a[2] - W[2]) * 0.35, (a + W) / 2 + out * 0.032 + BACK * (a[2] - W[2]) * 0.2, a + out * 0.012], 7), 0.0135, 0.014)
            c.egg(name + "a" + s, a + out * 0.004, (r * 1.38, r * 1.45, r * 1.34), 0.015, m=along(a, b, BACK))
            c.tube(name + "a" + s, [a, (a + b) / 2, b], [r * 0.95, r * 0.74, r * 0.82], 0.012)
            c.egg(name + "b" + s, b + out * 0.004, (r * 1.24, r * 1.26, r * 1.20), 0.010, m=along(a, b, BACK))
            k = b + (e - b) * 0.52
            c.tube(name + "b" + s, [b, (b + k) / 2, k], [r * 0.80, r * 0.66, r * 0.74], 0.009)
            c.egg(name + "b" + s, k + out * 0.003, (r * 1.06, r * 1.08, r * 1.02), 0.008, m=along(b, e, BACK))
            c.tube(name + "b" + s, [k, e], [r * 0.72, r * 0.66], 0.008)
            claw = curve([e - d2 * 0.030 + out * 0.008, e + d2 * 0.050 + out * 0.010, e + d2 * 0.125 - out * 0.014, e + d2 * 0.185 - out * 0.060], 9)
            c.tube(name + "b" + s, claw, np.array([0.014, 0.0175, 0.0170, 0.0155, 0.0135, 0.0110, 0.0080, 0.0050, 0.0020]), 0.004, CLAW)
        # ------------------------------------------------------ legs
        H, K, A, T = J("thigh" + s), J("shin" + s), J("foot" + s), J("toes" + s)
        c.tube("thigh" + s, [H, K], [0.074, 0.052], 0.05)
        c.belly("thigh" + s, H + V(0.030 * x, 0.02, -0.050), K + V(0.004 * x, 0.06, -0.034), 0.060, 0.058, FRONT, 0.04)
        c.belly("thigh" + s, H + V(-0.030 * x, -0.02, -0.010), K + V(-0.024 * x, 0.08, 0.0), 0.046, 0.050, V(-x, 0, -0.2), 0.04)
        c.belly("thigh" + s, H + V(0.020 * x, 0.02, 0.080), K + V(0.022 * x, 0.02, 0.046), 0.054, 0.056, BACK, 0.04)
        c.egg("shin" + s, K + V(0, 0.010, -0.044), (0.046, 0.058, 0.040), 0.025)
        c.egg("shin" + s, K + V(0.030 * x, -0.01, 0), (0.036, 0.050, 0.046), 0.03)
        c.egg("shin" + s, K + V(-0.030 * x, -0.01, 0), (0.036, 0.050, 0.046), 0.03)
        c.tube("shin" + s, [K, A], [0.047, 0.036], 0.04)
        c.belly("shin" + s, K + V(0.008 * x, 0.00, 0.040), K + (A - K) * 0.62 + V(0, 0, 0.040), 0.046, 0.046, BACK, 0.03)
        c.tube("shin" + s, [K + (A - K) * 0.45 + V(0, 0.0, 0.052), A + V(0, 0.050, 0.060)], [0.016, 0.014], 0.018)  # the tendon to the hock
        c.egg("foot" + s, A + V(0, 0.018, 0.034), (0.036, 0.052, 0.040), 0.02)
        c.egg("foot" + s, A, (0.046, 0.044, 0.042), 0.02)
        c.tube("foot" + s, [A, T + V(0, 0.05, 0.01)], [0.036, 0.036], 0.03)
        for o in (-0.020, 0.0, 0.020):
            c.tube("foot" + s, [A + V(o, -0.02, -0.032), T + V(o * 1.1, 0.06, -0.026)], 0.0080, 0.009)
        c.egg("toes" + s, T + V(0, 0.040, 0.0), (0.050, 0.046, 0.050), 0.03)
        for o in (-1, 1):  # a cloven hoof, long and splayed, and the two claws behind it
            way = unit(V(0.16 * o, 0, -1))
            c.tube("toes" + s, [T + V(0.021 * o, 0.030, -0.010), T + V(0.026 * o, -0.030, -0.040) + way * 0.03, T + V(0.028 * o, -0.076, -0.060) + way * 0.075], [0.034, 0.034, 0.018], 0.004, CLAW)
            c.box("toes" + s, T + V(0.027 * o, -0.072, -0.030) + way * 0.02, (0.025, 0.026, 0.056), 0.012, 0.012, CLAW, m=np.array([np.cross(UP, way) * -1, UP, -way]))
            c.tube("foot" + s, [T + V(0.022 * o, 0.075, 0.045), T + V(0.028 * o, 0.030, 0.085)], [0.013, 0.006], 0.008, CLAW)
    # The spine: every knot of it, sharp towards the top.
    path = curve([(0, 1.93, 0.245), (0, 2.12, 0.240), (0, 2.42, 0.262), (0, 2.72, 0.268), (0, 2.96, 0.235), (0, 3.10, 0.165), (0, 3.24, 0.055)], 21)
    for i, p in enumerate(path):
        d = unit(np.gradient(path, axis=0)[i])
        back = unit(np.cross(V(1, 0, 0), d)) * -1
        back = back if back[2] > 0 else -back
        long = 0.026 + 0.066 * np.exp(-((i - 13.5) / 4.0) ** 2)
        bone = "hips" if p[1] < 1.98 else "spine1" if p[1] < 2.25 else "spine2" if p[1] < 2.55 else "chest" if p[1] < 3.02 else "neck"
        c.egg(bone, p, (0.030, 0.024, 0.028), 0.022)
        c.tube(bone, [p - back * 0.012, p + back * long - UP * long * 0.35], [0.019, 0.0085], 0.012, BONE if long > 0.052 else HIDE)
    skull(c)
    c.box("hips", (0, -1.0, 0), (4, 1, 4), 0.001, 0.006, CLAW, True)
    return c


def skull(c):
    """A deer's, but too long, and with an eater's teeth."""
    P = lambda b, line, r, melt=0.02, cut=False, m=BONE, n=12: c.tube(b, curve(line, n), np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r), melt, m, cut)
    c.egg("head", (0, 3.415, -0.190), (0.092, 0.088, 0.128), 0.025, BONE)
    c.egg("head", (0, 3.440, -0.275), (0.088, 0.064, 0.090), 0.03, BONE)
    P("head", [(0, 3.420, -0.33), (0, 3.365, -0.52), (0, 3.300, -0.70), (0, 3.262, -0.82)], [0.076, 0.054, 0.040, 0.030], 0.03)
    for x in (-1, 1):
        f = V(x, 1, 1)
        c.egg("head", V(0.098, 3.418, -0.320) * f, (0.044, 0.062, 0.078), 0.03, BONE)
        c.egg("head", V(0.044, 3.330, -0.500) * f, (0.026, 0.044, 0.170), 0.03, BONE, turn=(11, 0, 0))
        P("head", [V(0.080, 3.345, -0.33) * f, V(0.062, 3.285, -0.50) * f, V(0.043, 3.236, -0.68) * f, V(0.026, 3.218, -0.83) * f], [0.034, 0.027, 0.022, 0.020], 0.025)
        P("head", [V(0.030, 3.505, -0.265) * f, V(0.090, 3.508, -0.315) * f, V(0.134, 3.470, -0.340) * f, V(0.138, 3.415, -0.372) * f, V(0.100, 3.372, -0.405) * f], [0.016, 0.024, 0.021, 0.017, 0.015], 0.035)  # ring round the eye
        P("head", [V(0.132, 3.415, -0.345) * f, V(0.140, 3.392, -0.260) * f, V(0.105, 3.392, -0.165) * f], [0.019, 0.016, 0.016], 0.015)  # cheek bone
        P("head", [V(0.013, 3.440, -0.44) * f, V(0.013, 3.392, -0.62) * f, V(0.011, 3.345, -0.765) * f], [0.016, 0.013, 0.005], 0.010)  # bones of the nose
        c.egg("head", V(0.122, 3.434, -0.350) * f, (0.040, 0.034, 0.040), 0.012, INNER, True, turn=(0, 28 * x, 14 * x))
        c.egg("head", V(0.066, 3.352, -0.455) * f, (0.013, 0.013, 0.034), 0.006, INNER, True, turn=(18, 6 * x, 0))
        c.egg("head", V(0.120, 3.405, -0.215) * f, (0.020, 0.030, 0.036), 0.010, INNER, True)
        c.tube("head", [V(0.056, 3.475, -0.205) * f, V(0.080, 3.535, -0.180) * f], [0.034, 0.030], 0.02, BONE)  # where the antlers grow
    c.tube("head", [(0, 3.330, -0.705), (0, 3.296, -0.90)], [0.016, 0.031], 0.008, INNER, True)
    c.egg("head", (0, 3.215, -0.560), (0.034, 0.030, 0.230), 0.012, INNER, True, turn=(7, 0, 0))  # palate
    return c


def mandible():
    c = Clay()
    P = lambda line, r, melt=0.02: c.tube("jaw", curve(line, 14), np.interp(np.linspace(0, 1, 14), np.linspace(0, 1, len(r)), r), melt, BONE)
    for x in (-1, 1):
        f = V(x, 1, 1)
        P([V(0.098, 3.372, -0.205) * f, V(0.098, 3.300, -0.215) * f, V(0.088, 3.215, -0.275) * f, V(0.064, 3.178, -0.460) * f, V(0.036, 3.166, -0.660) * f, V(0.016, 3.170, -0.810) * f], [0.016, 0.026, 0.030, 0.023, 0.018, 0.018])
        c.egg("jaw", V(0.095, 3.255, -0.225) * f, (0.013, 0.052, 0.046), 0.02, BONE)
    c.egg("jaw", (0, 3.166, -0.800), (0.022, 0.015, 0.036), 0.02, BONE)
    c.egg("jaw", (0, 3.186, -0.520), (0.034, 0.012, 0.190), 0.02, GUM, turn=(3, 0, 0))  # what is left of a tongue
    c.egg("jaw", (0.004, 3.196, -0.690), (0.020, 0.010, 0.070), 0.02, GUM)
    return c


def antlers(rng):
    """Two beams with their points, one side broken."""
    c = Clay()
    out = []

    def limb(line, r, n=16, depth=0):
        p = curve(line, n)
        p[1:-1] += rng.normal(0, 0.0045, (n - 2, 3))
        rad = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r)
        c.tube("head", p, rad, 0.016 if depth else 0.03, HORN)
        out.append(p)

    R = [V(0.078, 3.530, -0.180), V(0.150, 3.665, -0.095), V(0.310, 3.830, 0.030), V(0.455, 4.030, 0.040), V(0.500, 4.250, -0.050), V(0.440, 4.440, -0.170)]
    limb(R, [0.036, 0.031, 0.027, 0.023, 0.016, 0.005], 26)
    for a, b, d, r in [(V(0.105, 3.585, -0.150), V(0.135, 3.640, -0.330), V(0.120, 3.775, -0.440), 0.021), (V(0.170, 3.690, -0.080), V(0.265, 3.720, -0.215), V(0.270, 3.850, -0.330), 0.019), (V(0.330, 3.850, 0.035), V(0.470, 3.905, -0.060), V(0.560, 4.030, -0.120), 0.017),
                       (V(0.460, 4.045, 0.035), V(0.600, 4.170, 0.060), V(0.660, 4.330, 0.040), 0.015), (V(0.495, 4.220, -0.035), V(0.420, 4.330, 0.060), V(0.380, 4.460, 0.110), 0.012)]:
        limb([a, b, d], [r, r * 0.72, 0.004], 12, 1)
    L = [V(-0.078, 3.530, -0.180), V(-0.160, 3.650, -0.080), V(-0.335, 3.800, 0.055), V(-0.470, 3.985, 0.075), V(-0.520, 4.140, 0.020)]
    limb(L, [0.036, 0.031, 0.027, 0.022, 0.016], 22)
    c.cone("head", L[-1], L[-1] + V(-0.012, 0.055, -0.030), 0.014, 0.003, 0.004, HORN)
    for a, b, d, r in [(V(-0.105, 3.585, -0.150), V(-0.150, 3.630, -0.320), V(-0.165, 3.740, -0.455), 0.021), (V(-0.350, 3.815, 0.055), V(-0.480, 3.850, -0.060), V(-0.555, 3.985, -0.130), 0.017), (V(-0.470, 3.985, 0.070), V(-0.580, 4.050, 0.150), V(-0.640, 4.190, 0.170), 0.014)]:
        limb([a, b, d], [r, r * 0.72, 0.004], 12, 1)
    limb([V(-0.180, 3.670, -0.070), V(-0.265, 3.690, -0.170)], [0.018, 0.013], 6, 1)  # broken off
    for x in (-1, 1):  # the crown at the root
        for a in np.linspace(0, 2 * np.pi, 9)[:-1]:
            c.egg("head", V(0.080 * x, 3.545, -0.176) + 0.034 * V(np.cos(a), 0.12, np.sin(a)), (0.012, 0.010, 0.012), 0.010, HORN)
    # Strips of skin that never came off the horn.
    for i in range(9):
        p = out[rng.integers(0, len(out))]
        q = p[rng.integers(2, len(p) - 2)]
        long = rng.uniform(0.06, 0.20)
        c.tube("head", curve([q, q + V(rng.normal(0, 0.012), -long * 0.5, rng.normal(0, 0.012)), q + V(rng.normal(0, 0.02), -long, rng.normal(0, 0.02))], 8), np.linspace(0.0065, 0.0022, 8), 0.006, GUM)
    return c


def teeth():
    """[(points along the tooth, radii, bone)]: cheek teeth like a deer's, but sharp, and fangs in front."""
    rng = np.random.default_rng(3)
    out = []
    for x in (-1, 1):
        for i in range(9):  # upper cheek
            t = i / 8
            p = V((0.066 - 0.030 * t) * x, 3.262 - 0.036 * t, -0.400 - 0.270 * t)
            long = 0.036 + 0.014 * np.sin(t * 9) + rng.uniform(-0.004, 0.006)
            out.append((curve([p + UP * 0.016, p - UP * long * 0.5, p + V(0.004 * x, -long, -0.004)], 6), np.array([.0100, .0105, .0095, .0075, .0048, .0014]), "head"))
        for i, (z, long, r) in enumerate([(-0.715, 0.078, 0.0110), (-0.765, 0.050, 0.0085), (-0.800, 0.040, 0.0075), (-0.828, 0.034, 0.0065)]):
            p = V((0.034 - 0.007 * i) * x, 3.215, z)
            out.append((curve([p + UP * 0.016, p + V(0.004 * x, -long * 0.5, -0.006), p + V(0.002 * x, -long, 0.004)], 7), r * np.array([1, 1.05, 1.0, .84, .62, .38, .10]), "head"))
        for i in range(8):  # lower cheek
            t = i / 7
            p = V((0.066 - 0.030 * t) * x, 3.196 - 0.006 * t, -0.385 - 0.255 * t)
            long = 0.030 + rng.uniform(-0.004, 0.008)
            out.append((curve([p - UP * 0.014, p + UP * long * 0.5, p + V(-0.004 * x, long, -0.002)], 6), np.array([.0095, .0100, .0090, .0070, .0044, .0013]), "jaw"))
        for i, (z, long, r) in enumerate([(-0.690, 0.066, 0.0100), (-0.742, 0.040, 0.0078), (-0.785, 0.034, 0.0070), (-0.815, 0.030, 0.0062)]):
            p = V((0.030 - 0.0065 * i) * x, 3.178, z)
            out.append((curve([p - UP * 0.012, p + V(0.006 * x, long * 0.5, -0.006), p + V(0.004 * x, long, 0.004)], 7), r * np.array([1, 1.05, 1.0, .84, .62, .38, .10]), "jaw"))
    return out


# ---------------------------------------------------------------- its hide, its bone, its horn
def finish_body(v, f, mat, grain, home):
    """Skin like wet leather over bone: drawn tight along the limbs, cracked where it is dead."""
    n = normals(v, f)
    P = warp(grain, 6.0, 0.020)
    drawn = ridge(P * V(34, 5.0, 34), 2) - 0.5
    fine = ridge(P * V(95, 22, 95) + 3, 2) - 0.5
    e, _, plate = cells(warp(grain, 12.0, 0.012, 3.0) * V(30, 19, 30))
    crack = between(0.13, 0.0, e)
    dead = deadness(v, grain)
    hide = mat == HIDE
    vein = between(0.10, 0.0, np.abs(perlin(warp(grain, 7.0, 0.05, 11.0) * V(15, 5, 15))))
    out = hide * (drawn * 0.0050 + fine * 0.0018 + vein * 0.0024 - crack * dead * 0.0030 + (fbm(v * 90, 2) - 0.5) * 0.0010)
    sore = between(0.655, 0.72, fbm(v * V(7.5, 5.5, 7.5) + 13, 3)) * hide * (v[:, 1] < 3.2)
    out -= sore * 0.0045
    q = v * V(60, 60, 60)
    pits = between(0.62, 0.74, fbm(v * 46, 3))
    split = between(0.045, 0.0, np.abs(perlin(warp(v, 9.0, 0.03) * V(13, 13, 5)))) * between(0.45, 0.6, fbm(v * 6 + 5, 2))
    bone = mat == BONE
    out += bone * (-pits * 0.0022 - split * 0.0040 + (fbm(q, 3) - 0.5) * 0.0020 + (ridge(v * V(40, 40, 9), 2) - 0.5) * 0.0016)
    claw = mat == CLAW
    out += claw * ((ridge(v * V(60, 14, 60), 2) - 0.5) * 0.0022)
    # ---------------- colour
    big, mid, small = fbm(v * 2.2, 3), fbm(v * 9, 3), fbm(v * 45, 3)
    col = paint.ramp(np.clip(between(0.25, 0.75, big) * 0.6 + between(0.2, 0.8, mid) * 0.4, 0, 1), (0, "#3a322c"), (0.45, "#594e44"), (1, "#776b5d"))
    col = mix(col, paint.hexc("#5a4450"), between(0.48, 0.70, fbm(v * 5 + 9, 3)) * 0.55)  # bruised
    col = mix(col, paint.hexc("#3b2a30"), vein * 0.55)
    col = mix(col, paint.ramp(small, (0.2, "#0c0a09"), (0.8, "#2a221d")), dead * 0.90)
    col = mix(col, paint.ramp(small, (0.2, "#1c0605"), (0.6, "#48140f"), (0.9, "#6b2a1e")), sore * 0.90)
    col *= (1 - 0.50 * between(0.10, -0.32, drawn))[:, None] * (0.80 + 0.40 * small)[:, None]
    col *= (1 - 0.65 * crack * dead)[:, None]
    rough = 0.56 - 0.20 * between(0.45, 0.65, fbm(v * 6 + 21, 3)) - 0.22 * sore + 0.12 * dead
    old = paint.ramp(np.clip(mid * 0.6 + small * 0.4, 0, 1), (0.2, "#3f3427"), (0.5, "#7a6a52"), (0.85, "#a89a7c"))
    old = mix(old, paint.hexc("#33261a"), np.clip(split * 0.85 + pits * 0.45 + between(0.50, 0.72, fbm(v * 14 + 2, 3)) * 0.55, 0, 0.95))
    low = between(3.33, 3.20, v[:, 1] + 0.10 * (v[:, 2] + 0.6)) * (v[:, 1] > 3.0) * (v[:, 2] < -0.30)
    old = mix(old, paint.ramp(small, (0.2, "#1d0504"), (0.8, "#521410")), np.clip(low * between(0.32, 0.62, fbm(v * V(26, 8, 26), 3)) * 1.1, 0, 0.9))  # it has eaten
    back = between(-0.27, -0.17, v[:, 2]) * (v[:, 1] > 3.1)
    old = mix(old, col, back * 0.9)
    col[bone], rough[bone] = old[bone], (0.50 + 0.25 * mid - 0.25 * low)[bone]
    col[claw] = paint.ramp(small * 0.5 + ridge(v * V(50, 9, 50), 2) * 0.5, (0.2, "#0b0908"), (0.7, "#2b231c"), (1, "#5a4a3a"))[claw]
    rough[claw] = 0.30
    inner = mat == INNER
    col[inner], rough[inner] = paint.hexc("#050303"), 0.6
    gum = mat == GUM
    col[gum] = paint.ramp(small, (0.2, "#2a0807"), (0.8, "#6e2a20"))[gum]
    rough[gum] = 0.18
    return v + n * out[:, None], np.clip(col, 0, 1), np.clip(rough, 0.08, 1)


def deadness(v, grain):
    """Black with frost: the hands and forearms, the shins and feet."""
    out = np.zeros(len(v))
    for s, x in SIDES:
        t = (v - J("fore" + s)) @ (ARM * V(x, 1, 1))
        out = np.maximum(out, between(0.05, 0.75, t) * (np.abs(v[:, 0]) > 0.5) * (np.sign(v[:, 0]) == x))
    out = np.maximum(out, between(1.25, 0.60, v[:, 1]) * (np.abs(v[:, 0]) < 0.5))
    return np.clip(out + (fbm(v * 6 + 40, 3) - 0.5) * 0.8 * (out > 0.02) * (out < 0.98), 0, 1)


def finish_horn(v, f, mat):
    n = normals(v, f)
    root = between(3.75, 3.52, v[:, 1])
    groove = ridge(warp(v, 5.0, 0.02) * V(55, 9, 55), 2)
    pearl = between(0.45, 0.65, fbm(v * 75, 2)) * root
    horn = mat == HORN
    out = horn * ((groove - 0.5) * 0.0040 + pearl * 0.0036)
    tip = between(0.30, 0.62, np.abs(v[:, 0])) * between(3.7, 4.2, v[:, 1])
    small = fbm(v * 50, 3)
    col = paint.ramp(np.clip(groove * 0.6 + small * 0.4, 0, 1), (0.15, "#1f150d"), (0.5, "#4c3925"), (0.9, "#7d684c"))
    col = mix(col, paint.hexc("#a6967a"), tip * 0.45 * groove)
    col = mix(col, paint.hexc("#2f3a1e"), between(0.55, 0.70, fbm(v * 11 + 3, 3)) * 0.5)
    col = mix(col, paint.hexc("#3d0d0a"), root * between(0.40, 0.65, fbm(v * 19, 3)) * 0.8)
    col[~horn] = paint.ramp(small, (0.2, "#2a0a08"), (0.8, "#6a2c22"))[~horn]
    return v + n * out[:, None], col, np.where(horn, 0.62, 0.25)


def mane(field, rng):
    """Matted hair in blades: the back of the head and the neck, the shoulders, down the spine,
    the elbows, hips and the backs of the legs. Each: points, half widths, bone, root."""
    spots = []

    def patch(bone, axis, way, count, long, wide, fall, spread=0.45, jitter=0.03):
        for _ in range(count):
            w = unit(np.asarray(way, float) + rng.normal(0, spread, 3))
            a = np.asarray(axis, float) + rng.normal(0, jitter, 3)
            s = np.linspace(0, 0.7, 60)
            P = a + w * s[:, None]
            d = field.at(P)
            i = np.argmax(d > 0)
            if d[0] > 0 or i == 0:
                continue
            q = P[i] - w * 0.010
            L = long * rng.uniform(0.55, 1.35)
            down = unit(np.asarray(fall, float) + rng.normal(0, 0.18, 3))
            t = np.linspace(0, 1, 5)[:, None]
            line = q + L * (t * (0.75 * w * (1 - t) ** 1.3 + down * (0.35 + 0.75 * t)) + 0)
            line[1:] += rng.normal(0, 0.008, (4, 3)) * t[1:]
            spots.append((line, wide * rng.uniform(0.6, 1.4) * np.array([0.8, 1.0, 0.85, 0.52, 0.06]), bone))

    down = V(0, -1, 0.15)
    for y, z, n in [(3.34, -0.12, 60), (3.26, -0.05, 90), (3.17, 0.02, 110), (3.08, 0.07, 120), (3.00, 0.12, 120)]:
        patch("neck", (0, y, z), V(0, 0.35, 1), n, 0.30, 0.0150, V(0, -0.95, 0.42), 0.55, 0.035)
    for x in (-1, 1):
        s = "_r" if x > 0 else "_l"
        for y, z, n in [(3.24, -0.07, 40), (3.12, 0.02, 60)]:
            patch("neck", (0, y, z), V(x, 0.1, 0.2), n, 0.26, 0.0135, V(0.25 * x, -1, 0.05), 0.40, 0.03)
        patch("clav" + s, (0.22 * x, 2.93, 0.08), V(0.25 * x, 1, 0.5), 150, 0.31, 0.0155, V(0.30 * x, -0.9, 0.35), 0.42, 0.08)
        patch("upper" + s, J("upper" + s), V(0.8 * x, 0.55, 0.35), 130, 0.30, 0.0150, V(0.40 * x, -1, 0.10), 0.45, 0.06)
        patch("upper" + s, J("upper" + s) + ARM * V(x, 1, 1) * 0.28, V(0.6 * x, 0.35, 0.6), 80, 0.22, 0.0120, V(0.40 * x, -1, 0.1), 0.45, 0.10)
        patch("fore" + s, J("fore" + s) + ARM * V(x, 1, 1) * 0.04, V(0.3 * x, 0.1, 1), 55, 0.17, 0.0080, V(0.2 * x, -1, 0.35), 0.40, 0.05)
        patch("hips", (0.10 * x, 1.90, 0.13), V(0.8 * x, 0.1, 0.8), 110, 0.25, 0.0130, V(0.1 * x, -1, 0.10), 0.50, 0.06)
        patch("thigh" + s, J("thigh" + s) + V(0, -0.22, 0), V(0.35 * x, 0, 1), 70, 0.16, 0.0085, V(0, -1, 0.10), 0.45, 0.09)
        patch("shin" + s, J("shin" + s) + V(0, -0.26, 0.06), V(0.1 * x, 0, 1), 45, 0.13, 0.0070, V(0, -1, 0.10), 0.40, 0.09)
        patch("foot" + s, J("foot" + s) + V(0, -0.20, -0.09), V(0.2 * x, 0, 1), 34, 0.11, 0.0065, V(0, -1, -0.10), 0.60, 0.04)
    for y, bone in [(2.86, "chest"), (2.74, "chest"), (2.62, "chest"), (2.48, "spine2"), (2.32, "spine2"), (2.18, "spine1"), (2.04, "spine1")]:
        patch(bone, (0, y, 0.16), V(0, 0.15, 1), 60, 0.25, 0.0135, V(0, -1, 0.32), 0.36, 0.04)
    patch("chest", (0, 2.90, -0.05), V(0, 0.2, -1), 70, 0.19, 0.0110, V(0, -1, -0.10), 0.42, 0.06)
    return spots


def blade(line, half, sides=3):
    """One lock: a thin closed prism that ends in a point."""
    d = np.gradient(line, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    side = np.cross(d, V(0.31, 0.22, 0.92)); side /= np.linalg.norm(side, axis=1, keepdims=True)
    up = np.cross(side, d)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = side[:, None] * (np.cos(a)[None] * half[:, None])[..., None] + up[:, None] * (np.sin(a)[None] * half[:, None] * 0.45)[..., None]
    v = (line[:, None] + ring).reshape(-1, 3)
    k = len(line)
    i = np.arange(k * sides).reshape(k, sides)
    return v, np.stack([i[:-1], np.roll(i, -1, 1)[:-1], np.roll(i, -1, 1)[1:], i[1:]], -1).reshape(-1, 4)


# ---------------------------------------------------------------- steps
def save(name, **kw):
    np.savez(WORK / f"wendigo-{name}.npz", **{k: (a.astype(np.float32) if np.asarray(a).dtype == np.float64 else a) for k, a in kw.items()})


def load(name):
    with np.load(WORK / f"wendigo-{name}.npz") as d:
        return {k: d[k] for k in d.files}


surface = lambda rough, bark=0.0: np.stack([rough, np.broadcast_to(bark, len(rough)), np.ones(len(rough))], 1)


def gather(parts):
    v, f, more, k = [], [], [], 0
    for a, b, *m in parts:
        v.append(a); f.append(b + k); more.append(m); k += len(a)
    return np.concatenate(v), np.concatenate(f), [np.concatenate(m) for m in zip(*more)]


def sculpt(step=0.0068):
    rng = np.random.default_rng(12)
    c = body()
    lo, hi = c.bounds()
    lo[1] = -0.02
    field = Field(lo, hi, step).add(c)
    v, f = largest(*field.mesh())
    mat, bone = owners(c.items, v)
    w = np.exp(-(bone - bone.min(1, keepdims=True)) / 0.02)
    idx, w = four(w / w.sum(1, keepdims=True))
    grain, _ = grain_of(v, idx, w, TRUE, TRUE_END)
    home = bone.argmin(1).astype(np.uint8)
    cage_v, cage_f, cage_home, cage_mat = v, f, home, mat
    say(f"clay: {len(v)} points")
    v, f, m2, grain, h2 = refine(v, f, mat, grain, home)
    v, f, m2, grain, h2 = refine(v, f, m2, grain, h2) if len(v) < 1.2e6 else (v, f, m2, grain, h2)
    v, col, rough = finish_body(v, f, m2, grain.astype(float), h2)
    save("body", v=v, f=f, col=col, sur=surface(rough, 0.10 * (m2 == HIDE)), cage=cage_v, cage_f=cage_f, home=cage_home, mat=cage_mat)
    say(f"body: {len(v)} points")
    for name, clay in (("jaw", mandible()), ("horn", antlers(rng))):
        a, b = clay.bounds()
        v, f = Field(a, b, 0.0034 if name == "jaw" else 0.0042).add(clay).mesh()
        v, f = largest(v, f, keep=2, least=2000)
        m, _ = owners(clay.items, v)
        cage_v, cage_f = v, f
        v, f, m = refine(v, f, m)
        if name == "jaw":
            v, col, rough = finish_body(v, f, m, v, np.zeros(len(v), int))
        else:
            v, col, rough = finish_horn(v, f, m)
        save(name, v=v, f=f, col=col, sur=surface(rough, 0.35 if name == "horn" else 0.0), cage=cage_v, cage_f=cage_f)
    say("jaw and antlers")
    parts = []
    for line, r, bone in teeth():
        a, b = prong(line, r, 10)
        for _ in range(2):
            a, b = refine(a, b)
        t = np.linalg.norm(a - line[0], axis=1) / np.linalg.norm(line[-1] - line[0])
        n = fbm(a * 120, 3)
        c_ = paint.ramp(np.clip(t + (n - 0.5) * 0.5, 0, 1), (0, "#2a130c"), (0.35, "#6b5436"), (0.75, "#a8966e"), (1, "#8f7a55"))
        c_ = mix(c_, paint.hexc("#3f0c08"), between(0.52, 0.66, fbm(a * V(60, 18, 60), 3)) * 0.7)
        parts.append((a, b, c_, np.full(len(a), 0.24)))
    v, f, (col, rough) = gather(parts)
    save("teeth", v=v, f=f, col=col, sur=surface(rough))
    import person
    ev = []
    for x in (1, -1):
        p, q = person.ball(24, 48, 1.0)
        glow = between(0.9, 0.0, np.arccos(np.clip(-p[:, 2], -1, 1)))
        ev.append((EYE_AT * V(x, 1, 1) + p * EYE_R, q, mix(np.tile(paint.hexc("#3a2f20"), (len(p), 1)), paint.hexc("#d8cfae"), glow), np.full(len(p), 0.08)))
    v, f, (col, rough) = gather(ev)
    save("eyes", v=v, f=f, col=col, sur=surface(rough))
    locks = mane(field, rng)
    parts = []
    for k, (line, half, bone) in enumerate(locks):
        a, b = blade(line, half)
        t = np.repeat(np.linspace(0, 1, 5), 3)
        a, b, t = refine(a, b, t)
        shade = rng.uniform(0.6, 1.25)
        c_ = paint.ramp(np.clip(t + (fbm(a * V(300, 50, 300), 2) - 0.5) * 0.6, 0, 1), (0, "#0f0c0a"), (0.5, "#2c2520"), (1, "#5a4e43")) * shade
        parts.append((a, b, c_, np.full(len(a), 0.72)))
    v, f, (col, rough) = gather(parts)
    save("fur", v=v, f=f, col=col, sur=surface(rough))
    np.savez(WORK / "wendigo-locks.npz", line=np.array([l for l, _, _ in locks]), half=np.array([h for _, h, _ in locks]), bone=np.array([B[b] for _, _, b in locks]))
    say(f"teeth, eyes and {len(locks)} locks of hair")


def prong(line, r, sides):
    from walker import tube_mesh
    return tube_mesh(np.asarray(line), np.asarray(r), sides)


PARTS = ("body", "jaw", "horn", "teeth", "eyes", "fur")


def high():
    out = {}
    for name in PARTS:
        p = load(name)
        ob = stage.make_mesh(f"wendigo {name}", p["v"], p["f"])
        stage.set_attribute(ob, "paint", p["col"]); stage.set_attribute(ob, "surface", p["sur"])
        ob.data.materials.append(paint.material(f"wendigo {name}", {"body": 0.0006, "jaw": 0.0004, "horn": 0.0006}.get(name, 0.0), 160, clear=0.25 if name in ("teeth", "jaw") else 0.0))
        out[name] = ob
    return out


SHOTS = {"front": (14, 1.7, 9.0, 2.15, 60), "side": (78, 1.9, 9.0, 2.15, 60), "back": (205, 2.6, 9.0, 2.15, 60), "head": (28, 3.30, 2.1, (0, -0.42, 3.42), 60), "close": (-14, 3.2, 1.35, (0, -0.55, 3.30), 60), "hand": (60, 1.2, 1.5, (-1.75, 0, 1.0), 60)}


def look(prefix="wendigo", objects=high):
    stage.fresh()
    objects()
    stage.lights("clay", 1.6)
    only = os.environ.get("SHOTS", "").split(",") if os.environ.get("SHOTS") else list(SHOTS)
    wide = int(os.environ.get("WIDE", 700))
    stage.turntable(WORK / prefix, {k: SHOTS[k] for k in only}, width=wide, height=wide * 5 // 4, samples=int(os.environ.get("SAMPLES", 40)))
    say("pictures")


# ---------------------------------------------------------------- the game's model
BUDGET = {"body": 30000, "jaw": 1800, "horn": 5200}
DENSITY = {"body": 1.0, "jaw": 1.7, "horn": 0.9, "teeth": 1.6, "eyes": 1.6, "fur": 0.42}
REACH = {"body": (0.014, 0.020), "jaw": (0.006, 0.008), "horn": (0.008, 0.012), "teeth": (0.003, 0.004), "eyes": (0.002, 0.003), "fur": (0.004, 0.006)}


def low():
    import bpy
    import lowpoly as L
    stage.fresh()
    obs = []

    def part(name, v, f, w, stiff=0, patch=None, smart=None):
        idx, ww = four(w)
        ob = stage.make_mesh(f"low {name}", v, f)
        stage.set_attribute(ob, "bones", idx.astype(float)); stage.set_attribute(ob, "weights", ww)
        stage.set_attribute(ob, "stiff", np.broadcast_to(np.asarray(stiff, float), len(v)).copy())
        L.unwrap(ob, patch, smart=smart)
        L.even(ob, DENSITY[name])
        obs.append(ob)
        say(f"  {name}: {len(f)} triangles")

    m = load("body")
    v, f = m["cage"].astype(float), m["cage_f"]
    head = np.isin(m["home"], [B["head"], B["jaw"], B["lips"]])
    hand = np.isin(m["home"], [B[b] for b in BONES if b.startswith(("finger", "thumb", "hand"))])
    lv, lf = L.fewer(v, f, BUDGET["body"], keep=0.75 * head + 0.40 * hand)
    at, _ = L.nearest(v, lv)
    home, mat = m["home"][at].astype(int), m["mat"][at]
    names = np.array(BONES)[home]
    width = np.full(len(lv), 0.060)
    for test, size in ((("finger", "thumb"), 0.012), (("hand",), 0.030), (("toes", "foot"), 0.030), (("head", "jaw", "lips"), 0.016), (("neck",), 0.050)):
        width[[n.startswith(test) for n in names]] = size
    width[(mat == BONE) & (lv[:, 1] > 3.2)] = 0.004
    w = L.spread_weights(L.one_hot(home), lv, lf, width)
    fh = home[lf]
    fh = np.where(fh[:, 1] == fh[:, 2], fh[:, 1], fh[:, 0])
    x, y, z = np.eye(3)
    group, ways = np.zeros(len(lf), int), {}
    for i, (test, dirs) in enumerate([
        (lambda b: b in ("hips", "spine1", "spine2", "chest") or b.startswith("clav"), [-z, z, x, -x, y]),
        (lambda b: b in ("neck", "head", "lips", "jaw"), [x, -x, -y, y, -z]),
        *[(lambda b, k=k: b == k, [V(0.8 * s, 0.6, 0), V(-0.8 * s, -0.6, 0)]) for t, s in (("_r", 1), ("_l", -1)) for k in (f"upper{t}", f"fore{t}")],
        *[(lambda b, t=t: b.startswith(("hand", "finger", "thumb")) and b.endswith(t), [V(0.8 * s, 0.6, 0), V(-0.8 * s, -0.6, 0)]) for t, s in (("_r", 1), ("_l", -1))],
        *[(lambda b, k=k + t: b == k, [-z, z]) for t in ("_r", "_l") for k in ("thigh", "shin")],
        *[(lambda b, t=t: b in (f"foot{t}", f"toes{t}"), [x, -x, -y]) for t in ("_r", "_l")],
    ]):
        mine = np.isin(fh, [B[b] for b in BONES if test(b)])
        group[mine] = i
        ways[i] = dirs
    part("body", lv, lf, w, 0, L.charts(lv, lf, group, ways))
    for name, bone in (("jaw", "jaw"), ("horn", "head")):
        d = load(name)
        a, b = L.fewer(d["cage"].astype(float), d["cage_f"], BUDGET[name])
        part(name, a, b, L.one_hot(np.full(len(a), B[bone])), 1, smart=66)
    parts = []
    for line, r, bone in teeth():
        a, b = prong(line[[0, 2, 4, -1]] if len(line) > 6 else line[[0, 2, 4, 5]], np.asarray(r)[[0, 2, 4, -1]], 5)
        parts.append((a, L.triangles(b), np.full(len(a), B[bone])))
    v, f, (bone,) = gather(parts)
    part("teeth", v, f, L.one_hot(bone), 1, smart=80)
    import person
    parts = []
    for s in (1, -1):
        p, q = person.ball(8, 14, 0.66)
        used, q = person.one_pole(p, q)
        parts.append((EYE_AT * V(s, 1, 1) + p[used] * EYE_R, q, np.zeros(len(used))))
    v, f, _ = gather(parts)
    part("eyes", v, f, L.one_hot(np.full(len(v), B["head"])), 1)
    d = np.load(WORK / "wendigo-locks.npz")
    parts = []
    for line, half, bone in zip(d["line"], d["half"], d["bone"]):
        a, b = blade(line[[0, 2, 4]], half[[0, 2, 4]] * V(1, 1.0, 1))
        parts.append((a, L.triangles(b), np.full(len(a), bone)))
    v, f, (bone,) = gather(parts)
    at, far = L.nearest(lv, v)
    root = np.repeat(np.arange(len(v) // 9), 9)
    first = at.reshape(-1, 9)[:, 0]
    part("fur", v, f, w[first][root], 2, smart=75)
    L.pack(obs, 0.0022)
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / "wendigo-low.blend"), compress=True)
    say(f"low: {sum(len(o.data.polygons) for o in obs)} triangles")


def bake_maps(size=2048):
    import bake as K
    import giant as G
    import walker as W
    stage.fresh()
    a, b = W.lows("wendigo"), high()
    G.write_maps(K.bake([(a[n], b[n], *REACH[n]) for n in PARTS], size, occlusion=0.30, log=say), "wendigo")
    say("maps")


def look_low():
    def objects():
        import bake as K
        import walker as W
        m = K.textured("wendigo", WORK, "wendigo")
        for o in W.lows("wendigo").values():
            o.data.materials.clear(); o.data.materials.append(m)
    look("wendigo-low", objects)


STEPS = {"sculpt": sculpt, "look": look, "low": low, "bake": bake_maps, "look-low": look_low}

if __name__ == "__main__":
    for step in sys.argv[sys.argv.index("--") + 1:]:
        STEPS[step]()
