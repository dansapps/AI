"""skeleton.py
@version 4.0.0

The mimic's 40 bones, exactly as the game has them (src/ai/body/Rig.js reads them
from mimic.bin). Both forms use the same bones; only the distances differ. The poses
in poses.js depend on these numbers, so do not move a joint without the game.

Units are metres, in the game's own directions: y is up, the creature faces -z and
its right hand is on +x. `to_blender` turns that into Blender's directions.
"""
import numpy as np

V = lambda *a: np.array(a, float)
ARM = V(0.6, -0.8, 0)  # the way both arms point at rest
OUT = V(0.8, 0.6, 0)  # out of the back of the right hand

CENTRE = [
    ("hips", None, V(0, 0.95, 0), V(0, 1.86, 0.10)),
    ("spine1", "hips", V(0, 1.06, 0), V(0, 2.10, 0.13)),
    ("spine2", "spine1", V(0, 1.19, 0), V(0, 2.40, 0.13)),
    ("chest", "spine2", V(0, 1.32, 0), V(0, 2.70, 0.09)),
    ("neck", "chest", V(0, 1.49, 0.0), V(0, 3.06, 0.02)),
    ("head", "neck", V(0, 1.575, 0.0), V(0, 3.30, -0.17)),
    ("jaw", "head", V(0, 1.56, -0.02), V(0, 3.33, -0.20)),
    ("lips", "head", V(0, 1.590, -0.01), V(0, 3.26, -0.50)),
]
SH_H, SH_T = V(0.175, 1.425, 0.0), V(0.40, 2.98, 0.05)
EL_H, EL_T = SH_H + ARM * 0.35, SH_T + ARM * 0.98
WR_H, WR_T = EL_H + ARM * 0.36, EL_T + ARM * 1.04
SIDE = [
    ("clav", "chest", V(0.05, 1.44, 0.0), V(0.10, 2.94, 0.06)),
    ("upper", "clav", SH_H, SH_T),
    ("fore", "upper", EL_H, EL_T),
    ("hand", "fore", WR_H, WR_T),
    ("thigh", "hips", V(0.095, 0.90, 0.0), V(0.19, 1.80, 0.10)),
    ("shin", "thigh", V(0.105, 0.49, -0.005), V(0.23, 1.10, -0.06)),
    ("foot", "shin", V(0.11, 0.095, 0.015), V(0.245, 0.46, 0.14)),
    ("toes", "foot", V(0.115, 0.035, -0.10), V(0.255, 0.10, -0.02)),
]
# The man's fingers have their joints where MakeHuman's hands do (human.py prints them).
MAN = {"finger0a": (0.6624, 0.7661, -0.0275), "finger0b": (0.6716, 0.7402, -0.0313), "finger1a": (0.6664, 0.7698, 0.0), "finger1b": (0.6761, 0.7351, 0.0051),
       "finger2a": (0.6626, 0.7753, 0.0206), "finger2b": (0.6713, 0.7461, 0.0304), "thumba": (0.6220, 0.8228, -0.0259), "thumbb": (0.6106, 0.7998, -0.0464)}
for i, (z, spread) in enumerate([(-0.030, -0.16), (0.0, 0.0), (0.030, 0.18)]):
    d = ARM * np.cos(spread) + V(0, 0, 1) * np.sin(spread)
    kt = WR_T + ARM * 0.30 + V(0, 0, z * 2.7)
    SIDE.append((f"finger{i}a", "hand", V(*MAN[f"finger{i}a"]), kt))
    SIDE.append((f"finger{i}b", f"finger{i}a", V(*MAN[f"finger{i}b"]), kt + d * 0.24))
d = ARM * 0.62 + V(0, 0, -1) * 0.78
kt = WR_T + ARM * 0.10 + V(0, 0, -0.085)
SIDE.append(("thumba", "hand", V(*MAN["thumba"]), kt))
SIDE.append(("thumbb", "thumba", V(*MAN["thumbb"]), kt + d * 0.19))

FLIP = V(-1, 1, 1)
BONES, PARENT, HIKER, TRUE = [], [], [], []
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
    LEADS |= {f"{a}{s}": f"{b}{s}" for a, b in [
        ("clav", "upper"), ("upper", "fore"), ("fore", "hand"), ("thigh", "shin"), ("shin", "foot"), ("foot", "toes"),
        ("hand", "finger1a"), ("finger0a", "finger0b"), ("finger1a", "finger1b"), ("finger2a", "finger2b"), ("thumba", "thumbb")]}


def ends(joints, form):
    out = joints.copy()
    for n, i in B.items():
        if n in LEADS:
            out[i] = joints[B[LEADS[n]]]
        elif n[:-3] in ("finger0", "finger1", "finger2", "thumb") and n[-3] == "b":
            d = joints[i] - joints[PARENT[i]]
            out[i] = joints[i] + d * (1.05 if form == "true" else 1.55)
        elif n.startswith("toes"):
            out[i] = joints[i] + (V(0, -0.06, -0.16) if form == "true" else V(0, -0.005, -0.09))
        elif n == "head":
            out[i] = joints[i] + (V(0, 0.12, -0.10) if form == "true" else V(0, 0.19, 0))
        elif n == "jaw":
            out[i] = joints[i] + (V(0, -0.18, -0.62) if form == "true" else V(0, -0.03, -0.07))
        elif n == "lips":
            out[i] = joints[i] + V(0, -0.05, -0.05)
    return out


HIKER_END, TRUE_END = ends(HIKER, "hiker"), ends(TRUE, "true")

# The one part both forms share is the face; the giant's is the same face, larger.
HIKER_FACE = V(0, 1.615, -0.016)
TRUE_FACE = V(0, 3.690, -0.315)
FACE_SCALE = 1.35


def to_blender(p):
    """Game directions to Blender's: up is z there, and the creature faces -y."""
    p = np.asarray(p)
    return np.stack([-p[..., 0], p[..., 2], p[..., 1]], -1)


def to_game(p):
    p = np.asarray(p)
    return np.stack([-p[..., 0], p[..., 2], p[..., 1]], -1)


def grain_frames(joints, tips):
    """Turns each bone's length to run along y, so bark runs along every limb."""
    R, off = np.zeros((NB, 3, 3)), np.zeros((NB, 3))
    for i, n in enumerate(BONES):
        p = PARENT[i]
        d = tips[i] - joints[i]
        d /= np.linalg.norm(d)
        R[i] = np.eye(3)
        if not (n in ("hips", "spine1", "spine2", "chest", "neck", "head", "jaw", "lips") or n.startswith(("clav", "foot", "toes"))):
            up = V(0, -1, 0)
            axis = np.cross(d, up); s = np.linalg.norm(axis); k = d @ up
            if s > 1e-6:
                a = axis / s
                K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
                R[i] = np.eye(3) + s * K + (1 - k) * K @ K
        off[i] = joints[i] if p < 0 else R[p] @ (joints[i] - joints[p]) + off[p]
    return R, off


def grain_of(v, idx, w, joints, tips):
    """Where each point is when every limb hangs straight, and how to turn normals there."""
    R, off = grain_frames(joints, tips)
    local = np.einsum("nkij,nkj->nki", R[idx], v[:, None] - joints[idx]) + off[idx]
    return np.einsum("nk,nki->ni", w, local), lambda n: np.einsum("nk,nkij,nj->ni", w, R[idx], n)
