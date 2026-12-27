"""Builds one car: closed surfaces, real cuts, trim, lamps, cabin and wheels."""
from kit import *
import forms

WZ, WY, WT = 1.375, 0.345, 0.825
CABIN = {}   # objects that disappear when the driver sits inside

def grow(poly, d):
    n = len(poly); a = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)); s = 1 if a > 0 else -1; out = []
    for i in range(n):
        p, q, r = Vector(poly[i - 1]), Vector(poly[i]), Vector(poly[(i + 1) % n]); t = ((q - p).normalized() + (r - q).normalized()); t = t.normalized() if t.length > 1e-6 else (r - q).normalized(); out.append((q.x + t.y * s * d, q.y - t.x * s * d))
    return out
def sym(half): return half + [(-x, y) for x, y in reversed(half) if abs(x) > 1e-6]
def ring_solid(outer, inner, axis, a, b, material='black'):
    """Prism with a hole, for window seals and bezels. Outlines need equal point counts."""
    n = len(outer)
    def P(q, d): return g(d, q[1], q[0]) if axis == 'x' else g(q[0], d, q[1]) if axis == 'y' else g(q[0], q[1], d)
    v = [P(q, d) for d in (a, b) for l in (outer, inner) for q in l]; f = []
    for i in range(n):
        j = (i + 1) % n; oa, ia, ob, ib = 0, n, 2 * n, 3 * n
        f += [[oa + i, oa + j, ia + j, ia + i], [ob + j, ob + i, ib + i, ib + j], [oa + j, oa + i, ob + i, ob + j], [ia + i, ia + j, ib + j, ib + i]]
    return outward(obj('ring', v, f, material))
def shrink(o, d, floor):
    c = o.copy(); c.data = o.data.copy(); link(c); me = c.data; n = np.empty(len(me.vertices) * 3); me.vertex_normals.foreach_get('vector', n); co = np.empty_like(n); me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3) - n.reshape(-1, 3) * d; co[co[:, 2] < floor, 2] -= .3; me.vertices.foreach_set('co', co.ravel()); me.update(); return c
def solidify(o, t, material=None):
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = t; m.offset = 0; m.use_rim = True; apply(o); return shade(o, 40)

def thin(o, ratio):
    """Fewer triangles where the surface is calm. Shading still comes from the dense surface."""
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_symmetry = True; m.symmetry_axis = 'X'; return apply(o)

