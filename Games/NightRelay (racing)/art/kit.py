"""Modeling helpers for the Night Relay cars. Runs inside Blender.
Game axes are used everywhere: x right, y up, z toward the rear. g() converts to Blender's z-up axes."""
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

def g(x, y, z): return Vector((x, -z, y))
def ung(v): return (v.x, v.z, -v.y)
def lerp(a, b, t): return a + (b - a) * t
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def smooth(a, b, x): t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t)

def curve(keys):
    """Monotone cubic through (z, value) keys, so shapes never overshoot."""
    x = [k[0] for k in keys]; y = [k[1] for k in keys]; n = len(x)
    if n == 1: return lambda q: y[0]
    d = [(y[i + 1] - y[i]) / (x[i + 1] - x[i]) for i in range(n - 1)]
    m = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]
    def f(q):
        if q <= x[0]: return y[0]
        if q >= x[-1]: return y[-1]
        i = max(j for j in range(n - 1) if x[j] <= q); h = x[i + 1] - x[i]; t = (q - x[i]) / h; t2 = t * t; t3 = t2 * t
        return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * y[i + 1] + (t3 - t2) * h * m[i + 1]
    return f

# ---- Scene and materials ----
MATS = {}
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
def mat(name):
    if name not in MATS:
        m = bpy.data.materials.get(name) or bpy.data.materials.new(name); MATS[name] = m
    return MATS[name]
def link(o):
    if o.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(o)
    return o
def obj(name, verts, faces, material=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    o = link(bpy.data.objects.new(name, me))
    if material: me.materials.append(mat(material))
    return o
def from_bm(name, bm, material=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me))
    if material: me.materials.append(mat(material))
    return o
def outward(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free(); return o
def evaluated(o, name):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); n = link(bpy.data.objects.new(name, me)); return n
def apply(o):
    """Bake the modifier stack into the mesh."""
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); old = o.data; o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old); return o
def drop(*os):
    for o in os:
        me = o.data; bpy.data.objects.remove(o)
        if me and me.users == 0: bpy.data.meshes.remove(me)
def join(name, os):
    os = [o for o in os if o]
    if not os: return None
    with bpy.context.temp_override(active_object=os[0], selected_editable_objects=os, selected_objects=os): bpy.ops.object.join()
    os[0].name = name; return os[0]
def shade(o, angle=32):
    with bpy.context.temp_override(active_object=o, object=o, selected_editable_objects=[o], selected_objects=[o]): bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle), keep_sharp_edges=False)
    return o

# ---- Closed subdivision shell from wrap-around rings plus a top and bottom grid ----
class Shell:
    """`rings[r][p]` are half-body targets (x >= 0). p runs front center, around the side, to rear center.
    The first and last `nf` stations are the front and rear faces; the rest are the side."""
    def __init__(self, rings, nf, top, bottom, crease, fit=6):
        self.rings, self.nf = rings, nf; R, P = len(rings), len(rings[0]); M = P - 2 * nf
        verts, idx = [], {}
        def add(key, p):
            for s in (1, -1):
                k = (key, s) if abs(p[0]) > 1e-6 else (key, 0)
                if k not in idx: idx[k] = len(verts); verts.append((s * p[0] if abs(p[0]) > 1e-6 else 0.0, p[1], p[2]))
        def at(key, s): return idx.get((key, s), idx.get((key, 0)))
        for r in range(R):
            for p in range(P): add(('b', r, p), rings[r][p])
        def grid(tag, r, f):
            for k in range(1, M + 1):
                for c in range(nf - 1): add((tag, k, c), f(k, c, nf - 1, rings[r][nf - 1 + k]))
        grid('t', R - 1, top); grid('u', 0, bottom)
        def cell(tag, r, k, c):
            if k == 0: return ('b', r, c)
            if k == M + 1: return ('b', r, P - 1 - c)
            return ('b', r, nf - 1 + k) if c == nf - 1 else (tag, k, c)
        faces, creases = [], []
        for s in (1, -1):
            for r in range(R - 1):
                for p in range(P - 1): faces.append([at(('b', r, p), s), at(('b', r, p + 1), s), at(('b', r + 1, p + 1), s), at(('b', r + 1, p), s)])
            for tag, r in (('t', R - 1), ('u', 0)):
                for k in range(M + 1):
                    for c in range(nf - 1): faces.append([at(cell(tag, r, k, c), s), at(cell(tag, r, k, c + 1), s), at(cell(tag, r, k + 1, c + 1), s), at(cell(tag, r, k + 1, c), s)])
            for r in range(R):
                for p in range(P - 1):
                    w = crease(r, p, P)
                    if w > 0: creases.append((at(('b', r, p), s), at(('b', r, p + 1), s), w))
        target = [g(*v) for v in verts]
        me = bpy.data.meshes.new('cage'); me.from_pydata(target, [], faces); me.update()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.verts.ensure_lookup_table(); cl = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
        for a, b, w in creases:
            e = bm.edges.get((bm.verts[a], bm.verts[b]))
            if e: e[cl] = w
        bm.to_mesh(me); bm.free()
        self.cage = link(bpy.data.objects.new('cage', me)); mod = self.cage.modifiers.new('s', 'SUBSURF'); mod.levels = 1; mod.use_limit_surface = True; mod.boundary_smooth = 'ALL'
        # Push the cage until the limit surface passes through the authored points.
        T = np.array([tuple(v) for v in target]); C = T.copy()
        for _ in range(fit):
            e = evaluated(self.cage, 'e'); co = np.empty(len(e.data.vertices) * 3); e.data.vertices.foreach_get('co', co); lim = co.reshape(-1, 3)[:len(T)]; drop(e)
            C += (T - lim) * 0.85; self.cage.data.vertices.foreach_set('co', C.ravel()); self.cage.data.update()
        self.error = float(np.abs(T - lim).max())
    def surface(self, level, name, material):
        self.cage.modifiers['s'].levels = level; o = evaluated(self.cage, name); o.data.materials.clear(); o.data.materials.append(mat(material))
        for p in o.data.polygons: p.material_index = 0; p.use_smooth = True
        return o

