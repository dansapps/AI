"""giant.py
@version 3.1.0

Builds the true form, step by step. Every step leaves its result in work/, so one
can be run again without the others:

  sculpt   clay, bark, teeth and face                     work/giant-body.npz, ...
  dress    lets the torn coat fall on it                  work/giant-rags.npz, ...
  look     pictures of the finished sculpt
"""
import sys
import time

import numpy as np

import face as F
import paint
import rags
import stage
import true_form as T
from clay import Clay, Field, compact, largest, normals, owners, refine
from cloth import distance_to_edge, thicken
from noise import between, fbm, ridge
from skeleton import FACE_SCALE, TRUE_FACE, V

WORK = stage.WORK
t0 = time.time()
say = lambda *a: print(*a, f"({time.time() - t0:.0f} s)", flush=True)


def save(name, **kw):
    np.savez(WORK / f"{name}.npz", **{k: (a.astype(np.float32) if np.asarray(a).dtype == np.float64 else a) for k, a in kw.items()})


def load(name):
    with np.load(WORK / f"{name}.npz", allow_pickle=False) as d:
        return {k: d[k] for k in d.files}


def surface(rough, bark=0.0, ao=1.0):
    n = len(rough)
    return np.stack([rough, np.broadcast_to(bark, n), np.broadcast_to(ao, n)], 1)


def face_parts(at, size, step=0.0011, cut=0.012, dirt=0.0):
    """The face, its eyes and its teeth, painted. The back of the head is left away."""
    c = F.face(Clay(), at, size)
    lo, hi = c.bounds()
    v, f = largest(*Field(lo, hi, step * size).add(c).mesh())
    local = (v - at) / size
    keep = (local[:, 2] < cut)
    v, f = compact(v, f[keep[f].all(1)])
    local = (v - at) / size
    mat, bone = owners(c.items, v)
    n = normals(v, f)
    col, rough = paint.face(local, mat, dirt)
    # Skin: fine creases, and pores on the nose and cheeks.
    crease = (ridge(local * V(130, 210, 130), 2) - 0.5) * 0.00022 + (fbm(local * 300, 2) - 0.5) * 0.00030
    droop = (fbm(local * V(34, 20, 34) + 8, 3) - 0.5) * 0.0016
    v = v + n * ((crease + droop) * (mat != T.INNER) * size)[:, None]
    parts = {"face": dict(v=v, f=f, col=col, sur=surface(rough), bone=bone)}
    ev, ef, tv, tf, tc, tb = [], [], [], [], [], []
    for x in (-1, 1):
        a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 40, endpoint=False), np.linspace(0, np.pi, 21))
        p = np.stack([np.cos(a) * np.sin(b), np.sin(a) * np.sin(b), -np.cos(b)], -1).reshape(-1, 3)
        i = np.arange(len(p)).reshape(21, 40)
        ef.append(np.stack([i[:-1], np.roll(i, -1, 1)[:-1], np.roll(i, -1, 1)[1:], i[1:]], -1).reshape(-1, 4) + sum(map(len, ev)))
        ev.append(np.asarray(at) + (F.EYE_AT * V(x, 1, 1) + p * F.EYE_R) * size)
    ev, ef = np.concatenate(ev), np.concatenate(ef)
    parts["eyes"] = dict(v=ev, f=ef, col=np.tile(paint.hexc("#0b0908"), (len(ev), 1)), sur=surface(np.full(len(ev), 0.05)))
    for p, h, turn, bone in F.small_teeth(at, size):
        k = Clay()
        k.box(bone, p, h, min(h) * 0.8, 0.0002, T.TOOTH, turn=turn)
        a, b = k.bounds()
        v_, f_ = Field(a, b, 0.00045 * size).add(k).mesh()
        h_ = np.clip((v_[:, 1] - p[1]) / h[1] * (-0.5 if bone == "head" else 0.5) + 0.5, 0, 1)
        tf.append(f_ + sum(map(len, tv))); tv.append(v_); tc.append(h_); tb.append(np.full(len(v_), bone == "lips"))
    tv, tf, tc = np.concatenate(tv), np.concatenate(tf), np.concatenate(tc)
    col = paint.ramp(tc, (0, "#33251a"), (0.4, "#6d5f45"), (1, "#8f8468"))
    parts["small teeth"] = dict(v=tv, f=tf, col=col, sur=surface(np.full(len(tv), 0.3)), low=np.concatenate(tb))
    return parts


