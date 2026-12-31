// LevelValidator (GDD §10.3/§10.4): structural checks, reference-solution check, bounded search for
// alternative solutions, and a trivial-solution check. Level data is validated before any simulation.

import { VEHICLE_TYPES, simulate } from './simulation.js';
import { RULES } from './ruleset.js';
import { evaluateObjectives, OBJECTIVE_TYPES } from './objectives.js';
import { INTERVENTION_DEFS } from './rules.js';

function dupes(list, label, errors) {
  const seen = new Set();
  for (const x of list) {
    if (seen.has(x)) errors.push(`Duplicate ${label} id "${x}".`);
    seen.add(x);
  }
}

export function validateStructure(level) {
  const errors = [];
  for (const f of ['id', 'nodes', 'segments', 'vehicles', 'objectives', 'maxSteps']) if (level[f] === undefined) errors.push(`Missing field "${f}".`);
  if (errors.length) return errors;
  if (!Number.isInteger(level.maxSteps) || level.maxSteps < 1) errors.push('maxSteps must be a positive integer (every level needs a defined terminal outcome).');
  dupes(level.nodes.map((n) => n.id), 'node', errors);
  dupes(level.segments.map((s) => s.id), 'segment', errors);
  dupes(level.vehicles.map((v) => v.id), 'vehicle', errors);
  const nodes = new Map(level.nodes.map((n) => [n.id, n]));
  const segs = new Map(level.segments.map((s) => [s.id, s]));
  for (const n of level.nodes) if (!['terminal', 'intersection'].includes(n.kind)) errors.push(`Node "${n.id}" has unknown kind "${n.kind}".`);
  for (const s of level.segments) {
    if (!nodes.has(s.a) || !nodes.has(s.b)) errors.push(`Segment "${s.id}" references an unknown node.`);
    if (!Number.isInteger(s.capacity) || s.capacity < 1) errors.push(`Segment "${s.id}" capacity must be an integer >= 1.`);
    if (!Number.isInteger(s.duration) || s.duration < 1) errors.push(`Segment "${s.id}" duration must be an integer >= 1.`);
    if (s.allowed !== undefined && !['both', 'a2b', 'b2a'].includes(s.allowed)) errors.push(`Segment "${s.id}" has invalid allowed "${s.allowed}".`);
  }
  const ixIds = new Set();
  for (const ix of level.intersections ?? []) {
    ixIds.add(ix.id);
    for (const grp of ix.signalGroups ?? []) for (const sid of grp) if (!segs.has(sid)) errors.push(`Signal group at ${ix.id} references unknown segment "${sid}".`);
    if (nodes.get(ix.id)?.kind !== 'intersection') errors.push(`Intersection "${ix.id}" is not an intersection node.`);
    const mids = new Set();
    for (const m of ix.movements) {
      if (mids.has(m.id)) errors.push(`Duplicate movement "${m.id}" at ${ix.id}.`);
      mids.add(m.id);
      for (const sid of [m.from, m.to]) {
        const s = segs.get(sid);
        if (!s) errors.push(`Movement "${m.id}" references unknown segment "${sid}".`);
        else if (s.a !== ix.id && s.b !== ix.id) errors.push(`Movement "${m.id}": segment "${sid}" does not touch ${ix.id}.`);
      }
    }
    for (const [a, b] of ix.conflicts ?? []) if (!mids.has(a) || !mids.has(b)) errors.push(`Conflict [${a}, ${b}] at ${ix.id} references an unknown movement.`);
  }
  for (const n of level.nodes) if (n.kind === 'intersection' && !ixIds.has(n.id)) errors.push(`Intersection node "${n.id}" has no movement/conflict data.`);
  for (const v of level.vehicles) {
    if (!VEHICLE_TYPES[v.type]) errors.push(`Vehicle "${v.id}" has unknown type "${v.type}".`);
    for (const k of ['origin', 'destination']) if (nodes.get(v[k])?.kind !== 'terminal') errors.push(`Vehicle "${v.id}" ${k} "${v[k]}" must be a terminal node.`);
    if (v.origin === v.destination) errors.push(`Vehicle "${v.id}" starts at its own destination.`);
    if (v.spawnStep !== undefined && (!Number.isInteger(v.spawnStep) || v.spawnStep < 1)) errors.push(`Vehicle "${v.id}" spawnStep must be an integer >= 1.`);
  }
  if (level.layout) for (const n of level.nodes) if (!level.layout[n.id]) errors.push(`Layout is missing node "${n.id}" (presentation data must cover every node).`);
  const vids = new Set(level.vehicles.map((v) => v.id));
  for (const o of [...(level.objectives.primary ?? []), ...(level.objectives.secondary ?? [])]) {
    if (!OBJECTIVE_TYPES.includes(o.type)) errors.push(`Unknown objective type "${o.type}".`);
    if (o.vehicle && !vids.has(o.vehicle)) errors.push(`Objective references unknown vehicle "${o.vehicle}".`);
  }
  if (!(level.objectives.primary ?? []).length) errors.push('Level has no primary objective.');
  if (!level.hint) errors.push('Level has no hint (shown after a failed run).');
  for (const t of [2, 3]) if (!(level.objectives.secondary ?? []).some((o) => o.tier === t)) errors.push(`Level defines no tier-${t} objective, so that star cannot be earned.`);
  for (const a of level.interventions?.available ?? []) {
    if (!INTERVENTION_DEFS[a.type]) errors.push(`Unknown intervention type "${a.type}".`);
  }
  return errors;
}

