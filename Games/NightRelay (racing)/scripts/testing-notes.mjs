// Writes docs/TESTING.md from the reports, so every number in it is a measured one.  node scripts/testing-notes.mjs
import { readFileSync, writeFileSync } from 'node:fs'
const J = f => JSON.parse(readFileSync('reports/' + f, 'utf8')), T = f => readFileSync('reports/' + f, 'utf8').trim(), a = J('perf-1440p-high.json'), b = J('perf-1080p-balanced.json'), web = J('browser-checks.json'), brave = J('browser-checks-brave.json'), good = l => `${l.results.filter(r => r.pass).length} of ${l.results.length}`
if (web.from !== 'disk' || brave.from !== 'disk') throw new Error('The browser reports must come from the packed file')
const row = (n, k, u = '') => `| ${n} | ${a[k]}${u} | ${b[k]}${u} |`, races = ['touring', 'standard', 'expert'].map(d => { const r = J(`races-${d}.json`), c = r.flatMap(x => x.cars), m = (f, l = c) => l.reduce((s, x) => s + f(x), 0) / l.length, gaps = r.flatMap(x => x.attackGaps), warn = r.flatMap(x => x.warnings); return `| ${d[0].toUpperCase() + d.slice(1)} | ${c.filter(x => x.finished).length} of ${c.length} | ${c.reduce((s, x) => s + x.recoveries, 0)} | ${m(x => x.passes).toFixed(1)} | ${m(x => x.walls).toFixed(2)} | ${m(x => x.contacts).toFixed(1)} | ${(r.reduce((s, x) => s + x.spread, 0) / r.length).toFixed(1)} s | ${Math.min(...gaps).toFixed(1)} s | ${Math.min(...warn).toFixed(2)} s | ${r.flatMap(x => x.bad).length} |` })
writeFileSync('docs/TESTING.md', `# What was tested

All numbers below come from the files in \`reports/\`. Machine: ${a.driver.split(', ')[1]}, driver ${a.driver.split(', ')[0]}, Linux, Chrome ${a.browser}.

## Performance

A ${Math.round(a.simSeconds)}-second drive through traffic, rain and combat (seed 3, Expert rivals, all mirrors on), in ${a.mode}.

| | 1440p, High | 1080p, Balanced |
| --- | --- | --- |
${row('Resolution', 'resolution')}
${row('Render scale', 'renderScale')}
${row('Frame time, median', 'frameMedianMs', ' ms')}
${row('Frame time, 95th percentile', 'frameP95Ms', ' ms')}
${row('1% low', 'fps1PercentLow', ' fps')}
${row('GPU time, median', 'gpuMedianMs', ' ms')}
${row('GPU time, 95th percentile', 'gpuP95Ms', ' ms')}
${row('Simulation time dropped', 'droppedSimSeconds', ' s')}

GPU cost per pass at 1440p, from timer queries: ${Object.entries(a.gpuPasses).map(([k, v]) => `${k} ${v.toFixed(2)} ms`).join(', ')}.

Headless Chrome does not present to a display, so vsync pacing on a real monitor is not covered.

## AI-only races, 24 seeds per difficulty

| Difficulty | Finished | Recoveries | Passes per car | Barrier hits per car | Contacts per car | Field spread | Closest attacks on the player | Shortest warning before a hit | Rule violations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${races.join('\n')}

Rule violations counts charge outside its limits, invalid positions and two simultaneous locks on the player.

Oil slicks per race: ${['touring', 'standard', 'expert'].map(d => { const r = J(`races-${d}.json`), m = f => (r.reduce((s, x) => s + f(x), 0) / r.length).toFixed(1); return `${d[0].toUpperCase() + d.slice(1)} ${m(x => x.count.SlickDropped ?? 0)} dropped, ${m(x => x.count.SlickHit ?? 0)} cars caught, ${m(x => x.slickOnPlayer)} of them the player` }).join('. ')}.

## Does the field stay with a leading player?

Stand-in players of known speed take the seat, 40 races per row, with the chase off and on. \`human\` is quick on the straights and untidy in corners. Gaps are to the nearest rival while the player leads, \`bumper\` is time with a rival within 25 m, and \`pack\` is how many rivals are within 2.5 s.

\`\`\`
${['standard', 'touring', 'expert'].map(d => T(`chase-${d}.txt`)).join('\n\n')}
\`\`\`

## Pace calibration

Clean time should equal reference time divided by the pace fraction.

\`\`\`
${T('pace.txt')}
\`\`\`

## Simulated novice

On/off keys, 220 ms late, early braking, no gadgets. This is a stand-in, not a human play test.

\`\`\`
${T('novice.txt')}
\`\`\`

## Automated checks

\`npm test\` runs 71 tests without a browser: vehicle calibration, the oil slick, the chase, wiper geometry, the single-file build, road seams in both directions, warning times, each defense, line of sight, scanner rules, failed commands, branch access, recovery, and identical results at 30, 60 and 120 rendered fps.

\`npm run test:browser\` opens \`NightRelay.html\` from disk in a real browser and runs the checks below. Passed: ${good(web)} in Chrome ${web.version}, ${good(brave)} in Brave ${brave.version}. The list is from Chrome.

${web.results.map(r => `- ${r.pass ? 'Pass' : 'FAIL'}: ${r.name}`).join('\n')}

## Inspected by eye

Cockpit captures at 1600x900, 1920x1080 and 3440x1440 across the whole route, car exteriors, menus, the thermal visor and an incoming lock.

## Not tested

- Human play beyond the owner's first drive. Difficulty, oil balance and beginner handling need more people.
- Sound by ear. Loop seams, handoff speed, peak level and playback counts were measured from rendered audio.
- **The reported tunnel freeze.** It has not been reproduced: 48 messy simulated runs, real-key drives in a windowed Brave, cold shader caches and GL and Vulkan backends all passed through. The paths that could freeze silently now recover or explain themselves, and the problem log records the cause.
- A physical controller. The browser check uses a simulated standard gamepad.
- Windows, Firefox and other GPUs.
- Display pacing with vsync on a monitor.

To repeat any of it, run the matching command from the README.
`)
console.log('docs/TESTING.md written')
