// LevelValidator (GDD §10.3/§10.4, execution plan Phase 2).
//  1. schemaIssues()      - strict structure (schema.js): types, ranges, enums, unknown fields.
//  2. semanticIssues()    - graph consistency, intervention legality, signal groups, reachability (only on schema-valid data).
//  3. findSolutions()     - exhaustive search over the canonical legal intervention space, with HONEST status:
//                           'complete' (every set <= budget evaluated), or 'budget_exhausted' (inconclusive - never "unsolvable").
//  4. validateLevel()     - everything above + reference solution + trivial-solution rejection.
// Nothing here throws on malformed input and nothing repairs it: each problem comes back as { path, value, message }.

import { simulate } from './simulation.js';
import { evaluateObjectives } from './objectives.js';
import { INTERVENTION_DEFS, applyInterventions } from './rules.js';
import { schemaIssues, decorateIssue, INTERVENTION_TYPES } from './schema.js';
import { buildGraph } from './roadGraph.js';
import { planRoute } from './routePlanner.js';

export const DEFAULT_SEARCH_BUDGET = 200000; // simulations per level
/** Search limits (configuration). `maxEvaluations` is deterministic: the same level and limit always give the same status and result. `maxMillis` is a wall-clock guard and is NOT deterministic, so it is Infinity by default and only for interactive tools. */
export const SEARCH_LIMITS = Object.freeze({ maxEvaluations: DEFAULT_SEARCH_BUDGET, maxMillis: Infinity });

export const formatIssue = (i) => `${i.path || '/'}: ${i.message}${i.value === undefined ? '' : ` (got ${JSON.stringify(i.value)})`}`;

