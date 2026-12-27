"""bake.py
@version 3.0.0

Copies everything the sculpt shows onto the flat map of the game model: colour, the
direction of every bump, how dark each hollow is, how wet, and where bark is.
"""
import bpy
import numpy as np

import paint
import stage

def image(name, size, data=True):
    im = bpy.data.images.new(name, size, size, alpha=True, float_buffer=True)
    im.colorspace_settings.name = "Non-Color"
    im.generated_color = (0, 0, 0, 0)
    return im


def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


def target(ob, im):
    """Makes the picture the one Blender bakes into for this object."""
    if not ob.data.materials:
        m = bpy.data.materials.new(f"bake {ob.name}")
        m.use_nodes = True
        ob.data.materials.append(m)
    nt = ob.data.materials[0].node_tree
    node = nt.nodes.get("target") or nt.nodes.new("ShaderNodeTexImage")
    node.name = "target"
    node.image = im
    nt.nodes.active = node


def bake(parts, size, occlusion=0.45, samples=8, log=print):
    """parts: [(low object, high object, how far out to look, how far in)].
    Returns colour, normal and surface pictures as arrays, and where they are filled."""
    scene = bpy.context.scene
    scene.world = scene.world or bpy.data.worlds.new("sky")
    scene.world.light_settings.distance = occlusion
    b = scene.render.bake
    b.use_selected_to_active, b.margin, b.use_clear, b.target = True, 0, True, "IMAGE_TEXTURES"
    b.normal_space = "TANGENT"
    for low, *_ in parts:
        for ray in ("camera", "diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
            setattr(low, f"visible_{ray}", False)
    out = {k: np.zeros((size, size, 4), np.float32) for k in ("paint", "surface", "normal", "ao")}
    im = image("bake", size)
    scene.cycles.use_denoising = False
    heavy = max((h for _, h, *_ in parts), key=lambda o: len(o.data.polygons))
    stand_in = next(l for l, h, *_ in parts if h is heavy)
    for low, high, far, deep in parts:
        target(low, im)
        # For the small parts the game model stands in for the big sculpt: it only casts shade.
        heavy.hide_render = high is not heavy
        stand_in.visible_shadow = stand_in.visible_diffuse = high is not heavy
        for o in bpy.context.selected_objects:
            o.select_set(False)
        high.select_set(True); low.select_set(True)
        bpy.context.view_layer.objects.active = low
        b.cage_extrusion, b.max_ray_distance = far, far + deep
        for what, kind, count in (("paint", "EMIT", samples), ("surface", "EMIT", samples), ("normal", "NORMAL", samples), ("ao", "AO", 96)):
            paint.mode(what if kind == "EMIT" else "look")
            scene.cycles.samples = count
            def shoot():
                bpy.ops.object.bake(type=kind)
                p = pixels(im)
                return p, bool((p[..., :3].any() or what == "ao") and (p[..., 3] > 0.5).any() and (what != "normal" or np.ptp(p[hit][:, :3]) > 0.01 or low.name.endswith("eyes")))
            p, good = shoot()
            if not good:  # most often another program has filled the graphics card
                log(f"  {low.name}, {what}: nothing came out, trying on the processor")
                scene.cycles.device = "CPU"
                p, good = shoot()
                if not good:
                    raise RuntimeError(f"{low.name}: {what} stays empty")
            if what == "paint":
                hit = p[..., 3] > 0.5
            out[what][hit] = p[hit]
        log(f"  baked {low.name}")
    paint.mode("look")
    heavy.hide_render = False
    return out


def pad(a, filled, times=14):
    """Grows every island outwards, so nothing black bleeds in when it is seen small."""
    a, on = a.copy(), filled.copy()
    for _ in range(times):
        if on.all():
            break
        total, count = np.zeros_like(a), np.zeros(on.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            s = np.roll(on, (dy, dx), (0, 1))
            total += np.roll(a, (dy, dx), (0, 1)) * s[..., None]
            count += s
        new = ~on & (count > 0)
        a[new] = total[new] / count[new][:, None]
        on |= new
    a[~on] = a[on].mean(0)
    return a


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def halve(a):
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4


def write_png(path, a):
    """Eight bits a channel, exactly the numbers given, bottom row first as Blender has it."""
    import struct, zlib
    a = np.clip(np.round(np.asarray(a)[::-1, :, :3] * 255), 0, 255).astype(np.uint8)
    h, w = a.shape[:2]
    raw = np.concatenate([np.zeros((h, 1), np.uint8), a.reshape(h, -1)], 1).tobytes()
    chunk = lambda k, d: struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d))
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 3)) + chunk(b"IEND", b""))


def textured(name, folder, form):
    """A Blender material that shows the baked pictures, for looking at the game model."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    def tex(kind, colour):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(str(folder / f"{form}-{kind}.png"))
        n.image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        return n
    col, nor, sur = tex("paint", True), tex("normal", False), tex("surface", False)
    split, nm, mul = nt.nodes.new("ShaderNodeSeparateColor"), nt.nodes.new("ShaderNodeNormalMap"), nt.nodes.new("ShaderNodeMix")
    mul.data_type, mul.blend_type = "RGBA", "MULTIPLY"
    a, b = [s for s in mul.inputs if s.type == "RGBA"]
    mul.inputs[0].default_value = 0.6
    nt.links.new(sur.outputs[0], split.inputs[0])
    nt.links.new(col.outputs[0], a)
    nt.links.new(split.outputs[0], b)
    nt.links.new([s for s in mul.outputs if s.type == "RGBA"][0], p.inputs["Base Color"])
    nt.links.new(split.outputs[1], p.inputs["Roughness"])
    nt.links.new(nor.outputs[0], nm.inputs["Color"])
    nm.uv_map = "map"
    nt.links.new(nm.outputs[0], p.inputs["Normal"])
    return m
