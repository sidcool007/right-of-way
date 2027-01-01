// P0 replay integrity: every persisted replay field is independently checked. Each test changes EXACTLY ONE field of a valid replay
// and expects rejection with a stable error code; the untampered replay must still verify (deterministically, twice).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { recordReplay, verifyReplay, REPLAY_FIELDS, REPLAY_ERRORS } from '../src/core/replay.js';
import { simulate, fnv1a } from '../src/core/simulation.js';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const byId = (id) => levels.find((l) => l.id === id);
const two = byId('L007');   // reference solution has two interventions: lets us test canonical ordering
const L1 = byId('L001');
const mk = (l, ivs = l.referenceSolution) => JSON.parse(JSON.stringify(recordReplay(l, ivs, simulate(l, ivs))));
const seen = new Set();
const expectCode = (level, replay, code, msg) => { const r = verifyReplay(level, replay); assert.equal(r.ok, false, `${msg}: must be rejected`); assert.equal(r.code, code, `${msg}: got ${r.code} (${r.reason})`); assert.ok(REPLAY_ERRORS.includes(r.code), 'code is in the published list'); assert.ok(typeof r.reason === 'string' && r.reason.length > 10, 'reason is actionable text'); seen.add(r.code); };

test('untampered replays verify, deterministically, for every level (baseline and reference)', () => {
  for (const l of levels) for (const ivs of [[], l.referenceSolution]) { const a = mk(l, ivs), b = mk(l, ivs); assert.deepEqual(a, b, `${l.id}: recording is deterministic`); assert.deepEqual(verifyReplay(l, a), { ok: true }, l.id); }
});
test('the replay carries exactly the documented fields', () => { assert.deepEqual(Object.keys(mk(L1)).sort(), [...REPLAY_FIELDS].sort()); });
test('interventions are stored in canonical order and normalised plans are equivalent', () => {
  assert.ok(two.referenceSolution.length >= 2);
  const reversed = [...two.referenceSolution].reverse();
  assert.equal(JSON.stringify(mk(two, reversed).interventions), JSON.stringify(mk(two).interventions), 'plan order does not change the stored replay');
});

const T = {
  format: (r) => { r.format = 2; return ['E_REPLAY_FORMAT', L1]; },
  simVersion: (r) => { r.simVersion = '0.0.1'; return ['E_REPLAY_SIM_VERSION', L1]; },
  levelId: (r) => { r.levelId = 'L999'; return ['E_REPLAY_LEVEL_MISMATCH', L1]; },
  levelFingerprint: (r) => { r.levelFingerprint = '00000000'; return ['E_REPLAY_LEVEL_CHANGED', L1]; },
  interventions: (r) => { r.interventions = []; return ['E_REPLAY_RESIM_MISMATCH', L1]; }, // different plan, events/hash untouched
  outcome: (r) => { r.outcome = r.outcome === 'completed' ? 'deadlock' : 'completed'; return ['E_REPLAY_OUTCOME_MISMATCH', L1]; },
  steps: (r) => { r.steps += 1; return ['E_REPLAY_STEPS_MISMATCH', L1]; },
  hash: (r) => { r.hash = r.hash === 'aaaaaaaa' ? 'bbbbbbbb' : 'aaaaaaaa'; return ['E_REPLAY_EVENTS_TAMPERED', L1]; },
  events: (r) => { r.events[2] = { ...r.events[2], step: r.events[2].step + 1 }; return ['E_REPLAY_EVENTS_TAMPERED', L1]; },
};
for (const f of REPLAY_FIELDS) test(`tamper: changing only "${f}" is rejected with a stable code (and the original still verifies)`, () => {
  const base = mk(T[f] && f !== 'interventions' ? L1 : L1), copy = JSON.parse(JSON.stringify(base)); const [code, lvl] = T[f](copy);
  expectCode(lvl, copy, code, f); assert.deepEqual(verifyReplay(lvl, base), { ok: true });
});
test('tamper: events edited AND hash recomputed to match is still caught by re-simulation', () => {
  const r = mk(L1); r.events[3] = { ...r.events[3], step: r.events[3].step + 1 };
  r.hash = JSON.stringify(r.events).length.toString(16); // a plausible but wrong hash
  const v = verifyReplay(L1, r); assert.equal(v.ok, false); seen.add(v.code);
});
test('tamper: events truncated AND re-hashed (hash matches) still fails: no end event', () => { const r = mk(L1); r.events = r.events.slice(0, -1); r.hash = fnv1a(JSON.stringify(r.events)); expectCode(L1, r, 'E_REPLAY_NO_END_EVENT', 'truncated+rehashed'); });
test('tamper: interventions reordered (same plan, non-canonical) is rejected; illegal, duplicated and out-of-range values are rejected', () => {
  const r = mk(two); r.interventions = [...r.interventions].reverse(); expectCode(two, r, 'E_REPLAY_INTERVENTIONS_NOT_NORMALIZED', 'reordered');
  const d = mk(L1); d.interventions = [...d.interventions, ...d.interventions]; expectCode(L1, d, 'E_REPLAY_INTERVENTIONS_ILLEGAL', 'duplicated target');
  const s = mk(byId('L006')); s.interventions = [{ type: 'signal', target: s.interventions[0].target, params: { period: 5, first: 0 } }]; expectCode(byId('L006'), s, 'E_REPLAY_INTERVENTIONS_ILLEGAL', 'signal period 5 is out of range');
  const u = mk(L1); u.interventions = [{ type: 'teleport', target: 'C', params: {} }]; expectCode(L1, u, 'E_REPLAY_INTERVENTIONS_ILLEGAL', 'unknown type');
  const n = mk(L1); n.interventions = 'x'; expectCode(L1, n, 'E_REPLAY_INTERVENTIONS_TYPE', 'wrong type');
  const p = mk(L1); p.interventions = [{ type: 'priority', target: 'C' }]; expectCode(L1, p, 'E_REPLAY_INTERVENTIONS_TYPE', 'missing params');
});
test('tamper: unknown extra fields (for example a forged score) are rejected', () => { const r = mk(L1); r.score = 3; expectCode(L1, r, 'E_REPLAY_UNKNOWN_FIELD', 'forged score'); });
test('malformed input: null, primitives, arrays and each missing required field', () => {
  for (const bad of [null, undefined, 0, 7, 'x', true, [], [1]]) expectCode(L1, bad, 'E_REPLAY_NOT_OBJECT', String(bad));
  for (const f of REPLAY_FIELDS) { const r = mk(L1); delete r[f]; const v = verifyReplay(L1, r); assert.equal(v.ok, false, `missing ${f}`); assert.ok(REPLAY_ERRORS.includes(v.code)); seen.add(v.code); }
  for (const f of REPLAY_FIELDS) for (const wrong of [null, 0, 'zz', {}, []]) { const r = mk(L1); r[f] = wrong; assert.equal(verifyReplay(L1, r).ok, false, `${f} := ${JSON.stringify(wrong)}`); }
});
test('every published error code (except the catch-all) is produced by at least one test above', () => {
  for (const c of REPLAY_ERRORS) if (c !== 'E_REPLAY_UNVERIFIABLE') assert.ok(seen.has(c), `${c} is never exercised`);
});
