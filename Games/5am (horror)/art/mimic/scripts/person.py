"""person.py
@version 4.0.0

The parts of the lost hiker that are a person: head, eyes, teeth, hands and a wool hat,
each once as he comes to you and once as he ends up. `high` gives the sculpt, `low` the
game's own model of it; both come from the same cage, so they fit.
"""
import numpy as np

import human as M
import melt
import paint
from clay import Clay, Field, compact, largest, normals
from human import EYES, SIZE
from noise import between, cells, fbm, mix, perlin, ridge
from skeleton import ARM, B, HIKER, V

HAIR = "#1d130c"
FINGERS = {"finger0": ("finger2",), "finger1": ("finger3",), "finger2": ("finger4", "finger5"), "thumb": ("finger1",)}
turned = lambda d: np.asarray(d) * SIZE * V(-1, 1, -1)  # a shift, from MakeHuman's space


def brim(p):
    """How far below the edge of the hat a point is."""
    z = p[:, 2]
    return np.interp(z, [-0.10, -0.02, 0.06, 0.13], [1.688, 1.684, 1.672, 1.652]) - p[:, 1]


def closing():
    """How the lids move when he blinks."""
    d = np.zeros((len(M.read_all()), 3))
    for s in ("left", "right"):
        rows = np.array([[float(x) for x in k.split()] for k in open(M.DATA / f"targets/expression/units/caucasian/eye-{s}-closure.target") if k.strip() and k[0] != "#"])
        d[rows[:, 0].astype(int)] += rows[:, 1:4]
    return turned(d)


def cage(kind):
    """The faces of one part, and for every point its bones."""
    v, t, f, ft = M.base()
    if kind == "head":
        p = M.place(v)
        arm = M.share([b for b in M.rig()[1] if b.startswith(("clavicle", "shoulder", "upperarm"))])
        keep = (p[:, 1] > 1.405) & (np.abs(p[:, 0]) < 0.115) & (arm < 0.75) & (brim(p) > -0.012) & (p[:, 2] < 0.16)
        jaw = M.share(["jaw"] + [b for b in M.rig()[1] if b.startswith(("oris06", "oris07.L", "oris07.R", "oris05", "tongue"))])
        y = p[:, 1]
        top, low = between(1.485, 1.545, y), between(1.470, 1.425, y)
        idx = np.tile([B["head"], B["lips"], B["neck"], B["chest"]], (len(p), 1))
        w = np.stack([top * (1 - jaw), top * jaw, (1 - top) * (1 - low), low], 1)
        extra = closing()
        return [(p, t, f, ft, keep, idx, w, extra)]
    out = []
    for side, x, s in (("R", 1, "_r"), ("L", -1, "_l")):
        p = M.hand_frame(side, x)(v)
        W, D = HIKER[B["hand" + s]], ARM * V(x, 1, 1)
        mine = M.share([b for b in M.rig()[1] if b.endswith(f".{side}") and b.startswith(("lowerarm", "wrist", "metacarpal", "finger"))])
        keep = (mine > 0.35) & ((p - W) @ D > -0.085)
        cols = [("fore", M.share([f"lowerarm01.{side}", f"lowerarm02.{side}"])), ("hand", M.share([f"wrist.{side}"] + [f"metacarpal{k}.{side}" for k in range(1, 5)]))]
        for name, bones in FINGERS.items():
            cols.append((f"{name}a", M.share([f"{b}-1.{side}" for b in bones])))
            cols.append((f"{name}b", M.share([f"{b}-{k}.{side}" for b in bones for k in (2, 3)])))
        w = np.stack([c for _, c in cols], 1)
        w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
        ids = np.array([B[n + s] for n, _ in cols])
        top = np.argsort(-w, 1)[:, :4]
        ww = np.take_along_axis(w, top, 1)
        out.append((p, t, f, ft, keep, ids[top], ww / np.maximum(ww.sum(1, keepdims=True), 1e-6), np.zeros_like(p)))
    return out


def part(kind, levels):
    """Points, quads, place on the skin picture, bones, weights, blink and side, at some fineness."""
    v_, f_, uv_, i_, w_, b_, s_, q_ = ([] for _ in range(8))
    k = 0
    for n, (p, t, f, ft, keep, idx, w, blink) in enumerate(cage(kind)):
        v, t2, f2, ft2, used = M.cut(p, t, f, ft, keep)
        fine, quads, uv = M.finer(v, t2, f2, ft2, max(levels, 1))
        if levels == 0:  # the cage itself, moved onto the round shape
            fine, quads = fine[: len(v)], f2
            i, ww, bl, corner = idx[used], w[used], blink[used], t2[ft2]
        else:
            import lowpoly as L
            i, ww, bl, corner = None, None, None, None
        v_.append(fine); f_.append(quads + k); uv_.append(uv if levels else corner); i_.append(i); w_.append(ww); b_.append(bl)
        s_.append(np.full(len(fine), n)); k += len(fine)
    join = lambda a: None if a[0] is None else np.concatenate(a)
    return dict(v=join(v_), f=join(f_), uv=join(uv_), idx=join(i_), w=join(w_), blink=join(b_), side=join(s_))


