import { readFile } from './files'
import { noise } from './lake'
import { limit } from './aircraft'
// Raven Fjord: 12 km of mountains around a fjord and a gorge. tools/fjord.py makes the heights.
export const HALF = 6144,
  CELL = 6,
  N = 2049
export type Site = { name: string; x: number; z: number; y: number; r: number }
const plan: [string, number, number, number][] = [
  ['base', -1500, 3350, 150],
  ['depot', 1980, 1000, 190],
  ['ridge', 2350, -1900, 60],
  ['village', -2250, 640, 120],
  ['harbor', 2350, -4430, 210],
  ['camp', -3450, -2350, 150],
  ['landing', 520, 2260, 70],
  ['west', -1700, -900, 40],
  ['gorge', 1050, -2500, 45],
  ['cove', 3650, 1720, 120],
  ['point', 900, -5150, 90],
  ['fork', -1750, -2350, 36],
]
// Roads, as lines in metres
export const roads: [number, number][][] = [
  [[-430, 1700], [-1300, 1290], [-2250, 720], [-2780, 330], [-3200, -200], [-3640, -1180], [-3560, -1900], [-3470, -2350], [-3300, -3000], [-3000, -3420]],
  [[-2250, 640], [-2310, 700]],
]
export type Fjord = ReturnType<typeof build>
function build(raw: Uint8Array) {
  // undo the prediction, then draw a finer grid through the points
  const n = 1025,
    m = n * n,
    q = new Uint16Array(m),
    src = new Float32Array(m)
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const e = (raw[k] << 8) | raw[m + k],
        d = e & 1 ? -((e + 1) >> 1) : e >> 1
      const p = i && j ? q[k - 1] + q[k - n] - q[k - n - 1] : i ? q[k - 1] : j ? q[k - n] : 0
      q[k] = p + d
      src[k] = q[k] * 0.03 - 80
    }
  const flow = new Uint8Array(513 * 513)
  for (let j = 0, k = 0; j < 513; j++)
    for (let i = 0, a = 0; i < 513; i++, k++) flow[k] = a = (a + raw[2 * m + k]) & 255
  const h = new Float32Array(N * N)
  const mid = (a: number, b: number, c: number, d: number) => (9 * (b + c) - a - d) / 16
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      h[2 * j * N + 2 * i] = src[k]
      if (i < n - 1)
        h[2 * j * N + 2 * i + 1] = mid(src[k - (i ? 1 : 0)], src[k], src[k + 1], src[k + (i < n - 2 ? 2 : 1)])
    }
  for (let j = 0; j < n - 1; j++) {
    const a = 2 * Math.max(0, j - 1) * N,
      b = 2 * j * N,
      c = b + 2 * N,
      d = 2 * Math.min(n - 1, j + 2) * N,
      o = b + N
    for (let i = 0; i < N; i++) h[o + i] = mid(h[a + i], h[b + i], h[c + i], h[d + i])
  }
  // small bumps, only where the ground is steep and dry
  for (let j = 1; j < N - 1; j++)
    for (let i = 1; i < N - 1; i++) {
      const k = j * N + i,
        y = h[k]
      if (y < 2) continue
      const s = Math.abs(h[k + 1] - h[k - 1]) + Math.abs(h[k + N] - h[k - N])
      if (s > 2.4) h[k] = y + noise(i * 0.43, j * 0.43) * Math.min(5.5, (s - 2.4) * 0.6)
    }
  const at = (i: number, j: number) => h[limit(j, 0, N - 1) * N + limit(i, 0, N - 1)]
  const height = (x: number, z: number) => {
    x = limit((x + HALF) / CELL, 0, N - 1.001)
    z = limit((z + HALF) / CELL, 0, N - 1.001)
    const i = Math.floor(x),
      j = Math.floor(z),
      u = x - i,
      v = z - j,
      k = j * N + i
    return u + v < 1
      ? h[k] * (1 - u - v) + h[k + 1] * u + h[k + N] * v
      : h[k + N + 1] * (u + v - 1) + h[k + 1] * (1 - v) + h[k + N] * (1 - u)
  }
  const slope = (x: number, z: number) => {
    const i = Math.round((x + HALF) / CELL),
      j = Math.round((z + HALF) / CELL)
    return Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * CELL)
  }
  const sites = Object.fromEntries(
    plan.map(([name, x, z, r]) => [name, { name, x, z, r, y: height(x, z) } as Site]),
  )
  // distance to the nearest road, coarse but quick
  const segs = roads.flatMap((l) => l.slice(1).map((b, i) => [l[i], b] as const))
  const road = (x: number, z: number) => {
    let best = 1e9
    for (const [a, b] of segs) {
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        t = limit(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1)
      best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t))
    }
    return best
  }
  // How thick the forest stands, 0 to 1
  const wood = (x: number, z: number) => {
    const y = height(x, z)
    if (y < 3.2 || y > 720) return 0
    const s = slope(x, z)
    if (s > 1.55) return 0
    // the gentle high faces lie under snow; only steep buttresses keep a toe-hold
    if (y > 545 && s < 0.8) return 0
    for (const p of Object.values(sites)) if (Math.hypot(x - p.x, z - p.z) < p.r + 18) return 0
    if (road(x, z) < 17) return 0
    const clump = noise(x / 330, z / 330) * 1.1 + noise(x / 90, z / 90) * 0.75
    // forest climbs well above the valley floor: treeline starts ~430 m, ragged to ~680 m
    const line = 1 - limit((y - 430 - clump * 130) / 140, 0, 1)
    // the flat valley is pasture with a few groves
    const flat = y < 80 && s < 0.07 ? 0.55 : 0
    return limit((1.85 + clump * 0.95 - flat * 1.9) * line, 0, 1) * (s > 1.05 ? 0.58 : s > 0.85 ? 0.8 : 1)
  }
  return { h, flow, height, slope, sites, road, wood, water: (x: number, z: number) => height(x, z) < 0 }
}
let ready: Promise<Fjord> | undefined
export const fjord = () =>
  (ready ??= (async () => {
    // some servers unpack .gz files on the way, so look at the first bytes instead of trusting a name
    const got = new Uint8Array(await readFile('ops/fjord.bin'))
    if (got[0] !== 0x1f || got[1] !== 0x8b) return build(got)
    const s = new Blob([got]).stream().pipeThrough(new DecompressionStream('gzip'))
    return build(new Uint8Array(await new Response(s).arrayBuffer()))
  })())
