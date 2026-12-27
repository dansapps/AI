// vite.viewer.config.js
// @version 0.8.0
// Builds viewer.html, a page to look at the mimic in both its forms, into
// dist-viewer/. It leaves the sounds out, because the page makes none.
//
//   npm run viewer

import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import base, { gameFiles } from './vite.config.js';

export default defineConfig({
  ...base,
  plugins: [gameFiles(['textures', 'models']), viteSingleFile()],
  build: { ...base.build, outDir: 'dist-viewer', rolldownOptions: { input: 'viewer.html' } },
});
