import test from 'node:test';
import assert from 'node:assert/strict';
import { grid2x2 } from '../tools/lib.mjs';
import { simulate } from '../src/core/simulation.js';
import { checkInvariants } from '../src/core/invariants.js';
import { candidateInterventions } from '../src/core/validator.js';
import { lcg } from './helpers.js';

const T = ['AN', 'AW', 'BN', 'BE', 'CW', 'CS', 'DE', 'DS'];

test('stress: 400 random grid scenarios (random capacities, traffic, interventions) terminate, stay consistent, and are deterministic', () => {
  const stats = { completed: 0, other: 0, noRoute: 0 };
  for (let seed = 1; seed <= 400; seed++) {
    const rnd = lcg(seed * 7919);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const g = grid2x2({ internalDuration: 1 + Math.floor(rnd() * 3), capacities: { AB: pick([1, 2, 3]), CD: pick([1, 2, 3]), AC: pick([1, 2, 3]), BD: pick([1, 2, 3]) } });
    const vehicles = [];
    const n = 4 + Math.floor(rnd() * 12);
    for (let i = 0; i < n; i++) {
      const o = pick(T);
      vehicles.push({ id: `V${String(i).padStart(2, '0')}`, type: pick(['car', 'bus', 'emergency', 'heavy']), origin: o, destination: pick(T.filter((x) => x !== o)), spawnStep: 1 + Math.floor(rnd() * 6) });
    }
    const level = { id: `S${seed}`, ...g, vehicles, maxSteps: 150, objectives: { primary: [{ type: 'all_arrive' }] },
      interventions: { budget: 3, available: [{ type: 'one_way', targets: ['AB', 'CD', 'AC', 'BD'] }, { type: 'priority', targets: ['A', 'B', 'C', 'D'] }] } };
    const cands = candidateInterventions(level);
    const ivs = [];
    for (let k = 0; k < Math.floor(rnd() * 4); k++) ivs.push(pick(cands));
    const r = simulate(level, ivs);
    if (r.outcome === 'invalid_interventions') continue; // e.g. duplicate targets: rejected, never simulated
    assert.ok(['completed', 'deadlock', 'step_limit'].includes(r.outcome), `seed ${seed}: ${r.outcome}`);
    assert.ok(r.steps <= 150);
    assert.deepEqual(checkInvariants(level, r), [], `seed ${seed}`);
    assert.equal(simulate(level, ivs).hash, r.hash, `seed ${seed} determinism`);
    for (const v of r.vehicles) assert.ok(['ARRIVED', 'FAILED'].includes(v.state) || r.outcome !== 'completed', `seed ${seed} ${v.id}`);
    if (r.outcome === 'completed') stats.completed++; else stats.other++;
    stats.noRoute += r.vehicles.filter((v) => v.failReason === 'no_route').length;
  }
  assert.ok(stats.completed > 200, JSON.stringify(stats));
});

test('route stability: no vehicle ever revisits an edge (no oscillation) in grid scenarios', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const rnd = lcg(seed * 31);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const g = grid2x2({ capacities: { AB: 1, CD: 2 } });
    const vehicles = Array.from({ length: 8 }, (_, i) => { const o = pick(T); return { id: `V${i}`, type: 'car', origin: o, destination: pick(T.filter((x) => x !== o)) }; });
    const level = { id: 'S', ...g, vehicles, maxSteps: 150, objectives: { primary: [{ type: 'all_arrive' }] }, interventions: { budget: 0, available: [] } };
    const r = simulate(level, []);
    for (const v of vehicles) {
      const edges = r.events.filter((e) => e.type === 'move' && e.vehicle === v.id).map((e) => e.to);
      assert.equal(new Set(edges).size, edges.length, `seed ${seed} ${v.id} revisited an edge: ${edges}`);
    }
  }
});
