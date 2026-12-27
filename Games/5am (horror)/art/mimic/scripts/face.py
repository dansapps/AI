"""face.py
@version 3.0.0

The face both forms share. It is meant to be nearly right: a person's face made by
something that has only seen one from the outside. Lids that never quite close,
black eyes, too many small teeth, no brows and no lashes.

Measured on a person of 1.78 m, from the point the game calls the middle of the face.
"""
import numpy as np

from clay import Clay, along, curve
from skeleton import V

SKIN, GUM, TOOTH, EYE, INNER = 4, 5, 6, 7, 9
EYE_AT, EYE_R = V(0.0318, 0.0125, -0.0640), 0.0126
LIPS_JOINT = V(0, 1.585, -0.03) - V(0, 1.615, -0.016)


def face(c, at, size=1.0):
    P = lambda x, y, z: np.asarray(at) + V(x, y, z) * size
    s = size
    egg = lambda p, r, melt, mat=SKIN, cut=False, b="head", turn=(0, 0, 0): c.egg(b, P(*p), np.array(r) * s, melt * s, mat, cut, turn)
    tube = lambda pts, r, melt, mat=SKIN, cut=False, b="head", n=9: c.tube(b, curve([P(*p) for p in pts], n), np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r) * s, melt * s, mat, cut)

    # Skull, and the long lower face hanging from it.
    egg((0, 0.046, 0.016), (0.0715, 0.074, 0.094), 0.01)
    egg((0, 0.058, -0.030), (0.052, 0.040, 0.046), 0.030)
    egg((0, -0.026, 0.006), (0.0560, 0.074, 0.074), 0.035)
    egg((0, -0.022, -0.030), (0.0545, 0.040, 0.0465), 0.030)  # middle of the face
    egg((0, -0.056, -0.034), (0.0400, 0.044, 0.0440), 0.028)
    egg((0, -0.0390, -0.0660), (0.0250, 0.0250, 0.0200), 0.018)  # what the nose and lips sit on
    for x in (-1, 1):
        tube([(x * 0.0570, -0.018, 0.020), (x * 0.0510, -0.060, 0.002), (x * 0.0350, -0.0880, -0.034), (x * 0.0120, -0.1000, -0.058)], [0.010, 0.011, 0.011, 0.011], 0.024, b="lips")
        egg((x * 0.0415, -0.0085, -0.0500), (0.0170, 0.0105, 0.0190), 0.022, turn=(0, x * -34, x * -12))  # cheekbone
        egg((x * 0.0270, -0.0300, -0.0600), (0.0170, 0.0200, 0.0150), 0.018, turn=(0, x * -24, 0))
        egg((x * 0.0590, -0.0440, -0.0480), (0.0130, 0.0240, 0.0200), 0.030, cut=True, turn=(0, x * 26, x * 14))  # sunken under it
        egg((x * 0.0740, 0.0400, -0.0350), (0.0150, 0.0260, 0.0260), 0.022, cut=True)  # temples
        # Brow, higher in the middle, as if about to cry.
        tube([(x * 0.0060, 0.0290, -0.0815), (x * 0.0200, 0.0345, -0.0800), (x * 0.0380, 0.0315, -0.0705), (x * 0.0520, 0.0190, -0.0540)], [0.0060, 0.0066, 0.0062, 0.0050], 0.015)
        # Eye: socket, ball, lids, and the slit between them.
        eye = EYE_AT * V(x, 1, 1)
        egg(tuple(eye + V(x * 0.0005, -0.0005, -0.0190)), (0.0190, 0.0135, 0.0130), 0.012, cut=True, turn=(0, x * -14, x * -7))
        egg(tuple(eye), (0.0146, 0.0146, 0.0146), 0.006)
        tube([(eye[0] - x * 0.0150, eye[1] + 0.0010, -0.0730), (eye[0] - x * 0.0060, eye[1] + 0.0083, -0.0757), (eye[0] + x * 0.0060, eye[1] + 0.0080, -0.0733), (eye[0] + x * 0.0155, eye[1] - 0.0010, -0.0645)], [0.0016, 0.0024, 0.0024, 0.0016], 0.0035)
        tube([(eye[0] - x * 0.0145, eye[1] - 0.0030, -0.0730), (eye[0] - x * 0.0040, eye[1] - 0.0090, -0.0745), (eye[0] + x * 0.0070, eye[1] - 0.0084, -0.0720), (eye[0] + x * 0.0150, eye[1] - 0.0025, -0.0640)], [0.0015, 0.0021, 0.0021, 0.0015], 0.0035)
        tube([(eye[0] - x * 0.0120, eye[1] - 0.0110, -0.0745), (eye[0] - x * 0.0010, eye[1] - 0.0172, -0.0725), (eye[0] + x * 0.0120, eye[1] - 0.0145, -0.0655)], [0.0022, 0.0036, 0.0022], 0.006)  # bag under it
        egg(tuple(eye + V(x * 0.0004, -0.0004, -0.0125)), (0.0134, 0.0060, 0.0120), 0.0014, INNER, True, turn=(0, x * -12, x * -8))
        # Fold from the nose to the corner of the mouth.
        tube([(x * 0.0150, -0.0230, -0.0850), (x * 0.0225, -0.0400, -0.0815), (x * 0.0290, -0.0590, -0.0700)], [0.0012, 0.0024, 0.0012], 0.008, cut=True)
    # Nose.
    tube([(0, 0.0230, -0.0765), (0, 0.0060, -0.0850), (0, -0.0120, -0.0945), (0, -0.0215, -0.0995)], [0.0058, 0.0052, 0.0060, 0.0080], 0.010)
    egg((0, -0.0245, -0.0985), (0.0082, 0.0072, 0.0082), 0.006)
    for x in (-1, 1):
        egg((x * 0.0108, -0.0268, -0.0885), (0.0064, 0.0068, 0.0096), 0.005, turn=(0, x * -18, 0))
        egg((x * 0.0056, -0.0330, -0.0925), (0.0030, 0.0040, 0.0056), 0.0022, INNER, True, turn=(0, x * -16, 0))
    # Mouth: thin, wide, and a little open.
    egg((0, -0.0560, -0.0560), (0.0315, 0.0190, 0.0300), 0.014)
    for x in (-1, 1):
        tube([(x * 0.0285, -0.0600, -0.0690), (x * 0.0170, -0.0550, -0.0812), (x * 0.0060, -0.0512, -0.0872), (0, -0.0524, -0.0876)], [0.0017, 0.0034, 0.0040, 0.0038], 0.005)
        tube([(x * 0.0280, -0.0612, -0.0690), (x * 0.0160, -0.0668, -0.0795), (x * 0.0060, -0.0694, -0.0845), (0, -0.0696, -0.0850)], [0.0017, 0.0038, 0.0046, 0.0046], 0.005, b="lips")
        tube([(x * 0.0035, -0.0370, -0.0905), (x * 0.0048, -0.0480, -0.0885)], [0.0014, 0.0016], 0.005)  # under the nose
    egg((0, -0.0800, -0.0790), (0.0160, 0.0036, 0.0060), 0.008, cut=True, b="lips")
    egg((0, -0.0955, -0.0660), (0.0195, 0.0145, 0.0160), 0.014, b="lips")
    egg((0, -0.0605, -0.0800), (0.0222, 0.0037, 0.0260), 0.0026, INNER, True)
    egg((0, -0.0590, -0.0500), (0.0235, 0.0135, 0.0290), 0.004, INNER, True)
    return c


