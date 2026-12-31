import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../src/core/simulation.js';
import { checkInvariants, checkConsistency } from '../src/core/invariants.js';
import { candidateInterventions } from '../src/core/validator.js';
import { signalGreen, buildGraph } from '../src/core/roadGraph.js';
import { RULES } from '../src/core/ruleset.js';
import { junction } from '../tools/lib.mjs';
import { lcg } from './helpers.js';
import { MATRIX, fourWay, tJunction, asymmetric, chainWithBottleneck, singleJunction, withTraffic } from './fixtures.js';

const car = (id, o, d, spawnStep = 1, type = 'car') => ({ id, type, origin: o, destination: d, spawnStep });
const moves = (r, node = 'C') => r.events.filter((e) => e.type === 'move' && e.node === node);

/** Pick up to `k` distinct legal interventions (distinct type+target) from the canonical candidate list. */
function randomLegalSet(level, rnd, k) {
  const cands = candidateInterventions(level), used = new Set(), out = [];
  for (let i = 0; i < k; i++) { const c = cands[Math.floor(rnd() * cands.length)]; const key = `${c.type}|${c.target}`; if (!used.has(key)) { used.add(key); out.push(c); } }
  return out;
}

// ---- property matrix: every fixture x 80 seeded scenarios, random traffic and random legal interventions --------------
for (const [name, build] of Object.entries(MATRIX)) {
  test(`matrix [${name}]: 80 random scenarios keep every invariant, are deterministic and always end in a defined outcome`, () => {
    let waits = 0, runs = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const level = withTraffic(build(), seed);
      const rnd = lcg(seed * 7 + 3);
      const ivs = randomLegalSet(level, rnd, Math.floor(rnd() * 4));
      const r = simulate(level, ivs);
      assert.notEqual(r.outcome, 'invalid_interventions', `seed ${seed}: canonical candidates must be legal (${r.errors})`);
      assert.deepEqual(checkInvariants(level, r), [], `${name} seed ${seed}`);
      assert.deepEqual(checkConsistency(level, ivs, r), [], `${name} seed ${seed}`);
      assert.equal(simulate(level, ivs).hash, r.hash, `${name} seed ${seed} determinism`);
      assert.ok(['completed', 'deadlock', 'step_limit'].includes(r.outcome));
      assert.ok(r.steps <= 200);
      waits += r.events.filter((e) => e.type === 'wait').length; runs++;
    }
    assert.equal(runs, 80);
    assert.ok(waits > 0, `${name}: the scenarios must actually create contention (0 waits seen)`);
  });
}

// ---- targeted behaviour -------------------------------------------------------------------------------------------------
test('four-way, simultaneous arrivals: compatible movements share a step, conflicting ones are batched; same class+wait -> id order', () => {
  const l = { ...fourWay(), vehicles: [car('A', 'N', 'S'), car('B', 'S', 'N'), car('C', 'E', 'W'), car('D', 'W', 'E')] };
  const r = simulate(l, []);
  const at = (step) => moves(r).filter((e) => e.step === step).map((e) => e.vehicle).sort();
  assert.deepEqual(at(3), ['A', 'B']); // all arrive at step 3; A wins by id, B is compatible
  assert.deepEqual(at(4), ['C', 'D']); // E/W have waited 1 step each and are compatible with each other
  assert.deepEqual(checkInvariants(l, r), []);
});

test('priority ties: equal class and wait fall back to vehicle id; a longer wait outranks a smaller id', () => {
  const l = { ...fourWay(), vehicles: [car('Z', 'N', 'S'), car('A', 'E', 'W', 2)] }; // Z arrives first and has waited 0; A arrives a step later
  const r = simulate(l, []);
  assert.equal(moves(r)[0].vehicle, 'Z');
  const tie = { ...fourWay(), vehicles: [car('Z', 'N', 'S'), car('A', 'E', 'W')] };
  assert.equal(moves(simulate(tie, []))[0].vehicle, 'A');
  // waitDuration: B waits a step behind a conflicting pair, then outranks C (smaller id) that arrived later
  const wait = { ...fourWay(), vehicles: [car('A', 'N', 'S'), car('Z', 'E', 'W'), car('C', 'E', 'W', 2)] };
  const r2 = simulate(wait, []);
  assert.deepEqual(moves(r2).map((e) => e.vehicle), ['A', 'Z', 'C']);
});

