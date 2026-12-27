"""walker.py
@version 4.0.0

Builds the lost hiker, step by step, like giant.py does the giant:

  dress-coat, dress-hood   let the raincoat hang           work/hiker-coat-sheet.npz, ...
  sculpt   seams, buttons, creases, hands, boots, pack     work/hiker-*.npz
  look     pictures of the finished sculpt
"""
import sys

import numpy as np

import giant as G
import hiker as H
import melt
import paint
import person as Q
import stage
import true_form as T
from clay import Clay, Field, along, compact, curve, edges_of, blur, largest, normals, owners, refine, unit
import lowpoly as LP
from cloth import borders, distance_to_edge, drape, thicken
from noise import between, cells, fbm, mix, perlin, ridge
from skeleton import ARM, B, HIKER, HIKER_FACE, V

WORK, say = stage.WORK, G.say


def save(name, **kw):
    G.save(f"hiker-{name}", **kw)


def load(name):
    return G.load(f"hiker-{name}")


def solid(c, step, keep=1):
    lo, hi = c.bounds()
    return largest(*Field(lo, hi, step).add(c).mesh(), keep=keep)


def dress_coat():
    """The coat is put on with the arms held out, then the arms come down, as in the
    game's resting pose. So the folds are right in the pose the player sees most."""
    stage.fresh()
    bv, bf = solid(H.mannequin(), 0.011)
    v, f = H.coat_sheet()
    idx, w = H.coat_weights(v, f)
    _, bone = owners(H.mannequin().items, bv)
    from clay import four
    from lowpoly import spread_weights
    bw = np.exp(-(bone - bone.min(1, keepdims=True)) / 0.015)
    bi, bw = four(spread_weights(bw / bw.sum(1, keepdims=True), bv, bf, np.full(len(bv), 0.022)))
    goal, body_goal = stage.posed(v, idx, w, "hiker stand", "hiker"), stage.posed(bv, bi, bw, "hiker stand", "hiker")
    pins = between(NECK - 0.040, NECK - 0.012, v[:, 1]) * (np.abs(v[:, 0]) < 0.12)
    for s, x in H.SIDES:  # elastic in the cuffs
        t = (v - H.J("hand" + s)) @ (ARM * V(x, 1, 1))
        pins = np.maximum(pins, (t > -0.022) & (np.abs(v[:, 0]) > 0.4) & (np.sign(v[:, 0]) == x))
    out = drape(v, f, [(bv, bf)], pins=np.round(pins, 1), moves=(4, 26, goal, [body_goal]), rest=H.coat_cut(v), **FALL, frames=52)
    out = stand(H.flare(unstand(out, idx, w), idx, w), idx, w)
    save("coat-sheet", v=out, f=f, rest=v, idx=idx, w=w)
    say(f"the coat hangs, {len(v)} points")


NECK = H.NECKLINE
FALL = dict(stiff=15, bend=7, gap=0.002, mass=0.45, quality=8, damp=2, friction=6, own=False)



# ---------------------------------------------------------------- the finished sculpt
STAND = "hiker stand"
stand = lambda v, idx, w, n=None: stage.posed(v, idx, w, STAND, "hiker", n)


def unstand(v, idx, w, n=None):
    """From the game's resting pose back to the bones at rest."""
    R, at, rest = stage.pose(STAND, "hiker")
    M = np.einsum("nk,nkij->nij", w, R[idx])
    t = np.einsum("nk,nki->ni", w, at[idx] - np.einsum("nkij,nkj->nki", R[idx], rest[idx]))
    back = np.linalg.inv(M)
    out = np.einsum("nij,nj->ni", back, v - t)
    if n is None:
        return out
    m = np.einsum("nji,nj->ni", M, n)
    return out, m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)


def rigid(n, bone):
    return np.full((n, 4), B[bone]), np.tile(V(1, 0, 0, 0), (n, 1))


def tree_of(v, f):
    from mathutils.bvhtree import BVHTree
    return BVHTree.FromPolygons(v.tolist(), f.tolist())


def lay_on(tree, p, lift=0.0):
    hit = [tree.find_nearest(q) for q in p.tolist()]
    at, n = np.array([h[0] for h in hit]), np.array([h[1] for h in hit])
    n[np.einsum("ij,ij->i", n, p - at) < 0] *= 1
    return at + n * lift, n


