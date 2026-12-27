"""Per-car noses, tails and details. make(id) returns a finished Car."""
from build import *

def vesper(c):
    c.base(); c.splitter(.045)
    c.grille(rounded(sym([(.40, .262), (.52, .40), (.42, .462), (.18, .478)]), .02), -2.06, 'slats', 5)
    c.grille(rounded([(.585, .262), (.735, .285), (.735, .44), (.665, .458), (.60, .415)], .018), -1.86, 'vanes', 3, both=True)
    lp = rounded([(.375, .548), (.60, .553), (.752, .600), (.755, .652), (.62, .625), (.395, .588)], [.012, .02, .014, .014, .03, .012]); c.lamp(lp, -1.84)
    c.strip([(x, lerp(.560, .612, smooth(.40, .75, x))) for x in np.linspace(.395, .742, 14)], .0052, 'head', .028); c.strip([(x, lerp(.578, .640, smooth(.42, .75, x))) for x in np.linspace(.47, .742, 10)], .0038, 'head', .034)
    for x, y in ((.50, .574), (.585, .581), (.665, .600)): c.projector(x, y, .0155, .036)
    # Tail: one wide smoked lens with a full-width line and stacked brake bars.
    tl = rounded([(-.755, .735), (-.70, .70), (.70, .70), (.755, .735), (.742, .806), (.60, .822), (-.60, .822), (-.742, .806)], .014); c.pocket(tl, 1.88, both=False); c.add(*c.skin(grow(tl, .001), 'smoke', -.0015, both=False, rear=True)); c.add(*c.skin(grow(tl, -.001), 'lampback', -.045, both=False, rear=True))
    c.strip([(x, .800 - .004 * abs(x) / .7) for x in np.linspace(-.735, .735, 40)], .0048, 'tail', .022, rear=True, both=False)
    for y in (.735, .757): c.strip([(x, y + .010 * smooth(.45, .73, x)) for x in np.linspace(.36, .73, 14)], .0065, 'brake', .026, rear=True)
    c.plate(.572); c.diffuser(rounded(sym([(.60, .15), (.54, .365)]), .03), 1.86, 5); c.exhaust(.46, .305, .050)
    c.vent(rounded([(-.925, .44), (-.84, .43), (-.80, .70), (-.86, .72)], .015), .10, 3); c.louvre(rounded([(.28, -1.42), (.47, -1.36), (.46, -1.12), (.30, -1.16)], .02), 5)
    for q in (1, -1): c.pocket(rounded([(.665, .345), (.745, .37), (.752, .585), (.71, .60)], .015), 1.80, both=False) if q > 0 else c.cut(prism(mirrored(rounded([(.665, .345), (.745, .37), (.752, .585), (.71, .60)], .015)), 'z', 1.80, 2.8, 'black'))
    c.blade_pair()

def make(name):
    spec = getattr(forms, name.upper()); c = Car(spec); c.house(); c.interior(); globals()[name](c); return c.finish()

def oval(x, y, rx, ry, n=36, tilt=0): return [(x + math.cos(a) * rx * math.cos(tilt) - math.sin(a) * ry * math.sin(tilt), y + math.cos(a) * rx * math.sin(tilt) + math.sin(a) * ry * math.cos(tilt)) for a in [i / n * math.tau for i in range(n)]]
def hollow(c, x, y, rx, ry, r, material, depth, rear=False, n=28):
    """Glowing ring that follows the skin."""
    c.add(*[tube([(q * a, b, (c.p.rear(a, b) - depth) if rear else (c.p.front(a, b) + depth)) for a, b in oval(x, y, rx, ry, n)], r, material, 6, closed=True) for q in (1, -1)])

