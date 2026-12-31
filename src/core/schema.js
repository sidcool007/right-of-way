// Strict, versioned structural schema for level data (Phase 2). Pure shape/type/range/enum checks: never throws, never repairs.
// Every problem is reported as { path, value, message } so authors get file-independent JSON paths ("/segments/3/duration").
// Semantic checks (graph consistency, reachability, solvability) live in validator.js and run only on schema-valid data.

import { RULES } from './ruleset.js';
import { OBJECTIVE_TYPES } from './objectives.js';

export const SCHEMA_VERSION = 1;
export const INTERVENTION_TYPES = ['one_way', 'priority', 'signal'];

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isInt = Number.isInteger;
const isStr = (x) => typeof x === 'string' && x.length > 0;
const isId = (x) => typeof x === 'string' && /^[A-Za-z0-9_.:-]{1,48}$/.test(x);
const isMoveId = (x) => typeof x === 'string' && /^[A-Za-z0-9_.:>-]{1,64}$/.test(x); // movement ids look like "C:N>E"

const KEYS = {
  level: ['schemaVersion', 'id', 'chapter', 'title', 'scenario', 'learningOutcome', 'difficulty', 'hints', 'nodes', 'segments', 'intersections', 'layout', 'vehicles', 'interventions', 'objectives', 'maxSteps', 'referenceSolution', 'requiresIntervention', 'starvationLimit'],
  node: ['id', 'kind'],
  segment: ['id', 'a', 'b', 'capacity', 'duration', 'allowed'],
  intersection: ['id', 'movements', 'conflicts', 'signalGroups'],
  movement: ['id', 'from', 'to'],
  vehicle: ['id', 'type', 'origin', 'destination', 'spawnStep', 'priorityClass'],
  interventions: ['budget', 'available'],
  available: ['type', 'targets'],
  objectives: ['primary', 'secondary'],
  intervention: ['type', 'target', 'params'],
};
const OBJ_KEYS = {
  all_arrive: [], no_deadlock: [],
  completes_by: ['step'], vehicle_arrives_by: ['vehicle', 'step'],
  max_total_delay: ['value'], max_wait: ['value'], interventions_at_most: ['value'],
};

