// Regenerates tests/golden/hashes.json. Run ONLY after an intentional behaviour change AND a RULES.version bump.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { simulate, SIM_VERSION } from '../src/core/simulation.js';
const dir = new URL('../data/levels/', import.meta.url);
const out = { simVersion: SIM_VERSION, levels: {} };
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const l = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  out.levels[l.id] = { baseline: simulate(l, []).hash, reference: simulate(l, l.referenceSolution).hash };
}
writeFileSync(new URL('../tests/golden/hashes.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log('wrote tests/golden/hashes.json for simulation', SIM_VERSION);
