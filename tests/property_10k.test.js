// P0 deterministic property run: >= 10,000 seeded scenarios across all 7 supported junction topologies, random traffic (all vehicle types) and
// random LEGAL interventions. Every run must satisfy every invariant, be deterministic, and end in a defined outcome.
// Failing seeds are reproducible from (fixture, seed); add them to tests/regression_seeds.json and they are replayed forever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulate } from '../src/core/simulation.js';
import { checkInvariants, checkConsistency } from '../src/core/invariants.js';
import { candidateInterventions } from '../src/core/validator.js';
import { lcg } from './helpers.js';
import { grid2x2 } from '../tools/lib.mjs';
import { MATRIX, withTraffic, fourWay } from './fixtures.js';

const SEEDS_PER_FIXTURE = 1430, FIRST_SEED = 1000, EXTRA_SEEDS = 1000; // 7 x 1430 = 10,010 scenarios, plus 2 x 1000 that exercise deadlock and step-limit outcomes
// Extra topologies whose purpose is to reach the non-completing outcomes the ordinary junctions never produce.
const ring = () => { const g = grid2x2({ internalCapacity: 1, internalDuration: 1, terminalCapacity: 2 }), allowed = { AB: 'a2b', BD: 'a2b', CD: 'b2a', AC: 'b2a' };
  return { id: 'RING', ...g, segments: g.segments.map((s) => (allowed[s.id] ? { ...s, allowed: allowed[s.id] } : s)), interventions: { budget: 0, available: [] }, objectives: { primary: [{ type: 'all_arrive' }] }, maxSteps: 60, vehicles: [] }; };
const shortLimit = () => ({ ...fourWay(), id: 'SHORT', maxSteps: 5 });
const EXTRA = { 'gridlock ring (one-way, capacity 1)': [ring, { n: 14, spawnSpread: 2 }], 'tiny step limit (5 steps)': [shortLimit, { n: 12, spawnSpread: 3 }] };
const build = (fixture) => (EXTRA[fixture] ? EXTRA[fixture][0]() : MATRIX[fixture]());
export function scenario(fixture, seed) {
  const level = withTraffic(build(fixture), seed, EXTRA[fixture]?.[1] ?? {}), rnd = lcg(seed * 7 + 3), cands = candidateInterventions(level), used = new Set(), ivs = [];
  for (let i = 0, k = Math.floor(rnd() * 4); i < k && cands.length; i++) { const c = cands[Math.floor(rnd() * cands.length)], key = `${c.type}|${c.target}`; if (!used.has(key)) { used.add(key); ivs.push(c); } }
  return { level, ivs };
}
function check(fixture, seed) {
  const { level, ivs } = scenario(fixture, seed), tag = `REGRESSION-SEED ${JSON.stringify({ fixture, seed })}`;
  const r = simulate(level, ivs);
  assert.notEqual(r.outcome, 'invalid_interventions', `${tag}: candidates must be legal`);
  assert.deepEqual(checkInvariants(level, r), [], tag);
  assert.deepEqual(checkConsistency(level, ivs, r), [], tag);
  assert.equal(simulate(level, ivs).hash, r.hash, `${tag}: determinism`);
  assert.ok(['completed', 'deadlock', 'step_limit'].includes(r.outcome), `${tag}: outcome ${r.outcome}`);
  assert.ok(r.steps <= (level.maxSteps ?? 200), `${tag}: steps`);
  if (r.outcome === 'step_limit') assert.equal(r.steps, level.maxSteps, `${tag}: step_limit ends exactly at the limit`);
  return r;
}
let total = 0;
const byOutcome = {};
for (const fixture of Object.keys(MATRIX)) test(`property [${fixture}]: ${SEEDS_PER_FIXTURE} seeded scenarios keep every invariant`, () => {
  let waits = 0;
  for (let seed = FIRST_SEED; seed < FIRST_SEED + SEEDS_PER_FIXTURE; seed++) { const r = check(fixture, seed); total++; byOutcome[r.outcome] = (byOutcome[r.outcome] ?? 0) + 1; waits += r.events.filter((e) => e.type === 'wait').length; }
  assert.ok(waits > 0, `${fixture}: scenarios must create contention`);
});
for (const fixture of Object.keys(EXTRA)) test(`property [${fixture}]: ${EXTRA_SEEDS} seeded scenarios keep every invariant (reaches non-completing outcomes)`, () => {
  for (let seed = FIRST_SEED; seed < FIRST_SEED + EXTRA_SEEDS; seed++) { const r = check(fixture, seed); total++; byOutcome[r.outcome] = (byOutcome[r.outcome] ?? 0) + 1; }
});
test('property: at least 10,000 scenarios ran, and every outcome class (completed, deadlock, step_limit) was actually exercised', () => {
  assert.ok(total >= 10000, `ran ${total}`);
  for (const o of ['completed', 'deadlock', 'step_limit']) assert.ok(byOutcome[o] > 0, `outcome ${o} never occurred (${JSON.stringify(byOutcome)})`);
  console.log(`# property run: ${total} scenarios, outcomes ${JSON.stringify(byOutcome)}`);
});
test('regression seeds (tests/regression_seeds.json) are replayed and must pass', () => {
  const seeds = JSON.parse(readFileSync(new URL('./regression_seeds.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(seeds));
  for (const { fixture, seed } of seeds) { assert.ok(MATRIX[fixture], `unknown fixture ${fixture}`); check(fixture, seed); }
});
