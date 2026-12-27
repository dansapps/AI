// Prints route facts and writes an SVG plan and elevation check.  node scripts/plot-track.ts [out.svg]
import { writeFileSync } from 'node:fs'
import { TRACK, newFrame, newLoc, ROUTE } from '../src/track/TrackGraph.ts'
const f = newFrame()
let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9
const paths = TRACK.edges.map(e => { let d = ''; for (let i = 0; i < e.count; i += 8) { d += `${d ? 'L' : 'M'}${e.x[i].toFixed(1)} ${e.z[i].toFixed(1)}`; minX = Math.min(minX, e.x[i]); maxX = Math.max(maxX, e.x[i]); minZ = Math.min(minZ, e.z[i]); maxZ = Math.max(maxZ, e.z[i]) } return d })
const labels: string[] = []
for (let p = 0; p <= 8400; p += 400) { const l = TRACK.fromProgress(p, 'low', newLoc()); TRACK.sample(l.edge, l.s, f); labels.push(`<circle cx="${f.pos.x}" cy="${f.pos.z}" r="14" fill="#c60"/><text x="${f.pos.x + 25}" y="${f.pos.z}" font-size="70">${p}</text>`) }
const pad = 200
writeFileSync(process.argv[2] ?? 'track.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="1100" viewBox="${minX - pad} ${minZ - pad} ${maxX - minX + 2 * pad} ${maxZ - minZ + 2 * pad}"><rect x="${minX - pad}" y="${minZ - pad}" width="100%" height="100%" fill="#fff"/>${paths.map((d, i) => `<path d="${d}" fill="none" stroke="${['#222', '#1668a8', '#1a9850', '#555'][i]}" stroke-width="${i === 2 ? 11 : 15}"/>`).join('')}${labels.join('')}</svg>`)
for (const e of TRACK.edges) {
  let gmax = 0, rmin = 1e9, vk = 0
  for (let i = 1; i < e.count - 1; i++) { gmax = Math.max(gmax, Math.abs(e.grade[i])); rmin = Math.min(rmin, 1 / Math.max(1e-6, Math.abs(e.kappa[i]))); vk = Math.max(vk, Math.abs(e.grade[i + 1] - e.grade[i - 1]) / (2 * e.ds)) }
  console.log(e.name.padEnd(18), 'length', e.length.toFixed(1), 'max grade', (gmax * 100).toFixed(1) + '%', 'min R', rmin.toFixed(0), 'min vertical R', (1 / vk).toFixed(0))
}
console.log('express closure error', TRACK.closure.toExponential(2), 'm')
// Overpass check: closest plan distance with vertical clearance.
const lo = TRACK.edges[1], up = TRACK.edges[2]
let clear = 1e9, where = ''
for (let i = 0; i < up.count; i += 2) for (let j = 0; j < lo.count; j += 2) {
  const d = Math.hypot(up.x[i] - lo.x[j], up.z[i] - lo.z[j]); if (d < 11 && i > 60 && i < up.count - 60) { const h = up.y[i] - lo.y[j]; if (h < clear) { clear = h; where = `express ${i} m over port road ${j} m` } }
}
console.log('overpass minimum height difference', clear.toFixed(2), where)
let selfMin = 1e9, sw = ''
for (const a of TRACK.edges) for (const b of TRACK.edges) if (a.id !== 2 && b.id !== 2) for (let i = 0; i < a.count; i += 10) for (let j = 0; j < b.count; j += 10) {
  const pa = a.p0 + i, pb = b.p0 + j; if (pb - pa < 300) continue
  const d = Math.hypot(a.x[i] - b.x[j], a.z[i] - b.z[j]); if (d < selfMin) { selfMin = d; sw = `${pa} / ${pb}` }
}
console.log('closest approach of separate road parts', selfMin.toFixed(0), 'm at', sw, ROUTE.finish)
