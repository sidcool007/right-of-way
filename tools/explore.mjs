// Designer tool: print every intervention set (size <= budget) with its outcome, to tune level objectives.
// usage: node tools/explore.mjs data/levels/level-002.json   (or pass a level object path)
import { readFileSync } from 'node:fs';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';
import { candidateInterventions } from '../src/core/validator.js';

export function explore(level) {
  const cands = candidateInterventions(level);
  const budget = level.interventions?.budget ?? 0;
  const rows = [];
  const rec = (start, set) => {
    const r = simulate(level, set);
    if (r.outcome !== 'invalid_interventions') {
      const ev = evaluateObjectives(level, r);
      rows.push({ label: set.map((i) => `${i.type}:${i.target}:${i.params.direction ?? i.params.approach ?? `p${i.params.period}f${i.params.first}`}`).join(' + ') || '(none)', outcome: r.outcome, valid: ev.valid, stars: ev.stars, delay: r.metrics.totalDelay, mw: r.metrics.maxWait,
        arr: r.vehicles.map((v) => `${v.id}@${v.arrivedStep ?? '-'}`).join(' ') });
    }
    if (set.length >= budget) return;
    for (let i = start; i < cands.length; i++) rec(i + 1, [...set, cands[i]]);
  };
  rec(0, []);
  return rows;
}
if (process.argv[1]?.endsWith('explore.mjs')) {
  const level = JSON.parse(readFileSync(process.argv[2]));
  for (const r of explore(level)) console.log(`${r.valid ? 'PASS' : 'fail'} ${r.stars}* ${r.outcome} delay=${r.delay} maxWait=${r.mw} | ${r.label} | ${r.arr}`);
}
