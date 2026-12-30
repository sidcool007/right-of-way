import { readdirSync, readFileSync } from 'node:fs';
import { validateLevel } from '../src/core/validator.js';
const dir = new URL('../data/levels/', import.meta.url);
let bad = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const level = JSON.parse(readFileSync(new URL(f, dir)));
  const { errors, warnings, solutions } = validateLevel(level);
  console.log(`${f}: ${errors.length ? 'INVALID' : 'ok'} (${solutions.length} solution(s))`);
  for (const e of errors) console.log('  error:', e);
  for (const w of warnings) console.log('  warn:', w);
  if (errors.length) bad++;
}
process.exit(bad ? 1 : 0);