def tube_mesh(p, r, sides=8, flat=None):
    """A closed tube along points p. `flat` (normals, half width, half thickness) makes it a band."""
    d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    if flat is None:
        up = np.cross(d, V(0.31, 0.17, 0.93)); up /= np.linalg.norm(up, axis=1, keepdims=True)
        wide = thick = np.broadcast_to(r, len(p))
        power = 1.0
    else:
        up, wide, thick = flat
        up = up - d * np.einsum("ij,ij->i", up, d)[:, None]; up /= np.linalg.norm(up, axis=1, keepdims=True)
        wide, thick = np.broadcast_to(wide, len(p)), np.broadcast_to(thick, len(p))
        power = 0.45
    side = np.cross(d, up)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False) + np.pi / sides
    ca, sa = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** power, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** power
    v = p[:, None] + side[:, None] * (ca[None] * wide[:, None])[..., None] + up[:, None] * (sa[None] * thick[:, None])[..., None]
    k = len(p)
    i = np.arange(k * sides).reshape(k, sides)
    f = np.stack([i[:-1], np.roll(i, -1, 1)[:-1], np.roll(i, -1, 1)[1:], i[1:]], -1).reshape(-1, 4)
    v = np.vstack([v.reshape(-1, 3), p[0], p[-1]])
    a_, b_ = k * sides, k * sides + 1
    caps = [(a_, i[0, (j + 2) % sides], i[0, (j + 1) % sides], i[0, j]) for j in range(0, sides, 2)] + [(b_, i[-1, j], i[-1, (j + 1) % sides], i[-1, (j + 2) % sides]) for j in range(0, sides, 2)]
    f = np.vstack([f, caps])
    from clay import volume
    return v, (f if volume(v, f) > 0 else f[:, ::-1])


def join(parts):
    v, f, k = [], [], 0
    for a, b in parts:
        v.append(a); f.append(b + k); k += len(a)
    return np.concatenate(v), np.concatenate(f)


def line(x, at, half, soft):
    """1 on a band round `at`, falling to 0 over `soft` outside it."""
    return between(half + soft, half, np.abs(x - at))


def tailoring(r, sleeve, edge):
    """Everything sewn on the coat, by where the cloth lay before it hung: relief in
    metres, where thread runs, and where the press studs are."""
    x, y, z = r.T
    front, body = z < 0.0, ~sleeve
    out, thread, stud = np.zeros(len(r)), np.zeros(len(r)), np.zeros(len(r))

    def stitch(mask, along_):
        nonlocal thread, out
        t = mask * (0.45 + 0.55 * np.sin(along_ * 1050))
        thread = np.maximum(thread, mask * 0.6)
        out = out - mask * 0.0006 + np.clip(t, 0, 1) * 0.0005

    def press(cx, cy, where):
        nonlocal out, stud
        d = np.hypot(x - cx, y - cy)
        out = out + where * (between(0.0085, 0.0070, d) * 0.0024 - between(0.0046, 0.0036, d) * 0.0011)
        stud = np.maximum(stud, where * between(0.0085, 0.0074, d))

    # Storm flap down the front, a little off the middle.
    f = front & body
    flap = f * between(0.0325, 0.0300, np.abs(x + 0.012))
    out += flap * 0.0040
    stitch(f * line(np.abs(x + 0.012), 0.0265, 0.0004, 0.0008), y)
    for cy in (1.495, 1.385, 1.265, 1.145, 1.025, 0.905, 0.785):
        press(-0.012, cy, f)
    # Two patch pockets with flaps.
    for s in (-1, 1):
        u, t = np.abs(x - s * 0.122), y - 0.845
        out += f * np.minimum(between(0.0755, 0.0735, u), between(0.0855, 0.0835, np.abs(t))) * 0.0028
        stitch(f * (np.maximum(u / 0.0690, np.abs(t) / 0.079) < 1) * np.maximum(line(u, 0.0690, 0.0004, 0.0008), line(t, -0.0785, 0.0004, 0.0008)), x + y)
        lid = np.minimum(between(0.0815, 0.0795, u), np.minimum(between(0.050, 0.052, t + 0.010 * (u / 0.08) ** 2), between(0.1135, 0.1115, t)))
        out += f * lid * 0.0045
        stitch(f * (lid > 0.9) * line(t + 0.010 * (u / 0.08) ** 2, 0.0575, 0.0004, 0.0008), x)
        press(s * 0.122, 0.845 + 0.066, f)
    # Welded seams: shoulders, sides, yoke, armholes, down the sleeve.
    seam = lambda where, at: where * (between(0.0065, 0.0055, np.abs(at)) * 0.0011 - between(0.0012, 0.0, np.abs(at)) * 0.0014)
    out += seam(body & (y > 1.36), z - 0.004) + seam(body & (y < 1.36), z - 0.004) * (np.abs(x) > 0.1)
    out += seam(body & (z > 0.02), y - 1.330 - 0.10 * x * x) + seam(body & (z > 0.02) & (y < 1.33), x)
    for s, q in H.SIDES:
        t = (r - H.J("upper" + s)) @ (ARM * V(q, 1, 1))
        side = np.sign(x) == q
        out += seam(side & (np.abs(x) > 0.12) & (y > 1.27), t - 0.012)
        out += seam(side & sleeve & (t > 0.03), z - 0.003) * ((r - H.J("upper" + s)) @ V(0.8 * q, 0.6, 0) < 0)
    # Hems, turned over and stitched.
    out += between(0.021, 0.019, edge) * 0.0011
    stitch(line(edge, 0.0185, 0.0004, 0.0008), x + z + y)
    return out, thread, stud


