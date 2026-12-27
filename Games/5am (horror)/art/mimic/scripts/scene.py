"""scene.py
@version 4.0.0

Writes the Blender file with both finished models on their skeletons, every pose of
the game as an action, and takes their pictures.

  blender -b --factory-startup --python scene.py -- <folder with public/> <file.blend> <folder for pictures>
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

import export as X
import giant as G
import lowpoly as L
import stage
import wendigo as D
import walker as W
from skeleton import BONES, HIKER, HIKER_END, PARENT, TRUE, TRUE_END, to_blender, to_game

C = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)  # the game's directions to Blender's
NAMES = {"stand": "stand", "walk": "walk", "run": "run on all fours", "run2": "run, hands down", "call": "call out", "check": "look under something", "catch": "grab", "reach": "reach", "peek": "look in through a window",
         "person": "stand, as a person", "wave": "wave", "lean": "lean to a window", "melted": "stand, melted",
         "look": "look at you", "behind": "look back over its shoulder", "listen": "listen"}


def painted(form, folder):
    m = bpy.data.materials.new(f"mimic {form}")
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]

    def tex(kind, colour):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(str(folder / f"mimic-{form}-{kind}.webp"))
        n.image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        n.image.pack()
        return n

    col, nor, sur = tex("paint", True), tex("normal", False), tex("surface", False)
    split, nm, mul = nt.nodes.new("ShaderNodeSeparateColor"), nt.nodes.new("ShaderNodeNormalMap"), nt.nodes.new("ShaderNodeMix")
    mul.data_type, mul.blend_type = "RGBA", "MULTIPLY"
    a, b = [s for s in mul.inputs if s.type == "RGBA"]
    mul.inputs[0].default_value = 0.6
    nm.uv_map = "map"
    links = [(sur.outputs[0], split.inputs[0]), (col.outputs[0], a), (split.outputs[0], b), ([s for s in mul.outputs if s.type == "RGBA"][0], p.inputs["Base Color"]),
             (split.outputs[1], p.inputs["Roughness"]), (nor.outputs[0], nm.inputs["Color"]), (nm.outputs[0], p.inputs["Normal"])]
    for x, y in links:
        nt.links.new(x, y)
    for i, n in enumerate((col, sur, nor)):
        n.location = (-900, 300 - 300 * i)
    return m


def skeleton(name, joints, tips, where):
    data = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, data)
    where.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    made = []
    for i, n in enumerate(BONES):
        b = data.edit_bones.new(n)
        b.head, b.tail = to_blender(joints[i]), to_blender(tips[i])
        if PARENT[i] >= 0:
            b.parent = made[PARENT[i]]
        made.append(b)
    bpy.ops.object.mode_set(mode="OBJECT")
    data.display_type = "STICK"
    ob.show_in_front = True
    return ob


def take_pose(rig, name, form):
    R, at, rest = stage.pose(name, form)
    for i, n in enumerate(BONES):
        turn = C @ R[i] @ C.T
        move = C @ (at[i] - R[i] @ rest[i])
        m = Matrix.Identity(4)
        for a in range(3):
            for b in range(3):
                m[a][b] = turn[a][b]
            m[a][3] = move[a]
        pb = rig.pose.bones[n]
        pb.rotation_mode = "QUATERNION"
        pb.matrix = m @ pb.bone.matrix_local
        bpy.context.view_layer.update()


def add_poses(rig, form, label):
    for name in stage.json.loads((stage.WORK / "poses.json").read_text()):
        kind, _, act = name.partition(" ")
        if kind != form or act not in NAMES:
            continue
        take_pose(rig, name, form)
        for pb in rig.pose.bones:
            pb.keyframe_insert("rotation_quaternion", frame=1)
            pb.keyframe_insert("location", frame=1)
        action = rig.animation_data.action
        action.name = f"{label}: {NAMES[act]}"
        action.use_fake_user = True
        if act == ("melted" if label.endswith("melted") else "stand"):
            first = action, rig.animation_data.action_slot
        rig.animation_data.action = None
    rig.animation_data.action, rig.animation_data.action_slot = first


def body(name, lows, bones, rest, rig, material, where):
    """The parts of one game model, back at rest, as one object that follows the skeleton."""
    parts = []
    for part, ob in lows.items():
        me = ob.data
        idx, w = bones[part]
        me.vertices.foreach_set("co", to_blender(rest(to_game(stage.points_of(me)), idx, w)).astype(np.float32).ravel())
        me.update()
        for g in list(ob.vertex_groups):
            ob.vertex_groups.remove(g)
        for b in range(len(BONES)):
            share = (w * (idx == b)).sum(1)
            use = np.nonzero(share > 0.004)[0]
            if len(use):
                g = ob.vertex_groups.new(name=BONES[b])
                for i in use.tolist():
                    g.add([i], float(share[i]), "REPLACE")
        me.materials.clear(); me.materials.append(material)
        for o in list(ob.users_collection):
            o.objects.unlink(ob)
        where.objects.link(ob)
        parts.append(ob)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = parts[0]
    ob.name = ob.data.name = name
    ob.parent = rig
    ob.modifiers.new("skeleton", "ARMATURE").object = rig
    return ob


def build(folder):
    """Three models: the man, the same man melted, and what he turns into."""
    scene = stage.fresh()
    out = {}
    textures = folder / "public" / "textures"
    for key, label, form, joints, tips, picture in (("hiker", "Hiker", "hiker", HIKER, HIKER_END, "hiker"), ("melted", "Hiker, melted", "hiker", HIKER, HIKER_END, "hiker"), ("true", "Wendigo", "true", TRUE, TRUE_END, "true")):
        where = bpy.data.collections.new(label)
        scene.collection.children.link(where)
        rig = skeleton(f"{label} skeleton", joints, tips, where)
        lows = W.lows("wendigo" if form == "true" else "hiker")
        if key == "melted":
            W.melted(lows)
        if key == "hiker":
            bpy.data.objects.remove(lows.pop("drips"))
        bones = {}
        for n, ob in lows.items():
            w = X.attribute(ob.data, "weights", 4).astype(float)
            bones[n] = X.attribute(ob.data, "bones", 4).round().astype(int), w / w.sum(1, keepdims=True)
        groups = {picture: lows}
        if key == "melted":
            groups = {"hiker": {n: o for n, o in lows.items() if n not in W.MELTS}, "melt": {n: o for n, o in lows.items() if n in W.MELTS}}
        bodies = [body(label if len(groups) == 1 else f"{label}: {k}", g, bones, lambda v, idx, w: v, rig, painted(k, textures), where) for k, g in groups.items()]
        add_poses(rig, form, label)
        out[key] = rig, bodies
        G.say(label)
    return out


def night(strength=1.0):
    """Moon behind, a flashlight from where you stand, and fog between."""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("night")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.010, 0.016, 0.026, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.55 * strength


def lamp(kind, name, at, look, power, colour, **kw):
    light = bpy.data.lights.new(name, kind)
    light.energy, light.color = power, colour
    for k, x in kw.items():
        setattr(light, k, x)
    ob = bpy.data.objects.new(name, light)
    ob.location = at
    ob.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def ground():
    n = 220
    a = np.linspace(-14, 14, n)
    x, y = np.meshgrid(a, a, indexing="ij")
    from noise import fbm
    p = np.stack([x, y, 0 * x], -1).reshape(-1, 3)
    p[:, 2] = (fbm(p * 0.9, 5) - 0.5) * 0.10 + (fbm(p * 9 + 3, 3) - 0.5) * 0.045 - 0.02
    i = np.arange(n * n).reshape(n, n)
    f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    ob = stage.make_mesh("ground", p, f, blender_space=True)
    uv = ob.data.uv_layers.new(name="map")
    at = np.empty(len(ob.data.loops), np.int32); ob.data.loops.foreach_get("vertex_index", at)
    uv.uv.foreach_set("vector", (p[at, :2] / 1.9).astype(np.float32).ravel())
    ob.data.materials.append(photo("ground-litter", 0.9, 0.8))
    return ob


def photo(name, rough, bright):
    """One of the game's own forest pictures, if this folder lies inside the game."""
    m = stage.clay_material((0.030, 0.025, 0.019), rough)
    m.name = name
    folder = Path(sys.argv[sys.argv.index("--") + 4]) if len(sys.argv) > sys.argv.index("--") + 4 else stage.HERE.parents[2] / "public" / "textures"
    if (folder / f"{name}.webp").exists():
        nt = m.node_tree
        p = nt.nodes["Principled BSDF"]
        for kind, colour in (("", True), ("-normal", False)):
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(str(folder / f"{name}{kind}.webp"))
            t.image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
            t.image.pack()
            if colour:
                dim = nt.nodes.new("ShaderNodeHueSaturation")
                dim.inputs["Value"].default_value = bright
                nt.links.new(t.outputs[0], dim.inputs["Color"]); nt.links.new(dim.outputs[0], p.inputs["Base Color"])
            else:
                nm = nt.nodes.new("ShaderNodeNormalMap")
                nt.links.new(t.outputs[0], nm.inputs["Color"]); nt.links.new(nm.outputs[0], p.inputs["Normal"])
    return m