# ---- 2D outlines and prisms ----
def rounded(pts, r, seg=5):
    """Round every corner of a closed outline. `r` is a number or one radius per corner."""
    n = len(pts); out = []
    for i in range(n):
        a, b, c = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % n]); rr = r[i] if isinstance(r, (list, tuple)) else r
        u, v = (a - b), (c - b); lu, lv = u.length, v.length; u /= lu; v /= lv; ang = math.acos(clamp(u.dot(v), -1, 1))
        if rr <= 0 or ang > 3.1: out.append(tuple(b)); continue
        d = min(rr / math.tan(ang / 2), lu * 0.48, lv * 0.48); p0, p1 = b + u * d, b + v * d
        for k in range(seg + 1): t = k / seg; out.append(tuple(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t))
    return out
def prism(poly, axis, a, b, material='black', name='cut'):
    """Extrude an outline along x (outline in z,y), y (x,z) or z (x,y)."""
    def P(q, d): return g(d, q[1], q[0]) if axis == 'x' else g(q[0], d, q[1]) if axis == 'y' else g(q[0], q[1], d)
    n = len(poly); v = [P(q, a) for q in poly] + [P(q, b) for q in poly]
    f = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return outward(obj(name, v, f, material))
def mirrored(poly): return [(-x, y) for x, y in reversed(poly)]
def ribbon(line, axis, a, b, w=0.004, material='gap', name='gap'):
    """A thin wall along a polyline: subtracting it leaves a real shut line."""
    L, R = [], []; n = len(line)
    for i in range(n):
        p = Vector(line[i]); d = (Vector(line[min(n - 1, i + 1)]) - Vector(line[max(0, i - 1)])).normalized(); q = Vector((-d.y, d.x)) * w / 2; L.append(tuple(p + q)); R.append(tuple(p - q))
    def P(q, e): return g(e, q[1], q[0]) if axis == 'x' else g(q[0], e, q[1]) if axis == 'y' else g(q[0], q[1], e)
    v = []; f = []
    for i in range(n): v += [P(L[i], a), P(R[i], a), P(R[i], b), P(L[i], b)]
    for i in range(n - 1):
        k = i * 4; f += [[k + j, k + (j + 1) % 4, k + 4 + (j + 1) % 4, k + 4 + j] for j in range(4)]
    f += [[0, 1, 2, 3], [4 * n - 1, 4 * n - 2, 4 * n - 3, 4 * n - 4]]
    return outward(obj(name, v, f, material))
def spline(pts, n=6):
    """Catmull-Rom through an open 2D polyline."""
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = (Vector(pts[max(0, i - 1)]), Vector(pts[i]), Vector(pts[i + 1]), Vector(pts[min(len(pts) - 1, i + 2)]))
        for k in range(n): t = k / n; out.append(tuple(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)))
    return out + [tuple(pts[-1])]

# ---- Booleans that keep the painted surface perfect ----
def boolean(o, cutters, op='DIFFERENCE'):
    if not cutters: return o
    coll = bpy.data.collections.new('cut')
    for c in cutters: coll.objects.link(c)
    bpy.context.view_layer.update()
    m = o.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.operand_type = 'COLLECTION'; m.collection = coll; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'; m.use_self = True
    apply(o); bpy.data.collections.remove(coll); return o
def split(o, names):
    """Separate faces by material name into {name: object}."""
    out = {}
    for n in names:
        i = next((k for k, m in enumerate(o.data.materials) if m and m.name == n), None)
        if i is None: continue
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != i], context='FACES')
        if not bm.faces: bm.free(); continue
        for f in bm.faces: f.material_index = 0
        out[n] = from_bm(o.name + ' ' + n, bm, n)
    return out