# ---------------------------------------------------------------- how he looks
def brows(q):
    """How thick his eyebrows are at each point of the skin."""
    from mathutils.kdtree import KDTree
    p, t, f, ft = M.ours("eyebrows/eyebrow010/eyebrow010")
    fine, _, uv = M.finer(M.place(p), t, f, ft, 4)
    _, alpha = M.sample("eyebrows/eyebrow010/eyebrow010.png", uv)
    out = np.zeros(len(q))
    near = np.nonzero((q[:, 1] > EYES[1] - 0.005) & (q[:, 1] < EYES[1] + 0.05) & (q[:, 2] < EYES[2] + 0.05))[0]
    tree = KDTree(len(fine))
    for i, a in enumerate(fine.tolist()):
        tree.insert(a, i)
    tree.balance()
    for i in near.tolist():
        _, j, far = tree.find(q[i])
        if far < 0.0065:
            out[i] = alpha[j] * between(0.0065, 0.0045, np.array([far]))[0]
    return out


def look_head(p, uv, n):
    """His skin, a day's beard and more, short hair, and a cold night's red nose."""
    q = p - EYES
    x, y, z = q.T
    col, _ = M.sample(f"skins/{M.SKIN}", uv)
    col = mix(col, col.mean(1, keepdims=True) * V(1.04, 1.0, 0.95), 0.18) * 0.80
    red = np.maximum(melt.blob(q, (0, -0.045, -0.032), (0.017, 0.016, 0.022)), 0.7 * np.maximum(melt.blob(q, (0.042, -0.040, 0.004), (0.022, 0.018, 0.030)), melt.blob(q, (-0.042, -0.040, 0.004), (0.022, 0.018, 0.030))))
    red = np.maximum(red, 0.8 * between(0.068, 0.078, np.abs(x)) * between(-0.05, -0.02, y) * between(0.05, 0.08, z))
    col = mix(col, col * V(1.10, 0.72, 0.68), red * 0.65)
    # Beard: jaw, chin and upper lip, thinning out on the cheeks and the throat.
    lips = np.sqrt((x / 0.0290) ** 2 + ((y + 0.0790) / 0.0112) ** 2)
    line = -0.052 - 0.030 * between(0.030, 0.062, np.abs(x)) + 0.058 * between(0.055, 0.072, np.abs(x))
    beard = between(0.012, -0.010, y - line) * between(-0.170, -0.135, y + 0.25 * np.clip(z, 0, None)) * between(0.080, 0.045, z) * between(0.95, 1.18, lips)
    beard *= 1 - 0.75 * melt.blob(q, (0, -0.094, -0.02), (0.010, 0.006, 0.03))
    beard = np.maximum(beard, 0)
    speck = fbm(q * V(900, 420, 900), 2)
    hairs = between(0.44, 0.60, speck + 0.10 * (fbm(q * 90, 2) - 0.5))
    # Short hair at the sides and the nape, coming out from under the hat.
    side = between(0.020, 0.045, z) * between(-0.045, -0.015, y - 0.55 * np.clip(z - 0.09, 0, None) + 0.55 * np.clip(z - 0.10, 0, None))
    burn = between(0.006, 0.020, z) * between(0.044, 0.034, z) * between(-0.040, -0.015, y) * between(0.055, 0.062, np.abs(x))
    nape = between(0.085, 0.110, z) * between(-0.105, -0.070, y)
    ear = melt.blob(q, (0.081, -0.012, 0.094), (0.012, 0.036, 0.024)) + melt.blob(q, (-0.081, -0.012, 0.094), (0.012, 0.036, 0.024))
    hair = np.clip(np.maximum(np.maximum(side, burn), nape), 0, 1) * between(0.35, 0.12, ear)
    comb = ridge(np.stack([q[:, 0] * 260, q[:, 1] * 45, q[:, 2] * 260 + q[:, 1] * 120], 1), 2)
    brow = brows(p)
    lash = lashes(p)
    dark = paint.ramp(fbm(q * V(500, 120, 500), 2), (0.2, "#120b07"), (0.8, "#3b2718"))
    col = mix(col, dark, beard * (0.30 + 0.55 * hairs))
    col = mix(col, dark, hair * (0.70 + 0.28 * comb))
    col = mix(col, paint.hexc(HAIR), np.clip(brow * 1.15, 0, 0.93))
    col = mix(col, paint.hexc("#140c09"), lash * 0.85)
    pores = fbm(q * 620, 2)
    out = (pores - 0.5) * 0.00022 + (ridge(q * V(150, 260, 150), 2) - 0.5) * 0.00014
    out += beard * hairs * 0.00035 + hair * (0.0010 + 0.0022 * comb) + np.clip(brow, 0, 1) * (0.0006 + 0.0012 * fbm(q * V(700, 900, 700), 2))
    rough = 0.50 + 0.10 * pores - 0.16 * between(1.10, 0.90, lips) + 0.22 * np.maximum(hair, np.maximum(beard * 0.8, brow))
    inside = inner(p)
    col = mix(col, paint.hexc("#3a100d"), inside)
    rough = mix(rough, np.full(len(p), 0.25), inside)
    return p + n * out[:, None], col, rough