def sculpt_coat():
    s = load("coat-sheet")
    P, f, r = s["v"].astype(float), s["f"], s["rest"].astype(float)
    arm = np.isin(np.array(stage.BONES)[s["idx"]], [b for b in stage.BONES if b.startswith(("upper", "fore", "hand"))])
    arm = (s["w"] * arm).sum(1)
    edge = distance_to_edge(P, f)
    straps(P, f)
    # From here on with the arms held out again, so nothing touches the sleeves.
    hung, P = P, unstand(P, s["idx"], s["w"])
    for _ in range(3):
        P, f, r, arm, edge, hung = refine(P, f, r, arm, edge, hung)
    r = r.astype(float)
    n = normals(P, f)
    sleeve = arm > 0.5
    relief, thread, stud = tailoring(r, sleeve, edge)
    # Creases: long ones hang from the shoulders, short ones gather in the elbows.
    elbow = np.max([between(0.17, 0.03, np.abs((r - H.J("fore" + s)) @ (ARM * V(x, 1, 1)))) * (np.sign(r[:, 0]) == x) for s, x in H.SIDES], 0) * sleeve
    q = r + 0.012 * np.stack([perlin(r * 14 + 7 * k) for k in range(3)], 1)
    crease = (ridge(q * V(17, 3.6, 17), 2) - 0.5) * 0.0042 * ~sleeve + (ridge(q * V(15, 24, 15) + 4, 2) - 0.5) * (0.0030 + 0.0070 * elbow) * sleeve
    crease += (ridge(q * 46 + 9, 2) - 0.5) * 0.0013
    d = load("strap-lines")
    _, dig = L_nearest(d["p"], hung)
    crease = crease * between(0.02, 0.05, dig) - 0.0070 * between(0.040, 0.012, dig)
    P = P + n * (relief + crease)[:, None]
    P, f = thicken(P, f, 0.0032)
    n = normals(P, f)
    k = len(r)
    two = lambda a: np.concatenate([a, a])
    rr = two(r)
    col, rough = paint.coat(rr, n, two(edge), 0.52, dirt=0.85, old=0.18)
    col = mix(col, paint.hexc("#6d5419"), two(thread) * 0.8)
    metal = two(stud) > 0.5
    col[metal] = paint.hexc("#8a7a52") * (0.6 + 0.8 * fbm(rr[metal] * 300, 2))[:, None]
    rough[metal] = 0.38
    inside = np.arange(len(P)) >= k
    col[inside] = col[inside] * 0.42 + paint.hexc("#2e2a20") * 0.5
    rough[inside] = 0.8
    save("coat", v=P, f=f, col=col, sur=G.surface(rough))
    say(f"coat: {len(P)} points")


def L_nearest(points, queries):
    """Nearest of a few points, for very many."""
    from noise import spread
    p = points.astype(np.float32)
    def part(s):
        q = queries[s].astype(np.float32)
        d = ((q[:, None] - p[None]) ** 2).sum(2)
        return d.argmin(1), d.min(1)
    out = spread(part, len(queries), 8192)
    return np.concatenate([o[0] for o in out]), np.sqrt(np.concatenate([o[1] for o in out]))


def strap_bones(v, f):
    """The straps follow the front and back of the coat they lie on, never a sleeve."""
    c = load("coat-sheet")
    arm = np.isin(np.array(stage.BONES)[c["idx"]], [b for b in stage.BONES if b.startswith(("upper", "fore", "hand"))])
    trunk = (c["w"] * arm).sum(1) < 0.35
    at, _ = LP.nearest(c["v"][trunk].astype(float), v)
    return LP.four(LP.spread_weights(LP.full(c["idx"][trunk][at], c["w"][trunk][at]), v, f, np.full(len(v), 0.03)))


def straps(P, f):
    """Two padded straps and one across the chest, laid on the hanging coat."""
    R, at, rest = stage.pose(STAND, "hiker")
    b = B["chest"]
    tree = tree_of(P, f)
    bands, lines = [], []
    for k, p in enumerate(H.strap_lines()):
        p = (p - rest[b]) @ R[b].T + at[b]
        t = np.linspace(0, 1, len(p))
        q, n = lay_on(tree, p)
        if k < 2:  # let go of the coat where it meets the pack
            free = np.maximum(between(0.10, 0.0, t), between(0.93, 1.0, t))[:, None]
            q = q * (1 - free) + p * free
        for _ in range(4):
            q[1:-1] = q[1:-1] * 0.4 + (q[:-2] + q[2:]) * 0.3
            n[1:-1] = n[1:-1] * 0.4 + (n[:-2] + n[2:]) * 0.3
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        if k < 2:
            wide = np.interp(t, [0, 0.12, 0.50, 0.60, 1], [0.017, 0.0235, 0.0235, 0.0130, 0.0120])
            thick = np.interp(t, [0, 0.12, 0.50, 0.60, 1], [0.0035, 0.0062, 0.0062, 0.0020, 0.0020])
        else:
            wide, thick = np.full(len(t), 0.0105), np.full(len(t), 0.0020)
        bands.append(tube_mesh(q + n * thick[:, None] * 0.35, 1, 12, (n, wide, thick)))
        lines.append(q)
        if k == 2 or k < 2:  # a buckle
            i = len(p) // 2 if k == 2 else int(len(p) * 0.585)
            bands.append(tube_mesh(q[i - 1:i + 2] + n[i - 1:i + 2] * (thick[i] + 0.0015), 1, 12, (n[i - 1:i + 2], wide[i] * 1.25, 0.0032)))
    v, g = join(bands)
    save("strap-low", v=v, f=g)
    save("strap-lines", p=np.concatenate(lines))
    for _ in range(2):
        v, g = refine(v, g)
    n = normals(v, g)
    v = v + n * ((fbm(v * 60, 3) - 0.5) * 0.0016)[:, None]
    fine = fbm(v * 90, 3)
    col = paint.ramp(fine, (0.2, "#17140f"), (0.8, "#352e22"))
    col = mix(col, paint.hexc("#3a2f1d"), between(0.5, 0.7, fbm(v * 18, 3)) * 0.6)
    save("straps", v=v, f=g, col=col, sur=G.surface(0.78 + 0.1 * fine), **dict(zip(("idx", "w"), strap_bones(v, g))))


