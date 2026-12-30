// RoutePlanner: deterministic least-total-travel-duration route over directed edges.
// Policy (fixed, documented; never silently switched): cost = sum of edge `duration`.
// Ties: lexicographically smaller sequence of edge ids wins. Routes are planned once, after
// interventions are applied and before step 1 (no mid-run rerouting in Milestone 1).
// Only legal intersection movements may be chained; terminals are never pass-through.

function cmpPath(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return a.length - b.length;
}

export function planRoute(graph, rules, origin, destination) {
  const permitted = (id) => {
    const e = graph.edges.get(id);
    return rules.allowedDirs.get(e.segId).has(e.dir);
  };
  const best = new Map();
  const done = new Set();
  for (const id of graph.outgoing.get(origin) ?? []) {
    if (permitted(id)) best.set(id, { cost: graph.edges.get(id).duration, path: [id] });
  }
  for (;;) {
    let pick = null;
    for (const [id, b] of best) {
      if (done.has(id)) continue;
      if (!pick || b.cost < pick.b.cost || (b.cost === pick.b.cost && cmpPath(b.path, pick.b.path) < 0)) pick = { id, b };
    }
    if (!pick) return null;
    done.add(pick.id);
    const e = graph.edges.get(pick.id);
    if (e.to === destination) return pick.b.path;
    const ix = graph.intersections.get(e.to);
    if (!ix) continue;
    for (const fid of graph.outgoing.get(e.to) ?? []) {
      if (done.has(fid) || !permitted(fid)) continue;
      const f = graph.edges.get(fid);
      if (!ix.byKey.has(`${e.segId}>${f.segId}`)) continue;
      const cost = pick.b.cost + f.duration;
      const path = [...pick.b.path, fid];
      const cur = best.get(fid);
      if (!cur || cost < cur.cost || (cost === cur.cost && cmpPath(path, cur.path) < 0)) best.set(fid, { cost, path });
    }
  }
}
