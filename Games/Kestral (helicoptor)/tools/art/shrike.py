import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
# The player's machine: a low-visibility special-operations helicopter in the spirit of the
# modified Black Hawks used on night raids - matte charcoal paint, blacked-out glass, an
# conventional tail rotor, a refuelling probe, FLIR ball, cabin windows, Hellfire launchers and door guns.
# x right, y forward, z up, metres.  Gameplay nodes kept: hull, turret, gun, sight, rotor, blades,
# tail, tailblades, canopy, frames, crew, lights.
stealth = material('stealth', [(0.027, 0.031, 0.037), (0.042, 0.047, 0.054), (0.018, 0.020, 0.024)], 0.45, 0.28, 0.3, 0.38, 0.46, 0.9, bare=(0.26, 0.27, 0.29), panel_size=(1.5, 0.85))
graphite = material('graphite', [(0.042, 0.045, 0.052), (0.026, 0.028, 0.032)], 0.43, 0.42, 0.3, 0.4, 0.7, 1.0)
blade = material('blade', [(0.022, 0.026, 0.032)], 0.5, 0.0, 0.09, 0.14)
gun = material('gunmetal', [(0.055, 0.058, 0.064)], 0.36, 0.85, 0.35, 0.5)
steel = material('steel', [(0.30, 0.31, 0.32)], 0.3, 0.95, 0.2, 0.55)
rubber = material('rubber', [(0.014, 0.014, 0.016)], 0.88, 0.0, 0.0, 0.7)
seat = material('seat', [(0.03, 0.03, 0.033)], 0.9, 0.0, 0.0, 0.6)
sooty = material('sooty', [(0.038, 0.033, 0.03)], 0.75, 0.6, 0.3, 1.0)
glass = simple('glass', (0.10, 0.25, 0.39), 0.06, 0.55, 0, 0.96)
glint = simple('glass_glint', (0.62, 0.77, 0.9), 0.12, 0.35, 0, 0.82)
trim = material('trim', [(0.082, 0.086, 0.094), (0.058, 0.061, 0.068)], 0.38, 0.68, 0.28, 0.45)
red, green, lamp = simple('lamp_red', (1, 0.05, 0.02), 0.3, 0, 6), simple('lamp_green', (0.05, 1, 0.25), 0.3, 0, 6), simple('lamp_white', (1, 0.95, 0.8), 0.3, 0, 6)
eye = simple('lens', (0.05, 0.02, 0.06), 0.04, 0.6)

def ring(y, wt, zt, wc, zc, wb, zb, crown=0.04):
    # rounded shoulders, a narrower keel and a hard chine: an airframe, not a slab-sided hull
    r = [(0, y, zt + crown * wt), (wt * .75, y, zt - .07), (wt * .97, y, zt - .17), (wc, y, zc + .08), (wc * .97, y, zc - .10),
         (wc * .9, y, zb + .26), (wb, y, zb), (0, y, zb - .02)]
    return r + [(-x, a, b) for x, a, b in reversed(r[1:-1])]
S = [(5.72, .05, .19, .05, .02, .06, -.06), (5.3, .24, .48, .38, .16, .18, -.30), (4.65, .50, .74, .72, .28, .40, -.58),
     (3.85, .70, .94, .92, .36, .56, -.78), (3.2, .79, 1.03, 1.00, .40, .64, -.88), (2.8, .89, 1.48, 1.02, .44, .70, -.96),
     (2.1, .95, 1.60, 1.04, .48, .74, -1.00), (1.0, 1.00, 1.65, 1.04, .50, .74, -1.02), (-.4, 1.00, 1.66, 1.04, .50, .74, -1.02),
     (-1.6, .97, 1.63, 1.01, .50, .72, -1.00), (-2.7, .86, 1.54, .92, .52, .66, -.94), (-3.3, .70, 1.42, .76, .54, .60, -.84),
     (-4.7, .46, 1.26, .52, .55, .42, -.64), (-6.2, .31, 1.10, .35, .54, .28, -.38), (-7.6, .22, .98, .24, .52, .20, -.18),
     (-8.45, .13, .86, .14, .50, .12, -.02)]
hull = Part('hull', bevel=0.022, segments=2)
hull.loft([ring(*s) for s in S], stealth)