def vale(c):
    c.base(); c.splitter(.03, .135, .72, 'black')
    g_ = oval(0, .415, .36, .098, 44); c.grille(g_, -2.05, 'vanes', 13, .035); c.add(tube([(x, y, c.p.front(x, y) - .002) for x, y in oval(0, .415, .368, .106, 44)], .0075, 'alloy', 8, closed=True))
    c.grille(rounded([(.50, .255), (.70, .285), (.69, .355), (.52, .335)], .025), -1.86, 'slats', 2, .03, both=True, hood_=False)
    c.lamp(oval(.615, .588, .098, .062, 36, .22), -1.70, inset=.06)
    for x, y, r in ((.575, .578, .030), (.655, .600, .030)): c.projector(x, y, r * .72, .040); hollow(c, x, y, r * 1.15, r * 1.15, .0034, 'head', .026)
    tl = rounded(sym([(.70, .745), (.725, .775), (.70, .800)]), .012); c.pocket(tl, 1.86, both=False); c.add(*c.skin(grow(tl, .001), 'smoke', -.0015, both=False, rear=True), *c.skin(grow(tl, -.001), 'lampback', -.035, both=False, rear=True))
    c.strip([(x, .780) for x in np.linspace(-.70, .70, 40)], .0085, 'tail', .018, rear=True, both=False); c.strip([(x, .760) for x in np.linspace(.40, .70, 14)], .0065, 'brake', .018, rear=True); c.strip([(x, .735) for x in np.linspace(-.71, .71, 40)], .0045, 'alloy', -.001, rear=True, both=False)
    c.plate(.545); c.diffuser(rounded(sym([(.52, .15), (.47, .335)]), .03), 1.90, 3)
    for x in (.40, .505): c.exhaust(x, .30, .036)
    c.vent(rounded([(-.915, .50), (-.845, .49), (-.815, .66), (-.875, .675)], .02), .08, 3)
    # Amber aerial fin on the roof.
    y = c.q.top(0, .80); z0 = .70; fin = spline([(z0, y - .005), (z0 + .10, y + .022), (z0 + .19, y + .10), (z0 + .235, y + .102), (z0 + .245, y - .008)], 5); o = prism(fin, 'x', -.007, .007, 'fin'); c.inside(o)
    c.blade_pair(1.87, 2.01, .06, .45)

def rook(c):
    c.base(); c.splitter(.055, .120, .82)
    c.grille(rounded(sym([(.74, .475), (.765, .60), (.70, .625)]), .012), -2.06, 'slats', 4, .05); c.grille(rounded(sym([(.44, .245), (.50, .40)]), .02), -2.10, 'slats', 3, .05)
    c.grille(rounded([(.57, .25), (.80, .27), (.80, .40), (.60, .40)], .02), -1.96, 'vanes', 3, both=True)
    # Split headlights live inside the full-width mouth.
    for y in (.505, .583):
        c.strip([(x, y) for x in np.linspace(.475, .745, 14)], .0085, 'head', .020, flat=.75)
        for x in (.53, .61, .69): c.projector(x, y, .013, .016)
    tl = rounded(sym([(.80, .755), (.805, .865), (.76, .885)]), .012); c.pocket(tl, 2.02, both=False); c.add(*c.skin(grow(tl, .001), 'smoke', -.0015, both=False, rear=True), *c.skin(grow(tl, -.001), 'lampback', -.05, both=False, rear=True))
    for y, m, r in ((.852, 'tail', .008), (.785, 'brake', .008), (.808, 'brake', .008)):
        c.strip([(x, y) for x in np.linspace(.36, .785, 16)], r, m, .022, rear=True)
    for x in (.36, .785): c.strip([(x, lerp(.785, .852, t)) for t in np.linspace(0, 1, 6)], .006, 'tail', .022, rear=True)
    c.plate(.56, back=.055); c.diffuser(rounded(sym([(.70, .15), (.64, .39)]), .02), 1.86, 5)
    for x in (.50, .61): c.exhaust(x, .325, .046)
    c.vent(rounded([(-.93, .38), (-.80, .38), (-.76, .60), (-.90, .60)], .015), .10, 4)
    # Raised hood scoop and black hood stripe panel.
    y = c.p.top(0, -1.25); c.add(box(.52, .05, .72, 0, y + .012, -1.22, .022, 'paint', rot=(-.075, 0, 0), seg=4), box(.44, .030, .02, 0, y + .010, -1.585, .008, 'black'))
    c.add(shade(prism(spline([(2.10, .958), (2.25, .985), (2.385, 1.035), (2.39, 1.022), (2.30, .975), (2.12, .945)], 4), 'x', -.76, .76, 'black'), 40)); c.blade_pair(2.17, 2.25, .05, .56)