def hood_clay():
    """The hood, thrown back: a loose roll round the neck that sags between the shoulders."""
    c = Clay()
    for x in (-1, 1):
        f = V(x, 1, 1)
        c.tube("chest", curve([V(0.092, 1.462, -0.048) * f, V(0.108, 1.470, -0.010) * f, V(0.110, 1.480, 0.030) * f, V(0.084, 1.490, 0.082) * f, V(0.0, 1.494, 0.112) * f], 16), np.interp(np.linspace(0, 1, 16), [0, 0.3, 0.6, 1], [0.006, 0.017, 0.026, 0.034]), 0.018)
        # The collar, standing up round the neck and open in front.
        ring = [V(np.sin(a) * 0.0830 * x, 1.474 + 0.004 * np.cos(a), 0.010 - np.cos(a) * 0.0830) for a in np.linspace(0.16, np.pi, 26)]
        for up, r in ((0.0, 0.0075), (0.009, 0.0060), (0.018, 0.0055), (0.027, 0.0060)):
            c.tube("chest", [p + V(0, up, 0) + V(p[0], 0, p[2] - 0.010) * (0.10 * up / 0.027) for p in ring], r, 0.007)
    c.egg("chest", (0.006, 1.468, 0.128), (0.098, 0.044, 0.040), 0.03, turn=(18, 0, 3))
    c.egg("chest", (0.0, 1.522, 0.092), (0.074, 0.030, 0.040), 0.012, cut=True, turn=(22, 0, 0))
    c.tube("chest", [(0, 1.40, 0.010), (0, 1.62, 0.010)], [0.0765, 0.0800], 0.004, cut=True)
    return c


def sculpt_hood():
    c = hood_clay()
    v, f = solid(c, 0.0026)
    v, f = refine(v, f)
    n = normals(v, f)
    a = np.arctan2(v[:, 0], v[:, 2] - 0.02)
    q = v + 0.010 * np.stack([perlin(v * 18 + 7 * k) for k in range(3)], 1)
    loose = between(0.095, 0.115, np.hypot(v[:, 0], v[:, 2] - 0.010))  # the collar is stiff, the hood is not
    fold = 0.5 + loose * (ridge(np.stack([a * 2.6 + 1.6 * perlin(v * 11), q[:, 1] * 12, q[:, 2] * 9], 1), 3) - 0.5)
    v = v + n * ((fold - 0.5) * 0.010 + (ridge(q * 40 + 4, 2) - 0.5) * 0.0024)[:, None]
    n = normals(v, f)
    col, rough = paint.coat(v + V(3.0, 0, 0), n, None, -9, old=0.20)
    col *= (0.55 + 0.45 * between(0.15, 0.5, fold))[:, None]
    save("hood", v=stand(v, *rigid(len(v), "chest")), f=f, col=col, sur=G.surface(rough))
    say("hood")


def follow(c, v, soft, width, f):
    """Bones for a part made of clay."""
    from clay import four
    from lowpoly import spread_weights
    _, bone = owners(c.items, v)
    w = np.exp(-(bone - bone.min(1, keepdims=True)) / soft)
    return four(spread_weights(w / w.sum(1, keepdims=True), v, f, np.full(len(v), width)))


