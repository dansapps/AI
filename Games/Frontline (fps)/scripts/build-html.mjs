// Packages the browser client into one self-contained HTML file: no server, install, or network access needed to play.
import { build } from 'vite';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(root, process.argv[2] ?? 'frontline.html');
const result = await build({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'warn', build: { write: false, modulePreload: false, cssCodeSplit: false, assetsInlineLimit: 1e9 } });
const output = (Array.isArray(result) ? result[0] : result).output;
const html = output.find(o => o.fileName === 'index.html')?.source;
const scripts = output.filter(o => o.type === 'chunk' && o.isEntry).map(o => o.code);
const styles = output.filter(o => o.type === 'asset' && o.fileName.endsWith('.css')).map(o => String(o.source));
if (typeof html !== 'string' || scripts.length !== 1) throw new Error('Unexpected Vite output; expected one HTML entry and one script chunk.');
// A literal closing tag inside the bundle would end the inline script early.
const script = scripts[0].replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const page = html
  .replace(/\s*<script type="module"[^>]*src="[^"]*"[^>]*><\/script>/, '')
  .replace(/\s*<link rel="stylesheet"[^>]*>/, '')
  .replace('</head>', () => `  <style>${styles.join('\n')}</style>\n  </head>`)
  .replace('</body>', () => `  <script type="module">${script}</script>\n  </body>`);
if (/<script[^>]+src=|<link[^>]+stylesheet/.test(page)) throw new Error('An external script or stylesheet reference remains.');
await writeFile(out, page);
console.log(`Wrote ${path.relative(root, out)} (${(page.length / 1024).toFixed(0)} KB). Open it directly in a browser to play.`);
