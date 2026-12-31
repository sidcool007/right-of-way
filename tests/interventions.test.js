import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { candidateInterventions, findSolutions, minimalSolutions, validateLevel } from '../src/core/validator.js';
import { applyInterventions, INTERVENTION_DEFS } from '../src/core/rules.js';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';
import { RULES } from '../src/core/ruleset.js';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const key = (iv) => JSON.stringify(iv);

/** A deliberately wide superset of anything a player/UI/file could try, independent of enumerate(). */
function superset(level) {
  const out = [];
  const segIds = level.segments.map((s) => s.id);
  for (const s of segIds) for (const direction of ['ab', 'ba', 'xx', undefined, 1]) out.push({ type: 'one_way', target: s, params: { direction } });
  for (const ix of level.intersections) {
    for (const approach of [...segIds, 'nope']) out.push({ type: 'priority', target: ix.id, params: { approach } });
    for (const period of [-1, 0, 1, 2, 3, 4, 5, 6, 1.5, '2', undefined]) for (const first of [-1, 0, 1, 2, '0', undefined]) out.push({ type: 'signal', target: ix.id, params: { period, first } });
  }
  return out;
}

for (const level of levels) {
  test(`${level.id}: candidate generation == the set of intervention the engine accepts (complete AND sound)`, () => {
    const cands = candidateInterventions(level);
    const candKeys = new Set(cands.map(key));
    assert.equal(candKeys.size, cands.length, 'no duplicate candidates');
    // sound: everything enumerated is legal
    for (const c of cands) assert.deepEqual(applyInterventions({ ...level, interventions: { ...level.interventions, budget: 1 } }, [c]).errors, [], `enumerated but illegal: ${key(c)}`);
    // complete: everything legal (within the level's available types/targets) is enumerated
    const avail = new Set(level.interventions.available.flatMap((a) => a.targets.map((t) => `${a.type}|${t}`)));
    for (const c of superset(level)) {
      if (!avail.has(`${c.type}|${c.target}`)) continue;
      const legal = applyInterventions({ ...level, interventions: { ...level.interventions, budget: 1 } }, [c]).errors.length === 0;
      assert.equal(candKeys.has(key(c)), legal, `${legal ? 'legal but NOT enumerated' : 'enumerated though illegal'}: ${key(c)}`);
    }
  });

  test(`${level.id}: exhaustive search equals an independent brute-force over all subsets (no pruning loses a solution)`, () => {
    const cands = candidateInterventions(level), budget = level.interventions.budget;
    const winners = new Set();
    const combos = (start, set) => {
      const r = simulate(level, set);
      if (r.outcome !== 'invalid_interventions' && evaluateObjectives(level, r).valid) winners.add(set.map(key).join('+'));
      if (set.length >= budget) return;
      for (let i = start; i < cands.length; i++) combos(i + 1, [...set, cands[i]]);
    };
    combos(0, []);
    const s = findSolutions(level);
    assert.equal(s.status, 'complete');
    assert.deepEqual(new Set(s.solutions.map((x) => x.interventions.map(key).join('+'))), winners);
  });
}

test('signal periods: engine, validator and canonical ruleset agree on 1-4 (audit R03)', () => {
  const l4 = levels.find((l) => l.id === 'L005'); // Fair Share: signals + priority
  const periods = new Set(candidateInterventions(l4).filter((c) => c.type === 'signal').map((c) => c.params.period));
  assert.deepEqual([...periods].sort(), [...RULES.signal.periods].sort());
  assert.deepEqual([...periods].sort(), [1, 2, 3, 4]);
  for (const bad of [0, 5]) assert.match(applyInterventions(l4, [{ type: 'signal', target: 'A', params: { period: bad, first: 0 } }]).errors.join(' '), /from 1 to 4/);
  assert.equal(applyInterventions(l4, [{ type: 'signal', target: 'A', params: { period: 4, first: 1 } }]).errors.length, 0);
});

test('excluded interventions are excluded for a stated reason (already one-way / no signal / unknown target)', () => {
  const l2 = JSON.parse(JSON.stringify(levels.find((l) => l.id === 'L002')));
  l2.segments.find((s) => s.id === 'AC').allowed = 'a2b';
  assert.deepEqual(INTERVENTION_DEFS.one_way.enumerate(l2, 'AC'), []);
  assert.equal(INTERVENTION_DEFS.one_way.enumerate(l2, 'AB').length, 2);
  assert.deepEqual(INTERVENTION_DEFS.one_way.enumerate(l2, 'NOPE'), []);
  const l4 = JSON.parse(JSON.stringify(levels.find((l) => l.id === 'L005')));
  delete l4.intersections.find((i) => i.id === 'A').signalGroups;
  assert.deepEqual(INTERVENTION_DEFS.signal.enumerate(l4, 'A'), []);
  assert.match(applyInterventions(l4, [{ type: 'signal', target: 'A', params: { period: 2, first: 0 } }]).errors.join(' '), /no signal/);
});

test('search honesty: budget exhaustion is reported as inconclusive, never as unsolvable; completion with no winners is a proof', () => {
  const l7 = levels.find((l) => l.id === 'L010'); // Crisis (largest search space)
  const cut = findSolutions(l7, { maxEvaluations: 40 });
  assert.equal(cut.status, 'budget_exhausted');
  assert.equal(cut.evaluated, 40);
  const v = validateLevel(JSON.parse(JSON.stringify({ ...l7, referenceSolution: l7.referenceSolution })), { maxEvaluations: 1 });
  assert.ok(v.errors.some((e) => /inconclusive/i.test(e) && /NOT prove/.test(e)), v.errors.join('|'));
  assert.ok(!v.errors.some((e) => /PROVEN/.test(e)), 'must not claim a proof when the search was cut short');
  const l = JSON.parse(JSON.stringify(levels[0])); l.interventions.budget = 0; // no interventions allowed -> provably unsolvable
  l.objectives.secondary.find((o) => o.type === 'interventions_at_most').value = 0; // keep the fixture self-consistent
  const p = validateLevel(l);
  assert.ok(p.errors.some((e) => /PROVEN/.test(e)) && p.search.status === 'complete');
  assert.equal(findSolutions(l).solutions.length, 0);
});

test('minimalSolutions drops supersets (L010 Crisis has many winning sets but few distinct approaches)', () => {
  const v = validateLevel(levels.find((l) => l.id === 'L010'));
  assert.ok(v.solutions.length > 10);
  const min = minimalSolutions(v.solutions);
  assert.ok(min.length >= 2 && min.length < v.solutions.length);
  assert.ok(min.every((s) => s.interventions.length <= 2));
});