def sculpt():
    m, items, field = T.sculpt()
    say("clay and bark")
    n = normals(m["v"], m["f"])
    col, rough, bark = paint.giant(m["v"], n, m)
    save("giant-body", v=m["v"], f=m["f"], smooth=m["smooth"], col=col, sur=surface(rough, bark), mat=m["mat"], on=m["on"], calm=m["calm"], home=m["home"], idx=m["near"][0], w=m["near"][1])
    bv, bf = largest(*field.mesh(0.016))
    save("giant-under", v=bv, f=bf)
    out, k = [], 0
    for v, f, h, bone, seed in T.teeth():
        for _ in range(2):
            v, f, h = refine(v, f, h)
        c, r = paint.tooth_colour(v, h, seed)
        nn = normals(v, f)
        v = v + nn * ((fbm(v * V(70, 18, 70) + seed * 9, 3) - 0.5) * 0.0030)[:, None]
        out.append((v, f + k, c, r)); k += len(v)
    save("giant-teeth", v=np.concatenate([o[0] for o in out]), f=np.concatenate([o[1] for o in out]), col=np.concatenate([o[2] for o in out]), sur=surface(np.concatenate([o[3] for o in out])))
    for name, p in face_parts(TRUE_FACE, FACE_SCALE, dirt=1.0).items():
        save(f"giant-{name}", **{k: a for k, a in p.items() if k != "bone"})
    say("teeth and face")
    return field


def dress(field=None):
    if field is None:
        _, _, field = T.sculpt(0.014, log=lambda *a: None)
    under = load("giant-under")
    stage.fresh()
    v, f = rags.fall(field, (under["v"], under["f"]))
    save("giant-sheet", v=v, f=f)
    v, f = rags.cuff(field)
    save("giant-cuff-sheet", v=v, f=f)
    say("the coat has fallen")
    finish_cloth()


def finish_cloth():
    s, c = load("giant-sheet"), load("giant-cuff-sheet")
    for name, v, f in (("giant-rags", s["v"].astype(float), s["f"]), ("giant-cuff", c["v"].astype(float), c["f"])):
        edge = distance_to_edge(v, f)
        for _ in range(2):
            v, f, edge = refine(v, f, edge)
        n = normals(v, f)
        crumple = (ridge(v * 9.0, 3) - 0.5) * 0.012 + (ridge(v * 26.0 + 5, 2) - 0.5) * 0.0045 + (fbm(v * 80, 2) - 0.5) * 0.0015
        fray = between(0.03, 0.0, edge)
        v = v + n * (crumple * (1 - 0.6 * fray) + fray * (fbm(v * 45 + 3, 2) - 0.5) * 0.016)[:, None]
        v, f = thicken(v, f, 0.0075 - 0.0045 * fray)
        edge = np.concatenate([edge, edge])
        n = normals(v, f)
        col, rough = paint.coat(v, n, edge, -9, old=1.0)
        inside = np.arange(len(v)) >= len(v) // 2
        col[inside] = col[inside] * 0.55 + paint.hexc("#3a352c") * 0.35
        save(name, v=v, f=f, col=col, sur=surface(np.where(inside, 0.75, rough)))


BUDGET = {"body": 40000, "rags": 5200, "cuff": 360, "face": 5200, "eyes": 0, "small teeth": 0, "teeth": 0}
DENSITY = {"body": 1.0, "rags": 0.85, "cuff": 0.8, "face": 3.2, "eyes": 0.8, "small teeth": 2.0, "teeth": 1.9}


def coarse(f):
    """Undoes one refine(): the quads the finer ones came from."""
    return f.reshape(-1, 4, 4)[:, :, 0]


