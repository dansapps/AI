import sys, os, time; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import cars, preview, build
a = sys.argv[sys.argv.index('--') + 1:]; name, out, views = a[0], a[1], a[2].split(','); w, h = (int(a[3]), int(a[4])) if len(a) > 4 else (800, 450)
reset(); t = time.time(); c = cars.make(name); print('fit', c.fit, 'built', round(time.time() - t, 1)); spec = c.k
tri = lambda os: sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in os)
W = build.wheel(spec['rim']); print('tris body', tri(c.parts), 'cabin', tri(c.cabin), 'blades', tri([b for b, _ in c.blades]), 'wheel', tri(W.values()))
by = {}
for o in c.parts + c.cabin: by[o.data.materials[0].name] = by.get(o.data.materials[0].name, 0) + tri([o])
print('by material', by)
for sx in (-1, 1):
    for z in (-build.WZ, build.WZ):
        for n, o in W.items():
            d = o.copy(); link(d); d.matrix_world = Matrix.Translation(g(sx * build.WT, build.WY, z)) @ (Matrix.Rotation(math.pi, 4, 'Z') if sx < 0 else Matrix())
for o in W.values(): o.hide_render = True
N = preview.node; preview.setup(w, h, 48)
N('paint', spec['paint'], spec.get('rough', .32), spec.get('metal', .6), 1); N('glass', (.02, .025, .03), .03, 0, 0, alpha=.62); N('trim', (.008, .008, .009), .35, 0); N('black', (.010, .010, .011), .5, 0); N('gap', (.002, .002, .002), .9, 0); N('liner', (.006, .006, .006), .9, 0); N('cabin', (.012, .012, .013), .8, 0); N('headliner', (.02, .02, .02), .9, 0)
N('carbon', (.014, .015, .017), .35, .2, .5); N('mesh', (.006, .006, .007), .6, .3); N('alloy', (.6, .62, .65), .25, 1); N('lens', (.9, .95, 1), .02, 0, 0, alpha=.10); N('smoke', (.02, .004, .003), .04, 0, 0, alpha=.45); N('lampback', (.02, .02, .022), .3, .6); N('head', (1, 1, 1), .3, 0, 0, (1, 1.05, 1.15, 9)); N('tail', (.3, 0, 0), .3, 0, 0, (1, .03, .01, 5)); N('brake', (.2, .0, .0), .3, 0, 0, (1, .02, .01, .7))
N('plate', (.75, .74, .68), .5, 0); N('platelight', (1, 1, 1), .5, 0, 0, (1, .95, .8, 2)); N('mirror', (.5, .55, .6), .05, 1); N('seat', (.03, .022, .018), .6, 0); N('suit', (.05, .055, .065), .8, 0); N('helmet', spec['accent'], .25, .1, 1); N('visor', (.01, .01, .012), .05, 0, 1)
N('rubber', (.012, .012, .012), .75, 0); N('rim', spec.get('rim_color', (.05, .052, .056)), .28, .9, .3); N('hubcap', spec['accent'], .3, .6); N('iron', (.35, .36, .38), .3, 1); N('caliper', spec['accent'], .35, .2, .6)
for v in views: preview.shoot(f'{out}-{v}.png', *preview.VIEWS[v])
print('time', round(time.time() - t, 1))
