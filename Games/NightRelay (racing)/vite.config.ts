import { defineConfig } from 'vite'

// The page lives in src/. Relative base: the build runs from any folder of a static server.
// scripts/pack.ts then turns the build into NightRelay.html, which needs no server at all.
export default defineConfig({
  root: 'src', base: './', publicDir: '../public',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 2500, sourcemap: false },
  server: { port: 5173, fs: { allow: ['..'] }, watch: { usePolling: true, interval: 400 } },
})
