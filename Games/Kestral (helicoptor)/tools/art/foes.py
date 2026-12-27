import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
# blender -b -P tools/art/foes.py -- <name> [preview.png] [quick]
which = args[0]
sand = lambda: material('hull', [(0.19, 0.145, 0.082), (0.105, 0.085, 0.055), (0.06, 0.052, 0.038)], 0.68, 0, 0.62, 0.72, 1.0, 0.78, bare=(0.28, 0.26, 0.22), panel_size=(0.9, 0.5))
grey = lambda: material('hull', [(0.075, 0.085, 0.095), (0.045, 0.052, 0.06)], 0.5, 0.05, 0.5, 0.6, 1.0, 0.5)
dark = material('dark', [(0.03, 0.031, 0.032)], 0.6, 0.25, 0.6, 0.5)
gunm = material('gunmetal', [(0.07, 0.072, 0.075)], 0.4, 0.85, 0.4, 0.5)
steel = material('steel', [(0.3, 0.31, 0.32)], 0.35, 0.95, 0.2, 0.7)
rubber = material('rubber', [(0.018, 0.018, 0.018)], 0.9, 0, 0, 1.0)
red = material('red', [(0.42, 0.028, 0.018)], 0.5, 0, 0.7, 0.6)
cloth = material('cloth', [(0.085, 0.077, 0.045), (0.052, 0.05, 0.03)], .93, 0, 0, .9)
sooty = material('sooty', [(0.045, 0.038, 0.034)], 0.75, 0.6, 0.3, 1.0)
eye = simple('lens', (0.3, 0.02, 0.01), 0.05, 0.4, 2.5)
lamp = simple('lamp_red', (1, 0.05, 0.02), 0.3, 0, 6)
glass = simple('glass', (0.03, 0.035, 0.038), 0.05, 0, 0, 0.7)
views, target, size, objs = [(6, 7.5, 3.8), (-6, -6, 4)], (0, 0, 1), 1024, []

def tracks(p, half, w, x, r=.34, n=7):
    """belts with links, and the wheels inside"""
    pts = []; L = half; top = r * 2.3
    path = [(L * .82, 0), (L, r * .9), (L * .97, top * .85), (L * .8, top), (-L * .82, top), (-L, top * .8), (-L * .98, r * .7), (-L * .8, 0)]
    m = len(path)
    for i in range(m):
        a, b = Vector(path[i]), Vector(path[(i + 1) % m]); d = b - a; k = max(1, round(d.length / .17)); ang = math.atan2(d.y, d.x)
        for j in range(k):
            q = a + d * ((j + .5) / k)
            p.box((x, q.x, q.y + .04), (w, d.length / k * .8, .075), rubber, (ang, 0, 0), mirror=True)
    p.loft([[(s, y, z + .06) for y, z in path] for s in (x - w * .42, x + w * .42)], rubber, True)
    for i in range(n):
        y = -L * .74 + i * (L * 1.48) / (n - 1)
        p.wheel((x + w * .1, y, r + .05), r * .92, w * .8, rubber, dark, True, 16)

def boar(launcher=None):
    hull = sand(); p = Part('hull', bevel=.02)
    tracks(p, 3.0, .46, 1.18)
    p.loft([[(-w, y, a), (w, y, a), (w2, y, .98), (w2, y, 1.3), (w3, y, b), (-w3, y, b), (-w2, y, 1.3), (-w2, y, .98)] for y, w, a, w2, w3, b in ((3.35, .8, .85, .9, .8, 1.1), (2.7, .95, .42, 1.45, 1.1, 1.52), (-2.9, .95, .4, 1.45, 1.15, 1.62), (-3.25, .9, .62, 1.4, 1.1, 1.5))], hull)
    # side skirts with ERA bricks and track-guard hinges
    for s in range(6):
        y = 2.15 - s * .85
        p.box((1.49, y, .98), (.06, .82, .44), hull, (0, .08, 0), mirror=True)
        p.box((1.52, y - .1, .96), (.05, .38, .2), hull, (0, .08, 0), mirror=True).box((1.52, y + .16, 1.17), (.05, .3, .16), hull, (0, .08, 0), mirror=True)
        p.box((1.51, y + .22, .78), (.06, .22, .1), gunm, mirror=True)
    # angled glacis ERA, tow shackles and the driver's hatch with periscopes
    for x in (-.64, -.22, .22, .64):
        p.box((x, 3.04, 1.34), (.36, .1, .17), hull, (.58, 0, 0), (.9, .9))
        p.box((x, 3.17, 1.215), (.36, .1, .16), hull, (.58, 0, 0), (.9, .9))
    for x in (.55,): p.box((x, 3.38, .94), (.13, .16, .2), dark, mirror=True).tube((x, 3.44, 1.01), (x, 3.58, .97), .032, steel, .03, 8, True)
    p.tube((-.55, 2.0, 1.48), (-.55, 2.0, 1.64), .29, hull, .27, 18).tube((-.55, 2.0, 1.63), (-.55, 2.0, 1.68), .3, hull, .28, 18)
    p.box((-.78, 2.02, 1.66), (.1, .16, .06), dark).box((-.5, 2.15, 1.66), (.1, .16, .06), dark).box((-.62, 2.3, 1.63), (.1, .16, .06), dark)
    p.box((-.25, 1.98, 1.57), (.1, .22, .08), gunm)
    # red "eyes" with brush-guard frames
    p.box((.95, 3.12, 1.24), (.24, .12, .16), dark, mirror=True).ball((.95, 3.19, 1.24), .07, eye, mirror=True)
    for x in (.8, 1.1): p.box((x, 3.16, 1.27), (.03, .22, .24), dark, mirror=True)
    p.box((.95, 3.18, 1.335), (.26, .16, .03), dark, mirror=True)
    # tow cable coiled along the left shoulder, stowage and straps
    p.tube((-1.31, 2.35, 1.53), (-1.31, -2.35, 1.53), .024, steel, .024, 8)
    p.tube((-1.27, 2.34, 1.56), (-1.27, -2.35, 1.56), .02, steel, .02, 8)
    for y in (1.7, .4, -1.1, -2.1): p.box((-1.3, y, 1.56), (.1, .08, .1), dark)
    p.box((-1.25, 1.65, 1.66), (.3, .72, .18), cloth, (.05, -.08, .12))
    p.box((-1.25, -1.35, 1.64), (.3, .55, .22), hull)
    p.box((-1.27, -1.85, 1.62), (.28, .42, .16), cloth)
    p.tube((1.26, 1.5, 1.64), (1.26, 2.42, 1.64), .105, cloth, .095, 12)
    p.box((1.25, 1.6, 1.75), (.25, .09, .05), dark).box((1.25, 2.25, 1.75), (.25, .09, .05), dark)
    p.box((1.25, .5, 1.62), (.26, .5, .28), hull)
    # engine deck louvres, fans, exhaust and antenna bases
    p.box((0, -2.35, 1.61), (1.45, .95, .06), dark)
    for k in range(6): p.box((0, -1.98 - k * .14, 1.645), (1.35, .05, .035), hull)
    for x in (-.82, .82):
        p.tube((x, -2.72, 1.6), (x, -2.72, 1.67), .25, hull, .24, 16, True)
        p.tube((x, -2.72, 1.64), (x, -2.72, 1.675), .21, dark, .21, 16, True, hollow=(.86, .02), inner=sooty)
    p.tube((1.22, -1.98, 1.57), (1.36, -2.72, 1.63), .12, sooty, .13, 14, True, hollow=(.8, .3), inner=sooty)
    p.box((1.26, -2.2, 1.7), (.34, .9, .08), hull)
    p.tube((-.95, -2.75, 1.62), (-1.08, -3.0, 3.1), .014, dark, .007, 6)
    p.tube((.92, -2.78, 1.62), (1.02, -3.02, 2.85), .012, dark, .006, 6)
    p.tube((-.95, -2.75, 1.62), (-.95, -2.75, 1.74), .045, dark, .04, 8).tube((.92, -2.78, 1.62), (.92, -2.78, 1.72), .04, dark, .035, 8)
    # rear plate: step, hooks and pioneer tools
    p.box((0, -3.26, 1.08), (1.35, .1, .34), hull).box((0, -3.31, .86), (1.1, .16, .1), dark)
    p.box((-.42, -3.31, 1.05), (.12, .1, .16), dark, mirror=True)
    p.tube((.98, -3.12, 1.3), (.98, -3.4, 1.24), .028, steel, .025, 8, True)
    p.tube((1.42, -3.02, 1.0), (1.42, -3.16, 1.0), .06, gunm, .05, 12, True)
    return p, hull

