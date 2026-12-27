import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
export async function serve(root = 'dist') {
  const server = createServer(async (req, res) => {
    try {
      const rel =
        new URL(req.url, 'http://localhost/').pathname.replace(/^\/(heli\/)?/, '') || 'index.html'
      const file = path.resolve(root, rel)
      if (!file.startsWith(path.resolve(root) + '/')) throw Error()
      const data = await readFile(file)
      res.setHeader(
        'Content-Type',
        {
          html: 'text/html',
          js: 'text/javascript',
          css: 'text/css',
          jpg: 'image/jpeg',
          woff2: 'font/woff2',
          json: 'application/json',
          wasm: 'application/wasm',
        }[rel.split('.').pop()] || 'application/octet-stream',
      )
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  server.unref()
  return 'http://127.0.0.1:' + server.address().port + '/'
}
