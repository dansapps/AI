"""Shared tools for the models: solid shapes, paint with wear, and baking it all into one texture set.
x right, y forward, z up, metres. blender -b -P tools/art/<model>.py -- [preview.png]"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
OUT = os.environ.get('ART_OUT', 'public/ops')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
try:
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type != 'CPU'
    scene.cycles.device = 'GPU'
except Exception as e:
    print('no gpu', e)
MATS = {}
SEED = [0.0]

def material(name, colors, rough=0.6, metal=0.0, wear=0.5, dirt=0.5, panel=0.0, scale=1.0, bare=(0.33, 0.33, 0.34), panel_size=(1.1, 0.62), hard=0.02):
    """colors: one, or several that a camouflage pattern mixes"""
    m = bpy.data.materials.new(name); MATS[name] = m
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    def N(t, **k):
        a = n.new('ShaderNode' + t)
        for key, v in k.items():
            if key.startswith('_'): setattr(a, key[1:], v)
            else: a.inputs[key.replace('__', ' ')].default_value = v
        return a
    def math_(op, a, b=0.0, c=None, clamp=False):
        x = n.new('ShaderNodeMath'); x.operation = op; x.use_clamp = clamp
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if hasattr(v, 'links'): l.new(v, x.inputs[i])
            else: x.inputs[i].default_value = v
        return x.outputs[0]
    def mix(f, a, b, mode='MIX'):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, 'links'): l.new(v, x.inputs[i])
            else: x.inputs[i].default_value = v if i == 0 else (*v[:3], 1)
        return x.outputs[2]
    def step(v, a, b):
        x = n.new('ShaderNodeMapRange'); x.interpolation_type = 'SMOOTHSTEP'
        l.new(v, x.inputs[0]); x.inputs[1].default_value = a; x.inputs[2].default_value = b
        return x.outputs[0]
    pos = N('NewGeometry')
    co = N('TexCoord').outputs['Object']
    def noise(s, detail=4, stretch=None, off=0):
        v = co
        mp = n.new('ShaderNodeMapping'); l.new(co, mp.inputs[0]); mp.inputs[1].default_value = (off, off * 1.7, off * 0.6)
        if stretch: mp.inputs[3].default_value = stretch
        t = N('TexNoise', Scale=s, Detail=detail); l.new(mp.outputs[0], t.inputs[0])
        return t.outputs[0]
    col = (*colors[0], 1)
    c = n.new('ShaderNodeRGB'); c.outputs[0].default_value = col; c = c.outputs[0]
    for i, k in enumerate(colors[1:]):
        c = mix(step(noise(0.55 * scale, 2.5, None, 7 * i + 3 + SEED[0]), 0.5, 0.525), c, k)
    c = mix(math_('MULTIPLY', noise(2.3, 5, None, 31), 0.5), c, tuple(x * 0.62 for x in colors[0]), 'MIX')
    # where two faces meet, paint is rubbed off
    bev = N('Bevel', Radius=hard); bev.samples = 6
    dot = n.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
    l.new(bev.outputs[0], dot.inputs[0]); l.new(pos.outputs['True Normal'], dot.inputs[1])
    edge = step(math_('SUBTRACT', 1.0, dot.outputs['Value']), 0.012, 0.07)
    chip = step(noise(9.0, 8, None, 5), 0.62 - 0.22 * wear, 0.72 - 0.2 * wear)
    scratch = step(noise(26.0, 3, (1, 0.12, 1), 9), 0.76 - 0.06 * wear, 0.8)
    worn = math_('MAXIMUM', math_('MULTIPLY', edge, chip), math_('MULTIPLY', scratch, 0.35 * wear)) if wear else math_('MULTIPLY', edge, 0.0)
    # plates: dark seams, seen from the side and from above
    height = None
    if panel:
        sep = N('SeparateXYZ'); l.new(co, sep.inputs[0])
        nsep = N('SeparateXYZ'); l.new(pos.outputs['True Normal'], nsep.inputs[0])
        def bricks(a, b, w, h):
            v = N('CombineXYZ'); l.new(sep.outputs[a], v.inputs[0]); l.new(sep.outputs[b], v.inputs[1])
            t = n.new('ShaderNodeTexBrick'); l.new(v.outputs[0], t.inputs[0])
            t.inputs['Scale'].default_value = 1; t.inputs['Mortar Size'].default_value = 0.0065 * panel; t.inputs['Mortar Smooth'].default_value = 0.35
            t.inputs['Brick Width'].default_value = w; t.inputs['Row Height'].default_value = h; t.offset = 0.37; t.squash = 1.6; t.squash_frequency = 3
            return t.outputs['Fac'], t.outputs['Color']
        w, h = panel_size
        side, tone1 = bricks(1, 2, w, h); top, tone2 = bricks(1, 0, w, h * 0.9)
        flat = step(math_('ABSOLUTE', nsep.outputs[2]), 0.62, 0.78)
        seam = math_('ADD', math_('MULTIPLY', side, math_('SUBTRACT', 1.0, flat)), math_('MULTIPLY', top, flat))
        # rivets run along the seams
        def dots(a, b):
            v = N('CombineXYZ'); l.new(sep.outputs[a], v.inputs[0]); l.new(sep.outputs[b], v.inputs[1])
            t = N('TexVoronoi', Scale=15.0, Randomness=0.0); t.voronoi_dimensions = '2D'; l.new(v.outputs[0], t.inputs[0])
            return step(t.outputs['Distance'], 0.17, 0.11)
        def near(a, b, w, h):
            v = N('CombineXYZ'); l.new(sep.outputs[a], v.inputs[0]); l.new(sep.outputs[b], v.inputs[1])
            t = n.new('ShaderNodeTexBrick'); l.new(v.outputs[0], t.inputs[0])
            t.inputs['Scale'].default_value = 1; t.inputs['Mortar Size'].default_value = 0.042; t.inputs['Mortar Smooth'].default_value = 0.0
            t.inputs['Brick Width'].default_value = w; t.inputs['Row Height'].default_value = h; t.offset = 0.37; t.squash = 1.6; t.squash_frequency = 3
            return t.outputs['Fac']
        rivet = math_('MULTIPLY', dots(1, 2), math_('MULTIPLY', near(1, 2, w, h), math_('SUBTRACT', 1.0, flat)))
        c = mix(math_('MULTIPLY', seam, 0.72), c, tuple(x * 0.16 for x in colors[0]))
        c = mix(math_('MULTIPLY', rivet, 0.4), c, tuple(x * 0.4 for x in colors[0]))
        height = math_('ADD', math_('MULTIPLY', seam, -1.0), math_('MULTIPLY', rivet, 0.35))
    ao = N('AmbientOcclusion', Distance=0.55); ao.samples = 12
    grime = math_('MULTIPLY', step(math_('SUBTRACT', 1.0, ao.outputs['AO']), 0.05, 0.75), dirt)
    run = math_('MULTIPLY', step(noise(5.0, 5, (1, 1, 0.09), 13), 0.5, 0.75), 0.45 * dirt)
    c = mix(math_('MAXIMUM', grime, run), c, (0.028, 0.024, 0.019))
    c = mix(worn, c, bare)
    r = math_('ADD', rough, math_('MULTIPLY', math_('SUBTRACT', noise(6.0, 6, None, 21), 0.5), 0.35))
    r = math_('ADD', r, math_('MULTIPLY', worn, -0.18)); r = math_('ADD', r, math_('MULTIPLY', grime, 0.25), None, True)
    mt = math_('MAXIMUM', metal, math_('MULTIPLY', worn, 0.85))
    grain = math_('MULTIPLY', noise(38.0, 3, None, 2), 0.1)
    height = math_('ADD', height, grain) if height else grain
    bump = N('Bump', Strength=0.5, Distance=0.012); l.new(height, bump.inputs['Height']); l.new(bev.outputs[0], bump.inputs['Normal'])
    m['sockets'] = {}
    out = N('OutputMaterial'); em = N('Emission'); l.new(em.outputs[0], out.inputs[0])
    orm = N('CombineColor'); l.new(ao.outputs['AO'], orm.inputs[0]); l.new(r, orm.inputs[1])
    if hasattr(mt, 'links'): l.new(mt, orm.inputs[2])
    bs = N('BsdfPrincipled'); l.new(bump.outputs[0], bs.inputs['Normal']); l.new(c, bs.inputs['Base Color']); l.new(r, bs.inputs['Roughness']); l.new(mt, bs.inputs['Metallic'])
    img = n.new('ShaderNodeTexImage'); img.name = 'bake'
    m.node_tree['parts'] = 1
    KEEP[name] = dict(color=c, orm=orm.outputs[0], em=em, bs=bs, out=out, img=img)
    return m
KEEP = {}

def simple(name, color, rough=0.3, metal=0.0, glow=0.0, alpha=1.0):
    """left alone by the baking"""
    m = bpy.data.materials.new(name); MATS[name] = m
    m.use_nodes = True
    b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if glow: b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = glow
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    return m

class Part:
    """Collects solids; each keeps its own material."""
    def __init__(self, name, origin=(0, 0, 0), parent=None, bevel=0.012, segments=2):
        self.name, self.o, self.parent, self.bevel, self.segments = name, Vector(origin), parent, bevel, segments
        self.bm = bmesh.new(); self.mats = []
    def slot(self, m):
        if m not in self.mats: self.mats.append(m)
        return self.mats.index(m)
    def add(self, verts, faces, m, mirror=False, smooth=False):
        s = self.slot(m)
        for sign in ((1, -1) if mirror else (1,)):
            vs = [self.bm.verts.new((v[0] * sign - self.o.x, v[1] - self.o.y, v[2] - self.o.z)) for v in verts]
            for f in faces:
                q = [vs[i] for i in (f if sign == 1 else reversed(f))]
                try: a = self.bm.faces.new(q)
                except ValueError: continue
                a.material_index = s; a.smooth = smooth
        return self
    def box(self, c, size, m, rot=(0, 0, 0), taper=(1, 1), mirror=False, shift=(0, 0)):
        """taper: how wide and deep the top is compared with the bottom"""
        x, y, z = (v / 2 for v in size); a, b = taper
        R = Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X')
        v = [Vector(p) for p in ((-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x * a + shift[0], -y * b + shift[1], z), (x * a + shift[0], -y * b + shift[1], z), (x * a + shift[0], y * b + shift[1], z), (-x * a + shift[0], y * b + shift[1], z))]
        return self.add([R @ p + Vector(c) for p in v], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, mirror)
    def tube(self, a, b, r, m, r2=None, sides=12, mirror=False, caps=True, hollow=None, inner=None):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); r2 = r if r2 is None else r2
        u = d.orthogonal().normalized(); w = d.cross(u)
        ring = lambda p, q: [p + (u * math.cos(t) + w * math.sin(t)) * q for t in (i * 2 * math.pi / sides for i in range(sides))]
        v = ring(a, r) + ring(b, r2); n = sides
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        if caps: f.append(tuple(reversed(range(n))))
        if caps and not hollow: f.append(tuple(range(n, 2 * n)))
        self.add(v, f, m, mirror, sides > 7)
        if hollow:
            h = ring(b, r2) + ring(b, r2 * hollow[0]) + ring(b - d * hollow[1], r2 * hollow[0] * 0.92)
            g = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
            self.add(h[:2 * n], g, m, mirror, False)
            self.add(h[n:], g + [tuple(range(n, 2 * n))], inner or m, mirror, False)
        return self
    def loft(self, rings, m, mirror=False, caps=True, closed=True, smooth=False):
        n = len(rings[0]); v = [p for r in rings for p in r]; f = []
        for j in range(len(rings) - 1):
            for i in range(n if closed else n - 1):
                k = (i + 1) % n; f.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
        if caps and closed: f += [tuple(reversed(range(n))), tuple(range((len(rings) - 1) * n, len(rings) * n))]
        return self.add(v, f, m, mirror, smooth)
    def ball(self, c, r, m, squash=(1, 1, 1), seg=16, mirror=False, half=False):
        rings = []; k = seg // 2
        for j in range(k + 1):
            t = (j / k) * (math.pi / 2 if half else math.pi)
            rings.append([(c[0] + r * squash[0] * math.sin(t) * math.cos(a), c[1] + r * squash[1] * math.sin(t) * math.sin(a), c[2] + r * squash[2] * math.cos(t)) for a in (-i * 2 * math.pi / seg for i in range(seg))])
        return self.loft(rings, m, mirror, False, True, True)
    def wheel(self, c, r, w, rubber, metal, mirror=False, sides=20):
        x, y, z = c
        for a, b, mt in ((r, w, rubber), (r * 0.62, w * 1.06, metal), (r * 0.2, w * 1.25, metal)):
            self.tube((x - b / 2, y, z), (x + b / 2, y, z), a, mt, sides=sides if mt is rubber else 14, mirror=mirror)
        return self
    def done(self):
        me = bpy.data.meshes.new(self.name); bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0004)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free()
        for m in self.mats: me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me); scene.collection.objects.link(ob)
        ob.location = self.o - (self.parent.matrix_world.translation if self.parent else Vector())
        if self.parent: ob.parent = self.parent
        bpy.context.view_layer.update()
        if self.bevel:
            b = ob.modifiers.new('b', 'BEVEL'); b.width = self.bevel; b.segments = self.segments; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(32); b.harden_normals = False
            b.use_clamp_overlap = True
        w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
        s = ob.modifiers.new('t', 'TRIANGULATE'); s.keep_custom_normals = True
        return ob

def select(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]

def bake(name, obs, size=2048, samples=24, quality=88):
    """All paint of these objects into three pictures: colour, occlusion-roughness-metal, normal."""
    dg = bpy.context.evaluated_depsgraph_get()
    for o in obs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    select(obs)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    try: bpy.ops.uv.pack_islands(rotate=True, margin_method='ADD', margin=2.5 / size)
    except TypeError: bpy.ops.uv.pack_islands(margin=2.5 / size)
    bpy.ops.object.mode_set(mode='OBJECT')
    scene.cycles.samples = samples; scene.render.bake.margin = 6
    imgs = {}
    used = {m.name for o in obs for m in o.data.materials if m}
    for kind in ('color', 'orm', 'normal'):
        im = bpy.data.images.new(name + '_' + kind, size, size, alpha=False, float_buffer=False)
        im.colorspace_settings.name = 'sRGB' if kind == 'color' else 'Non-Color'
        im.generated_color = (0.5, 0.5, 1, 1) if kind == 'normal' else (0, 0, 0, 1)
        imgs[kind] = im
        for k in used:
            if k not in KEEP: continue
            q = KEEP[k]; t = MATS[k].node_tree
            q['img'].image = im; t.nodes.active = q['img']; q['img'].select = True
            for a in list(q['out'].inputs[0].links): t.links.remove(a)
            if kind == 'normal': t.links.new(q['bs'].outputs[0], q['out'].inputs[0])
            else:
                t.links.new(q['color'] if kind == 'color' else q['orm'], q['em'].inputs[0]); t.links.new(q['em'].outputs[0], q['out'].inputs[0])
        select(obs)
        bpy.ops.object.bake(type='NORMAL' if kind == 'normal' else 'EMIT', margin=6)
        im.filepath_raw = f'/tmp/{name}_{kind}_{os.getpid()}.png'
    # one material for all of it
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    def tex(k):
        t = n.new('ShaderNodeTexImage'); t.image = imgs[k]; return t
    l.new(tex('color').outputs[0], b.inputs['Base Color'])
    s = n.new('ShaderNodeSeparateColor'); l.new(tex('orm').outputs[0], s.inputs[0]); l.new(s.outputs[1], b.inputs['Roughness']); l.new(s.outputs[2], b.inputs['Metallic'])
    nm = n.new('ShaderNodeNormalMap'); l.new(tex('normal').outputs[0], nm.inputs['Color']); l.new(nm.outputs[0], b.inputs['Normal'])
    # occlusion travels in the red channel
    g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    gn = n.new('ShaderNodeGroup'); gn.node_tree = g; l.new(s.outputs[0], gn.inputs[0])
    for o in obs:
        o.data.materials.clear(); o.data.materials.append(m)
        for p in o.data.polygons: p.material_index = 0
    for im in imgs.values(): im.pack()
    return m

def export(name, quality=86):
    for o in list(scene.objects):
        for md in list(o.modifiers):
            select([o]); bpy.ops.object.modifier_apply(modifier=md.name)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='WEBP', export_image_quality=quality, export_yup=True, export_apply=False, export_materials='EXPORT', export_animations=False, export_cameras=False, export_lights=False)
    tris = sum(len(o.data.polygons) for o in scene.objects if o.type == 'MESH')
    print('EXPORTED', name, 'triangles', tris, 'bytes', os.path.getsize(path))

def show():
    """painted, but not baked: for a quick look"""
    for k, q in KEEP.items():
        t = MATS[k].node_tree
        for a in list(q['out'].inputs[0].links): t.links.remove(a)
        t.links.new(q['bs'].outputs[0], q['out'].inputs[0])

def preview(path, views, size=(1200, 700), target=(0, 0, 0)):
    scene.render.resolution_x, scene.render.resolution_y = size
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.42, 0.52, 0.66, 1); bg.inputs[1].default_value = 0.9
    sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 4; sun.angle = 0.02; so = bpy.data.objects.new('s', sun); so.rotation_euler = (0.75, 0.25, 0.9); scene.collection.objects.link(so)
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); scene.collection.objects.link(co); scene.camera = co; cam.lens = 42
    scene.cycles.samples = 40; scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    for i, v in enumerate(views):
        co.location = Vector(v) + Vector(target)
        co.rotation_euler = (Vector(target) - co.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = path.replace('.png', f'_{i}.png')
        bpy.ops.render.render(write_still=True)
    for o in (so, co): bpy.data.objects.remove(o)
