// Generic designer search for campaign levels on any topology. A "profile" fixes topology, traffic composition, available interventions and budget;
// the search finds random traffic where: the baseline fails, no solution uses fewer than `minDepth` changes, and 2..`maxMinimal` distinct minimal solutions exist.
// usage: node tools/search-chapter.mjs <profile> [tries] [seed]     profiles: see PROFILES below
import { grid2x3 } from './lib.mjs';
import { simulate } from '../src/core/simulation.js';
import { candidateInterventions, minimalSolutions } from '../src/core/validator.js';
import { evaluateObjectives } from '../src/core/objectives.js';

const ALL = { A: 'A', B: 'B', C: 'C', D: 'D', E: 'E', F: 'F' };
const SEGS = ['AB', 'BC', 'DE', 'EF', 'AD', 'BE', 'CF'];
export const PROFILES = {
  // name: { n vehicles, types, available, budget, minDepth, em: needs an emergency vehicle with its own deadline, caps }
  wide:      { n: 6, types: ['car', 'bus', 'bus'], available: [{ type: 'priority', targets: Object.keys(ALL) }], budget: 1, minDepth: 1, caps: { AB: 2, BC: 2, DE: 2, EF: 2 } },
  routes:    { n: 7, types: ['car', 'car', 'bus'], available: [{ type: 'one_way', targets: SEGS }], budget: 1, minDepth: 1, caps: { BE: 1, DE: 2 } },
  domino:    { n: 6, types: ['car', 'bus', 'bus'], available: [{ type: 'priority', targets: Object.keys(ALL) }], budget: 2, minDepth: 2, caps: { AB: 2, BC: 2, DE: 2, EF: 2 } },
  wave:      { n: 8, types: ['car', 'bus', 'car'], available: [{ type: 'signal', targets: ['B', 'E', 'C', 'F'] }], budget: 2, minDepth: 2, caps: { AB: 2, BC: 2, DE: 2, EF: 2 } },
  crosstown: { n: 7, types: ['car', 'bus'], available: [{ type: 'one_way', targets: SEGS }, { type: 'priority', targets: ['A', 'B', 'D', 'E'] }], budget: 2, minDepth: 2, em: true, caps: { BE: 1, AB: 1 } },
  exam:      { n: 9, types: ['car', 'bus', 'car'], available: [{ type: 'one_way', targets: ['AB', 'BE', 'DE', 'AD'] }, { type: 'priority', targets: ['B', 'E', 'A'] }, { type: 'signal', targets: ['B', 'E'] }], budget: 3, minDepth: 2, em: true, caps: { BE: 1, AB: 1, EF: 1 } },
};
const name = process.argv[2], tries = Number(process.argv[3] ?? 400); let seed = Number(process.argv[4] ?? 7);
const prof = PROFILES[name]; if (!prof) { console.error('profiles:', Object.keys(PROFILES).join(', ')); process.exit(2); }
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32), pick = (a) => a[Math.floor(rnd() * a.length)];
const g0 = grid2x3(); const T = g0.nodes.filter((n) => n.kind === 'terminal').map((n) => n.id);
const last = (r) => Math.max(...r.vehicles.map((v) => v.arrivedStep ?? 999)), done = (r) => r.outcome === 'completed' && r.vehicles.every((v) => v.state === 'ARRIVED');
let found = 0;
for (let i = 0; i < tries && found < 3; i++) {
  const g = grid2x3({ capacities: prof.caps });
  const vehicles = [];
  for (let k = 0; k < prof.n; k++) { const o = pick(T), d = pick(T.filter((x) => x !== o)); vehicles.push({ id: `V${k + 1}`, type: prof.em && k === 0 ? 'emergency' : pick(prof.types), origin: o, destination: d, ...(prof.em && k === 0 ? { spawnStep: 2 + Math.floor(rnd() * 3) } : rnd() < 0.4 ? { spawnStep: 2 + Math.floor(rnd() * 3) } : {}) }); }
  const level = { id: 'S', ...g, vehicles, interventions: { budget: prof.budget, available: prof.available }, objectives: { primary: [{ type: 'all_arrive' }] }, maxSteps: 80 };
  const cands = candidateInterventions(level), sets = [];
  const rec = (st, set) => { sets.push(set); if (set.length >= prof.budget) return; for (let a = st; a < cands.length; a++) rec(a + 1, [...set, cands[a]]); }; rec(0, []);
  const res = sets.map((set) => ({ set, r: simulate(level, set) })).filter((x) => x.r.outcome !== 'invalid_interventions' && done(x.r));
  if (!res.length) continue;
  const base = simulate(level, []); const em = (r) => (prof.em ? r.vehicles.find((v) => v.id === 'V1').arrivedStep : 0);
  const deep = res.filter((x) => x.set.length >= prof.minDepth); if (!deep.length) continue;
  const eT = prof.em ? Math.min(...deep.map((x) => em(x.r))) : 0;
  const T0 = Math.min(...deep.filter((x) => em(x.r) <= eT || !prof.em).map((x) => last(x.r)));
  const pass = res.filter((x) => last(x.r) <= T0 && (!prof.em || em(x.r) <= eT));
  if (pass.some((x) => x.set.length < prof.minDepth)) continue;
  const mins = minimalSolutions(pass.map((x) => ({ interventions: x.set, hash: x.r.hash })));
  const baseOk = done(base) && last(base) <= T0 && (!prof.em || em(base) <= eT);
  if (baseOk || mins.length < 2 || mins.length > 4 || new Set(mins.map((m) => m.hash)).size < 2) continue;
  if (base.metrics.totalDelay < 3) continue;
  found++;
  const lab = (iv) => `${iv.type}:${iv.target}:${iv.params.direction ?? iv.params.approach ?? `p${iv.params.period}f${iv.params.first}`}`;
  console.log(JSON.stringify({ profile: name, T: T0, eT: prof.em ? eT : undefined, baseline: { last: last(base), em: prof.em ? em(base) : undefined, delay: base.metrics.totalDelay }, vehicles, minimal: mins.map((m) => m.interventions.map(lab).join(' + ')) }));
}
console.error(`${name}: found ${found} in ${tries} tries`);