# twin engine nacelles flanking the rotor mast, with bright intake lips, cowling bands and exhaust nozzles
n = [(2.08, .10, .10), (1.82, .23, .23), (1.25, .29, .30), (0.3, .30, .31), (-.7, .30, .30), (-1.6, .27, .26), (-2.2, .21, .21), (-2.5, .16, .17)]
hull.loft([[(.86 + w * math.cos(i * math.pi / 5), y, 1.64 + h * math.sin(i * math.pi / 5)) for i in range(10)] for y, w, h in n], stealth, True, smooth=True)
hull.tube((.86, 2.04, 1.64), (.86, 2.27, 1.64), .19, trim, .165, 16, True, hollow=(.76, .05), inner=sooty)
hull.ball((.86, 2.26, 1.64), .055, gun, seg=8, mirror=True)
for yy, w in ((1.0, .318), (.1, .34), (-1.0, .33), (-1.8, .29)):
    hull.tube((.86, yy - .03, 1.64), (.86, yy + .03, 1.64), w, trim, w, 16, True)
hull.tube((.86, -2.25, 1.64), (.91, -2.66, 1.8), .165, graphite, .14, 14, True, hollow=(.82, .16), inner=sooty)
hull.tube((.87, -2.4, 1.72), (.9, -2.55, 1.77), .2, trim, .18, 14, True, hollow=(.6, .02), inner=graphite)
hull.loft([[(x * w, y, 1.66 + z * h) for x, z in ((-1, 0), (1, 0), (1, .5), (.55, 1), (-.55, 1), (-1, .5))] for y, w, h in ((1.8, .3, .08), (1.05, .42, .22), (-1.2, .45, .22), (-2.05, .3, .08))], stealth, smooth=True)
hull.tube((0, -.2, 1.7), (0, -.2, 1.86), .2, gun, .17, 16)
# SATCOM dome, blade antennas and wires
hull.ball((0, -2.1, 1.61), .33, graphite, (1, 1.85, .55), 14)
for x, y, z, w in ((.52, .1, 1.68, .1), (-.52, -.55, 1.66, .12), (.28, -2.95, 1.3, .08)):
    hull.box((x, y, z), (w, .34, .05), graphite, (0, 0, .18))
hull.tube((.46, -2.4, 1.55), (.56, -4.7, 2.7), .014, gun, .006, 6).tube((-.42, -2.7, 1.52), (-.55, -5.3, 2.45), .012, gun, .006, 6)
# rescue hoist over the right door
hull.tube((.62, 1.95, 1.64), (1.16, 1.78, 1.9), .035, graphite, .03, 10).tube((1.16, 1.5, 1.74), (1.16, 1.84, 1.74), .12, gun, .11, 14).tube((1.16, 1.86, 1.74), (1.16, 1.9, 1.72), .09, graphite, .08, 12)
hull.tube((1.12, 1.8, 1.72), (1.2, 1.76, .93), .008, steel, .008, 6).ball((1.2, 1.76, .9), .055, graphite, seg=10)
# nose: radome bump, pitots, retractable refuelling probe
hull.ball((0, 4.2, .78), .15, graphite, (1, 1.5, .55), 14)
hull.tube((.36, 5.3, .33), (.46, 6.0, .32), .012, steel, .008, 6, True).tube((-.33, 5.35, .28), (-.39, 5.85, .26), .011, steel, .007, 6)
hull.tube((.42, 4.92, .28), (.50, 6.55, .30), .022, steel, .018, 8).tube((.50, 6.55, .30), (.50, 6.78, .315), .038, graphite, .03, 10, hollow=(.72, .08), inner=gun)
hull.box((.43, 4.78, .28), (.16, .28, .22), graphite)
# cabin rails, handles, steps, boarding stirrups
hull.tube((1.025, 2.75, 1.5), (1.025, -2.45, 1.43), .022, gun, .02, 8, True)
for y in (.4, -1.2):
    hull.box((1.025, y, .4), (.035, .24, .06), gun, mirror=True)
    hull.box((1.02, y - .25, -.86), (.17, .56, .08), stealth, (0, .22, 0), mirror=True)