def forest():
    """Bare trunks and fog, for the pictures."""
    where = bpy.data.collections.new("Forest for the pictures")
    bpy.context.scene.collection.children.link(where)
    rng = np.random.default_rng(4)
    m = photo("bark-old", 0.85, 0.75)
    spots = []
    while len(spots) < 46:
        a, r = rng.uniform(0, 2 * np.pi), rng.uniform(4.2, 17)
        q = np.array([np.cos(a), np.sin(a)]) * r
        if (q[1] < 1.5 and abs(q[0]) < 0.62 * -q[1] + 1.6) or any(np.hypot(*(q - s)) < 1.5 for s in spots) or r < 4.2:
            continue  # keep the view from the front open
        spots.append(q)
    for k, q in enumerate(spots):
        n, h = 20, 16
        r0, lean = rng.uniform(0.15, 0.36), rng.normal(0, 0.03, 2)
        a, z = np.linspace(0, 2 * np.pi, n + 1), np.concatenate([[0, 0.15, 0.5], np.linspace(1.2, h, 14)])
        A_, Z_ = np.meshgrid(a, z, indexing="ij")
        R_ = r0 * (1 - 0.035 * Z_ + 0.55 * np.exp(-Z_ / 0.22) * (1 + 0.35 * np.sin(A_ * 5 + k))) * (1 + 0.04 * np.sin(A_ * 3 + Z_ * 0.7 + k))
        v = np.stack([q[0] + lean[0] * Z_ + R_ * np.cos(A_), q[1] + lean[1] * Z_ + R_ * np.sin(A_), Z_ - 0.1], -1).reshape(-1, 3)
        i = np.arange((n + 1) * len(z)).reshape(n + 1, len(z))
        f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        ob = stage.make_mesh(f"trunk {k + 1}", v, f, blender_space=True, collection=where)
        uv = ob.data.uv_layers.new(name="map")
        at = np.empty(len(ob.data.loops), np.int32); ob.data.loops.foreach_get("vertex_index", at)
        flat = np.stack([A_ / (2 * np.pi) * max(1, round(r0 * 7)), Z_ / 1.5], -1).reshape(-1, 2)
        uv.uv.foreach_set("vector", flat[at].astype(np.float32).ravel())
        ob.data.materials.append(m)
    fog = bpy.data.materials.new("fog")
    fog.use_nodes = True
    nt = fog.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    vol = nt.nodes.new("ShaderNodeVolumeScatter")
    vol.inputs["Density"].default_value, vol.inputs["Anisotropy"].default_value = 0.010, 0.45
    nt.links.new(vol.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 5))
    box = bpy.context.object
    box.name, box.scale, box.display_type = "fog", (44, 44, 10.4), "WIRE"
    box.data.materials.append(fog)
    for c in list(box.users_collection):
        c.objects.unlink(box)
    where.objects.link(box)