if which == 'boar':
    p, hull = boar(); h = p.done()
    t = Part('turret', (0, .1, 1.58), h, .02)
    t.loft([[(x * a, .1 + y * a, z) for x, y in ((-.62, 1.15), (.62, 1.15), (1.0, .3), (.95, -1.1), (-.95, -1.1), (-1.0, .3))] for z, a in ((1.58, .9), (1.72, 1.0), (2.14, .92), (2.24, .78))], hull)
    # mantlet, cheek ERA, smoke launchers
    t.box((0, 1.16, 1.93), (1.18, .18, .5), hull, (.1, 0, 0))
    for x in (-.52, -.3, 0, .3, .52): t.box((x, 1.255, 1.93), (.12, .02, .44), hull, (.1, 0, 0))
    t.box((.93, .45, 1.94), (.12, .78, .42), hull, (0, .12, 0), mirror=True)
    t.box((.97, -.38, 1.94), (.12, .8, .42), hull, (0, .12, 0), mirror=True)
    for k in range(3):
        t.tube((.93, .5 - k * .17, 1.98), (1.13, .54 - k * .17, 2.17), .048, gunm, .046, 10, True).tube((1.13, .54 - k * .17, 2.17), (1.17, .55 - k * .17, 2.21), .055, dark, .04, 10, True, hollow=(.8, .05), inner=sooty)
    # gunner's sight, commander's cupola and machine gun
    t.box((-.45, .35, 2.23), (.28, .32, .22), dark).ball((-.45, .5, 2.23), .075, eye).box((-.45, .44, 2.11), (.1, .06, .14), gunm)
    t.tube((-.2, -.2, 2.24), (-.2, -.2, 2.38), .29, hull, .27, 18).tube((-.2, -.2, 2.37), (-.2, -.2, 2.43), .31, hull, .28, 18)
    t.box((-.2, -.02, 2.32), (.12, .1, .08), dark).tube((-.2, -.02, 2.39), (-.2, -.02, 2.41), .05, dark, .045, 10)
    t.tube((.42, -.25, 2.12), (.42, -.25, 2.3), .27, hull, .25, 16).tube((.42, -.02, 2.38), (.42, .76, 2.38), .024, gunm, .02, 8).box((.42, -.08, 2.45), (.1, .34, .09), gunm)
    # bustle: box, rails, stowed tarp and jerry cans
    t.box((0, -1.42, 1.92), (1.28, .72, .42), dark)
    for x in (-.58, .58): t.tube((x, -1.12, 2.08), (x, -1.82, 2.1), .022, steel, .022, 6)
    t.tube((-.58, -1.82, 2.1), (.58, -1.82, 2.1), .022, steel, .022, 6)
    t.box((-.22, -1.35, 2.15), (.5, .46, .14), cloth)
    t.box((.36, -1.45, 2.17), (.22, .32, .3), hull).box((.36, -1.7, 2.17), (.22, .32, .3), hull)
    t.tube((.26, -1.38, 2.3), (.26, -1.7, 2.3), .022, dark, .018, 8)
    # antennas
    t.tube((-.55, -.85, 2.12), (-.7, -1.5, 3.35), .012, dark, .007, 6).tube((.4, -.8, 2.14), (.52, -1.08, 2.85), .012, dark, .007, 6)
    to = t.done(); g = Part('gun', (0, 1.0, 1.86), to, .008)
    g.box((0, 1.2, 1.86), (.46, .46, .34), hull, taper=(.8, .8)).box((0, 1.47, 1.86), (.22, .18, .26), gunm)
    g.tube((0, 1.32, 1.86), (0, 4.14, 1.88), .07, gunm, .058, 14)
    g.tube((0, 2.62, 1.87), (0, 3.02, 1.87), .101, gunm, .095, 16)
    g.tube((0, 4.02, 1.88), (0, 4.3, 1.88), .096, gunm, .096, 16, hollow=(.62, .12), inner=sooty)
    g.tube((0, 4.3, 1.88), (0, 4.38, 1.88), .108, gunm, .1, 16, hollow=(.62, .1), inner=sooty)
    for z in (1.94, 1.8): g.box((0, 4.34, z), (.24, .14, .03), gunm)
    g.tube((.19, 1.3, 1.97), (.19, 1.8, 1.97), .022, gunm, .018, 8).box((.19, 1.24, 1.97), (.09, .14, .09), dark)
    objs = [h, to, g.done()]
elif which == 'flak':
    p, hull = boar(); h = p.done()
    t = Part('turret', (0, -.1, 1.58), h, .02)
    t.loft([[(x * a, -.1 + y * a, z) for x, y in ((-.55, .95), (.55, .95), (.8, .2), (.8, -1.1), (-.8, -1.1), (-.8, .2))] for z, a in ((1.58, 1.0), (2.3, .95), (2.5, .75))], hull)
    t.tube((0, -.75, 2.45), (0, -.75, 2.85), .08, dark).loft([[(math.cos(a) * r, -.72 + d + abs(math.cos(a)) * r * .22, 3.12 + math.sin(a) * r * .55) for a in (i * math.pi / 8 for i in range(16))] for r, d in ((.12, .0), (.78, .16), (.8, .22), (.1, .08))], dark)
    t.box((0, .45, 2.55), (.34, .3, .3), dark).ball((0, .62, 2.55), .1, eye)
    to = t.done(); g = Part('gun', (0, .05, 2.12), to, .008)
    for x in (.98,):
        g.box((x, .0, 2.12), (.34, 1.2, .62), hull, mirror=True).box((x, -.5, 1.75), (.3, .5, .3), dark, mirror=True)
        for dx in (-.09, .09):
            for z in (2.0, 2.26):
                g.tube((x + dx, .55, z), (x + dx, 2.75, z), .034, gunm, .028, 10, True).tube((x + dx, 2.6, z), (x + dx, 2.85, z), .05, dark, .055, 10, True, hollow=(.6, .08), inner=sooty).tube((x + dx, .55, z), (x + dx, 1.2, z), .055, dark, .05, 10, True)
    objs = [h, to, g.done()]
