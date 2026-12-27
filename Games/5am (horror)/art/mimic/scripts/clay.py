"""clay.py
@version 3.0.0

Digital clay: rounded lumps that melt into each other, and the mesh made from them.
Every lump belongs to a bone and is made of a material, so later steps know what
follows what and what is painted how.
"""
import numpy as np
import openvdb

from noise import CORES, POOL
from skeleton import B, NB, PARENT

F = np.float32


def turn_matrix(turn):
    """World to lump. Angles in degrees round x, then y, then z."""
    x, y, z = np.radians(turn)
    rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    rz = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
    return (rz @ ry @ rx).T


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def along(a, b, face):
    """World to lump, for a lump that lies from a to b with its flat side towards `face`."""
    y = unit(np.asarray(b, float) - a)
    z = np.asarray(face, float) - y * np.dot(face, y)
    if np.linalg.norm(z) < 1e-6:
        z = np.cross(y, (0.3, 0.1, 0.9))
    z = unit(z)
    return np.array([np.cross(y, z), y, z])


def curve(points, count):
    """A smooth line through the points, as `count` points an equal share apart."""
    p = np.asarray(points, float)
    if len(p) == 2:
        t = np.linspace(0, 1, count)[:, None]
        return p[0] + (p[1] - p[0]) * t
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, len(p) - 1, count)
    i = np.minimum(t.astype(int), len(p) - 2)
    f = (t - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


class Clay:
    """A list of lumps. A later lump melts into the earlier ones by `melt` metres;
    with cut=True it is carved out instead."""

    def __init__(self):
        self.items = []

    def _add(self, kind, bone, mat, melt, cut, lo, hi, *data):
        self.items.append((kind, B[bone], mat, max(melt, 1e-4), cut, np.asarray(lo, float), np.asarray(hi, float), data))

    def cone(self, bone, a, b, ra, rb, melt=0.05, mat=0, cut=False):
        self.tube(bone, [a, b], [ra, rb], melt, mat, cut)

    def tube(self, bone, points, radii, melt=0.05, mat=0, cut=False):
        p, r = np.asarray(points, float), np.asarray(radii, float)
        if r.ndim == 0:
            r = np.full(len(p), float(r))
        self._add("tube", bone, mat, melt, cut, (p - r[:, None]).min(0), (p + r[:, None]).max(0), p, r)

    def egg(self, bone, centre, size, melt=0.05, mat=0, cut=False, turn=(0, 0, 0), m=None):
        m = turn_matrix(turn) if m is None else m
        c, s = np.asarray(centre, float), np.asarray(size, float)
        reach = np.sqrt(((m.T * s) ** 2).sum(1))
        self._add("egg", bone, mat, melt, cut, c - reach, c + reach, c, s, m)

    def belly(self, bone, a, b, width, thick, face, melt=0.05, mat=0, cut=False, over=1.08):
        """A muscle from a to b: `width` across, `thick` towards `face`."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        self.egg(bone, (a + b) / 2, (width, np.linalg.norm(b - a) / 2 * over, thick), melt, mat, cut, m=along(a, b, face))

    def box(self, bone, centre, half, round_, melt=0.02, mat=0, cut=False, turn=(0, 0, 0), m=None):
        m = turn_matrix(turn) if m is None else m
        c, h = np.asarray(centre, float), np.asarray(half, float)
        reach = (np.abs(m.T) * h).sum(1)
        self._add("box", bone, mat, melt, cut, c - reach, c + reach, c, h, m, float(round_))

    def bounds(self):
        solid = [i for i in self.items if not i[4]]
        return np.min([i[5] for i in solid], 0), np.max([i[6] for i in solid], 0)


def lump(item, x, y, z):
    """Distance from points to the surface of one lump. Negative inside."""
    kind, data = item[0], item[7]
    if kind == "tube":
        p, r = data
        out = None
        for a, b, r1, r2 in zip(p, p[1:], r, r[1:]):
            ba = b - a
            l2 = float(ba @ ba)
            rr = float(r1 - r2)
            if l2 <= rr * rr + 1e-12:  # one end swallows the other
                c, rad = (a, r1) if r1 > r2 else (b, r2)
                d = np.sqrt((x - F(c[0])) ** 2 + (y - F(c[1])) ** 2 + (z - F(c[2])) ** 2) - F(rad)
            else:
                a2 = l2 - rr * rr
                il2 = 1.0 / l2
                px, py, pz = x - F(a[0]), y - F(a[1]), z - F(a[2])
                yy = px * F(ba[0]) + py * F(ba[1]) + pz * F(ba[2])
                zz = yy - F(l2)
                pp = px * px + py * py + pz * pz
                x2 = np.maximum(pp * F(l2) - yy * yy, 0) * F(l2)
                y2 = yy * yy * F(l2)
                z2 = zz * zz * F(l2)
                k = F(np.sign(rr) * rr * rr) * x2
                far = np.sqrt(x2 + z2) * F(il2) - F(r2)
                near = np.sqrt(x2 + y2) * F(il2) - F(r1)
                mid = (np.sqrt(x2 * F(a2 * il2)) + yy * F(rr)) * F(il2) - F(r1)
                d = np.where(np.sign(zz) * F(a2) * z2 > k, far, np.where(np.sign(yy) * F(a2) * y2 < k, near, mid))
            out = d if out is None else np.minimum(out, d)
        return out
    c, s, m = data[:3]
    px, py, pz = x - F(c[0]), y - F(c[1]), z - F(c[2])
    lx = F(m[0, 0]) * px + F(m[0, 1]) * py + F(m[0, 2]) * pz
    ly = F(m[1, 0]) * px + F(m[1, 1]) * py + F(m[1, 2]) * pz
    lz = F(m[2, 0]) * px + F(m[2, 1]) * py + F(m[2, 2]) * pz
    if kind == "egg":
        ax, ay, az = lx / F(s[0]), ly / F(s[1]), lz / F(s[2])
        k0 = np.sqrt(ax * ax + ay * ay + az * az)
        k1 = np.sqrt((ax / F(s[0])) ** 2 + (ay / F(s[1])) ** 2 + (az / F(s[2])) ** 2)
        return np.where(k1 > 1e-6, k0 * (k0 - 1) / np.maximum(k1, 1e-6), -F(min(s)))
    r = F(data[3])
    ax, ay, az = np.abs(lx) - F(s[0]) + r, np.abs(ly) - F(s[1]) + r, np.abs(lz) - F(s[2]) + r
    return np.sqrt(np.maximum(ax, 0) ** 2 + np.maximum(ay, 0) ** 2 + np.maximum(az, 0) ** 2) + np.minimum(np.maximum(ax, np.maximum(ay, az)), 0) - r


def join(d, e, k, cut):
    if cut:
        e = -e
        h = np.maximum(F(k) - np.abs(d - e), 0) / F(k)
        return np.maximum(d, e) + h * h * F(k * 0.25)
    h = np.maximum(F(k) - np.abs(d - e), 0) / F(k)
    return np.minimum(d, e) - h * h * F(k * 0.25)


class Field:
    """The clay as a grid of distances."""

    def __init__(self, lo, hi, step):
        self.step = step
        self.lo = np.asarray(lo, float) - 4 * step
        n = np.ceil((np.asarray(hi, float) + 4 * step - self.lo) / step).astype(int) + 1
        self.n = n
        self.phi = np.full(n, F(1e3), F)
        self.axes = [(self.lo[k] + np.arange(n[k]) * step).astype(F) for k in range(3)]

    def add(self, clay, pad=3):
        """Adds every lump, in order, in slices that run side by side."""
        items = clay.items if isinstance(clay, Clay) else clay
        boxes = []
        for it in items:
            grow = it[3] * (2.4 if it[0] == 'egg' else 1.2) + pad * self.step
            a = np.clip(np.floor((it[5] - grow - self.lo) / self.step).astype(int), 0, self.n)
            b = np.clip(np.ceil((it[6] + grow - self.lo) / self.step).astype(int) + 1, 0, self.n)
            boxes.append((a, b))
        X, Y, Z = self.axes
        cuts = np.linspace(0, self.n[0], CORES * 3 + 1).astype(int)

        def slab(i0, i1):
            for it, (a, b) in zip(items, boxes):
                x0, x1 = max(a[0], i0), min(b[0], i1)
                if x0 >= x1 or (b[1:] <= a[1:]).any():
                    continue
                view = self.phi[x0:x1, a[1]:b[1], a[2]:b[2]]
                d = lump(it, X[x0:x1, None, None], Y[None, a[1]:b[1], None], Z[None, None, a[2]:b[2]])
                view[...] = join(view, d, it[3], it[4])

        list(POOL.map(lambda p: slab(*p), zip(cuts, cuts[1:])))
        return self

    def at(self, P):
        """Distance at any points, between the grid's own."""
        q = (np.asarray(P, F) - self.lo.astype(F)) / F(self.step)
        q = np.clip(q, 0, self.n.astype(F) - F(1.001))
        i = q.astype(np.int64)
        f = q - i
        out = np.zeros(len(q), F)
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                    out += w * np.minimum(self.phi[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c], F(8 * self.step))
        return out

    def slope(self, P, h=None):
        h = h or self.step
        g = np.stack([self.at(P + np.eye(3, dtype=F)[k] * F(h)) - self.at(P - np.eye(3, dtype=F)[k] * F(h)) for k in range(3)], 1)
        return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

    def onto(self, P, lift=0.0, steps=14):
        """Pulls points onto the surface, or `lift` above it."""
        P = np.array(P, F)
        for _ in range(steps):
            P -= self.slope(P) * np.clip(self.at(P) - F(lift), -4 * self.step, 4 * self.step)[:, None] * F(0.8)
        return P

    def mesh(self, level=0.0):
        """The surface as quads, turned outwards."""
        band = F(4 * self.step)
        grid = openvdb.FloatGrid(float(band))
        grid.copyFromArray(np.clip(self.phi, -band, band))
        v, f = grid.convertToQuads(float(level))
        v = np.asarray(v, float) * self.step + self.lo
        f = np.asarray(f, np.int64)
        if volume(v, f) < 0:
            f = f[:, ::-1]
        return v, f


def volume(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    t = np.einsum("ij,ij->", a, np.cross(b, c))
    if f.shape[1] == 4:
        t += np.einsum("ij,ij->", a, np.cross(c, v[f[:, 3]]))
    return t


def pieces(count, f):
    """A number for each point that says which connected piece it is in."""
    label = np.arange(count)
    e = np.vstack([f[:, [k, (k + 1) % f.shape[1]]] for k in range(f.shape[1])])
    while True:
        low = np.minimum(label[e[:, 0]], label[e[:, 1]])
        new = label.copy()
        np.minimum.at(new, e[:, 0], low)
        np.minimum.at(new, e[:, 1], low)
        new = new[new]
        if (new == label).all():
            return label
        label = new


def largest(v, f, keep=1, least=0):
    """Drops crumbs that touch nothing."""
    label = pieces(len(v), f)
    size = np.bincount(label, minlength=len(v))
    order = np.argsort(-size)[:keep]
    good = np.zeros(len(v), bool)
    good[[o for o in order if size[o] > least]] = True
    return compact(v, f[good[label[f[:, 0]]]])


def compact(v, f, *more):
    used = np.unique(f)
    index = np.full(len(v), -1)
    index[used] = np.arange(len(used))
    return (v[used], index[f], *[m[used] for m in more])


def normals(v, f):
    a, b = v[f[:, 0]], v[f[:, 2]]
    c, d = v[f[:, 1]], v[f[:, 3 if f.shape[1] == 4 else 0]]
    fn = np.cross(b - a, d - c) if f.shape[1] == 4 else np.cross(c - a, b - a)
    n = np.stack([np.bincount(f.ravel(), np.repeat(fn[:, k], f.shape[1]), len(v)) for k in range(3)], 1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def owners(items, P, soft=False):
    """For each point: the material of the nearest lump, and the distance to each bone's lumps."""
    P = np.asarray(P, F)
    n = len(P)
    best, mat = np.full(n, F(9)), np.zeros(n, np.int32)
    bone = np.full((n, NB), F(9))

    def part(s):
        x, y, z = P[s].T
        for it in items:
            near = np.nonzero((x > it[5][0] - .5) & (x < it[6][0] + .5) & (y > it[5][1] - .5) & (y < it[6][1] + .5) & (z > it[5][2] - .5) & (z < it[6][2] + .5))[0]
            if not len(near):
                continue
            d = lump(it, x[near], y[near], z[near])
            at = near + s.start
            if it[4]:
                hit = np.abs(d) < best[at] - 1e-4
                hit &= d > -0.004  # on the wall of the hole
                best[at[hit]] = np.abs(d[hit])
                mat[at[hit]] = it[2]
                continue
            bone[at, it[1]] = np.minimum(bone[at, it[1]], d)
            hit = np.abs(d) < best[at]
            best[at[hit]] = np.abs(d[hit])
            mat[at[hit]] = it[2]

    parts = [slice(a, min(n, a + 20000)) for a in range(0, n, 20000)]
    list(POOL.map(part, parts))
    return mat, bone


def edges_of(f):
    e = np.vstack([f[:, [k, (k + 1) % f.shape[1]]] for k in range(f.shape[1])])
    e.sort(1)
    return np.unique(e, axis=0)


def blur(values, e, times, count=None, share=0.5):
    """Spreads values to their neighbours along the edges."""
    x = np.array(values, np.float64)
    flat = x.ndim == 1
    if flat:
        x = x[:, None]
    n = len(x)
    deg = np.maximum(np.bincount(e.ravel(), minlength=n), 1)[:, None]
    a, b = e[:, 0], e[:, 1]

    def column(k):
        c = x[:, k]
        if not c.any():
            return c
        for _ in range(times):
            s = np.bincount(a, c[b], n) + np.bincount(b, c[a], n)
            c = c * (1 - share) + share * s / deg[:, 0]
        return c

    out = np.stack(list(POOL.map(column, range(x.shape[1]))), 1)
    return out[:, 0] if flat else out


def weigh(bone, soft, e, times):
    """Which bones each point follows. It starts with the nearest bone and its
    neighbours, then blurs that over the skin, so a joint bends like flesh."""
    home = bone.argmin(1)
    near = np.zeros((NB, NB), bool)
    for i, p in enumerate(PARENT):
        near[i, i] = True
        if p >= 0:
            near[i, p] = near[p, i] = True
    w = np.exp(-(bone - bone.min(1, keepdims=True)) / soft[home][:, None]) * near[home]
    w /= w.sum(1, keepdims=True)
    return blur(w, e, times) if times else w


def four(w):
    """The four strongest bones of each point."""
    top = np.argsort(-w, 1)[:, :4]
    ww = np.take_along_axis(w, top, 1)
    ww[ww < 0.015] = 0
    return top, ww / ww.sum(1, keepdims=True)


def refine(v, f, *values):
    """Four quads out of every quad, rounded the way Catmull and Clark do it.
    Everything in `values` is carried along to the new points."""
    n, m = len(v), len(f)
    e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2)
    lo, hi = e.min(1), e.max(1)
    key, at = np.unique(lo * np.int64(n) + hi, return_inverse=True)
    a, b = key // n, key % n
    at = at.reshape(-1)
    k = len(key)
    side = np.repeat(np.arange(m), 4)
    share = np.maximum(np.bincount(at, minlength=k), 1)[:, None]
    adder = lambda idx, x, size: np.stack([np.bincount(idx, x[:, j], size) for j in range(x.shape[1])], 1)
    mid = v[f].mean(1)
    edge = (v[a] + v[b]) / 2
    edge_new = np.where(share > 1, (edge + adder(at, mid[side], k) / share) / 2, edge)
    deg = np.maximum(np.bincount(f.ravel(), minlength=n), 1)[:, None]
    F_ = adder(f.ravel(), np.repeat(mid, 4, 0), n) / deg
    E_ = (adder(a, edge, n) + adder(b, edge, n)) / np.maximum(np.bincount(a, minlength=n) + np.bincount(b, minlength=n), 1)[:, None]
    corner = (F_ + 2 * E_ + (deg - 3) * v) / deg
    q = at.reshape(m, 4) + n
    c = np.arange(m) + n + k
    faces = np.stack([np.stack([f[:, j], q[:, j], c, q[:, j - 1]], 1) for j in range(4)], 1).reshape(-1, 4)
    out = [np.concatenate([corner, edge_new, mid]), faces]
    for x in values:
        if x.dtype.kind in "iu":
            out.append(np.concatenate([x, x[a], x[f[:, 0]]]))
        else:
            out.append(np.concatenate([x, (x[a] + x[b]) / 2, x[f].mean(1)]).astype(np.float32))
    return out
