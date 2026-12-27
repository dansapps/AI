"""Raven Fjord: shapes the mountains, lets water carve them, then levels the sites.

python3 tools/fjord.py [preview.png]   needs numpy (and ImageMagick for the preview)

Writes public/ops/fjord.bin (gzip): 1025 x 1025 heights at 12 m, 16 bit, stored as the
difference from a prediction by the neighbours, followed by a 513 x 513 map of where
water ran. src/fjord.ts reads it.
"""
import ctypes, gzip, subprocess, sys, tempfile, time
import numpy as np

HALF, CELL, N = 6144.0, 12.0, 1025
F = np.float32
rng = np.random.default_rng(41)

# x and z in metres, half width of the floor, how far the walls reach out, floor height
PATHS = [
    # the big water in the south, through the narrows to the junction
    [(-300, 5200, 520, 900, -46), (-500, 3900, 620, 900, -52), (-250, 2500, 470, 800, -50), (450, 1200, 420, 700, -46),
     (700, 100, 430, 620, -44), (350, -900, 330, 520, -40), (-150, -1650, 190, 330, -30), (-650, -2150, 74, 170, -22),
     (-1050, -2650, 58, 150, -18), (-900, -3200, 66, 160, -18), (-350, -3480, 56, 150, -18), (250, -3400, 60, 150, -18),
     (700, -3700, 66, 170, -18), (1050, -4150, 120, 260, -24), (1500, -4700, 430, 520, -36), (1900, -5000, 420, 560, -36)],
    # the eastern arm
    [(700, 100, 380, 620, -44), (1700, 300, 330, 600, -40), (2700, 150, 360, 620, -40), (3700, 700, 420, 700, -40), (4700, 1500, 480, 800, -40)],
    # a dry valley with a road
    [(-350, 1700, 60, 420, 10), (-1300, 1250, 150, 460, 22), (-2300, 700, 190, 520, 34), (-3200, -200, 170, 520, 46),
     (-3700, -1300, 180, 520, 58), (-3500, -2500, 200, 560, 66), (-3000, -3500, 230, 600, 70)],
    # a side gorge that leaves the canyon to the west
    [(-1050, -2650, 50, 150, -14), (-1700, -2850, 46, 170, 24), (-2400, -2950, 60, 260, 56), (-3000, -3300, 110, 420, 68)],
]
# x, z, height, flat radius, blend. The first is the player's base.
SITES = [
    (-1500, 3350, 14, 150, 170), (1980, 1000, 9, 190, 150), (2350, -1900, None, 60, 130), (-2250, 640, 36, 120, 150),
    (2350, -4430, 13, 210, 170), (-3450, -2350, 68, 150, 170), (520, 2260, 12, 70, 110), (-1700, -900, None, 40, 90),
    (1050, -2500, None, 45, 100), (3650, 1720, 10, 120, 140), (900, -5150, 11, 90, 120), (-1750, -2350, None, 36, 90),
]

def grid(n):
    a = np.linspace(-HALF, HALF, n, dtype=F)
    return np.meshgrid(a, a)

def perlin(x, z, seed):
    r = np.random.default_rng(seed)
    a = r.random((256, 256), dtype=F) * 2 * np.pi
    gx, gz = np.cos(a), np.sin(a)
    i, j = np.floor(x).astype(np.int32), np.floor(z).astype(np.int32)
    u, v = x - i, z - j
    f = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    def g(di, dj):
        ii, jj = (i + di) & 255, (j + dj) & 255
        return gx[jj, ii] * (u - di) + gz[jj, ii] * (v - dj)
    U, V = f(u), f(v)
    return ((g(0, 0) * (1 - U) + g(1, 0) * U) * (1 - V) + (g(0, 1) * (1 - U) + g(1, 1) * U) * V) * 1.5

def fbm(x, z, seed, octaves=5, gain=0.5, ridged=False):
    s, a, w = 0, 1, 1
    total = 0
    for k in range(octaves):
        n = perlin(x * 2**k, z * 2**k, seed + k)
        if ridged:
            n = np.clip(1 - np.abs(n), 0, 1) ** 2.2 * w
            w = np.clip(n * 1.7, 0, 1)
        s = s + n * a
        total += a
        a *= gain
    return s / total