export function schemaIssues(level) {
  const out = [];
  const bad = (path, value, message) => out.push({ path, value, message });
  const unknownKeys = (obj, allowed, path) => { for (const k of Object.keys(obj)) if (!allowed.includes(k)) bad(`${path}/${k}`, obj[k], `Unknown field "${k}". Allowed: ${allowed.join(', ')}.`); };
  if (!isObj(level)) { bad('', level, 'A level must be a JSON object.'); return out; }
  unknownKeys(level, KEYS.level, '');
  if (level.schemaVersion !== SCHEMA_VERSION) bad('/schemaVersion', level.schemaVersion, `Unsupported or missing schemaVersion; this build reads version ${SCHEMA_VERSION}.`);
  if (!isId(level.id)) bad('/id', level.id, 'Level id must be a short identifier (letters, digits, _ . : -).');
  for (const f of ['title', 'scenario', 'learningOutcome', 'chapter']) if (!isStr(level[f])) bad(`/${f}`, level[f], `"${f}" must be a non-empty string.`);
  if (!Array.isArray(level.hints) || level.hints.length !== 3 || !level.hints.every(isStr)) bad('/hints', level.hints, 'hints must be a ladder of exactly three non-empty strings (general principle, where to look, near-explicit approach).');
  if (!isInt(level.difficulty) || level.difficulty < 1 || level.difficulty > 10) bad('/difficulty', level.difficulty, 'difficulty must be an integer 1-10.');
  if (!isInt(level.maxSteps) || level.maxSteps < 1 || level.maxSteps > 10000) bad('/maxSteps', level.maxSteps, 'maxSteps must be an integer 1-10000 (every level needs a defined terminal outcome).');
  if (level.starvationLimit !== undefined && (!isInt(level.starvationLimit) || level.starvationLimit < 1)) bad('/starvationLimit', level.starvationLimit, 'starvationLimit must be an integer >= 1.');
  if (level.requiresIntervention !== undefined && typeof level.requiresIntervention !== 'boolean') bad('/requiresIntervention', level.requiresIntervention, 'requiresIntervention must be true or false.');

  const arr = (path, v, min = 1) => { if (!Array.isArray(v)) { bad(path, v, 'Must be an array.'); return false; } if (v.length < min) { bad(path, v.length, `Must contain at least ${min} item(s).`); return false; } return true; };
  if (arr('/nodes', level.nodes)) level.nodes.forEach((n, i) => {
    const p = `/nodes/${i}`; if (!isObj(n)) return bad(p, n, 'Must be an object.');
    unknownKeys(n, KEYS.node, p); if (!isId(n.id)) bad(`${p}/id`, n.id, 'Invalid node id.');
    if (!['terminal', 'intersection'].includes(n.kind)) bad(`${p}/kind`, n.kind, 'kind must be "terminal" or "intersection".');
  });
  if (arr('/segments', level.segments)) level.segments.forEach((s, i) => {
    const p = `/segments/${i}`; if (!isObj(s)) return bad(p, s, 'Must be an object.');
    unknownKeys(s, KEYS.segment, p);
    if (!isId(s.id)) bad(`${p}/id`, s.id, 'Invalid segment id.');
    for (const e of ['a', 'b']) if (!isId(s[e])) bad(`${p}/${e}`, s[e], 'Segment end must be a node id.');
    if (!isInt(s.capacity) || s.capacity < 1 || s.capacity > 50) bad(`${p}/capacity`, s.capacity, 'capacity must be an integer 1-50.');
    if (!isInt(s.duration) || s.duration < 1 || s.duration > 50) bad(`${p}/duration`, s.duration, 'duration must be an integer 1-50 steps.');
    if (s.allowed !== undefined && !['both', 'a2b', 'b2a'].includes(s.allowed)) bad(`${p}/allowed`, s.allowed, 'allowed must be "both", "a2b" or "b2a".');
  });
  if (level.intersections !== undefined && arr('/intersections', level.intersections, 0)) level.intersections.forEach((ix, i) => {
    const p = `/intersections/${i}`; if (!isObj(ix)) return bad(p, ix, 'Must be an object.');
    unknownKeys(ix, KEYS.intersection, p); if (!isId(ix.id)) bad(`${p}/id`, ix.id, 'Invalid intersection id.');
    if (arr(`${p}/movements`, ix.movements)) ix.movements.forEach((m, j) => {
      const q = `${p}/movements/${j}`; if (!isObj(m)) return bad(q, m, 'Must be an object.');
      unknownKeys(m, KEYS.movement, q);
      if (!isMoveId(m.id)) bad(`${q}/id`, m.id, 'Invalid movement id.');
      for (const f of ['from', 'to']) if (!isId(m[f])) bad(`${q}/${f}`, m[f], `${f} must be a segment id.`);
    });
    if (ix.conflicts !== undefined && arr(`${p}/conflicts`, ix.conflicts, 0)) ix.conflicts.forEach((c, j) => { if (!Array.isArray(c) || c.length !== 2 || !c.every(isMoveId)) bad(`${p}/conflicts/${j}`, c, 'A conflict must be a pair of movement ids.'); });
    if (ix.signalGroups !== undefined) {
      if (!Array.isArray(ix.signalGroups) || ix.signalGroups.length !== 2) bad(`${p}/signalGroups`, ix.signalGroups, 'signalGroups must be exactly two groups (the two alternating phases).');
      else ix.signalGroups.forEach((g, j) => { if (!Array.isArray(g) || !g.every(isId)) bad(`${p}/signalGroups/${j}`, g, 'A signal group must be an array of segment ids.'); });
    }
  });
  if (level.layout !== undefined) {
    if (!isObj(level.layout)) bad('/layout', level.layout, 'layout must be an object of node id -> [x, y].');
    else for (const [k, v] of Object.entries(level.layout)) if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1)) bad(`/layout/${k}`, v, 'Layout coordinates must be [x, y] numbers within 0..1 (presentation only).');
  } else bad('/layout', undefined, 'layout is required (the game board is drawn from it).');
  if (arr('/vehicles', level.vehicles)) level.vehicles.forEach((v, i) => {
    const p = `/vehicles/${i}`; if (!isObj(v)) return bad(p, v, 'Must be an object.');
    unknownKeys(v, KEYS.vehicle, p); if (!isId(v.id)) bad(`${p}/id`, v.id, 'Invalid vehicle id.');
    if (!Object.keys(RULES.vehicleTypes).includes(v.type)) bad(`${p}/type`, v.type, `Unknown vehicle type. Known: ${Object.keys(RULES.vehicleTypes).join(', ')}.`);
    for (const f of ['origin', 'destination']) if (!isId(v[f])) bad(`${p}/${f}`, v[f], `${f} must be a node id.`);
    if (v.spawnStep !== undefined && (!isInt(v.spawnStep) || v.spawnStep < 1)) bad(`${p}/spawnStep`, v.spawnStep, 'spawnStep must be an integer >= 1.');
    if (v.priorityClass !== undefined && (!isInt(v.priorityClass) || v.priorityClass < 0 || v.priorityClass > 10)) bad(`${p}/priorityClass`, v.priorityClass, 'priorityClass must be an integer 0-10.');
  });
  if (!isObj(level.interventions)) bad('/interventions', level.interventions, 'interventions {budget, available} is required.');
  else {
    unknownKeys(level.interventions, KEYS.interventions, '/interventions');
    if (!isInt(level.interventions.budget) || level.interventions.budget < 0 || level.interventions.budget > 10) bad('/interventions/budget', level.interventions.budget, 'budget must be an integer 0-10.');
    if (arr('/interventions/available', level.interventions.available, 0)) level.interventions.available.forEach((a, i) => {
      const p = `/interventions/available/${i}`; if (!isObj(a)) return bad(p, a, 'Must be an object.');
      unknownKeys(a, KEYS.available, p);
      if (!INTERVENTION_TYPES.includes(a.type)) bad(`${p}/type`, a.type, `Unknown intervention type. Known: ${INTERVENTION_TYPES.join(', ')}.`);
      if (!Array.isArray(a.targets) || a.targets.length === 0 || !a.targets.every(isId)) bad(`${p}/targets`, a.targets, 'targets must be a non-empty array of ids.');
    });
  }
  if (!isObj(level.objectives)) bad('/objectives', level.objectives, 'objectives {primary, secondary} is required.');
  else {
    unknownKeys(level.objectives, KEYS.objectives, '/objectives');
    for (const group of ['primary', 'secondary']) {
      const list = level.objectives[group];
      if (group === 'secondary' && list === undefined) continue;
      if (!arr(`/objectives/${group}`, list, group === 'primary' ? 1 : 0)) continue;
      list.forEach((o, i) => {
        const p = `/objectives/${group}/${i}`; if (!isObj(o)) return bad(p, o, 'Must be an object.');
        if (!OBJECTIVE_TYPES.includes(o.type)) return bad(`${p}/type`, o.type, `Unknown objective type. Known: ${OBJECTIVE_TYPES.join(', ')}.`);
        const allowed = ['type', ...(group === 'secondary' ? ['tier'] : []), ...OBJ_KEYS[o.type]];
        unknownKeys(o, allowed, p);
        if (group === 'secondary' && ![2, 3].includes(o.tier)) bad(`${p}/tier`, o.tier, 'Secondary objectives need tier 2 or 3.');
        if (OBJ_KEYS[o.type].includes('step') && (!isInt(o.step) || o.step < 1)) bad(`${p}/step`, o.step, 'step must be an integer >= 1.');
        if (OBJ_KEYS[o.type].includes('value') && (!isInt(o.value) || o.value < 0)) bad(`${p}/value`, o.value, 'value must be an integer >= 0.');
        if (OBJ_KEYS[o.type].includes('vehicle') && !isId(o.vehicle)) bad(`${p}/vehicle`, o.vehicle, 'vehicle must be a vehicle id.');
      });
    }
  }
  if (level.referenceSolution !== undefined) {
    if (!arr('/referenceSolution', level.referenceSolution, 0)) { /* reported */ } else level.referenceSolution.forEach((iv, i) => {
      const p = `/referenceSolution/${i}`; if (!isObj(iv)) return bad(p, iv, 'Must be an object.');
      unknownKeys(iv, KEYS.intervention, p);
      if (!INTERVENTION_TYPES.includes(iv.type)) bad(`${p}/type`, iv.type, 'Unknown intervention type.');
      if (!isId(iv.target)) bad(`${p}/target`, iv.target, 'target must be an id.');
      if (!isObj(iv.params)) bad(`${p}/params`, iv.params, 'params must be an object.');
    });
  } else bad('/referenceSolution', undefined, 'referenceSolution is required (use [] only for levels that need no intervention).');
  return out;
}
