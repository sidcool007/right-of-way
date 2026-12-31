import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulate } from '../src/core/simulation.js';
import { RULES, isEmergency } from '../src/core/ruleset.js';
import { checkInvariants } from '../src/core/invariants.js';
import { lcg, level001, priorityOn } from './helpers.js';

const cross = (vehicles, extra = {}) => {
  const l = level001();
  l.vehicles = vehicles;
  l.interventions = { budget: 3, available: [{ type: 'priority', targets: ['C'] }, { type: 'signal', targets: ['C'] }] };
  return Object.assign(l, extra);
};
const v = (id, type, o, d, spawnStep) => ({ id, type, origin: o, destination: d, ...(spawnStep ? { spawnStep } : {}) });
const arrived = (r, id) => r.vehicles.find((x) => x.id === id).arrivedStep;

test('ruleset: canonical constants are frozen and self-consistent', () => {
  assert.ok(Object.isFrozen(RULES) && Object.isFrozen(RULES.vehicleTypes) && Object.isFrozen(RULES.signal.periods));
  assert.deepEqual([...RULES.signal.periods], [1, 2, 3, 4]);
  assert.ok(isEmergency('emergency') && !isEmergency('bus'));
  assert.equal(Math.max(...Object.values(RULES.vehicleTypes).map((t) => t.priorityClass)), RULES.vehicleTypes.emergency.priorityClass);
  assert.equal(RULES.priorityOrder[0], 'emergency vehicle');
});

test('emergency protection: an explicit priority for the other road never delays an ambulance at a conflict', () => {
  const l = cross([v('AMB', 'emergency', 'E', 'W'), v('BUS', 'bus', 'N', 'S')]);
  const base = simulate(l, []);
  for (const approach of ['sN', 'sS', 'sE', 'sW']) {
    const r = simulate(l, priorityOn(approach));
    assert.equal(arrived(r, 'AMB'), arrived(base, 'AMB'), `priority ${approach} must not delay the ambulance`);
    assert.equal(arrived(r, 'AMB'), 5);
  }
  assert.ok(arrived(simulate(l, priorityOn('sN')), 'BUS') > arrived(simulate(l, priorityOn('sE')), 'BUS') - 1); // the bus is the one that waits
});

test('emergency vehicles ignore red signals but not capacity or conflicts', () => {
  const l = cross([v('AMB', 'emergency', 'E', 'W')]);
  const red = [{ type: 'signal', target: 'C', params: { period: 4, first: 0 } }]; // E/W red until step 5
  assert.equal(arrived(simulate(l, red), 'AMB'), 5, 'ambulance passes the red');
  const car = cross([v('CAR', 'car', 'E', 'W')]);
  assert.equal(arrived(simulate(car, red), 'CAR'), 7, 'an ordinary car still waits for green (crosses at step 5, +2 on the road)');
  // capacity still applies: ambulance behind a full road waits like anyone
  const tight = cross([v('C1', 'car', 'E', 'W'), v('AMB', 'emergency', 'E', 'W', 2)]);
  tight.segments.find((s) => s.id === 'sW').capacity = 1; tight.segments.find((s) => s.id === 'sW').duration = 4;
  const r = simulate(tight, []);
  assert.ok(r.events.some((e) => e.type === 'wait' && e.vehicle === 'AMB' && e.reason.type === 'capacity'), 'capacity still blocks an ambulance');
  assert.deepEqual(checkInvariants(tight, r), []);
});

test('two emergency vehicles: explicit priority still orders them; then wait; then id', () => {
  const l = cross([v('A1', 'emergency', 'E', 'W'), v('A2', 'emergency', 'N', 'S')]);
  const firstAtC = (r) => r.events.find((e) => e.type === 'move' && e.node === 'C').vehicle;
  assert.equal(firstAtC(simulate(l, priorityOn('sN'))), 'A2');
  assert.equal(firstAtC(simulate(l, priorityOn('sE'))), 'A1');
  assert.equal(firstAtC(simulate(l, [])), 'A1'); // tie -> id
});

test('property: at any junction conflict an ambulance is never made to wait for an ordinary vehicle (300 seeded scenarios, random priorities/signals)', () => {
  const T = ['N', 'E', 'S', 'W'];
  let emergencyWaits = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const rnd = lcg(seed * 977); const pick = (a) => a[Math.floor(rnd() * a.length)];
    const vehicles = Array.from({ length: 6 + Math.floor(rnd() * 8) }, (_, i) => { const o = pick(T); return v(`V${String(i).padStart(2, '0')}`, pick(['car', 'bus', 'emergency', 'emergency']), o, pick(T.filter((x) => x !== o)), 1 + Math.floor(rnd() * 5)); });
    const l = cross(vehicles, { maxSteps: 200 });
    const ivs = []; if (rnd() < 0.7) ivs.push({ type: 'priority', target: 'C', params: { approach: `s${pick(T)}` } }); if (rnd() < 0.5) ivs.push({ type: 'signal', target: 'C', params: { period: 1 + Math.floor(rnd() * 4), first: Math.floor(rnd() * 2) } });
    const r = simulate(l, ivs);
    assert.deepEqual(checkInvariants(l, r), [], `seed ${seed}`);
    const type = Object.fromEntries(vehicles.map((x) => [x.id, x.type]));
    for (const e of r.events) if (e.type === 'wait' && type[e.vehicle] === 'emergency') {
      assert.notEqual(e.reason.type, 'red', `seed ${seed}: emergency held by a signal`);
      if (e.reason.type === 'conflict') { emergencyWaits++; assert.equal(type[e.reason.with], 'emergency', `seed ${seed}: ${e.vehicle} (emergency) waited for ordinary ${e.reason.with}`); }
    }
  }
  assert.ok(emergencyWaits > 0, 'the property must be exercised (emergency-vs-emergency conflicts occurred)');
});