for k in range(3):
    hull.tube((1.04, 1.0 - k * .18, -.74), (1.04, .98 - k * .18, -1.0), .016, steel, .016, 8, True)
# flare / chaff packs along the boom
for y in (-3.8, -4.35, -4.9):
    hull.box((.47, y, .3), (.07, .16, .17), graphite, mirror=True)
# stub wings carrying quad Hellfire launchers (no torpedo-shaped slung tanks)
hull.loft([[(x, y0 + (y1 - y0) * a, z + b * t) for a, b in ((0, 0), (.3, 1), (.75, .85), (1, 0), (.75, -.7), (.3, -.7))] for x, y0, y1, z, t in ((.72, -1.0, .72, -.04, .16), (2.3, -.6, .35, -.08, .085))], stealth, True, smooth=True)
# slim pylon and a 2x2 launcher box
hull.box((1.98, -.05, -.25), (.15, .9, .32), stealth, mirror=True, taper=(1, 1.05))
hull.box((2.02, .12, -.31), (.42, .72, .08), trim, mirror=True)
hull.box((2.02, .68, -.36), (.46, .07, .07), trim, mirror=True)
hull.box((2.02, -.43, -.36), (.46, .07, .07), trim, mirror=True)
hull.box((2.02, .14, -.55), (.08, .52, .3), trim, mirror=True)
for xx in (1.85, 2.19):
    for zz in (-.71, -.38):
        hull.tube((xx, -.7, zz), (xx, .74, zz), .085, trim, .078, 14, True)
        hull.tube((xx, -.7, zz), (xx, -.82, zz), .102, graphite, .095, 14, True, hollow=(.72, .02), inner=sooty)
        hull.box((xx, -.77, zz), (.27, .16, .27), gun, mirror=True)
        hull.ball((xx, .74, zz), .075, gun, (.7, 1.6, .7), 10, True)
        hull.tube((xx, .61, zz), (xx, .7, zz), .09, gun, .08, 12, True)
# door guns on both sides: pintle, receiver, ammo box and a six-barrel gun
hull.tube((.93, .38, 1.54), (1.12, .36, 1.32), .025, gun, .025, 8, True).box((1.13, .34, 1.27), (.09, .5, .24), gun, mirror=True)
hull.box((1.12, .16, 1.05), (.25, .4, .3), stealth, mirror=True).tube((1.12, .3, 1.28), (1.24, .76, 1.24), .02, steel, .02, 8, True)
for k in range(6):
    ox, oz = .03 * math.cos(k * math.pi / 3), .03 * math.sin(k * math.pi / 3)
    hull.tube((1.24 + ox, .7, 1.24 + oz), (1.34 + ox, 1.95, 1.2 + oz), .011, gun, .011, 6, True)
hull.box((1.28, 1.28, 1.22), (.14, .06, .14), gun, mirror=True)
# main gear and tail wheel
hull.tube((.44, 1.76, -.76), (1.12, 1.5, -1.4), .095, trim, .065, 10, True).tube((.52, 2.08, -.72), (1.12, 1.5, -1.32), .042, steel, .042, 8, True)
hull.box((.96, 1.5, -1.07), (.1, .66, .32), stealth, (.16, .28, 0), mirror=True)
hull.box((.86, 1.5, -1.12), (.08, .52, .2), trim, (.16, .28, 0), mirror=True)
hull.wheel((1.2, 1.48, -1.55), .44, .3, rubber, trim, True)
hull.tube((1.36, 1.48, -1.55), (1.39, 1.48, -1.55), .15, steel, .15, 14, True)
hull.tube((1.2, 1.34, -1.55), (1.2, 1.25, -1.15), .032, steel, .032, 8, True)
hull.tube((0, -6.42, .18), (0, -6.9, -.38), .035, gun, .03, 8).wheel((0, -6.95, -.43), .18, .1, rubber, gun)
# tail pylon, stabiliser and tail bumper
fin = lambda y0, y1, z0, z1, sweep, t0, t1, m: hull.loft([[(t * x, yb + (yt - yb) * k, z) for x, k in ((0, 0), (1, .3), (.6, 1), (-.6, 1), (-1, .3))] for z, yt, yb, t in ((z0, y1, y0, t0), (z1, y1 - sweep, y0 - sweep * .72, t1))], m)
fin(-8.8, -6.9, .28, 3.74, 1.05, .09, .038, stealth)
hull.loft([[(x, y0 + (y1 - y0) * a, .46 + b * t) for a, b in ((0, 0), (.35, 1), (1, .3), (1, -.3), (.35, -1))] for x, y0, y1, t in ((-1.55, -6.85, -6.3, .022), (0, -7.08, -6.15, .06), (1.55, -6.85, -6.3, .022))], stealth, smooth=True)
hull.box((1.57, -6.58, .56), (.035, .62, .4), stealth, mirror=True)
hull.tube((0, -8.85, .22), (0, -9.14, .2), .025, gun, .02, 8).ball((0, -9.15, .2), .035, graphite, seg=8)
# conventional four-blade tail rotor on the left of a swept vertical fin (not an airboat fan)
hull.box((-.16, -7.95, 1.94), (.36, .56, .6), stealth).box((-.19, -7.75, 2.1), (.36, .5, .24), trim, (.3, 0, 0)).tube((-.04, -7.95, 1.94), (-.2, -7.95, 1.94), .19, trim, .17, 16)
h = hull.done()

