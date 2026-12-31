import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { findSolutions, minimalSolutions, candidateInterventions } from '../src/core/validator.js';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
// Deadlines that are intentionally looser than the optimum because a second valid solution must be admitted (see docs/LEVEL_AUDIT.md).
const INTENTIONAL_SLACK = { 'L001:V2': 1, 'L001:V3': 1, 'L002:done': 4, 'L008:P1': 1 };

for (const l of levels) {
  test(`${l.id} audit: complete search, no trivial win, distinct (non-clone) minimal solutions, tight thresholds`, () => {
    const s = findSolutions(l);
    assert.equal(s.status, 'complete');
    assert.ok(!s.solutions.some((x) => x.interventions.length === 0), 'no zero-change win');
    const min = minimalSolutions(s.solutions);
    assert.ok(min.length >= 2, 'at least two minimal solutions');
    assert.equal(new Set(min.map((m) => m.hash)).size, min.length, 'minimal solutions are behaviourally distinct (no clones)');
    // thresholds: best achievable over runs where everyone arrives AND every OTHER primary objective holds
    // (an unconstrained optimum can violate another goal, e.g. the fastest finish may leave the ambulance late)
    const cands = candidateInterventions(l); const clean = [];
    const rec = (start, set) => { const r = simulate(l, set); if (r.outcome === 'completed' && r.vehicles.every((v) => v.state === 'ARRIVED')) clean.push(r); if (set.length >= l.interventions.budget) return; for (let i = start; i < cands.length; i++) rec(i + 1, [...set, cands[i]]); };
    rec(0, []);
    l.objectives.primary.forEach((o, idx) => {
      const others = { ...l, objectives: { ...l.objectives, primary: l.objectives.primary.filter((_, j) => j !== idx) } };
      const feasible = clean.filter((r) => evaluateObjectives(others, r).valid);
      let best = null, name = null;
      if (o.type === 'vehicle_arrives_by') { best = Math.min(...feasible.map((r) => r.vehicles.find((v) => v.id === o.vehicle).arrivedStep)); name = o.vehicle; }
      if (o.type === 'completes_by') { best = Math.min(...feasible.map((r) => r.steps)); name = 'done'; }
      if (best === null) return;
      const slack = o.step - best;
      assert.ok(slack >= 0, `${l.id} ${name}: threshold ${o.step} is unreachable (best ${best})`);
      assert.ok(slack <= (INTENTIONAL_SLACK[`${l.id}:${name}`] ?? 0), `${l.id} ${name}: threshold ${o.step} is ${slack} looser than the best run meeting the other goals (${best}); tighten it or document the reason in INTENTIONAL_SLACK and docs/LEVEL_AUDIT.md`);
    });
    // a 3-star path exists for every level and each star tier is earnable
    assert.ok(s.solutions.some((x) => x.stars === 3), 'a three-star solution exists');
    assert.ok(evaluateObjectives(l, simulate(l, l.referenceSolution)).valid);
  });
}

test('mechanic prerequisites: every intervention type a level needs was introduced by an earlier (or the same) level; emergency rule gap is tracked', () => {
  const taught = new Set(); const firstUse = {};
  for (const l of levels) {
    const min = minimalSolutions(findSolutions(l).solutions);
    const types = new Set(min.flatMap((m) => m.interventions.map((i) => i.type)));
    if (l.vehicles.some((v) => v.type === 'emergency')) types.add('emergency-rule');
    for (const t of types) { if (!taught.has(t)) { firstUse[t] = l.id; taught.add(t); } }
  }
  assert.deepEqual(firstUse, { priority: 'L001', one_way: 'L002', 'emergency-rule': 'L004', signal: 'L005' });
  // Audit gap A1 closed: the emergency rule is introduced by L004 'Sirens', long before the L010 finale that depends on it.
});