function semanticIssues(level) {
  const out = [];
  const bad = (path, value, message) => out.push({ path, value, message });
  const dupes = (list, base, label) => { const seen = new Map(); list.forEach((id, i) => { if (seen.has(id)) bad(`${base}/${i}/id`, id, `Duplicate ${label} id (first used at index ${seen.get(id)}).`); else seen.set(id, i); }); };
  dupes(level.nodes.map((n) => n.id), '/nodes', 'node');
  dupes(level.segments.map((s) => s.id), '/segments', 'segment');
  dupes(level.vehicles.map((v) => v.id), '/vehicles', 'vehicle');
  const ixList = level.intersections ?? [];
  dupes(ixList.map((i) => i.id), '/intersections', 'intersection');
  const nodes = new Map(level.nodes.map((n) => [n.id, n]));
  const segs = new Map(level.segments.map((s) => [s.id, s]));
  level.segments.forEach((s, i) => {
    for (const e of ['a', 'b']) if (!nodes.has(s[e])) bad(`/segments/${i}/${e}`, s[e], 'Segment references an unknown node.');
    if (s.a === s.b) bad(`/segments/${i}`, s.id, 'A segment cannot start and end at the same node.');
  });
  const ixIds = new Set(ixList.map((i) => i.id));
  level.nodes.forEach((n, i) => { if (n.kind === 'intersection' && !ixIds.has(n.id)) bad(`/nodes/${i}`, n.id, 'Intersection node has no entry in "intersections" (movements/conflicts).'); });
  ixList.forEach((ix, i) => {
    const p = `/intersections/${i}`;
    if (nodes.get(ix.id)?.kind !== 'intersection') bad(`${p}/id`, ix.id, 'Must refer to a node of kind "intersection".');
    const mids = new Map();
    const approaches = new Set();
    ix.movements.forEach((m, j) => {
      if (mids.has(m.id)) bad(`${p}/movements/${j}/id`, m.id, `Duplicate movement id at this intersection (first at ${mids.get(m.id)}).`); else mids.set(m.id, j);
      for (const f of ['from', 'to']) {
        const s = segs.get(m[f]);
        if (!s) bad(`${p}/movements/${j}/${f}`, m[f], 'Movement references an unknown segment.');
        else if (s.a !== ix.id && s.b !== ix.id) bad(`${p}/movements/${j}/${f}`, m[f], `Segment does not touch intersection ${ix.id}.`);
      }
      if (m.from === m.to) bad(`${p}/movements/${j}`, m.id, 'U-turns are not legal movements (from and to are the same segment).');
      approaches.add(m.from);
    });
    (ix.conflicts ?? []).forEach((c, j) => {
      for (const id of c) if (!mids.has(id)) bad(`${p}/conflicts/${j}`, c, `Conflict references unknown movement "${id}".`);
      if (c[0] === c[1]) bad(`${p}/conflicts/${j}`, c, 'A movement cannot conflict with itself.');
    });
    if (ix.signalGroups) {
      const seen = new Map();
      ix.signalGroups.forEach((g, j) => g.forEach((sid, k) => {
        const s = segs.get(sid);
        if (!s) bad(`${p}/signalGroups/${j}/${k}`, sid, 'Signal group references an unknown segment.');
        else if (s.a !== ix.id && s.b !== ix.id) bad(`${p}/signalGroups/${j}/${k}`, sid, `Segment does not touch intersection ${ix.id}.`);
        else if (!approaches.has(sid)) bad(`${p}/signalGroups/${j}/${k}`, sid, 'Signal groups may only contain approach roads (roads that start a movement).');
        if (seen.has(sid)) bad(`${p}/signalGroups/${j}/${k}`, sid, `Approach appears in two places (first in group ${seen.get(sid)}); an approach can belong to one group only.`); else seen.set(sid, j);
      }));
      if (ix.signalGroups.some((g) => g.length === 0)) bad(`${p}/signalGroups`, ix.signalGroups, 'Both signal groups need at least one approach.');
      const grouped = new Set(ix.signalGroups.flat()), missing = [...approaches].filter((a) => !grouped.has(a));
      if (missing.length) bad(`${p}/signalGroups`, missing, `Signal groups must cover every approach of the junction; missing: ${missing.join(', ')} (an ungrouped approach would silently be always green).`);
    }
  });
  level.vehicles.forEach((v, i) => {
    for (const k of ['origin', 'destination']) if (nodes.get(v[k])?.kind !== 'terminal') bad(`/vehicles/${i}/${k}`, v[k], 'Must be a terminal node.');
    if (v.origin === v.destination) bad(`/vehicles/${i}`, v.id, 'Vehicle starts at its own destination.');
  });
  // layout must describe exactly the nodes
  for (const n of level.nodes) if (!level.layout[n.id]) bad(`/layout/${n.id}`, undefined, 'Layout is missing this node (presentation data must cover every node).');
  for (const k of Object.keys(level.layout)) if (!nodes.has(k)) bad(`/layout/${k}`, level.layout[k], 'Layout refers to an unknown node.');
  // interventions: types unique, targets exist and are legal for that type
  const types = new Set();
  level.interventions.available.forEach((a, i) => {
    const p = `/interventions/available/${i}`;
    if (types.has(a.type)) bad(`${p}/type`, a.type, 'Duplicate intervention type entry; merge the targets into one entry.'); else types.add(a.type);
    const seenT = new Set();
    a.targets.forEach((t, j) => {
      if (seenT.has(t)) bad(`${p}/targets/${j}`, t, 'Duplicate target.'); else seenT.add(t);
      if (!INTERVENTION_TYPES.includes(a.type)) return;
      const def = INTERVENTION_DEFS[a.type];
      const exists = def.targetKind === 'segment' ? segs.has(t) : ixIds.has(t);
      if (!exists) { const other = def.targetKind === 'segment' ? ixIds.has(t) : segs.has(t); return bad(`${p}/targets/${j}`, t, other ? `Target "${t}" is a ${def.targetKind === 'segment' ? 'junction' : 'road'}, but ${a.type} needs a ${def.targetKind === 'segment' ? 'road' : 'junction'}.` : `Not a ${def.targetKind} in this level.`); }
      if (def.enumerate(level, t).length === 0) bad(`${p}/targets/${j}`, t, a.type === 'one_way' ? 'Road is already one-way; a one-way intervention would be illegal here.' : a.type === 'signal' ? 'Intersection has no signalGroups, so a signal is impossible here.' : 'No legal parameters exist for this target.');
    });
  });
  // objectives
  const vids = new Set(level.vehicles.map((v) => v.id));
  const seenObj = new Map();
  for (const group of ['primary', 'secondary']) (level.objectives[group] ?? []).forEach((o, i) => {
    const p = `/objectives/${group}/${i}`;
    if (o.vehicle && !vids.has(o.vehicle)) bad(`${p}/vehicle`, o.vehicle, 'Objective references an unknown vehicle.');
    if (o.step !== undefined && o.step > level.maxSteps) bad(`${p}/step`, o.step, `Step exceeds the level's maxSteps (${level.maxSteps}); the objective could never be judged.`);
    if (o.type === 'interventions_at_most' && o.value > level.interventions.budget) bad(`${p}/value`, o.value, `Exceeds the intervention budget (${level.interventions.budget}); the objective is always true.`);
    const key = `${group}|${o.type}|${o.vehicle ?? ''}|${o.tier ?? ''}`;
    if (seenObj.has(key) && ['vehicle_arrives_by', 'completes_by', 'all_arrive', 'no_deadlock'].includes(o.type)) bad(p, o, `Duplicate/contradictory objective (same type${o.vehicle ? ' and vehicle' : ''} also at ${seenObj.get(key)}).`); else seenObj.set(key, p);
  });
  for (const t of [2, 3]) if (!(level.objectives.secondary ?? []).some((o) => o.tier === t)) bad('/objectives/secondary', undefined, `Level defines no tier-${t} objective, so that star cannot be earned.`);
  return out;
}

