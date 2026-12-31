import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { levelIssues, validateLevel, formatIssue } from '../src/core/validator.js';
import { simulate } from '../src/core/simulation.js';
import { lcg } from './helpers.js';

const dir = new URL('../data/levels/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const grid = () => load('level-005.json'); // Fair Share: grid with signals + priority + objectives with tiers
const cross = () => load('level-001.json');
const del = (o, k) => { delete o[k]; };

// [name, level source, mutation, path regex, message regex]
const NEGATIVE = [
  ['missing schemaVersion', grid, (l) => del(l, 'schemaVersion'), /^\/schemaVersion$/, /schemaVersion/],
  ['unsupported schemaVersion', grid, (l) => { l.schemaVersion = 2; }, /^\/schemaVersion$/, /Unsupported/],
  ['missing title', grid, (l) => del(l, 'title'), /^\/title$/, /non-empty string/],
  ['missing layout', grid, (l) => del(l, 'layout'), /^\/layout$/, /required/],
  ['missing referenceSolution', grid, (l) => del(l, 'referenceSolution'), /^\/referenceSolution$/, /required/],
  ['missing maxSteps', grid, (l) => del(l, 'maxSteps'), /^\/maxSteps$/, /maxSteps/],
  ['maxSteps 0', grid, (l) => { l.maxSteps = 0; }, /^\/maxSteps$/, /1-10000/],
  ['unknown top-level field', grid, (l) => { l.bogus = 1; }, /^\/bogus$/, /Unknown field/],
  ['unknown segment field', grid, (l) => { l.segments[0].colour = 'red'; }, /^\/segments\/0\/colour$/, /Unknown field/],
  ['unknown objective field', cross, (l) => { l.objectives.primary[0].extra = 1; }, /^\/objectives\/primary\/0\/extra$/, /Unknown field/],
  ['unknown vehicle type', grid, (l) => { l.vehicles[0].type = 'tank'; }, /^\/vehicles\/0\/type$/, /Unknown vehicle type/],
  ['unknown intervention type', grid, (l) => { l.interventions.available[0].type = 'teleport'; }, /available\/0\/type$/, /Unknown intervention type/],
  ['unknown objective type', grid, (l) => { l.objectives.primary[0].type = 'win_hard'; }, /primary\/0\/type$/, /Unknown objective type/],
  ['bad node kind', grid, (l) => { l.nodes[0].kind = 'roundabout'; }, /^\/nodes\/0\/kind$/, /terminal/],
  ['bad segment direction', grid, (l) => { l.segments[0].allowed = 'both-ways'; }, /^\/segments\/0\/allowed$/, /allowed/],
  ['zero capacity', grid, (l) => { l.segments[0].capacity = 0; }, /^\/segments\/0\/capacity$/, /1-50/],
  ['non-integer duration', grid, (l) => { l.segments[0].duration = 1.5; }, /^\/segments\/0\/duration$/, /integer/],
  ['zero duration', grid, (l) => { l.segments[0].duration = 0; }, /^\/segments\/0\/duration$/, /1-50/],
  ['layout out of bounds', cross, (l) => { l.layout.C = [5, -2]; }, /^\/layout\/C$/, /within 0\.\.1/],
  ['layout missing a node', cross, (l) => del(l.layout, 'C'), /^\/layout\/C$/, /missing/],
  ['layout unknown node', cross, (l) => { l.layout.ZZ = [0.5, 0.5]; }, /^\/layout\/ZZ$/, /unknown node/],
  ['vehicle origin not a terminal', cross, (l) => { l.vehicles[0].origin = 'C'; }, /^\/vehicles\/0\/origin$/, /terminal/],
  ['vehicle to itself', cross, (l) => { l.vehicles[0].destination = l.vehicles[0].origin; }, /^\/vehicles\/0$/, /own destination/],
  ['spawnStep 0', cross, (l) => { l.vehicles[0].spawnStep = 0; }, /^\/vehicles\/0\/spawnStep$/, />= 1/],
  ['priorityClass out of range', cross, (l) => { l.vehicles[0].priorityClass = 99; }, /^\/vehicles\/0\/priorityClass$/, /0-10/],
  ['duplicate node id', grid, (l) => { l.nodes[1].id = l.nodes[0].id; }, /^\/nodes\/1\/id$/, /Duplicate node/],
  ['duplicate segment id', grid, (l) => { l.segments[1].id = l.segments[0].id; }, /^\/segments\/1\/id$/, /Duplicate segment/],
  ['duplicate vehicle id', cross, (l) => { l.vehicles[1].id = l.vehicles[0].id; }, /^\/vehicles\/1\/id$/, /Duplicate vehicle/],
  ['duplicate movement id', cross, (l) => { l.intersections[0].movements[1].id = l.intersections[0].movements[0].id; }, /movements\/1\/id$/, /Duplicate movement/],
  ['segment to unknown node', grid, (l) => { l.segments[0].b = 'NOWHERE'; }, /^\/segments\/0\/b$/, /unknown node/],
  ['movement on unknown segment', cross, (l) => { l.intersections[0].movements[0].to = 'sNOPE'; }, /movements\/0\/to$/, /unknown segment/],
  ['movement on a segment not touching the junction', grid, (l) => { l.intersections[0].movements[0].to = 'CD'; }, /movements\/0\/to$/, /does not touch/],
  ['U-turn movement', cross, (l) => { l.intersections[0].movements[0].to = l.intersections[0].movements[0].from; }, /movements\/0$/, /U-turn/],
  ['conflict with unknown movement', cross, (l) => { l.intersections[0].conflicts[0][1] = 'C:Z>Q'; }, /conflicts\/0$/, /unknown movement/],
  ['conflict with itself', cross, (l) => { l.intersections[0].conflicts[0][1] = l.intersections[0].conflicts[0][0]; }, /conflicts\/0$/, /itself/],
  ['intersection node without data', grid, (l) => { l.intersections.pop(); }, /^\/nodes\/\d+$/, /no entry/],
  ['signalGroups with one group', grid, (l) => { l.intersections[0].signalGroups = [['tAN']]; }, /signalGroups$/, /exactly two/],
  ['signal approach in both groups', grid, (l) => { const g = l.intersections[0].signalGroups; g[1].push(g[0][0]); }, /signalGroups\/1\/\d+$/, /one group only/],
  ['signal group with a non-approach segment', grid, (l) => { l.intersections[0].signalGroups[0] = ['CD']; }, /signalGroups\/0\/0$/, /does not touch/],
  ['signal group with unknown segment', grid, (l) => { l.intersections[0].signalGroups[0] = ['sNOPE']; }, /signalGroups\/0\/0$/, /unknown segment/],
  ['empty signal group', grid, (l) => { l.intersections[0].signalGroups[1] = []; }, /signalGroups$/, /at least one/],
  ['intervention target does not exist', grid, (l) => { l.interventions.available[0].targets = ['NOPE']; }, /targets\/0$/, /Not a/],
  ['one_way on an already one-way road', load.bind(null, 'level-002.json'), (l) => { l.segments.find((s) => s.id === 'AC').allowed = 'a2b'; }, /targets\/\d+$/, /already one-way/],
  ['signal on a junction without signalGroups', grid, (l) => { del(l.intersections[0], 'signalGroups'); }, /targets\/\d+$/, /no signalGroups/],
  ['duplicate intervention type entry', grid, (l) => { l.interventions.available.push({ ...l.interventions.available[0] }); }, /available\/\d+\/type$/, /Duplicate intervention type/],
  ['duplicate intervention target', grid, (l) => { l.interventions.available[0].targets.push(l.interventions.available[0].targets[0]); }, /targets\/\d+$/, /Duplicate target/],
  ['negative budget', grid, (l) => { l.interventions.budget = -1; }, /^\/interventions\/budget$/, /0-10/],
  ['negative objective step', cross, (l) => { l.objectives.primary.push({ type: 'vehicle_arrives_by', vehicle: 'V1', step: -3 }); }, /step$/, />= 1/],
  ['objective step beyond maxSteps', cross, (l) => { l.objectives.primary.find((o) => o.vehicle === 'V1').step = l.maxSteps + 1; }, /step$/, /exceeds/i],
  ['negative objective value', grid, (l) => { l.objectives.secondary[0] = { type: 'max_total_delay', value: -1, tier: 2 }; }, /value$/, />= 0/],
  ['secondary objective without tier', grid, (l) => { del(l.objectives.secondary[0], 'tier'); }, /tier$/, /tier 2 or 3/],
  ['objective for an unknown vehicle', cross, (l) => { l.objectives.primary.find((o) => o.vehicle === 'V1').vehicle = 'GHOST'; }, /vehicle$/, /unknown vehicle/],
  ['duplicate vehicle objective', cross, (l) => { l.objectives.primary.push({ type: 'vehicle_arrives_by', vehicle: 'V1', step: 3 }); }, /primary\/\d+$/, /Duplicate\/contradictory/],
  ['interventions_at_most above budget', cross, (l) => { l.objectives.secondary[1].value = 9; }, /value$/, /budget/],
  ['missing tier-3 objective', cross, (l) => { l.objectives.secondary = l.objectives.secondary.filter((o) => o.tier !== 3); }, /secondary$/, /tier-3/],
  ['no primary objective', cross, (l) => { l.objectives.primary = []; }, /primary$/, /at least 1/],
  ['destination unreachable', cross, (l) => { l.intersections[0].movements = l.intersections[0].movements.filter((m) => !(m.from === 'sE' && m.to === 'sW')); l.intersections[0].conflicts = l.intersections[0].conflicts.filter(([a, b]) => a !== 'C:E>W' && b !== 'C:E>W'); }, /^\/vehicles\/\d+$/, /No legal route/],
];

for (const [name, src, mutate, pathRe, msgRe] of NEGATIVE) {
  test(`schema rejects: ${name}`, () => {
    const l = src(); mutate(l);
    const issues = levelIssues(l);
    assert.ok(issues.length > 0, 'a malformed level must produce at least one issue');
    const hit = issues.find((i) => pathRe.test(i.path) && msgRe.test(i.message));
    assert.ok(hit, `expected path ${pathRe} / message ${msgRe}; got:\n${issues.map(formatIssue).join('\n')}`);
    assert.equal(typeof hit.message, 'string');
    assert.ok(validateLevel(l).errors.length > 0 && validateLevel(l).search === null, 'validateLevel must stop before simulating malformed data');
  });
}

test('all shipped levels are issue-free and carry schemaVersion 1', () => {
  for (const f of files) { assert.deepEqual(levelIssues(load(f)).map(formatIssue), [], f); assert.equal(load(f).schemaVersion, 1); }
});

test('non-object input is reported, never thrown', () => {
  for (const bad of [null, undefined, [], 5, 'level', true, () => 1]) assert.doesNotThrow(() => levelIssues(bad));
  assert.equal(levelIssues(null)[0].path, '');
});

test('fuzz: 600 random mutations never crash the validator, and anything it accepts runs in the engine without throwing', () => {
  const rnd = lcg(424242); const pick = (a) => a[Math.floor(rnd() * a.length)];
  const junk = [null, undefined, -1, 0, 1.5, 7, 'x', '', true, [], {}, [1, 2], { a: 1 }, 'terminal', NaN];
  const walk = (o, path = []) => { const out = []; if (o && typeof o === 'object') for (const k of Object.keys(o)) { out.push([...path, k]); out.push(...walk(o[k], [...path, k])); } return out; };
  let accepted = 0, rejected = 0;
  for (let n = 0; n < 600; n++) {
    const l = load(pick(files));
    const paths = walk(l);
    for (let m = 0; m < 1 + Math.floor(rnd() * 3); m++) {
      const p = pick(paths); let o = l;
      for (let i = 0; i < p.length - 1; i++) { o = o && o[p[i]]; if (o === null || typeof o !== 'object') break; }
      if (o === null || typeof o !== 'object') continue;
      const last = p[p.length - 1];
      if (rnd() < 0.35) { if (Array.isArray(o)) o.splice(Number(last), 1); else delete o[last]; } else o[last] = pick(junk);
    }
    let v;
    assert.doesNotThrow(() => { v = validateLevel(l, { maxEvaluations: 300 }); }, `mutation ${n}`);
    if (v.issues.length === 0) { accepted++; assert.doesNotThrow(() => simulate(l, l.referenceSolution ?? []), `mutation ${n}: validator accepted a level the engine cannot run`); } else rejected++;
  }
  assert.ok(rejected > 300, `fuzz should mostly produce invalid levels (rejected ${rejected}, accepted ${accepted})`);
});
