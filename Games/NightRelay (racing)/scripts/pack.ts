// Packs the build into one HTML file that runs with a double-click: no server, no network, nothing beside it.
//   node scripts/pack.ts [dist] [NightRelay.html]
import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { extname, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'

const TYPES: Record<string, string> = { '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' }
const type = (file: string): string => TYPES[extname(file)] ?? 'application/octet-stream'
const NOTICE = '<!-- Night Relay: Glasswater Run. Everything is inside this one file. Contains Three.js (MIT license, (c) 2010-2026 three.js authors) and the Saira typeface (SIL Open Font License 1.1). -->'

/** Runs in the page before the game. Browsers block file requests from a page on disk, so this answers them from the blocks at the end of the file. */
function loader(): void {
  const base = new URL('./', document.baseURI).href, real = window.fetch.bind(window), cut = 'This copy of the game is incomplete. Copy the file again.'
  const whole = (): boolean => !!document.querySelector('[data-end]')
  document.addEventListener('readystatechange', () => { const p = document.querySelector('.boot .lede'); if (document.readyState === 'interactive' && !whole() && p) p.textContent = cut })
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : new URL(input, base).href
    if (!url.startsWith(base)) return real(input, init)
    if (!whole()) throw Object.assign(new Error(cut), { name: 'Incomplete' })
    const block = document.querySelector<HTMLScriptElement>(`script[data-file="${CSS.escape(url.slice(base.length))}"]`)
    if (!block) return new Response(null, { status: 404, statusText: 'Not in this file' })
    const text = block.textContent ?? '', quick = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> }).fromBase64
    const bytes = quick ? quick.call(Uint8Array, text) : Uint8Array.from(atob(text), c => c.charCodeAt(0))
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')), { headers: { 'Content-Type': block.type } })
  }
}

/** A script or style ends at the first closing tag, wherever it stands, so none may appear inside. */
const closed = (s: string, tag: 'script' | 'style'): string => tag === 'script' ? s.replace(/<(?=\/script|!--)/gi, '\\x3C') : s.replace(/<(?=\/style)/gi, '\\3C ')

export function pack(dist: string): { html: string; files: Map<string, Buffer>; blocks: string[] } {
  const files = new Map(readdirSync(dist, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => join(e.parentPath, e.name)).sort().map(f => [f.slice(join(dist, '/').length).split(sep).join('/'), readFileSync(f)]))
  const used = new Set(['index.html']), take = (name: string): Buffer => { const b = files.get(name); if (!b) throw new Error(`The page asks for ${name}, which is not in the build`); used.add(name); return b }
  const data = (name: string): string => `data:${type(name)};base64,${take(name).toString('base64')}`
  let style = '', script = ''
  let page = take('index.html').toString('utf8')
    .replace(/[ \t]*<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>\n?/g, (_, f: string) => { const dir = f.slice(0, f.lastIndexOf('/') + 1); style += take(f).toString('utf8').replace(/url\((['"]?)(?!data:)(?:\.\/)?([^'")]+)\1\)/g, (_m, _q, u: string) => `url(${data(dir + u)})`); return '' })
    .replace(/[ \t]*<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>\n?/g, (_, f: string) => { if (script) throw new Error('The build has more than one script. Packing needs exactly one.'); script = take(f).toString('utf8'); return '' })
    .replace(/(<link rel="icon"[^>]*href=")\.\/([^"]+)"/g, (_, a: string, f: string) => `${a}${data(f)}"`)
  if (!script || !style) throw new Error('No script or no stylesheet found in the build')
  if (/(?:src|href)="(?!data:)/.test(page)) throw new Error('The page still points at another file: ' + /(?:src|href)="(?!data:)[^"]*"/.exec(page)![0])
  const blocks = [...files.keys()].filter(f => !used.has(f)), put = (at: string, text: string): void => { if (!page.includes(at)) throw new Error(`No ${at} in the page`); page = page.replace(at, () => text) }
  put('<html', NOTICE + '\n<html'); put('</head>', `<style>${closed(style, 'style')}</style>\n</head>`)
  put('</body>', [`<script>(${closed(loader.toString(), 'script')})()</script>`, `<script type="module">${closed(script, 'script')}</script>`, ...blocks.map(f => `<script type="${type(f)}" data-file="${f}">${gzipSync(files.get(f)!, { level: 9 }).toString('base64')}</script>`), '<template data-end></template></body>'].join('\n'))
  return { html: page, files, blocks }
}

/** Reads the finished file back and compares every part with the build. */
export function verify(html: string, files: Map<string, Buffer>, blocks: string[]): void {
  for (const f of blocks) { const open = `data-file="${f}">`, i = html.indexOf(open) + open.length, b = gunzipSync(Buffer.from(html.slice(i, html.indexOf('</script>', i)), 'base64')); if (!b.equals(files.get(f)!)) throw new Error(`${f} was damaged while packing`) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = process.argv[2] ?? 'dist', out = process.argv[3] ?? 'NightRelay.html', { html, files, blocks } = pack(dist)
  // Written beside the target and swapped in at the end, so a reload never meets half a file.
  writeFileSync(out + '.part', html); const back = readFileSync(out + '.part', 'utf8'); if (back !== html) throw new Error('The file on disk differs from what was written'); verify(back, files, blocks); renameSync(out + '.part', out)
  console.log(`${out}: ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB, ${files.size} files inside, checked against the build`)
}
