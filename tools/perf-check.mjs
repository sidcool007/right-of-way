// Engine performance check (Phase 7). Prints measured numbers and fails if a documented budget (docs/PERFORMANCE.md) is exceeded.
// usage: node tools/perf-check.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { simulate } from '../src/core/simulation.js';
import { findSolutions } from '../src/core/validator.js';
import { grid2x3 } from './lib.mjs';
import { lcg } from '../tests/helpers.js';

const BUDGET = { perSimP95Ms: 5, hugeScenarioMs: 400, fullSearchMs: 15000 }; // machine-neutral generous budgets; real phones are slower, see docs/PERFORMANCE.md
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];

// 1. per-simulation latency on every shipped level (baseline + reference), many repetitions
const times = [];
for (const l of levels) for (const iv of [[], l.referenceSolution]) { for (let i = 0; i < 40; i++) { const t = performance.now(); simulate(l, iv); times.push(performance.now() - t); } }
const p50 = pct(times, 0.5), p95 = pct(times, 0.95), max = Math.max(...times);
console.log(`  single run: p50 ${p50.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms, max ${max.toFixed(3)} ms over ${times.length} runs`);
ok(p95 <= BUDGET.perSimP95Ms, `p95 single-run latency ${p95.toFixed(3)} ms <= ${BUDGET.perSimP95Ms} ms`);

// 2. stress: 200 vehicles on the six-junction grid
const rnd = lcg(99); const T = grid2x3().nodes.filter((n) => n.kind === 'terminal').map((n) => n.id); const pick = (a) => a[Math.floor(rnd() * a.length)];
const huge = { id: 'HUGE', ...grid2x3({ internalCapacity: 3 }), vehicles: Array.from({ length: 200 }, (_, i) => { const o = pick(T); return { id: `V${String(i).padStart(3, '0')}`, type: pick(['car', 'bus', 'emergency', 'heavy']), origin: o, destination: pick(T.filter((x) => x !== o)), spawnStep: 1 + Math.floor(rnd() * 30) }; }), interventions: { budget: 0, available: [] }, objectives: { primary: [{ type: 'all_arrive' }] }, maxSteps: 400 };
const t0 = performance.now(); const r = simulate(huge, []); const huge_ms = performance.now() - t0;
console.log(`  200-vehicle scenario: ${huge_ms.toFixed(1)} ms, ${r.steps} steps, outcome ${r.outcome}, ${r.events.length} events`);
ok(huge_ms <= BUDGET.hugeScenarioMs, `200-vehicle stress run ${huge_ms.toFixed(1)} ms <= ${BUDGET.hugeScenarioMs} ms`);

// 3. exhaustive search of the heaviest level (authoring/CI cost, not player-facing)
const exam = levels.find((l) => l.id === 'L016'); const t1 = performance.now(); const s = findSolutions(exam); const search_ms = performance.now() - t1;
console.log(`  full search of ${exam.id}: ${s.evaluated} sets in ${search_ms.toFixed(0)} ms (${(search_ms / s.evaluated).toFixed(3)} ms/set)`);
ok(search_ms <= BUDGET.fullSearchMs && s.status === 'complete', `exhaustive search of the heaviest level ${search_ms.toFixed(0)} ms <= ${BUDGET.fullSearchMs} ms`);

// 4. memory: 3000 repeated runs must not grow the heap materially
globalThis.gc?.(); const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 3000; i++) simulate(levels[i % levels.length], []); globalThis.gc?.(); const h1 = process.memoryUsage().heapUsed;
console.log(`  heap after 3000 runs: ${((h1 - h0) / 1048576).toFixed(1)} MB growth${globalThis.gc ? '' : ' (run with --expose-gc for a precise figure)'}`);
ok((h1 - h0) / 1048576 < 25, 'no runaway memory growth across 3000 simulations');
process.exit(failed ? 1 : 0);
