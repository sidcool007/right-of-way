// Canonical ruleset: the single definition of gameplay constants. The engine, validator, UI and docs/GAMEPLAY_RULES.md all derive
// from (or are tested against) this object. Changing anything here changes simulation results, so bump `version`
// (replays record it and refuse to verify across versions).
export const RULES = Object.freeze({
  version: '1.1.0',
  // Vehicle categories. priorityClass breaks ties between ordinary vehicles at a conflict (higher wins).
  vehicleTypes: Object.freeze({
    car: Object.freeze({ priorityClass: 0 }),
    bus: Object.freeze({ priorityClass: 1 }),
    emergency: Object.freeze({ priorityClass: 2 }),
    heavy: Object.freeze({ priorityClass: 0 }),
  }),
  // Order used to rank vehicles requesting conflicting junction movements (safety checks - permissions, capacity, conflicts - come first
  // and are never overridden by any rank).
  priorityOrder: Object.freeze(['emergency vehicle', 'explicit priority intervention', 'vehicle priorityClass', 'longer current wait', 'vehicle id']),
  // Emergency protection policy (decided in Phase 1, see docs/GAMEPLAY_RULES.md section 3).
  emergency: Object.freeze({ beatsExplicitPriority: true, ignoresSignals: true }),
  // Signal intervention parameters (fixed-time, two approach groups).
  signal: Object.freeze({ periods: Object.freeze([1, 2, 3, 4]), firstValues: Object.freeze([0, 1]) }),
  // One-way intervention: which single direction a two-way road is reduced to ('ab' = a->b).
  oneWay: Object.freeze({ directions: Object.freeze(['ab', 'ba']) }),
  defaultMaxSteps: 200,
});
export const isEmergency = (vehicleType) => vehicleType === 'emergency';
