import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph } from '../src/core/roadGraph.js';
import { applyInterventions } from '../src/core/rules.js';
import { planRoute } from '../src/core/routePlanner.js';
import { simulate } from '../src/core/simulation.js';
import { twoRoutes } from './helpers.js';

const route = (level, ivs = []) => planRoute(buildGraph(level), applyInterventions(level, ivs), 'T1', 'T2');
const oneWay = (target, direction) => ({ type: 'one_way', target, params: { direction } });

test('route minimises total duration', () => {
  assert.deepEqual(route(twoRoutes()), ['x1:ab', 'x2:ab']);
});

test('equal-cost routes use the stable lexicographic tie-breaker', () => {
  assert.deepEqual(route(twoRoutes({ shortDur: 2, longDur: 2 })), ['x1:ab', 'x2:ab']);
});

test('one-way intervention reroutes traffic along the alternate route', () => {
  const level = twoRoutes();
  assert.deepEqual(route(level, [oneWay('x1', 'ba')]), ['y1:ab', 'y2:ab']);
  const slow = simulate(level, [oneWay('x1', 'ba')]);
  const fast = simulate(level, []);
  assert.ok(slow.vehicles[0].arrivedStep > fast.vehicles[0].arrivedStep);
});

test('blocking every route yields no route (not a crash)', () => {
  const level = twoRoutes();
  assert.equal(route(level, [oneWay('x1', 'ba'), oneWay('y1', 'ba')]), null);
});

test('illegal U-turns are not routable (only declared movements chain)', () => {
  const level = twoRoutes();
  level.vehicles = [{ id: 'V1', type: 'car', origin: 'T2', destination: 'T1' }]; // reverse trip has no declared movements
  assert.equal(planRoute(buildGraph(level), applyInterventions(level, []), 'T2', 'T1'), null);
});

test('intervention contract: eligibility, direction, duplicates and re-one-waying are validated', () => {
  const level = twoRoutes();
  assert.match(applyInterventions(level, [oneWay('nope', 'ab')]).errors[0], /not available/);
  assert.match(applyInterventions(level, [oneWay('x1', 'zz')]).errors[0], /direction/);
  assert.match(applyInterventions(level, [oneWay('x1', 'ab'), oneWay('x1', 'ba')]).errors[0], /already changed/);
  assert.match(applyInterventions(level, [{ type: 'teleport', target: 'x1' }]).errors[0], /unknown/);
  assert.equal(applyInterventions(level, [oneWay('x1', 'ab')]).errors.length, 0);
});
