import { limit } from './aircraft'
export const pads = [
  [0, 0, 12],
  [305, -1120, 12],
]
export function random(seed = 82775) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
const rng = random(),
  n = Float32Array.from({ length: 65536 }, () => rng() - 0.5)
const smooth = (x: number) => x * x * (3 - 2 * x)
export function noise(x: number, z: number) {
  const a = Math.floor(x),
    b = Math.floor(z),
    f = smooth(x - a),
    g = smooth(z - b)
  const j = (a + 256 * b) & 65535
  return (
    (1 - g) * ((1 - f) * n[j] + f * n[(j + 1) & 65535]) +
    g * ((1 - f) * n[(j + 256) & 65535] + f * n[(j + 257) & 65535])
  )
}
export function shore(x: number, z: number) {
  const a = x + 330 * Math.sin(z * 0.0017) + 175 * Math.sin(z * 0.0034)
  const edge = 720 + 220 * Math.sin(z * 0.003) + 90 * Math.cos(z * 0.007)
  return Math.max(
    Math.min(Math.abs(a) - edge, Math.hypot(x - 120, z + 570) - 600),
    z - 45,
    -z - 5710,
    270 - Math.hypot(x - 665, z + 2110),
    180 - Math.hypot(x + 380, z + 3050),
    260 - Math.hypot(x + 720, z + 3800),
  )
}
export function land(x: number, z: number) {
  const d =
    shore(x, z) + noise(x / 200, z / 200) * 125 + noise(x / 47, z / 47) * 31 + noise(x / 14, z / 14) * 6
  let h =
    d < 0
      ? Math.max(-48, d * 0.35)
      : Math.min(620, d * 0.235) *
          (1 +
            noise(x / 1050, z / 1050) * 1.32 +
            noise(x / 405, z / 405) * 0.59 +
            noise(x / 126, z / 126) * 0.18) +
        Math.min(1, d / 100) * (noise(x / 39, z / 39) * 5 + noise(x / 11, z / 11))
  const flat = Math.min(
    Math.hypot(Math.max(0, Math.abs(x) - 290), z - 65) - 110,
    Math.hypot(x, z) - 85,
    Math.hypot(x - 305, z + 1120) - 61,
  )
  if (flat <= 0) return 12
  h += (12 - h) * smooth(limit(1 - flat / 100, 0, 1))
  return h
}
// Use the same diagonal and spacing as the rendered height field.
function grid(x: number, z: number) {
  const w = Math.abs(x) < 2400 && z >= -4800 && z < 1200 ? 7.5 : 15
  const i = Math.floor(x / w) * w,
    j = Math.floor(z / w) * w,
    u = (x - i) / w,
    v = (z - j) / w
  return u + v < 1
    ? land(i, j) * (1 - u - v) + land(i + w, j) * u + land(i, j + w) * v
    : land(i + w, j + w) * (u + v - 1) + land(i + w, j) * (1 - v) + land(i, j + w) * (1 - u)
}
function strike(x: number, y: number, z: number, r: number) {
  if (y > 23) return false
  if (
    z > 104 - r &&
    z < 142 + r &&
    x > -132 - r &&
    x < 140 + r &&
    Math.abs(x + 110 - 76 * Math.round((x + 110) / 76)) < 22 + r
  )
    return true
  for (const [px, pz, h] of pads) {
    if (y < h + 6 && Math.hypot(x - px - 14, z - pz + 19) < r + 0.06) return true
    if (y < h + 1.65 && Math.abs(x - px) < 24 + r && Math.abs(z - pz - 21) < r + 0.05) return true
  }
  return false
}
export const lake = {
  strike,
  height: (x: number, z: number) => Math.max(0, grid(x, z)),
  water: (x: number, z: number) => grid(x, z) < 0,
}