def inner(p):
    """1 inside the mouth."""
    q = p - EYES
    deep = between(0.000, 0.010, q[:, 2] - 9.0 * q[:, 0] ** 2)  # behind the lips, which curve back at the sides
    return deep * between(-0.115, -0.105, q[:, 1]) * between(-0.040, -0.050, q[:, 1]) * between(0.080, 0.060, q[:, 2]) * between(0.034, 0.028, np.hypot(q[:, 0], q[:, 1] + 0.078))


def balls():
    """Middle and size of each eye: [(side, middle, radius)]."""
    p, t, f, ft = M.ours("eyes/low-poly/low-poly")
    p = M.place(p)
    out = []
    for s in (1, -1):
        e = p[p[:, 0] * s > 0]
        lo, hi = e.min(0), e.max(0)
        r = (hi[1] - lo[1]) / 2
        out.append((s, V((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] + r), r))
    return out


def lashes(p):
    """A dark line where the lids meet the eye."""
    out = np.zeros(len(p))
    for s, at, r in balls():
        d = p - at
        far = np.linalg.norm(d, axis=1) - r
        out = np.maximum(out, between(0.0022, 0.0008, np.abs(far)) * (d[:, 2] < -0.3 * r) * (0.45 + 0.55 * (d[:, 1] > 0)))
    return out


def ball(rings, turns, reach):
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, turns, endpoint=False), np.linspace(0, np.pi * reach, rings))
    p = np.stack([np.cos(a) * np.sin(b), np.sin(a) * np.sin(b), -np.cos(b)], -1).reshape(-1, 3)
    i = np.arange(len(p)).reshape(rings, turns)
    return p, np.stack([i[:-1], np.roll(i, -1, 1)[:-1], np.roll(i, -1, 1)[1:], i[1:]], -1).reshape(-1, 4)


def look_eye(p, bad=0.0):
    """White, veins, iris and pupil of an eye that looks along -z. bad: gone over."""
    a = np.arccos(np.clip(-p[:, 2], -1, 1)) / 0.50  # 1 at the edge of the iris
    turn = np.arctan2(p[:, 1], p[:, 0])
    ray = fbm(np.stack([np.cos(turn) * 9, np.sin(turn) * 9, a * 1.2], 1), 3)
    white = mix(np.tile(paint.hexc("#b9aea2"), (len(p), 1)), paint.hexc("#9c5a4e"), between(0.9, 2.6, a) * 0.5)
    vein = between(0.05, 0.0, np.abs(perlin(p * 5 + 0.7 * perlin(p * 9)[:, None]))) * between(1.2, 2.2, a)
    white = mix(white, paint.hexc("#8c2a22"), vein * (0.35 + 0.6 * bad))
    iris = paint.ramp(np.clip(ray * 0.8 + 0.35 * (1 - a), 0, 1), (0.1, "#1c120a"), (0.45, "#4a3520"), (0.8, "#8a6a3c"))
    iris = mix(iris, paint.hexc("#0c0805"), between(0.80, 1.0, a) * 0.85)
    iris = mix(iris, paint.hexc("#a9b09a"), bad * 0.65)
    pupil = between(0.40 + 0.12 * bad, 0.34, a)
    col = mix(white, iris, between(1.05, 0.95, a))
    return mix(col, paint.hexc("#020202"), pupil * (1 - 0.55 * bad))


def one_pole(v, f):
    """The first ring of a ball() as the single point it is, for the game's model."""
    f = np.where(f < np.argmax(np.linalg.norm(v - v[0], axis=1) > 1e-7), 0, f)
    f = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    used = np.unique(f); back = np.full(len(v), -1); back[used] = np.arange(len(used))
    return used, back[f]


