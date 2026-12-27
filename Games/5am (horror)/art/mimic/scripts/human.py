"""human.py
@version 4.0.0

An ordinary man for the lost hiker: MakeHuman's base mesh, its shapes for face and
age, its photographed skin, eyes and brows (all CC0), brought to the size and the
place of the hiker's skeleton. `person()` gives head, neck and hands as points with
colours; everything uncanny is done to them later, in melt.py.

Set MAKEHUMAN to a folder with `mh/` (the makehuman repository: 3dobjs and targets)
and `x/` (makehuman_system_assets_cc0.zip, unpacked).
"""
import os
from functools import lru_cache
from pathlib import Path

import bpy
import numpy as np

from skeleton import ARM, B, HIKER, HIKER_END, V

ROOT = Path(os.environ.get("MAKEHUMAN", "/nonexistent"))
DATA = ROOT / "mh" / "makehuman" / "data"
SKIN = "middleage_caucasian_male/middleage_lightskinned_male_diffuse.png"
# How much of each shape he is made of.
MAN = {
    "macrodetails/caucasian-male-young": 0.72, "macrodetails/caucasian-male-old": 0.28,
    "macrodetails/universal-male-young-averagemuscle-averageweight": 0.72,
    "macrodetails/universal-male-old-averagemuscle-averageweight": 0.28,
    "nose/nose-scale-vert-incr": 0.15, "nose/nose-hump-incr": 0.22, "nose/nose-volume-incr": 0.25,
    "chin/chin-width-incr": 0.20, "chin/chin-prominent-incr": 0.15,
    "head/head-oval": 0.25, "head/head-fat-incr": 0.10,
    "eyes/l-eye-bag-incr": 0.20, "eyes/r-eye-bag-incr": 0.24,
    "eyes/l-eye-corner2-down": 0.25, "eyes/r-eye-corner2-down": 0.30,
    "mouth/mouth-scale-horiz-incr": 0.18, "mouth/mouth-laugh-lines-out": 0.35,
    # A tired, friendly face.
    "expression/units/caucasian/mouth-corner-puller": 0.34,
    "expression/units/caucasian/eyebrows-left-inner-up": 0.28, "expression/units/caucasian/eyebrows-right-inner-up": 0.22,
    "expression/units/caucasian/eye-left-slit": 0.12, "expression/units/caucasian/eye-right-slit": 0.12,
}


def read_obj(path, group=None):
    v, t, f, ft, now = [], [], [], [], None
    for line in open(path):
        k = line.split()
        if not k:
            continue
        if k[0] == "v":
            v.append([float(x) for x in k[1:4]])
        elif k[0] == "vt":
            t.append([float(x) for x in k[1:3]])
        elif k[0] in ("g", "o"):
            now = k[1] if len(k) > 1 else None
        elif k[0] == "f" and (group is None or now == group):
            c = [q.split("/") for q in k[1:]]
            if len(c) == 3:
                c.append(c[2])
            f.append([int(q[0]) - 1 for q in c])
            ft.append([int(q[1]) - 1 for q in c])
    return np.array(v), np.array(t), np.array(f), np.array(ft)


@lru_cache
def base():
    v, t, f, ft = read_obj(DATA / "3dobjs" / "base.obj", "body")
    for name, share in MAN.items():
        path = DATA / "targets" / f"{name}.target"
        d = np.array([[float(x) for x in k.split()] for k in open(path) if k.strip() and not k.startswith("#")])
        if not len(d):
            continue
        v[d[:, 0].astype(int)] += d[:, 1:4] * share
    return v, t, f, ft


@lru_cache
def middle():
    """Where the middle between his eyes is, in MakeHuman's own space, and the size to give him."""
    v = base()[0]
    eyes = [ours(kind)[0] for kind in ("eyes/high-poly/high-poly",)][0]
    left, right = eyes[eyes[:, 0] > 0], eyes[eyes[:, 0] < 0]
    c = (((left.max(0) + left.min(0)) / 2) + ((right.max(0) + right.min(0)) / 2)) / 2
    return c


def ours(name):
    """A piece of clothing, as MakeHuman calls eyes and brows too, put on this man."""
    v = base()[0]
    folder = ROOT / "x" / Path(name).parent
    stem = Path(name).name
    p, t, f, ft = read_obj(folder / f"{stem}.obj")
    rows, scale, on = [], {}, False
    for line in open(folder / f"{stem}.mhclo"):
        k = line.split()
        if not k or k[0].startswith("#"):
            continue
        if k[0] in ("x_scale", "y_scale", "z_scale"):
            scale["xyz".index(k[0][0])] = (int(k[1]), int(k[2]), float(k[3]))
        elif k[0] == "verts":
            on = True
        elif on and len(k) in (1, 9) and k[0].lstrip("-").isdigit():
            rows.append([float(x) for x in k] if len(k) == 9 else [float(k[0])] * 3 + [1, 0, 0, 0, 0, 0])
        elif on and rows:
            on = False
    r = np.array(rows)
    s = np.array([abs(v[scale[a][0], a] - v[scale[a][1], a]) / scale[a][2] for a in range(3)])
    i = r[:, :3].astype(int)
    out = sum(v[i[:, k]] * r[:, 3 + k:4 + k] for k in range(3)) + r[:, 6:9] * s
    return out, t, f, ft


