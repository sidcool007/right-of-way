// State-integrity checker over a result's event stream (GDD §6 "a vehicle must never...").
// Returns a list of violation strings; empty means the run is consistent.

import { buildGraph, movementsConflict } from './roadGraph.js';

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
