// State-integrity checker over a result's event stream (GDD §6 "a vehicle must never...").
// Returns a list of violation strings; empty means the run is consistent.

import { buildGraph, movementsConflict, signalGreen } from './roadGraph.js';
import { applyInterventions } from './rules.js';
import { planRoute } from './routePlanner.js';
import { isEmergency } from './ruleset.js';

export function checkInvariants(level, result) {
  const graph = buildGraph(level);
  const problems = [];
  const loc = new Map(); // vehicle -> edge id | null (not on a road)
  const done = new Set();
  const occ = new Map(graph.sortedEdgeIds.map((id) => [id, 0]));
  const movesThisStep = new Map(); // `${step}|${node}` -> [{vehicle, movement, to}]
  const movedAt = new Set();
  let lastStep = 0;

  const endOfStep = (step) => {
    for (const [id, n] of occ) {
      if (n > graph.edges.get(id).capacity) problems.push(`step ${step}: edge ${id} over capacity (${n}/${graph.edges.get(id).capacity})`);
    }
  };

  for (const e of result.events) {
    if (e.step !== lastStep && e.type !== 'end') { endOfStep(lastStep); lastStep = e.step; }
    if (e.type === 'move') {
      const key = `${e.step}|${e.vehicle}`;
      if (movedAt.has(key)) problems.push(`step ${e.step}: ${e.vehicle} moved twice`);
      movedAt.add(key);
      if (done.has(e.vehicle)) problems.push(`step ${e.step}: ${e.vehicle} moved after arriving`);
      const cur = loc.get(e.vehicle) ?? null;
      if (cur !== e.from) problems.push(`step ${e.step}: ${e.vehicle} moved from ${e.from} but was at ${cur}`);
      if (e.from) occ.set(e.from, occ.get(e.from) - 1);
      occ.set(e.to, occ.get(e.to) + 1);
      loc.set(e.vehicle, e.to);
      const ix = graph.intersections.get(e.node);
      if (e.from && !e.movement) problems.push(`step ${e.step}: ${e.vehicle} made an undeclared movement at ${e.node}`);
      if (ix && e.movement) {
        const k = `${e.step}|${e.node}`;
        const list = movesThisStep.get(k) ?? [];
        for (const o of list) {
          if (movementsConflict(ix, o.movement, e.movement)) problems.push(`step ${e.step}: conflicting movements ${o.movement} and ${e.movement} at ${e.node}`);
          if (o.to === e.to) problems.push(`step ${e.step}: ${o.vehicle} and ${e.vehicle} merged into ${e.to} in the same step`);
        }
        list.push({ vehicle: e.vehicle, movement: e.movement, to: e.to });
        movesThisStep.set(k, list);
      }
    } else if (e.type === 'arrive') {
      if (loc.get(e.vehicle) !== e.edge) problems.push(`step ${e.step}: ${e.vehicle} arrived from ${e.edge} but was at ${loc.get(e.vehicle)}`);
      if (done.has(e.vehicle)) problems.push(`step ${e.step}: ${e.vehicle} arrived twice`);
      occ.set(e.edge, occ.get(e.edge) - 1);
      loc.set(e.vehicle, null);
      done.add(e.vehicle);
    }
  }
  endOfStep(lastStep);
  for (const v of result.vehicles) {
    if (v.state === 'ARRIVED' && !done.has(v.id)) problems.push(`${v.id} marked ARRIVED without an arrive event`);
  }
  for (const [id, n] of occ) {
    if (n < 0) problems.push(`edge ${id} occupancy went negative`);
  }
  // terminal vehicles must not still occupy a road
  for (const v of result.vehicles) {
    if ((v.state === 'ARRIVED' || v.state === 'FAILED') && loc.get(v.id)) problems.push(`${v.id} terminal but still on ${loc.get(v.id)}`);
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------------------------------
// Whole-run consistency (Phase 2): conservation, route stability, classification and rule checks over a finished result.
// Complements checkInvariants (which replays occupancy/conflicts). Returns a list of violation strings.
// ---------------------------------------------------------------------------------------------------------------------

export function checkConsistency(level, interventions, result) {
  const problems = [];
  const bad = (m) => problems.push(m);
  const graph = buildGraph(level);
  const rules = applyInterventions(level, interventions);
  if (rules.errors.length) return [`interventions invalid: ${rules.errors.join(' ')}`];
  const ev = result.events;
  const typeOf = Object.fromEntries(level.vehicles.map((v) => [v.id, v.type]));

  // event stream shape: monotonic steps, exactly one terminal 'end' event, last
  let prev = 0;
  ev.forEach((e, i) => {
    if (e.step < prev) bad(`event ${i} step went backwards (${prev} -> ${e.step})`);
    prev = e.step;
    if (e.type === 'end' && i !== ev.length - 1) bad('end event is not last');
  });
  if (ev.filter((e) => e.type === 'end').length !== 1) bad('expected exactly one end event');
  if (ev[ev.length - 1]?.step !== result.steps) bad('end step differs from result.steps');

  const stuck = new Set(result.stuck ?? []);
  for (const v of level.vehicles) {
    const mine = ev.filter((e) => e.vehicle === v.id);
    const spawns = mine.filter((e) => e.type === 'spawn'), moves = mine.filter((e) => e.type === 'move'), arrives = mine.filter((e) => e.type === 'arrive'), noRoute = mine.filter((e) => e.type === 'no_route');
    const summary = result.vehicles.find((x) => x.id === v.id);
    // conservation: every vehicle ends in exactly one defined place - arrived, failed(no route) or still active (stuck at deadlock / step limit)
    const places = (arrives.length ? 1 : 0) + (noRoute.length ? 1 : 0) + (stuck.has(v.id) ? 1 : 0);
    if (places !== 1) bad(`${v.id}: vanished or double-counted (arrive=${arrives.length}, no_route=${noRoute.length}, stuck=${stuck.has(v.id)})`);
    if (summary.state === 'ARRIVED' !== (arrives.length === 1)) bad(`${v.id}: summary state ${summary.state} disagrees with events`);
    if (arrives.length > 1 || spawns.length > 1 || noRoute.length > 1) bad(`${v.id}: duplicated lifecycle event`);
    if (noRoute.length && (spawns.length || moves.length)) bad(`${v.id}: failed vehicle still moved`);
    if (arrives.length && !spawns.length) bad(`${v.id}: arrived without spawning`);
    if (spawns.length && spawns[0].step < (v.spawnStep ?? 1)) bad(`${v.id}: spawned before its spawnStep`);
    // path integrity + monotonic progress: connected, no revisits, strictly later steps
    let at = null, last = 0; const seen = new Set();
    for (const m of moves) {
      if (m.from !== at) bad(`${v.id}: move from ${m.from} but was at ${at}`);
      if (m.step <= last) bad(`${v.id}: moves not strictly increasing in time`);
      if (seen.has(m.to)) bad(`${v.id}: revisited ${m.to}`);
      seen.add(m.to); at = m.to; last = m.step;
    }
    // route stability: the walked path is exactly the deterministic planned route (prefix if it never finished)
    const route = planRoute(graph, rules, v.origin, v.destination);
    if (route) {
      const walked = moves.map((m) => m.to);
      if (JSON.stringify(walked) !== JSON.stringify(route.slice(0, walked.length))) bad(`${v.id}: walked ${walked} but planned ${route}`);
      if (arrives.length && walked.length !== route.length) bad(`${v.id}: arrived with an incomplete route`);
    } else if (!noRoute.length) bad(`${v.id}: has no route but no no_route event`);
    if (summary.totalWait < mine.filter((e) => e.type === 'wait').length) bad(`${v.id}: totalWait below its number of wait events`);
    // a vehicle cannot both move and wait in one step
    for (const w of mine.filter((e) => e.type === 'wait')) if (moves.some((m) => m.step === w.step)) bad(`${v.id}: moved and waited in step ${w.step}`);
    if (arrives.length) for (const e of mine) if (e.step > arrives[0].step && e.type !== 'end') bad(`${v.id}: events after arrival`);
  }

  // signal rule: only emergency vehicles may cross against a red
  for (const e of ev) if (e.type === 'move' && e.from) {
    const sg = rules.signals.get(e.node);
    if (sg && !isEmergency(typeOf[e.vehicle]) && !signalGreen(graph.intersections.get(e.node), sg, graph.edges.get(e.from).segId, e.step)) bad(`step ${e.step}: ${e.vehicle} crossed ${e.node} on red`);
  }

  // outcome classification
  if (result.outcome === 'completed') {
    if (stuck.size) bad('completed run still lists stuck vehicles');
    for (const v of result.vehicles) if (!['ARRIVED', 'FAILED'].includes(v.state)) bad(`completed run but ${v.id} is ${v.state}`);
  } else if (result.outcome === 'deadlock') {
    const lastStepEvents = ev.filter((e) => e.step === result.steps && e.type !== 'deadlock' && e.type !== 'end');
    if (lastStepEvents.some((e) => e.type === 'move' || e.type === 'arrive')) bad('deadlock declared in a step that made progress');
    if (lastStepEvents.some((e) => e.type === 'wait' && e.reason.type === 'red')) bad('deadlock declared while a vehicle was only waiting for red (temporary waiting)');
    if (!stuck.size) bad('deadlock with no stuck vehicles');
  } else if (result.outcome === 'step_limit') {
    if (result.steps !== (level.maxSteps ?? 200)) bad(`step_limit at step ${result.steps}, expected ${level.maxSteps}`);
  } else bad(`unknown outcome ${result.outcome}`);
  return problems;
}
