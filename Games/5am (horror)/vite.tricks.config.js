// vite.tricks.config.js
// @version 0.8.0
// Builds the test page for the forest's tricks and voices into dist-tricks/:
//
//   npx vite build --config vite.tricks.config.js

import { mergeConfig } from 'vite';
import base from './vite.config.js';

export default mergeConfig(base, {
  plugins: [{
    name: 'tricks-page',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace('/src/main.js', '/src/dev/tricksPage.js').replace('<title>Forest horror game</title>', '<title>Forest tricks and voices test</title>'),
    },
  }],
  build: { outDir: 'dist-tricks' },
});
