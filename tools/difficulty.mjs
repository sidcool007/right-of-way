// Tester tool: blind-guess odds per level (share of legal intervention sets that satisfy the primary objectives).
// A proxy for difficulty only; it says nothing about how fun or readable a level is.
import { readdirSync, readFileSync } from 'node:fs';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';
import { candidateInterventions } from '../src/core/validator.js';

const dir = new URL('../data/levels/', import.meta.url);
console.log('level  title                   budget  legal-sets  winning  blind-odds  3star-sets');
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const level = JSON.parse(readFileSync(new URL(f, dir)));
  const cands = candidateInterventions(level), budget = level.interventions.budget;
  let legal = 0, win = 0, three = 0;
  const rec = (start, set) => {
    const r = simulate(level, set);
    if (r.outcome !== 'invalid_interventions') { legal++; const ev = evaluateObjectives(level, r); if (ev.valid) win++; if (ev.stars === 3) three++; }
    if (set.length >= budget) return;
    for (let i = start; i < cands.length; i++) rec(i + 1, [...set, cands[i]]);
  };
  rec(0, []);
  console.log(`${level.id}   ${level.title.padEnd(22)}  ${String(budget).padStart(5)}  ${String(legal).padStart(10)}  ${String(win).padStart(7)}  ${(100 * win / legal).toFixed(1).padStart(8)}%  ${String(three).padStart(9)}`);
}
