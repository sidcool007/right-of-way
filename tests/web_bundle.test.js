import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { coreBundle } from '../tools/build-web.mjs';
import { simulate } from '../src/core/simulation.js';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir))));

test('browser bundle runs the same engine: identical event hashes on every level, with and without interventions', () => {
  const ctx = vm.createContext({});
  vm.runInContext(`${coreBundle}\nthis.simulate = simulate; this.LEVELS = LEVELS;`, ctx);
  assert.equal(ctx.LEVELS.length, levels.length);
  for (const l of levels) {
    assert.equal(ctx.simulate(l, []).hash, simulate(l, []).hash, `${l.id} baseline`);
    assert.equal(ctx.simulate(l, l.referenceSolution).hash, simulate(l, l.referenceSolution).hash, `${l.id} reference`);
  }
});

test('committed web/index.html is up to date with sources', () => {
  const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes(coreBundle), 'web/index.html is stale: run `npm run build:web`');
});
