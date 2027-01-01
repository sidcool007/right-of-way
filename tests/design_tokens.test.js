// The design tokens are the single source of truth: contrast is computed, and the CSS and canvas art must use exactly these values.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokens, report, ratio } from '../tools/contrast.mjs';

test('every documented colour pair meets its WCAG threshold (text 4.5, controls/graphics 3.0)', () => {
  for (const r of report()) assert.ok(r.ok, `${r.fg} on ${r.bg} is ${r.r.toFixed(2)}:1, needs ${r.min}:1`);
});
test('required tokens exist and have the documented shape', () => {
  for (const k of ['bg', 'surface1', 'surface2', 'line', 'lineStrong', 'text', 'text2', 'accent', 'onAccent', 'ok', 'bad', 'boardGround', 'road', 'roadEdge', 'lanePaint', 'stopLine']) assert.match(tokens.color[k], /^#[0-9a-f]{6}$/i, k);
  assert.equal(tokens.vehicle.length, 8); assert.equal(tokens.vehicleNames.length, 8); assert.deepEqual(tokens.font.weights, [500, 700]); assert.equal(tokens.font.family, 'Inter'); assert.equal(tokens.touchMin, 44);
  assert.ok(tokens.space.every((n) => n % 4 === 0), '8-point scale with a 4 half-step');
});
test('the accent, success and failure colours are three distinct values and the accent is not reused as a vehicle colour', () => {
  const { accent, ok, bad } = tokens.color; assert.equal(new Set([accent, ok, bad]).size, 3);
  assert.ok(!tokens.vehicle.map((c) => c.toLowerCase()).includes(accent.toLowerCase()), 'amber is reserved for actions and selection');
});
test('the stylesheet declares every colour token with its exact value and uses one font family at two weights', () => {
  const html = readFileSync(new URL('../web/template.html', import.meta.url), 'utf8');
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  for (const [k, v] of Object.entries(tokens.color)) assert.ok(css.toLowerCase().includes(v.toLowerCase()), `template CSS is missing token ${k} ${v}`);
  const fams = new Set([...css.matchAll(/font-family:\s*'?([A-Za-z ]+)'?/g)].map((m) => m[1].trim()).filter((f) => !/^(system-ui|sans-serif|monospace)$/i.test(f)));
  assert.deepEqual([...fams], ['Inter'], 'one family only');
  const weights = new Set([...css.matchAll(/font-weight:\s*(\d+)/g)].map((m) => Number(m[1])));
  for (const w of weights) assert.ok([500, 700].includes(w), `weight ${w} is not 500 or 700`);
  assert.match(css, /tabular-nums/);
});
test('the canvas art palette uses the documented vehicle and board tokens', () => {
  const art = readFileSync(new URL('../web/art.js', import.meta.url), 'utf8');
  for (const v of tokens.vehicle) assert.ok(art.toLowerCase().includes(v.toLowerCase()), `art.js is missing vehicle colour ${v}`);
  for (const k of ['boardGround', 'road', 'roadEdge', 'lanePaint', 'stopLine', 'accent']) assert.ok(art.toLowerCase().includes(tokens.color[k].toLowerCase()), `art.js is missing ${k} ${tokens.color[k]}`);
});