def low():
    """The body the game moves: 60,000 triangles, with a map of its skin."""
    import bpy
    import lowpoly as L
    from skeleton import B, BONES
    stage.fresh()
    obs = []

    def part(name, v, f, home, patch=None, smart=None):
        ob = stage.make_mesh(f"low {name}", v, f)
        ob.data.attributes.new("home", "INT", "POINT").data.foreach_set("value", np.asarray(home, np.int32))
        L.unwrap(ob, patch, smart=smart)
        L.even(ob, DENSITY[name])
        obs.append(ob)
        say(f"  {name}: {len(f)} triangles")
        return ob

    # ---------------------------------------------------- body
    m = load("giant-body")
    n = len(m["home"])
    v, f = m["v"][:n].astype(float), coarse(m["f"])
    head = np.isin(m["home"], [B["head"], B["jaw"], B["lips"]]) & (v[:, 1] < 4.02)
    hand = np.isin(m["home"], [B[b] for b in BONES if b.startswith(("finger", "thumb", "hand"))])
    lv, lf = L.fewer(v, f, BUDGET["body"], keep=0.55 * head + 0.35 * hand)
    at, _ = L.nearest(v, lv)
    home, mat = m["home"][at].astype(int), m["mat"][at]
    fh = home[lf]
    fh = np.where(fh[:, 1] == fh[:, 2], fh[:, 1], fh[:, 0])
    wood = ((mat[lf] == T.WOOD).sum(1) >= 2) & ~np.isin(fh, [B[b] for b in BONES if b.startswith(("finger", "thumb", "toes"))])
    shelf = (mat[lf] == T.FUNGUS).sum(1) >= 2
    x, y, z = np.eye(3)
    group, ways = np.zeros(len(lf), int), {}
    for i, (test, dirs) in enumerate([
        (lambda b: b in ("hips", "spine1", "spine2", "chest") or b.startswith("clav"), [-z, z, x, -x, y]),
        (lambda b: b in ("neck", "head", "lips", "jaw"), [-z, z, x, -x, y, -y]),
        *[(lambda b, k=k: b == k, [V(0.8 * s, 0.6, 0), V(-0.8 * s, -0.6, 0)]) for t, s in (("_r", 1), ("_l", -1)) for k in (f"upper{t}", f"fore{t}")],
        *[(lambda b, t=t: b.startswith(("hand", "finger", "thumb")) and b.endswith(t), [V(0.8 * s, 0.6, 0), V(-0.8 * s, -0.6, 0)]) for t, s in (("_r", 1), ("_l", -1))],
        *[(lambda b, k=k + t: b == k, [-z, z]) for t in ("_r", "_l") for k in ("thigh", "shin")],
        *[(lambda b, t=t: b in (f"foot{t}", f"toes{t}"), [y * 0.8 - z * 0.6, -y, y * 0.5 + z * 0.87]) for t in ("_r", "_l")],
    ]):
        mine = np.isin(fh, [B[b] for b in BONES if test(b)])
        group[mine] = i
        ways[i] = dirs
    k = len(ways)
    group[wood], group[shelf] = k, k + 1
    ways[k], ways[k + 1] = [x, -x], [y, -y]
    patch = L.charts(lv, lf, group, ways)
    say(f"  {len(np.unique(patch))} patches of skin")
    part("body", lv, lf, np.where(np.isin(mat, [T.WOOD, T.FUNGUS]), home + 100, home), patch)
    # ---------------------------------------------------- the rest
    c = load("giant-sheet")
    sv, sf = L.fewer(c["v"].astype(float), c["f"], BUDGET["rags"])
    part("rags", sv, sf, np.full(len(sv), 200))
    c = load("giant-cuff-sheet")
    cv, cf = L.fewer(c["v"].astype(float), c["f"], BUDGET["cuff"])
    part("cuff", cv, cf, np.full(len(cv), B["fore_l"]))
    low_face(lambda name, v, f, idx, w, smart=None: part(name, v, f, bones_code(idx, w), smart=smart), lambda name: load(f"giant-{name}"), TRUE_FACE, FACE_SCALE, BUDGET["face"], None)
    tv, tf, th, k = [], [], [], 0
    for v, f, h, bone, seed in T.teeth(10, 6):
        t = L.triangles(f)
        tv.append(v); tf.append(t + k); th += [B[bone]] * len(v); k += len(v)
    part("teeth", np.concatenate(tv), np.concatenate(tf), th, smart=80)
    L.pack(obs)
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / "giant-low.blend"), compress=True)
    say(f"low: {sum(len(o.data.polygons) for o in obs)} triangles")