class Car:
    def __init__(s, spec):
        s.k = spec; s.cuts = []; s.parts = []; s.cabin = []; s.blades = []
        b, h = forms.body_shell(spec), forms.house_shell(spec); s.fit = (b.error, h.error)
        s.B, s.BN, s.H, s.HN = thin(b.surface(3, 'body', 'paint'), .52), b.surface(4, 'body ref', 'paint'), h.surface(2, 'house', 'paint'), h.surface(4, 'house ref', 'paint'); drop(b.cage, h.cage)
        s.p, s.q = Probe(s.BN), Probe(s.HN); s.fz, s.rz = min(ung(v.co)[2] for v in s.B.data.vertices), max(ung(v.co)[2] for v in s.B.data.vertices)
    def cut(s, *c): s.cuts += c
    def add(s, *o): s.parts += [x for x in o if x]
    def inside(s, *o): s.cabin += [x for x in o if x]
    def pocket(s, poly, back, front=None, material='black', both=True):
        """Cut a recess into the nose (z < 0) or tail along z."""
        end = -2.8 if back < 0 else 2.8
        for q in ([poly, mirrored(poly)] if both else [poly]): s.cut(prism(q, 'z', back, end, material))
    def skin(s, poly, material, offset, both=True, axis='z', rear=False):
        out = []
        for q in ([poly, mirrored(poly)] if both else [poly]):
            c = prism(q, 'z', *((1.2, 2.8) if rear else (-2.8, -1.2))); out.append(patch_of(s.B, s.BN, c, material, offset)); drop(c)
        return [o for o in out if o]
    def on_nose(s, x, y, d=0): return (x, y, s.p.front(x, y) + d)
    def on_tail(s, x, y, d=0): return (x, y, s.p.rear(x, y) - d)

    # ---- Body ----
    def base(s):
        k = s.k; R = k['arch']
        for sx in (-1, 1):
            for wz in (-WZ, WZ):
                s.cut(prism([(wz + math.cos(a) * R, WY + math.sin(a) * R) for a in [i / 44 * math.tau for i in range(44)]], 'x', sx * .50, sx * 1.25, 'liner'))
                # Rolled lip where the panel turns into the arch.
                pts = []
                for i in range(41):
                    a = lerp(-.42, math.pi + .42, i / 40); y, z = WY + math.sin(a) * (R + .002), wz + math.cos(a) * (R + .002); x = s.p.side(y, z)
                    # Stop where the bumper turns away from the wheel, so the lip never hangs in the air.
                    if y > .20 and x > .80 and (not pts or abs(abs(pts[-1][0]) - x) < .03): pts.append((sx * (x - .005), y, z))
                s.add(tube(pts, lambda t: .0085 * min(1, .25 + 9 * min(t, 1 - t)), k.get('lip', 'paint'), 8))
        d = k['door']; line = spline(d['front'], 5) + [(d['front'][-1][0] + .03, d['sill'])] + [(d['rear'][0][0] - .03, d['sill'])] + spline(d['rear'], 5)
        for sx in (-1, 1): s.cut(ribbon(line, 'x', sx * .70, sx * 1.1))
        for l in k.get('lines_side', [[(-1.75, .54), (-1.88, .565), (-2.06, .585)], [(1.755, .50), (1.9, .515), (2.12, .53)]]):
            for sx in (-1, 1): s.cut(ribbon(spline(l), 'x', sx * .45, sx * 1.1))
        hood = k.get('hood', [(.655, -.60), (.70, -.95), (.70, -1.4), (.655, -1.75), (.56, -1.95), (.32, -2.06), (0, -2.085)]); hs = spline(hood, 6); s.cut(ribbon(hs + [(-x, z) for x, z in hs[::-1][1:]], 'y', .45, 1.12))
        t = k.get('trunk')
        if t: ts = spline(t['top'], 5); s.cut(ribbon(ts, 'y', .70, 1.2), ribbon([(-x, z) for x, z in ts], 'y', .70, 1.2)); fs = spline(t['face'], 5); s.cut(ribbon(fs + [(-x, y) for x, y in fs[::-1][1:]], 'z', 1.95, 2.7))
        fz, fy = k.get('fuel', (1.30, .79)); c = [(fz + math.cos(a) * .062, fy + math.sin(a) * .062) for a in [i / 28 * math.tau for i in range(29)]]; s.cut(ribbon(c, 'x', -.70, -1.1, .0035))
        # The cabin opening follows the greenhouse base, a little inside it.
        h = k['house']; base = [(p[0], p[2]) for p in h['base_front'] + h['base_side'] + h['base_rear'][::-1]]; cx = .35; s.cut(prism(grow(sym([(x, z) for x, z in base]), -.055), 'y', .30, 1.4, 'cabin'))
        # Underside: flat floor and side blades.
        s.add(box(1.30, .03, 2.95, 0, .140, -.35, .008, 'carbon'))
        for sx in (-1, 1): s.add(tube([(sx * (s.p.side(.20, z) + .006), .158 + .012 * smooth(.2, .9, z), z) for z in np.linspace(-.93, .93, 22)], lambda t: .030 * min(1, .35 + 5 * min(t, 1 - t)), k.get('sill', 'carbon'), 10, flat=.55))
    def splitter(s, out=.045, y=.128, wide=.80, lip='carbon'):
        xs = np.linspace(-wide, wide, 33); f = [(x, s.p.front(abs(x) * .93, .21) - out * (1 - .5 * abs(x / wide) ** 6)) for x in xs]; b = [(x, z + .30) for x, z in f][::-1]; s.add(shade(prism(f + b, 'y', y - .011, y + .008, lip), 30))
        for sx in (-1, 1): s.add(box(.012, .075, .16, sx * (wide - .004), y + .036, f[-1][1] + .10, .004, lip, rot=(0, sx * .25, 0)))
    def grille(s, poly, back, style='slats', n=5, depth=.045, both=False, hood_=True):
        s.pocket(poly, back, both=both, material='black'); x0, x1 = min(p[0] for p in poly), max(p[0] for p in poly); y0, y1 = min(p[1] for p in poly), max(p[1] for p in poly)
        def span(y):
            xs = []; m = len(poly)
            for i in range(m):
                a, b = poly[i], poly[(i + 1) % m]
                if (a[1] - y) * (b[1] - y) < 0: xs.append(lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])))
            return (min(xs), max(xs)) if len(xs) > 1 else None
        for q in ((1, -1) if both else (1,)):
            cols, rows = 14, 6; v = [g(*(lambda X, Y: (q * X, Y, s.p.front(X, Y) + depth + .035))(lerp(x0 - .01, x1 + .01, c / cols), lerp(y0 - .01, y1 + .01, r / rows))) for r in range(rows + 1) for c in range(cols + 1)]
            s.add(shade(obj('mesh', v, [[r * (cols + 1) + c, r * (cols + 1) + c + 1, (r + 1) * (cols + 1) + c + 1, (r + 1) * (cols + 1) + c] for r in range(rows) for c in range(cols)], 'mesh'), 30))
            if style == 'slats':
                for i in range(n):
                    y = lerp(y0, y1, (i + .5) / n); sp = span(y)
                    if sp: s.add(tube([(q * x, y, s.p.front(x, y) + depth) for x in np.linspace(sp[0] + .004, sp[1] - .004, 15)], .0075, 'black', 6, flat=1.6))
            if style == 'vanes':
                for i in range(n):
                    x = lerp(x0, x1, (i + .5) / n); ys = [lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])) for a, b in zip(poly, poly[1:] + poly[:1]) if (a[0] - x) * (b[0] - x) < 0]
                    if len(ys) > 1: ya, yb = min(ys), max(ys); s.add(box(.010, max(.01, yb - ya - .004), .05, q * x, (ya + yb) / 2, s.p.front(x, (ya + yb) / 2) + depth, .003, 'alloy', seg=1))
        for q in ([poly, mirrored(poly)] if both else [poly]):
            if hood_: c = ring_solid(q, grow(q, -.007), 'z', -2.8, -1.2); s.add(patch_of(s.B, s.BN, c, 'trim', .0)); drop(c)
    def lamp(s, poly, back, rear=False, lens='lens', liner='lampback', inset=.05):
        s.pocket(poly, back); s.add(*s.skin(grow(poly, .001), lens, -.0015, rear=rear)); s.add(*s.skin(grow(poly, -.001), liner, -inset, rear=rear))
    def strip(s, pts, r, material, depth, rear=False, both=True, flat=1.0):
        for q in ((1, -1) if both else (1,)): s.add(tube([(q * x, y, (s.p.rear(x, y) - depth) if rear else (s.p.front(x, y) + depth)) for x, y in pts], r, material, 8, flat=flat))
    def projector(s, x, y, r, depth):
        for q in (1, -1):
            z = s.p.front(x, y) + depth; s.add(lathe([(r * 1.22, -.012), (r * 1.18, .0), (r * 1.0, .012), (r * .98, .04)], 'alloy', 24, 'z', (q * x, y, z)), lathe([(0, -.006), (r * .5, -.004), (r * .82, .002), (r * .96, .014)], 'head', 20, 'z', (q * x, y, z)))
    def plate(s, y=.57, w=.27, h=.075, back=None):
        z = s.p.rear(0, y) - (back or .05); p = rounded([(-w - .02, y - h - .008), (w + .02, y - h - .008), (w + .002, y + h + .012), (-w - .002, y + h + .012)], .018); s.cut(prism(p, 'z', z, 2.8, 'black'))
        v = [g(-w + .01, y - .056, z + .006), g(w - .01, y - .056, z + .006), g(w - .01, y + .056, z + .006), g(-w + .01, y + .056, z + .006)]; o = obj('plate', v, [[0, 1, 2, 3]], 'plate'); uv = o.data.uv_layers.new(name='UVMap'); 
        for i, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = c
        s.add(o); s.add(tube([(-.1, y + h + .002, z + .02), (.1, y + h + .002, z + .02)], .005, 'platelight', 6))
    def diffuser(s, poly, start, fins=5):
        """A ramp that climbs from the flat floor to the tail, split by upright fins."""
        y1 = max(p[1] for p in poly); w = max(p[0] for p in poly); z0 = start - .62; r = s.p.rear(0, y1 + .02); up = lambda z: lerp(.150, y1, smooth(z0 - .25, r, z) ** 1.15)
        zs = list(np.linspace(z0, r + .12, 14)); s.cut(prism([(z, up(z)) for z in zs] + [(r + .12, .02), (z0, .02)], 'x', -w, w, 'carbon'))
        for i in range(fins):
            x = lerp(-w * .56, w * .56, i / (fins - 1)); e = s.p.rear(x, y1 + .02); top = [(z, up(z) + .012) for z in np.linspace(z0 + .10, e - .02, 9)]
            s.add(prism(top + [(e - .09, lerp(.15, y1, .30)), (z0 + .16, .135)], 'x', x - .0055, x + .0055, 'carbon'))
    def exhaust(s, x, y, r=.048, style='round'):
        for q in (1, -1):
            z = s.p.rear(x, y + .03) + .012; s.add(lathe([(r * .86, -.16), (r * .86, -.004), (r * .92, .004), (r, .002), (r * 1.02, -.012), (r, -.16)], 'alloy', 28, 'z', (q * x, y, z)), lathe([(0, -.10), (r * .85, -.10)], 'black', 20, 'z', (q * x, y, z)))
    def vent(s, poly, depth=.09, fins=3, axis='x', angle=.0):
        """Side outlet with inclined blades."""
        zc = sum(p[0] for p in poly) / len(poly); yc = sum(p[1] for p in poly) / len(poly); x = s.p.side(yc, zc)
        for sx in (-1, 1):
            s.cut(prism(poly, 'x', sx * (x - depth), sx * 1.2, 'black'))
            for i in range(fins): t = (i + .5) / fins; y0, y1 = min(p[1] for p in poly), max(p[1] for p in poly); z = lerp(min(p[0] for p in poly), max(p[0] for p in poly), t); s.add(box(.006, (y1 - y0) * .92, .05, sx * (x - .035), yc, zc + (t - .5) * .09, .002, 'black', rot=(0, sx * .6, 0)))
    def louvre(s, poly, n=4, drop_=.10):
        xs = [p[0] for p in poly]; zs = [p[1] for p in poly]; xc, zc = sum(xs) / len(xs), sum(zs) / len(zs); y = s.p.top(xc, zc)
        for q in (1, -1):
            s.cut(prism([(q * a, b) for a, b in poly], 'y', y - drop_, 1.4, 'black'))
            for i in range(n): z = lerp(min(zs), max(zs), (i + .5) / n); s.add(box((max(xs) - min(xs)) * .9, .005, .05, q * xc, s.p.top(xc, z) - .030, z, .002, 'black', rot=(-.32, 0, 0)))

    # ---- Cabin ----
    def house(s):
        k = s.k; shell = s.H.copy(); shell.data = s.H.data.copy(); link(shell); inner = shrink(s.H, .026, k['house']['base_front'][0][1] + .035); inner.data.materials.clear(); inner.data.materials.append(mat('headliner'))
        dlo = rounded(k['dlo'], k.get('dlo_r', .04), 6); wind = rounded(sym(k['wind']), .035, 5); back = rounded(sym(k['back']), .035, 5); zs, zb = k.get('wind_to', .5), k.get('back_from', .9)
        W = [(dlo, 'x', (.12, 1.3)), (dlo, 'x', (-.12, -1.3)), (wind, 'z', (-1.6, zs)), (back, 'z', (zb, 2.9))]
        tools = [inner] + [prism(grow(p, .014), a, *r, 'trim') for p, a, r in W]; boolean(shell, tools); drop(*tools)
        parts = split(shell, ['paint', 'headliner', 'trim']); drop(shell); normals_from(parts['paint'], s.HN); s.inside(parts['paint'], shade(parts['headliner'], 40) if 'headliner' in parts else None, shade(parts['trim'], 40) if 'trim' in parts else None)
        for p, a, r in W:
            c = prism(p, a, *r); s.inside(patch_of(s.H, s.HN, c, 'glass', -.003)); drop(c); c = ring_solid(grow(p, .0145), grow(p, -.004), a, *r); s.inside(patch_of(s.H, s.HN, c, 'trim', -.0012)); drop(c)
        for sx, z in [(q, w) for q in (-1, 1) for w in [k['bpillar']] + ([k['extra_pillar']] if 'extra_pillar' in k else [])]:
            c = prism([(z - .028, .7), (z + .05, .7), (z + .03, 1.5), (z - .035, 1.5)], 'x', sx * .12, sx * 1.3); c2 = patch_of(s.H, s.HN, c, 'trim', -.014); drop(c); s.inside(c2)
        # Belt seal between glass and body.
        h = k['house']; pts = [(p[0], p[2]) for p in h['base_front'] + h['base_side'] + h['base_rear'][::-1]]; pts = spline(pts, 4); full = pts + [(-x, z) for x, z in pts[::-1][1:-1]]
        ring = []
        for x, z in full:
            d = Vector((x, z - .45)); d = d.normalized() * .004; ring.append((x + d.x, s.p.top(clamp(abs(x) + .004, 0, .80), z) + .006, z + d.y))
        s.inside(tube(ring, .0105, k.get('seal', 'trim'), 6, closed=True))
        # Mirrors on slim arms.
        mz, my = k['dlo'][0][0] + .10, k['dlo'][0][1] + .02
        for sx in (-1, 1):
            x = s.q.side(my, mz); s.inside(tube([(sx * (x - .02), my - .01, mz + .01), (sx * (x + .09), my + .022, mz - .005), (sx * (x + .14), my + .05, mz - .01)], .011, 'black', 8, flat=.6))
            m = box(.215, .118, .105, sx * (x + .215), my + .068, mz - .012, .042, 'paint', rot=(0, sx * .16, 0), seg=5); s.inside(m); s.inside(box(.185, .088, .012, sx * (x + .222), my + .068, mz + .041, .005, 'mirror', rot=(0, sx * .16, 0)))
        for sx in (-1, 1): z = lerp(k['door']['front'][1][0], k['door']['rear'][2][0], .80); y = k.get('handle', .745); s.add(tube([(sx * (s.p.side(y, zz) + .0015), y, zz) for zz in np.linspace(z - .085, z + .085, 8)], .009, k.get('handle_mat', 'paint'), 8, flat=.5))
    def interior(s):
        k = s.k; dz = k.get('seat_z', 0)
        def seat(x):
            c = []; c.append(box(.46, .13, .50, x, .42, .22 + dz, .05, 'seat', rot=(-.12, 0, 0), seg=3)); c.append(box(.46, .60, .13, x, .72, .57 + dz, .05, 'seat', rot=(.30, 0, 0), seg=3)); c.append(box(.24, .15, .08, x, 1.045, .665 + dz, .035, 'seat', rot=(.22, 0, 0), seg=3))
            for q in (-1, 1): c.append(box(.07, .44, .17, x + q * .205, .70, .53 + dz, .03, 'seat', rot=(.30, 0, 0), seg=3))
            return c
        s.inside(*seat(-.34), *seat(.34)); s.inside(box(1.32, .20, .42, 0, .76, -.36 + dz * .5, .06, 'cabin', seg=3), box(.20, .22, 1.05, 0, .46, .15 + dz, .04, 'cabin'), box(1.16, .02, .75, 0, .845, 1.18, .008, 'cabin'))
        s.inside(lathe([(.172 + math.cos(a) * .015, math.sin(a) * .015) for a in [i / 8 * math.tau for i in range(8)]], 'black', 32, 'z', (-.34, .835, -.10 + dz * .6), closed=True), box(.30, .035, .012, -.34, .835, -.10 + dz * .6, .004, 'black'))
        # Driver: suit, arms and helmet with a dark visor.
        x = -.34; z = .43 + dz; s.inside(box(.40, .46, .24, x, .74, z + .02, .09, 'suit', rot=(.26, 0, 0), seg=4), tube([(x, .92, z + .06), (x, 1.0, z + .065)], .055, 'suit', 10))
        for q in (-1, 1): s.inside(tube([(x + q * .19, .90, z + .03), (x + q * .235, .74, z - .16), (x + q * .165, .80, z - .47)], lambda t: lerp(.058, .038, t), 'suit', 10))
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=1); bmesh.ops.transform(bm, matrix=Matrix.Translation(g(x, 1.065, z + .055)) @ Matrix.Diagonal((.118, .145, .128, 1)), verts=bm.verts); he = from_bm('helmet', bm, 'helmet'); s.inside(shade(he, 60))
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=1); bmesh.ops.transform(bm, matrix=Matrix.Translation(g(x, 1.068, z + .049)) @ Matrix.Diagonal((.1185, .1455, .118, 1)), verts=bm.verts); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not (v.co.y > -(z + .055) + .03 and abs(v.co.z - 1.075) < .048)], context='VERTS'); s.inside(shade(from_bm('visor', bm, 'visor'), 60))
    def blade_pair(s, z0=2.03, z1=2.19, x0=.07, x1=.56):
        for sx in (-1, 1):
            p = rounded([(sx * x0, z0), (sx * x1, z0 + .01), (sx * (x1 - .015), z1), (sx * x0, z1)], .015, 3); ty = s.p.top((x0 + x1) / 2, (z0 + z1) / 2); c = prism(p, 'y', ty - .16, ty + .14); o = patch_of(s.B, s.BN, c, 'carbon', .003); drop(c)
            if o: solidify(o, .006); s.blades.append((o, (sx * (x0 + x1) / 2, s.p.top((x0 + x1) / 2, z1) + .004, z1)))

    # ---- Finish ----
    def finish(s):
        names = ['paint', 'gap', 'liner', 'black', 'cabin', 'carbon', 'trim']; boolean(s.B, s.cuts); drop(*s.cuts); parts = split(s.B, names); normals_from(parts['paint'], s.BN)
        for n, o in parts.items():
            if n != 'paint': shade(o, 35)
        s.parts += list(parts.values()); drop(s.B, s.H, s.BN, s.HN); return s

