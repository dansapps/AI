// vite.config.js
// @version 0.11.0
// Builds the whole game into one HTML file you can open with a double click. It starts
// from game.html; index.html in this folder is the finished game itself.

import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));

const TYPES = {
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.bin': 'application/octet-stream',
};

// Makes "virtual:game-files": a list of every file in public/audio,
// public/textures and public/models. Drop a file in the folder and the game can use it.
export function gameFiles(folders = ['audio', 'textures', 'models']) {
  const id = 'virtual:game-files';
  let building = false;
  return {
    name: 'game-files',
    configResolved(config) {
      building = config.command === 'build';
    },
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load(source) {
      if (source !== `\0${id}`) return null;
      const entries = {};
      for (const folder of folders) {
        for (const entry of readdirSync(join('public', folder), { recursive: true, withFileTypes: true })) {
          const type = TYPES[extname(entry.name).toLowerCase()];
          if (!entry.isFile() || !type) continue;
          const file = join(entry.parentPath, entry.name);
          const path = file.replaceAll('\\', '/').replace(/^public\//, '');
          entries[path] = building ? `data:${type};base64,${readFileSync(file).toString('base64')}` : `/${path}`;
        }
      }
      return `export default ${JSON.stringify(entries)};`;
    },
  };
}

// The build calls its page index.html, whatever the page it started from is called.
const asIndex = {
  name: 'as-index',
  enforce: 'post',
  generateBundle(_, bundle) {
    if (bundle['game.html']) bundle['game.html'].fileName = 'index.html';
  },
};

export default defineConfig({
  plugins: [gameFiles(), viteSingleFile(), asIndex],
  server: { open: '/game.html' },
  // The mimic's own test page is the game plus src/ai/Testbed.js. MIMIC_TEST is its number.
  define: { __VERSION__: JSON.stringify(version), __MIMIC_TEST__: Number(process.env.MIMIC_TEST ?? 0) },
  build: { copyPublicDir: false, target: 'es2022', chunkSizeWarningLimit: 20000, rolldownOptions: { input: 'game.html' } },
  test: { include: ['tests/*.test.js'] },
});
