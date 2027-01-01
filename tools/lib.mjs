// Authoring helpers. Output is plain level data (explicit movements + conflicts); the engine never calls this.
// Geometry (right-hand traffic): points clockwise around the junction: N_in0 N_out1 E_in2 E_out3 S_in4 S_out5 W_in6 W_out7.
// A movement is a chord entry->exit. Two movements conflict if chords properly cross, or share an exit (merge).
export const DIRS = ['N', 'E', 'S', 'W'];

/** arms: { N?: segId, E?: segId, S?: segId, W?: segId } (segment on that side of the junction). */
export function junction(id, arms) {
  const present = DIRS.filter((d) => arms[d]);
  const pos = (d, kind) => DIRS.indexOf(d) * 2 + (kind === 'out' ? 1 : 0);
  const ms = [];
  for (const f of present) for (const t of present) if (f !== t) {
    ms.push({ id: `${id}:${f}>${t}`, from: arms[f], to: arms[t], a: pos(f, 'in'), b: pos(t, 'out') });
  }
  const crosses = (m, n) => {
    const [lo, hi] = [Math.min(m.a, m.b), Math.max(m.a, m.b)];
    if ([n.a, n.b].some((x) => x === lo || x === hi)) return false;
    return (n.a > lo && n.a < hi) !== (n.b > lo && n.b < hi);
  };
  const conflicts = [];
  for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
    if (ms[i].b === ms[j].b || crosses(ms[i], ms[j])) conflicts.push([ms[i].id, ms[j].id]);
  }
  const group = (a, b) => [arms[a], arms[b]].filter(Boolean);
  return { id, movements: ms.map(({ id: i, from, to }) => ({ id: i, from, to })), conflicts, signalGroups: [group('N', 'S'), group('E', 'W')] };
}

/** 2x2 grid: intersections A B / C D, 8 terminals. Returns { nodes, segments, intersections, layout }. */
export function grid2x2({ internalDuration = 2, terminalDuration = 1, internalCapacity = 2, terminalCapacity = 3, durations = {}, capacities = {} } = {}) {
  const terminals = { AN: 'A', AW: 'A', BN: 'B', BE: 'B', CW: 'C', CS: 'C', DE: 'D', DS: 'D' };
  const nodes = [
    ...Object.keys(terminals).map((id) => ({ id, kind: 'terminal' })),
    ...['A', 'B', 'C', 'D'].map((id) => ({ id, kind: 'intersection' })),
  ];
  const segments = [
    ...Object.entries(terminals).map(([t, x]) => ({ id: `t${t}`, a: t, b: x, capacity: capacities[`t${t}`] ?? terminalCapacity, duration: durations[`t${t}`] ?? terminalDuration })),
    ...[['AB', 'A', 'B'], ['CD', 'C', 'D'], ['AC', 'A', 'C'], ['BD', 'B', 'D']].map(([id, a, b]) => ({ id, a, b, capacity: capacities[id] ?? internalCapacity, duration: durations[id] ?? internalDuration })),
  ];
  const intersections = [
    junction('A', { N: 'tAN', W: 'tAW', E: 'AB', S: 'AC' }),
    junction('B', { N: 'tBN', E: 'tBE', W: 'AB', S: 'BD' }),
    junction('C', { N: 'AC', W: 'tCW', S: 'tCS', E: 'CD' }),
    junction('D', { N: 'BD', E: 'tDE', S: 'tDS', W: 'CD' }),
  ];
  const layout = {
    A: [0.3, 0.3], B: [0.7, 0.3], C: [0.3, 0.7], D: [0.7, 0.7],
    AN: [0.3, 0.07], AW: [0.07, 0.3], BN: [0.7, 0.07], BE: [0.93, 0.3], CW: [0.07, 0.7], CS: [0.3, 0.93], DE: [0.93, 0.7], DS: [0.7, 0.93],
  };
  return { nodes, segments, intersections, layout };
}

/**
 * 2 rows x 3 columns grid: junctions A B C / D E F, 10 terminals (N of the top row, S of the bottom row, W and E at the row ends).
 * Terminal ids: AN BN CN DS ES FS AW DW CE FE. Internal roads: AB BC DE EF (horizontal), AD BE CF (vertical).
 */
export function grid2x3({ internalDuration = 2, terminalDuration = 1, internalCapacity = 2, terminalCapacity = 3, durations = {}, capacities = {} } = {}) {
  const terminals = { AN: 'A', BN: 'B', CN: 'C', DS: 'D', ES: 'E', FS: 'F', AW: 'A', DW: 'D', CE: 'C', FE: 'F' };
  const nodes = [...Object.keys(terminals).map((id) => ({ id, kind: 'terminal' })), ...['A', 'B', 'C', 'D', 'E', 'F'].map((id) => ({ id, kind: 'intersection' }))];
  const segments = [
    ...Object.entries(terminals).map(([t, x]) => ({ id: `t${t}`, a: t, b: x, capacity: capacities[`t${t}`] ?? terminalCapacity, duration: durations[`t${t}`] ?? terminalDuration })),
    ...[['AB', 'A', 'B'], ['BC', 'B', 'C'], ['DE', 'D', 'E'], ['EF', 'E', 'F'], ['AD', 'A', 'D'], ['BE', 'B', 'E'], ['CF', 'C', 'F']].map(([id, a, b]) => ({ id, a, b, capacity: capacities[id] ?? internalCapacity, duration: durations[id] ?? internalDuration })),
  ];
  const intersections = [
    junction('A', { N: 'tAN', W: 'tAW', E: 'AB', S: 'AD' }),
    junction('B', { N: 'tBN', W: 'AB', E: 'BC', S: 'BE' }),
    junction('C', { N: 'tCN', W: 'BC', E: 'tCE', S: 'CF' }),
    junction('D', { N: 'AD', W: 'tDW', E: 'DE', S: 'tDS' }),
    junction('E', { N: 'BE', W: 'DE', E: 'EF', S: 'tES' }),
    junction('F', { N: 'CF', W: 'EF', E: 'tFE', S: 'tFS' }),
  ];
  const cx = [0.23, 0.5, 0.77], ry = [0.3, 0.62], tn = 0.13, ts = 0.79;
  const layout = { A: [cx[0], ry[0]], B: [cx[1], ry[0]], C: [cx[2], ry[0]], D: [cx[0], ry[1]], E: [cx[1], ry[1]], F: [cx[2], ry[1]],
    AN: [cx[0], tn], BN: [cx[1], tn], CN: [cx[2], tn], DS: [cx[0], ts], ES: [cx[1], ts], FS: [cx[2], ts], AW: [0.075, ry[0]], DW: [0.075, ry[1]], CE: [0.925, ry[0]], FE: [0.925, ry[1]] };
  return { nodes, segments, intersections, layout };
}