elif which in ('sam', 'truck'):
    hull = sand(); p = Part('hull', bevel=.02)
    for y in ((3.1, 1.75, -1.6, -2.95) if which == 'sam' else (2.6, -1.3, -2.55)): p.wheel((1.08, y, .56), .56, .4, rubber, dark, True)
    L = 3.9 if which == 'sam' else 3.3
    p.box((0, 0, .92), (1.0, L * 2, .28), dark).box((1.05, .1, .82), (.42, 1.5, .5), dark, mirror=True)
    y0 = L - 1.9
    p.loft([[(-w, y, .95), (w, y, .95), (w, y, 1.75), (w * .9, y - s, 2.5), (-w * .9, y - s, 2.5), (-w, y, 1.75)] for y, w, s in ((L + .05, 1.2, .34), (y0, 1.22, 0))], hull)
    p.box((0, L - .08, 2.1), (1.9, .05, .58), glass, (.42, 0, 0)).box((1.17, L - .95, 2.08), (.03, .9, .5), glass, (0, -.13, 0), mirror=True)
    p.box((0, L + .1, 1.15), (2.3, .14, .34), dark).ball((.86, L + .17, 1.18), .1, eye, mirror=True)
    for k in range(5): p.box((0, L + .08, 1.42 + k * .07), (1.2, .05, .03), dark)
    p.tube((1.3, L - .4, 1.9), (1.5, L - .3, 2.3), .02, dark, mirror=True).box((1.52, L - .3, 2.2), (.05, .16, .34), dark, mirror=True)
    if which == 'truck':
        p.box((0, -1.35, 1.2), (2.4, 4.4, .16), hull)
        n = 9; rings = []
        for y in [.75 - i * .52 for i in range(9)]:
            q = .03 if round((.75 - y) / .52) % 2 else 0
            rings.append([(-1.2, y, 1.28), (1.2, y, 1.28), (1.2, y, 2.2), (.95 - q, y, 2.72 - q), (0, y, 2.9 - q), (-.95 + q, y, 2.72 - q), (-1.2, y, 2.2)])
        cloth = material('cloth', [(0.09, 0.085, 0.05), (0.06, 0.058, 0.035)], .95, 0, 0, .9)
        p.loft(rings, cloth); objs = [p.done()]
    else:
        p.box((0, 1.4, 1.5), (2.2, .9, 1.1), hull).box((0, -3.6, 1.2), (2.2, .4, .4), dark)
        h = p.done(); t = Part('turret', (0, -1.5, 1.2), h, .015)
        t.tube((0, -1.5, 1.06), (0, -1.5, 1.32), .95, dark, .9, 22).box((0, -1.5, 1.5), (1.5, 1.6, .4), hull).box((.72, -1.9, 1.9), (.14, .7, .7), dark, mirror=True)
        t.tube((-.9, -.65, 1.6), (-.9, -.65, 3.4), .06, dark).box((-.9, -.6, 3.4), (.9, .12, .6), dark, (.12, 0, 0)).box((-.9, -.52, 3.4), (.8, .04, .5), steel, (.12, 0, 0))
        to = t.done(); g = Part('gun', (0, -2.0, 1.95), to, .012)
        for x in (.36,):
            for z in (1.8, 2.45):
                g.box((x, -1.5, z), (.62, 4.2, .58), hull, mirror=True).box((x, .62, z), (.56, .05, .52), red, mirror=True).box((x, -3.62, z), (.5, .06, .46), sooty, mirror=True)
        for y in (-3.0, -1.6, -.2): g.box((0, y, 2.12), (1.42, .12, 1.32), dark)
        objs = [h, to, g.done()]; target = (0, 0, 1.4); views = [(7.5, 9, 4.5), (-7, -8, 5)]
