import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { recordReplay, verifyReplay, REPLAY_FORMAT } from '../src/core/replay.js';
import { simulate, SIM_VERSION } from '../src/core/simulation.js';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const l1 = levels[0];
const good = () => JSON.parse(JSON.stringify(recordReplay(l1, l1.referenceSolution, simulate(l1, l1.referenceSolution))));

test('every shipped level: baseline and reference replays round-trip through JSON and verify', () => {
  for (const l of levels) for (const iv of [[], l.referenceSolution]) {
    const r = JSON.parse(JSON.stringify(recordReplay(l, iv, simulate(l, iv))));
    assert.deepEqual(verifyReplay(l, r), { ok: true }, `${l.id} ${iv.length ? 'reference' : 'baseline'}`);
  }
});

const CASES = [
  ['null', () => null, /not an object/],
  ['array', () => [], /not an object/],
  ['number', () => 7, /not an object/],
  ['empty object', () => ({}), /Unsupported replay format/],
  ['unsupported format', () => ({ ...good(), format: REPLAY_FORMAT + 1 }), /Unsupported replay format/],
  ['old simulation version (1.0.0)', () => ({ ...good(), simVersion: '1.0.0' }), /cannot be reinterpreted/],
  ['future simulation version', () => ({ ...good(), simVersion: '9.9.9' }), /cannot be reinterpreted/],
  ['missing level identity', () => { const r = good(); delete r.levelFingerprint; return r; }, /level identity/],
  ['different level', () => ({ ...good(), levelId: 'L999' }), /is for level/],
  ['level data changed', () => ({ ...good(), levelFingerprint: 'deadbeef' }), /Level data changed/],
  ['missing interventions', () => { const r = good(); delete r.interventions; return r; }, /interventions are missing/],
  ['interventions wrong type', () => ({ ...good(), interventions: 'nope' }), /interventions are missing/],
  ['missing events', () => { const r = good(); delete r.events; return r; }, /events are missing/],
  ['empty events', () => ({ ...good(), events: [] }), /missing or empty/],
  ['missing hash', () => { const r = good(); delete r.hash; return r; }, /hash is missing/],
  ['truncated events (file cut short)', () => { const r = good(); r.events = r.events.slice(0, Math.floor(r.events.length / 2)); return r; }, /modified or truncated/],
  ['truncated and re-hashed (still lacks end event)', () => { const r = good(); r.events = r.events.slice(0, -1); return r; }, /modified or truncated|end event/],
  ['edited event', () => { const r = good(); r.events[2] = { ...r.events[2], step: 99 }; return r; }, /modified or truncated/],
  ['illegal interventions', () => ({ ...good(), interventions: [{ type: 'teleport', target: 'C', params: {} }] }), /not legal|Re-simulation|modified/],
  ['garbage event entries', () => ({ ...good(), events: [null, 5, 'x'] }), /modified|end event|could not be verified/],
];
for (const [name, make, re] of CASES) test(`replay verify refuses: ${name} (returns ok:false, never throws)`, () => {
  let r; assert.doesNotThrow(() => { r = verifyReplay(l1, make()); });
  assert.equal(r.ok, false);
  assert.match(r.reason, re);
});

test('a replay that ends without an end event is refused even when its hash was recomputed', async () => {
  const { fnv1a } = await import('../src/core/simulation.js');
  const r = good(); r.events = r.events.slice(0, -1); r.hash = fnv1a(JSON.stringify(r.events));
  const v = verifyReplay(l1, r); assert.equal(v.ok, false); assert.match(v.reason, /end event/);
});

test('golden hashes: engine behaviour cannot change without a version bump (old replays can never be silently reinterpreted)', () => {
  const golden = JSON.parse(readFileSync(new URL('./golden/hashes.json', import.meta.url), 'utf8'));
  assert.equal(golden.simVersion, SIM_VERSION, `Ruleset version is ${SIM_VERSION} but tests/golden/hashes.json was generated for ${golden.simVersion}. After an intentional behaviour change: bump RULES.version, then run node tools/update-golden.mjs.`);
  for (const l of levels) {
    assert.equal(simulate(l, []).hash, golden.levels[l.id].baseline, `${l.id} baseline events changed WITHOUT a RULES.version bump - bump the version (and update docs/GAMEPLAY_RULES.md) or fix the regression`);
    assert.equal(simulate(l, l.referenceSolution).hash, golden.levels[l.id].reference, `${l.id} reference events changed WITHOUT a RULES.version bump`);
  }
});
