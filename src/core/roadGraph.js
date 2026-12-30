// RoadGraph: logical connectivity built from level data only (never from sprites/coordinates).
// A road segment (a,b) yields two directed edges: "<id>:ab" (a->b) and "<id>:ba" (b->a).

export function segmentDirs(seg) {
  if (seg.allowed === 'a2b') return ['ab'];
  if (seg.allowed === 'b2a') return ['ba'];
  return ['ab', 'ba'];
}

export function buildGraph(level) {
  const nodes = new Map(level.nodes.map((n) => [n.id, n]));
  const segments = new Map(level.segments.map((s) => [s.id, s]));
  const edges = new Map();
  for (const s of level.segments) {
    edges.set(`${s.id}:ab`, { id: `${s.id}:ab`, segId: s.id, dir: 'ab', from: s.a, to: s.b, capacity: s.capacity, duration: s.duration });
    edges.set(`${s.id}:ba`, { id: `${s.id}:ba`, segId: s.id, dir: 'ba', from: s.b, to: s.a, capacity: s.capacity, duration: s.duration });
  }
  const sortedEdgeIds = [...edges.keys()].sort();
  const outgoing = new Map();
  for (const id of sortedEdgeIds) {
    const e = edges.get(id);
    if (!outgoing.has(e.from)) outgoing.set(e.from, []);
    outgoing.get(e.from).push(id);
  }
  const intersections = new Map();
  for (const ix of level.intersections ?? []) {
    const movements = new Map();
    const byKey = new Map();
    for (const m of ix.movements) {
      movements.set(m.id, m);
      byKey.set(`${m.from}>${m.to}`, m);
    }
    const conflicts = new Set();
    for (const [a, b] of ix.conflicts ?? []) {
      conflicts.add(`${a}|${b}`);
      conflicts.add(`${b}|${a}`);
    }
    intersections.set(ix.id, { id: ix.id, movements, byKey, conflicts, signalGroups: ix.signalGroups ?? null });
  }
  return { nodes, segments, edges, sortedEdgeIds, outgoing, intersections };
}

export function movementsConflict(intersection, movementIdA, movementIdB) {
  return intersection.conflicts.has(`${movementIdA}|${movementIdB}`);
}

/** Movement an vehicle makes at `node` going from edge `inEdge` to edge `outEdge`, or undefined if illegal. */
export function findMovement(graph, inEdge, outEdge) {
  const ix = graph.intersections.get(inEdge.to);
  return ix ? ix.byKey.get(`${inEdge.segId}>${outEdge.segId}`) : undefined;
}

/**
 * Fixed-time signal (GDD §7.1 timing). Two groups of approach segments alternate every `period` steps.
 * `first` (0|1) is the group that is green during steps 1..period. Approaches outside any group are never held.
 */
export function signalGreen(intersection, signal, approachSegId, step) {
  const groups = intersection.signalGroups;
  if (!groups) return true;
  const g = groups.findIndex((grp) => grp.includes(approachSegId));
  if (g < 0) return true;
  return g === (Math.floor((step - 1) / signal.period) + signal.first) % 2;
}
