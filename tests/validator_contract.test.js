// P0 schema/validator contract: malformed data returns STRUCTURED errors (levelId, JSON path, stable code, explanation, expected) and never crashes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levelIssues, findSolutions, candidateInterventions, validateLevel } from '../src/core/validator.js';
import { ISSUE_CODES } from '../src/core/schema.js';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/levels/level-${String(n).padStart(3, '0')}.json`, import.meta.url), 'utf8'));
const clone = (x) => JSON.parse(JSON.stringify(x));
const grid = () => clone(load(5));   // signals + priority + tiers
const cross = () => clone(load(1));
const issues = (l) => levelIssues(l);

// [name, base, mutate, expected code, path regex]
const CASES = [
  ['root is null', () => null, null, 'wrong_type', /^$|^\/$/],
  ['root is an array', () => [], null, 'wrong_type', /^$/],
  ['root is a number', () => 5, null, 'wrong_type', /^$/],
  ['nodes is not an array', grid, (l) => { l.nodes = {}; }, 'wrong_type', /^\/nodes$/],
  ['nodes entry is null', grid, (l) => { l.nodes[0] = null; }, 'wrong_type', /^\/nodes\/0$/],
  ['segments entry is a string', grid, (l) => { l.segments[1] = 'x'; }, 'wrong_type', /^\/segments\/1$/],
  ['intersections is not an array', grid, (l) => { l.intersections = 'x'; }, 'wrong_type', /^\/intersections$/],
  ['movements is not an array', grid, (l) => { l.intersections[0].movements = null; }, 'wrong_type', /movements$/],
  ['vehicles is not an array', grid, (l) => { l.vehicles = null; }, 'wrong_type', /^\/vehicles$/],
  ['vehicle list is empty', grid, (l) => { l.vehicles = []; }, 'too_few_items', /^\/vehicles$/],
  ['layout is an array', grid, (l) => { l.layout = []; }, 'wrong_type', /^\/layout$/],
  ['interventions is not an object', grid, (l) => { l.interventions = []; }, 'wrong_type', /^\/interventions$/],
  ['objectives.primary is not an array', grid, (l) => { l.objectives.primary = {}; }, 'wrong_type', /primary$/],
  ['referenceSolution entry malformed', grid, (l) => { l.referenceSolution = [7]; }, 'wrong_type', /referenceSolution\/0$/],
  ['missing vehicles', grid, (l) => { delete l.vehicles; }, 'missing_required', /^\/vehicles$/],
  ['empty node id', grid, (l) => { l.nodes[0].id = ''; }, 'bad_id', /nodes\/0\/id$/],
  ['duplicate node id', grid, (l) => { l.nodes[1].id = l.nodes[0].id; }, 'duplicate_id', /nodes\/1\/id$/],
  ['duplicate segment (road) id', grid, (l) => { l.segments[1].id = l.segments[0].id; }, 'duplicate_id', /segments\/1\/id$/],
  ['duplicate vehicle id', grid, (l) => { l.vehicles[1].id = l.vehicles[0].id; }, 'duplicate_id', /vehicles\/1\/id$/],
  ['duplicate junction id', grid, (l) => { l.intersections[1].id = l.intersections[0].id; }, 'duplicate_id', /intersections\/1\/id$/],
  ['duplicate movement id', grid, (l) => { l.intersections[0].movements[1].id = l.intersections[0].movements[0].id; }, 'duplicate_id', /movements\/1\/id$/],
  ['coordinate is NaN', grid, (l) => { l.layout[l.nodes[0].id] = [NaN, 0.5]; }, 'layout_mismatch', /^\/layout\//],
  ['coordinate is Infinity', grid, (l) => { l.layout[l.nodes[0].id] = [Infinity, 0.5]; }, 'layout_mismatch', /^\/layout\//],
  ['coordinate below board bounds', grid, (l) => { l.layout[l.nodes[0].id] = [-0.1, 0.5]; }, 'layout_mismatch', /^\/layout\//],
  ['coordinate above board bounds', grid, (l) => { l.layout[l.nodes[0].id] = [0.5, 1.2]; }, 'layout_mismatch', /^\/layout\//],
  ['coordinate is a string', grid, (l) => { l.layout[l.nodes[0].id] = ['a', 'b']; }, 'layout_mismatch', /^\/layout\//],
  ['node missing from layout', grid, (l) => { delete l.layout[l.nodes[0].id]; }, 'layout_mismatch', /^\/layout\//],
  ['unknown vehicle type', grid, (l) => { l.vehicles[0].type = 'tank'; }, 'not_in_enum', /vehicles\/0\/type$/],
  ['unknown node kind', grid, (l) => { l.nodes[0].kind = 'roundabout'; }, 'not_in_enum', /nodes\/0\/kind$/],
  ['unknown segment direction', grid, (l) => { l.segments[0].allowed = 'sideways'; }, 'not_in_enum', /allowed$/],
  ['unknown objective type', grid, (l) => { l.objectives.primary[0].type = 'win_hard'; }, 'not_in_enum', /type$/],
  ['unknown intervention type', grid, (l) => { l.interventions.available[0].type = 'teleport'; }, 'not_in_enum', /type$/],
  ['vehicle origin does not exist', grid, (l) => { l.vehicles[0].origin = 'NOPE'; }, 'invalid_reference', /origin$/],
  ['vehicle destination is not a terminal', grid, (l) => { l.vehicles[0].destination = 'A'; }, 'invalid_reference', /destination$/],
  ['segment references unknown node', grid, (l) => { l.segments[0].a = 'NOPE'; }, 'unknown_reference', /segments\/0\/a$/],
  ['movement references unknown segment', grid, (l) => { l.intersections[0].movements[0].from = 'NOPE'; }, 'unknown_reference', /movements\/0\/from$/],
  ['budget is negative', grid, (l) => { l.interventions.budget = -1; }, 'out_of_range', /budget$/],
  ['budget is fractional', grid, (l) => { l.interventions.budget = 1.5; }, 'out_of_range', /budget$/],
  ['budget is NaN', grid, (l) => { l.interventions.budget = NaN; }, 'out_of_range', /budget$/],
  ['budget is Infinity', grid, (l) => { l.interventions.budget = Infinity; }, 'out_of_range', /budget$/],
  ['budget is a string', grid, (l) => { l.interventions.budget = '2'; }, 'out_of_range', /budget$/],
  ['intervention target does not exist', grid, (l) => { l.interventions.available[0].targets = ['NOPE']; }, 'unknown_reference', /targets\/0$/],
  ['intervention target of the wrong kind (road given for a junction rule)', grid, (l) => { const a = l.interventions.available.find((x) => x.type === 'priority'); a.targets = [l.segments[0].id]; }, 'invalid_reference', /targets\/0$/],
  ['objective parameter has the wrong type', grid, (l) => { l.objectives.primary.push({ type: 'completes_by', step: '9' }); }, 'out_of_range', /step$/],
  ['objective parameter out of range', grid, (l) => { l.objectives.primary.push({ type: 'completes_by', step: 0 }); }, 'out_of_range', /step$/],
  ['objective references unknown vehicle', grid, (l) => { l.objectives.primary.push({ type: 'vehicle_arrives_by', vehicle: 'NOPE', step: 5 }); }, 'unknown_reference', /vehicle$/],
  ['third signal group', grid, (l) => { const ix = l.intersections.find((i) => i.signalGroups); ix.signalGroups.push([]); }, 'bad_signal_groups', /signalGroups$/],
  ['only one signal group', grid, (l) => { const ix = l.intersections.find((i) => i.signalGroups); ix.signalGroups = [ix.signalGroups[0]]; }, 'bad_signal_groups', /signalGroups$/],
  ['empty signal group', grid, (l) => { const ix = l.intersections.find((i) => i.signalGroups); ix.signalGroups[1] = []; }, 'bad_signal_groups', /signalGroups/],
  ['signal group lists an unknown approach', grid, (l) => { const ix = l.intersections.find((i) => i.signalGroups); ix.signalGroups[0][0] = 'NOPE'; }, 'bad_signal_groups', /signalGroups\/0\/0$/],
  ['signal approach appears in both groups (overlap)', grid, (l) => { const ix = l.intersections.find((i) => i.signalGroups); ix.signalGroups[1].push(ix.signalGroups[0][0]); }, 'bad_signal_groups', /signalGroups/],
  ['signal approach duplicated inside a group', grid, (l) => { const ix = l.intersections.find((i) => i.signalGroups); ix.signalGroups[0].push(ix.signalGroups[0][0]); }, 'bad_signal_groups', /signalGroups/],
  ['signal groups miss a required approach', grid, (l) => { const ix = l.intersections.find((i) => i.signalGroups); const g = ix.signalGroups.find((x) => x.length > 1) ?? ix.signalGroups[0]; g.pop(); if (g.length === 0) g.push('NOPE'); }, 'bad_signal_groups', /signalGroups/],
  ['signal group references a road that does not touch the junction', grid, (l) => { const ix = l.intersections.find((i) => i.signalGroups); const far = l.segments.find((s) => s.a !== ix.id && s.b !== ix.id); ix.signalGroups[0][0] = far.id; }, 'invalid_reference', /signalGroups\/0\/0$/],
  ['destination unreachable (one-way-blocking segment)', cross, (l) => { for (const s of l.segments) s.allowed = 'a2b'; }, 'unreachable', /vehicles\/\d+$/],
];
for (const [name, base, mut, code, pathRe] of CASES) test(`malformed: ${name} -> structured error ${code}, no crash`, () => {
  const l = base(); if (mut) mut(l);
  let out; assert.doesNotThrow(() => { out = issues(l); });
  assert.ok(out.length > 0, 'must be rejected');
  const hit = out.find((i) => i.code === code && pathRe.test(i.path));
  assert.ok(hit, `expected ${code} at ${pathRe}; got ${out.slice(0, 4).map((i) => `${i.code}@${i.path}`).join(', ')}`);
  for (const i of out) {
    assert.equal(typeof i.levelId, 'string', 'levelId'); assert.ok(i.levelId.length > 0);
    assert.ok(i.path === '' || i.path.startsWith('/'), `JSON path looks like /a/0/b: "${i.path}"`);
    assert.ok(ISSUE_CODES.includes(i.code), `stable code: ${i.code}`);
    assert.ok(typeof i.message === 'string' && i.message.length > 8, 'explanation');
    assert.ok(typeof i.expected === 'string' && i.expected.length > 3, 'expected type/range');
  }
  assert.doesNotThrow(() => validateLevel(l), 'full validation never throws on malformed data');
});
test('the level id is reported on every error when known', () => { const l = grid(); l.vehicles = []; assert.ok(issues(l).every((i) => i.levelId === l.id)); });
test('all shipped levels produce no issues', () => { for (let n = 1; n <= 16; n++) assert.deepEqual(issues(load(n)), [], `level ${n}`); });

// ---- complete, honest search verdicts ----
test('SOLVED / UNSOLVABLE / INCOMPLETE are distinguished exactly, and INCOMPLETE is never reported as UNSOLVABLE', () => {
  const solved = findSolutions(cross()); assert.equal(solved.verdict, 'SOLVED'); assert.equal(solved.status, 'complete');
  const impossible = cross(); impossible.objectives.primary.push({ type: 'vehicle_arrives_by', vehicle: impossible.vehicles[0].id, step: 1 });
  const none = findSolutions(impossible); assert.equal(none.verdict, 'UNSOLVABLE'); assert.equal(none.status, 'complete'); assert.equal(none.solutions.length, 0); assert.equal(none.evaluated, none.totalSets, 'proof = every legal set evaluated');
  const big = load(16), part = findSolutions(big, { maxEvaluations: 3 });
  assert.equal(part.status, 'budget_exhausted'); assert.notEqual(part.verdict, 'UNSOLVABLE'); assert.ok(['INCOMPLETE', 'SOLVED'].includes(part.verdict));
  const timed = findSolutions(impossible.vehicles.length ? Object.assign(clone(big), { objectives: { ...big.objectives, primary: [...big.objectives.primary, { type: 'vehicle_arrives_by', vehicle: big.vehicles[0].id, step: 1 }] } }) : big, { maxMillis: 0 });
  assert.equal(timed.verdict, 'INCOMPLETE', 'a time-limited search with no hit is INCOMPLETE, not UNSOLVABLE');
  for (const r of [solved, none, part]) for (const k of ['evaluated', 'totalSets', 'candidates', 'elapsedMs']) assert.ok(Number.isFinite(r[k]), `${k} is recorded`);
});
test('period-4 fixture: with the mastery goal required, the ONLY winning plan is a 4-step signal phase; the search finds it, and a 1-3 range would call the level unsolvable', () => {
  const base = load(6), shipped = findSolutions(base);
  assert.deepEqual(shipped.solutions.map((s) => [s.stars, s.interventions[0].params.period]).sort(), [[2, 3], [3, 4]], 'shipped Long Green: period 3 earns 2 stars, period 4 earns 3');
  const l = clone(base); l.id = 'L006-period4-only'; l.objectives.primary.push(...l.objectives.secondary.filter((o) => o.tier === 3).map(({ tier, ...o }) => o));
  assert.deepEqual(issues(l), [], 'fixture is a valid level');
  const all = findSolutions(l);
  assert.equal(all.verdict, 'SOLVED'); assert.equal(all.solutions.length, 1);
  assert.ok(all.solutions.every((s) => s.interventions.some((i) => i.type === 'signal' && i.params.period === 4)), 'the only solution uses period 4');
  const legacy = candidateInterventions(l).filter((i) => !(i.type === 'signal' && i.params.period > 3));
  let found = 0; for (const c of [[], ...legacy.map((i) => [i])]) { const r = simulate(l, c); if (r.outcome !== 'invalid_interventions' && evaluateObjectives(l, r).valid) found++; }
  assert.equal(found, 0, 'restricting to periods 1-3 finds nothing: the defect the canonical enumeration removes');
});
test('one canonical definition: the engine, validator and enumerator accept and reject the same periods', () => {
  const l = load(6), ix = l.intersections.find((i) => i.signalGroups)?.id, sig = l.interventions.available.find((a) => a.type === 'signal');
  const t = sig.targets[0];
  for (const period of [0, 1, 2, 3, 4, 5, -1, 1.5]) for (const first of [0, 1, 2]) {
    const ok = candidateInterventions(l).some((i) => i.type === 'signal' && i.target === t && i.params.period === period && i.params.first === first);
    const engine = simulate(l, [{ type: 'signal', target: t, params: { period, first } }]).outcome !== 'invalid_interventions';
    assert.equal(engine, ok, `period ${period} first ${first}: engine and enumeration agree`);
  }
  assert.ok(ix);
});

test('search limits are deterministic and the boundary is exact: below, at, and one short of exhaustive completion', () => {
  const full = findSolutions(cross()); // 5 legal sets
  assert.equal(full.limitReached, null); assert.equal(full.status, 'complete');
  // unsolvable variant: nothing can win, so verdict depends entirely on whether the search finished
  const imp = cross(); imp.objectives.primary = [{ type: 'completes_by', step: 1 }]; imp.objectives.secondary = [];
  const total = findSolutions(imp).totalSets;
  const at = findSolutions(imp, { maxEvaluations: total });
  assert.equal(at.status, 'complete'); assert.equal(at.verdict, 'UNSOLVABLE'); assert.equal(at.evaluated, total); assert.equal(at.limitReached, null, 'limit equal to the space finishes');
  const oneShort = findSolutions(imp, { maxEvaluations: total - 1 });
  assert.equal(oneShort.status, 'budget_exhausted'); assert.equal(oneShort.verdict, 'INCOMPLETE', 'interrupted one set before completion is NOT a proof of impossibility');
  assert.equal(oneShort.limitReached, 'evaluations'); assert.equal(oneShort.evaluated, total - 1);
  const above = findSolutions(imp, { maxEvaluations: total + 100 });
  assert.equal(above.verdict, 'UNSOLVABLE'); assert.equal(above.limitReached, null);
  // the same input and configuration always give the same status and result
  const strip = (r) => JSON.stringify({ ...r, elapsedMs: 0 });
  assert.equal(strip(findSolutions(imp, { maxEvaluations: total - 1 })), strip(oneShort));
  assert.equal(strip(findSolutions(grid(), { maxEvaluations: 7 })), strip(findSolutions(grid(), { maxEvaluations: 7 })));
  // a winning set found before the limit still reports SOLVED, and says it stopped early
  const early = findSolutions(grid(), { maxEvaluations: 6 }); assert.ok(['SOLVED', 'INCOMPLETE'].includes(early.verdict));
  if (early.verdict === 'SOLVED') assert.equal(early.limitReached, 'evaluations');
  // time limit is reported as a different limit
  const big = load(16); const t = findSolutions(big, { maxMillis: 0 }); assert.equal(t.limitReached, 'time'); assert.notEqual(t.verdict, 'UNSOLVABLE');
  // configuration is exported and frozen
  return import('../src/core/validator.js').then((m) => { assert.ok(Object.isFrozen(m.SEARCH_LIMITS)); assert.equal(m.SEARCH_LIMITS.maxEvaluations, m.DEFAULT_SEARCH_BUDGET); });
});
