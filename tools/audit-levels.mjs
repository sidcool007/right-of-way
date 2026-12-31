// Independent level audit (execution plan 4.2). Uses ONLY the complete legal intervention space - never the reference solution - to judge each level.
// usage: node tools/audit-levels.mjs [--md]     (--md prints the Markdown that docs/LEVEL_AUDIT.md embeds)
import { readdirSync, readFileSync } from 'node:fs';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';
import { candidateInterventions, minimalSolutions, findSolutions } from '../src/core/validator.js';

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const label = (i) => (i.type === 'signal' ? `signal ${i.target} (${i.params.period}/${i.params.first})` : i.type === 'priority' ? `priority ${i.target}←${i.params.approach}` : `one-way ${i.target} ${i.params.direction}`);
const setLabel = (s) => (s.length ? s.map(label).join(' + ') : '(none)');

function allSets(level) {
  const cands = candidateInterventions(level), budget = level.interventions.budget, out = [];
  const rec = (start, set) => { out.push(set); if (set.length >= budget) return; for (let i = start; i < cands.length; i++) rec(i + 1, [...set, cands[i]]); };
  rec(0, []);
  return out;
}

const introduced = new Set(); // mechanics taught by earlier levels (minimal solutions of a level "teach" the mechanics they use)
const report = [];
let prevOdds = null, prevSetsPerWin = null;
for (const level of levels) {
  const sets = allSets(level);
  const results = sets.map((set) => ({ set, r: simulate(level, set) })).filter((x) => x.r.outcome !== 'invalid_interventions');
  const legal = results.length;
  const wins = results.filter((x) => evaluateObjectives(level, x.r).valid);
  const search = findSolutions(level);
  const minimal = minimalSolutions(search.solutions);
  // clones: minimal solutions that produce byte-identical event streams
  const byHash = new Map(); for (const m of minimal) byHash.set(m.hash, [...(byHash.get(m.hash) ?? []), m]);
  const clones = [...byHash.values()].filter((g) => g.length > 1);
  const distinctMinimal = byHash.size;
  // threshold slack: for each vehicle deadline / completes_by, the best achievable value over ALL legal sets vs the threshold
  const clean = results.filter((x) => x.r.outcome === 'completed' && x.r.vehicles.every((v) => v.state === 'ARRIVED')); // runs where everyone arrived
  const slack = [];
  level.objectives.primary.forEach((o, idx) => {
    const others = { ...level, objectives: { ...level.objectives, primary: level.objectives.primary.filter((_, j) => j !== idx) } };
    const cleanF = clean.filter((x) => evaluateObjectives(others, x.r).valid); // best run that also meets every OTHER primary goal
    if (o.type === 'vehicle_arrives_by') { const best = Math.min(...cleanF.map((x) => x.r.vehicles.find((v) => v.id === o.vehicle).arrivedStep)); slack.push(`${o.vehicle}≤${o.step}: best achievable ${best} (slack ${o.step - best})`); }
    if (o.type === 'completes_by') { const best = Math.min(...cleanF.map((x) => x.r.steps)); slack.push(`done≤${o.step}: best achievable ${best} (slack ${o.step - best})`); }
    if (o.type === 'max_wait') { const best = Math.min(...cleanF.map((x) => x.r.metrics.maxWait)); slack.push(`wait≤${o.value}: best achievable ${best} (slack ${o.value - best})`); }
  });
  const zeroSolution = wins.some((x) => x.set.length === 0);
  const mechanics = new Set(minimal.flatMap((m) => m.interventions.map((i) => i.type)));
  if (level.vehicles.some((v) => v.type === 'emergency')) mechanics.add('emergency-rule');
  const newMechanics = [...mechanics].filter((m) => !introduced.has(m));
  for (const m of mechanics) introduced.add(m);
  const odds = wins.length / legal;
  const three = search.solutions.filter((s) => s.stars === 3).length;
  report.push({ id: level.id, title: level.title, budget: level.interventions.budget, legal, wins: wins.length, odds, minimal: minimal.length, distinctMinimal, clones: clones.length,
    minimalLabels: minimal.map((m) => setLabel(m.interventions)), zeroSolution, slack, newMechanics, threeStar: three, vehicles: level.vehicles.length, prevOdds,
    minDepth: Math.min(...minimal.map((m) => m.interventions.length)), search: search.status });
  prevOdds = odds;
}

if (process.argv.includes('--md')) {
  console.log('| Level | Budget | Legal sets | Winning | Blind odds | Minimal solutions (distinct) | New mechanic(s) | 3★ sets | Clones | Trivial 0-change win |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of report) console.log(`| ${r.id} ${r.title} | ${r.budget} | ${r.legal} | ${r.wins} | ${(100 * r.odds).toFixed(1)}% | ${r.minimal} (${r.distinctMinimal}) | ${r.newMechanics.join(', ') || '-'} | ${r.threeStar} | ${r.clones} | ${r.zeroSolution ? 'YES' : 'no'} |`);
  console.log('\nMinimal solutions and threshold slack:');
  for (const r of report) { console.log(`\n**${r.id} ${r.title}**`); r.minimalLabels.forEach((l) => console.log(`- ${l}`)); r.slack.forEach((s) => console.log(`- threshold ${s}`)); }
} else console.log(JSON.stringify(report, null, 2));
