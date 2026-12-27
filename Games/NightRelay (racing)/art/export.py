"""Builds a car, bakes ambient occlusion and writes GLB files for the game.
   blender -b --python art/export.py -- <car id|wheels> <output folder>"""
import sys, os, json, time; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import cars, build, forms
name, out = sys.argv[sys.argv.index('--') + 1:][:2]; os.makedirs(out, exist_ok=True); reset(); t0 = time.time()

# Everything matte or dark shares one mesh: linear color in RGB, roughness in A.
DETAIL = dict(black=(.010, .010, .011, .5), gap=(.0015, .0015, .0015, .95), liner=(.005, .005, .005, .95), trim=(.0075, .0075, .0085, .32), cabin=(.012, .012, .013, .8), headliner=(.018, .018, .019, .9), carbon=(.013, .014, .016, .36), mesh=(.004, .004, .0045, .7), lampback=(.030, .031, .034, .34), seat=(.030, .022, .018, .6), visor=(.006, .006, .008, .06), mirror=(.09, .10, .12, .08))
GROUP = {**{k: 'detail' for k in DETAIL}, 'suit': 'detail', 'helmet': 'detail', 'paint': 'paint', 'alloy': 'alloy', 'glass': 'glass', 'lens': 'lens', 'smoke': 'lens', 'head': 'head', 'tail': 'tail', 'brake': 'brake', 'plate': 'plate', 'platelight': 'head', 'fin': 'fin', 'rubber': 'rubber', 'rim': 'rim', 'hubcap': 'hubcap', 'iron': 'iron', 'caliper': 'caliper'}
def tint(o, rgba):
    me = o.data
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.tile(np.array(rgba, dtype=np.float32), len(me.vertices))); me.color_attributes.active_color = c
def grouped(objs, prefix, colors):
    by = {}
    for o in objs: by.setdefault(GROUP[o.data.materials[0].name], []).append(o)
    res = {}
    for k, l in by.items():
        for o in l:
            m = o.data.materials[0].name
            if k in ('detail', 'lens'): tint(o, colors[m])
            o.data.materials.clear(); o.data.materials.append(mat('m ' + k))
            if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        res[k] = join(f'{prefix}|{k}', l); res[k].data.name = res[k].name
    return res
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def copy_of(o, n): c = o.copy(); c.data = o.data.copy(); c.name = n; c.data.name = n; return link(c)
def save(path, objs):
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in objs: o.hide_viewport = False; o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_normals=True, export_tangents=False, export_texcoords=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='NONE', export_animations=False, export_skins=False, export_morph=False)

if name == 'wheels':
    objs = []; info = {}
    for style in ('turbine', 'mesh', 'blade', 'five'):
        W = build.wheel(style); far = []
        for o in W.values():
            bits = split(o, [m.name for m in o.data.materials]); drop(o)
            for m, b in bits.items():
                far.append(b)
        g_ = grouped([shade(b, 35) for b in far], 'wheel ' + style, dict(DETAIL)); objs += g_.values(); info[style] = {k: tris(o) for k, o in g_.items()}
        # Distant version: same silhouette, a fraction of the triangles.
        for k in ('rubber', 'rim'):
            f = copy_of(g_[k], f'wheelfar {style}|{k}'); m = f.modifiers.new('d', 'DECIMATE'); m.ratio = .13 if k == 'rubber' else .16; apply(f); objs.append(shade(f, 45)); info[style]['far ' + k] = tris(f)
    save(os.path.join(out, 'wheels.glb'), objs); print('RESULT wheels', json.dumps(info), round(time.time() - t0, 1)); sys.exit()

c = cars.make(name); s = c.k; colors = {**DETAIL, 'suit': (*s.get('suit', (.05, .055, .065)), .8), 'helmet': (*s.get('helmet', s['accent']), .22), 'lens': (.9, .95, 1, .10), 'smoke': (.030, .004, .003, .50)}
body, cabin = grouped(c.parts, 'body', colors), grouped(c.cabin, 'cabin', colors); blades = []
for i, (o, pv) in enumerate(c.blades):
    tint(o, colors['carbon']); o.data.materials.clear(); o.data.materials.append(mat('m detail'))
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    M = o.matrix_world.copy(); o.data.transform(M); o.matrix_world = Matrix(); o.data.transform(Matrix.Translation(-g(*pv))); o.location = g(*pv); o.name = f'blade|{i}'; o.data.name = o.name; blades.append(o)

