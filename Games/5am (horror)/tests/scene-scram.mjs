// scene-scram.mjs
// @version 0.11.0
// The same as scene.mjs, but this time the man at the window is told to get lost.

process.env.END = 'scram';
await import('./scene.mjs');
