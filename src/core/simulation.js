// SimulationEngine: fixed-step, deterministic, no dependence on rendering/time/randomness.
//
// Per-step pipeline (GDD §8.3), numbered in comments below:
//  1 increment step           2 update timers (edge travel, spawns)   3 determine eligible vehicles
//  4 intended movements       5 permissions + capacity                6 conflict zones
//  7 priority resolution      8 deterministic tie-break               9 reserve resources
// 10 commit atomically       11 waiting/delay counters               12 arrivals
// 13 deadlock / step limit / completion                              14 record events
//
// Priority hierarchy per intersection (GDD §8.4; canonical in ruleset.js / docs/GAMEPLAY_RULES.md), highest first:
//   emergency vehicle > explicit priority intervention > vehicle priorityClass > longer waitDuration > vehicle id.
// Emergency vehicles also ignore signal phases. Neither exception overrides collision/capacity safety.
// Safety (conflicts, capacity, permissions) is checked before priority and is never overridden by it.
//
// Documented simplifications (Milestone 1):
//  - Capacity is judged on start-of-step occupancy (+ this step's reservations); departures free space next step.
//  - Crossing an intersection takes one step; conflicts exist only between movements committed in the same step.
//  - Movements sharing an outgoing edge at an intersection implicitly conflict (merge).
//  - Edges are FIFO; only the head vehicle of an edge can request to move.

import { buildGraph, findMovement, movementsConflict, signalGreen } from './roadGraph.js';
import { applyInterventions } from './rules.js';
import { RULES, isEmergency } from './ruleset.js';
import { planRoute } from './routePlanner.js';

export const SIM_VERSION = RULES.version;
export const DEFAULT_MAX_STEPS = RULES.defaultMaxSteps;

export const VEHICLE_TYPES = RULES.vehicleTypes;

const TRANSITIONS = {
  PENDING: ['WAITING', 'FAILED'],
  WAITING: ['MOVING', 'BLOCKED', 'ARRIVED'],
  BLOCKED: ['WAITING', 'MOVING', 'BLOCKED'],
  MOVING: ['WAITING', 'MOVING'],
  ARRIVED: [],
  FAILED: [],
};

function transition(v, to) {
  if (v.state === to) return;
  if (!TRANSITIONS[v.state].includes(to)) throw new Error(`Illegal transition ${v.state} -> ${to} for ${v.id}`);
  v.state = to;
}