# One occlusion atlas for everything opaque.
lit = [d[k] for d in (body, cabin) for k in ('paint', 'detail', 'alloy') if k in d]
for o in bpy.context.scene.objects: o.select_set(o in lit)
bpy.context.view_layer.objects.active = lit[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0022, area_weight=.4, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
N = 1024; img = bpy.data.images.new('ao', N, N, alpha=False, float_buffer=False); img.colorspace_settings.name = 'Non-Color'; bm_ = bpy.data.materials.new('bake'); bm_.use_nodes = True; tn = bm_.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img; bm_.node_tree.nodes.active = tn
keep = {}
for o in lit: keep[o] = o.data.materials[0]; o.data.materials.clear(); o.data.materials.append(bm_)
W = build.wheel(s['rim'], .4); extra = []
for sx in (-1, 1):
    for z in (-build.WZ, build.WZ):
        for o in W.values(): d = o.copy(); link(d); d.matrix_world = Matrix.Translation(g(sx * build.WT, build.WY, z)) @ (Matrix.Rotation(math.pi, 4, 'Z') if sx < 0 else Matrix()); extra.append(d)
for o in W.values(): o.hide_render = True
extra.append(obj('ground', [g(-6, 0, -6), g(6, 0, -6), g(6, 0, 6), g(-6, 0, 6)], [[0, 1, 2, 3]]))
for d in (body, cabin):
    for k, o in d.items(): o.hide_render = k not in ('paint', 'detail', 'alloy')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 96; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 1.4
try: pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in pr.devices]; sc.cycles.device = 'GPU'
except Exception as e: print('CPU bake', e)
for o in bpy.context.scene.objects: o.select_set(o in lit)
bpy.context.view_layer.objects.active = lit[0]; sc.render.bake.margin = 6; sc.render.bake.use_clear = True; bpy.ops.object.bake(type='AO')
img.filepath_raw = os.path.join(out, f'{name}-ao.png'); img.file_format = 'PNG'; px = np.empty(N * N * 4, dtype=np.float32); img.pixels.foreach_get(px); a = px.reshape(-1, 4)[:, 0]; print('ao mean', round(float(a[a > 0].mean()), 3)); img.save()
for o in lit: o.data.materials.clear(); o.data.materials.append(keep[o])
drop(*extra, *W.values())

# Distant version: paint and trim only, with dark glass, normals still taken from the full surface.
fp = join('far|paint', [copy_of(d['paint'], 'fp') for d in (body, cabin) if 'paint' in d]); fp.data.name = 'far|paint'; ref = copy_of(fp, 'ref'); m = fp.modifiers.new('d', 'DECIMATE'); m.ratio = .24; apply(fp); normals_from(fp, ref); drop(ref)
gl = copy_of(cabin['glass'], 'gl'); tint(gl, (.004, .005, .006, .06)); gl.data.materials.clear(); gl.data.materials.append(mat('m detail'))
fd = join('far|detail', [copy_of(body['detail'], 'fd'), gl] + [copy_of(d['alloy'], 'al') for d in (body, cabin) if 'alloy' in d and not tint(d['alloy'], (.35, .36, .38, .3))]); fd.data.name = 'far|detail'; m = fd.modifiers.new('d', 'DECIMATE'); m.ratio = .22; apply(fd); shade(fd, 45)
objs = list(body.values()) + list(cabin.values()) + blades + [fp, fd]; save(os.path.join(out, f'{name}.glb'), objs)
top = max(ung(v.co)[1] for v in cabin['paint'].data.vertices)
info = dict(id=name, paint=s['paint'], metal=s.get('metal', .6), rough=s.get('rough', .32), accent=s['accent'], rim=s['rim'], rimColor=s.get('rim_color', (.05, .052, .056)), front=round(c.fz, 3), rear=round(c.rz, 3), top=round(top, 3), blades=[[round(v, 4) for v in pv] for _, pv in c.blades], fit=[round(e, 4) for e in c.fit], triangles={o.name: tris(o) for o in objs})
json.dump(info, open(os.path.join(out, f'{name}.json'), 'w'), indent=1); T = info['triangles']; print('RESULT', name, 'near', sum(v for k, v in T.items() if not k.startswith('far')), 'far', sum(v for k, v in T.items() if k.startswith('far')), 'mb', round(os.path.getsize(os.path.join(out, f'{name}.glb')) / 1e6, 2), 'seconds', round(time.time() - t0, 1)); print(json.dumps(T))