elif which == 'boat':
    hull = material('hull', [(0.088, 0.103, 0.118), (0.056, 0.066, 0.078), (0.033, 0.039, 0.046)], .5, .12, .56, .66, 1.0, .62, bare=(0.28, .3, .32), panel_size=(1.15, .5))
    cloth = material('cloth', [(0.085, 0.077, 0.045), (0.052, 0.05, 0.03)], .93, 0, 0, .9)
    whitep = material('whitep', [(0.34, 0.34, 0.32), (0.24, 0.24, 0.23)], .55, 0, .5, .7, .6, .7)
    grn = simple('lamp_green', (0.05, 1, 0.25), .3, 0, 6); whtl = simple('lamp_white', (1, .95, .8), .3, 0, 6)
    p = Part('hull', bevel=.025)
    def ring(y, wt, zt, wc, zc, wb, zb):
        r = [(0, y, zt + .03), (wt, y, zt), (wc, y, zc + .05), (wc, y, zc - .05), (wb, y, zb), (0, y, zb - .06)]
        return r + [(-x, a, b) for x, a, b in reversed(r[1:-1])]
    S = [(8.16, .06, 2.3, .05, 1.94, .02, .64), (7.55, .55, 2.2, .4, 1.8, .16, .1), (6.25, 1.24, 2.03, .98, 1.53, .55, -.22), (4.2, 1.84, 1.85, 1.52, 1.28, 1.08, -.44), (1.0, 2.16, 1.64, 1.78, 1.08, 1.3, -.47), (-3.8, 2.13, 1.53, 1.78, 1.02, 1.3, -.45), (-6.3, 1.99, 1.53, 1.64, 1.02, 1.2, -.38), (-6.95, 1.86, 1.71, 1.54, 1.06, 1.12, -.3)]
    p.loft([ring(*s) for s in S], hull)
    def hw(y):
        for a, b in zip(S, S[1:]):
            if b[0] <= y <= a[0]:
                t = (a[0] - y) / (a[0] - b[0])
                return a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t
        return S[-1][1], S[-1][2]
    # anchor at the stem, bow bollards and a white bow light post
    p.box((0, 8.14, 2.02), (.22, .36, .16), dark)
    p.tube((0, 8.16, 1.98), (.02, 8.02, 1.82), .07, steel, .06, 8, True).box((.04, 7.79, 1.62), (.2, .22, .3), steel, (0, .15, 0))
    p.tube((0, 7.52, 1.62), (0, 7.2, 1.4), .028, steel, .028, 8)
    for x in (1,):
        p.tube((x * .62, 6.55, 1.98), (x * .62, 6.55, 2.2), .07, steel, .06, 12, True).box((x * .62, 6.66, 2.18), (.14, .1, .08), steel, mirror=True)
    p.tube((0, 6.95, 2.06), (0, 6.95, 2.32), .022, steel, .02, 8).box((0, 6.92, 2.12), (.16, .06, .06), steel)
    # life rails follow the sheer, with two rails a side
    posts = []
    for y in (6.95, 6.15, 5.25, 4.35, 3.45, 2.55, 1.65, .75, -.15, -1.05, -1.95, -2.85, -3.75, -4.65, -5.55):
        x, z = hw(y); x += .03; posts.append((x, y, z))
        p.tube((x, y, z - .02), (x, y, z + .66), .017, steel, .017, 6, True)
    for i in range(len(posts) - 1):
        a, b = posts[i], posts[i + 1]
        for dz in (.32, .64): p.tube((a[0], a[1], a[2] + dz), (b[0], b[1], b[2] + dz), .014, steel, .014, 6, True)
    # rubber fenders hung outboard from the rails
    for y in (3.6, 1.8, -.1, -2.0, -3.9, -5.3):
        x, z = hw(y); x += .11
        p.tube((x, y, z - .92), (x, y, z - .4), .105, rubber, .105, 12, True)
        p.tube((x - .03, y, z + .58), (x, y, z - .4), .008, dark, .008, 6, True)
        p.tube((x + .03, y + .08, z + .12), (x, y, z - .65), .008, dark, .008, 6, True)
    # bridge and cabin
    def cring(y, w, zr, zb=1.52):
        return [(-w * .9, y, zb), (-w, y, zb + .3), (-w * .97, y, zr - .06), (-w * .8, y, zr), (w * .8, y, zr), (w * .97, y, zr - .06), (w, y, zb + .3), (w * .9, y, zb)]
    C = [(3.15, .9, 1.72), (2.85, 1.16, 2.35), (2.55, 1.3, 2.92), (2.2, 1.36, 3.08), (1.15, 1.4, 3.16), (.2, 1.34, 3.12), (-.55, 1.24, 2.62), (-1.05, 1.14, 2.05), (-1.35, 1.03, 1.9)]
    p.loft([cring(*c) for c in C], hull)
    def cw(y):
        for a, b in zip(C, C[1:]):
            if b[0] <= y <= a[0]:
                t = (a[0] - y) / (a[0] - b[0]); return a[1] + (b[1] - a[1]) * t
        return C[-1][1]
    # wheelhouse glazing, mullions and doors
    p.box((0, 2.695, 2.64), (2.34, .045, .64), glass, (.485, 0, 0))
    for x in (-.72, 0, .72): p.box((x, 2.695, 2.64), (.075, .05, .67), hull, (.485, 0, 0))
    p.box((1.4, 1.35, 2.76), (.04, 1.3, .46), glass, mirror=True)
    for y in (.7, 1.35, 2.0): p.box((cw(y) + .01, y, 2.76), (.055, .08, .52), hull, mirror=True)
    p.box((cw(.7) + .005, .7, 2.3), (.05, .62, 1.05), dark, mirror=True)
    for y in (.4, 1.0): p.box((cw(y) + .01, y, 2.3), (.045, .05, 1.11), hull, mirror=True)
    p.box((cw(.7) + .02, .72, 2.55), (.02, .42, .22), glass, mirror=True)
    p.box((cw(.7) + .01, .72, 2.85), (.05, .64, .08), hull, mirror=True)
    # grab rails, roof rails, life-raft canisters, exhausts
    for y in (2.0, 1.2, .4): p.tube((1.06, y, 3.12), (1.06, y, 3.5), .014, steel, .014, 6, True)
    p.tube((1.06, 2.0, 3.47), (1.06, .4, 3.47), .013, steel, .013, 6, True)
    p.tube((1.12, 2.0, 3.16), (1.12, .4, 3.16), .012, steel, .012, 6, True)
    p.tube((1.02, -.45, 3.04), (1.02, -1.0, 3.0), .115, whitep, .115, 14, True).box((1.02, -.65, 3.13), (.24, .06, .08), dark, mirror=True)
    p.tube((.55, -.5, 3.0), (.78, -1.02, 3.56), .12, sooty, .14, 12, True).tube((.78, -1.02, 3.56), (.8, -1.08, 3.68), .15, gunm, .14, 12, True, hollow=(.8, .08), inner=sooty)
    for y in (1.4, .6, -.2): p.tube((1.1, y, 2.28), (1.34, y, 2.28), .02, steel, .02, 8, True)
    # bridge-roof kit: SATCOM dome, searchlight, radar mast and ESM mast
    p.tube((-.55, 1.3, 3.12), (-.55, 1.3, 3.2), .25, hull, .24, 16).ball((-.55, 1.3, 3.24), .28, whitep, (1, 1.15, .55), 16)
    p.tube((.85, .2, 3.16), (.85, .2, 3.4), .04, steel, .04, 8).tube((.85, .16, 3.42), (.85, .52, 3.42), .1, dark, .11, 14, True, hollow=(.82, .06), inner=whtl).box((.72, .12, 3.42), (.08, .12, .08), steel)
    p.tube((0, -.45, 3.1), (0, -.65, 4.85), .07, dark, .04, 10).box((0, -.62, 4.25), (2.1, .12, .14), dark).tube((0, -.68, 4.62), (0, -.68, 4.78), .17, gunm, .15, 16).box((0, -.68, 4.85), (1.55, .16, .2), hull)
    p.box((-.4, -.64, 4.66), (.24, .24, .14), dark, (.1, 0, 0)).box((.45, -.64, 4.66), (.24, .24, .14), dark, (.1, 0, 0))
    p.tube((0, -.65, 4.85), (0, -.72, 5.3), .015, dark, .008, 6).ball((0, -.72, 5.32), .035, dark, seg=8)
    p.tube((-.95, .55, 3.14), (-1.05, .45, 4.1), .022, dark, .012, 8).box((-.98, .5, 3.78), (.7, .06, .04), dark, (0, 0, .35)).tube((-.99, .45, 4.1), (-1.02, .38, 4.35), .01, dark, .006, 6)
    p.box((1.0, 1.5, 3.26), (.28, .5, .18), hull).tube((1.0, 1.25, 3.26), (1.0, 1.75, 3.26), .04, dark, .04, 8)
    # life ring on the cabin's after bulkhead
    for k in range(10):
        a0, a1 = k * math.pi / 5, (k + 1) * math.pi / 5
        p.tube((.24 * math.cos(a0), -1.31, 2.22 + .24 * math.sin(a0)), (.24 * math.cos(a1), -1.31, 2.22 + .24 * math.sin(a1)), .038, whitep if k % 5 else red, .038, 8)
    # aft deck: hatches, torpedo tubes, missile canisters, aft CIWS, depth charges
    p.box((0, -2.55, 1.55), (1.3, 1.1, .06), dark).box((0, -2.55, 1.6), (1.1, .9, .05), hull)
    p.tube((0, -2.35, 1.62), (0, -2.35, 1.7), .09, steel, .085, 10)
    p.box((0, -4.4, 1.53), (1.1, 1.0, .06), dark).box((0, -4.4, 1.57), (.9, .8, .05), hull)
    for x in (-.85,):
        p.box((x, -2.5, 1.62), (.16, .6, .14), hull, mirror=True).box((x, -2.8, 1.68), (.1, .3, .08), dark, mirror=True)
    for x in (-1.25, 1.25):
        p.tube((x, -2.9, 1.72), (x, -5.6, 1.72), .2, hull, .19, 14, True).tube((x, -5.6, 1.72), (x, -5.75, 1.72), .22, dark, .18, 14, True, hollow=(.78, .06), inner=sooty)
        p.box((x, -3.0, 1.53), (.42, .7, .24), dark).box((x, -5.2, 1.53), (.42, .5, .24), hull)
        p.tube((x * .9, -3.2, 1.92), (x * .9, -5.2, 1.92), .06, gunm, .055, 10, True)
    p.box((0, -4.6, 1.53), (1.05, .91, 1.0), hull)
    p.tube((0, -4.6, 2.0), (0, -4.6, 2.05), .3, hull, .28, 18).ball((0, -4.72, 2.26), .25, whitep, (1, .9, .95), 16)
    p.tube((0, -4.72, 2.4), (0, -4.72, 2.72), .06, steel, .05, 10).box((0, -4.72, 2.75), (.8, .02, .08), dark)
    for x in (-.08, .08): p.tube((x * .5, -4.75, 2.18), (x * .6, -6.55, 2.4), .035, gunm, .03, 8).tube((x * .6, -6.45, 2.38), (x * .6, -6.68, 2.42), .047, dark, .047, 8, hollow=(.64, .08), inner=sooty)
    for x in (1.48,):
        p.box((x, -1.55, 1.82), (.45, 1.2, .24), hull, mirror=True)
        for q in (-.14, .14):
            p.tube((x + q, -1.4, 2.0), (x + q * 1.3, -2.6, 2.45), .105, whitep, .105, 12, True).tube((x + q * 1.3, -2.6, 2.45), (x + q * 1.3, -2.72, 2.5), .105, red, .04, 12, True)
            p.box((x + q, -1.55, 2.13), (.16, .06, .1), dark, mirror=True)
    p.box((0, -6.25, 1.7), (1.6, .5, .24), dark)
    for x in (-.6, -.3, 0, .3, .6):
        p.tube((x, -6.0, 1.9), (x, -6.48, 1.9), .13, sooty, .13, 12).tube((x, -6.02, 1.9), (x, -6.0, 1.9), .132, red, .132, 12)
    p.tube((0, -5.9, 1.55), (0, -5.9, 1.9), .12, gunm, .12, 12).box((0, -5.9, 1.86), (.46, .3, .12), hull)
    # navigation lights as their own un-baked object (so the game can keep them glowing)
    lt = Part('lights', bevel=0)
    for q, m in (((1.05, -.62, 4.28), grn), ((-1.05, -.62, 4.28), lamp), ((0, -.62, 4.3), whtl), ((0, -1.32, 2.96), whtl), ((0, 6.95, 2.34), whtl)):
        lt.ball(q, .05, m, seg=10)
    lt.done()
    h = p.done(); t = Part('turret', (0, 4.6, 1.62), h, .015)
    t.tube((0, 4.6, 1.52), (0, 4.6, 1.85), .52, hull, .46, 20).loft([[(x * a, 4.6 + y * a, z) for x, y in ((-.5, .95), (.5, .95), (.62, -.5), (.55, -1.0), (-.55, -1.0), (-.62, -.5))] for z, a in ((1.78, 1), (2.24, 1), (2.3, .86))], hull)
    t.box((0, 5.3, 2.07), (.85, .12, .4), hull, (.1, 0, 0))
    for x in (-.3, -.1, .1, .3): t.box((x, 5.36, 2.07), (.07, .03, .36), hull, (.1, 0, 0))
    t.box((.54, 5.0, 2.09), (.16, .5, .2), hull, mirror=True).box((.6, 4.4, 2.02), (.2, .7, .24), hull, mirror=True)
    t.box((-.3, 4.72, 2.23), (.26, .28, .16), dark).ball((-.3, 4.86, 2.23), .065, eye).box((-.3, 4.8, 2.14), (.1, .06, .12), gunm)
    for k in range(3): t.tube((.5, 5.05 - k * .16, 2.2), (.72, 5.02 - k * .16, 2.35), .05, gunm, .045, 10, True).tube((.72, 5.02 - k * .16, 2.35), (.76, 5.02 - k * .16, 2.38), .056, dark, .04, 10, True, hollow=(.8, .05), inner=sooty)
    t.box((0, 4.42, 2.02), (.18, .5, .22), dark).tube((0, 4.2, 2.4), (0, 4.08, 3.05), .014, dark, .007, 6).box((.2, 4.35, 2.8), (.5, .05, .04), dark)
    to = t.done(); g = Part('gun', (0, 5.0, 2.1), to, .008)
    g.box((0, 5.16, 2.1), (.46, .42, .3), hull, taper=(.8, .8))
    for x in (-.12, .12):
        g.tube((x, 5.1, 2.1), (x, 6.9, 2.1), .045, gunm, .035, 10).tube((x, 6.75, 2.1), (x, 7.0, 2.1), .06, dark, .06, 10, hollow=(.64, .1), inner=sooty)
        g.tube((x, 6.82, 2.1), (x, 6.98, 2.1), .07, gunm, .065, 10, hollow=(.64, .06), inner=sooty)
    g.box((0, 5.45, 2.1), (.4, .5, .12), gunm).box((0, 5.9, 2.1), (.14, .5, .14), dark)
    objs = [h, to, g.done()]; target = (0, 0, 1.6); views = [(11, 14, 7), (-11, -13, 7)]; size = 2048