test('multiple merge: everyone heading to one exit crosses strictly one per step, never two into the same road in a step', () => {
  const l = { ...fourWay(), vehicles: ['N', 'E', 'W'].flatMap((o, i) => [car(`${o}1`, o, 'S'), car(`${o}2`, o, 'S', 2)]) };
  const r = simulate(l, []);
  const perStep = {}; for (const m of moves(r)) perStep[m.step] = (perStep[m.step] ?? 0) + 1;
  assert.ok(Object.values(perStep).every((n) => n === 1), JSON.stringify(perStep));
  assert.equal(r.outcome, 'completed');
  assert.deepEqual(checkInvariants(l, r), []);
});

test('T-junction: 6 declared movements, no movement uses the missing arm, T-specific conflicts are geometric', () => {
  const l = tJunction();
  assert.equal(l.intersections[0].movements.length, 6);
  assert.ok(l.intersections[0].movements.every((m) => !m.from.includes('sS') && !m.to.includes('sS')));
  const has = (a, b) => l.intersections[0].conflicts.some(([x, y]) => (x === `C:${a}` && y === `C:${b}`) || (x === `C:${b}` && y === `C:${a}`));
  assert.equal(has('W>E', 'E>W'), false); // opposing straights
  assert.equal(has('N>E', 'W>E'), true); // merge into E
  assert.equal(has('E>N', 'N>W'), false);
  const r = simulate({ ...l, vehicles: [car('A', 'W', 'E'), car('B', 'E', 'W'), car('C', 'N', 'E')] }, []);
  assert.equal(r.outcome, 'completed');
});

test('asymmetric junction: unequal durations/capacities still obey capacity and conflicts', () => {
  const l = { ...asymmetric(), vehicles: [car('A', 'N', 'S'), car('B', 'N', 'S', 2), car('C', 'N', 'S', 3), car('D', 'E', 'W'), car('E', 'S', 'N')] };
  const r = simulate(l, []);
  assert.deepEqual(checkInvariants(l, r), []);
  assert.ok(r.events.some((e) => e.type === 'wait' && e.reason.type === 'capacity'), 'the capacity-1 north road must throttle the stream');
});

test('one-way approaches: an inbound-only road can start trips but cannot be a destination; routes respect it', () => {
  const base = MATRIX['one-way approaches']();
  const ok = simulate({ ...base, vehicles: [car('A', 'E', 'W'), car('B', 'N', 'W')] }, []);
  assert.deepEqual(ok.vehicles.map((v) => v.state), ['ARRIVED', 'ARRIVED']);
  const noExit = simulate({ ...base, vehicles: [car('A', 'N', 'E')] }, []); // E has no outbound direction
  assert.equal(noExit.vehicles[0].failReason, 'no_route');
});

test('signal phase change while queueing: queued vehicles are released exactly when green starts, one per step, in FIFO order', () => {
  const l = { ...tJunction(), vehicles: [car('A', 'E', 'W'), car('B', 'E', 'W', 2), car('C', 'E', 'W', 3)] };
  const sig = [{ type: 'signal', target: 'C', params: { period: 4, first: 0 } }]; // N group green steps 1-4, E/W group (E,W) green 5-8
  const r = simulate(l, sig);
  assert.deepEqual(moves(r).map((e) => e.step), [5, 6, 7]);
  assert.deepEqual(moves(r).map((e) => e.vehicle), ['A', 'B', 'C']);
  const reds = r.events.filter((e) => e.type === 'wait' && e.reason.type === 'red');
  assert.ok(reds.length >= 2 && reds.every((e) => e.step < 5));
  assert.deepEqual(checkConsistency(l, sig, r), []);
});