# glass: cockpit cupola over the open cockpit, plus blacked-out cabin glass (kept in `canopy`)
C = [(4.55, .48, .86, .06, .77), (4.32, .55, .99, .11, .80), (4.1, .64, 1.20, .20, .86), (3.86, .71, 1.31, .25, .915), (3.62, .78, 1.42, .30, .97), (3.38, .84, 1.47, .33, 1.015), (3.15, .88, 1.52, .36, 1.06), (2.98, .90, 1.54, .38, 1.23), (2.78, .92, 1.56, .40, 1.44)]
def bow(y, w, top, flat, sill):
    m = sill + (top - sill) * .62
    r = [(w, y, sill), (w * .96, y - .03, m), (flat * .95, y - .05, top)]
    return r + [(-a, b, c) for a, b, c in reversed(r)]
rings = [bow(*c) for c in C]
can = Part('canopy', bevel=0); can.loft(rings, glass, closed=False, smooth=True)
WIN = [(1.85, 1.04, 1.14, .54), (.55, 1.08, 1.14, .54), (-.82, 1.08, 1.14, .54), (-2.0, .86, 1.12, .5)]
for y, ln, zc, hh in WIN:
    can.box((.977, y, zc), (.03, ln, hh), glass, (0, 0, 0), mirror=True)
    # long diagonal sky reflection streak on each pane
    can.box((.997, y - .1, zc + .12), (.012, ln * .62, .085), glint, (.42, 0, 0), mirror=True)
    can.box((.997, y + .22, zc - .09), (.012, ln * .22, .04), glint, (.42, 0, 0), mirror=True)
# sliding cabin door window panes and their seals
for y, ln in ((1.78, .92), (-.28, .92)):
    can.box((.986, y, 1.03), (.024, ln, .3), glass, (0, 0, 0), mirror=True)
c = can.done()
# frames along every pane edge, the centre windshield post, cabin window frames and wipers
fr = Part('frames', bevel=0.006, segments=1)
def bar(a, b, r=.02): fr.tube(a, b, r, trim, r, 6)
for j, r in enumerate(rings):
    for a, b in zip(r[:-1], r[1:]): bar(a, b, .026 if j in (0, 3) else .017)
    if j:
        for i in range(6): bar(rings[j - 1][i], r[i], .024 if i in (0, 5) else .015)
for j in range(len(rings) - 1):
    a = ((rings[j][2][0] + rings[j][3][0]) / 2, (rings[j][2][1] + rings[j][3][1]) / 2, (rings[j][2][2] + rings[j][3][2]) / 2)
    b = ((rings[j + 1][2][0] + rings[j + 1][3][0]) / 2, (rings[j + 1][2][1] + rings[j + 1][3][1]) / 2, (rings[j + 1][2][2] + rings[j + 1][3][2]) / 2)
    bar(a, b, .028)
for y, ln, zc, hh in WIN:
    for z in (zc - hh / 2, zc + hh / 2):
        fr.box((.992, y, z), (.04, ln + .08, .042), trim, mirror=True)
    for yy in (y - ln / 2, y + ln / 2):
        fr.box((.992, yy, zc), (.04, .04, hh + .07), trim, mirror=True)
