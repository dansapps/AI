"""export.py
@version 4.0.0

Writes what the game loads: public/models/mimic.bin with both bodies on one
skeleton, and their pictures in public/textures/.

  blender -b --factory-startup --python export.py -- <folder to write public/ in>
"""
import gzip
import json
import struct
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np

import giant as G
import lowpoly as L
import stage
import walker as W
import wendigo as D
from human import EYES
from clay import four
from noise import between
from skeleton import ARM, B, BONES, HIKER, HIKER_END, NB, PARENT, TRUE, TRUE_END, V, grain_of, to_game

say = G.say


def attribute(me, name, width):
    a = np.empty(len(me.vertices) * width, np.float32)
    me.attributes[name].data.foreach_get({4: "color", 3: "vector", 1: "value"}[width], a)
    return a.reshape(-1, width) if width > 1 else a


def corners(ob):
    """Every triangle corner with its normal and tangent, the ones the pictures were baked for."""
    me = ob.data
    me.calc_tangents(uvmap="map")
    n = len(me.loops)
    get = lambda name, k: (lambda a: (me.loops.foreach_get(name, a), a.reshape(-1, k) if k > 1 else a)[1])(np.empty(n * k, np.float32))
    at = np.empty(n, np.int32); me.loops.foreach_get("vertex_index", at)
    nor = np.empty(n * 3, np.float32); me.corner_normals.foreach_get("vector", nor)
    return dict(at=at, v=to_game(stage.points_of(me)), n=to_game(nor.reshape(-1, 3)), t=to_game(get("tangent", 3)), s=get("bitangent_sign", 1), uv=L.uv_of(me))


def points(c, idx, w, kind=(0.0, 0.0, 0.0), extra=()):
    """Corners that agree become one point."""
    key = np.stack([c["at"], np.round(c["uv"][:, 0] * 65535), np.round(c["uv"][:, 1] * 65535), c["s"] > 0], 1).astype(np.int64)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    at = c["at"][first]
    out = dict(v=c["v"][at], n=c["n"][first], t=c["t"][first], s=c["s"][first], uv=c["uv"][first], idx=idx[at], w=w[at], kinds=np.tile(np.array(kind, float), (len(first), 1)), own=at)
    for name in ("mn", "mt"):
        if name in c:
            out[name] = c[name][first]
    for name, a in extra:
        out[name] = a[at]
    return out, back.reshape(-1, 3)


def merge(parts):
    faces, k = [], 0
    for p, f in parts:
        faces.append(f + k); k += len(p["v"])
    return {name: np.concatenate([p[name] for p, _ in parts]) for name in parts[0][0]} | {"faces": np.concatenate(faces)}


# ---------------------------------------------------------------- the hiker
KINDS = {"eyes": (1.0, 1.0, 0.0), "drips": (0.0, 1.0, 1.0)}


def hiker():
    lows = W.lows("hiker")
    first = {n: corners(ob) for n, ob in lows.items()}
    end = {n: corners(ob) for n, ob in W.melted({n: lows[n] for n in lows}).items() if n in W.MELTS}
    parts = []
    for name, ob in lows.items():
        me = ob.data
        idx, w = attribute(me, "bones", 4).round().astype(int), attribute(me, "weights", 4).astype(float)
        w /= w.sum(1, keepdims=True)
        n = len(idx)
        kind = KINDS.get(name, (0.0, 1.0 if name in W.MELTS else 0.0, 0.0))
        c = first[name]
        # How it lies once it has melted: normals and tangents are kept for each corner, like the first ones.
        e = end.get(name, c)
        c = {**c, "mn": e["n"], "mt": e["t"]}
        parts.append(points(c, idx, w, kind, [("leg", np.full(n, float(name == "legs"))), ("melt", (e["v"] - first[name]["v"]) if name in end else np.zeros((n, 3))), ("blink", attribute(me, "blink", 3).astype(float))]))
        if name == "drips":  # before, they hide inside him
            _, _, hide, _ = W.drips()
            at = first[name]["v"]
            back, _ = L.nearest(W.drips()[0], at)
            order = parts[-1][0]["own"]
            parts[-1][0]["v"] = hide[back][order]
            parts[-1][0]["melt"] = (at - hide[back])[order]
    return merge(parts)


