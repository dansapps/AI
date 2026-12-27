import { defineConfig } from 'vite'
import { cpSync, existsSync } from 'node:fs'
for (const folder of ['Workers', 'ThirdParty', 'Assets', 'Widgets']) {
  const src = 'node_modules/@cesium/engine/Build/' + folder
  if (existsSync(src)) cpSync(src, 'public/cesium/' + folder, { recursive: true })
}
cpSync('node_modules/three/examples/jsm/libs/draco/gltf', 'public/draco', { recursive: true })
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 1250 } })