def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)

def lift(x, z):
    """How fast each place rises: high round the rim, a plateau where the canyon will be."""
    qx = x / 3100 + fbm(x / 2300, z / 2300, 11, 3) * 0.5
    qz = z / 3100 + fbm(x / 2300, z / 2300, 17, 3) * 0.5
    r = np.hypot(x, z) / HALF
    rim = smooth((r - 0.5) / 0.55)
    peaks = np.clip(fbm(qx, qz, 23, 4) * 1.5 + 0.55, 0.12, 1.5)
    canyon = np.exp(-(((x + 200) / 1800) ** 2 + ((z + 2800) / 1050) ** 2))
    return (peaks * (0.62 + 0.75 * rim)) * (1 - 0.35 * canyon) + 0.2 * canyon

def carve(h, x, z, paths=PATHS):
    wob = fbm(x / 420, z / 420, 61, 4) * 95 + fbm(x / 130, z / 130, 67, 3) * 26
    for path in paths:
        best = np.full_like(h, 1e9)
        out = np.zeros_like(h)
        fl = np.zeros_like(h)
        p = np.array(path, dtype=F)
        # round the corners of the line first
        t = np.linspace(0, len(p) - 1, (len(p) - 1) * 10 + 1)
        q = np.empty((len(t), 5), F)
        for n, a in enumerate(t):
            i = min(int(a), len(p) - 2); u = a - i
            p0, p1, p2, p3 = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
            q[n] = 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u**3)
        for a, b in zip(q[:-1], q[1:]):
            d = b[:2] - a[:2]
            s = np.clip(((x - a[0]) * d[0] + (z - a[1]) * d[1]) / (d @ d + 1e-6), 0, 1)
            dist = np.hypot(x - a[0] - d[0] * s, z - a[1] - d[1] * s)
            w = a[2] + (b[2] - a[2]) * s
            reach = a[3] + (b[3] - a[3]) * s
            k = (dist + wob * np.clip(w / 260, 0.16, 1) - w) / reach
            m = k < best
            best = np.where(m, k, best)
            fl = np.where(m, a[4] + (b[4] - a[4]) * s, fl)
        t = np.clip(best, -0.25, 1)
        wall = np.where(t < 0, 0, smooth(t) * 0.45 + 0.55 * np.clip(t, 0, 1) ** 0.85)
        deep = fl * np.where(fl < 0, np.clip(0.35 - best * 2.4, 0.0, 1), 1)
        h = np.minimum(h, deep * (1 - wall) + np.maximum(h, fl + 4) * wall)
    return h

def up(a, n):
    m = a.shape[0]
    t = np.linspace(0, m - 1, n); i = np.minimum(t.astype(int), m - 2); u = (t - i).astype(F)
    a = a[i] * (1 - u)[:, None] + a[i + 1] * u[:, None]
    return a[:, i] * (1 - u) + a[:, i + 1] * u

def rivers(h, rise, fixed, cell, steps, dt, creep, talus):
    area = np.zeros_like(h)
    lib.rivers(h.ctypes.data_as(P), rise.ctypes.data_as(P), fixed.ctypes.data_as(ctypes.c_void_p), area.ctypes.data_as(P), h.shape[0],
               *map(ctypes.c_float, (cell, 0.034, 0.45, dt)), steps, *map(ctypes.c_float, (creep, talus)))
    return h, area

t0 = time.time()
P = ctypes.POINTER(ctypes.c_float)
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-o', tmp + '/rivers.so', 'tools/rivers.c', '-lm'], check=True)
    lib = ctypes.CDLL(tmp + '/rivers.so')