/** Every concrete intervention a player could place, derived from level data (deterministic order). */
export function candidateInterventions(level) {
  const out = [];
  for (const a of level.interventions?.available ?? []) {
    for (const target of a.targets) {
      if (a.type === 'one_way') {
        for (const direction of ['ab', 'ba']) out.push({ type: 'one_way', target, params: { direction } });
      } else if (a.type === 'signal') {
        for (const period of RULES.signal.periods) for (const first of RULES.signal.firstValues) out.push({ type: 'signal', target, params: { period, first } });
      } else if (a.type === 'priority') {
        const ix = level.intersections.find((i) => i.id === target);
        for (const approach of [...new Set(ix.movements.map((m) => m.from))].sort()) out.push({ type: 'priority', target, params: { approach } });
      }
    }
  }
  return out;
}

/** Bounded exhaustive search: all intervention sets of size 0..budget that satisfy the primary objectives. */
export function findSolutions(level) {
  const cands = candidateInterventions(level);
  const budget = level.interventions?.budget ?? 0;
  const solutions = [];
  const consider = (set) => {
    const result = simulate(level, set);
    if (result.outcome === 'invalid_interventions') return;
    const ev = evaluateObjectives(level, result);
    if (ev.valid) solutions.push({ interventions: set, stars: ev.stars, hash: result.hash });
  };
  const rec = (start, set) => {
    consider(set);
    if (set.length >= budget) return;
    for (let i = start; i < cands.length; i++) rec(i + 1, [...set, cands[i]]);
  };
  rec(0, []);
  return solutions;
}

/** Full validation: structure, reference solution, at least one solution, no trivial (zero-intervention) solution. */
export function validateLevel(level) {
  const errors = validateStructure(level);
  const warnings = [];
  if (errors.length) return { errors, warnings, solutions: [] };
  const ref = level.referenceSolution;
  if (!ref) errors.push('Missing referenceSolution.');
  else {
    const result = simulate(level, ref);
    const ev = evaluateObjectives(level, result);
    if (!ev.valid) errors.push(`Reference solution does not satisfy the primary objectives (${result.outcome}).`);
  }
  const solutions = findSolutions(level);
  if (!solutions.length) errors.push('No valid solution exists within the intervention budget.');
  if (solutions.some((s) => s.interventions.length === 0) && level.requiresIntervention !== false) {
    errors.push('Trivial solution: the primary objectives pass with no interventions.');
  }
  if (solutions.length === 1) warnings.push('Only one valid solution found; check that this is intended (GDD §4.4).');
  return { errors, warnings, solutions };
}