/** All structural + semantic problems as {path, value, message}. Never throws. */
function rawLevelIssues(level) {
  let issues;
  try { issues = schemaIssues(level); } catch (e) { return [{ path: '', value: undefined, message: `Schema check crashed (${e.message}); this is a validator bug.` }]; }
  if (issues.length) return issues;
  try {
    issues = semanticIssues(level);
    if (issues.length === 0) { // reachability needs a consistent graph
      const graph = buildGraph(level), rules = applyInterventions(level, []);
      level.vehicles.forEach((v, i) => { if (!planRoute(graph, rules, v.origin, v.destination)) issues.push({ path: `/vehicles/${i}`, value: v.id, message: `No legal route from ${v.origin} to ${v.destination} even with no interventions (destination unreachable through declared movements).` }); });
    }
    return issues;
  } catch (e) {
    return [{ path: '', value: undefined, message: `Semantic check crashed (${e.message}); the level data is malformed in a way the validator did not anticipate.` }];
  }
}

/** All problems, each decorated with { levelId, path, code, message, expected, value }. Never throws. */
export function levelIssues(level) {
  const id = level !== null && typeof level === 'object' && typeof level.id === 'string' ? level.id : 'UNKNOWN';
  return rawLevelIssues(level).map((i) => decorateIssue(i, id));
}

/** String form kept for callers that only need messages. */
export function validateStructure(level) { return levelIssues(level).map(formatIssue); }

/** Every concrete intervention a player could place, from the canonical definitions (deterministic order). */
export function candidateInterventions(level) {
  const out = [];
  for (const a of level.interventions?.available ?? []) {
    const def = INTERVENTION_DEFS[a.type];
    if (!def) continue;
    for (const target of a.targets) out.push(...def.enumerate(level, target));
  }
  return out;
}

/** Subset of solutions that contain no smaller winning set (what a player would call distinct approaches). */
export function minimalSolutions(solutions) {
  const key = (i) => JSON.stringify(i);
  return solutions.filter((s) => !solutions.some((o) => o.interventions.length < s.interventions.length && o.interventions.every((i) => s.interventions.some((j) => key(i) === key(j)))));
}