# the open water and the dry valley are where the rivers end; the gorges are cut afterwards
WIDE = [PATHS[0][:7], PATHS[0][-2:], PATHS[1], PATHS[2]]
def inside(x, z):
    m = np.zeros(x.shape, bool); lev = np.zeros(x.shape, F)
    for path in WIDE:
        c = carve(np.full(x.shape, 1000.0, F), x, z, [[(a, b, w, 1.0, f) for a, b, w, _, f in path]])
        lev = np.where(~m & (c < 90), c, lev); m |= c < 90
    return m, lev
# large ridges first, on a coarse grid; every finer grid only adds its own size of gully
h = None
for n, steps, dt, creep, talus, rough in ((257, 330, 5.0, 0.03, 0.95, 60), (513, 26, 4.0, 0.22, 1.05, 14), (N, 6, 3.0, 0.3, 1.2, 7)):
    x, z = grid(n)
    m, lev = inside(x, z)
    cell = 2 * HALF / (n - 1)
    h = 40 + fbm(x / 900, z / 900, 91, 5) * rough if h is None else up(h, n) + fbm(x / cell / 9, z / cell / 9, 71 + n, 3) * rough
    h, area = rivers(np.where(m, np.maximum(lev, -1), h).astype(F), (lift(x, z) * 3).astype(F), m.astype(np.uint8), cell, steps, dt, creep, talus)
    print(n, round(time.time() - t0, 1), 'top', h.max(), 'spread', np.percentile(h[~m], [50, 90, 99]).round())
h = np.where(m, lev, h)
flow = np.log1p(area / 4000.0)
# steep faces break into ribs, gentle ones stay smooth
gy, gx = np.gradient(h, CELL)
steep = smooth((np.hypot(gx, gy) - 0.45) / 0.6)
h += steep * ((fbm(x / 120, z / 120, 77, 4, 0.55, True) - 0.4) * 34) + smooth((h - 6) / 60) * fbm(x / 60, z / 60, 83, 3) * 5
h = carve(h.astype(F), x, z, [PATHS[0][5:-1], PATHS[3]])
h = np.where(m, np.minimum(h, lev), h)
# banks: the first metres above the water are a beach, not a step
h = np.where((h > 0) & (h < 5), h * 0.75 + 0.2, h)
levels = []
for sx, sz, sy, flat, blend in SITES:
    d = np.hypot(x - sx, z - sz)
    if sy is None: sy = float(np.percentile(h[d < flat * 1.2], 72))
    k = smooth(1 - (d - flat) / blend)
    h = h * (1 - k) + sy * k
    levels.append(round(sy, 1))
assert np.isfinite(h).all(), 'the erosion ran away'
print('seconds', round(time.time() - t0, 1), 'range', h.min(), h.max(), 'site levels', levels)

lo, step = -80.0, 0.03
q = np.clip(np.round((h - lo) / step), 0, 65535).astype(np.int64)
pred = np.zeros_like(q)
pred[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]
pred[0, 1:] = q[0, :-1]; pred[1:, 0] = q[:-1, 0]
e = (q - pred) & 0xFFFF
e = np.where(e < 32768, e * 2, (65535 - e) * 2 + 1).astype(np.uint16)
f = np.clip(flow[::2, ::2] * 34, 0, 255).astype(np.uint8)
raw = (e >> 8).astype(np.uint8).tobytes() + (e & 255).astype(np.uint8).tobytes() + np.diff(f.astype(np.int16), axis=1, prepend=0).astype(np.uint8).tobytes()
data = gzip.compress(raw, 9, mtime=0)
open('public/ops/fjord.bin', 'wb').write(data)
print('bytes', len(data))
if len(sys.argv) > 1:
    gy, gx = np.gradient(h, CELL)
    n = 1 / np.sqrt(1 + gx * gx + gy * gy)
    lit = np.clip((0.55 * gx + 0.45 * gy + 0.7) * n, 0, 1)
    rgb = np.stack([lit * 190 + 30, lit * 190 + 30, lit * 180 + 30], -1)
    rgb[h < 0] = [40, 80, 120]
    rgb[h > 620] += 35
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    subprocess.run(['magick', '-size', f'{N}x{N}', '-depth', '8', 'rgb:-', sys.argv[1]], input=rgb.tobytes(), check=True)
