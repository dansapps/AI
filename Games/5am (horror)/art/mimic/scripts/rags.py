"""rags.py
@version 3.0.0

What is left of the yellow raincoat on the giant: a hood it has outgrown, a cape in
strips over the shoulders and the hump, and one cuff still tight round a wrist.
"""
import numpy as np

from clay import compact, curve, largest, pieces
from cloth import borders, drape
from noise import between, fbm, perlin
from skeleton import ARM, B, TRUE, V

J = lambda n: TRUE[B[n]]


def tops(field, x, z):
    """Height of the body under every (x, z), or nothing where there is no body."""
    ix = np.clip(((x - field.lo[0]) / field.step).round().astype(int), 0, field.n[0] - 1)
    iz = np.clip(((z - field.lo[2]) / field.step).round().astype(int), 0, field.n[2] - 1)
    col = field.phi[ix, :, iz] < 0
    top = field.n[1] - 1 - np.argmax(col[:, ::-1], 1)
    y = field.lo[1] + top * field.step
    return np.where(col.any(1), y, np.nan)


def cape(field, step=0.020):
    """The sheet before it falls: a tent over the head, shoulders and upper arms."""
    xs, zs = np.arange(-1.34, 1.34 + step, step), np.arange(-0.86, 1.30, step)
    X, Z = np.meshgrid(xs, zs, indexing="ij")
    Y = tops(field, X.ravel(), Z.ravel()).reshape(X.shape)
    Y[Y < 2.35] = np.nan  # below that it is an arm or a leg
    # Past the edge of the body the sheet hangs straight down.
    for _ in range(80):
        gap = np.isnan(Y)
        if not gap.any():
            break
        pad = np.pad(Y, 1, constant_values=np.nan)
        around = np.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]])
        best = np.where(np.isnan(around), -1e9, around).max(0)
        Y = np.where(gap & (best > -1e8), best - step * 2.6, Y)
    for _ in range(6):  # taut between the high places
        p = np.pad(Y, 1, mode="edge")
        Y = np.maximum(Y, (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)
    v = np.stack([X, Y + 0.055, Z], -1).reshape(-1, 3)
    a, b = X.shape
    i = np.arange(a * b).reshape(a, b)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    x, z = v[:, 0], v[:, 2]
    # Cut it to shape: open in front of the face, and torn to strips all round.
    flat = np.stack([x, z, np.zeros_like(x)], 1)
    round_ = np.arctan2(z - 0.1, np.abs(x) + 1e-6)
    strips = fbm(np.stack([x * 5.0, z * 1.1, x * 0], 1) + 4.2, 3) - 0.5
    side = fbm(np.stack([z * 5.5, x * 0.8, z * 0], 1) + 9.1, 3) - 0.5
    keep = z < 0.93 + strips * 1.5
    keep &= np.abs(x) < 1.10 + side * 1.0
    keep &= z > -0.47 + strips * 0.75 - 0.12 * between(0.25, 0.6, np.abs(x))
    face = (np.abs(x) < 0.205 + 0.05 * perlin(flat * 9)) & (z < -0.415 + 0.04 * perlin(flat * 14 + 3))
    keep &= ~face
    keep &= ~((np.abs(x) < 0.33) & (z < -0.46))
    keep &= fbm(flat * 5.0 + 1.7, 3) < 0.665  # holes
    tear = np.abs(perlin(flat * V(3.2, 1.2, 1) + 6.0))
    keep &= ~((tear < 0.030) & (np.hypot(x, z) > 0.55))  # long rips
    f = f[keep[f].all(1)]
    v, f = compact(v, f)
    v, f = largest(v, f, keep=6, least=60)
    # The edge follows the threads of the cloth, not the squares it is made of.
    b = borders(f)
    for _ in range(4):
        s, n = np.zeros_like(v), np.zeros(len(v))
        for i, j in ((0, 1), (1, 0)):
            np.add.at(s, b[:, i], v[b[:, j]]); np.add.at(n, b[:, i], 1)
        on = n > 0
        v[on] = v[on] * 0.5 + s[on] / n[on][:, None] * 0.5
    return v, f


def cuff(field):
    """A sleeve end, stretched tight round the left wrist and split."""
    W, D = J("hand_l"), ARM * V(-1, 1, 1)
    u = np.cross(D, V(0, 0, 1)); w = np.cross(D, u)
    n, m = 60, 9
    ang = np.linspace(0.25, 2 * np.pi - 0.10, n)
    A, T = np.meshgrid(ang, np.linspace(-0.12, 0.05, m), indexing="ij")
    wob = 0.03 * perlin(np.stack([np.cos(A) * 2, np.sin(A) * 2, T * 9], -1).reshape(-1, 3)).reshape(A.shape)
    r = 0.215 + 0.012 * np.sin(A * 3) + 0.02 * (T + 0.1)
    v = W + D * (T + wob)[..., None] + (u * np.cos(A)[..., None] * 0.92 + w * np.sin(A)[..., None]) * r[..., None]
    i = np.arange(n * m).reshape(n, m)
    f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    v = v.reshape(-1, 3)
    out = field.onto(v, 0.030).astype(float)
    return out + field.slope(out) * (0.010 * perlin(v * 14))[:, None], f


def fall(field, body, frames=50):
    v, f = cape(field)
    pins = between(0.40, 0.16, np.linalg.norm((v - V(0, 3.95, 0.05)) * V(1, 0.7, 1), axis=1))
    pins = np.maximum(pins, 0.9 * between(0.20, 0.06, np.linalg.norm(v[:, [0, 2]] - (0.12, 0.42), axis=1)))
    for x in (-1, 1):
        pins = np.maximum(pins, 0.8 * between(0.16, 0.05, np.linalg.norm(v[:, [0, 2]] - (x * 0.74, 0.06), axis=1)))
    pins[pins < 0.3] = 0
    v = drape(v, f, [body], pins=np.round(pins, 1) * 0.6, frames=frames, stiff=18, bend=3.0, grow=0.04, gap=0.010, mass=0.5)
    # Scraps that held on to nothing have fallen off.
    piece = pieces(len(v), f)
    gone = np.array([v[piece == k, 1].mean() < 2.2 or v[piece == k, 1].min() < 1.2 for k in np.unique(piece)])
    lost = np.isin(piece, np.unique(piece)[gone])
    # In front it is torn off short, or it would hang through a wall the giant leans on.
    lost |= (v[:, 2] < -0.20) & (v[:, 1] < 2.30 + 0.45 * perlin(v * V(7, 2, 7) + 5))
    return largest(*compact(v, f[~lost[f].any(1)]), keep=6, least=40)


if __name__ == "__main__":
    import time
    import stage
    import true_form as T
    from clay import refine
    t = time.time()
    m, items, field = T.sculpt(0.012)
    np.savez(stage.WORK / "giant-rough.npz", **m)
    bv, bf = largest(*field.mesh(0.016))
    print("body to fall on", len(bv), round(time.time() - t, 1), "s")
    stage.fresh()
    v, f = fall(field, (bv, bf))
    print("rags", len(v), round(time.time() - t, 1), "s")
    np.savez(stage.WORK / "rags.npz", v=v, f=f)
    stage.lights("clay", 1.6)
    ob = stage.make_mesh("giant", m["v"], m["f"]); ob.data.materials.append(stage.clay_material((0.20, 0.17, 0.15), 0.42))
    v, f = refine(v, f)
    ob = stage.make_mesh("rags", v, f); ob.data.materials.append(stage.clay_material((0.55, 0.38, 0.06), 0.35))
    v, f = cuff(field)
    ob = stage.make_mesh("cuff", v, f); ob.data.materials.append(stage.clay_material((0.55, 0.38, 0.06), 0.35))
    stage.turntable(stage.WORK / "rags", {"front": (12, 2.2, 9.5, 2.1, 60), "back": (200, 2.6, 9.5, 2.1, 60), "head": (28, 3.6, 3.2, (0, -0.2, 3.4), 60), "over": (150, 5.0, 5.0, (0, 0.1, 3.0), 60)}, width=800, height=900, samples=24)
    print("done", round(time.time() - t, 1), "s")
