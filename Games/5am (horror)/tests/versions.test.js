// versions.test.js
// @version 0.11.0
// Every script carries the version it last changed in.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const files = [
  ...readdirSync('.').filter((name) => /\.html$|^vite.*\.js$/.test(name) && name !== 'index.html'),
  ...['src', 'tests', 'tools'].flatMap((dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(js|mjs|json|css|py)$/.test(f.name)).map((f) => join(f.parentPath, f.name))),
];
const number = (v) => v.split('.').reduce((sum, part) => sum * 1000 + Number(part), 0);

describe('script versions', () => {
  it.each(files)('%s has a version no newer than the game', (file) => {
    const found = readFileSync(file, 'utf8').match(/(?:@version |"_version": ")(\d+\.\d+\.\d+)/);
    expect(found, 'add a version line at the top').not.toBeNull();
    expect(number(found[1])).toBeLessThanOrEqual(number(version));
  });
});
