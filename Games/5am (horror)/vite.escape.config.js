// vite.escape.config.js
// @version 0.9.0
// Builds the test page for the truck and the way out into dist-escape/:
//
//   npx vite build --config vite.escape.config.js

import { mergeConfig } from 'vite';
import base from './vite.config.js';

export default mergeConfig(base, {
  plugins: [{
    name: 'escape-page',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace('/src/main.js', '/src/dev/escapePage.js').replace('<title>Forest horror game</title>', '<title>Truck and escape test</title>'),
    },
  }],
  build: { outDir: 'dist-escape' },
});
