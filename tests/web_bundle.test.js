import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { coreBundle, buildHtml, buildSw } from '../tools/build-web.mjs';
import { simulate } from '../src/core/simulation.js';

const dir = new URL('../data/levels/', import.meta.url);
const allLevels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir))));
// the game ships only the 12-level campaign, in campaign order; held-back levels stay in data/levels
const levels = allLevels.filter((l) => l.campaign.position !== null).sort((a, b) => a.campaign.position - b.campaign.position);

test('browser bundle runs the same engine: identical event hashes on every campaign level, with and without interventions', () => {
  const ctx = vm.createContext({});
  vm.runInContext(`${coreBundle}\nthis.simulate = simulate; this.LEVELS = LEVELS;`, ctx);
  assert.equal(JSON.stringify(ctx.LEVELS.map((l) => l.id)), JSON.stringify(levels.map((l) => l.id)), 'the bundle contains exactly the campaign levels, in campaign order (held-back levels are excluded)');
  assert.equal(ctx.LEVELS.length, 12);
  for (const l of levels) {
    assert.equal(ctx.simulate(l, []).hash, simulate(l, []).hash, `${l.id} baseline`);
    assert.equal(ctx.simulate(l, l.referenceSolution).hash, simulate(l, l.referenceSolution).hash, `${l.id} reference`);
  }
});

test('committed web/index.html is up to date with sources', () => {
  const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes(coreBundle), 'web/index.html is stale: run `npm run build:web`');
  // whole-file comparison: also catches edits to web/app.js, web/art.js, web/template.html or the fonts that were not rebuilt
  assert.equal(html, buildHtml(), 'web/index.html differs from a fresh canonical build (app.js, art.js, template or fonts changed?): run `npm run build:web`');
  assert.equal(readFileSync(new URL('../web/sw.js', import.meta.url), 'utf8'), buildSw(html), 'web/sw.js differs from a fresh canonical build: run `npm run build:web`');
});

test('PWA: manifest is valid, icons exist with the declared sizes, service worker cache version tracks index.html', async () => {
  const { fnv1a } = await import('../src/core/simulation.js');
  const root = new URL('../web/', import.meta.url);
  const m = JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8'));
  for (const k of ['name', 'short_name', 'start_url', 'display', 'icons']) assert.ok(m[k], `manifest.${k}`);
  assert.equal(m.display, 'standalone');
  for (const ic of m.icons) {
    const png = readFileSync(new URL(ic.src, root));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    const [w, h] = ic.sizes.split('x').map(Number);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [w, h], ic.src);
  }
  const html = readFileSync(new URL('index.html', root), 'utf8');
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  assert.ok(sw.includes(`'${fnv1a(html)}'`), 'sw.js cache version is stale: run `npm run build:web`');
  for (const f of sw.match(/FILES = \[(.*)\]/)[1].split(',').map((x) => x.trim().replace(/['"]/g, ''))) {
    if (f !== './') assert.ok(readFileSync(new URL(f, root)).length > 0, `cached file ${f} exists`);
  }
  assert.ok(html.includes('rel="manifest"'));
});

test('PWA policy: orientation "any" (layout supports both), standalone, icons declared "any" only (unpadded art is not maskable)', () => {
  const m = JSON.parse(readFileSync(new URL('../web/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(m.orientation, 'any');
  assert.equal(m.display, 'standalone');
  assert.ok(m.icons.every((i) => i.purpose === 'any'));
  const meta = /<meta name="theme-color" content="(#[0-9a-fA-F]{6})">/.exec(readFileSync(new URL('../web/index.html', import.meta.url), 'utf8'));
  assert.ok(meta, 'page declares a theme-color');
  assert.equal(m.theme_color, meta[1], 'manifest theme_color matches the page <meta name="theme-color"> (single source of truth)');
});