# ---------------------------------------------------------------- what he turns into
def folded(m, names, stiff, walker):
    """Where each point sits while it is still inside the man: at the same bone, the same way
    round it, just under his coat. Skull, antlers and hair wait inside his head and body."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    v, idx, w = m["v"], m["idx"], m["w"]
    legs = [B[n + s] for n in ("thigh", "shin", "foot", "toes") for s in ("_r", "_l")]
    f = walker["faces"]
    is_leg = walker["leg"][f[:, 0]] > 0
    solid = walker["kinds"][f[:, 0], 2] < 0.5
    trees = [BVHTree.FromPolygons(walker["v"].tolist(), f[k].tolist()) for k in (~is_leg & solid, is_leg)]
    in_leg = (w * np.isin(idx, legs)).sum(1) > 0.5
    a, b = TRUE[idx], TRUE_END[idx] - TRUE[idx]
    lt = np.linalg.norm(b, axis=2, keepdims=True)
    d = b / lt
    rel = v[:, None] - a
    t = np.sum(rel * d, 2, keepdims=True)
    side = rel - d * t
    ha, hb = HIKER[idx], HIKER_END[idx] - HIKER[idx]
    lh = np.linalg.norm(hb, axis=2, keepdims=True)
    along = np.clip(t / lt, -0.1, 1.05) * lh
    axis = np.einsum("nk,nki->ni", w, ha + hb / lh * along)
    guess = np.einsum("nk,nki->ni", w, ha + hb / lh * along + side * (lh / lt) * 1.2)
    ray = guess - axis
    far = np.linalg.norm(ray, axis=1)
    ray = ray / np.maximum(far, 1e-9)[:, None]
    out = np.empty_like(v)
    limit = np.clip(far * 2.2, 0.03, 0.24)
    for i in np.nonzero(stiff < 0.5)[0]:
        start = axis[i] + ray[i] * limit[i]
        hit = trees[int(in_leg[i])].ray_cast(Vector(start), Vector(-ray[i]), float(limit[i]))
        reach = limit[i] - hit[3] if hit[0] is not None else min(far[i], 0.05)
        out[i] = axis[i] + ray[i] * max(0.0, reach - 0.014)
    # The skull starts as small as his own, the antlers and teeth as next to nothing.
    middle, skull = V(0, 3.40, -0.30), EYES + V(0, 0.010, 0.070)
    head = (w * np.isin(idx, [B["head"], B["jaw"], B["lips"]])).sum(1) > 0.6
    k = head & (names != "fur")
    out[k] = skull + (v[k] - middle) * np.where(names[k] == "horn", 0.05, 0.16)[:, None]
    k = np.nonzero(stiff > 1.5)[0]
    skin = np.nonzero(names == "body")[0]
    root, _ = L.nearest(v[skin], v[k])
    out[k] = out[skin[root]] * 0.9 + axis[k] * 0.1
    # Written for the true skeleton, so shift by how far each bone travels.
    return out - np.einsum("nk,nki->ni", w, (HIKER - TRUE)[idx])


def wendigo(walker):
    parts, names = [], []
    for name, ob in W.lows("wendigo").items():
        idx, w = attribute(ob.data, "bones", 4).round().astype(int), attribute(ob.data, "weights", 4).astype(float)
        p = points(corners(ob), idx, w / w.sum(1, keepdims=True), (1.0 if name == "eyes" else 0.0, 0.0, 0.0), [("stiff", attribute(ob.data, "stiff", 1))])
        parts.append(p); names += [name] * len(p[0]["v"])
    m = merge(parts)
    m["fold"] = folded(m, np.array(names), m.pop("stiff"), walker)
    m["grain"], turn = grain_of(m["v"], m["idx"], m["w"], TRUE, TRUE_END)
    m["grain_n"] = turn(m["n"])
    return m


# ---------------------------------------------------------------- writing
def visit_order(faces, count):
    """Points in the order the triangles use them, which draws faster and packs smaller."""
    _, first = np.unique(faces.ravel(), return_index=True)
    order = faces.ravel()[np.sort(first)]
    order = np.r_[order, np.setdiff1d(np.arange(count), order)]
    back = np.empty(count, int); back[order] = np.arange(count)
    return order, back


def near_first(v, f):
    """Triangles sorted along a curve through space, so neighbours are drawn together."""
    c = v[f].mean(1)
    q = ((c - c.min(0)) / (np.ptp(c, axis=0).max() + 1e-9) * 1023).astype(np.int64)
    code = np.zeros(len(f), np.int64)
    for bit in range(10):
        for k in range(3):
            code |= ((q[:, k] >> bit) & 1) << (3 * bit + k)
    return f[np.argsort(code)]


def check_eyes(name, m, middles):
    """Stops if an eye is inside out: then you look through it into its socket."""
    at = m["kinds"][:, 0] > 0.5
    for c in middles:
        mine = at & (np.sign(m["v"][:, 0]) == np.sign(c[0]))
        f = m["faces"][mine[m["faces"]].all(1)]
        a, b, d = (m["v"][f[:, k]] for k in range(3))
        turn = np.einsum("ij,ij->i", np.cross(b - a, d - a), (a + b + d) / 3 - c)
        if not (len(f) and (np.einsum("ij,ij->i", m["n"][mine], m["v"][mine] - c) > 0).all() and (turn > 0).all()):
            raise RuntimeError(f"{name}: an eye is inside out")


def pack(meshes, path):
    """A small header in JSON, then the arrays, all inside one gzip. Each array is written
    one component after the other, as differences, low bytes before high ones; model.js
    puts it back together."""
    header = {"bones": [{"name": n, "parent": PARENT[i], "hiker": HIKER[i].round(5).tolist(), "true": TRUE[i].round(5).tolist()} for i, n in enumerate(BONES)],
              "eyes": {"hiker": EYES.round(5).tolist(), "true": (D.EYE_AT * V(0, 1, 1)).round(5).tolist()}, "meshes": {}}
    blob = b""

    def put(a, width):
        nonlocal blob
        a = np.asarray(a).reshape(-1, width)
        kind = {1: np.uint8, 2: np.uint16, 4: np.uint32}[a.dtype.itemsize]
        u = a.view(kind).T.copy()
        u[:, 1:] = u[:, 1:] - u[:, :-1]
        raw = u.ravel().view(np.uint8).reshape(-1, a.dtype.itemsize).T.tobytes()
        entry = {"at": len(blob), "count": int(a.size), "width": width, "type": str(a.dtype)}
        blob += raw
        return entry

    s16 = lambda a, scale: np.clip(np.round(a / scale * 32767), -32767, 32767).astype(np.int16)
    s8 = lambda a: np.clip(np.round(a * 127), -127, 127).astype(np.int8)
    u8 = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
    four_ = lambda a, last=0: np.hstack([a, np.broadcast_to(last, (len(a), 1)) if np.ndim(last) < 2 else last])

    def unit(a):
        n = np.linalg.norm(a, axis=1, keepdims=True)
        return np.where(n > 1e-6, a / np.maximum(n, 1e-6), V(0, 1, 0))

    for name, m in meshes.items():
        m["faces"] = near_first(m["v"], m["faces"])
        order, back = visit_order(m["faces"], len(m["v"]))
        m = {k: (back[a] if k == "faces" else a[order]) for k, a in m.items()}
        scale = float(max(np.abs(m[k]).max() for k in ("v", "fold", "grain", "melt", "blink") if k in m) * 1.001)
        ww = np.round(m["w"] * 255).astype(int)
        ww[:, 0] += 255 - ww.sum(1)
        t = m["t"] - m["n"] * np.einsum("ij,ij->i", m["t"], m["n"])[:, None]
        entry = {
            "scale": scale, "vertices": len(m["v"]), "triangles": len(m["faces"]),
            "index": put(m["faces"].astype(np.uint16 if len(m["v"]) < 65536 else np.uint32), 3),
            "position": put(four_(s16(m["v"], scale), np.int16(0)).astype(np.int16), 4), "normal": put(four_(s8(unit(m["n"])), np.int8(0)).astype(np.int8), 4),
            "tangent": put(four_(s8(unit(t)), np.where(m["s"] > 0, 127, -127)[:, None].astype(np.int8)).astype(np.int8), 4),
            "uv": put(np.round(np.clip(m["uv"], 0, 1) * 65535).astype(np.uint16), 2),
            "skinIndex": put(np.where(ww > 0, m["idx"], 0).astype(np.uint8), 4), "skinWeight": put(ww.astype(np.uint8), 4),
            "aKind": put(np.hstack([u8(m["kinds"]), np.zeros((len(m["v"]), 1), np.uint8)]), 4),
        }
        if "fold" in m:
            entry["aFold"] = put(four_(s16(m["fold"], scale), np.int16(0)).astype(np.int16), 4)
            entry["aGrain"] = put(four_(s16(m["grain"], scale), np.int16(0)).astype(np.int16), 4)
            entry["aGrainNormal"] = put(four_(s8(unit(m["grain_n"])), np.int8(0)).astype(np.int8), 4)
        if "melt" in m:
            mt = m["mt"] - m["mn"] * np.einsum("ij,ij->i", m["mt"], m["mn"])[:, None]
            entry["aMelt"] = put(four_(s16(m["melt"], scale), np.int16(0)).astype(np.int16), 4)
            entry["aBlink"] = put(four_(s16(m["blink"], scale), np.int16(0)).astype(np.int16), 4)
            entry["aMeltNormal"] = put(four_(s8(unit(m["mn"])), np.int8(0)).astype(np.int8), 4)
            entry["aMeltTangent"] = put(four_(s8(unit(mt)), np.int8(0)).astype(np.int8), 4)
        header["meshes"][name] = entry
        say(f"  {name}: {entry['vertices']} points, {entry['triangles']} triangles")
    head = json.dumps(header, separators=(",", ":")).encode()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(gzip.compress(struct.pack("<4sI", b"MIMC", len(head)) + head + blob, 9, mtime=0))
    say(f"wrote {path} ({path.stat().st_size / 1e6:.2f} MB)")


# picture, name in the game, side of the square, quality
PICTURES = [("wendigo-paint", "mimic-true-paint", 2048, 74), ("wendigo-normal", "mimic-true-normal", 2048, 74), ("wendigo-surface", "mimic-true-surface", 1024, 72),
            ("hiker-paint", "mimic-hiker-paint", 2048, 84), ("hiker-normal", "mimic-hiker-normal", 2048, 80), ("hiker-surface", "mimic-hiker-surface", 1024, 74),
            ("hiker-melt-paint", "mimic-melt-paint", 2048, 78), ("hiker-melt-normal", "mimic-melt-normal", 2048, 76), ("hiker-melt-surface", "mimic-melt-surface", 1024, 72)]


def pictures(folder):
    folder.mkdir(parents=True, exist_ok=True)
    jobs = []
    for source, name, size, quality in PICTURES:
        out = folder / f"{name}.webp"
        jobs.append((out, subprocess.Popen(["magick", f"png:{stage.WORK / f'{source}.png'}", "-filter", "Box", "-resize", f"{size}x{size}", "-quality", str(quality), "-define", "webp:method=6", "-define", "webp:use-sharp-yuv=1", f"webp:{out}"])))
    for out, job in jobs:
        job.wait()
        print(f"  {out.name}: {out.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    import person
    out = Path(sys.argv[sys.argv.index("--") + 1])
    stage.fresh()
    walker = hiker()
    big = wendigo(walker)
    check_eyes("hiker", walker, [at for _, at, _ in person.balls()])
    check_eyes("true", big, [D.EYE_AT * V(s, 1, 1) for s in (1, -1)])
    for m in (walker, big):
        for k in ("own", "leg"):
            m.pop(k, None)
    pack({"hiker": walker, "true": big}, out / "public" / "models" / "mimic.bin")
    if "--no-pictures" not in sys.argv:
        pictures(out / "public" / "textures")
