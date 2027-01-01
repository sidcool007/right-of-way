// Player-model study (design evidence, NOT a substitute for human playtests).
// guided:  a player who only tries changes at junctions/roads named in the baseline "why traffic waited" list (nearest first), singles before pairs.
// random:  expected attempts for blind trying = (sets+1)/(winning sets+1) over the whole search space (order-independent expectation).
// usage: node tools/player-model.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { simulate } from '../src/core/simulation.js';
import { candidateInterventions } from '../src/core/validator.js';
import { evaluateObjectives } from '../src/core/objectives.js';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const wins = (l, set) => { const r = simulate(l, set); return r.outcome !== 'invalid_interventions' && evaluateObjectives(l, r).valid ? r : null; };
const rows = [];
for (const l of levels) {
  const base = simulate(l, []), hot = new Set();
  for (const e of base.events) if (e.type === 'wait') { hot.add(e.node); if (e.reason?.edge) hot.add(e.reason.edge.split(':')[0]); if (e.reason?.type === 'capacity') hot.add(e.reason.edge.split(':')[0]); }
  const cands = candidateInterventions(l), all = [[]];
  const rec = (st, set) => { for (let i = st; i < cands.length; i++) { const s = [...set, cands[i]]; all.push(s); if (s.length < l.interventions.budget) rec(i + 1, s); } }; rec(0, []);
  const touchesHot = (iv) => hot.has(iv.target) || (() => { const seg = l.segments.find((x) => x.id === iv.target); return seg && (hot.has(seg.a) || hot.has(seg.b)); })();
  const score = (set) => set.length * 10 + set.filter((iv) => !touchesHot(iv)).length * 7; // fewer changes, and changes where waiting was reported, first
  const order = all.slice(1).sort((a, b) => score(a) - score(b));
  let guided = null; order.forEach((s, i) => { if (guided === null && wins(l, s)) guided = i + 1; });
  const W = order.filter((s) => wins(l, s)).length;
  rows.push({ id: l.id, title: l.title, budget: l.interventions.budget, sets: order.length, winning: W, guided, random: Math.round(((order.length + 1) / (W + 1)) * 10) / 10 });
}
console.log('| Level | Budget | Possible plans | Winning | Guided-player attempts to first pass | Blind-player expected attempts |\n|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.id} ${r.title} | ${r.budget} | ${r.sets} | ${r.winning} | ${r.guided} | ${r.random} |`);
