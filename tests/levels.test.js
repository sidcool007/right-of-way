import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { validateLevel } from '../src/core/validator.js';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';
import { checkInvariants } from '../src/core/invariants.js';
import { junction } from '../tools/lib.mjs';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir))));

test('campaign: Chapter 1 (Foundations) has 10 levels and Chapter 2 (Network thinking) has 6, in order', () => {
  assert.deepEqual(levels.map((l) => l.chapter), [...Array(10).fill('C1'), ...Array(6).fill('C2')]);
  assert.deepEqual(levels.map((l) => l.id), levels.map((_, i) => `L${String(i + 1).padStart(3, '0')}`));
});

for (const level of levels) {
  test(`${level.id} ${level.title}: valid, needs an intervention, reference solution works, has alternatives`, () => {
    const v = validateLevel(level);
    assert.deepEqual(v.errors, []);
    const base = evaluateObjectives(level, simulate(level, []));
    assert.equal(base.valid, false, 'baseline (no interventions) must fail');
    const ref = simulate(level, level.referenceSolution);
    assert.equal(evaluateObjectives(level, ref).valid, true);
    assert.deepEqual(checkInvariants(level, ref), []);
    const minimal = v.solutions.filter((s) => !v.solutions.some((o) => o.interventions.length < s.interventions.length && o.interventions.every((i) => s.interventions.some((j) => JSON.stringify(i) === JSON.stringify(j)))));
    assert.ok(minimal.length >= 2, `${level.id}: expected >= 2 distinct minimal solutions, got ${minimal.length}`);
    assert.ok(v.solutions.some((s) => s.stars === 3) || level.id === 'L008', 'a three-star solution exists');
  });
}

test('levels: difficulty is non-decreasing within each chapter and each level has a learning outcome', () => {
  const last = {};
  for (const l of levels) { assert.ok(l.difficulty >= (last[l.chapter] ?? 0), `${l.id} difficulty drops inside ${l.chapter}`); last[l.chapter] = l.difficulty; assert.ok(l.learningOutcome && l.scenario); }
});

test('Milestone 2: one intervention affects several vehicles across connected junctions (L008 ripple)', () => {
  const l3 = levels.find((l) => l.id === 'L008');
  const base = simulate(l3, []);
  const one = simulate(l3, [{ type: 'priority', target: 'A', params: { approach: 'tAW' } }]);
  const changed = base.vehicles.filter((v, i) => v.arrivedStep !== one.vehicles[i].arrivedStep).map((v) => v.id);
  assert.ok(changed.length >= 3, `expected >=3 vehicles to change, got ${changed}`);
  // the change at A reaches vehicles that never pass through A (X3 BN->DS)
  assert.ok(changed.includes('X3') || changed.includes('P2'));
});

test('L002: closing a road re-routes several vehicles (alternate routes)', () => {
  const l2 = levels.find((l) => l.id === 'L002');
  const route = (r) => r.events.filter((e) => e.type === 'move' && e.vehicle === 'K1').map((e) => e.to);
  const a = route(simulate(l2, []));
  const b = route(simulate(l2, [{ type: 'one_way', target: 'AC', params: { direction: 'ab' } }]));
  assert.notDeepEqual(a, b);
  assert.ok(b.some((e) => e.startsWith('CD')) && a.some((e) => e.startsWith('AC')));
});

test('scoring: a tier with no objectives cannot be earned', () => {
  const l = JSON.parse(JSON.stringify(levels[0]));
  l.objectives.secondary = [];
  const r = evaluateObjectives(l, simulate(l, l.referenceSolution));
  assert.equal(r.stars, 1);
  assert.match(validateLevel(l).errors.join(' '), /tier-2/);
});

test('completes_by objective reports last arrival', () => {
  const l2 = levels.find((l) => l.id === 'L002');
  const ev = evaluateObjectives(l2, simulate(l2, []));
  const obj = ev.primary.find((p) => p.objective.type === 'completes_by');
  assert.equal(obj.passed, false);
  assert.match(obj.detail, /Last vehicle arrived at step \d+/);
});

test('junction geometry: opposing straights compatible; left turn conflicts with oncoming straight; merges conflict', () => {
  const j = junction('J', { N: 'n', E: 'e', S: 's', W: 'w' });
  const has = (a, b) => j.conflicts.some(([x, y]) => (x === `J:${a}` && y === `J:${b}`) || (x === `J:${b}` && y === `J:${a}`));
  assert.equal(j.movements.length, 12);
  assert.equal(has('N>S', 'S>N'), false);
  assert.equal(has('N>S', 'E>W'), true);
  assert.equal(has('N>E', 'S>N'), true); // left vs oncoming straight
  assert.equal(has('N>S', 'W>S'), true); // merge into S
  assert.equal(has('N>W', 'S>E'), false); // opposite right turns
  assert.equal(has('N>S', 'E>N'), false); // right turn out of the other road
  const t = junction('T', { N: 'n', E: 'e', W: 'w' });
  assert.equal(t.movements.length, 6); // T-junction: no S arm
});

test('validator: spawnStep, self-destination and missing layout are rejected', async () => {
  const { validateStructure } = await import('../src/core/validator.js');
  const bad = (mut) => { const l = JSON.parse(JSON.stringify(levels[1])); mut(l); return validateStructure(l).join(' | '); };
  assert.match(bad((l) => l.vehicles[0].spawnStep = 0), /spawnStep/);
  assert.match(bad((l) => l.vehicles[0].destination = l.vehicles[0].origin), /own destination/);
  assert.match(bad((l) => delete l.layout.A), /Layout is missing/);
});

test('L005 Fair Share: only a signal solves it; priority and doing nothing leave someone starving', () => {
  const l7 = levels.find((l) => l.id === 'L005');
  const v = validateLevel(l7);
  assert.ok(v.solutions.length >= 2);
  assert.ok(v.solutions.every((s) => s.interventions.length === 1 && s.interventions[0].type === 'signal'));
  const prio = ['tAN', 'tAW', 'AB', 'AC'].map((a) => simulate(l7, [{ type: 'priority', target: 'A', params: { approach: a } }]).metrics.maxWait);
  assert.ok(Math.min(...prio) > 7);
});
