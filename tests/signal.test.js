import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signalGreen, buildGraph } from '../src/core/roadGraph.js';
import { simulate } from '../src/core/simulation.js';
import { applyInterventions } from '../src/core/rules.js';
import { checkInvariants } from '../src/core/invariants.js';
import { grid2x2 } from '../tools/lib.mjs';
import { lcg } from './helpers.js';

const withSignal = () => {
  const l = JSON.parse(readFileSync(new URL('../data/levels/level-001.json', import.meta.url)));
  l.interventions = { budget: 2, available: [{ type: 'signal', targets: ['C'] }, { type: 'priority', targets: ['C'] }] };
  return l;
};
const sig = (period, first) => [{ type: 'signal', target: 'C', params: { period, first } }];

test('signal phases alternate every `period` steps and honour `first`', () => {
  const ix = buildGraph(withSignal()).intersections.get('C');
  const green = (seg, step, p = { period: 2, first: 0 }) => signalGreen(ix, p, seg, step);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((s) => green('sN', s)), [true, true, false, false, true, true]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((s) => green('sE', s)), [false, false, true, true, false, false]);
  assert.equal(green('sN', 1, { period: 2, first: 1 }), false);
  assert.equal(green('sS', 3), false); // S shares the N group
});

test('a red approach waits with a "red" reason and crosses when its phase starts', () => {
  const l = withSignal();
  const r = simulate(l, sig(3, 0)); // N/S green steps 1-3, E/W green 4-6
  const v1 = r.events.filter((e) => e.vehicle === 'V1'); // V1 comes from E, reaches C at step 3
  assert.ok(v1.some((e) => e.type === 'wait' && e.reason.type === 'red' && e.step === 3));
  assert.equal(v1.find((e) => e.type === 'move' && e.node === 'C').step, 4);
  const v2 = r.events.find((e) => e.type === 'move' && e.vehicle === 'V2' && e.node === 'C');
  assert.equal(v2.step, 3); // N approach is green at step 3
  assert.deepEqual(checkInvariants(l, r), []);
});

test('waiting for a red signal is not a deadlock', () => {
  const l = withSignal();
  l.vehicles = [{ id: 'A', type: 'car', origin: 'E', destination: 'W' }];
  const r = simulate(l, sig(4, 0)); // E/W red until step 5
  assert.equal(r.outcome, 'completed');
  assert.equal(r.vehicles[0].arrivedStep, 7);
});

test('signal validation: period range, first value, missing signal, availability, dedupe', () => {
  const l = withSignal();
  const err = (ivs) => applyInterventions(l, ivs).errors.join(' ');
  assert.match(err(sig(0, 0)), /period/);
  assert.match(err(sig(5, 0)), /period/);
  assert.match(err(sig(2, 2)), /first/);
  assert.match(err([{ type: 'signal', target: 'C', params: { period: 1.5, first: 0 } }]), /period/);
  const noSignal = JSON.parse(JSON.stringify(l)); delete noSignal.intersections[0].signalGroups;
  assert.match(applyInterventions(noSignal, sig(2, 0)).errors.join(' '), /no signal/);
  assert.equal(err(sig(2, 0)), '');
  assert.match(err([...sig(2, 0), ...sig(3, 1)]), /already changed/);
  // signal and priority on the same junction are separate interventions
  assert.equal(err([...sig(2, 0), { type: 'priority', target: 'C', params: { approach: 'sN' } }]), '');
});

test('stress: random grid traffic with signals never moves a vehicle against a red, stays deterministic and terminates', () => {
  const T = ['AN', 'AW', 'BN', 'BE', 'CW', 'CS', 'DE', 'DS'];
  let reds = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const rnd = lcg(seed * 104729); const pick = (a) => a[Math.floor(rnd() * a.length)];
    const g = grid2x2({ capacities: { AB: pick([1, 2]), CD: pick([1, 2]) } });
    const vehicles = Array.from({ length: 6 + Math.floor(rnd() * 8) }, (_, i) => { const o = pick(T); return { id: `V${String(i).padStart(2, '0')}`, type: pick(['car', 'bus', 'emergency']), origin: o, destination: pick(T.filter((x) => x !== o)), spawnStep: 1 + Math.floor(rnd() * 5) }; });
    const level = { id: 'S', ...g, vehicles, maxSteps: 200, objectives: { primary: [{ type: 'all_arrive' }] }, interventions: { budget: 4, available: [{ type: 'signal', targets: ['A', 'B', 'C', 'D'] }] } };
    const ivs = ['A', 'B', 'C', 'D'].filter(() => rnd() < 0.6).map((t) => ({ type: 'signal', target: t, params: { period: 1 + Math.floor(rnd() * 4), first: Math.floor(rnd() * 2) } }));
    const r = simulate(level, ivs);
    assert.equal(r.outcome, 'completed', `seed ${seed}`);
    assert.deepEqual(checkInvariants(level, r), [], `seed ${seed}`);
    assert.equal(simulate(level, ivs).hash, r.hash);
    const graph = buildGraph(level); const rules = applyInterventions(level, ivs);
    const typeOf = Object.fromEntries(vehicles.map((x) => [x.id, x.type]));
    for (const e of r.events) if (e.type === 'move' && e.from) {
      const sg = rules.signals.get(e.node); if (!sg || typeOf[e.vehicle] === 'emergency') continue; // emergency vehicles ignore signals (tests/emergency.test.js)
      const seg = graph.edges.get(e.from).segId;
      assert.ok(signalGreen(graph.intersections.get(e.node), sg, seg, e.step), `seed ${seed}: ${e.vehicle} moved on red at ${e.node} step ${e.step}`);
    }
    reds += r.events.filter((e) => e.type === 'wait' && e.reason.type === 'red').length;
  }
  assert.ok(reds > 100, `signals should actually hold traffic (got ${reds} red waits)`);
});