test('signal invariants: exactly one group is green at every step; each group is green exactly half of every full cycle', () => {
  const ix = buildGraph(fourWay()).intersections.get('C');
  for (const period of RULES.signal.periods) for (const first of RULES.signal.firstValues) {
    const sg = { period, first }; let greenA = 0, greenB = 0;
    for (let step = 1; step <= 2 * period * 5; step++) {
      const a = signalGreen(ix, sg, 'sN', step), b = signalGreen(ix, sg, 'sE', step);
      assert.notEqual(a, b, `period ${period} first ${first} step ${step}: exactly one group green`);
      a ? greenA++ : greenB++;
      assert.equal(signalGreen(ix, sg, 'sS', step), a, 'N and S share a group');
      assert.equal(signalGreen(ix, sg, 'sW', step), b, 'E and W share a group');
    }
    assert.equal(greenA, greenB);
    assert.equal(signalGreen(ix, sg, 'sN', 1), first === 0, 'first selects the initially green group');
  }
});

test('blocked exit + downstream congestion: the queue backs up but no road is ever over capacity, vehicles are never lost, and it drains', () => {
  const base = chainWithBottleneck();
  const l = { ...base, vehicles: [...[1, 2, 3, 4].map((i) => car(`W${i}`, 'W', 'E', 1)), ...[1, 2, 3].map((i) => car(`N${i}`, 'N1', 'N2', 2))] };
  const r = simulate(l, []);
  assert.equal(r.outcome, 'completed');
  assert.deepEqual(checkInvariants(l, r), []);
  assert.deepEqual(checkConsistency(l, [], r), []);
  const capWaits = r.events.filter((e) => e.type === 'wait' && e.reason.type === 'capacity' && e.reason.edge.startsWith('mid'));
  assert.ok(capWaits.length >= 3, 'the capacity-1 middle road must hold vehicles back');
  assert.ok(r.vehicles.every((v) => v.state === 'ARRIVED'));
});

test('deadlock classification: a constructed one-way ring is a true deadlock; waiting for red is not; step limit is its own outcome', async () => {
  const { deadlockRing } = await import('./helpers.js');
  const ring = deadlockRing();
  const d = simulate(ring, []);
  assert.equal(d.outcome, 'deadlock');
  assert.deepEqual(checkConsistency(ring, [], d), []);
  const red = { ...tJunction(), vehicles: [car('A', 'E', 'W')] };
  const sig = [{ type: 'signal', target: 'C', params: { period: 4, first: 0 } }];
  const rr = simulate(red, sig); assert.equal(rr.outcome, 'completed'); assert.deepEqual(checkConsistency(red, sig, rr), []);
  const slow = { ...singleJunction(['N', 'S'], { durations: { N: 9, S: 9 } }), vehicles: [car('A', 'N', 'S')], maxSteps: 5 };
  const sl = simulate(slow, []); assert.equal(sl.outcome, 'step_limit'); assert.deepEqual(checkConsistency(slow, [], sl), []);
});

test('starvation: recorded once per vehicle only when a limit is set, never when it is not', () => {
  const heavy = { ...fourWay(), vehicles: [...[1, 2, 3, 4, 5, 6].map((i) => car(`B${i}`, 'N', 'S', 1, 'bus')), car('C1', 'E', 'W')] };
  const none = simulate(heavy, []);
  assert.equal(none.events.filter((e) => e.type === 'starvation').length, 0);
  const lim = simulate({ ...heavy, starvationLimit: 2 }, []);
  const s = lim.events.filter((e) => e.type === 'starvation');
  assert.ok(s.length >= 1 && new Set(s.map((e) => e.vehicle)).size === s.length, 'at most one event per vehicle');
});

test('mixed-junction geometry property: for every arm subset the conflict relation is symmetric, irreflexive and has opposing straights compatible', () => {
  const subsets = [['N', 'E', 'S', 'W'], ['N', 'E', 'W'], ['N', 'S', 'W'], ['N', 'E', 'S'], ['E', 'S', 'W'], ['N', 'S'], ['E', 'W']];
  for (const arms of subsets) {
    const segs = Object.fromEntries(arms.map((a) => [a, `s${a}`]));
    const j = junction('J', segs); const ids = new Set(j.movements.map((m) => m.id));
    assert.equal(j.movements.length, arms.length * (arms.length - 1));
    for (const [a, b] of j.conflicts) { assert.ok(ids.has(a) && ids.has(b)); assert.notEqual(a, b); }
    const set = new Set(j.conflicts.map(([a, b]) => `${a}|${b}`));
    if (arms.includes('N') && arms.includes('S')) assert.ok(![...set].some((k) => k === 'J:N>S|J:S>N' || k === 'J:S>N|J:N>S'));
  }
});