def kite(c):
    c.base(); c.splitter(.05, .125, .74)
    c.grille(rounded(sym([(.34, .235), (.56, .315), (.50, .40), (.20, .425)]), .02), -2.00, 'slats', 4)
    c.grille(rounded([(.60, .315), (.70, .345), (.705, .465), (.655, .455)], .015), -1.74, 'vanes', 2, both=True)
    # Blade lamps sweep up the fender.
    lp = rounded([(.36, .505), (.56, .535), (.715, .625), (.735, .690), (.60, .620), (.40, .545)], [.012, .03, .03, .010, .05, .012]); c.lamp(lp, -1.62, inset=.045)
    top = lambda x: lerp(.527, .668, smooth(.36, .76, x) ** 1.15); c.strip([(x, top(x)) for x in np.linspace(.385, .718, 18)], .0062, 'head', .022)
    for x in (.50, .57, .635): c.projector(x, top(x) - .017, .0125, .034)
    tl = rounded([(.10, .715), (.40, .735), (.455, .800), (.44, .835), (.10, .780)], .015); c.lamp(tl, 1.96, rear=True, lens='smoke', inset=.04)
    c.strip([(x, lerp(.765, .815, (x - .11) / .33)) for x in np.linspace(.115, .435, 14)], .007, 'tail', .018, rear=True)
    for d in (.0, .018): c.strip([(x, lerp(.733, .778, (x - .13) / .30) - d * .8) for x in np.linspace(.135, .425, 12)], .0055, 'brake', .020, rear=True)
    c.plate(.555, .225, .070); c.diffuser(rounded(sym([(.42, .15), (.37, .355)]), .03), 1.90, 3)
    c.exhaust(0, .315, .05) ; c.vent(rounded([(-.94, .40), (-.86, .39), (-.79, .74), (-.845, .755)], .015), .10, 3); c.vent(rounded([(1.79, .42), (1.85, .42), (1.89, .60), (1.85, .62)], .012), .07, 2)
    c.louvre(rounded([(.24, -1.50), (.42, -1.44), (.43, -1.10), (.27, -1.14)], .02), 6); c.blade_pair(1.99, 2.11, .04, .27)

def moss(c):
    c.base(); c.splitter(.035, .130, .80, 'black')
    c.grille(rounded(sym([(.38, .405), (.42, .60), (.36, .645)]), .02), -2.12, 'vanes', 17, .035); c.add(tube([(x, y, c.p.front(x, y) - .002) for x, y in rounded(sym([(.392, .395), (.434, .603), (.365, .657)]), .025)], .0075, 'alloy', 8, closed=True))
    c.grille(rounded(sym([(.56, .24), (.60, .33)]), .02), -2.10, 'slats', 3, .04)
    # Vertical lamps on the corners, front and rear.
    lp = rounded([(.655, .44), (.755, .44), (.775, .675), (.675, .675)], .016); c.lamp(lp, -1.90, inset=.05)
    for x in (.682, .748): c.strip([(x + (y - .44) * .085, y) for y in np.linspace(.455, .660, 12)], .0060, 'head', .022)
    for y in (.505, .565, .625): c.projector(.716 + (y - .44) * .085, y, .0165, .034)
    tl = rounded([(.715, .50), (.800, .50), (.800, .845), (.735, .845)], .014); c.lamp(tl, 1.95, rear=True, lens='smoke', inset=.045)
    c.strip([(lerp(.742, .755, t), lerp(.52, .828, t)) for t in np.linspace(0, 1, 14)], .008, 'tail', .018, rear=True); c.strip([(lerp(.774, .778, t), lerp(.52, .828, t)) for t in np.linspace(0, 1, 14)], .008, 'brake', .020, rear=True)
    c.strip([(x, .795) for x in np.linspace(-.52, .52, 24)], .0060, 'alloy', -.002, rear=True, both=False)
    c.plate(.675); c.diffuser(rounded(sym([(.60, .15), (.56, .32)]), .02), 1.95, 3)
    for x in (.49, .58): c.exhaust(x, .275, .034)
    c.vent(rounded([(-.93, .54), (-.80, .54), (-.79, .60), (-.92, .60)], .012), .07, 2)
    for sx in (-1, 1):
        zs = np.linspace(.10, 1.72, 18); x = .525; c.inside(tube([(sx * x, c.q.top(x, z) + .034 * min(1, 9 * min((z - .10) / 1.62, (1.72 - z) / 1.62)) + .004, z) for z in zs], .0115, 'alloy', 8, flat=.8))
        for z in (.30, .90, 1.50): c.inside(box(.022, .034, .05, sx * x, c.q.top(x, z) + .018, z, .006, 'alloy'))
    y = c.q.top(0, 1.96); c.inside(shade(prism(spline([(1.88, y - .004), (2.02, y + .012), (2.16, y - .004), (2.15, y - .018), (2.0, y - .022), (1.90, y - .02)], 4), 'x', -.52, .52, 'paint'), 40)); c.inside(tube([(x, y - .016, 2.145) for x in (-.18, 0, .18)], .005, 'brake', 6)); 
    for sx in (-1, 1): o = box(.44, .010, .15, sx * .27, y + .016, 2.065, .004, 'carbon', rot=(.02, 0, 0)); c.blades.append((o, (sx * .27, y + .010, 2.14)))