elif which in ('vulture', 'goliath'):
    big = which == 'goliath'; hull = grey(); p = Part('hull', bevel=.03 if big else .022)
    ring = lambda y, wt, zt, wc, zc, wb, zb: (lambda r: r + [(-x, a, b) for x, a, b in reversed(r[1:-1])])([(0, y, zt + .06), (wt, y, zt), (wc, y, zc + .12), (wc, y, zc - .12), (wb, y, zb), (0, y, zb - .04)])
    if not big:
        for s in ((5.2, .2, -.1, .3, -.3, .15, -.5), (4.6, .5, .12, .66, -.3, .4, -.8), (3.2, .66, .5, .95, -.1, .7, -1.0), (1.6, .8, 1.05, 1.1, 0, .85, -1.1), (-1.5, .8, 1.1, 1.05, 0, .8, -1.05), (-3.2, .45, .9, .6, .2, .35, -.55), (-7.6, .14, .6, .2, .4, .1, .22)): objs.append(ring(*s))
        p.loft(objs, hull); objs = []
        for y, z, r in ((3.55, .42, .5), (2.2, .98, .56)): p.ball((0, y, z), r, glass, (1, 1.25, 1.05), 16).tube((0, y - .1, z - .3), (0, y - .1, z + r * .98), .02, dark)
        p.loft([[(x * w, y, 1.1 + z * k) for x, z in ((-1, 0), (1, 0), (1, .7), (.7, 1), (-.7, 1), (-1, .7))] for y, w, k in ((1.6, .7, .3), (1.2, .8, .62), (-1.6, .78, .62), (-2.8, .4, .2))], hull)
        p.tube((.42, 1.55, 1.42), (.42, 1.75, 1.42), .26, dark, .24, 16, True, hollow=(.8, .2), inner=sooty).tube((.7, -1.2, 1.4), (1.15, -1.9, 1.45), .22, sooty, .24, 14, True, hollow=(.85, .4), inner=sooty)
        p.loft([[(x, y0 + (y1 - y0) * a, z + b * t) for a, b in ((0, 0), (.3, 1), (.75, .85), (1, 0), (.75, -.7), (.3, -.7))] for x, y0, y1, z, t in ((.9, -1.0, .7, .3, .11), (3.0, -.7, .35, -.35, .07))], hull, True)
        for x in (1.7, 2.45): p.tube((x, -.9, -.55), (x, .75, -.55), .23, dark, .23, 16, True).tube((x, .75, -.55), (x, .95, -.55), .23, red, .14, 16, True).box((x, -.1, -.22), (.1, .8, .4), hull, mirror=True)
        p.loft([[(t * x, y, z) for x, y in ((0, a), (1, a - .4), (.6, b), (-.6, b), (-1, a - .4))] for z, a, b, t in ((.35, -6.3, -7.7, .09), (2.3, -7.5, -8.3, .05))], hull).box((0, -6.4, .55), (3.4, .7, .06), hull).box((0, -7.9, 2.3), (.12, .7, .08), red)
        p.wheel((1.0, .4, -1.35), .3, .2, rubber, dark, True).tube((.6, .5, -.9), (1.0, .4, -1.35), .06, gunm, mirror=True)
        hub = [('rotor', 'blades', (0, -.2, 1.95), 7.4, 5, .5)]
        views, target = [(9, 11, 4), (-9, -11, 5)], (0, -1, .3)
    else:
        p.loft([ring(*s) for s in ((9.5, .4, .3, .7, -.4, .4, -1.0), (8.6, 1.1, 1.1, 1.6, -.4, 1.0, -1.7), (6.5, 1.6, 1.8, 2.1, -.2, 1.5, -2.1), (0, 1.8, 2.0, 2.3, -.1, 1.7, -2.2), (-6.5, 1.7, 2.1, 2.2, .1, 1.5, -1.9), (-9.5, 1.2, 2.3, 1.5, .9, .9, .1), (-10.8, .6, 2.3, .8, 1.4, .5, .9))], hull)
        for k in range(5): p.box((-1.2 + k * .6, 8.55 - abs(k - 2) * .16, .92), (.5, .06, .8), glass, (.55, 0, (k - 2) * -.18))
        for y, h2, w in ((7.4, 3.6, .8), (-8.2, 5.4, .95)):
            p.loft([[(x * a, y + q * a * 1.7, z) for x, q in ((-w, .9), (-w * .5, 1.2), (w * .5, 1.2), (w, .9), (w, -.9), (w * .5, -1.2), (-w * .5, -1.2), (-w, -.9))] for z, a in ((1.4, 1.25), (h2 - .6, .9), (h2, .55))], hull)
        for s in (1,):
            p.loft([[(x, y0 + (y1 - y0) * a, z + b * t) for a, b in ((0, 0), (.3, 1), (.75, .85), (1, 0), (.75, -.7), (.3, -.7))] for x, y0, y1, z, t in ((1.9, -2.2, 1.8, .3, .2), (6.4, -1.4, .9, .1, .12))], hull, True)
            for x in (3.4, 4.6, 5.8): p.tube((x, -1.5, -.4), (x, 1.5, -.4), .36, dark, .36, 18, True).tube((x, 1.5, -.4), (x, 1.75, -.4), .36, red, .24, 18, True).box((x, 0, .0), (.16, 1.3, .5), hull, mirror=True)
            p.tube((2.7, -5.2, 1.9), (2.7, -8.2, 1.9), .75, hull, .7, 20, True).tube((2.7, -8.2, 1.9), (2.7, -9.0, 1.9), .62, sooty, .56, 20, True, hollow=(.85, .8), inner=sooty).tube((2.7, -5.2, 1.9), (2.7, -4.7, 1.9), .75, dark, .66, 20, True, hollow=(.82, .5), inner=sooty).box((2.0, -6.8, 1.9), (.8, 2.0, .7), hull, mirror=True)
            for k in range(14): p.box((2.22, 5.6 - k * .82, .75), (.05, .5, .34), glass if k % 3 else dark, mirror=True)
            p.wheel((2.2, 5.5, -2.5), .55, .45, rubber, dark, True).wheel((2.2, -5.5, -2.4), .6, .5, rubber, dark, True).box((2.0, 5.5, -2.0), (.4, 1.0, .8), hull, mirror=True).box((2.0, -5.5, -1.9), (.4, 1.1, .8), hull, mirror=True)
        p.box((0, 3.0, 2.15), (1.4, 2.0, .3), dark).box((0, -2.0, 2.2), (1.8, 3.0, .24), dark).box((0, 9.2, -1.2), (.7, .6, .5), dark).ball((0, 9.5, -1.2), .2, eye)
        for k in range(3): p.box((1.95, 1.5, 1.35 - k * .3), (.12, 1.6, .16), red if k == 1 else dark, (0, -.35, 0), mirror=True)
        hub = [('rotor', 'blades', (0, 7.4, 3.9), 10.5, 4, .75), ('rotor2', 'blades2', (0, -8.2, 5.7), 10.5, 4, .75)]
        views, target, size = [(19, 22, 9), (-19, -21, 11)], (0, -.5, .8), 2048
    h = p.done(); objs = [h]
    for nr, nb, c, R, n, ch in hub:
        r, b = Part(nr, c, h, .01), Part(nb, c, h, 0); k0 = R / 7
        r.tube((c[0], c[1], c[2] - .5 * k0), (c[0], c[1], c[2] + .1), .2 * k0, gunm, .16 * k0, 16).tube((c[0], c[1], c[2] + .05), (c[0], c[1], c[2] + .2), .3 * k0, dark, .18 * k0, 16)
        for k in range(n):
            a = k * 2 * math.pi / n; ca, sa = math.cos(a), math.sin(a); Pt = lambda d, w, z: (c[0] + d * ca - w * sa, c[1] + d * sa + w * ca, c[2] + z)
            r.tube(Pt(.1, 0, .05), Pt(1.1 * k0, 0, .05), .09 * k0, gunm, .07 * k0, 10)
            b.loft([[Pt(d, q * u, z + t * q + tw * u * q) for u, t in ((-.32, 0), (-.18, .06), (.15, .05), (.68, 0), (.15, -.035), (-.18, -.05))] for d, q, tw, z in ((1.0 * k0, ch * .7, .16, .04), (1.5 * k0, ch, .15, .04), (R * .94, ch, .03, .1), (R, ch * .55, .02, .13))], dark, smooth=True)
            b.loft([[Pt(d, q * u * 1.01, z + t * q * 1.05 + tw * u * q) for u, t in ((-.32, 0), (-.18, .06), (.15, .05), (.68, 0), (.15, -.035), (-.18, -.05))] for d, q, tw, z in ((R * .88, ch, .035, .093), (R * .93, ch, .03, .099))], red, smooth=True, caps=False)
        objs += [r.done(), b.done()]
    if not big:
        c = (.28, -7.85, 1.75); b = Part('tailblades', c, h, 0)
        for k in range(3):
            a = k * 2 * math.pi / 3; ca, sa = math.cos(a), math.sin(a)
            b.loft([[(c[0] + t * q + .1 * u * q, c[1] + d * ca - q * u * sa, c[2] + d * sa + q * u * ca) for u, t in ((-.35, 0), (0, .08), (.65, 0), (0, -.08))] for d, q in ((.05, .12), (.3, .2), (1.15, .18))], dark, smooth=True)
        objs.append(b.done())
    for i, (nm, c, s) in enumerate([('turret', (0, 4.2, -.85), 1)] if not big else [('turret', (0, 6.8, -2.15), 1.7), ('turret2', (0, -4.5, -2.1), 1.7), ('turret3', (0, 1.2, 2.3), 1.7)]):
        up = -1 if c[2] < 0 else 1
        t = Part(nm, c, h, .01); t.tube(c, (c[0], c[1], c[2] + .16 * s * up), .3 * s, dark, .26 * s, 18).box((c[0], c[1], c[2] + .28 * s * up), (.4 * s, .55 * s, .26 * s), gunm)
        to = t.done(); z = c[2] + .28 * s * up; g = Part('gun' + nm[6:], (c[0], c[1] + .2 * s, z), to, .006)
        for x in (-.09 * s, .09 * s): g.tube((x, c[1] + .25 * s, z), (x, c[1] + 1.5 * s, z), .045 * s, gunm, .035 * s, 10).tube((x, c[1] + 1.38 * s, z), (x, c[1] + 1.55 * s, z), .06 * s, dark, .06 * s, 10)
        objs += [to, g.done()]
