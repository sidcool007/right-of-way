import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLevel, validateStructure, findSolutions } from '../src/core/validator.js';
import { evaluateObjectives } from '../src/core/objectives.js';
import { simulate } from '../src/core/simulation.js';
import { recordReplay, verifyReplay } from '../src/core/replay.js';
import { level001, priorityOn } from './helpers.js';

test('level 001 validates: reference solution passes, no trivial solution, alternatives found', () => {
  const { errors, solutions } = validateLevel(level001());
  assert.deepEqual(errors, []);
  const approaches = solutions.map((s) => s.interventions[0]?.params.approach).sort();
  assert.deepEqual(approaches, ['sE', 'sW']); // multiple legitimate solutions are accepted
});

test('validator rejects broken levels with specific messages', () => {
  const bad = (mut) => { const l = level001(); mut(l); return validateStructure(l).join(' | '); };
  assert.match(bad((l) => l.segments[0].duration = 0), /duration/);
  assert.match(bad((l) => l.segments.push({ ...l.segments[0] })), /Duplicate segment/);
  assert.match(bad((l) => l.vehicles[0].origin = 'C'), /terminal/);
  assert.match(bad((l) => l.intersections[0].conflicts.push(['C:N>S', 'nope'])), /unknown movement/);
  assert.match(bad((l) => delete l.maxSteps), /maxSteps/);
  assert.match(bad((l) => l.objectives.primary.push({ type: 'vehicle_arrives_by', vehicle: 'Z', step: 3 })), /unknown vehicle/);
});

test('a level that needs no intervention is rejected as trivial; an unsolvable one is rejected', () => {
  const trivial = level001();
  trivial.objectives.primary = [{ type: 'all_arrive' }];
  assert.match(validateLevel(trivial).errors.join(' '), /Trivial/);
  const impossible = level001();
  impossible.objectives.primary.find((o) => o.vehicle === 'V2').step = 1; // physically impossible deadline
  assert.match(validateLevel(impossible).errors.join(' '), /No valid solution/);
});

test('scoring: mandatory failure gives 0 stars regardless of optional performance', () => {
  const level = level001();
  const fail = evaluateObjectives(level, simulate(level, []));
  assert.equal(fail.valid, false);
  assert.equal(fail.stars, 0);
  const win = evaluateObjectives(level, simulate(level, priorityOn('sE')));
  assert.equal(win.stars, 3);
  level.objectives.secondary[0].value = 0; // tier-2 target now unreachable
  assert.equal(evaluateObjectives(level, simulate(level, priorityOn('sE'))).stars, 1);
});

test('findSolutions respects budget 0 and enumerates deterministically', () => {
  const level = level001();
  level.interventions.budget = 0;
  const r = findSolutions(level);
  assert.deepEqual(r.solutions, []);
  assert.equal(r.status, 'complete');
});

test('replay round-trips through JSON and detects tampering, version and level changes', () => {
  const level = level001();
  const result = simulate(level, priorityOn('sE'));
  const replay = JSON.parse(JSON.stringify(recordReplay(level, priorityOn('sE'), result)));
  assert.deepEqual(verifyReplay(level, replay), { ok: true });
  const tampered = structuredClone(replay);
  tampered.events[3].vehicle = 'V9';
  assert.equal(verifyReplay(level, tampered).ok, false);
  assert.match(verifyReplay(level, { ...replay, simVersion: '0.0.1' }).reason, /simulation/);
  const changed = level001();
  changed.segments[0].duration = 3;
  assert.match(verifyReplay(changed, replay).reason, /Level data changed/);
});