def sculpt_person():
    """Head, eyes, teeth, hands and hat, as he comes to you and as he ends up. Saved with
    the bones at rest."""
    stage.fresh()
    d = Q.part("head", 4)
    n = normals(d["v"], d["f"])
    v, col, rough = Q.look_head(d["v"], d["uv"], n)
    save("head", v=v, f=d["f"], col=col, sur=G.surface(rough))
    hung = melt.sag(d["v"])
    q = d["v"] - Q.EYES
    where = between(-0.205, -0.150, q[:, 1])
    eye = np.min([np.linalg.norm(d["v"] - at, axis=1) - r for _, at, r in Q.balls()], 0)
    where = where * between(0.0008, 0.0045, eye) * (1 - Q.inner(d["v"]))
    v, c, r = melt.skin(hung, normals(hung, d["f"]), col, q, where)
    c = mix(c, paint.hexc("#5e0f0c"), between(0.0060, 0.0012, eye) * 0.75)
    save("melt-head", v=v, f=d["f"], col=c, sur=G.surface(mix(rough, r, where)))
    say("head")
    v, f, c, _ = Q.eyes(True)
    save("eyes", v=v, f=f, col=c, sur=G.surface(np.full(len(v), 0.06)))
    _, _, c, m = Q.eyes(True, bad=True)
    save("melt-eyes", v=m, f=f, col=c, sur=G.surface(np.full(len(v), 0.05)))
    v, f, c, low_ = Q.teeth(2)
    save("teeth", v=v, f=f, col=c, sur=G.surface(np.full(len(v), 0.22)))
    save("melt-teeth", v=melt.sag(v), f=f, col=c * V(0.62, 0.50, 0.36), sur=G.surface(np.full(len(v), 0.20)))
    d = Q.part("hands", 4)
    n = normals(d["v"], d["f"])
    out = {"": [], "melt-": []}
    for side in (0, 1):
        k = d["side"] == side
        x = 1 if side == 0 else -1
        v, col, rough = Q.look_hand(d["v"][k], d["uv"][k], n[k], side)
        out[""].append((v, col, rough))
        hung = melt.sag_hand(d["v"][k], x)
        W = stage.HIKER[B["hand_r" if x > 0 else "hand_l"]]
        t = (d["v"][k] - W) @ (ARM * V(x, 1, 1))
        q = np.stack([d["v"][k][:, 2], -t, (d["v"][k] - W) @ V(0.8 * x, 0.6, 0) + 0.02], 1)
        v, c, r = melt.skin(hung, n[k], col, q, 0.75 * between(-0.05, 0.02, t))
        out["melt-"].append((v, c, r))
    for kind, a in out.items():
        save(f"{kind}hands", v=np.concatenate([p[0] for p in a]), f=d["f"], col=np.concatenate([p[1] for p in a]), sur=G.surface(np.concatenate([p[2] for p in a])))
    v, f, up = Q.hat(True)
    v, f, up = refine(v, f, up)
    v, col, rough = Q.look_hat(v, f, up)
    save("hat", v=v, f=f, col=col, sur=G.surface(rough))
    v, f, _, _ = drips(3)
    fine = fbm(v * 300, 2)
    save("drips", v=v, f=f, col=np.tile(paint.hexc("#7a4a3c"), (len(v), 1)), sur=G.surface(np.full(len(v), 0.2)))
    save("melt-drips", v=v, f=f, col=paint.ramp(fine, (0.2, "#5a2a22"), (0.8, "#b08a74")), sur=G.surface(np.full(len(v), 0.14)))
    say("eyes, teeth, hands and hat")


def drips(times=0):
    """The strings of skin: points as they hang, where they hide before, and their bones."""
    parts, hide, bone = [], [], []
    for p, r, name, home in melt.drips():
        v, f = tube_mesh(p, r, 6)
        for _ in range(times):
            v, f = refine(v, f)
        parts.append((v, f)); hide.append(np.tile(home, (len(v), 1)) + (v - v.mean(0)) * 0.02); bone += [B[name]] * len(v)
    v, f = join(parts)
    return v, f, np.concatenate(hide), np.array(bone)


def sculpt_legs():
    c = H.legs()
    v, f = solid(c, 0.0030, 2)
    v, f = refine(v, f)
    mat, _ = owners(c.items, v)
    n = normals(v, f)
    cloth, y = mat == T.CLOTH, v[:, 1]
    q = v + 0.014 * np.stack([perlin(v * 13 + 7 * k) for k in range(3)], 1)
    out = cloth * ((ridge(q * V(9, 26, 9), 2) - 0.5) * 0.012 * between(0.62, 0.40, y) + (ridge(q * V(22, 9, 22), 2) - 0.5) * 0.005)
    out += ~cloth * ((ridge(q * V(10, 26, 10) + 5, 2) - 0.5) * 0.0045 * between(0.20, 0.10, np.abs(y - 0.13)) * (y > 0.05) + (fbm(v * 24, 2) - 0.5) * 0.0018)
    v = v + n * out[:, None]
    fine, big = fbm(v * 70, 3), fbm(v * 12, 3)
    col = paint.ramp(big * 0.6 + fine * 0.4, (0.2, "#171a1d"), (0.8, "#30363a"))
    boot = paint.ramp(fine, (0.2, "#10130f"), (0.8, "#252b21"))
    col[~cloth] = boot[~cloth]
    mud = between(0.26, 0.05, y + (big - 0.5) * 0.30) * ~cloth + cloth * between(0.52, 0.36, y + (big - 0.5) * 0.2) * 0.6
    col = mix(col, paint.ramp(fine, (0.2, "#1f160e"), (0.8, "#4b3a25")), mud * 0.9)
    rough = np.where(cloth, 0.92, 0.36 + 0.5 * mud + 0.1 * fine)
    idx, w = follow(c, v, 0.012, 0.012, f)
    save("legs", v=stand(v, idx, w), f=f, col=col, sur=G.surface(rough), idx=idx, w=w, cloth=cloth)
    say("legs")


