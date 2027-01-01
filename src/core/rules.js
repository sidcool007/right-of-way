// Intervention system (GDD §7). Smallest useful subset: one_way, priority.
// Contract per intervention: id, target kind, slot cost, duration, undoable, validation messages, exact state change.
//
// Decision (GDD §7.3 leaves open): each intervention costs 1 slot and a target may be edited at most
// once per type; to change it, undo and reassign (undo-before-run is a UI concern, see KNOWN_ISSUES).

import { segmentDirs } from './roadGraph.js';
import { RULES } from './ruleset.js';

export const INTERVENTION_DEFS = {
  one_way: {
    id: 'one_way',
    targetKind: 'segment',
    slots: 1,
    duration: 'permanent',
    undoableBeforeRun: true,
    // params: { direction: 'ab' | 'ba' }
    validate(level, iv, state) {
      const seg = level.segments.find((s) => s.id === iv.target);
      if (!seg) return `Unknown road segment "${iv.target}".`;
      if (!RULES.oneWay.directions.includes(iv.params?.direction)) return `One-way needs a direction: ${RULES.oneWay.directions.map((d) => `"${d}"`).join(' or ')}.`;
      if (state.allowedDirs.get(seg.id).size < 2) return `Road "${seg.id}" is already one-way.`;
      return null;
    },
    apply(level, iv, state) {
      state.allowedDirs.set(iv.target, new Set([iv.params.direction]));
    },
    // Every concrete intervention a player can place on `target` (canonical legal space; validator, tests and tools derive from this).
    enumerate(level, target) {
      const seg = level.segments.find((x) => x.id === target);
      if (!seg || (seg.allowed !== undefined && seg.allowed !== 'both')) return []; // already one-way: nothing legal
      return RULES.oneWay.directions.map((direction) => ({ type: 'one_way', target, params: { direction } }));
    },
  },
  signal: {
    id: 'signal',
    targetKind: 'intersection',
    slots: 1,
    duration: 'permanent',
    undoableBeforeRun: true,
    // params: { period: one of RULES.signal.periods (steps per phase), first: 0|1 (which signal group is green first) }
    validate(level, iv) {
      const ix = (level.intersections ?? []).find((i) => i.id === iv.target);
      if (!ix) return `Unknown intersection "${iv.target}".`;
      if (!ix.signalGroups) return `Intersection "${iv.target}" has no signal.`;
      const { period, first } = iv.params ?? {};
      const ps = RULES.signal.periods;
      if (!ps.includes(period)) return `Signal period must be a whole number of steps from ${ps[0]} to ${ps[ps.length - 1]}.`;
      if (!RULES.signal.firstValues.includes(first)) return 'Signal "first" must be 0 or 1.';
      return null;
    },
    apply(level, iv, state) {
      state.signals.set(iv.target, { period: iv.params.period, first: iv.params.first });
    },
    enumerate(level, target) {
      const ix = (level.intersections ?? []).find((i) => i.id === target);
      if (!ix || !ix.signalGroups) return [];
      const out = [];
      for (const period of RULES.signal.periods) for (const first of RULES.signal.firstValues) out.push({ type: 'signal', target, params: { period, first } });
      return out;
    },
  },
  priority: {
    id: 'priority',
    targetKind: 'intersection',
    slots: 1,
    duration: 'permanent',
    undoableBeforeRun: true,
    // params: { approach: <segment id> } - that approach gets explicit right-of-way at the intersection.
    validate(level, iv) {
      const ix = (level.intersections ?? []).find((i) => i.id === iv.target);
      if (!ix) return `Unknown intersection "${iv.target}".`;
      const approaches = new Set(ix.movements.map((m) => m.from));
      if (!approaches.has(iv.params?.approach)) {
        return `"${iv.params?.approach}" is not an approach of intersection "${iv.target}".`;
      }
      return null;
    },
    apply(level, iv, state) {
      state.priority.set(iv.target, iv.params.approach);
    },
    enumerate(level, target) {
      const ix = (level.intersections ?? []).find((i) => i.id === target);
      if (!ix) return [];
      return [...new Set(ix.movements.map((m) => m.from))].sort().map((approach) => ({ type: 'priority', target, params: { approach } }));
    },
  },
};

/**
 * Validate interventions against the level budget/eligibility and compute the effective rule state.
 * Returns { errors: string[], allowedDirs, priority, used }.
 */
export function applyInterventions(level, interventions = []) {
  const errors = [];
  const state = {
    allowedDirs: new Map(level.segments.map((s) => [s.id, new Set(segmentDirs(s))])),
    priority: new Map(),
    signals: new Map(),
  };
  const cfg = level.interventions ?? { budget: 0, available: [] };
  if (interventions.length > cfg.budget) {
    errors.push(`Too many interventions: ${interventions.length} used, budget is ${cfg.budget}.`);
  }
  const seen = new Set();
  interventions.forEach((iv, i) => {
    const label = `Intervention #${i + 1} (${iv.type} on ${iv.target})`;
    const def = INTERVENTION_DEFS[iv.type];
    if (!def) return errors.push(`${label}: unknown intervention type.`);
    const avail = cfg.available.find((a) => a.type === iv.type);
    if (!avail || !avail.targets.includes(iv.target)) return errors.push(`${label}: not available in this level.`);
    const key = `${iv.type}:${iv.target}`;
    if (seen.has(key)) return errors.push(`${label}: this target was already changed; undo it first.`);
    seen.add(key);
    const err = def.validate(level, iv, state);
    if (err) return errors.push(`${label}: ${err}`);
    def.apply(level, iv, state);
  });
  return { errors, allowedDirs: state.allowedDirs, priority: state.priority, signals: state.signals, used: interventions.length };
}

/** Canonical form of an intervention list: sorted by type then target, params keys sorted. The same plan always normalises to the same JSON. */
export function normalizeInterventions(interventions) {
  const sortKeys = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])) : o);
  return [...interventions].map((iv) => ({ type: iv.type, target: iv.target, params: sortKeys(iv.params) }))
    .sort((a, b) => (a.type < b.type ? -1 : a.type > b.type ? 1 : a.target < b.target ? -1 : a.target > b.target ? 1 : 0));
}