def small_teeth(at, size=1.0):
    """Rows of (centre, half size, turn, bone): too many, too small, a bit crooked."""
    rng = np.random.default_rng(5)
    out = []
    for upper in (True, False):
        n = 13 if upper else 12
        for i in range(n):
            t = np.radians(-76 + 152 * i / (n - 1))
            p = V(np.sin(t) * 0.0205, -0.0585 if upper else -0.0655, -0.0530 - np.cos(t) * 0.0255)
            half = V(0.00205, 0.0034 if upper else 0.0030, 0.0014) * rng.uniform(0.88, 1.08, 3)
            out.append((np.asarray(at) + p * size, half * size, (rng.uniform(-7, 7), np.degrees(-t), rng.uniform(-6, 6)), "head" if upper else "lips"))
    return out


if __name__ == "__main__":
    import time
    import stage
    from clay import Field, largest, owners
    t = time.time()
    c = face(Clay(), (0, 0, 0))
    lo, hi = c.bounds()
    v, f = largest(*Field(lo, hi, 0.0010).add(c).mesh())
    print("face", len(v), round(time.time() - t, 1), "s")
    stage.fresh(); stage.lights("clay", 0.075)
    for ob in [o for o in __import__("bpy").data.objects if o.type == "LIGHT"]:
        ob.location.z -= 0.15
    ob = stage.make_mesh("face", v, f); ob.data.materials.append(stage.clay_material((0.5, 0.42, 0.37), 0.45))
    eye = stage.clay_material((0.01, 0.01, 0.01), 0.05)
    for x in (-1, 1):
        k = Clay(); k.egg("head", EYE_AT * V(x, 1, 1), (EYE_R,) * 3)
        lo, hi = k.bounds()
        stage.make_mesh("eye", *Field(lo, hi, 0.0008).add(k).mesh()).data.materials.append(eye)
    k = Clay()
    for p, h, turn, b in small_teeth((0, 0, 0)):
        k.box(b, p, h, min(h) * 0.7, 0.0002, TOOTH, turn=turn)
    lo, hi = k.bounds()
    stage.make_mesh("teeth", *Field(lo, hi, 0.0005).add(k).mesh()).data.materials.append(stage.clay_material((0.45, 0.38, 0.25), 0.3))
    stage.turntable(stage.WORK / "face", {"front": (0, 0.0, 0.62, -0.012, 70), "three": (38, 0.0, 0.62, -0.012, 70), "side": (88, 0.0, 0.62, -0.012, 70)}, width=640, height=760, samples=24)