def lux(c):
    c.base(); c.splitter(.05, .118, .82)
    c.grille(rounded([(.10, .215), (.60, .235), (.70, .345), (.52, .375), (.16, .315)], .02), -1.84, 'slats', 3, .045, both=True)
    lp = rounded([(.40, .465), (.725, .515), (.735, .575), (.42, .505)], .012); c.lamp(lp, -1.58, inset=.045)
    for x in (.455, .565, .675):
        y = lerp(.487, .546, (x - .40) / .33); c.strip([(x + d, y + d * .18) for d in np.linspace(-.036, .036, 6)], .0085, 'head', .022)
    tl = rounded(sym([(.775, .765), (.785, .850), (.74, .868)]), .012); c.pocket(tl, 1.90, both=False, material='black'); c.add(*c.skin(grow(tl, .001), 'smoke', -.0015, both=False, rear=True), *c.skin(grow(tl, -.001), 'lampback', -.05, both=False, rear=True))
    for x in (.40, .55, .70): c.strip([(x + d, .838) for d in np.linspace(-.052, .052, 7)], .009, 'tail', .020, rear=True); c.strip([(x + d, .800) for d in np.linspace(-.052, .052, 7)], .010, 'brake', .020, rear=True)
    c.plate(.63, .24, .066); c.diffuser(rounded(sym([(.70, .16), (.62, .45)]), .02), 1.76, 7)
    for x in (.075,): c.exhaust(x, .455, .050)
    # Big side intakes feed the engine behind the doors.
    c.vent(rounded([(.60, .46), (.86, .50), (.93, .72), (.86, .815), (.70, .77)], .03), .17, 3); c.louvre(rounded([(.22, -1.60), (.46, -1.52), (.50, -1.22), (.27, -1.26)], .03), 5, .12)
    for i in range(6): z = lerp(1.06, 1.66, i / 5); w = lerp(.40, .33, i / 5); c.inside(box(w * 2, .010, .085, 0, c.q.top(0, z) + .004, z, .004, 'black', rot=(.05, 0, 0)))
    for sx in (-1, 1): c.add(tube([(sx * .50, c.p.top(.5, 1.98) - .01, 1.98), (sx * .50, 1.05, 2.06)], .014, 'black', 8, flat=.5))
    wing = [(2.00, 1.052), (2.05, 1.072), (2.14, 1.080), (2.24, 1.076), (2.24, 1.068), (2.14, 1.066), (2.05, 1.050)]; c.add(shade(prism(spline(wing + wing[:1], 3)[:-1], 'x', -.76, .76, 'carbon'), 40))
    for sx in (-1, 1): c.add(box(.010, .085, .27, sx * .765, 1.06, 2.12, .004, 'carbon'))
    c.blade_pair(1.93, 2.07, .05, .46)