def sculpt_pack():
    c = H.pack()
    v, f = solid(c, 0.0034)
    v, f = refine(v, f)
    mat, _ = owners(c.items, v)
    n = normals(v, f)
    canvas, roll, web, metal = (mat == k for k in (H.CANVAS, H.ROLL, H.WEB, H.METAL))
    q = v + 0.012 * np.stack([perlin(v * 12 + 7 * k) for k in range(3)], 1)
    out = canvas * ((ridge(q * V(11, 9, 11), 2) - 0.5) * 0.008 + (ridge(q * 32, 2) - 0.5) * 0.0024)
    r, a = np.hypot(v[:, 1] - 1.022, v[:, 2] - 0.232), np.arctan2(v[:, 1] - 1.022, v[:, 2] - 0.232)
    ends = np.abs(v[:, 0]) > 0.176
    out += roll * np.where(ends, 0.0035 * np.sin((r / 0.0085 - a / (2 * np.pi)) * 2 * np.pi), (ridge(q * V(22, 5, 5), 2) - 0.5) * 0.007)
    out += web * (fbm(v * 90, 2) - 0.5) * 0.0010
    v = v + n * out[:, None]
    fine, big = fbm(v * 80, 3), fbm(v * 9, 3)
    col = paint.ramp(big * 0.65 + fine * 0.35, (0.2, "#24261a"), (0.5, "#3b3c28"), (0.85, "#565339"))
    col = mix(col, paint.hexc("#1b1710"), between(0.52, 0.70, fbm(v * V(10, 5, 10) + 3, 4)) * 0.6)
    lay = lambda k, a, b: col.__setitem__(k, paint.ramp(fine[k], (0.2, a), (0.8, b)))
    lay(roll, "#1d2529", "#3a464b"); lay(web, "#1b130c", "#3a2a1a"); lay(metal, "#5a5244", "#8f8570")
    rough = np.select([canvas, roll, web, metal], [0.88, 0.80, 0.62, 0.35], 0.8)
    save("pack", v=stand(v, *rigid(len(v), "chest")), f=f, col=col, sur=G.surface(rough))
    say("pack")


GRIT = {"coat": 0.0003, "hood": 0.0003, "straps": 0.0006, "head": 0.0, "eyes": 0.0, "teeth": 0.0, "hands": 0.0, "hat": 0.0, "drips": 0.0, "legs": 0.0008, "pack": 0.0007}
SIZE = {"coat": 420, "hood": 420, "legs": 420, "pack": 500, "straps": 500}
MELTS = ("head", "eyes", "teeth", "hands", "drips")  # parts that come in two states
AT_REST = {"coat", "head", "eyes", "teeth", "hands", "hat", "drips"}


STIFF = {"hood": "chest", "pack": "chest"}


def high(names=GRIT, melted=False):
    """The finished parts with the bones at rest, arms out. Most are saved that way."""
    out = {}
    for name in names:
        p = load(f"melt-{name}" if melted else name)
        if name not in AT_REST:
            p["v"] = unstand(p["v"].astype(float), *((p["idx"], p["w"]) if "idx" in p else rigid(len(p["v"]), STIFF[name])))
        ob = stage.make_mesh(f"hiker {name}", p["v"], p["f"])
        stage.set_attribute(ob, "paint", p["col"])
        stage.set_attribute(ob, "surface", p["sur"])
        ob.data.materials.append(paint.material(f"hiker {name}", GRIT[name], SIZE.get(name, 300), clear=0.35 if name in ("coat", "hood") or melted else 0.12 if name in ("head", "hands") else 0.0))
        out[name] = ob
    return out


SHOTS = {"front": (14, 1.35, 4.3, 0.90, 60), "side": (75, 1.35, 4.3, 0.90, 60), "back": (205, 1.45, 4.3, 0.90, 60), "head": (24, 1.62, 1.05, (0, -0.02, 1.56), 60), "close": (-8, 1.64, 0.62, (0, -0.06, 1.615), 60), "hand": (100, 0.95, 0.42, (-0.655, 0, 0.785), 60), "tips": (170, 0.75, 0.30, (-0.68, 0, 0.75), 60), "hem": (0, 0.75, 1.6, (0, 0, 0.62), 60)}


