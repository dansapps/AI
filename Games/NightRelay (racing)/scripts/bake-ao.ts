// Bakes per-vertex ambient occlusion for the cabin.  node scripts/bake-ao.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { fork } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshBVH } from 'three-mesh-bvh'
import { cockpitParts, pivotMatrix } from '../src/render/CockpitGeo.ts'

const parts = cockpitParts()
const placed = parts.map(p => { const g = new THREE.BufferGeometry(); g.setAttribute('position', p.geo.attributes.position.clone()); g.setAttribute('normal', p.geo.attributes.normal.clone()); if (p.pivot) { const m = pivotMatrix(p.pivot); g.applyMatrix4(m) } return g })
if (process.send) process.on('message', (m: { k: number; n: number }) => {
  const bvh = new MeshBVH(mergeGeometries(placed)!), ray = new THREE.Ray(), o = new THREE.Vector3(), nn = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), RAYS = 40, FAR = 0.42
  const dirs = Array.from({ length: RAYS }, (_, i) => { const u = (i + 0.5) / RAYS, a = i * 2.399963, r = Math.sqrt(u); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)] })
  const out: [number, number[]][] = []
  placed.forEach((g, pi) => {
    if (pi % m.n !== m.k) return
    const p = g.attributes.position, q = g.attributes.normal, res: number[] = [], cache = new Map<string, number>()
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i), q.getX(i), q.getY(i), q.getZ(i)].map(v => Math.round(v * 2000)).join()
      const hit = cache.get(key); if (hit !== undefined) { res.push(hit); continue }
      nn.set(q.getX(i), q.getY(i), q.getZ(i)); o.set(p.getX(i), p.getY(i), p.getZ(i)).addScaledVector(nn, 0.0012)
      t.set(Math.abs(nn.y) > 0.9 ? 1 : 0, Math.abs(nn.y) > 0.9 ? 0 : 1, 0).cross(nn).normalize(); b.crossVectors(nn, t)
      let s = 0
      for (const d of dirs) { ray.origin.copy(o); ray.direction.set(0, 0, 0).addScaledVector(t, d[0]).addScaledVector(b, d[1]).addScaledVector(nn, d[2]); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, FAR); s += h ? Math.pow(h.distance / FAR, 0.8) * 0.8 : 1 }
      const v = Math.round(255 * Math.min(1, Math.pow(s / RAYS, 1.15))); cache.set(key, v); res.push(v)
    }
    out.push([pi, res])
  })
  process.send!(out); process.disconnect?.()
})
else {
  const n = Math.max(1, availableParallelism() >> 1), t0 = performance.now(), dir = fileURLToPath(new URL('../public/assets/', import.meta.url))
  const all = (await Promise.all(Array.from({ length: n }, (_, k) => new Promise<[number, number[]][]>((ok, no) => { const c = fork(fileURLToPath(import.meta.url)); c.on('message', m => ok(m as [number, number[]][])); c.on('error', no); c.send({ k, n }) })))).flat().sort((a, b) => a[0] - b[0])
  mkdirSync(dir, { recursive: true })
  writeFileSync(dir + 'cockpit-ao.json', JSON.stringify(all.map(([i, a]) => [i + ':' + parts[i].name, a.length]))); writeFileSync(dir + 'cockpit-ao.bin', Uint8Array.from(all.flatMap(a => a[1])))
  console.log(`${parts.length} parts, ${all.reduce((a, q) => a + q[1].length, 0)} vertices, ${((performance.now() - t0) / 1000).toFixed(1)} s, mean ${(all.flatMap(a => a[1]).reduce((a, v) => a + v, 0) / all.reduce((a, q) => a + q[1].length, 0) / 255).toFixed(2)}`)
}