def eyes(fine, bad=False):
    v, f, c, m, k = [], [], [], [], 0
    for s, at, r in balls():
        p, q = ball(*((90, 160, 1.0) if fine else (9, 18, 0.62)))
        if not fine:
            used, q = one_pole(p, q)
            p = p[used]
        e = at + p * r
        v.append(e); f.append(q + k); k += len(p); c.append(look_eye(p, 1.0 if bad and s < 0 else 0.45 if bad else 0.0))
        m.append(melt.eyes(e, at, s))
    return np.concatenate(v), np.concatenate(f), np.concatenate(c), np.concatenate(m)


def teeth(levels):
    """Teeth, with their gums; and which of them move with the jaw."""
    p, t, f, ft = M.ours("teeth/teeth_base/teeth_base")
    v, q, uv = M.finer(M.place(p), t, f, ft, max(levels, 1))
    col, _ = M.sample("teeth/teeth_base/teeth.png", uv)
    from clay import pieces
    where = pieces(len(v), q)
    middle = np.median(v[:, 1])
    low = np.zeros(len(v), bool)
    for k in np.unique(where):
        low[where == k] = v[where == k, 1].mean() < middle
    return v, q, col * V(0.62, 0.56, 0.46), low


# ---------------------------------------------------------------- hands
def look_hand(p, uv, n, side):
    col, _ = M.sample(f"skins/{M.SKIN}", uv)
    x = 1 if side == 0 else -1
    W, D = HIKER[B["hand_r" if x > 0 else "hand_l"]], ARM * V(x, 1, 1)
    t = (p - W) @ D
    col = mix(col, col.mean(1, keepdims=True) * V(1.04, 1.0, 0.95), 0.18) * 0.76
    col = mix(col, col * V(1.12, 0.74, 0.70), between(0.10, 0.19, t) * 0.35)  # cold fingers
    dirt = between(0.50, 0.70, fbm(p * 34 + 8, 4)) * 0.40
    col = mix(col, paint.hexc("#2c2218"), dirt)
    pores = fbm(p * 480, 2)
    out = (pores - 0.5) * 0.00025 + (ridge(p * 170, 2) - 0.5) * 0.00022
    return p + n * out[:, None], col, 0.54 + 0.08 * pores


# ---------------------------------------------------------------- the hat
def hat(fine):
    """Thick ribbed wool, turned up at the edge."""
    c = Clay()
    top = EYES + V(0, 0.060, 0.098)
    c.egg("head", top + V(0, 0.000, 0), (0.0855, 0.093, 0.107), 0.02, turn=(10, 0, 0))
    c.egg("head", top + V(0, 0.052, 0.022), (0.052, 0.050, 0.060), 0.05)  # it has more room than he has head
    lo, hi = c.bounds()
    v, f = largest(*Field(lo, hi, 0.0022 if fine else 0.0075).add(c).mesh())
    keep = brim(v) < 0.004
    v, f = largest(*compact(v, f[keep[f].all(1)]))
    from cloth import borders
    rim = np.unique(borders(f))
    v[rim, 1] += brim(v[rim]) + 0.002
    # The turned-up edge: a second layer, a hand's width high.
    up = between(0.006, 0.0, -brim(v) - 0.040) * between(-0.004, 0.004, -brim(v) + 0.004)
    n = normals(v, f)
    v = v + n * (0.0060 * up)[:, None]
    return v, f, up


def look_hat(v, f, up):
    n = normals(v, f)
    q = v - (EYES + V(0, 0.06, 0.098))
    a = np.arctan2(q[:, 0], -q[:, 2])
    rib = 0.5 + 0.5 * np.cos(a * 62)
    y = -brim(v) * 1000
    stitch = 0.5 + 0.5 * np.sin(y / 2.6 * np.pi + np.pi * (rib > 0.5) + 2.0 * np.abs(rib - 0.5))
    fuzz = fbm(v * 420, 3)
    out = rib ** 0.7 * 0.0030 + stitch * rib * 0.0010 + (fuzz - 0.5) * 0.0010 + (ridge(q * V(22, 14, 22), 2) - 0.5) * 0.0040 * (1 - up)
    base = paint.ramp(fuzz * 0.6 + rib * 0.4, (0.15, "#1a0f10"), (0.55, "#4d2222"), (0.9, "#743834"))
    base = mix(base, base * 0.7, up * between(0.25, 0.0, rib))
    base = mix(base, paint.hexc("#2a2219"), between(0.55, 0.72, fbm(v * 26, 3)) * 0.45)
    return v + n * out[:, None], base, 0.92 - 0.06 * rib