def normals_from(o, src):
    """Copy shading normals from the uncut surface, so cuts leave no trace in reflections."""
    for p in o.data.polygons: p.use_smooth = True
    m = o.modifiers.new('n', 'DATA_TRANSFER'); m.object = src; m.use_loop_data = True; m.data_types_loops = {'CUSTOM_NORMAL'}; m.loop_mapping = 'POLYINTERP_NEAREST'
    return apply(o)
def patch_of(src_solid, smooth_src, cutter, material, offset=0.0, name='patch'):
    """The part of a surface inside a cutter, optionally moved along its normal."""
    c = src_solid.copy(); c.data = src_solid.data.copy(); link(c); boolean(c, [cutter], 'INTERSECT')
    parts = split(c, [src_solid.data.materials[0].name]); drop(c); o = next(iter(parts.values()), None)
    if o is None: return None
    normals_from(o, smooth_src)
    if offset:
        n = np.empty(len(o.data.loops) * 3); o.data.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3); vn = np.zeros((len(o.data.vertices), 3)); vi = np.empty(len(o.data.loops), dtype=int); o.data.loops.foreach_get('vertex_index', vi); np.add.at(vn, vi, n); vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-9
        co = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', co); o.data.vertices.foreach_set('co', (co.reshape(-1, 3) + vn * offset).ravel()); o.data.update()
    o.data.materials.clear(); o.data.materials.append(mat(material)); o.name = name; return o

class Probe:
    """Ray casts against a finished surface, for placing trim exactly on the skin."""
    def __init__(self, o): self.t = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    def hit(self, a, b):
        p = g(*a); d = (g(*b) - p); h = self.t.ray_cast(p, d.normalized(), d.length); return (ung(h[0]), ung(h[1])) if h[0] else (None, None)
    def side(self, y, z): h, n = self.hit((1.6, y, z), (0, y, z)); return h[0] if h else 0.9
    def top(self, x, z): h, n = self.hit((x, 2.2, z), (x, 0, z)); return h[1] if h else 0.8
    def front(self, x, y): h, n = self.hit((x, y, -3.2), (x, y, 0)); return h[2] if h else -2.3
    def rear(self, x, y): h, n = self.hit((x, y, 3.2), (x, y, 0)); return h[2] if h else 2.3

# ---- Solids ----
def box(w, h, d, x, y, z, r=0.01, material='black', rot=(0, 0, 0), seg=2, name='box'):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(w, d, h)); r = min(r, w * 0.49, h * 0.49, d * 0.49)
    if r > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=0.5, affect='EDGES')
    M = Matrix.Translation(g(x, y, z)) @ Matrix.Rotation(-rot[1], 4, 'Z') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(-rot[2], 4, 'Y'); bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    return shade(from_bm(name, bm, material), 40)
def tube(path, r, material='alloy', seg=10, closed=False, name='tube', flat=1.0):
    """Sweep a round or flattened section along 3D game-space points."""
    P = [g(*p) for p in path]; n = len(P); v, f = [], []; up = Vector((0, 0, 1))
    for i in range(n):
        a, b = (P[i - 1], P[(i + 1) % n]) if closed else (P[max(0, i - 1)], P[min(n - 1, i + 1)]); t = (b - a).normalized(); s = t.cross(up); s = s.normalized() if s.length > 1e-4 else Vector((1, 0, 0)); u = s.cross(t); rr = r(i / max(1, n - 1)) if callable(r) else r
        for k in range(seg): q = k / seg * math.tau; v.append(P[i] + s * math.cos(q) * rr + u * math.sin(q) * rr * flat)
    m = n if closed else n - 1
    for i in range(m):
        for k in range(seg): a = i * seg + k; b = i * seg + (k + 1) % seg; c = ((i + 1) % n) * seg; f.append([a, b, c + (k + 1) % seg, c + k])
    if not closed: f += [list(range(seg)), list(range(n * seg - 1, (n - 1) * seg - 1, -1))]
    return shade(outward(obj(name, v, f, material)), 50)
def lathe(profile, material, seg=48, axis='x', at=(0, 0, 0), name='lathe', closed=False):
    """Revolve (radius, offset) points around an axis through `at`."""
    v, f = [], []; n = len(profile)
    for k in range(seg):
        a = k / seg * math.tau; c, s = math.cos(a), math.sin(a)
        for r, o in profile: p = (o, r * c, r * s) if axis == 'x' else (r * c, r * s, o) if axis == 'z' else (r * c, o, r * s); v.append(g(p[0] + at[0], p[1] + at[1], p[2] + at[2]))
    for k in range(seg):
        for i in range(n if closed else n - 1): a = k * n; b = ((k + 1) % seg) * n; j = (i + 1) % n; f.append([a + i, a + j, b + j, b + i])
    o = obj(name, v, f, material); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return shade(o, 35)