elif which == 'wasp':
    hull = grey(); p = Part('hull', bevel=.008)
    p.loft([[(x * w, y, z * h) for x, z in ((0, 1), (.7, .7), (1, 0), (.7, -.7), (0, -1), (-.7, -.7), (-1, 0), (-.7, .7))] for y, w, h in ((1.35, .05, .05), (1.1, .17, .17), (.3, .22, .22), (-.9, .16, .16), (-1.2, .08, .08))], hull)
    p.loft([[(x, y, z) for y, z in ((a, 0), ((a + b) / 2, .035), (b, 0), ((a + b) / 2, -.02))] for x, a, b in ((-1.75, -.75, -1.15), (0, .75, -.85), (1.75, -.75, -1.15))], hull)
    p.box((1.75, -1.0, .1), (.035, .5, .42), red, mirror=True).ball((0, 1.2, -.06), .12, eye).tube((0, -1.2, 0), (0, -1.35, 0), .06, gunm)
    h = p.done(); b = Part('rotor', (0, -1.36, 0), h, 0)
    for s in (1, -1): b.box((s * .3, -1.36, 0), (.55, .02, .07), dark, (0, 0, 0))
    objs = [h, b.done()]; views = [(2.6, 3, 1.5), (-2.6, -3, 1.6)]; target = (0, 0, 0); size = 512
