"""stage.py
@version 4.0.0

Everything that talks to Blender about looking at things: meshes from numbers,
lights, a camera, and pictures.
"""
import json
import os
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

from skeleton import BONES, HIKER, TRUE, to_blender, to_game

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get("MIMIC_WORK") or HERE.parent / "work")  # results in between
WORK.mkdir(parents=True, exist_ok=True)


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("NONE",) if os.environ.get("MIMIC_CPU") else ("OPTIX", "CUDA", "HIP", "NONE"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.refresh_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            break
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU" if prefs.compute_device_type != "NONE" and not os.environ.get("MIMIC_CPU") else "CPU"
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    return scene


def make_mesh(name, v, f, smooth=True, collection=None, blender_space=False):
    """A mesh from arrays of points and faces, in the game's directions."""
    v = np.asarray(v, float) if blender_space else to_blender(v)
    f = np.asarray(f)
    me = bpy.data.meshes.new(name)
    k = f.shape[1]
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.astype(np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, f.size, k, dtype=np.int32))
    me.update(calc_edges=True)
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(ob)
    return ob


def points_of(me):
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    return co.reshape(-1, 3).astype(float)


def set_attribute(ob, name, values, kind=None):
    """A number, a colour (linear) or a direction for every point."""
    values = np.asarray(values, np.float32)
    me = ob.data
    if name in me.attributes:
        me.attributes.remove(me.attributes[name])
    if values.ndim == 1:
        me.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", values)
    elif values.shape[1] == 3 and kind == "vector":
        me.attributes.new(name, "FLOAT_VECTOR", "POINT").data.foreach_set("vector", values.ravel())
    else:
        rgba = np.ones((len(values), 4), np.float32)
        rgba[:, : values.shape[1]] = values
        me.attributes.new(name, "FLOAT_COLOR", "POINT").data.foreach_set("color", rgba.ravel())


def clay_material(colour=(0.42, 0.36, 0.31), rough=0.55):
    m = bpy.data.materials.new("clay")
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*colour, 1)
    p.inputs["Roughness"].default_value = rough
    return m


def lights(kind="clay", size=1.0):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]

    def area(name, at, look, power, w, colour):
        light = bpy.data.lights.new(name, "AREA")
        light.energy, light.size, light.color = power * size * size, w * size, colour
        ob = bpy.data.objects.new(name, light)
        ob.location = Vector(at) * size
        ob.rotation_euler = (Vector(look) * size - ob.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(ob)
        return ob

    if kind == "clay":
        bg.inputs[0].default_value = (0.22, 0.24, 0.27, 1)
        bg.inputs[1].default_value = 0.55
        area("key", (-3.2, -4.0, 5.2), (0, 0, 2), 620, 1.6, (1, 0.95, 0.88))
        area("rim", (3.8, 3.4, 4.2), (0, 0, 2.2), 520, 1.4, (0.75, 0.85, 1))
        area("low", (4.0, -3.0, 0.8), (0, 0, 1.6), 60, 3.0, (0.8, 0.9, 1))
    elif kind == "night":
        bg.inputs[0].default_value = (0.02, 0.03, 0.05, 1)
        bg.inputs[1].default_value = 0.35
        area("moon", (3.0, 4.5, 6.0), (0, 0, 2), 420, 0.8, (0.62, 0.76, 1))
        torch = bpy.data.lights.new("flashlight", "SPOT")
        torch.energy, torch.color, torch.spot_size, torch.spot_blend, torch.shadow_soft_size = 900 * size * size, (1, 0.86, 0.68), 0.62, 0.7, 0.03
        ob = bpy.data.objects.new("flashlight", torch)
        ob.location = Vector((-0.5, -5.2, 1.5)) * size
        ob.rotation_euler = (Vector((0, 0, 2.6)) * size - ob.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(ob)
    return bg


def camera(at, look, lens=50):
    scene = bpy.context.scene
    cam = scene.camera
    if not cam:
        cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
        scene.collection.objects.link(cam)
        scene.camera = cam
    cam.location = Vector(at)
    cam.rotation_euler = (Vector(look) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    cam.data.clip_start = 0.01
    return cam


def picture(path, width=800, height=1000, samples=48):
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = width, height, 100
    r.image_settings.file_format = "PNG"
    bpy.context.scene.cycles.samples = samples
    r.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def turntable(prefix, shots, **kw):
    """shots: name -> (angle round it, height, distance, look at height, lens)."""
    for name, (angle, height, far, look, lens) in shots.items():
        a = np.radians(angle)
        x0, y0, z0 = look if isinstance(look, tuple) else (0, 0, look)
        camera((x0 + np.sin(a) * -far, y0 - np.cos(a) * far, height), (x0, y0, z0), lens)
        picture(f"{prefix}-{name}.png", **kw)


def quat_matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


_poses = None


def pose(name, form):
    """Turns and places of every bone in one of the game's poses."""
    global _poses
    _poses = _poses or json.loads((WORK / "poses.json").read_text())
    p = _poses[name]
    assert p["bones"] == BONES
    R = np.array([quat_matrix(q) for q in p["turn"]])
    return R, np.array(p["at"]), (TRUE if form == "true" else HIKER)


def posed(v, idx, w, name, form, n=None):
    """Points of the resting body, moved into a pose the way the game does it."""
    R, at, rest = pose(name, form)
    out = np.einsum("nk,nki->ni", w, np.einsum("nkij,nkj->nki", R[idx], v[:, None] - rest[idx]) + at[idx])
    if n is None:
        return out
    m = np.einsum("nk,nkij,nj->ni", w, R[idx], n)
    return out, m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