for y, ln in ((1.78, .92), (-.28, .92)):
    fr.box((1.0, y, 1.185), (.03, ln + .06, .034), trim, mirror=True).box((1.0, y, .875), (.03, ln + .06, .034), trim, mirror=True)
    for yy in (y - ln / 2, y + ln / 2): fr.box((1.0, yy, 1.03), (.03, .032, .35), trim, mirror=True)
for yy in (2.34, -.28, -1.55):
    fr.box((1.015, yy, .98), (.03, .042, 1.24), trim, mirror=True)
for yy in (1.4, -1.2, -2.1):
    fr.box((.992, yy, .3), (.06, .24, .036), steel, mirror=True)
fr.box((.33, 4.19, 1.26), (.03, .36, .025), gun, (.98, .2, .15), mirror=True)
fr.box((-.25, 4.2, 1.2), (.03, .3, .025), gun, (.98, -.2, -.15))
f = fr.done()

# two pilots side by side: dark helmets, visor hints, seats, headrests; instrument coaming
crew = Part('crew', bevel=0)
for x in (-.38, .38):
    crew.ball((x, 3.42, 1.12), .15, graphite, (1, 1.1, 1.05), 14).ball((x, 3.45, 1.09), .11, eye, (1, 1, .7), 12).ball((x, 3.4, .72), .22, seat, (1, .7, 1.1), 12)
    crew.box((x, 3.12, .88), (.3, .1, .5), seat)
    crew.box((x, 3.5, .42), (.3, .34, .1), seat)
crew.box((0, 4.07, .75), (1.02, .16, .3), graphite, (-.32, 0, 0))
cr = crew.done()

# chin turret: sensor housing and a 20 mm cannon with thermal sleeve and muzzle brake
t = Part('turret', (0, 3.45, -.96), h, 0.01)
t.tube((0, 3.45, -.88), (0, 3.45, -1.02), .22, graphite, .19, 18).box((0, 3.36, -1.13), (.34, .64, .2), stealth, (0, 0, 0), (1.1, 1))
to = t.done()
g = Part('gun', (0, 3.5, -1.19), to, 0.006, 1)
g.box((0, 3.34, -1.19), (.24, .6, .22), gun).tube((0, 3.64, -1.19), (0, 5.22, -1.19), .042, steel, .03, 12)
g.tube((0, 4.02, -1.19), (0, 4.46, -1.19), .072, gun, .064, 12).tube((0, 5.02, -1.19), (0, 5.28, -1.19), .062, gun, .062, 12, hollow=(.6, .12), inner=gun)
g.box((0, 4.3, -1.27), (.12, .5, .04), graphite).box((0, 3.9, -1.07), (.08, .3, .08), graphite)
go = g.done()

# FLIR ball under the nose with its gimbal and windows
e = Part('sight', (0, 4.78, -.5), h, 0.008)
e.ball((0, 4.78, -.5), .22, graphite, (1.05, 1, 1), 20).box((0, 4.78, -.26), (.2, .26, .18), gun)
e.tube((.05, 4.94, -.46), (.05, 5.045, -.46), .06, gun, .055, 14, hollow=(.86, .02), inner=eye).tube((-.07, 4.92, -.58), (-.07, 4.98, -.58), .045, gun, .04, 12, hollow=(.82, .02), inner=eye)
eo = e.done()

