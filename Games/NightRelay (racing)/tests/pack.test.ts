import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { pack, verify } from '../scripts/pack.ts'

const root = mkdtempSync(join(tmpdir(), 'night-relay-pack-')); let n = 0
afterAll(() => rmSync(root, { recursive: true }))
const PAGE = '<!doctype html>\n<html lang="en">\n<head>\n<link rel="icon" href="./icon.svg" type="image/svg+xml">\n  <script type="module" crossorigin src="./assets/i.js"></script>\n  <link rel="stylesheet" crossorigin href="./assets/i.css">\n</head>\n<body><div id="ui"></div></body>\n</html>\n'
function build(over: Record<string, string> = {}): string {
  const at = join(root, String(n++)), files = { 'index.html': PAGE, 'icon.svg': '<svg/>', 'assets/i.js': 'start()', 'assets/i.css': 'a{src:url(./f.woff2)}', 'assets/f.woff2': 'type', 'assets/cars/x.glb': 'car'.repeat(3000), 'audio/a b.wav': 'sound', ...over }
  for (const [f, s] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), s) }
  return at
}

describe('the single-file build', () => {
  it('holds every file byte for byte and points at nothing outside itself', () => {
    const p = pack(build()); expect(p.blocks).toEqual(['assets/cars/x.glb', 'audio/a b.wav']); expect(() => verify(p.html, p.files, p.blocks)).not.toThrow()
    expect([...p.html.matchAll(/(?:src|href)="([^"]*)"|url\(([^)]*)\)/g)].map(m => m[1] ?? m[2]).filter(u => !u.startsWith('data:'))).toEqual([])
    expect(p.html).toContain(`url(data:font/woff2;base64,${Buffer.from('type').toString('base64')})`); expect(p.html.trimEnd().endsWith('<template data-end></template></body>\n</html>')).toBe(true)
    // The check itself must notice damage.
    expect(() => verify(p.html.replace(/(data-file="assets\/cars\/x\.glb">)[^<]*/, '$1H4sIAAAAAAAAAwMAAAAAAAAAAAA='), p.files, p.blocks)).toThrow(/x\.glb was damaged/)
  })
  it('keeps text in the game code from ending the script early', () => {
    const p = pack(build({ 'assets/i.js': 'out = "</script><!--</SCRIPT>" + `$&$1`' })), code = /<script type="module">([\s\S]*?)<\/script>/.exec(p.html)![1]
    expect(new Function(`let out; ${code}; return out`)()).toBe('</script><!--</SCRIPT>$&$1'); expect(code).not.toMatch(/<\/script|<!--/i)
  })
  it('refuses a build it cannot hold in one piece', () => {
    expect(() => pack(build({ 'index.html': PAGE.replace('i.css', 'gone.css') }))).toThrow(/gone\.css, which is not in the build/)
    expect(() => pack(build({ 'index.html': PAGE.replace('</head>', '<script type="module" src="./assets/i.js"></script></head>') }))).toThrow(/more than one script/)
    expect(() => pack(build({ 'index.html': PAGE.replace('<div id="ui">', '<img src="./x.png"><div id="ui">') }))).toThrow(/still points at another file/)
  })
})
