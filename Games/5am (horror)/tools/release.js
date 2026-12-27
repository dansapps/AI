// release.js
// @version 0.11.0
// Makes a numbered build:  npm run release 0.2.0
//
//   1. stops if CHANGELOG.md has no entry for that version
//   2. stamps the version into every script that changed since the last release
//      (a script that did not change keeps its old number)
//   3. runs the tests, builds, and plays the build in real browsers side by side:
//      by the keys, using everything in the cabin, through the whole evening,
//      through nights with the mimic, at every place in the forest, out through
//      the gate, the whole way out in one go, and for ten random minutes.
//      What passed before on the very same files is not run again, so after a
//      failure only the rest is
//   4. saves builds/horror-game-v0.2.0.html, makes it the index.html of this folder,
//      and leaves older builds alone

import { execSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const MANIFEST = 'builds/versions.json';
const PASSED = 'node_modules/.cache/passed.json';
const STAMP = /(@version |"_version": ")\d+\.\d+\.\d+/;

const version = process.argv[2];
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
const size = (v) => v.split('.').reduce((sum, part) => sum * 1000 + Number(part), 0);

export function listScripts() {
  const inFolders = ['src', 'tests', 'tools'].flatMap((dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(js|mjs|json|css|py)$/.test(f.name))
    .map((f) => join(f.parentPath, f.name).replaceAll('\\', '/')));
  const inRoot = readdirSync('.').filter((name) => /\.html$|^vite.*\.js$/.test(name) && name !== 'index.html'); // that one is the finished game
  return [...inRoot, ...inFolders].sort();
}

// Fingerprint of a script without its version line, so stamping is not a change.
const fingerprint = (text) => createHash('sha256').update(text.replace(STAMP, '')).digest('hex').slice(0, 16);

if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) stop('Give a version, for example: npm run release 0.2.0');
const last = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { version: '0.0.0', scripts: {} };
if (size(version) < size(last.version)) stop(`Version ${version} is older than the last release, ${last.version}.`);
if (!readFileSync('CHANGELOG.md', 'utf8').includes(`## ${version}`)) stop(`Add a "## ${version}" entry to CHANGELOG.md first.`);
const target = `builds/horror-game-v${version}.html`;
if (existsSync(target) && !process.argv.includes('--again')) stop(`${target} exists. Use a new version, or add --again to replace it.`);

const scripts = {};
const changed = [];
for (const file of listScripts()) {
  const text = readFileSync(file, 'utf8');
  if (!STAMP.test(text)) stop(`${file} has no version line.`);
  const print = fingerprint(text);
  const before = last.scripts[file];
  const own = before?.print === print ? before.version : version;
  if (own === version) changed.push(file);
  scripts[file] = { version: own, print };
  writeFileSync(file, text.replace(STAMP, `$1${own}`));
}
const pack = readFileSync('package.json', 'utf8');
writeFileSync('package.json', pack.replace(/"version": "[^"]+"/, `"version": "${version}"`));

const run = (command) => {
  try {
    execSync(command, { stdio: 'inherit' });
  } catch {
    stop(`\nNothing was saved, because "${command}" failed.`);
  }
};

// Remembers what passed, by a fingerprint of all the files it looked at.
const print = (files) => files.reduce((hash, file) => hash.update(readFileSync(file)), createHash('sha256')).digest('hex').slice(0, 16);
const passed = existsSync(PASSED) ? JSON.parse(readFileSync(PASSED, 'utf8')) : {};
const pass = (name, files) => {
  passed[name] = files;
  mkdirSync(dirname(PASSED), { recursive: true });
  writeFileSync(PASSED, JSON.stringify(passed));
};
const media = readdirSync('public', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).sort();
const everything = print([...listScripts(), ...media, 'package.json', 'package-lock.json']);
if (passed.fast === everything) console.log('The fast checks passed before on these very files.');
else {
  run('npx vitest run');
  pass('fast', everything);
}
run('npx vite build');
// The browser runs do not depend on each other, so they go side by side, a few
// at a time: with too many at once a page can take longer than a minute to load.
const files = ['play', 'scene', 'scene-scram', 'things', 'evening', 'night', 'talk', 'places', 'west', 'escape', 'escape-caught', 'whole', 'endure'].map((name) => `tests/${name}.mjs`);
const onThis = (file) => print([file, 'tests/browser.mjs', 'tests/helpers.js', 'tests/truck.js', 'dist/index.html']);
const waiting = files.filter((file) => passed[file] !== onThis(file));
for (const file of files) if (!waiting.includes(file)) console.log(`${file} passed before on this very build.`);
const results = [];
const play = async () => {
  for (let file = waiting.shift(); file; file = waiting.shift()) {
    results.push(await new Promise((done) => {
      const child = spawn('node', [file]);
      let text = '';
      child.stdout.on('data', (part) => (text += part));
      child.stderr.on('data', (part) => (text += part));
      child.on('close', (code) => {
        if (code === 0) pass(file, onThis(file));
        done({ file, code, text });
      });
    }));
  }
};
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 5) }, play));
for (const { file, text } of results) console.log(`\n${file}\n${text.trimEnd()}`);
if (results.some(({ code }) => code !== 0)) stop('\nNothing was saved, because a browser check failed.');

copyFileSync('dist/index.html', target);
copyFileSync('dist/index.html', 'index.html');
writeFileSync(MANIFEST, `${JSON.stringify({ version, scripts }, null, 2)}\n`);
console.log(`\nSaved ${target}\n${changed.length} scripts are now at ${version}:\n  ${changed.join('\n  ')}`);