/**
 * Exhaustive search over all legal intervention sets of size 0..budget (no pruning).
 * Returns { solutions, evaluated, totalSets, candidates, elapsedMs, status, verdict } where verdict is SOLVED | UNSOLVABLE (completed search, none) | INCOMPLETE (stopped early, none) and status is:
 *   'complete'         - every set was evaluated: `solutions` is the full answer (empty => PROVEN unsolvable within budget)
 *   'budget_exhausted' - stopped after `maxEvaluations`: absence of solutions proves nothing
 */
export function findSolutions(level, { maxEvaluations = SEARCH_LIMITS.maxEvaluations, maxMillis = SEARCH_LIMITS.maxMillis } = {}) {
  const t0 = Date.now(), cands = candidateInterventions(level);
  const budget = level.interventions?.budget ?? 0;
  const solutions = [];
  let evaluated = 0, stopped = false, limitReached = null;
  const consider = (set) => {
    // the limit is checked BEFORE evaluating a set, so a limit equal to the number of legal sets still completes (exact boundary) and one fewer stops one set short
    if (evaluated >= maxEvaluations) { stopped = true; limitReached = 'evaluations'; return; }
    if (Date.now() - t0 > maxMillis) { stopped = true; limitReached = 'time'; return; }
    evaluated++;
    const result = simulate(level, set);
    if (result.outcome === 'invalid_interventions') return;
    const ev = evaluateObjectives(level, result);
    if (ev.valid) solutions.push({ interventions: set, stars: ev.stars, hash: result.hash });
  };
  const rec = (start, set) => {
    if (stopped) return;
    consider(set);
    if (set.length >= budget) return;
    for (let i = start; i < cands.length && !stopped; i++) rec(i + 1, [...set, cands[i]]);
  };
  rec(0, []);
  let totalSets = 1, c = 1; for (let k = 1; k <= Math.min(budget, cands.length); k++) { c = (c * (cands.length - k + 1)) / k; totalSets += c; }
  const status = stopped ? 'budget_exhausted' : 'complete';
  // SOLVED: a winning set was found. UNSOLVABLE: the search COMPLETED with none (a proof). INCOMPLETE: it stopped early with none (proves nothing).
  const verdict = solutions.length ? 'SOLVED' : status === 'complete' ? 'UNSOLVABLE' : 'INCOMPLETE';
  return { solutions, evaluated, totalSets: Math.round(totalSets), candidates: cands.length, elapsedMs: Date.now() - t0, status, verdict, limitReached, limits: { maxEvaluations, maxMillis } };
}

/** Full validation. Returns { errors: string[], issues, warnings, solutions, search }. */
export function validateLevel(level, opts = {}) {
  const issues = levelIssues(level);
  const warnings = [];
  const errors = issues.map(formatIssue);
  if (issues.length) return { errors, issues, warnings, solutions: [], search: null };
  const ref = applyInterventions(level, level.referenceSolution);
  if (ref.errors.length) errors.push(`/referenceSolution: reference solution is not a legal intervention set: ${ref.errors.join(' ')}`);
  else {
    const ev = evaluateObjectives(level, simulate(level, level.referenceSolution));
    if (!ev.valid) errors.push('/referenceSolution: reference solution does not satisfy the primary objectives.');
  }
  const search = findSolutions(level, opts);
  const solutions = search.solutions;
  if (!solutions.length) errors.push(search.status === 'complete'
    ? `No valid solution exists within the intervention budget (PROVEN: all ${search.evaluated} legal sets evaluated).`
    : `Search inconclusive: stopped after ${search.evaluated} of ~${search.totalSets} sets; this does NOT prove the level is unsolvable.`);
  else if (search.status !== 'complete') warnings.push(`Search stopped early after ${search.evaluated} of ~${search.totalSets} sets; the solution list is partial.`);
  if (solutions.some((s) => s.interventions.length === 0) && level.requiresIntervention !== false) errors.push('Trivial solution: the primary objectives pass with no interventions.');
  if (minimalSolutions(solutions).length === 1) warnings.push('Only one minimal solution found; check that this is intended (GDD §4.4).');
  return { errors, issues, warnings, solutions, search };
}