elif which == 'base':
    hull = material('hull', [(0.2, 0.19, 0.17), (0.15, 0.145, 0.13)], .85, 0, .2, .8, .8, .3, panel_size=(3.0, 2.4))
    paintg = material('green', [(0.07, 0.085, 0.06), (0.05, 0.062, 0.046)], .7, 0, .55, .8, 1.0, .4, panel_size=(2.2, 1.6))
    whitep = material('whitep', [(0.42, 0.42, 0.4)], .6, 0, .5, .8, 1.0, .4, panel_size=(3.0, 2.0))
    conc = material('concrete', [(0.24, 0.235, 0.22), (0.2, 0.195, 0.18)], .95, 0, 0, .9, 1.0, .3, panel_size=(4, 4))
    wood = material('wood', [(0.13, 0.085, 0.05), (0.09, 0.06, 0.036)], .9, 0, .1, .8)
    skin = material('skin', [(0.32, 0.17, 0.1)], .7, 0, 0, .3); suit = material('suit', [(0.42, 0.13, 0.03)], .85, 0, 0, .5); vest = material('vest', [(0.05, 0.055, 0.04)], .9, 0, 0, .5)
    out = []
    X = [0]
    def new(n, b=.03, parent=None, o=(0, 0, 0)): return Part(n, o, parent, b)
    p = new('bunker'); p.loft([[(x * a, y * a, z) for x, y in ((-4, 3), (4, 3), (5, 1.6), (5, -3), (-5, -3), (-5, 1.6))] for z, a in ((-1, 1.15), (0, 1.12), (2.6, .92), (3.1, .8))], conc)
    p.box((0, 3.0, 1.7), (5, .8, .5), dark).box((0, -3.05, 1.1), (1.6, .5, 2.2), dark).box((2, 0, 3.3), (1.2, 1.2, .6), dark).tube((-2.4, -.6, 3.0), (-2.4, -.6, 6.0), .04, dark); out.append(p.done())
    p = new('hangar', .04); a = [i * math.pi / 12 for i in range(13)]
    p.loft([[(math.cos(t) * r, y, math.sin(t) * r * .82) for t in a] + [(math.cos(t) * (r - .35), y, math.sin(t) * (r - .35) * .82) for t in reversed(a)] for y, r in [v for k in range(11) for v in ((-12 + k * 2.4, 9), (-12 + k * 2.4 + .2, 9.16), (-12 + k * 2.4 + .4, 9))][:-1]], paintg)
    p.loft([[(math.cos(t) * 8.7, y, math.sin(t) * 7.1) for t in a] for y in (-11.7, -11.4)], paintg).box((5.6, 12.1, 2.6), (5.0, .3, 5.2), dark, mirror=True).box((0, 0, .02), (17, 24, .05), conc); out.append(p.done())
    p = new('fuel', .05); p.tube((0, 0, -.5), (0, 0, 7), 5, whitep, 5, 40).tube((0, 0, 7), (0, 0, 7.7), 5, whitep, 1.0, 40).tube((0, 0, 7.6), (0, 0, 8.1), .5, dark, .5).tube((0, 0, 4.2), (0, 0, 4.8), 5.03, red, 5.03, 40)
    for k in range(24):
        t = k * .11; p.box((math.cos(t) * 5.45, math.sin(t) * 5.45, .3 + k * .29), (.9, .34, .06), steel, (0, 0, t))
    p.tube((5, 0, .6), (8, 0, .6), .22, steel).tube((8, 0, .6), (8, 0, -1), .22, steel); out.append(p.done())
    p = new('radar', .03); p.loft([[(x * a, y * a, z) for x, y in ((-3, 3), (3, 3), (3, -3), (-3, -3))] for z, a in ((-2, 1.1), (0, 1.05), (4, .95))], conc).box((0, 3.0, 1.2), (1.2, .4, 2.3), dark)
    for x, y in ((1.8, 1.8), (-1.8, 1.8), (1.8, -1.8), (-1.8, -1.8)): p.tube((x, y, 4), (x * .5, y * .5, 11), .13, steel)
    for z in (5.5, 7.5, 9.5):
        q = 1.8 * (1 - (z - 4) / 14)
        for s in ((1, 1, -1, 1), (-1, 1, -1, -1), (-1, -1, 1, -1), (1, -1, 1, 1)): p.tube((s[0] * q, s[1] * q, z), (s[2] * q * .9, s[3] * q * .9, z + 1.4), .05, steel, sides=6)
    p.box((0, 0, 11.1), (2.6, 2.6, .3), dark); rb = p.done(); out.append(rb)
    d = new('dish', .03, rb, (0, 0, 11.6)); d.tube((0, 0, 11.2), (0, 0, 12.2), .35, dark, .3, 16).box((0, -.5, 13.2), (.5, .5, 2.2), dark)
    d.loft([[(x, .15 + (x / 4.6) ** 2 * 1.2 + q, 13.6 + z) for x, z in [(4.6 * math.cos(t), 1.9 * math.sin(t)) for t in (i * math.pi / 14 for i in range(28))]] for q in (0, .14)], steel).tube((0, .2, 13.0), (0, 2.6, 13.6), .06, dark).box((0, 2.6, 13.6), (.5, .4, .5), red); out.append(d.done())
    p = new('tower', .03)
    for x, y in ((1.5, 1.5), (-1.5, 1.5), (1.5, -1.5), (-1.5, -1.5)): p.tube((x * 1.3, y * 1.3, -1), (x, y, 8), .14, wood, sides=8)
    for z in (1.0, 4.0): p.tube((1.9, 1.9, z), (-1.7, 1.7, z + 2.6), .07, wood, sides=6).tube((-1.9, -1.9, z), (1.7, -1.7, z + 2.6), .07, wood, sides=6).tube((1.9, -1.9, z), (1.7, 1.7, z + 2.6), .07, wood, sides=6).tube((-1.9, 1.9, z), (-1.7, -1.7, z + 2.6), .07, wood, sides=6)
    p.box((0, 0, 8), (4, 4, .2), wood).box((0, 1.95, 8.6), (4, .1, 1.1), paintg).box((0, -1.95, 8.6), (4, .1, 1.1), paintg).box((1.95, 0, 8.6), (.1, 4, 1.1), paintg, mirror=True).box((0, 0, 10.7), (4.8, 4.8, .3), paintg, taper=(.6, .6))
    for x in (1.8,): p.box((x, 1.8, 9.6), (.14, .14, 2.2), wood, mirror=True).box((x, -1.8, 9.6), (.14, .14, 2.2), wood, mirror=True)
    p.tube((0, 1.7, 9.3), (0, 2.1, 9.3), .3, dark, .34, 16).ball((0, 2.1, 9.3), .26, eye, (1, .3, 1)); out.append(p.done())
    p = new('box', .03); p.box((0, 0, 1.3), (2.44, 6.1, 2.6), paintg)
    for k in range(19): p.box((1.23, -2.8 + k * .31, 1.3), (.05, .14, 2.3), paintg, mirror=True)
    p.box((0, 3.07, 1.3), (2.2, .06, 2.3), dark)
    for x in (-.7, -.25, .25, .7): p.tube((x, 3.12, .25), (x, 3.12, 2.4), .03, steel, sides=6)
    out.append(p.done())
    p = new('barrack', .04); p.box((0, 0, 1.5), (7, 14, 3.4), hull).loft([[(-3.9, y, 3.1), (3.9, y, 3.1), (0, y, 4.9)] for y in (-7.4, 7.4)], paintg)
    for k in range(5): p.box((3.52, -5 + k * 2.5, 1.9), (.06, 1.2, 1.0), glass, mirror=True).box((3.55, -5 + k * 2.5, 1.35), (.1, 1.4, .1), dark, mirror=True)
    p.box((0, 7.05, 1.2), (1.3, .12, 2.3), dark).tube((1.5, -2, 4), (1.5, -2, 5.8), .2, dark); out.append(p.done())
    p = new('pier', .04); p.box((0, 0, 1.6), (6, 30, .5), conc)
    for y in range(-12, 15, 6): p.tube((2.4, y, -9), (2.4, y, 1.5), .35, conc, mirror=True)
    for y in range(-12, 15, 4): p.tube((2.8, y, 1.8), (2.8, y, 2.3), .14, dark, .18, mirror=True).box((3.1, y, 1.2), (.3, .8, .8), rubber, mirror=True)
    out.append(p.done())
    p = new('crane', .04); p.box((3.4, 3.4, 5), (.7, .7, 10), red, mirror=True).box((3.4, -3.4, 5), (.7, .7, 10), red, mirror=True).box((0, 3.4, 10), (7.5, .8, .8), red).box((0, -3.4, 10), (7.5, .8, .8), red).box((0, 0, 11), (1.4, 26, 1.0), red, shift=(0, 0)).box((0, -9, 12.2), (2.4, 3.6, 1.6), dark).tube((0, 9, 10.5), (0, 9, 5.5), .06, dark, sides=6).box((0, 9, 5.2), (.8, .8, .6), dark).box((1.4, 1.6, 9.0), (1.5, 1.6, 1.8), whitep)
    for k in range(9): p.box((0, -4 + k * 2, 11.7), (.2, .2, .6), red)
    out.append(p.done())
    p = new('sandbags', .05)
    for k in range(13):
        t = math.pi * (k / 12)
        for j in range(3): p.box((math.cos(t + j * .12) * 3.2, math.sin(t + j * .12) * 3.2, .16 + j * .27), (.34, .72, .28), wood if 0 else hull, (0, 0, t + j * .12), (.8, .85))
    out.append(p.done())
    p = new('mast', .02)
    for x, y in ((.5, .3), (-.5, .3), (0, -.6)): p.tube((x, y, 0), (x * .4, y * .4, 24), .05, red, sides=6)
    for k in range(16):
        z = k * 1.5; q = 1 - z / 40
        for a, b in (((.5, .3), (-.5, .3)), ((-.5, .3), (0, -.6)), ((0, -.6), (.5, .3))): p.tube((a[0] * q, a[1] * q, z), (b[0] * q, b[1] * q, z + 1.5), .025, whitep if k % 4 < 2 else red, sides=5)
    p.box((0, 0, 0), (2, 2, .4), conc).box((.3, .1, 20), (.3, .1, 2), whitep, mirror=True).ball((0, 0, 24.2), .16, lamp); out.append(p.done())
    p = new('missile', .008); p.tube((0, -.85, 0), (0, .65, 0), .085, whitep, .085, 12).tube((0, .65, 0), (0, .9, 0), .085, dark, .03, 12).tube((0, .3, 0), (0, .37, 0), .087, red, .087, 12).tube((0, -.92, 0), (0, -.85, 0), .06, sooty, .07, 12)
    for a in range(4): c, s = math.cos(a * math.pi / 2), math.sin(a * math.pi / 2); p.box((c * .15, -.7, s * .15), (.16, .26, .014), dark, (0, -a * math.pi / 2, 0)).box((c * .12, .1, s * .12), (.1, .18, .012), dark, (0, -a * math.pi / 2, 0))
    out.append(p.done())
    # people: the hip is the origin, limbs hang from their joints
    p = new('man', .012, None, (0, 0, 0)); p.loft([[(x * w, y * d, z) for x, y in ((-1, .6), (-.5, 1), (.5, 1), (1, .6), (1, -.6), (.5, -1), (-.5, -1), (-1, -.6))] for z, w, d in ((-.08, .17, .12), (.12, .15, .11), (.42, .2, .14), (.56, .13, .1))], suit).box((0, 0, .3), (.36, .3, .34), vest, taper=(1.05, 1)).ball((0, .01, .74), .11, skin, (.9, 1, 1.15), 12).ball((0, -.005, .78), .125, vest, (1, 1.1, .95), 12, half=True); mn = p.done(); out.append(mn)
    for nm, o, l, m2, r in (('armL', (-.24, 0, .5), .56, suit, .05), ('armR', (.24, 0, .5), .56, suit, .05), ('legL', (-.09, 0, -.05), .84, suit, .075), ('legR', (.09, 0, -.05), .84, suit, .075)):
        q = new(nm, .008, mn, o); q.tube(o, (o[0], o[1] + .02, o[2] - l * .5), r, m2, r * .8, 8).tube((o[0], o[1] + .02, o[2] - l * .5), (o[0], o[1], o[2] - l), r * .8, m2, r * .65, 8)
        q.box((o[0], o[1] + (.05 if 'leg' in nm else 0), o[2] - l - .03), (.1, .26, .1) if 'leg' in nm else (.07, .09, .12), dark if 'leg' in nm else skin); out.append(q.done())
    objs = out; size = 2048
    if 'png' in ' '.join(args):
        k = 0
        for o in out:
            if not o.parent: o['x'] = k; k += 1
bakeobs = [o for o in objs]
if 'quick' in args: show()
else: bake(which, bakeobs, size, 16)
pv = [a for a in args if a.endswith('.png')]
home = {}
if pv:
    if which == 'base':
        k = 0
        for o in objs:
            if o.parent: continue
            home[o] = o.location.copy(); o.location.x += (k % 5) * 20 - 40; o.location.y += (k // 5) * 26 - 20; k += 1
        views, target = [(0, 75, 45)], (0, 0, 0)
    preview(pv[0], views, (1000, 600), target)
    for o, l in home.items(): o.location = l
if 'quick' not in args: export(which, 84)
