"""cloth.py
@version 3.0.0

Lets Blender's cloth fall on a body, and turns a thin sheet into rubberised cloth
with two sides and a torn edge.
"""
import bpy
import numpy as np

import stage
from clay import edges_of, normals
from noise import fbm


def drape(v, f, bodies, pins=None, frames=60, stiff=15.0, bend=4.0, grow=0.0, friction=18.0, gap=0.006, mass=0.35, own=True, quality=8, damp=2.0, gravity=1.0, rest=None, moves=None, name="cloth"):
    """Drops a sheet on `bodies` [(v, f), ...]. `pins` holds points in place, 0 to 1.
    `grow` makes the cloth that much larger than it was drawn, so it falls in folds;
    `rest` does the same with a shape of its own. `moves` is (first frame, last frame,
    where the cloth's pins go, [where each body goes])."""
    scene = bpy.context.scene
    scene.gravity = (0, 0, -9.81 * gravity)

    def key(ob, name, points):
        if not ob.data.shape_keys:
            ob.shape_key_add(name="Basis", from_mix=False)
        k = ob.shape_key_add(name=name, from_mix=False)
        k.data.foreach_set("co", stage.to_blender(points).astype(np.float32).ravel())
        return k

    def animate(ob, points):
        k = key(ob, "goal", points)
        for frame, value in ((1, 0.0), (moves[0], 0.0), (moves[1], 1.0)):
            k.value = value
            k.keyframe_insert("value", frame=frame)

    colliders = []
    for i, (bv, bf) in enumerate(bodies):
        ob = stage.make_mesh(f"{name} body {i}", bv, bf)
        mod = ob.modifiers.new("Collision", "COLLISION")
        ob.collision.thickness_outer = gap
        ob.collision.thickness_inner = 0.05
        ob.collision.cloth_friction = friction
        ob.collision.damping = 0.6
        if moves:
            animate(ob, moves[3][i])
        colliders.append(ob)
    ob = stage.make_mesh(name, v, f)
    if moves:
        animate(ob, moves[2])
    if rest is not None:
        key(ob, "cut", rest).value = 0
    mod = ob.modifiers.new("Cloth", "CLOTH")
    s, c = mod.settings, mod.collision_settings
    if rest is not None:
        s.rest_shape_key = ob.data.shape_keys.key_blocks["cut"]
    s.quality = quality
    s.mass = mass
    s.tension_stiffness = s.compression_stiffness = stiff
    s.shear_stiffness = stiff * 0.5
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 8
    s.bending_damping = 0.6
    s.air_damping = damp
    s.shrink_min = s.shrink_max = -grow
    if pins is not None:
        group = ob.vertex_groups.new(name="pin")
        for level in np.unique(np.round(pins, 2)):
            if level > 0:
                group.add(np.nonzero(np.round(pins, 2) == level)[0].tolist(), float(level), "REPLACE")
        s.vertex_group_mass = "pin"
        s.pin_stiffness = 1.0
    c.collision_quality = 4
    c.distance_min = gap
    c.use_self_collision = own
    c.self_distance_min = gap * 0.8
    c.self_friction = 5
    mod.point_cache.frame_start, mod.point_cache.frame_end = 1, frames
    scene.frame_start, scene.frame_end = 1, frames
    for k in range(1, frames + 1):
        scene.frame_set(k)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ev.to_mesh()
    out = stage.to_game(stage.points_of(me))
    ev.to_mesh_clear()
    for o in (ob, *colliders):
        bpy.data.objects.remove(o)
    return out


def borders(f):
    """Edges with a face on one side only."""
    e = np.vstack([f[:, [k, (k + 1) % f.shape[1]]] for k in range(f.shape[1])])
    key = np.sort(e, 1)
    _, first, count = np.unique(key, axis=0, return_index=True, return_counts=True)
    return e[first[count == 1]]


def thicken(v, f, thick):
    """Two sides and a rim. `thick` is a number, or one for each point."""
    n = normals(v, f)
    k = len(v)
    half = (np.broadcast_to(thick, k) / 2)[:, None]
    b = borders(f)
    rim = np.stack([b[:, 1], b[:, 0], b[:, 0] + k, b[:, 1] + k], 1)
    return np.concatenate([v + n * half, v - n * half]), np.concatenate([f, f[:, ::-1] + k, rim])


def distance_to_edge(v, f, far=0.12):
    """Metres from every point to the nearest open edge, along the cloth."""
    d = np.full(len(v), far)
    d[np.unique(borders(f))] = 0
    e = edges_of(f)
    long = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
    for _ in range(60):
        a = np.minimum(d[e[:, 0]], d[e[:, 1]] + long)
        b = np.minimum(d[e[:, 1]], d[e[:, 0]] + long)
        new = d.copy()
        np.minimum.at(new, e[:, 0], a)
        np.minimum.at(new, e[:, 1], b)
        if np.allclose(new, d):
            break
        d = new
    return d
