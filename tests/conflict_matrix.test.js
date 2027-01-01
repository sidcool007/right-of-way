// P0 formal movement-pair conflict matrix. Ground truth is computed INDEPENDENTLY from coordinates (8 points on a circle, real
// segment intersection), then compared with (a) the engine's declared conflict table and (b) the engine's behaviour in a live run
// for EVERY ordered movement pair of EVERY supported arm subset. Priority (including ambulances) must never override collision prevention.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../src/core/simulation.js';
import { checkInvariants } from '../src/core/invariants.js';
import { singleJunction } from './fixtures.js';

export const LABELS = ['compatible', 'crossing_conflict', 'merge_conflict', 'same_lane', 'invalid'];
const ARMS = ['N', 'E', 'S', 'W'];
const DELTA = (15 * Math.PI) / 180;
const pt = (arm, kind) => { const a = ARMS.indexOf(arm) * (Math.PI / 2) + (kind === 'out' ? DELTA : -DELTA); return [Math.sin(a), -Math.cos(a)]; }; // clockwise from north; in-lane just before the arm axis, out-lane just after (right-hand traffic)
const orient = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
const properlyCross = (a, b, c, d) => orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0;
/** Ground-truth label of an ordered pair of movements (f1>t1, f2>t2). */
export function labelPair(m, n) {
  if (m.f === n.f && m.t === n.t) return 'invalid';                    // a movement paired with itself is not a conflict pair
  if (m.f === n.f) return 'same_lane';                                 // same incoming lane: FIFO serialises them (this is also the only way two movements can "diverge")
  if (m.t === n.t) return 'merge_conflict';                            // same exit lane
  return properlyCross(pt(m.f, 'in'), pt(m.t, 'out'), pt(n.f, 'in'), pt(n.t, 'out')) ? 'crossing_conflict' : 'compatible';
}
const subsets = [];
for (let mask = 1; mask < 16; mask++) { const arms = ARMS.filter((_, i) => mask & (1 << i)); if (arms.length >= 2) subsets.push(arms); }
const movementsOf = (arms) => arms.flatMap((f) => arms.filter((t) => t !== f).map((t) => ({ f, t, id: `C:${f}>${t}` })));
const car = (id, o, d, type = 'car') => ({ id, type, origin: o, destination: d, spawnStep: 1 });
const stepsOf = (r, vid) => r.events.filter((e) => e.type === 'move' && e.node === 'C' && e.vehicle === vid).map((e) => e.step);

test('matrix size: every supported arm subset is enumerated (11 subsets, 264 ordered movement pairs incl. self-pairs excluded)', () => {
  assert.equal(subsets.length, 11);
  const pairs = subsets.reduce((n, arms) => { const ms = movementsOf(arms); return n + ms.length * (ms.length - 1); }, 0);
  assert.equal(pairs, 264 + 0 * 1, 'ordered pairs of distinct movements across all subsets'); // 4-way 12*11, four 3-arm 6*5, six 2-arm 2*1
});
test('the labelled matrix for a 4-way junction matches the textbook counts (independent sanity check of the ground truth)', () => {
  const ms = movementsOf(ARMS), count = {}; for (const a of ms) for (const b of ms) { const l = labelPair(a, b); count[l] = (count[l] ?? 0) + 1; }
  assert.equal(count.invalid, 12); assert.equal(count.same_lane, 12 * 2); // each movement shares its approach with 2 others
  assert.equal(count.merge_conflict, 12 * 2);                              // each movement shares its exit with 2 others
  assert.equal(count.crossing_conflict % 2, 0, 'symmetric');
  for (const a of ms) for (const b of ms) assert.equal(labelPair(a, b), labelPair(b, a), `symmetry ${a.id} ${b.id}`);
  assert.equal(labelPair({ f: 'N', t: 'S' }, { f: 'S', t: 'N' }), 'compatible', 'opposing straights');
  assert.equal(labelPair({ f: 'N', t: 'S' }, { f: 'E', t: 'W' }), 'crossing_conflict', 'perpendicular straights');
  assert.equal(labelPair({ f: 'N', t: 'E' }, { f: 'S', t: 'W' }), 'compatible', 'opposing same-direction turns');
});

for (const arms of subsets) test(`arms [${arms.join('')}]: declared conflict table equals the geometric ground truth for every ordered pair`, () => {
  const ix = singleJunction(arms).intersections[0], declared = new Set(ix.conflicts.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const ms = movementsOf(arms); assert.deepEqual(ix.movements.map((m) => m.id).sort(), ms.map((m) => m.id).sort(), 'movement set');
  for (const a of ms) for (const b of ms) {
    const truth = labelPair(a, b), isDeclared = declared.has(`${a.id}|${b.id}`);
    assert.equal(isDeclared, truth === 'crossing_conflict' || truth === 'merge_conflict', `${a.id} vs ${b.id}: truth ${truth}, declared ${isDeclared}`);
  }
});

function runPair(arms, a, b, { emergency = false } = {}) {
  const level = { ...singleJunction(arms), vehicles: [car('A1', a.f, a.t, emergency ? 'emergency' : 'car'), car('B1', b.f, b.t)] };
  const r = simulate(level, []); assert.deepEqual(checkInvariants(level, r), [], `${a.id}/${b.id}`);
  return { r, sa: stepsOf(r, 'A1'), sb: stepsOf(r, 'B1') };
}
for (const arms of subsets) test(`arms [${arms.join('')}]: live behaviour of every ordered pair matches its label (two vehicles arriving together), with and without an ambulance`, () => {
  const ms = movementsOf(arms); let checked = 0;
  for (const a of ms) for (const b of ms) {
    const label = labelPair(a, b); if (label === 'invalid') continue;
    for (const emergency of [false, true]) {
      const { r, sa, sb } = runPair(arms, a, b, { emergency });
      assert.equal(r.outcome, 'completed', `${a.id}+${b.id}${emergency ? ' (ambulance)' : ''} completes`);
      assert.equal(sa.length, 1); assert.equal(sb.length, 1);
      const sameStep = sa[0] === sb[0];
      if (label !== 'compatible') assert.equal(sameStep, false, `${label} ${a.id} vs ${b.id}${emergency ? ' with an ambulance' : ''}: must never be simultaneous (priority never overrides collision prevention)`);
      if (emergency && label !== 'compatible') assert.ok(sa[0] < sb[0], `the ambulance goes first in a ${label}: ${a.id} vs ${b.id}`);
      checked++;
    }
  }
  assert.ok(checked > 0);
});
test('compatible pairs from different approaches really do cross in the SAME step (the engine is not needlessly serialising)', () => {
  let shared = 0, total = 0;
  const ms = movementsOf(ARMS);
  for (const a of ms) for (const b of ms) if (labelPair(a, b) === 'compatible') { total++; const { sa, sb } = runPair(ARMS, a, b); if (sa[0] === sb[0]) shared++; }
  assert.ok(total > 0); assert.equal(shared, total, `all ${total} compatible pairs cross together`);
});
test('same-lane pairs are serialised by FIFO: two vehicles from one approach never leave in the same step', () => {
  for (const arms of subsets) for (const a of movementsOf(arms)) for (const b of movementsOf(arms)) if (labelPair(a, b) === 'same_lane') { const { sa, sb } = runPair(arms, a, b); assert.notEqual(sa[0], sb[0], `${a.id} / ${b.id}`); }
});
