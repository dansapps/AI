"""lowpoly.py
@version 3.0.0

From a sculpt of millions of points to a body a game can move: fewer triangles,
a flat map of the skin for its textures, and which bones each point follows.
"""
import bpy
import numpy as np
from mathutils.kdtree import KDTree

import stage
from clay import blur, compact, edges_of, four, normals
from skeleton import B, NB, PARENT


def faces_of(me):
    """Triangles and quads as one array; a triangle repeats its last point."""
    size = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("loop_total", size)
    start = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("loop_start", start)
    loop = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", loop)
    assert size.max() <= 4
    k = np.minimum(np.arange(4)[None], size[:, None] - 1)
    return loop[start[:, None] + k], size


def triangles(f):
    """Quads into triangles, along the first corner."""
    if f.shape[1] == 3:
        return f
    t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
    return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def fewer(v, f, target, keep=None, carry=None):
    """Blender's Decimate, down to `target` triangles. `keep`, 0 to 1 for each point,
    marks where more of them should stay. `carry`, three numbers for each point, comes
    along to the new points."""
    ob = stage.make_mesh("fewer", v, f)
    if carry is not None:
        stage.set_attribute(ob, "carry", carry, "vector")
    mod = ob.modifiers.new("fewer", "DECIMATE")
    mod.ratio = target / len(triangles(f))
    if keep is not None:
        g = ob.vertex_groups.new(name="keep")
        q = np.round(np.clip(keep, 0, 1) * 8) / 8
        for level in np.unique(q):
            if level > 0:
                g.add(np.nonzero(q == level)[0].tolist(), float(level), "REPLACE")
        mod.vertex_group, mod.invert_vertex_group, mod.vertex_group_factor = "keep", True, 1.0
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ev.to_mesh()
    out = stage.to_game(stage.points_of(me))
    tri = triangles(faces_of(me)[0])
    if carry is not None:
        carry = np.empty(len(out) * 3, np.float32)
        me.attributes["carry"].data.foreach_get("vector", carry)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    return compact(out, tri) if carry is None else compact(out, tri, carry.reshape(-1, 3).astype(float))


def nearest(points, queries):
    tree = KDTree(len(points))
    for i, p in enumerate(points.tolist()):
        tree.insert(p, i)
    tree.balance()
    hit = [tree.find(q) for q in queries.tolist()]
    return np.array([h[1] for h in hit]), np.array([h[2] for h in hit])


def pairs(f):
    """Which two faces share each edge: (face, face, point, point)."""
    n = f.shape[1]
    e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2)
    who = np.repeat(np.arange(len(f)), n)
    e = np.sort(e, 1)
    order = np.lexsort((e[:, 1], e[:, 0]))
    e, who = e[order], who[order]
    same = (e[1:] == e[:-1]).all(1)
    return np.stack([who[:-1][same], who[1:][same], e[:-1][same, 0], e[:-1][same, 1]], 1)


def charts(v, f, group, ways, smooth=14, least=40):
    """Cuts the skin into patches that lie flat: every limb into a few long sides.
    `group` numbers the part each face belongs to, `ways` (part -> directions) says
    which sides it has. Returns a patch number for each face."""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = np.cross(b - a, c - a)
    area = np.linalg.norm(n, axis=1, keepdims=True)
    n = n / np.maximum(area, 1e-12)
    p = pairs(f)
    m = len(f)
    most = max(len(w) for w in ways.values())
    score = np.full((m, most), -9.0)
    for g, dirs in ways.items():
        at = group == g
        score[np.ix_(at, range(len(dirs)))] = n[at] @ np.array(dirs).T
    inside = p[group[p[:, 0]] == group[p[:, 1]]]
    deg = np.maximum(np.bincount(inside[:, :2].ravel(), minlength=m), 1)
    for _ in range(smooth):
        for k in range(most):
            s = np.bincount(inside[:, 0], score[inside[:, 1], k], m) + np.bincount(inside[:, 1], score[inside[:, 0], k], m)
            score[:, k] = 0.4 * score[:, k] + 0.6 * s / deg
    label = group * 16 + score.argmax(1)
    for _ in range(12):  # small islands join the neighbour they touch most
        part = np.arange(m)
        same = p[label[p[:, 0]] == label[p[:, 1]]]
        while True:
            low = np.minimum(part[same[:, 0]], part[same[:, 1]])
            new = part.copy()
            np.minimum.at(new, same[:, 0], low); np.minimum.at(new, same[:, 1], low)
            new = new[new]
            if (new == part).all():
                break
            part = new
        size = np.bincount(part, minlength=m)
        small = size[part] < least
        if not small.any():
            break
        cross = p[part[p[:, 0]] != part[p[:, 1]]]
        cross = np.vstack([cross[:, :2], cross[:, 1::-1]])
        cross = cross[small[cross[:, 0]] & (size[part[cross[:, 1]]] > size[part[cross[:, 0]]])]
        if not len(cross):
            break
        key, count = np.unique(np.stack([part[cross[:, 0]], label[cross[:, 1]]], 1), axis=0, return_counts=True)
        for q in np.unique(key[:, 0]):
            mine = key[:, 0] == q
            label[part == q] = key[mine][count[mine].argmax(), 1]
    return part