def look(prefix="hiker", objects=high):
    import bpy
    stage.fresh()
    objects()
    stage.lights("clay", 0.75)
    import os
    only = os.environ.get("SHOTS", "").split(",") if os.environ.get("SHOTS") else list(SHOTS)
    stage.turntable(WORK / prefix, {k: SHOTS[k] for k in only}, width=int(os.environ.get("WIDE", 680)), height=int(os.environ.get("WIDE", 680)) * 5 // 4, samples=int(os.environ.get("SAMPLES", 48)))
    say("pictures")


def look_person():
    look("hiker", lambda: high([n for n in GRIT if n != "drips"]))


def look_melt():
    look("hiker-melt", lambda: (high([n for n in GRIT if n not in MELTS and n != "coat"]), high(["coat"]), high(MELTS, True)))


# ---------------------------------------------------------------- the game model
BUDGET = {"coat": 9000, "hood": 1900, "straps": 1500, "teeth": 1500, "hat": 2200, "legs": 4400, "pack": 4400}
DENSITY = {"coat": 1.0, "coat inside": 0.4, "hood": 1.1, "straps": 0.9, "head": 3.0, "eyes": 3.4, "teeth": 1.2, "hands": 1.9, "hat": 1.5, "drips": 0.9, "legs": 0.75, "pack": 0.85}
REACH = {"coat": (0.012, 0.012), "hood": (0.008, 0.010), "straps": (0.005, 0.006), "head": (0.0035, 0.0045), "eyes": (0.002, 0.003), "teeth": (0.0015, 0.002), "hands": (0.003, 0.004), "hat": (0.007, 0.009), "drips": (0.002, 0.003), "legs": (0.009, 0.010), "pack": (0.010, 0.012)}
MELT_REACH = {**REACH, "head": (0.007, 0.008), "hands": (0.005, 0.006)}
X, Y, Z = np.eye(3)


def low():
    """43,000 triangles with the bones at rest, and a map of the skin."""
    import bpy
    stage.fresh()
    obs = []

    def part(name, v, f, idx, w, group=None, ways=None, smart=None, split=None, rest=False, uv=None, melted=None, blink=None):
        if uv is not None:  # his skin already has a map
            q = f
            uv = np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]])
            f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
            whole = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
            f, uv = f[whole], uv[whole]
        f = LP.triangles(np.asarray(f))
        v = np.asarray(v, float) if rest else unstand(np.asarray(v, float), np.asarray(idx), np.asarray(w))
        patch = LP.charts(v, f, group, ways, least=24) if group is not None else None
        ob = stage.make_mesh(f"low {name}", v, f)
        stage.set_attribute(ob, "bones", np.asarray(idx, float)); stage.set_attribute(ob, "weights", w)
        stage.set_attribute(ob, "melted", v if melted is None else melted, "vector")
        stage.set_attribute(ob, "blink", np.zeros_like(v) if blink is None else blink, "vector")
        if uv is None:
            LP.unwrap(ob, patch, smart=smart)
        else:
            ob.data.uv_layers.new(name="map").uv.foreach_set("vector", uv.astype(np.float32).ravel())
        LP.even(ob, DENSITY[name], None if split is None else np.where(split, DENSITY.get(f"{name} inside", 1) / DENSITY[name], 1.0))
        obs.append(ob)
        say(f"  {name}: {len(f)} triangles")

    def bones_from(src, v, idx, w, f, width):
        at, _ = LP.nearest(src, v)
        return LP.four(LP.spread_weights(LP.full(idx[at], w[at]), v, f, np.full(len(v), width)))

    # Cloth: two sides, but the coat's inside only where one can look in.
    s = load("coat-sheet")
    src = s["v"].astype(float)
    # Found where the cloth lay before the arms came down: now a sleeve touches the side.
    v, f, flat = LP.fewer(src, s["f"], BUDGET["coat"], carry=s["rest"])
    at, _ = LP.nearest(s["rest"].astype(float), flat)
    idx, w = LP.four(LP.spread_weights(LP.full(s["idx"][at], s["w"][at]), v, f, np.full(len(v), 0.006)))
    edge = distance_to_edge(v, f, 0.3)
    k, m = len(v), len(f)
    vv, ff = thicken_tri(v, f, 0.0032)
    inside = np.zeros(len(ff), bool); inside[m:] = True
    keep = np.ones(len(ff), bool)
    keep[m:2 * m] = (edge[f] < 0.10).any(1)
    ff, inside = ff[keep], inside[keep]
    arm = np.isin(np.array(stage.BONES)[idx], [b for b in stage.BONES if b.startswith(("upper", "fore", "hand"))])
    arm = np.concatenate([(w * arm).sum(1)] * 2)[ff].mean(1) > 0.5
    right = vv[ff][:, :, 0].mean(1) > 0
    group = inside * 3 + arm * (1 + right)
    group[len(ff) - (len(ff) - keep[:2 * m].sum()):] = 6
    ways = {0: [-Z, Z], 1: [X, -X], 2: [X, -X], 3: [-Z, Z], 4: [X, -X], 5: [X, -X], 6: [Y, -Y]}
    used = np.unique(ff); back = np.full(len(vv), -1); back[used] = np.arange(len(used))
    part("coat", vv[used], back[ff], np.concatenate([idx, idx])[used], np.concatenate([w, w])[used], group, ways, split=inside)
    d = load("hood")
    v, f = LP.fewer(d["v"].astype(float), d["f"], BUDGET["hood"])
    part("hood", v, f, *rigid(len(v), "chest"), smart=66)
    d = load("strap-low")
    v, f = LP.fewer(d["v"].astype(float), d["f"], BUDGET["straps"])
    part("straps", v, f, *strap_bones(v, f), smart=75)
    d = Q.part("head", 0)
    part("head", d["v"], d["f"], d["idx"], d["w"], rest=True, uv=d["uv"], melted=melt.sag(d["v"]), blink=d["blink"])
    v, f, _, m = Q.eyes(False)
    part("eyes", v, LP.triangles(f), *rigid(len(v), "head"), rest=True, melted=m)
    v, f, _, _ = Q.teeth(1)
    v, f = LP.fewer(v, f, BUDGET["teeth"])
    fine, _, _, low_ = Q.teeth(1)
    at, _ = LP.nearest(fine, v)
    idx, w = rigid(len(v), "head")
    idx[low_[at], 0] = B["lips"]
    part("teeth", v, f, idx, w, smart=60, rest=True, melted=melt.sag(v))
    d = Q.part("hands", 0)
    m = np.concatenate([melt.sag_hand(d["v"][d["side"] == k], 1 - 2 * k) for k in (0, 1)])
    part("hands", d["v"], d["f"], d["idx"], d["w"], rest=True, uv=d["uv"], melted=m)
    v, f, _ = Q.hat(False)
    v, f = LP.fewer(v, f, BUDGET["hat"])
    part("hat", v, f, *rigid(len(v), "head"), smart=66, rest=True)
    v, f, hide, bone = drips()
    idx, w = rigid(len(v), "head"); idx[:, 0] = bone
    part("drips", v, f, idx, w, smart=80, rest=True, melted=v)
    d = load("legs")
    src = d["v"].astype(float)
    v, f = LP.fewer(src, d["f"], BUDGET["legs"])
    at, _ = LP.nearest(src, v)
    left, cloth = v[f][:, :, 0].mean(1) < 0, d["cloth"][at][f].mean(1) > 0.5
    part("legs", v, f, *bones_from(src, v, d["idx"], d["w"], f, 0.004), left * 2 + cloth, {k: [-Z, Z, -Y] for k in range(4)})
    d = load("pack")
    v, f = LP.fewer(d["v"].astype(float), d["f"], BUDGET["pack"])
    part("pack", v, f, *rigid(len(v), "chest"), np.zeros(len(f), int), {0: [Z, -Z, X, -X, Y, -Y]})
    LP.pack(obs, 0.0030)
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / "hiker-low.blend"), compress=True)
    say(f"low: {sum(len(o.data.polygons) for o in obs)} triangles")


