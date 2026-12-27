import sys, os; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import forms, preview, time
name, out = sys.argv[sys.argv.index('--') + 1:][:2]; reset(); t = time.time(); s = getattr(forms, name)
b = forms.body_shell(s); h = forms.house_shell(s); print('fit error', b.error, h.error)
B = b.surface(3, 'body', 'paint'); H = h.surface(3, 'house', 'glass'); drop(b.cage, h.cage)
bm = bmesh.new(); bm.from_mesh(B.data); print('open edges', sum(1 for e in bm.edges if not e.is_manifold), 'faces', len(bm.faces), 'volume', bm.calc_volume(signed=True)); bm.free()
co = [ung(v.co) for v in B.data.vertices]; print('extents x', max(c[0] for c in co), 'z', min(c[2] for c in co), max(c[2] for c in co))
preview.setup(800, 450, 32); preview.node('paint', (.03, .035, .042), .3, .6, 1); preview.node('glass', (.004, .005, .006), .05, 0, 1)
for sx in (-1, 1):
    for z in (-1.375, 1.375): lathe([(.0, 0), (.22, .11), (.345, .12), (.345, -.12), (.0, -.12)], 'tire', at=(sx * .83, .345, z))
preview.node('tire', (.01, .01, .01), .6, 0)
for v in ('front', 'rear', 'side', 'top'): preview.shoot(f'{out}-{v}.png', *preview.VIEWS[v])
print('time', time.time() - t)