def wheel(style='turbine', q=.75):
    """Right-hand wheel around x at the origin, outer face toward +x. Returns {name: object}."""
    R = WY; seg = int(64 * q); tire = [(.232, -.112), (.245, -.122), (.262, -.128), (.285, -.134), (.306, -.1335), (.318, -.131), (.327, -.124), (.3375, -.112), (.3435, -.100), (R, -.088)]
    for a in (-.062, -.021, .021, .062): tire += [(R, a - .006), (R - .008, a - .004), (R - .008, a + .004), (R, a + .006)]
    tire += [(r, -o) for r, o in tire[:10][::-1]]; t = lathe(tire, 'rubber', seg)
    rim = [lathe([(.205, -.105), (.232, -.110), (.240, -.118), (.244, -.116), (.243, -.100), (.224, -.080), (.216, -.02), (.216, .05), (.226, .090), (.236, .104), (.2445, .110), (.2455, .120), (.240, .124), (.231, .119), (.222, .106), (.214, .080), (.205, .040)], 'rim', seg)]
    def spoke(pts, w0, w1, twist=0.0, t=.020, material='rim'):
        """pts: (radius, axial offset). Tapered bar with a raised spine."""
        n = len(pts); v, f = [], []
        for i, (r, o) in enumerate(pts):
            u = i / (n - 1); w = lerp(w0, w1, u) * (1 + .5 * (2 * u - 1) ** 4 * .6); a = twist * u
            for dy, dx in ((-w, -t), (-w, 0), (-w * .55, .006), (w * .55, .006), (w, 0), (w, -t)): c, sn = math.cos(a), math.sin(a); y, z = r, dy; v.append(g(o + dx, y * c - z * sn, y * sn + z * c))
        for i in range(n - 1): f += [[i * 6 + j, i * 6 + (j + 1) % 6, (i + 1) * 6 + (j + 1) % 6, (i + 1) * 6 + j] for j in range(6)]
        f += [list(range(6)), list(range(n * 6 - 1, n * 6 - 7, -1))]; return shade(outward(obj('spoke', v, f, material)), 38)
    def around(make, n, off=0):
        for i in range(n): o = make(); o.data.transform(Matrix.Rotation(-(i / n * math.tau + off), 4, 'X')); rim.append(o)
    arc = lambda d0, d1, n=6, bow=.018: [(lerp(.045, .222, i / n), lerp(d0, d1, i / n) - math.sin(math.pi * i / n) * bow) for i in range(n + 1)]
    if style == 'turbine': around(lambda: spoke(arc(.074, .100), .017, .0125, .34), 11)
    elif style == 'five': around(lambda: spoke(arc(.066, .104, bow=.028), .012, .0105, .13), 5, .10); around(lambda: spoke(arc(.066, .104, bow=.028), .012, .0105, -.13), 5, -.10)
    elif style == 'mesh': around(lambda: spoke(arc(.080, .098), .009, .007, .40), 12); around(lambda: spoke(arc(.080, .098), .009, .007, -.40), 12)
    elif style == 'blade': around(lambda: spoke(arc(.070, .108, bow=.030), .034, .030, 0), 6)
    elif style == 'wire': around(lambda: spoke(arc(.090, .092, bow=.004), .0125, .017, 0), 14)
    rim += [lathe([(.0, .092), (.018, .092), (.024, .088), (.026, .078), (.050, .076), (.060, .066), (.062, .02)], 'rim', 32), lathe([(0, .0945), (.015, .0945), (.017, .092)], 'hubcap', 24)]
    for i in range(5): a = i / 5 * math.tau; rim.append(lathe([(0, .086), (.006, .086), (.0065, .074)], 'iron', 6, 'x', (0, math.cos(a) * .040, math.sin(a) * .040)))
    disc = [lathe([(.075, -.004), (.090, -.004), (.092, -.015), (.186, -.015), (.187, -.006), (.187, .006), (.186, .015), (.092, .015), (.090, .030), (.075, .030)], 'iron', seg)]
    for i in range(24): a = i / 24 * math.tau; r = lerp(.110, .170, (i % 3) / 2); disc.append(lathe([(0, .0153), (.0048, .0153)], 'black', 8, 'x', (0, math.cos(a) * r, math.sin(a) * r)))
    prof = [(lerp(-.62, .62, i / 9)) for i in range(10)]; v, f = [], []
    for a in prof:
        c, sn = math.cos(a), math.sin(a)
        for r, o in ((.112, -.040), (.112, .040), (.150, .046), (.196, .040), (.199, .026), (.199, -.026), (.196, -.040)): v.append(g(o, r * sn, -r * c))
    m = 7
    for i in range(9): f += [[i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j] for j in range(m)]
    f += [list(range(m)), list(range(10 * m - 1, 9 * m - 1, -1))]; cal = shade(outward(obj('caliper', v, f, 'caliper')), 40)
    return dict(tire=t, rim=join('rim', rim), disc=join('disc', disc), caliper=cal)
