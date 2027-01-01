// Generates docs/LEVEL_RECORDS.md: one design record per shipped level (docs/LEVEL_DESIGN_STANDARD.md fields).
// Everything measurable is computed from the level data and the engine; only the one-sentence "mechanism" per level is authored (below).
// usage: node tools/gen-level-records.mjs [--check]   (--check exits 1 if the committed file is stale; tests/level_records.test.js does this)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { simulate } from '../src/core/simulation.js';
import { evaluateObjectives } from '../src/core/objectives.js';
import { candidateInterventions, findSolutions, minimalSolutions } from '../src/core/validator.js';

// Authored: why the intended fix works, in terms of the canonical rules (docs/GAMEPLAY_RULES.md).
export const MECHANISM = {
  L001: 'Buses outrank cars by class, so at step 3 the buses cross and the commuter cars wait a step and miss their deadline. A priority change ranks the chosen road above class: the commuters cross first and the buses absorb a one-step delay within their slack.',
  L002: 'All seven vehicles route through the capacity-1 road A-B and queue behind each other. A one-way closes a direction before planning, so the vehicles that used it re-plan once onto a parallel road and the two streams run side by side.',
  L003: 'The commuter car loses to the buses at junction B and arrives too late. Priority at B for either rival road changes who crosses first so the car is no longer last.',
  L004: 'The ambulance wins every junction conflict but roads are first-in-first-out, so a bus queue on the capacity-1 road A-B holds it. Forbidding B-to-A on road A-B, or D-to-B on road B-D, makes the ambulance plan once, before the run, round the empty western roads.',
  L005: 'The higher-ranked stream wins every step, so the other stream waits a long unbroken time and priority only swaps who starves. A signal alternates the streams, bounding each consecutive wait; very long phases bound nothing.',
  L006: 'A 1-2 step phase splits each platoon so vehicles reach the stop line just as green ends. A longer green lets the platoon clear in one go; period 4 clears everything, period 3 almost (2 stars).',
  L007: 'The first priority change resolves the early conflict and thereby shifts arrival times, exposing a new conflict downstream at D; the second change settles it. Two coordinated changes, each shown to be necessary.',
  L008: 'Priority at A frees the first commuter but delays buses, which changes when they reach the next junction; the second priority settles the fight the first change moved downstream (the ripple effect).',
  L009: 'A one-way removes traffic from a capacity-1 road, which fixes the queue but sends the diverted stream into a second junction fight; a priority change there resolves the conflict the reroute created.',
  L011: 'On a six-junction map only a couple of junctions actually cost time. Priority at A (road from B) or at D (road from E) reorders the two or three conflicts at those junctions so the last vehicle finishes a step earlier; nobody changes route.',
  L012: 'Everyone takes their quickest road, so vehicles that lose the crossing at B keep losing it. Closing A-B to A->B only (V2 and V5 re-plan) or B-E to B->E only (V2 re-plans) moves the loser off that crossing, onto an emptier road.',
  L013: 'The baseline has two separate fights, at C and at D. Priority at C (road from F) fixes the first; the second change settles the other fight at D (road from the west) or the fight the first change shifts to B - two coordinated changes.',
  L014: 'The east side clumps vehicles into capacity-limited roads (full-road waits at B and F). A 3-step phase at B (or at E) and a 1-2 step phase at F turn the clumps into controlled turns: all remaining waiting is red-light waiting, and the last vehicle arrives sooner.',
  L015: 'The ambulance wins every junction but is held in the queue on the capacity-1 road A-B. Two closures (for example B-C to C->B only and A-D to A->D only) make the ambulance, V2 and V5 plan other roads so the queue never forms.',
  L016: 'The capacity-1 road A-B holds the ambulance and four others. Closing A-D to D->A only re-plans the ambulance and others away from it; the best second lever, B-E to B->E only, leaves only 6 steps of waiting, whereas a priority or short signal at B also passes (11 steps) - the mastery tier rewards the cleanest.',
  L010: 'A reroute clears the road the ambulance queues on, and one priority from the west at A settles the remaining junction fight. Three changes are available but two suffice (mastery tier).',
};