def pictures(models, folder):
    folder.mkdir(parents=True, exist_ok=True)
    night(); ground(); forest()
    moon = lamp("AREA", "moon", (4.5, 6.5, 9.5), (0, 0, 1.8), 1500, (0.55, 0.72, 1.0), size=1.2)
    lamp("AREA", "sky", (-6, 3, 6), (0, 0, 1.5), 160, (0.45, 0.6, 1.0), size=5)
    torch = lamp("SPOT", "flashlight", (0, -5, 1.5), (0, 0, 1.8), 900, (1.0, 0.86, 0.68), spot_size=0.75, spot_blend=0.85, shadow_soft_size=0.04)

    def shot(name, at, look, lens, light, aim, power, size=(1000, 1250), samples=48):
        stage.camera(at, look, lens)
        torch.location = light
        torch.rotation_euler = (Vector(aim) - Vector(light)).to_track_quat("-Z", "Y").to_euler()
        torch.data.energy = power * 1.7
        stage.picture(folder / f"{name}.png", *size, samples)
        G.say(f"  {name}")

    def only(*keys):
        for key, (rig, bodies) in models.items():
            for ob in bodies:
                ob.hide_render = key not in keys

    def act(key, name):
        rig = models[key][0]
        rig.animation_data.action = bpy.data.actions[name]
        bpy.context.view_layer.update()

    torch.data.color = (1.0, 0.93, 0.84)
    only("hiker")
    act("hiker", "Hiker: stand, as a person")
    shot("hiker", (-1.0, -4.1, 1.45), (0.02, 0, 0.92), 55, (-0.5, -4.0, 1.5), (0, 0, 1.15), 420)
    shot("hiker-face", (-0.25, -1.15, 1.64), (0, -0.05, 1.60), 60, (-0.35, -2.2, 1.75), (0, 0, 1.58), 95)
    act("hiker", "Hiker: wave")
    shot("hiker-waves", (-0.8, -3.0, 1.5), (0.05, 0, 1.25), 55, (-0.5, -3.4, 1.6), (0, 0, 1.3), 300)
    only("melted")
    act("melted", "Hiker, melted: stand, melted")
    shot("melted", (-1.0, -4.1, 1.45), (0.02, 0, 0.92), 55, (-0.5, -4.0, 1.5), (0, 0, 1.15), 420)
    shot("melted-face", (-0.32, -1.15, 1.60), (0, -0.05, 1.56), 60, (-0.35, -2.2, 1.65), (0, 0, 1.55), 95)
    only("true")
    act("true", "Wendigo: stand")
    shot("wendigo", (-1.7, -7.8, 1.65), (0.05, 0, 2.05), 48, (-0.9, -6.6, 1.5), (0, 0, 2.3), 1500)
    shot("wendigo-skull", (-1.1, -2.9, 2.2), (0.0, -0.75, 2.95), 55, (-0.6, -3.4, 1.9), (0, -0.6, 2.9), 330)
    act("true", "Wendigo: run on all fours")
    shot("wendigo-running", (-3.6, -6.0, 1.3), (0.0, -0.2, 1.55), 42, (-2.2, -6.0, 1.5), (0, -0.5, 1.8), 1500, (1750, 1300))
    # Side by side, to see how big it is.
    only("hiker", "melted", "true")
    act("true", "Wendigo: stand"); act("hiker", "Hiker: stand, as a person")
    models["hiker"][0].location, models["melted"][0].location, models["true"][0].location = (2.2, -0.7, 0), (1.15, -0.5, 0), (-0.95, 0.3, 0)
    shot("all-three", (0.35, -9.0, 1.6), (0.15, 0, 2.0), 46, (-0.6, -9.8, 1.7), (0.2, 0, 2.0), 5200, (1750, 1500))


if __name__ == "__main__":
    src, blend, shots = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1:][:3])
    models = build(src)
    pictures(models, shots)
    blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.scene.render.filepath = ""
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    G.say(f"wrote {blend}")