def unwrap(ob, patch=None, method="MINIMUM_STRETCH", smart=None):
    """Lays the skin flat. Returns nothing; the map is in the mesh."""
    me = ob.data
    if "map" not in me.uv_layers:
        me.uv_layers.new(name="map")
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    if patch is not None:
        f = faces_of(me)[0][:, :3]
        p = pairs(f)
        cut = p[patch[p[:, 0]] != patch[p[:, 1]]][:, 2:]
        e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get("vertices", e)
        e = np.sort(e.reshape(-1, 2), 1)
        n = np.int64(len(me.vertices))
        me.edges.foreach_set("use_seam", np.isin(e[:, 0] * n + e[:, 1], cut.min(1) * n + cut.max(1)))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    if smart:
        bpy.ops.uv.smart_project(angle_limit=np.radians(smart), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    else:
        bpy.ops.uv.unwrap(method=method, fill_holes=True, margin=0.0)
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")


def uv_of(me):
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers["map"].uv.foreach_get("vector", uv)
    return uv.reshape(-1, 2)


def even(ob, density, each=None):
    """Gives a part `density` times as many texels for its size as the others.
    `each` is one more factor for every triangle; it must be the same on one patch."""
    me = ob.data
    f = faces_of(me)[0][:, :3]
    v = stage.points_of(me)
    uv = uv_of(me).reshape(-1, 3, 2)
    flat = np.abs(np.cross(np.pad(uv[:, 1] - uv[:, 0], ((0, 0), (0, 1))), np.pad(uv[:, 2] - uv[:, 0], ((0, 0), (0, 1))))[:, 2]).sum() / 2
    real = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum() / 2
    more = 1.0 if each is None else np.asarray(each)[:, None, None]
    me.uv_layers["map"].uv.foreach_set("vector", (uv * np.sqrt(real / flat) * density * more).astype(np.float32).ravel())
    return real * density ** 2


def pack(obs, margin=0.0035):
    """Puts the flat pieces of all the parts together on one square."""
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, rotate_method="ANY", scale=True, merge_overlap=False, margin_method="FRACTION", margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")


def spread_weights(w, v, f, width, times=None):
    """Blurs bone weights along the skin, by `width` metres at each point."""
    e = edges_of(f)
    long = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
    n = len(v)
    deg = np.maximum(np.bincount(e.ravel(), minlength=n), 1)
    step = (np.bincount(e[:, 0], long, n) + np.bincount(e[:, 1], long, n)) / deg
    need = (width / np.maximum(step, 1e-4)) ** 2 * 2
    times = times or int(np.clip(np.percentile(need, 98), 1, 60))
    share = np.clip(need / times, 0, 1) * 0.5
    out = w.astype(float).copy()
    for k in np.nonzero(w.any(0))[0]:
        c = out[:, k]
        for _ in range(times):
            c = c * (1 - share) + share * (np.bincount(e[:, 0], c[e[:, 1]], n) + np.bincount(e[:, 1], c[e[:, 0]], n)) / deg
        out[:, k] = c
    return out / np.maximum(out.sum(1, keepdims=True), 1e-9)


def one_hot(bone):
    w = np.zeros((len(bone), NB))
    w[np.arange(len(bone)), bone] = 1
    return w


def full(idx, w):
    out = np.zeros((len(idx), NB))
    np.add.at(out, (np.arange(len(idx))[:, None], idx), w)
    return out
