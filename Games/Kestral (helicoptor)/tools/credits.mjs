import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const lock = JSON.parse(readFileSync('package-lock.json'))
const lines = [
  'Kestrel • Third-party notices',
  'Aircraft, cockpit, procedural Practice Lake landscape, shaders and synthesis are original project work.',
  'MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS — 2021 aerial photography.',
  'https://www.mass.gov/info-details/massgis-data-2021-aerial-imagery',
  'Elevation from USGS 3D Elevation Program, 1/3 arc-second N43W072. See wachusett/manifest.json.',
  'World picker from Natural Earth II distributed in CesiumJS. Public domain. https://www.naturalearthdata.com/',
  'Draco decoder by Google, Apache-2.0. CesiumJS license and dependency notices below.',
  'OSM Buildings when enabled contain © OpenStreetMap contributors. https://www.openstreetmap.org/copyright',
  'Online imagery and terrain have separate terms. See the in-view credits.',
]
for (const [dir, info] of Object.entries(lock.packages)) {
  if (!dir || info.dev || info.optional) continue
  const files = readdirSync(dir).filter((n) => /^(licen[cs]e|notice|copying)(\.md|\.txt)?$/i.test(n))
  lines.push(
    '\n\n==== ' +
      dir.replace(/^node_modules\//, '') +
      ' ' +
      info.version +
      ' • ' +
      info.license +
      ' ====\n',
  )
  for (const file of files) lines.push(readFileSync(dir + '/' + file, 'utf8'))
}
writeFileSync('public/NOTICES.txt', lines.join('\n'))