EYES = V(0, 1.632, -0.083)  # the point between his eyes, on the hiker's skeleton
SIZE = 0.1


def place(p):
    """From MakeHuman's space (decimetres, facing +z) onto the hiker."""
    q = (np.asarray(p) - middle()) * SIZE
    return q * V(-1, 1, -1) + EYES


def finer(v, t, f, ft, levels):
    """Splits every face, and keeps its place on the picture. Returns points, quads and a picture place for each point."""
    me = bpy.data.meshes.new("finer")
    me.from_pydata(v.tolist(), [], [list(dict.fromkeys(q)) for q in f.tolist()])
    uv = me.uv_layers.new(name="skin")
    flat = [t[b] for q, qt in zip(f, ft) for a, b in dict(zip(q.tolist(), qt.tolist())).items()]
    uv.uv.foreach_set("vector", np.array(flat, np.float32).ravel())
    ob = bpy.data.objects.new("finer", me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("finer", "SUBSURF")
    mod.levels = mod.render_levels = levels
    mod.boundary_smooth = "PRESERVE_CORNERS"
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    out = ev.to_mesh()
    p = np.empty(len(out.vertices) * 3, np.float32); out.vertices.foreach_get("co", p)
    at = np.empty(len(out.loops), np.int32); out.loops.foreach_get("vertex_index", at)
    uvs = np.empty(len(out.loops) * 2, np.float32); out.uv_layers["skin"].uv.foreach_get("vector", uvs)
    where = np.zeros((len(out.vertices), 2)); where[at] = uvs.reshape(-1, 2)
    quads = at.reshape(-1, 4).astype(int)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    return p.reshape(-1, 3).astype(float), quads, where


@lru_cache
def picture(path):
    im = bpy.data.images.load(str(ROOT / "x" / path))
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)  # as stored: sRGB numbers
    return a.reshape(im.size[1], im.size[0], 4)


def sample(path, uv):
    """The colour of a picture at these places, as linear light."""
    a = picture(path)
    h, w = a.shape[:2]
    x, y = np.clip(uv[:, 0], 0, 1) * (w - 1), np.clip(uv[:, 1], 0, 1) * (h - 1)
    x0, y0 = np.minimum(x.astype(int), w - 2), np.minimum(y.astype(int), h - 2)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    c = (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy
    rgb = c[:, :3]
    rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    return rgb, c[:, 3]


def cut(v, t, f, ft, keep):
    """Only the faces whose points are all kept."""
    ok = keep[f].all(1)
    f, ft = f[ok], ft[ok]
    used = np.unique(f); back = np.full(len(v), -1); back[used] = np.arange(len(used))
    return v[used], t, back[f], ft, used



@lru_cache
def rig():
    """MakeHuman's joints on this man, and which of its bones each point follows."""
    import json
    v = read_all()
    d = json.load(open(DATA / "rigs" / "default.mhskel"))
    joints = {k: v[i].mean(0) for k, i in d["joints"].items()}
    weights = json.load(open(DATA / "rigs" / "default_weights.mhw"))["weights"]
    return joints, weights


@lru_cache
def read_all():
    return base()[0]


def share(bones):
    """How much each point follows any of these bones."""
    out = np.zeros(len(read_all()))
    for b in bones:
        rows = rig()[1].get(b)
        if rows:
            r = np.array(rows)
            out[r[:, 0].astype(int)] += r[:, 1]
    return np.clip(out, 0, 1)


def hand_frame(side, x):
    """Turns one of his hands onto the hiker's wrist: fingers along the arm, the back of the hand out."""
    j = rig()[0]
    at = lambda b, end="head": j[f"{b}.{side}____{end}"]
    wrist = at("wrist")
    unit = lambda a: a / np.linalg.norm(a)
    d = unit(at("finger3-1") - wrist)
    a = at("finger2-1") - at("finger5-1")
    a = unit(a - d * (a @ d))
    from_ = np.stack([d, a, np.cross(d, a)])
    D = ARM * V(x, 1, 1)
    F = V(0, 0, -1)
    to = np.stack([D, F, np.cross(D, F)])
    R = to.T @ from_
    goal = HIKER[B["hand_r" if x > 0 else "hand_l"]]
    return lambda p: (np.asarray(p) - wrist) @ R.T * SIZE + goal


def finger_joints():
    out = {}
    for side, x, s in (("R", 1, "_r"), ("L", -1, "_l")):
        put = hand_frame(side, x)
        j = rig()[0]
        for name, k in (("finger0", 2), ("finger1", 3), ("finger2", 4), ("thumb", 1)):
            for part, n in (("a", 1), ("b", 2)):
                out[f"{name}{part}{s}"] = put(j[f"finger{k}-{n}.{side}____head"])
    return out


if __name__ == "__main__":
    for k, p in finger_joints().items():
        print(k, p.round(4).tolist(), HIKER[B[k]].round(4).tolist())
