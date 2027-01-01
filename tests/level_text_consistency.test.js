// P0 level contradictions: player-facing text must agree with the implemented entities and mechanics. Generic rules over every level + L001/L002 specifics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const textOf = (l) => [l.title, l.scenario, l.learningOutcome, ...l.hints].join(' \n ').toLowerCase();
const types = (l) => new Set(l.vehicles.map((v) => v.type));
const offers = (l) => new Set(l.interventions.available.map((a) => a.type));

test('no level text names a vehicle that does not exist in the game (van, cab, taxi, lorry, tram, motorbike ...)', () => {
  for (const l of levels) assert.doesNotMatch(textOf(l), /\b(vans?|cabs?|taxis?|lorr(y|ies)|trams?|motorbikes?|motorcycles?|bikes?|bicycles?)\b/, `${l.id} ${l.title}`);
});
test('a level only mentions a vehicle class (ambulance, bus, truck) if the level actually contains one', () => {
  for (const l of levels) { const t = textOf(l), has = types(l);
    if (/\b(ambulances?|sirens?)\b/.test(t)) assert.ok(has.has('emergency'), `${l.id} mentions an ambulance but has none`);
    if (/\bbus(es)?\b/.test(t)) assert.ok(has.has('bus'), `${l.id} mentions buses but has none`);
    if (/\btrucks?\b/.test(t)) assert.ok(has.has('heavy'), `${l.id} mentions trucks but has none`); }
});
test('a level only mentions a control (signal, one-way / closing a road, priority) that the level lets the player use, unless it is describing the rule', () => {
  for (const l of levels) { const t = textOf(l), o = offers(l);
    if (/\bsignals?\b|\btraffic lights?\b/.test(t)) assert.ok(o.has('signal'), `${l.id} talks about signals but offers none`);
    if (/\bone-way\b|close a road|closing a road|closes a road/.test(t)) assert.ok(o.has('one_way'), `${l.id} talks about closing roads but offers no one-way control`); }
});
test('premise length: player-facing premise is at most 45 words and not empty (brief section 8)', () => {
  for (const l of levels) { const n = l.scenario.trim().split(/\s+/).length; assert.ok(n >= 6 && n <= 45, `${l.id}: ${n} words`); }
});

test('L002 Detour: the premise describes exactly the implemented vehicles (seven cars in two start groups)', () => {
  const l = levels.find((x) => x.id === 'L002'); assert.equal(l.vehicles.length, 7); assert.deepEqual([...types(l)], ['car']);
  const by = {}; for (const v of l.vehicles) by[v.origin] = (by[v.origin] ?? 0) + 1;
  assert.deepEqual(Object.values(by).sort(), [3, 4]); assert.match(l.scenario, /seven cars/i); assert.match(l.scenario, /four .*CW/); assert.match(l.scenario, /three .*AW/);
});
test('L001 First Junction: premise, objectives, reference solution, tutorial target and result agree on ONE interpretation (commuter cars must get priority over buses; no ambulance)', () => {
  const l = levels.find((x) => x.id === 'L001');
  assert.ok(!types(l).has('emergency'), 'no ambulance in L001'); assert.doesNotMatch(textOf(l), /ambulance/);
  const cars = l.vehicles.filter((v) => v.type === 'car'), buses = l.vehicles.filter((v) => v.type === 'bus');
  assert.ok(cars.length && buses.length);
  // objectives: the commuter cars have the tighter deadline than the buses (the lesson: cars lose by default, so give them the way through)
  const by = Object.fromEntries(l.objectives.primary.filter((o) => o.type === 'vehicle_arrives_by').map((o) => [o.vehicle, o.step]));
  for (const c of cars) for (const b of buses) assert.ok(by[c.id] < by[b.id], `${c.id} deadline ${by[c.id]} must be tighter than ${b.id} ${by[b.id]}`);
  // baseline: cars are the ones that fail; buses are fine
  const base = simulate(l, []), ev = evaluateObjectives(l, base);
  assert.equal(ev.valid, false); const failed = ev.primary.filter((o) => !o.passed).map((o) => o.detail).join(' ');
  for (const c of cars) assert.match(failed, new RegExp(`\\b${c.id}\\b`), `${c.id} is what fails at baseline`);
  for (const b of buses) assert.doesNotMatch(failed, new RegExp(`\\b${b.id}\\b`), `${b.id} must not be what fails`);
  // reference solution: priority at C for the road a commuter car arrives on
  assert.equal(l.referenceSolution.length, 1); const ref = l.referenceSolution[0]; assert.equal(ref.type, 'priority');
  const carApproach = new Set(cars.map((c) => `s${c.origin}`)); assert.ok(carApproach.has(ref.params.approach), `priority goes to ${ref.params.approach}, a commuter approach (${[...carApproach]})`);
  assert.equal(evaluateObjectives(l, simulate(l, l.referenceSolution)).valid, true);
  // tutorial: the hard-coded accepted approaches must be exactly the commuter approaches
  const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8'), m = /\['(\w+)', '(\w+)'\]\.includes\(d\.params\.approach\)/.exec(app);
  assert.ok(m, 'tutorial acceptance rule found in web/app.js'); assert.deepEqual([m[1], m[2]].sort(), [...carApproach].sort(), 'tutorial accepts exactly the commuter approaches');
  assert.match(app, /the buses went first/i, 'tutorial text states the same premise (buses go first, the cars are late)');
  assert.match(l.scenario, /\bcars\b/i); assert.match(l.scenario, /buses/i); assert.doesNotMatch(l.scenario, /commuter/i, 'plain words: vehicles are called cars and buses');
  assert.match(app, /Every car is driving to the flag of its colour/, 'first tutorial step says what every car is doing');
});
