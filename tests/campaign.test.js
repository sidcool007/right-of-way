// Representative 12-level campaign (execution brief section 8): 4 chapters x 3 levels, each level introduces at most one mechanic and uses only
// mechanics taught by itself or its prerequisites; every level passes the exhaustive validator, has a minimal reference and (where possible) a
// materially different alternate; docs/CAMPAIGN.md is generated from the same measurements and must be current.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levels, usesOf, measure, buildCampaignDoc } from '../tools/gen-campaign-doc.mjs';

const camp = levels.filter((l) => l.campaign.position !== null).sort((a, b) => a.campaign.position - b.campaign.position);
const byId = new Map(levels.map((l) => [l.id, l]));
const CH = ['C1', 'C2', 'C3', 'C4'];

test('exactly 12 campaign levels at positions 1..12, four chapters of three consecutive levels, names consistent', () => {
  assert.equal(camp.length, 12); assert.deepEqual(camp.map((l) => l.campaign.position), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  camp.forEach((l, i) => { assert.equal(l.campaign.chapterId, CH[Math.floor(i / 3)], `${l.id} is in chapter ${CH[Math.floor(i / 3)]}`); assert.equal(l.chapter, l.campaign.chapterId); });
  const names = Object.fromEntries(CH.map((c) => [c, new Set(camp.filter((l) => l.campaign.chapterId === c).map((l) => l.campaign.chapterName))]));
  for (const c of CH) assert.equal(names[c].size, 1, `one name for ${c}`);
  assert.deepEqual(CH.map((c) => [...names[c]][0]), ['Foundations', 'Network thinking', 'Control mastery', 'Traffic crisis']);
});
test('exactly the four other levels are held back (chapter X, position null) and nothing else', () => {
  assert.deepEqual(levels.filter((l) => l.campaign.position === null).map((l) => l.id).sort(), ['L003', 'L007', 'L008', 'L009']);
  for (const l of levels.filter((x) => x.campaign.position === null)) assert.equal(l.campaign.chapterId, 'X');
});
test('each level introduces at most one new mechanic', () => { for (const l of levels) assert.ok(l.campaign.introduces.length <= 1, l.id); });
test('prerequisites exist, are campaign levels with a LOWER position, and form no cycle', () => {
  for (const l of camp) for (const p of l.campaign.prerequisites) { const q = byId.get(p); assert.ok(q, `${l.id} prerequisite ${p} exists`); assert.ok(q.campaign.position !== null && q.campaign.position < l.campaign.position, `${l.id} <- ${p} must come earlier`); }
});
const closure = (l, seen = new Set()) => { for (const p of l.campaign.prerequisites) if (!seen.has(p)) { seen.add(p); closure(byId.get(p), seen); } return seen; };
test('every mechanic a level relies on was introduced by itself or by a prerequisite (taught before use)', () => {
  for (const l of camp) {
    const taught = new Set(l.campaign.introduces); for (const p of closure(l)) for (const m of byId.get(p).campaign.introduces) taught.add(m);
    for (const m of usesOf(l)) assert.ok(taught.has(m), `${l.id} uses "${m}" but neither it nor its prerequisites introduce it (taught: ${[...taught].join(', ')})`);
  }
});
test('no campaign level is played before the level that introduces a mechanic it uses (campaign order respects teaching order)', () => {
  const first = new Map(); for (const l of camp) for (const m of l.campaign.introduces) first.set(m, l.campaign.position);
  for (const l of camp) for (const m of usesOf(l)) assert.ok(first.has(m) && first.get(m) <= l.campaign.position, `${l.id} (position ${l.campaign.position}) uses ${m} introduced at ${first.get(m)}`);
});
test('every mechanic in the vocabulary that the campaign uses is introduced exactly once', () => {
  const intro = camp.flatMap((l) => l.campaign.introduces), seen = new Set(intro); assert.equal(intro.length, seen.size, 'no mechanic is introduced twice');
  for (const l of camp) for (const m of usesOf(l)) assert.ok(seen.has(m), `${m} is used but never introduced`);
});
for (const l of camp) test(`${l.id} ${l.title}: premise <= 45 words, one-sentence objective, controls and budget stated, passes the exhaustive validator with a minimal reference and a materially different alternate`, () => {
  assert.ok(l.scenario.split(/\s+/).length <= 45); assert.ok(l.campaign.objective.length > 20 && !/[.!?]\s+[A-Z]/.test(l.campaign.objective)); assert.ok(l.campaign.commonFailure.length > 20);
  assert.ok(l.interventions.available.length >= 1 && l.interventions.budget >= 1);
  const m = measure(l);
  assert.deepEqual(m.validator.errors, [], 'validator errors'); assert.equal(m.search.verdict, 'SOLVED'); assert.equal(m.search.status, 'complete');
  assert.ok(m.refWins, 'the reference solution is a winning plan'); assert.ok(m.refIsMinimal, 'the reference solution is a minimal winning plan');
  assert.ok(m.alternates >= 1, 'at least one materially different alternate solution (distinct behaviour, not the reference)');
});
test('docs/CAMPAIGN.md is generated from the current level data (run node tools/gen-campaign-doc.mjs)', () => {
  assert.equal(readFileSync(new URL('../docs/CAMPAIGN.md', import.meta.url), 'utf8'), buildCampaignDoc());
});

test('docs/MECHANIC_MATRIX.md is current with level data and the exhaustive search, and every level only relies on mechanics taught earlier', async () => {
  const { buildMatrix } = await import('../tools/gen-mechanic-matrix.mjs');
  const { readFileSync } = await import('node:fs');
  assert.equal(readFileSync(new URL('../docs/MECHANIC_MATRIX.md', import.meta.url), 'utf8'), buildMatrix(), 'stale: run node tools/gen-mechanic-matrix.mjs');
});
