"""Studio renders for judging surfaces. Strip lights show whether highlights run clean."""
from kit import *
def setup(w=960, h=540, spp=48):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
        for d in pr.devices: d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e: print('CPU', e)
    sc.render.resolution_x = w; sc.render.resolution_y = h; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = 0.3
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.045, .055, .075, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 1
    def strip(x, y, z, sx, sy, rot, e):
        l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = e; o = link(bpy.data.objects.new('l', l)); o.location = g(x, y, z); o.rotation_euler = rot
    strip(0, 3.6, 0, .7, 7, (0, 0, 0), 260); strip(-2.6, 3.1, 0, .5, 7, (0, math.radians(-38), 0), 200); strip(2.6, 3.1, 0, .5, 7, (0, math.radians(38), 0), 200)
    strip(0, 1.6, 6.5, 6, .5, (math.radians(90), 0, 0), 110); strip(0, 1.6, -6.5, 6, .5, (math.radians(-90), 0, 0), 110)
    f = obj('floor', [g(-30, 0, -30), g(30, 0, -30), g(30, 0, 30), g(-30, 0, 30)], [[0, 1, 2, 3]], 'floor'); node('floor', (.02, .021, .023), .22, 0)
def node(name, col, rough, metal, coat=0, emit=None, trans=0, alpha=1):
    m = mat(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .03
    if trans: b.inputs['Transmission Weight'].default_value = trans; b.inputs['IOR'].default_value = 1.1
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*emit[:3], 1); b.inputs['Emission Strength'].default_value = emit[3]
def shoot(path, cam, at, lens=50):
    c = bpy.data.cameras.new('c'); c.lens = lens; o = link(bpy.data.objects.new('c', c)); o.location = g(*cam); o.rotation_euler = (g(*at) - g(*cam)).to_track_quat('-Z', 'Y').to_euler(); sc = bpy.context.scene; sc.camera = o; sc.render.filepath = path; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)
VIEWS = dict(front=((-4.4, 1.45, -5.6), (0, .52, -.1), 58), rear=((4.2, 1.5, 5.8), (0, .52, .1), 58), side=((-11, 1.0, 0), (0, .60, 0), 78), top=((0, 11, .01), (0, 0, 0), 62), tail=((0, 1.0, 6.2), (0, .62, 2), 75), nose=((0, .8, -6.2), (0, .55, -2), 75), close=((2.3, 1.05, 4.4), (.35, .62, 1.9), 62), eye=((-2.6, 1.25, -2.9), (-.2, .75, -.4), 45))
