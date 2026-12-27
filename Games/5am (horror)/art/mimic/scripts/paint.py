"""paint.py
@version 3.0.0

Colours, as linear light, and how wet everything is. One function for each stuff the
two bodies are made of. They look only at where a point is, so a high-resolution
sculpt gets them point by point; `material` adds the finest grain on top.
"""
import bpy
import numpy as np

from noise import between, cells, fbm, mix, perlin, ridge
from skeleton import V
from true_form import FLESH, FUNGUS, GUM, HIDE, INNER, SKIN, TOOTH, WOOD


def hexc(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def ramp(t, *stops):
    """Colours along 0 to 1: (0, '#112233'), (0.5, '#445566'), ..."""
    x = [s[0] for s in stops]
    c = np.array([hexc(s[1]) for s in stops])
    return np.stack([np.interp(t, x, c[:, k]) for k in range(3)], 1)


def giant(v, n, m):
    """Bark, bare fibre, moss, gums and wood."""
    grain, crack, on, plate, mat, calm = (m[k] for k in ("grain", "crack", "on", "plate", "mat", "calm"))
    big, mid, fine = fbm(v * 1.9, 3), fbm(v * 7.0, 3), fbm(v * 30.0, 3)
    bark = ramp(between(0.25, 0.75, big * 0.6 + plate * 0.4), (0, "#3a3029"), (0.5, "#51453b"), (1, "#6a5d50"))
    bark *= (0.72 + 0.56 * fine)[:, None]
    lichen = between(0.60, 0.70, fbm(v * 9 + 4, 3)) * on * between(-0.2, 0.6, n[:, 1] + 0.4 * n[:, 2])
    bark = mix(bark, hexc("#7d8267") * (0.7 + 0.6 * fine)[:, None], lichen * 0.65)
    streak = fbm(grain * V(26, 1.6, 26), 3)
    raw = ramp(between(0.2, 0.8, streak), (0, "#241510"), (0.45, "#41271b"), (0.8, "#5b3a28"), (1, "#7a5138"))
    leather = ramp(between(0.25, 0.75, mid), (0, "#2b211c"), (1, "#453830"))
    raw = mix(raw, leather, calm)
    col = mix(raw, bark, on)
    moss = between(0.15, 0.8, n[:, 1] + (fine - 0.5) * 1.2) * between(0.47, 0.60, fbm(v * 3.1 + 2, 3)) * (1 - calm * 0.6)
    moss = np.maximum(moss, between(0.55, 0.72, fbm(v * 5 + 30, 3)) * between(0.8, 0.1, v[:, 1]))  # wet feet
    moss *= mat == HIDE
    col = mix(col, ramp(fine, (0.2, "#1d2610"), (0.8, "#43511f")), moss * 0.85)
    col *= (1 - 0.80 * crack)[:, None]
    wet = between(0.46, 0.62, fbm(grain * V(3, 0.8, 3) + 21, 3))
    rough = 0.80 - 0.10 * plate - 0.26 * wet * on
    rough = mix(0.42 - 0.12 * wet + 0.20 * calm, rough, on) + 0.25 * moss - 0.18 * crack * (1 - on)

    def lay(which, colour, r):
        k = mat == which
        col[k] = colour[k] if np.ndim(colour) > 1 else colour
        rough[k] = r[k] if np.ndim(r) else r

    wood = ramp(fbm(v * V(40, 9, 40), 3), (0.2, "#3a3027"), (0.6, "#5e5041"), (0.9, "#806c55"))
    lay(WOOD, wood * (1 - 0.6 * crack)[:, None], 0.78)
    gum = ramp(fbm(v * 26, 3), (0.2, "#170907"), (0.55, "#331310"), (0.85, "#4d231d"))
    lay(GUM, gum * between(-0.10, -0.34, v[:, 2])[:, None] ** 0.7 + hexc("#080303"), 0.16)
    lay(FLESH, ramp(fbm(v * 40, 3), (0.2, "#2f0d0a"), (0.8, "#6e2c21")), 0.20)
    lay(INNER, ramp(mid, (0.2, "#100b09"), (0.8, "#2a1e18")), 0.70)
    lay(SKIN, ramp(fbm(v * 45, 3), (0.2, "#4e4038"), (0.8, "#857562")), 0.38)
    rings = 0.5 + 0.5 * np.sin(np.hypot(v[:, 0] * 90, v[:, 2] * 90) + 5 * mid)
    lay(FUNGUS, mix(ramp(rings, (0, "#4b3520"), (0.6, "#8f7450"), (1, "#c2ad86")), hexc("#cbb994"), between(-0.2, -0.7, n[:, 1])) * (0.7 + 0.5 * fine)[:, None], 0.72)
    return np.clip(col, 0, 1), np.clip(rough, 0.08, 1), on * (1 - 0.7 * moss) + 0.5 * (mat == WOOD)


def tooth_colour(v, h, seed):
    n = fbm(v * 60 + seed * 40, 3)
    col = ramp(np.clip(h + (n - 0.5) * 0.5, 0, 1), (0, "#1d120b"), (0.30, "#433220"), (0.60, "#6f5f44"), (1, "#857859"))
    crack = between(0.05, 0.0, np.abs(perlin(v * V(120, 14, 120) + seed * 90)))
    col = mix(col, hexc("#3a2818"), crack * 0.55) * (0.62 + 0.5 * seed)
    return col, np.full(len(v), 0.26) + 0.2 * (1 - h)


def coat(v, n, edge, thin, dirt=1.0, old=0.0):
    """Yellow rubberised cloth. `edge` is the distance to a torn or sewn edge, `thin`
    the height above ground where mud starts, `old` how long it has been in the forest."""
    big, mid, fine = fbm(v * 5, 3), fbm(v * 17, 3), fbm(v * 70, 3)
    col = ramp(between(0.2, 0.8, big), (0, "#7f5f1c"), (0.5, "#957126"), (1, "#a6873b"))
    col = mix(col, hexc("#a39361"), between(0.52, 0.72, fbm(v * 8 + 4, 3)) * 0.35)  # rubbed pale
    col = mix(col, hexc("#5a4116"), between(0.50, 0.75, fbm(v * V(12, 5, 12) + 30, 4)) * (0.35 + 0.45 * old))
    stain = between(0.56, 0.70, fbm(v * V(9, 2.2, 9) + 60, 4))
    col = mix(col, hexc("#2c2214"), stain * (0.25 + 0.5 * old))
    mud = between(thin + 0.42, thin, v[:, 1] + (mid - 0.5) * 0.45) * dirt
    col = mix(col, ramp(fine, (0.2, "#1f160e"), (0.8, "#43331f")), mud * 0.88)
    if edge is not None:
        col = mix(col, hexc("#2e2011"), between(0.035, 0.0, edge + (fine - 0.5) * 0.03) * (0.35 + 0.5 * old))
    crackle = between(0.10, 0.0, cells(v * 55)[0]) * between(0.5, 0.7, big) * 0.45
    col = mix(col, hexc("#4b3a1a"), crackle * (0.4 + 0.6 * old))
    rough = 0.30 + 0.16 * mid + 0.45 * mud + 0.18 * old + 0.15 * stain
    return np.clip(col, 0, 1), np.clip(rough, 0.1, 1)


def skin(local):
    """The face and hands: pale, damp, bruised, with the veins too near the surface.
    `local` is in the face's own metres, before it is made larger."""
    n = fbm(local * 45, 3)
    col = ramp(n, (0.25, "#7f7567"), (0.5, "#968a7a"), (0.8, "#a89c89"))
    col = mix(col, hexc("#7d6468"), between(0.50, 0.72, fbm(local * 22 + 7, 3)) * 0.50)
    warp_ = local * 62 + 2.4 * np.stack([perlin(local * 38 + 9 * k) for k in range(3)], 1)
    vein = between(0.055, 0.0, np.abs(perlin(warp_)))
    col = mix(col, hexc("#565766"), vein * 0.42 * between(0.4, 0.6, fbm(local * 14 + 3, 2)))
    pores = fbm(local * 420, 2)
    col *= (0.90 + 0.2 * pores)[:, None]
    rough = 0.40 + 0.12 * (n - 0.5) + 0.10 * pores
    return col, rough


def face(local, mat, dirt=0.0):
    from face import EYE_AT
    col, rough = skin(local)
    grime = between(0.45, 0.70, fbm(local * V(26, 15, 26) + 12, 4)) * (0.25 + 0.55 * dirt)
    rim = between(0.045, 0.080, np.hypot(local[:, 0], local[:, 1] * 0.72 + 0.006))
    col = mix(col * (1 - 0.22 * dirt), hexc("#3a2f24"), np.clip(grime + rim * (0.35 + 0.5 * dirt), 0, 0.92))
    near = lambda at, size: np.linalg.norm((local - at) / size, axis=1)
    side = V(1, 1, 1)
    eyes = np.minimum(near(EYE_AT + V(0, -0.001, -0.012), V(0.0165, 0.0105, 0.016)), near((EYE_AT + V(0, -0.001, -0.012)) * V(-1, 1, 1), V(0.0165, 0.0105, 0.016)))
    col = mix(col, hexc("#5b4146"), between(1.75, 0.85, eyes) * 0.72)
    col = mix(col, hexc("#43282b"), between(1.02, 0.80, eyes) * 0.55)
    lips = near(V(0, -0.0605, -0.0830), V(0.0300, 0.0125, 0.0150))
    col = mix(col, hexc("#6b4f55"), between(1.15, 0.75, lips) * 0.70)
    nose = near(V(0, -0.0240, -0.0990), V(0.0150, 0.0130, 0.0140))
    col = mix(col, hexc("#7f5f5c"), between(1.3, 0.5, nose) * 0.35)
    run = between(0.0035, 0.0, np.abs(np.abs(local[:, 0]) - 0.0325 - 0.0022 * np.sin(local[:, 1] * 160))) * between(0.004, -0.004, local[:, 1]) * between(-0.075, -0.025, local[:, 1])
    col = mix(col, hexc("#1c1416"), run * 0.55)  # it has been leaking
    inner = mat == INNER
    col[inner] = hexc("#0b0607")
    rough = np.where(inner, 0.35, rough - 0.12 * between(1.2, 0.8, lips) - 0.12 * between(1.2, 0.8, eyes))
    return np.clip(col, 0, 1), np.clip(rough, 0.1, 1)


# ---------------------------------------------------------------- in Blender
def material(name, grit=0.0, size=60.0, stretch=(1, 1, 1), clear=0.0):
    """Shows the painted points. `grit` metres of relief finer than the sculpt."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    col, sur = nt.nodes.new("ShaderNodeAttribute"), nt.nodes.new("ShaderNodeAttribute")
    col.attribute_name, sur.attribute_name = "paint", "surface"
    split = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(sur.outputs["Color"], split.inputs[0])
    nt.links.new(col.outputs["Color"], p.inputs["Base Color"])
    nt.links.new(split.outputs[0], p.inputs["Roughness"])
    if clear:
        p.inputs["Coat Weight"].default_value = clear
        p.inputs["Coat Roughness"].default_value = 0.12
    if grit:
        geo, mapping = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = stretch
        a, bump = nt.nodes.new("ShaderNodeTexNoise"), nt.nodes.new("ShaderNodeBump")
        a.inputs["Scale"].default_value, a.inputs["Detail"].default_value = size, 5
        nt.links.new(geo.outputs["Object"], mapping.inputs[0])
        nt.links.new(mapping.outputs[0], a.inputs["Vector"])
        nt.links.new(a.outputs[0], bump.inputs["Height"])
        bump.inputs["Distance"].default_value = grit
        bump.inputs["Strength"].default_value = 1.0
        nt.links.new(bump.outputs[0], p.inputs["Normal"])
    # A second way out, for baking what is painted instead of how it is lit.
    glow, pick, mixer = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeMix"), nt.nodes.new("ShaderNodeMixShader")
    pick.data_type, pick.name = "RGBA", "pick"
    mixer.name = "mode"
    a_, b_, out_ = [s for s in pick.inputs if s.type == "RGBA"][0], [s for s in pick.inputs if s.type == "RGBA"][1], [s for s in pick.outputs if s.type == "RGBA"][0]
    pick.inputs[0].default_value = 0
    nt.links.new(col.outputs["Color"], a_)
    nt.links.new(sur.outputs["Color"], b_)
    nt.links.new(out_, glow.inputs[0])
    out = nt.nodes["Material Output"]
    mixer.inputs[0].default_value = 0
    nt.links.new(p.outputs[0], mixer.inputs[1])
    nt.links.new(glow.outputs[0], mixer.inputs[2])
    nt.links.new(mixer.outputs[0], out.inputs[0])
    return m


def mode(what):
    """'look', 'paint' or 'surface', for every material at once."""
    for m in bpy.data.materials:
        if m.node_tree and "mode" in m.node_tree.nodes:
            m.node_tree.nodes["mode"].inputs[0].default_value = 0 if what == "look" else 1
            m.node_tree.nodes["pick"].inputs[0].default_value = 1 if what == "surface" else 0
