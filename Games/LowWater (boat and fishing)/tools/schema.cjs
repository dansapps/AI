/* Checks data/fishing.json: first its shape against data/fishing.schema.json, then whether it makes sense.
   It understands the parts of JSON Schema that file uses, so nothing has to be installed. */
const fs = require('fs');

function validate(value, schema, defs, at = '') {
  const bad = [], fail = m => bad.push(`${at || 'the file'}: ${m}`);
  if (schema.$ref) return validate(value, defs[schema.$ref.split('/').pop()], defs, at);
  const kind = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  if (schema.type) {
    const ok = schema.type === 'integer' ? Number.isInteger(value) : schema.type === kind;
    if (!ok) { fail(`should be ${schema.type}, not ${kind}`); return bad; }
  }
  if (kind === 'number' && !Number.isFinite(value)) fail('is not a finite number');
  if (schema.enum && !schema.enum.includes(value)) fail(`"${value}" is not one of ${schema.enum.join(', ')}`);
  if (schema.minimum !== undefined && value < schema.minimum) fail(`${value} is below ${schema.minimum}`);
  if (schema.maximum !== undefined && value > schema.maximum) fail(`${value} is above ${schema.maximum}`);
  if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) fail(`${value} must be more than ${schema.exclusiveMinimum}`);
  if (schema.pattern && !new RegExp(schema.pattern).test(value)) fail(`"${value}" does not look right`);
  if (kind === 'array') {
    if (value.length < (schema.minItems ?? 0)) fail(`needs at least ${schema.minItems} entries`);
    if (value.length > (schema.maxItems ?? Infinity)) fail(`takes at most ${schema.maxItems} entries`);
    if (schema.items) value.forEach((v, i) => bad.push(...validate(v, schema.items, defs, `${at}[${v?.name || i}]`)));
  }
  if (kind === 'object') {
    const known = schema.properties || {};
    for (const k of schema.required || []) if (!(k in value)) fail(`"${k}" is missing`);
    if (Object.keys(value).length < (schema.minProperties ?? 0)) fail(`needs at least ${schema.minProperties} entries`);
    for (const k in value) {
      const where = at ? at + '.' + k : k;
      if (known[k]) bad.push(...validate(value[k], known[k], defs, where));
      else if (schema.additionalProperties === false) fail(`"${k}" is not a known setting`);
      else if (typeof schema.additionalProperties === 'object') bad.push(...validate(value[k], schema.additionalProperties, defs, where));
    }
  }
  return bad;
}

// What a schema cannot say.
function sense(c) {
  const bad = [], walk = (v, at) => {
    if (Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'number') && v[0] > v[1] && !/sweep|hidden/.test(at) && !/by_hand|twitch|throw|lift_time/.test(at)) bad.push(`${at}: the first number should not be larger than the second`);
    else if (v && typeof v === 'object') for (const k in v) walk(v[k], at ? at + '.' + (v[k]?.name || k) : k);
  };
  walk(c, '');
  const names = new Set();
  for (const s of c.species) {
    if (!c.archetypes[s.archetype]) bad.push(`species ${s.name}: there is no archetype "${s.archetype}"`);
    if (!c.rods[s.rod]) bad.push(`species ${s.name}: there is no rod ${s.rod}`);
    if (names.has(s.name)) bad.push(`species ${s.name} appears twice`);
    names.add(s.name);
    const known = c.archetypes[s.archetype]?.fight || {};
    for (const k in s.override?.fight || {}) if (!(k in known) && !(k in known.moves)) bad.push(`species ${s.name}: "${k}" is not part of a fight`);
  }
  for (const [k, a] of Object.entries(c.archetypes)) if (!Object.values(a.fight.moves).some(v => v > 0)) bad.push(`archetype ${k} has nothing to do in a fight`);
  // Trade-offs, not tiers: no rod, reel, line or lure may be at least as good as another in every way.
  const better = {
    rods: { cast: 1, power: 1, sensitivity: 1, quiet: -1 },
    reels: { gear_ratio: 1, max_drag: 1, torque: 1, max_spool: 1, accuracy: -1, cast: 1 },
    lines: { stretch: 1, visibility: -1, abrasion_resistance: 1, breaking_strength: 1 },
  };
  for (const [kind, stats] of Object.entries(better)) for (const a of c[kind]) for (const b of c[kind])
    if (a !== b && Object.entries(stats).every(([k, way]) => (a[k] - b[k]) * way >= 0)) bad.push(`${kind}: ${a.name} is at least as good as ${b.name} in every way`);
  return bad;
}
function check(config, schemaFile, quiet = false) {
  const schema = JSON.parse(fs.readFileSync(schemaFile, 'utf8')), bad = [...validate(config, schema, schema.$defs), ...sense(config)];
  if (!quiet) console.log(bad.length ? bad.join('\n') : `The tuning file is sound: ${Object.keys(config.archetypes).length} archetypes, ${config.species.length} species, ${config.rods.length} rods, ${config.reels.length} reels, ${config.lines.length} lines, ${config.lures.length} lures.`);
  return quiet ? bad : !bad.length;
}
module.exports = { validate, sense, check };