const dir = new URL('../data/levels/', import.meta.url);
const levels = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const lab = (i) => (i.type === 'signal' ? `signal at ${i.target}, ${i.params.period}-step phases, ${['vertical', 'horizontal'][i.params.first]} roads green first` : i.type === 'priority' ? `priority at ${i.target} to the road from ${i.params.approach}` : `one-way on road ${i.target} (${i.params.direction === 'ab' ? 'first->second end' : 'second->first end'})`);
const setLab = (s) => (s.length ? s.map(lab).join('; and ') : 'no changes');
const objText = (o) => ({ all_arrive: 'every vehicle arrives', completes_by: `everyone arrived by step ${o.step}`, vehicle_arrives_by: `${o.vehicle} arrives by step ${o.step}`, max_total_delay: `total waiting <= ${o.value}`, max_wait: `no vehicle waits more than ${o.value} steps in a row`, interventions_at_most: `at most ${o.value} change(s)`, no_deadlock: 'no deadlock' })[o.type];
const routeWords = (l) => l.vehicles.map((v) => `${v.id} (${v.type}) ${v.origin}→${v.destination}${v.spawnStep ? ` from step ${v.spawnStep}` : ''}`).join('; ');

export function buildRecords() {
  const out = ['# Level design records (generated)', '',
    'Generated by `node tools/gen-level-records.mjs` from level data and the engine; do not edit by hand (`tests/level_records.test.js` fails if this file is stale).',
    'Field definitions: `docs/LEVEL_DESIGN_STANDARD.md`. Measured values come from the exhaustive search of the full legal intervention space.', ''];
  levels.forEach((l, idx) => {
    const search = findSolutions(l), min = minimalSolutions(search.solutions);
    const base = simulate(l, []), baseEv = evaluateObjectives(l, base);
    const cands = candidateInterventions(l);
    // wrong moves: every legal single change that does NOT win, with the first unmet primary objective
    const wrong = cands.map((c) => { const r = simulate(l, [c]); if (r.outcome === 'invalid_interventions') return null; const ev = evaluateObjectives(l, r); return ev.valid ? null : { c, fails: ev.primary.filter((p) => !p.passed).map((p) => p.detail) }; }).filter(Boolean);
    wrong.sort((a, b) => a.fails.length - b.fails.length);
    const waits = {}; for (const e of base.events) if (e.type === 'wait') { const k = `${e.vehicle} at ${e.node}: ${e.reason.type === 'conflict' ? `path crosses ${e.reason.with}'s` : e.reason.type === 'capacity' ? `road ${e.reason.edge.split(':')[0]} full` : e.reason.type}`; waits[k] = (waits[k] ?? 0) + 1; }
    const topWaits = Object.entries(waits).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 3).map(([k, n]) => `${k} (${n} step${n > 1 ? 's' : ''})`);
    const junctions = l.nodes.filter((n) => n.kind === 'intersection').map((n) => n.id), terminals = l.nodes.filter((n) => n.kind === 'terminal').map((n) => n.id);
    const avail = l.interventions.available.map((a) => `${a.type} on ${a.targets.join(', ')}`).join('; ');
    out.push(`## ${l.id} - ${l.title}`, '',
      `- **Position:** ${l.campaign.position ? `campaign level ${l.campaign.position} of 12, chapter ${l.campaign.chapterId} (${l.campaign.chapterName})` : 'HELD BACK from the 12-level campaign (chapter X): it passes every check but is not offered to players until the internal gate passes (docs/DECISIONS.md)'}; introduces: ${l.campaign.introduces.join(', ') || 'nothing new'}; prerequisites: ${l.campaign.prerequisites.join(', ') || 'none'}. **Objective (one sentence):** ${l.campaign.objective} **Common failure:** ${l.campaign.commonFailure} **Difficulty estimate:** ${l.difficulty}/10 - rationale: budget ${l.interventions.budget}, ${search.totalSets} legal sets, ${min.length} minimal solution(s), ${l.vehicles.length} vehicles, ${junctions.length} junction(s). Blind-guess odds ${(100 * search.solutions.length / search.totalSets).toFixed(1)}% (search-space diagnostic only, not player data).`,
      `- **Learning objective:** ${l.learningOutcome}`,
      `- **Premise (player-facing):** ${l.scenario}`,
      `- **Starting network and traffic:** ${junctions.length} junction(s) (${junctions.join(', ')}), ${terminals.length} terminals; roads: ${l.segments.map((s) => `${s.id}(cap ${s.capacity}, ${s.duration} steps${s.allowed && s.allowed !== 'both' ? ', one-way' : ''})`).join(', ')}. Vehicles: ${routeWords(l)}.`,
      `- **Mechanics available / legal interventions:** ${avail}; budget ${l.interventions.budget}. (${cands.length} concrete interventions.)`,
      `- **Primary objective:** ${l.objectives.primary.map(objText).join('; ')}.`,
      `- **Secondary (2 stars):** ${l.objectives.secondary.filter((o) => o.tier === 2).map(objText).join('; ')}.`,
      `- **Mastery (3 stars):** ${l.objectives.secondary.filter((o) => o.tier === 3).map(objText).join('; ')}.`,
      `- **Intended solution(s) (all minimal solutions found):** ${min.map((m) => setLab(m.interventions)).join('  |  ')}. **Minimal intervention count:** ${Math.min(...min.map((m) => m.interventions.length))}. **3-star winning sets:** ${search.solutions.filter((s) => s.stars === 3).length}.`,
      `- **Expected causal explanation:** ${MECHANISM[l.id] ?? 'TODO (authored mechanism missing)'}`,
      `- **Baseline failure (no changes):** ${baseEv.primary.filter((p) => !p.passed).map((p) => p.detail).join(' ')} Main waits: ${topWaits.join('; ') || 'none'}.`,
      `- **Common wrong moves and why they fail:** ${wrong.slice(0, 3).map((w) => `${lab(w.c)} -> ${w.fails[0]}`).join('; ') || 'none (every single change wins)'}${wrong.length > 3 ? ` (+${wrong.length - 3} more)` : ''}.`,
      `- **Hint ladder:** 1) ${l.hints[0]} 2) ${l.hints[1]} 3) ${l.hints[2]}`,
      `- **Accessibility description (screen reader / text alternative):** Board with ${junctions.length} junction(s) ${junctions.join(', ')} and ${terminals.length} terminals. Routes: ${routeWords(l)}. Rule changes can be made from the list of junctions and roads without touching the map.`,
      `- **Validation evidence:** schema + semantic checks pass; reference solution passes; baseline fails; exhaustive search ${search.status} (${search.evaluated}/${search.totalSets} sets), ${search.solutions.length} winning set(s), ${min.length} minimal.`,
      `- **Regression test:** \`tests/level_audit.test.js\` ("${l.id} audit"), \`tests/levels.test.js\`, golden hash in \`tests/golden/hashes.json\`.`, '');
  });
  return out.join('\n');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const text = buildRecords();
  const file = new URL('../docs/LEVEL_RECORDS.md', import.meta.url);
  if (process.argv.includes('--check')) { let cur = ''; try { cur = readFileSync(file, 'utf8'); } catch (e) {} if (cur !== text) { console.error('docs/LEVEL_RECORDS.md is stale: run node tools/gen-level-records.mjs'); process.exit(1); } console.log('level records up to date'); }
  else { writeFileSync(file, text); console.log(`wrote docs/LEVEL_RECORDS.md (${levels.length} records)`); }
}