def thicken_tri(v, f, thick):
    """Like thicken(), for triangles."""
    n = normals(v, f)
    k = len(v)
    b = borders(f)
    rim = np.concatenate([np.stack([b[:, 1], b[:, 0], b[:, 0] + k], 1), np.stack([b[:, 1], b[:, 0] + k, b[:, 1] + k], 1)])
    return np.concatenate([v + n * thick / 2, v - n * thick / 2]), np.concatenate([f, f[:, ::-1] + k, rim])


def lows(name="hiker"):
    import bpy
    with bpy.data.libraries.load(str(WORK / f"{name}-low.blend")) as (src, dst):
        names = [n for n in src.objects if n.startswith("low ")]
        dst.objects = list(names)
    for o in dst.objects:
        bpy.context.scene.collection.objects.link(o)
    return {n[4:]: o for n, o in zip(names, dst.objects)}


def melted(lows_):
    """The game's model as it is in the end: the same faces and map, other places."""
    for name in MELTS:
        me = lows_[name].data
        p = np.empty(len(me.vertices) * 3, np.float32)
        me.attributes["melted"].data.foreach_get("vector", p)
        me.vertices.foreach_set("co", stage.to_blender(p.reshape(-1, 3)).astype(np.float32).ravel())
        me.update()
    return lows_


def bake_melt(size=2048):
    import bake as K
    stage.fresh()
    a, b = melted(lows()), high(MELTS, True)
    G.write_maps(K.bake([(a[n], b[n], *MELT_REACH[n]) for n in MELTS], size, occlusion=0.10, log=say), "hiker-melt")
    say("maps of the melted")


def bake_maps(size=2048):
    import bake as K
    stage.fresh()
    a, b = lows(), high()
    G.write_maps(K.bake([(a[n], b[n], *REACH[n]) for n in GRIT], size, occlusion=0.16, log=say), "hiker")
    say("maps")


def look_low(worn=False):
    def objects():
        import bake as K
        m, k = K.textured("hiker", WORK, "hiker"), worn and K.textured("melt", WORK, "hiker-melt")
        a = melted(lows()) if worn else lows()
        for n, o in a.items():
            if n == "drips" and not worn:
                o.hide_render = True
            o.data.materials.clear(); o.data.materials.append(k if worn and n in MELTS else m)
    look("hiker-low-melt" if worn else "hiker-low", objects)


STEPS = {"dress-coat": dress_coat, "coat": sculpt_coat, "hood": sculpt_hood, "person": sculpt_person, "legs": sculpt_legs, "pack": sculpt_pack, "look": look_person, "look-melt": look_melt, "low": low, "bake": bake_maps, "bake-melt": bake_melt, "look-low": look_low, "look-low-melt": lambda: look_low(True)}

if __name__ == "__main__":
    for step in sys.argv[sys.argv.index("--") + 1:]:
        STEPS[step]()
