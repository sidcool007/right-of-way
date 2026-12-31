import { readdirSync, readFileSync } from 'node:fs';
import { validateLevel } from '../src/core/validator.js';
// Validates every data/levels/*.json: schema, semantics, reference solution, exhaustive solution search (with honest status).
const dir = new URL('../data/levels/', import.meta.url);
let bad = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  let level;
  try { level = JSON.parse(readFileSync(new URL(f, dir))); } catch (e) { console.log(`${f}: INVALID JSON (${e.message})`); bad++; continue; }
  const { errors, warnings, solutions, search } = validateLevel(level);
  const info = search ? `${solutions.length} winning set(s); search ${search.status}, ${search.evaluated}/${search.totalSets} sets` : 'schema/semantic errors, search not run';
  console.log(`${f}: ${errors.length ? 'INVALID' : 'ok'} (${info})`);
  for (const e of errors) console.log(`  error: ${f}${e}`);
  for (const w of warnings) console.log(`  warn: ${w}`);
  if (errors.length) bad++;
}
process.exit(bad ? 1 : 0);