# rotors: four swept blades with grips and pitch links
HUB = (0, -.2, 2.02)
r = Part('rotor', HUB, h, 0.008)
r.tube((0, -.2, 1.83), (0, -.2, 2.21), .16, gun, .13, 18).tube((0, -.2, 2.19), (0, -.2, 2.35), .24, graphite, .17, 18)
r.tube((0, -.2, 2.3), (0, -.2, 2.41), .06, steel, .05, 12).tube((0, -.2, 1.71), (0, -.2, 1.8), .28, steel, .27, 20)
bl = Part('blades', HUB, h, 0)
for k in range(4):
    a = k * math.pi / 2; ca, sa = math.cos(a), math.sin(a)
    P = lambda d, w, z: (HUB[0] + d * ca - w * sa, HUB[1] + d * sa + w * ca, HUB[2] + z)
    r.tube(P(.14, 0, -.03), P(.96, 0, -.02), .062, gun, .05, 10).tube(P(.3, .17, -.31), P(.43, .1, -.03), .016, steel, .016, 6).tube(P(.62, .1, -.24), P(.75, .08, -.02), .012, gun, .01, 6)
    r.add([P(.58, -.13, -.02), P(1.05, -.13, -.02), P(1.05, .14, -.02), P(.58, .14, -.02), P(.58, -.13, -.09), P(1.05, -.13, -.09), P(1.05, .14, -.09), P(.58, .14, -.09)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], gun)
    swe = lambda d: -0.32 * max(0.0, (d - 5.95) / .9) ** 1.55
    prof = lambda d, chord, tw, droop: [P(d, chord * x + swe(d), droop + t * chord + tw * x * chord) for x, t in ((-.32, 0), (-.18, .06), (.15, .05), (.68, 0), (.15, -.035), (-.18, -.05))]
    bl.loft([prof(d, c, tw, dr) for d, c, tw, dr in ((.98, .44, .16, .035), (1.35, .52, .15, .035), (2.6, .58, .12, .04), (4.2, .57, .08, .05), (5.6, .54, .05, .07), (6.2, .51, .035, .085), (6.55, .43, .03, .095), (6.83, .2, .025, .108))], blade, smooth=True)
    bl.loft([prof(d, c, tw, dr) for d, c, tw, dr in ((5.92, .54, .042, .078), (6.22, .51, .034, .087))], graphite, smooth=True, caps=False)
# conventional tail rotor: hub and four blades in the vertical plane on the left of the fin
TRC = (-.4, -7.95, 1.94)
tr = Part('tail', TRC, h, 0.004, 1)
tr.tube((-.06, -7.95, 1.94), (-.4, -7.95, 1.94), .15, trim, .125, 16).ball((-.4, -7.95, 1.94), .125, steel, (.5, 1, 1), 14).box((-.42, -7.95, 1.94), (.06, .5, .5), steel, (.45, 0, 0))
tb = Part('tailblades', TRC, h, 0)
for k in range(4):
    a = k * math.pi / 2 + math.pi / 4; ca, sa = math.cos(a), math.sin(a)
    Q = lambda d, w, x: (-.4 + x, -7.95 + d * ca - w * sa, 1.94 + d * sa + w * ca)
    tb.loft([[Q(d, c * u, t * c + .09 * u * c) for u, t in ((-.35, 0), (0, .08), (.65, 0), (0, -.08))] for d, c in ((.08, .1), (.32, .26), (1.28, .26), (1.6, .1))], blade, smooth=True)
    tb.loft([[Q(d, c * u * 1.03, t * c * 1.1 + .09 * u * c) for u, t in ((-.35, 0), (0, .08), (.65, 0), (0, -.08))] for d, c in ((1.33, .26), (1.47, .26))], trim, smooth=True, caps=False)
    tb.loft([[Q(d, -.36 * c, -.01) for d, c in ((.26, .26), (1.5, .24))], [Q(d, -.29 * c, -.055) for d, c in ((1.5, .24), (.26, .26))]], steel, smooth=True, caps=False)
ro, bo, tro, tbo = r.done(), bl.done(), tr.done(), tb.done()
lights = Part('lights', bevel=0)
lights.ball((2.36, .32, -.13), .04, green, seg=10).ball((-2.36, .32, -.13), .04, red, seg=10).ball((0, -8.68, 3.78), .045, lamp, seg=10).ball((0, .1, -1.04), .06, red, seg=10).ball((.62, 4.2, -.78), .075, lamp, seg=12).ball((0, 6.78, .315), .055, red, seg=10)
li = lights.done()
if 'quick' not in args:
    bake('shrike', [h, f, cr, to, go, eo, ro, bo, tro, tbo], 2048)
else: show()
if args and args[0].endswith('.png'): preview(args[0], [(12.8, 13.6, 5.2), (-12.4, -15, 6.2)], target=(0, -1.6, .35))
if 'quick' not in args: export('shrike', 88)