def bones_code(idx, w):
    from skeleton import B
    return np.where(((idx == B["lips"]) * w).sum(1) > 0.5, B["lips"], B["head"])


def low_face(part, load, at, size, budget, stand):
    """The face for the game, with its eyes and small teeth. Same shapes for both forms."""
    import lowpoly as L
    from clay import turn_matrix
    from skeleton import B
    head = lambda n: (np.full((n, 4), B["head"]), np.tile(V(1, 0, 0, 0), (n, 1)))
    place = (lambda p: stand(p, *head(len(p)))) if stand else (lambda p: p)
    lift = stage.pose("hiker stand", "hiker") if stand else None
    d = load("face")
    fv = d["v"].astype(float)
    flat = fv if not stand else (fv - lift[1][B["head"]]) @ lift[0][B["head"]] + lift[2][B["head"]]
    local = (flat - at) / size
    eyes = np.min([np.linalg.norm(local - F.EYE_AT * V(s, 1, 1), axis=1) for s in (-1, 1)], 0)
    keep = np.maximum(between(0.030, 0.018, eyes), between(0.040, 0.022, np.linalg.norm((local - V(0, -0.06, -0.08)) * V(0.8, 1.3, 1), axis=1)))
    v, f = L.fewer(flat, d["f"], budget, keep * 0.8)
    c = F.face(Clay(), at, size)
    _, bone = owners(c.items, v)
    a, b = bone[:, B["lips"]], bone[:, B["head"]]
    share = L.spread_weights(np.pad(np.stack([b <= a, a < b], 1).astype(float), ((0, 0), (0, 38))), v, f, np.full(len(v), 0.007 * size))[:, :2]
    idx = np.tile([B["head"], B["lips"], 0, 0], (len(v), 1))
    w = np.pad(share, ((0, 0), (0, 2)))
    part("face", place(v), f, idx, w)
    ev, ef = [], []
    for s in (-1, 1):
        a, b = np.meshgrid(np.linspace(0, 2 * np.pi, 16, endpoint=False), np.linspace(0, np.pi * 0.62, 8))
        p = np.stack([np.cos(a) * np.sin(b), np.sin(a) * np.sin(b), -np.cos(b)], -1).reshape(-1, 3)
        i = np.arange(len(p)).reshape(8, 16)
        q = np.stack([i[:-1], np.roll(i, -1, 1)[:-1], np.roll(i, -1, 1)[1:], i[1:]], -1).reshape(-1, 4)
        ef.append(L.triangles(q) + len(p) * len(ev))
        ev.append(at + (F.EYE_AT * V(s, 1, 1) + p * F.EYE_R) * size)
    ev, ef = weld(np.concatenate(ev), np.concatenate(ef))
    part("eyes", place(ev), ef, *head(len(ev)))
    tv, tf, th = [], [], []
    for p, h, turn, bone in F.small_teeth(at, size):
        box = np.array([(a, b, c) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], float) * V(0.86, 1, 0.8)
        q = np.array([(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        tf.append(L.triangles(q) + 8 * len(tv))
        tv.append(p + (box * h) @ turn_matrix(turn)); th += [B[bone]] * 8
    tv = np.concatenate(tv)
    idx, w = head(len(tv)); idx[:, 0] = th
    part("small teeth", place(tv), np.concatenate(tf), idx, w, smart=50)


def weld(v, f):
    """Points in the same place become one."""
    _, first, back = np.unique(np.round(v, 6), axis=0, return_index=True, return_inverse=True)
    f = back.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return compact(v[first], f)


PARTS = {"body": 0.0016, "teeth": 0.0004, "face": 0.0002, "eyes": 0.0, "small teeth": 0.0, "rags": 0.0012, "cuff": 0.0012}


def high(names=PARTS):
    """All the finished parts, as Blender objects with their paint on."""
    out = {}
    for name in names:
        p = load(f"giant-{name}")
        ob = stage.make_mesh(f"giant {name}", p["v"], p["f"])
        stage.set_attribute(ob, "paint", p["col"])
        stage.set_attribute(ob, "surface", p["sur"])
        ob.data.materials.append(paint.material(f"giant {name}", PARTS[name], {"body": 55, "teeth": 120, "face": 700}.get(name, 90), (1, 1, 0.35) if name == "body" else (1, 1, 1), 0.5 if name in ("teeth", "face") else 0.0))
        out[name] = ob
    return out


# How far outside the game model to start looking for the sculpt, and how far inside to go on.
REACH = {"body": (0.030, 0.040), "rags": (0.020, 0.020), "cuff": (0.016, 0.016), "face": (0.010, 0.010), "eyes": (0.003, 0.004), "small teeth": (0.002, 0.003), "teeth": (0.006, 0.008)}


def bake_maps(size=2048):
    import bpy
    import bake as K
    stage.fresh()
    with bpy.data.libraries.load(str(WORK / "giant-low.blend")) as (src, dst):
        dst.objects = [n for n in src.objects if n.startswith("low ")]
    lows = {o.name[4:]: o for o in dst.objects}
    for o in lows.values():
        bpy.context.scene.collection.objects.link(o)
    highs = high()
    out = K.bake([(lows[n], highs[n], *REACH[n]) for n in PARTS], size, log=say)
    write_maps(out, "giant")
    say("maps")


def write_maps(out, form):
    import bake as K
    filled = out["paint"][..., 3] > 0.5
    print(f"  {filled.mean() * 100:.0f}% of the square is used")
    paint_ = K.pad(out["paint"][..., :3], filled)
    normal = K.pad(out["normal"][..., :3], filled) * 2 - 1
    normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-6)
    s = K.pad(np.dstack([out["ao"][..., 0], out["surface"][..., 0], out["surface"][..., 1]]), filled)
    K.write_png(WORK / f"{form}-paint.png", K.to_srgb(paint_))
    K.write_png(WORK / f"{form}-normal.png", normal * 0.5 + 0.5)
    K.write_png(WORK / f"{form}-surface.png", s)


def look_low(prefix="giant-low"):
    import bpy
    import bake as K
    stage.fresh()
    with bpy.data.libraries.load(str(WORK / "giant-low.blend")) as (src, dst):
        dst.objects = [n for n in src.objects if n.startswith("low ")]
    m = K.textured("giant", WORK, "giant")
    for o in dst.objects:
        bpy.context.scene.collection.objects.link(o)
        o.data.materials.clear(); o.data.materials.append(m)
    stage.lights("clay", 1.6)
    shots = {"front": (12, 1.7, 9.5, 2.1, 60), "back": (205, 2.6, 9.5, 2.1, 60), "head": (24, 3.35, 2.7, (0, -0.25, 3.5), 60), "close": (-20, 3.5, 1.5, (0, -0.40, 3.6), 60)}
    stage.turntable(WORK / prefix, shots, width=800, height=900, samples=32)
    say("pictures")


def look(prefix="giant"):
    import bpy
    stage.fresh()
    high()
    shots = {"front": (12, 1.7, 9.5, 2.1, 60), "back": (205, 2.6, 9.5, 2.1, 60), "head": (24, 3.35, 2.7, (0, -0.25, 3.5), 60), "close": (-20, 3.5, 1.5, (0, -0.40, 3.6), 60)}
    stage.lights("clay", 1.6)
    stage.turntable(WORK / prefix, shots, width=800, height=900, samples=48)
    for ob in [o for o in bpy.data.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(ob)
    stage.lights("night", 1.0)
    stage.turntable(WORK / f"{prefix}-night", {k: shots[k] for k in ("front", "head")}, width=800, height=900, samples=64)
    say("pictures")


if __name__ == "__main__":
    steps = sys.argv[sys.argv.index("--") + 1:] or ["sculpt", "dress", "look"]
    field = None
    for step in steps:
        if step == "sculpt":
            field = sculpt()
        elif step == "dress":
            dress(field)
        elif step == "cloth":
            finish_cloth()
        elif step == "look":
            look()
        elif step == "low":
            low()
        elif step == "bake":
            bake_maps()
        elif step == "look-low":
            look_low()
