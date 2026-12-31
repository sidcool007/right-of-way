import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildRecords, MECHANISM } from '../tools/gen-level-records.mjs';

const levels = readdirSync(new URL('../data/levels/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(`../data/levels/${f}`, import.meta.url), 'utf8')));

test('docs/LEVEL_RECORDS.md is up to date with the level data and engine (run node tools/gen-level-records.mjs)', () => {
  assert.equal(readFileSync(new URL('../docs/LEVEL_RECORDS.md', import.meta.url), 'utf8'), buildRecords());
});

test('every shipped level has an authored mechanism, a three-rung hint ladder and a complete design record', () => {
  const doc = readFileSync(new URL('../docs/LEVEL_RECORDS.md', import.meta.url), 'utf8');
  assert.ok(!/TODO/.test(doc));
  for (const l of levels) {
    assert.ok(MECHANISM[l.id] && MECHANISM[l.id].length > 60, `${l.id} mechanism`);
    assert.equal(l.hints.length, 3);
    assert.ok(new Set(l.hints).size === 3, `${l.id} hint rungs must differ`);
    const section = doc.split(`## ${l.id} - `)[1].split('\n## ')[0];
    for (const field of ['Learning objective', 'Premise', 'Starting network', 'Primary objective', 'Secondary (2 stars)', 'Mastery (3 stars)', 'Intended solution', 'Minimal intervention count', 'causal explanation', 'wrong moves', 'Hint ladder', 'Difficulty estimate', 'Accessibility description', 'Validation evidence', 'Regression test']) assert.ok(section.includes(field), `${l.id} record lacks "${field}"`);
  }
});
