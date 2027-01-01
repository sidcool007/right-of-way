// ObjectiveEvaluator + ScoreManager (GDD §9). Validity, efficiency and mastery are separate.
// Stars: 0 = mandatory failed (nothing compensates); 1 = all primary pass;
// 2 = + every objective with tier 2 passes; 3 = + every objective with tier 3 passes.

export const OBJECTIVE_TYPES = ['all_arrive', 'completes_by', 'no_deadlock', 'vehicle_arrives_by', 'max_total_delay', 'max_wait', 'interventions_at_most'];

function check(obj, result, level) {
  const byId = new Map(result.vehicles.map((v) => [v.id, v]));
  switch (obj.type) {
    case 'all_arrive': {
      const missing = result.vehicles.filter((v) => v.state !== 'ARRIVED').map((v) => v.id);
      return { passed: missing.length === 0 && result.outcome === 'completed', detail: missing.length ? `Did not arrive: ${missing.join(', ')}` : 'All vehicles arrived.' };
    }
    case 'completes_by': {
      const last = Math.max(0, ...result.vehicles.map((v) => v.arrivedStep ?? Infinity));
      const ok = result.outcome === 'completed' && result.vehicles.every((v) => v.state === 'ARRIVED') && last <= obj.step;
      return { passed: ok, detail: Number.isFinite(last) && result.outcome === 'completed' ? `Last vehicle arrived at step ${last} (limit ${obj.step}).` : `Not everyone arrived (limit ${obj.step}).` };
    }
    case 'no_deadlock':
      return { passed: result.outcome !== 'deadlock' && result.outcome !== 'step_limit', detail: result.outcome === 'completed' ? 'Network cleared.' : `Run ended with "${result.outcome}".` };
    case 'vehicle_arrives_by': {
      const v = byId.get(obj.vehicle);
      const ok = !!v && v.arrivedStep !== null && v.arrivedStep <= obj.step;
      return { passed: ok, detail: v && v.arrivedStep !== null ? `${obj.vehicle} arrived at step ${v.arrivedStep} (limit ${obj.step}).` : `${obj.vehicle} never arrived (limit ${obj.step}).` };
    }
    case 'max_total_delay':
      return { passed: result.metrics.totalDelay <= obj.value, detail: `Total delay ${result.metrics.totalDelay} (limit ${obj.value}).` };
    case 'max_wait':
      return { passed: result.metrics.maxWait <= obj.value, detail: `Longest single wait ${result.metrics.maxWait} (limit ${obj.value}).` };
    case 'interventions_at_most':
      return { passed: result.metrics.interventionsUsed <= obj.value, detail: `${result.metrics.interventionsUsed} ${result.metrics.interventionsUsed === 1 ? 'change' : 'changes'} used (limit ${obj.value}).` };
    default:
      throw new Error(`Unknown objective type "${obj.type}" in level ${level.id}`);
  }
}

export function evaluateObjectives(level, result) {
  if (result.outcome === 'invalid_interventions') {
    return { valid: false, stars: 0, primary: [], secondary: [], errors: result.errors };
  }
  const run = (list) => (list ?? []).map((o) => ({ objective: o, ...check(o, result, level) }));
  const primary = run(level.objectives?.primary);
  const secondary = run(level.objectives?.secondary);
  const valid = primary.every((p) => p.passed);
  let stars = 0;
  if (valid) {
    stars = 1;
    // An undefined tier can never be earned: no free stars from an empty list.
    const tier = (n) => { const l = secondary.filter((s) => s.objective.tier === n); return l.length > 0 && l.every((s) => s.passed); };
    if (tier(2)) {
      stars = 2;
      if (tier(3)) stars = 3;
    }
  }
  return { valid, stars, primary, secondary, errors: [] };
}
