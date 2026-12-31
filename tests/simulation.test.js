import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../src/core/simulation.js';
import { checkInvariants } from '../src/core/invariants.js';
import { evaluateObjectives } from '../src/core/objectives.js';
import { level001, priorityOn, lcg, corridor, deadlockRing } from './helpers.js';

const car = (id, o, d, extra = {}) => ({ id, type: 'car', origin: o, destination: d, ...extra });
const moves = (r) => r.events.filter((e) => e.type === 'move');

test('identical inputs produce identical events and hash (determinism)', () => {
  const level = level001();
  const a = simulate(level, priorityOn('sE'));
  const b = simulate(level, priorityOn('sE'));
  assert.deepEqual(a.events, b.events);
  assert.equal(a.hash, b.hash);
  assert.notEqual(simulate(level, []).hash, a.hash);
});

test('Milestone 1 level: 4 vehicles all arrive, state stays consistent, run terminates', () => {
  const level = level001();
  for (const iv of [[], priorityOn('sN'), priorityOn('sE'), priorityOn('sS'), priorityOn('sW')]) {
    const r = simulate(level, iv);
    assert.equal(r.outcome, 'completed');
    assert.equal(r.vehicles.filter((v) => v.state === 'ARRIVED').length, 4);
    assert.deepEqual(checkInvariants(level, r), []);
  }
});

test('conflicting movements are never committed in the same step; non-conflicting ones are', () => {
  const r = simulate(level001(), []);
  const at3 = moves(r).filter((e) => e.step === 3 && e.node === 'C').map((e) => e.movement).sort();
  assert.deepEqual(at3, ['C:N>S', 'C:S>N']); // the buses go first by class; opposing straights are compatible
  const waits = r.events.filter((e) => e.type === 'wait');
  assert.ok(waits.length > 0);
  assert.ok(waits.every((w) => w.reason.type === 'conflict' && ['V2', 'V3'].includes(w.reason.with)));
});

test('priority: buses beat cars by default; an explicit priority overrides vehicle class for ordinary traffic (L001)', () => {
  const level = level001();
  const base = simulate(level, []);
  const arr = (r, id) => r.vehicles.find((v) => v.id === id).arrivedStep;
  assert.deepEqual(['V1', 'V4', 'V2', 'V3'].map((id) => arr(base, id)), [6, 6, 5, 5]); // buses first by class
  const prio = simulate(level, priorityOn('sE'));
  assert.deepEqual(['V1', 'V4', 'V2', 'V3'].map((id) => arr(prio, id)), [5, 5, 6, 6]); // priority hands the way to the cars
  for (const wrong of ['sN', 'sS']) assert.deepEqual(['V1', 'V4'].map((id) => arr(simulate(level, priorityOn(wrong)), id)), [6, 6]);
});

test('ties are broken by waitDuration then vehicle id, deterministically', () => {
  const level = level001();
  level.vehicles = [car('B', 'N', 'S'), car('A', 'E', 'W')]; // conflicting, same class, same wait
  const r = simulate(level, []);
  const first = moves(r).find((e) => e.node === 'C');
  assert.equal(first.vehicle, 'A');
});

test('capacity: a full edge blocks entry and reports the reason', () => {
  const level = corridor({ capacity: 1, duration: 2, vehicles: [car('A', 'T1', 'T2'), car('B', 'T1', 'T2')] });
  const r = simulate(level, []);
  assert.equal(r.outcome, 'completed');
  assert.ok(r.events.some((e) => e.type === 'wait' && e.vehicle === 'B' && e.reason.type === 'capacity'));
  assert.deepEqual(checkInvariants(level, r), []);
  assert.ok(r.vehicles.find((v) => v.id === 'B').totalWait > 0);
});

test('vehicle with no route fails explicitly at step 0 and does not hang the run', () => {
  const level = corridor({ vehicles: [car('A', 'T1', 'T2')] });
  level.segments[1].allowed = 'b2a'; // X->T2 forbidden
  const r = simulate(level, []);
  assert.equal(r.outcome, 'completed');
  assert.equal(r.vehicles[0].state, 'FAILED');
  assert.equal(r.vehicles[0].failReason, 'no_route');
  assert.ok(!evaluateObjectives(level, r).valid);
});

test('true deadlock (cycle of full one-way edges) is detected and terminates', () => {
  const level = deadlockRing();
  const r = simulate(level, []);
  assert.equal(r.outcome, 'deadlock');
  assert.equal(r.stuck.length, 4);
  assert.ok(r.steps < 10);
  assert.deepEqual(checkInvariants(level, r), []);
});

test('step limit guard terminates with an understandable outcome', () => {
  const level = corridor({ duration: 5, vehicles: [car('A', 'T1', 'T2')] });
  const r = simulate(level, [], { maxSteps: 3 });
  assert.equal(r.outcome, 'step_limit');
  assert.deepEqual(r.stuck, ['A']);
});

test('spawn timing: late vehicles are not mistaken for deadlock', () => {
  const level = corridor({ vehicles: [car('A', 'T1', 'T2', { spawnStep: 10 })] });
  const r = simulate(level, []);
  assert.equal(r.outcome, 'completed');
  assert.ok(r.vehicles[0].arrivedStep > 10);
});

test('starvation is recorded when a wait exceeds the level limit', () => {
  const level = corridor({ capacity: 1, duration: 3, vehicles: [car('A', 'T1', 'T2'), car('B', 'T1', 'T2')] });
  level.starvationLimit = 1;
  const r = simulate(level, []);
  assert.ok(r.events.some((e) => e.type === 'starvation' && e.vehicle === 'B'));
});

test('invalid interventions are rejected before simulation with explanations', () => {
  const level = level001();
  const tooMany = simulate(level, [...priorityOn('sN'), ...priorityOn('sS')]);
  assert.equal(tooMany.outcome, 'invalid_interventions');
  assert.match(tooMany.errors.join(' '), /budget/);
  assert.equal(simulate(level, priorityOn('sX')).outcome, 'invalid_interventions');
  assert.equal(simulate(level, [{ type: 'one_way', target: 'sN', params: { direction: 'ab' } }]).outcome, 'invalid_interventions');
});

test('stress: 300 seeded random junction scenarios keep every invariant and always clear', () => {
  const base = level001();
  const arms = ['N', 'E', 'S', 'W'];
  const types = ['car', 'bus', 'emergency', 'heavy'];
  for (let seed = 1; seed <= 300; seed++) {
    const rnd = lcg(seed);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const n = 3 + Math.floor(rnd() * 12);
    const level = { ...base, maxSteps: 200, vehicles: [] };
    for (let i = 0; i < n; i++) {
      const o = pick(arms);
      const d = pick(arms.filter((x) => x !== o));
      level.vehicles.push({ id: `V${String(i).padStart(2, '0')}`, type: pick(types), origin: o, destination: d, spawnStep: 1 + Math.floor(rnd() * 8) });
    }
    const iv = rnd() < 0.5 ? [] : priorityOn(`s${pick(arms)}`);
    const r = simulate(level, iv);
    assert.equal(r.outcome, 'completed', `seed ${seed}`);
    assert.deepEqual(checkInvariants(level, r), [], `seed ${seed}`);
    assert.equal(r.vehicles.filter((v) => v.state === 'ARRIVED').length, n, `seed ${seed}`);
    assert.equal(simulate(level, iv).hash, r.hash, `seed ${seed} determinism`);
  }
});
