// node tools/pack.mjs   makes Kestrel.html: the whole game in one file that opens by double click
import { build } from 'vite'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const root = process.cwd(),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kestrel-'))
await build({
  root, configFile: false, publicDir: false, base: './', logLevel: 'warn',
  resolve: { alias: [{ find: /^\.\/world$/, replacement: path.join(root, 'tools/world-offline.ts') }] },
  build: { outDir: tmp, assetsInlineLimit: 1e9, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 1e5, rollupOptions: { output: { inlineDynamicImports: true } } },
})
let html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8')
const inline = (re, wrap) => {
  html = html.replace(re, (_, f) => wrap(fs.readFileSync(path.join(tmp, f), 'utf8')))
}
inline(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (t) => '<style>' + t.replaceAll('</style', '<\\/style') + '</style>')
let script = ''
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, f) => {
  script += fs.readFileSync(path.join(tmp, f), 'utf8')
  return ''
})
if (!script || /(src|href)="\.\//.test(html)) throw Error('Something was left outside the file')
// the survey photos as WebP: the same picture in two thirds of the space
const cache = path.join(root, '.cache/webp')
fs.mkdirSync(cache, { recursive: true })
const files = []
for (const n of fs.readdirSync('public/ops').sort()) files.push(['ops/' + n, 'public/ops/' + n, n.split('.').pop()])
files.push(['earth.jpg', 'public/earth.jpg', 'jpg'])
for (const n of fs.readdirSync('public/wachusett').sort()) {
  const from = 'public/wachusett/' + n
  if (n.endsWith('.jpg') && n !== 'overview.jpg') {
    const to = path.join(cache, n.replace('.jpg', '.webp'))
    if (!fs.existsSync(to) || fs.statSync(to).mtimeMs < fs.statSync(from).mtimeMs) execFileSync('magick', [from, '-quality', '76', to])
    files.push(['wachusett/' + n, to, 'webp'])
  } else files.push(['wachusett/' + n, from, n.split('.').pop()])
}
const body = files.map(([name, from, kind]) => `<script type="text/plain" id="file:${name}" data-kind="${kind}">${fs.readFileSync(from).toString('base64')}</script>`).join('\n')
// Replacement strings may contain $, so put the pieces together by position
const at = html.lastIndexOf('</body>')
html = html.slice(0, at) + body + '\n<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script>\n' + html.slice(at)
fs.writeFileSync('Kestrel.html', html)
fs.rmSync(tmp, { recursive: true, force: true })
console.log('Kestrel.html', (fs.statSync('Kestrel.html').size / 1048576).toFixed(1), 'MB,', files.length, 'files inside')