export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function simulate(level, interventions = [], opts = {}) {
  const maxSteps = opts.maxSteps ?? level.maxSteps ?? DEFAULT_MAX_STEPS;
  const graph = buildGraph(level);
  const rules = applyInterventions(level, interventions);
  if (rules.errors.length) {
    return { simVersion: SIM_VERSION, outcome: 'invalid_interventions', errors: rules.errors, steps: 0, events: [], vehicles: [], metrics: null, hash: null };
  }

  const events = [];
  const emit = (e) => events.push(e);
  const vehicles = new Map();
  const originQueues = new Map(); // nodeId -> [vehicleId] in spawn order
  const edgeQueues = new Map(graph.sortedEdgeIds.map((id) => [id, []]));

  for (const lv of level.vehicles) {
    const type = VEHICLE_TYPES[lv.type];
    const v = {
      id: lv.id, type: lv.type, origin: lv.origin, destination: lv.destination,
      priorityClass: lv.priorityClass ?? type.priorityClass, spawnStep: lv.spawnStep ?? 1,
      route: [], routeIndex: -1, edgeId: null, remaining: 0, state: 'PENDING',
      waitDuration: 0, maxWait: 0, totalWait: 0, arrivedStep: null, failReason: null,
    };
    vehicles.set(v.id, v);
    const route = planRoute(graph, rules, v.origin, v.destination);
    if (!route) {
      transition(v, 'FAILED');
      v.failReason = 'no_route';
      emit({ step: 0, type: 'no_route', vehicle: v.id, origin: v.origin, destination: v.destination });
    } else v.route = route;
  }
  const vehicleList = [...vehicles.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const starvationLimit = level.starvationLimit ?? null;
  const starved = new Set();

  let step = 0;
  let outcome = null;
  let stuck = [];

  while (!outcome) {
    step++; // 1

    // 2: travel timers, then spawns
    for (const q of edgeQueues.values()) for (const vid of q) { const v = vehicles.get(vid); v.remaining = Math.max(0, v.remaining - 1); }
    for (const v of vehicleList) {
      if (v.state === 'PENDING' && v.spawnStep <= step) {
        transition(v, 'WAITING');
        if (!originQueues.has(v.origin)) originQueues.set(v.origin, []);
        originQueues.get(v.origin).push(v.id);
        emit({ step, type: 'spawn', vehicle: v.id, node: v.origin });
      }
    }

    // 3 + 4: eligible vehicles and intended movements; arrivals are decided from start-of-step state
    const requests = [];
    const arriving = [];
    for (const eid of graph.sortedEdgeIds) {
      const q = edgeQueues.get(eid);
      if (!q.length) continue;
      const v = vehicles.get(q[0]);
      if (v.remaining !== 0) continue;
      const edge = graph.edges.get(eid);
      transition(v, 'WAITING');
      if (edge.to === v.destination && v.routeIndex === v.route.length - 1) arriving.push(v);
      else requests.push({ v, node: edge.to, inEdge: edge, outEdge: graph.edges.get(v.route[v.routeIndex + 1]) });
    }
    for (const node of [...originQueues.keys()].sort()) {
      const q = originQueues.get(node);
      if (q.length) {
        const v = vehicles.get(q[0]);
        requests.push({ v, node, inEdge: null, outEdge: graph.edges.get(v.route[0]) });
      }
    }

    // 5-9 (signal phase is part of 'permissions'): per node, order requests by the priority hierarchy, then accept greedily while safe.
    const byNode = new Map();
    for (const r of requests) {
      if (!byNode.has(r.node)) byNode.set(r.node, []);
      byNode.get(r.node).push(r);
    }
    const reserved = new Map();
    const accepted = [];
    const denied = [];
    const emergency = (r) => (RULES.emergency.beatsExplicitPriority && isEmergency(r.v.type) ? 1 : 0);
    const favoured = (r) => (r.inEdge && rules.priority.get(r.node) === r.inEdge.segId ? 1 : 0);
    for (const node of [...byNode.keys()].sort()) {
      const ix = graph.intersections.get(node);
      const reqs = byNode.get(node).sort((a, b) =>
        emergency(b) - emergency(a) || favoured(b) - favoured(a) || b.v.priorityClass - a.v.priorityClass || b.v.waitDuration - a.v.waitDuration || (a.v.id < b.v.id ? -1 : a.v.id > b.v.id ? 1 : 0));
      const taken = [];
      for (const r of reqs) {
        const out = r.outEdge;
        const movement = r.inEdge ? findMovement(graph, r.inEdge, out) : null;
        let reason = null;
        if (!rules.allowedDirs.get(out.segId).has(out.dir) || (r.inEdge && !movement)) {
          reason = { type: 'forbidden', edge: out.id };
        } else if (r.inEdge && rules.signals.has(r.node) && !(RULES.emergency.ignoresSignals && isEmergency(r.v.type)) && !signalGreen(ix, rules.signals.get(r.node), r.inEdge.segId, step)) {
          reason = { type: 'red', approach: r.inEdge.segId };
        } else if (edgeQueues.get(out.id).length + (reserved.get(out.id) ?? 0) >= out.capacity) {
          reason = { type: 'capacity', edge: out.id };
        } else if (ix && movement) {
          const clash = taken.find((t) => t.out.id === out.id || movementsConflict(ix, t.movement.id, movement.id));
          if (clash) reason = { type: 'conflict', with: clash.r.v.id, movement: movement.id };
        }
        if (reason) denied.push({ r, reason });
        else {
          reserved.set(out.id, (reserved.get(out.id) ?? 0) + 1);
          taken.push({ r, out, movement });
          accepted.push({ r, movement });
        }
      }
    }

    // 10: commit atomically
    for (const { r, movement } of accepted) {
      const v = r.v;
      if (r.inEdge) edgeQueues.get(r.inEdge.id).shift();
      else originQueues.get(r.node).shift();
      edgeQueues.get(r.outEdge.id).push(v.id);
      v.routeIndex += 1;
      v.edgeId = r.outEdge.id;
      v.remaining = r.outEdge.duration;
      v.waitDuration = 0;
      transition(v, 'MOVING');
      emit({ step, type: 'move', vehicle: v.id, node: r.node, from: r.inEdge ? r.inEdge.id : null, to: r.outEdge.id, movement: movement ? movement.id : null });
    }
    for (const { r, reason } of denied) {
      transition(r.v, 'BLOCKED');
      emit({ step, type: 'wait', vehicle: r.v.id, node: r.node, reason });
    }

    // 12: arrivals
    for (const v of arriving) {
      edgeQueues.get(v.edgeId).shift();
      emit({ step, type: 'arrive', vehicle: v.id, edge: v.edgeId });
      transition(v, 'ARRIVED');
      v.arrivedStep = step;
      v.edgeId = null;
    }

    // 11: waiting/delay counters (vehicle not travelling and not progressing this step)
    for (const v of vehicleList) {
      if (v.state === 'PENDING' || v.state === 'ARRIVED' || v.state === 'FAILED') continue;
      const waiting = v.edgeId === null || v.remaining === 0;
      if (waiting) {
        v.waitDuration += 1;
        v.totalWait += 1;
        v.maxWait = Math.max(v.maxWait, v.waitDuration);
        if (starvationLimit !== null && v.waitDuration > starvationLimit && !starved.has(v.id)) {
          starved.add(v.id);
          emit({ step, type: 'starvation', vehicle: v.id, waited: v.waitDuration });
        }
      }
    }

    // 13: terminal conditions
    const active = vehicleList.filter((v) => v.state !== 'ARRIVED' && v.state !== 'FAILED');
    if (!active.length) outcome = 'completed';
    else {
      // A vehicle held by a red signal is temporary waiting (the phase will change), never a deadlock.
      const progressed = accepted.length > 0 || arriving.length > 0 || denied.some((d) => d.reason.type === 'red');
      const travelling = active.some((v) => v.state !== 'PENDING' && v.edgeId !== null && v.remaining > 0);
      const futureSpawn = active.some((v) => v.state === 'PENDING');
      if (!progressed && !travelling && !futureSpawn) {
        outcome = 'deadlock';
        stuck = active.map((v) => v.id);
        emit({ step, type: 'deadlock', vehicles: stuck });
      } else if (step >= maxSteps) {
        outcome = 'step_limit';
        stuck = active.map((v) => v.id);
        emit({ step, type: 'step_limit', vehicles: stuck });
      }
    }
  }

  const summary = vehicleList.map((v) => ({
    id: v.id, type: v.type, state: v.state, arrivedStep: v.arrivedStep, totalWait: v.totalWait, maxWait: v.maxWait, failReason: v.failReason,
  }));
  const metrics = {
    totalDelay: vehicleList.reduce((s, v) => s + v.totalWait, 0),
    maxWait: vehicleList.reduce((m, v) => Math.max(m, v.maxWait), 0),
    interventionsUsed: rules.used,
  };
  emit({ step, type: 'end', outcome });
  const hash = fnv1a(JSON.stringify(events));
  return { simVersion: SIM_VERSION, outcome, steps: step, stuck, events, vehicles: summary, metrics, hash, errors: [] };
}
